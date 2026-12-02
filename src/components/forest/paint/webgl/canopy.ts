// The canopy on the GPU, from the frame's draw list (world/canopy.ts). Every
// bough and every leaf is a fixed vector shape moved rigidly by the wind, so
// the shapes go to the GPU once and each frame only their poses do: the foot
// and angle of each bough, the stem, angle and scale of each leaf. The GPU
// then draws each mark from its curves at whatever density the canvas has: a
// fragment's ink comes from its distance to the mark's quadratic curves
// (exact, with round caps and joins) and, for the paper fills, the winding of
// the outline round it (shaders/). Nothing is tessellated or rasterised
// ahead, so it is as sharp at 8x as at 1x.
//
// It composites as the Canvas2D painter does: per batch (a depth), the
// boughs' paper fills, then their outlines, then their bark grain, each mark
// as one coverage (a stroke over itself is not darker); then each leaf in
// turn, its fill, outline and veins composed in the shader and laid over what
// is there. (Where two boughs of one depth cross, Canvas2D unions them and
// this lays one over the other: the only difference, a crossing a hair
// darker.)
//
// It draws in place on the canopy's sheets, page canvases laid out by
// present/sheet-layer.ts, with a WebGL2 context on each. Nothing is handed
// over or copied (in Firefox that hand-over is a read back to the CPU). Each
// context has its own programs and buffers; the frame's poses are packed
// once and uploaded to each context the first time it draws that frame.

import { InkStyle, Shape, type CanopyDrawList } from '../../world/canopy';
import type { Surface } from '../../present/surface';
import type { RGB } from '../palette';
import * as style from '../style';
import { compileProgram, uniformsOf } from './program';
import { boughMaster, leafMaster, segmentControls, segmentEnds, type Segment } from './shapes';
import boughVert from './shaders/bough.vert?raw';
import boughFrag from './shaders/bough.frag?raw';
import leafVert from './shaders/leaf.vert?raw';
import leafFrag from './shaders/leaf.frag?raw';

/** The sheets' drawing buffers: premultiplied, no antialiasing, depth or stencil (the shaders antialias), not kept between frames. */
const CONTEXT_ATTRIBUTES: WebGLContextAttributes = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false };
/** Quads per bough strip (the cover its fragments run on). */
const STRIP_QUADS = 12;
/** Uniform array sizes in the shaders (MAX_BOUGH_SEGMENTS, MAX_LEAF_SEGMENTS). */
const MAX_BOUGH_SEGMENTS = 8;
const MAX_LEAF_SEGMENTS = 40;
/** Floats per bough in the pose and shape buffers (x, y, angle; length, bend, width), and per leaf (x, y, angle, scale; master, accent). */
const BOUGH_FLOATS = 3;
const LEAF_FLOATS = 6;
const FLOAT_BYTES = 4;
/** The bough passes (bough.frag uPass). */
const PASS_FILL = 0, PASS_OUTLINE = 1, PASS_GRAIN = 2;
/** Attribute locations (the shaders' layout qualifiers). */
const A_VERTEX = 0, A_POSE = 1, A_SHAPE = 2;

const BOUGH_UNIFORMS = ['uTileOrigin', 'uDensity', 'uTileSize', 'uPenWidth', 'uSegmentEnds', 'uSegmentControls', 'uRanges', 'uPass', 'uColor'] as const;
const LEAF_UNIFORMS = ['uTileOrigin', 'uDensity', 'uTileSize', 'uMasterBox', 'uMasterInk', 'uSegmentEnds', 'uSegmentControls', 'uRanges',
  'uStrokeWeightMin', 'uStrokeWeightMax', 'uDimming', 'uLeafAlpha', 'uAccentLeafAlpha', 'uInk', 'uViolet', 'uPaper'] as const;


/** A CSS rgb() colour as 0-1 channels. */
function channelsOf(css: string): [number, number, number] {
  const m = css.match(/[\d.]+/g) ?? ['0', '0', '0'];
  return [Number(m[0]) / 255, Number(m[1]) / 255, Number(m[2]) / 255];
}
const channels = (c: RGB): [number, number, number] => [c.r / 255, c.g / 255, c.b / 255];

/** What the canopy looks like this frame, besides the marks: the night's ink (CSS), the accent and paper, and the dimming. */
export interface CanopyLook { ink: string; violet: RGB; paper: RGB; dimming: number }

/** The masters as the shaders' uniforms take them, worked out once and given to every context. */
interface MasterUniforms {
  bough: { ends: number[]; controls: number[]; ranges: [number, number, number, number] };
  leaf: { ends: number[]; controls: number[]; ranges: number[]; boxes: number[]; inks: number[] };
}

function masterUniforms(): MasterUniforms {
  // The bough master: outline, then grain.
  const bough = boughMaster(), boughSegments = [...bough.outline, ...bough.grain];
  if (boughSegments.length > MAX_BOUGH_SEGMENTS) throw new Error('forest shader: bough master too long');
  // The two leaf masters (Shape.Leaf, Shape.Oak, in that order), as Canvas2D stamps them.
  const leafMasters = [leafMaster('leaf'), leafMaster('oak')];
  const leafSegments: Segment[] = [], ranges: number[] = [], boxes: number[] = [], inks: number[] = [];
  for (const master of leafMasters) {
    ranges.push(leafSegments.length, leafSegments.length + master.outline.length);
    leafSegments.push(...master.outline);
    ranges.push(leafSegments.length, leafSegments.length + master.veins.length);
    leafSegments.push(...master.veins);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of [...master.outline, ...master.veins]) for (const [x, y] of [[s[0], s[1]], [s[2], s[3]], [s[4], s[5]]]) {
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
    boxes.push(x0, y0, x1, y1);
    inks.push(master.outlineWidth, master.veinWidth, master.outlineAlpha, master.veinAlpha);
  }
  if (leafSegments.length > MAX_LEAF_SEGMENTS) throw new Error('forest shader: leaf masters too long');
  return {
    bough: { ends: segmentEnds(boughSegments), controls: segmentControls(boughSegments), ranges: [0, bough.outline.length, bough.outline.length, boughSegments.length] },
    leaf: { ends: segmentEnds(leafSegments), controls: segmentControls(leafSegments), ranges, boxes, inks },
  };
}

/** One sheet's WebGL2 context, set up to draw the canopy: its programs, the masters, the vertex data. */
class SheetContext {
  readonly boughProgram: WebGLProgram;
  readonly leafProgram: WebGLProgram;
  readonly boughUniforms: Record<(typeof BOUGH_UNIFORMS)[number], WebGLUniformLocation | null>;
  readonly leafUniforms: Record<(typeof LEAF_UNIFORMS)[number], WebGLUniformLocation | null>;
  readonly boughVao: WebGLVertexArrayObject;
  readonly leafVao: WebGLVertexArrayObject;
  readonly poseBuffer: WebGLBuffer;
  readonly shapeBuffer: WebGLBuffer;
  readonly leafBuffer: WebGLBuffer;
  /** the draw list generation whose bough shapes are uploaded here, and the frame whose poses are */
  generation = -1;
  frame = -1;

  constructor(readonly gl: WebGL2RenderingContext, masters: MasterUniforms) {
    this.boughProgram = compileProgram(gl, boughVert, boughFrag);
    this.leafProgram = compileProgram(gl, leafVert, leafFrag);
    this.boughUniforms = uniformsOf(gl, this.boughProgram, BOUGH_UNIFORMS);
    this.leafUniforms = uniformsOf(gl, this.leafProgram, LEAF_UNIFORMS);

    gl.useProgram(this.boughProgram);
    const bu = this.boughUniforms, bough = masters.bough;
    gl.uniform4fv(bu.uSegmentEnds, bough.ends);
    gl.uniform4fv(bu.uSegmentControls, bough.controls);
    gl.uniform4i(bu.uRanges, ...bough.ranges);

    gl.useProgram(this.leafProgram);
    const lu = this.leafUniforms, leaf = masters.leaf;
    gl.uniform4fv(lu.uSegmentEnds, leaf.ends);
    gl.uniform4fv(lu.uSegmentControls, leaf.controls);
    gl.uniform4iv(lu.uRanges, leaf.ranges);
    gl.uniform4fv(lu.uMasterBox, leaf.boxes);
    gl.uniform4fv(lu.uMasterInk, leaf.inks);
    gl.uniform1f(lu.uStrokeWeightMin, style.STROKE_WEIGHT_MIN);
    gl.uniform1f(lu.uStrokeWeightMax, style.STROKE_WEIGHT_MAX);
    gl.uniform1f(lu.uLeafAlpha, style.LEAF_ALPHA);
    gl.uniform1f(lu.uAccentLeafAlpha, style.ACCENT_LEAF_ALPHA);

    // Vertex data: the strip and the quad are shared by every instance.
    const strip: number[] = [];
    for (let k = 0; k <= STRIP_QUADS; k++) strip.push(k / STRIP_QUADS, -1, k / STRIP_QUADS, 1);
    const buffer = (data: Float32Array | null, usage: number) => {
      const b = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      if (data) gl.bufferData(gl.ARRAY_BUFFER, data, usage);
      return b;
    };
    this.poseBuffer = buffer(null, gl.DYNAMIC_DRAW);
    this.shapeBuffer = buffer(null, gl.STATIC_DRAW);
    this.leafBuffer = buffer(null, gl.DYNAMIC_DRAW);
    this.boughVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.boughVao);
    buffer(Float32Array.from(strip), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(A_VERTEX); gl.vertexAttribPointer(A_VERTEX, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(A_POSE); gl.vertexAttribDivisor(A_POSE, 1);
    gl.enableVertexAttribArray(A_SHAPE); gl.vertexAttribDivisor(A_SHAPE, 1);
    this.leafVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.leafVao);
    buffer(Float32Array.from([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(A_VERTEX); gl.vertexAttribPointer(A_VERTEX, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.leafBuffer);
    const leafStride = LEAF_FLOATS * FLOAT_BYTES;
    gl.enableVertexAttribArray(A_POSE); gl.vertexAttribDivisor(A_POSE, 1); gl.vertexAttribPointer(A_POSE, 4, gl.FLOAT, false, leafStride, 0);
    gl.enableVertexAttribArray(A_SHAPE); gl.vertexAttribDivisor(A_SHAPE, 1); gl.vertexAttribPointer(A_SHAPE, 2, gl.FLOAT, false, leafStride, 4 * FLOAT_BYTES);
    gl.bindVertexArray(null);
    gl.enable(gl.BLEND);
    // premultiplied "over"
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
  }
}

export class GlCanopyPainter {
  /** true once a context is gone; the stage goes back to the Canvas2D canopy */
  lost = false;
  /** each sheet canvas's context, made the first time the canopy draws on it */
  private sheets = new Map<Surface, SheetContext>();
  private masters = masterUniforms();
  /** frames packed so far (a context uploads the poses once per frame) */
  private frameNumber = 0;
  private generation = -1;
  private shapes = new Float32Array(0);
  private poses = new Float32Array(0);
  private leaves = new Float32Array(0);
  private leafCount = 0;
  private list: CanopyDrawList | null = null;
  private look: CanopyLook | null = null;
  /** for inspect(): GL draw calls and sheets drawn in the last frame, and what they held */
  stats = { draws: 0, sheets: 0, leaves: 0, boughs: 0 };

  /**
   * A painter where there is WebGL2, else null. The check makes a context
   * and lets it go at once, so it does not count against the few a worker
   * may hold.
   */
  static create(): GlCanopyPainter | null {
    try {
      const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
      const gl = canvas.getContext('webgl2') as WebGL2RenderingContext | null;
      if (!gl) return null;
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return new GlCanopyPainter();
    } catch (e) {
      console.warn('forest: no WebGL2 canopy', e);
      return null;
    }
  }

  /** Dev: lose every context, as a GPU reset would (the stage falls back to Canvas2D). */
  loseForTest() { for (const sheet of this.sheets.values()) sheet.gl.getExtension('WEBGL_lose_context')?.loseContext(); }

  /** This frame's marks, packed once for every sheet (before the sheets are drawn). */
  frame(list: CanopyDrawList, look: CanopyLook) {
    if (list.generation !== this.generation) {
      // The boughs' shapes changed (a new layout).
      this.generation = list.generation;
      this.shapes = new Float32Array(list.boughCount * BOUGH_FLOATS);
      for (let n = 0; n < list.boughCount; n++) {
        this.shapes[n * 3] = list.length[n]; this.shapes[n * 3 + 1] = list.bend[n]; this.shapes[n * 3 + 2] = list.width[n];
      }
      this.poses = new Float32Array(list.boughCount * BOUGH_FLOATS);
      this.leaves = new Float32Array((list.x.length - list.boughCount) * LEAF_FLOATS);
    }
    const { poses, leaves } = this;
    for (let n = 0; n < list.boughCount; n++) {
      poses[n * 3] = list.x[n]; poses[n * 3 + 1] = list.y[n]; poses[n * 3 + 2] = list.angle[n];
    }
    let k = 0;
    for (let n = list.boughCount; n < list.count; n++, k++) {
      const o = k * LEAF_FLOATS;
      leaves[o] = list.x[n]; leaves[o + 1] = list.y[n]; leaves[o + 2] = list.angle[n]; leaves[o + 3] = list.scale[n];
      leaves[o + 4] = list.shape[n] === Shape.Oak ? 1 : 0;
      leaves[o + 5] = list.style[n] === InkStyle.AccentLeaf ? 1 : 0;
    }
    this.leafCount = k;
    this.list = list;
    this.look = look;
    this.frameNumber++;
    this.stats.draws = 0; this.stats.sheets = 0; this.stats.leaves = k; this.stats.boughs = list.boughCount;
  }

  /** The sheet's context, made and set up the first time it is drawn on (null when there is none to be had). */
  private sheetFor(s: Surface): SheetContext | null {
    const known = this.sheets.get(s);
    if (known) return known;
    const canvas = s as OffscreenCanvas;
    try {
      const gl = canvas.getContext('webgl2', CONTEXT_ATTRIBUTES) as WebGL2RenderingContext | null;
      if (!gl) return null;
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
      const sheet = new SheetContext(gl, this.masters);
      this.sheets.set(s, sheet);
      return sheet;
    } catch (e) {
      console.warn('forest: no WebGL2 context for the canopy', e);
      return null;
    }
  }

  /** Draw the screen px from (x0, y0) on sheet canvas `s`, as big as it is, at `density`; false when there is no context to draw with. */
  render(s: Surface, x0: number, y0: number, density: number, flush = false): boolean {
    const sheet = this.sheetFor(s);
    if (!sheet || sheet.gl.isContextLost()) { this.lost = true; return false; }
    const gl = sheet.gl, look = this.look!, list = this.list!;
    if (sheet.generation !== this.generation) {
      sheet.generation = this.generation;
      gl.bindBuffer(gl.ARRAY_BUFFER, sheet.shapeBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.shapes, gl.STATIC_DRAW);
    }
    if (sheet.frame !== this.frameNumber) {
      sheet.frame = this.frameNumber;
      gl.bindBuffer(gl.ARRAY_BUFFER, sheet.poseBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.poses, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, sheet.leafBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.leaves.subarray(0, this.leafCount * LEAF_FLOATS), gl.DYNAMIC_DRAW);
    }
    const width = s.width, height = s.height;
    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const ink = channelsOf(look.ink), paper = channels(look.paper), boughAlpha = style.BOUGH_ALPHA * look.dimming;

    gl.useProgram(sheet.boughProgram);
    gl.bindVertexArray(sheet.boughVao);
    const bu = sheet.boughUniforms;
    gl.uniform2f(bu.uTileOrigin, x0, y0); gl.uniform1f(bu.uDensity, density); gl.uniform2f(bu.uTileSize, width, height);
    for (let start = 0; start < list.boughCount;) {
      let end = start;
      while (end < list.boughCount && list.batch[end] === list.batch[start]) end++;
      const count = end - start, offset = start * BOUGH_FLOATS * FLOAT_BYTES, stride = BOUGH_FLOATS * FLOAT_BYTES;
      gl.bindBuffer(gl.ARRAY_BUFFER, sheet.poseBuffer); gl.vertexAttribPointer(A_POSE, 3, gl.FLOAT, false, stride, offset);
      gl.bindBuffer(gl.ARRAY_BUFFER, sheet.shapeBuffer); gl.vertexAttribPointer(A_SHAPE, 3, gl.FLOAT, false, stride, offset);
      // As the Canvas2D painter: the paper fill, the outline, the bark grain.
      const outline = list.style[start] === InkStyle.RootBough ? style.ROOT_BOUGH_OUTLINE : style.BOUGH_OUTLINE;
      const passes: [number, number, number[], number][] = [
        [PASS_FILL, outline, paper, boughAlpha],
        [PASS_OUTLINE, outline, ink, boughAlpha],
        [PASS_GRAIN, style.BARK_GRAIN_WIDTH, ink, boughAlpha * style.BARK_GRAIN_STRENGTH],
      ];
      for (const [pass, penWidth, colour, alpha] of passes) {
        gl.uniform1i(bu.uPass, pass); gl.uniform1f(bu.uPenWidth, penWidth); gl.uniform4f(bu.uColor, colour[0], colour[1], colour[2], alpha);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * (STRIP_QUADS + 1), count);
        this.stats.draws++;
      }
      start = end;
    }
    if (this.leafCount) {
      gl.useProgram(sheet.leafProgram);
      gl.bindVertexArray(sheet.leafVao);
      const lu = sheet.leafUniforms, violet = channels(look.violet);
      gl.uniform2f(lu.uTileOrigin, x0, y0); gl.uniform1f(lu.uDensity, density); gl.uniform2f(lu.uTileSize, width, height);
      gl.uniform1f(lu.uDimming, look.dimming);
      gl.uniform3f(lu.uInk, ink[0], ink[1], ink[2]); gl.uniform3f(lu.uViolet, violet[0], violet[1], violet[2]); gl.uniform3f(lu.uPaper, paper[0], paper[1], paper[2]);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.leafCount);
      this.stats.draws++;
    }
    gl.bindVertexArray(null);
    // (profile: a read back waits for the GPU to finish the sheet)
    if (flush) { const pixel = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); }
    this.stats.sheets++;
    return true;
  }
}
