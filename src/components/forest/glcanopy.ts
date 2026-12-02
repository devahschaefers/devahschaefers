// The canopy on the GPU. Every bough and every leaf is a fixed vector shape
// moved rigidly by the wind (flora.ts `simulate`), so the shapes go to the GPU
// once and each frame only their poses do: base and angle per bough, place,
// angle and size per leaf. The GPU then draws each mark from its curves at
// whatever density the canvas has: a fragment's ink is worked out from its
// distance to the mark's quadratic curves (exact, round caps and joins) and,
// for the paper fills, the winding of the outline round it. Nothing is
// tessellated or rasterised ahead, so it is as sharp at 8x as at 1x.
//
// It matches the Canvas2D canopy's compositing: per depth, the boughs' paper
// fills, then their outlines, then their bark lines, each mark as one coverage
// (a stroke over itself is not darker); then each leaf in turn, its fill,
// outline and veins composed in the shader and laid over what is there. (Where
// two boughs of one depth cross, Canvas2D unions them and this lays one over
// the other; the only difference, a crossing a hair darker.)
//
// One WebGL2 context on a canvas of its own (a worker may hold only four), and
// the page's canvases take what it draws as ImageBitmaps (bitmaprenderer).
// They sit on a grid of equal tiles (equal so the GL canvas is not resized
// tile to tile); only the tiles the canopy reaches have one. A pinch changes
// each tile's density in place, on every viewport update, without moving it.

import { art } from './art';
import type { Flora } from './flora';
import { Layer, MAX_SIDE, Show, Tile, type Clip, type Rects, type SlotName, type Sync } from './layers';
import type { RGB } from './palette';
import type { Season } from './world';
import type { Surface } from './surface';

const WIDTHS = [2.9, 2.0, 1.35, 0.95];
/** segments per bough strip (the cover the fragments run on) */
const STRIP = 12;

// ── Shapes: SVG path data as segments [ax, ay, cx, cy] + [bx, by, kind, 0] (kind 1 quad, 0 line)

type Seg = [number, number, number, number, number, number, number];
function segments(d: string): Seg[] {
  const tok = d.match(/[MLQZmlqz]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const out: Seg[] = [];
  let i = 0, x = 0, y = 0, sx = 0, sy = 0, cmd = 'M';
  const num = () => Number(tok[i++]);
  while (i < tok.length) {
    if (/[A-Za-z]/.test(tok[i])) cmd = tok[i++];
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    if (C === 'Z') {
      if (x !== sx || y !== sy) out.push([x, y, sx, sy, (x + sx) / 2, (y + sy) / 2, 0]);
      x = sx; y = sy;
      continue;
    }
    if (C === 'M') { x = num() + (rel ? x : 0); y = num() + (rel ? y : 0); sx = x; sy = y; cmd = rel ? 'l' : 'L'; continue; }
    if (C === 'L') {
      const nx = num() + (rel ? x : 0), ny = num() + (rel ? y : 0);
      out.push([x, y, nx, ny, (x + nx) / 2, (y + ny) / 2, 0]); x = nx; y = ny; continue;
    }
    if (C === 'Q') {
      const bx = num() + (rel ? x : 0), by = num() + (rel ? y : 0), nx = num() + (rel ? x : 0), ny = num() + (rel ? y : 0);
      out.push([x, y, nx, ny, bx, by, 1]); x = nx; y = ny; continue;
    }
    throw new Error(`glcanopy: path command ${cmd}`);
  }
  return out;
}

interface Shape { outline: Seg[]; veins: Seg[]; ow: number; vw: number; oa: number; va: number }
function shape(name: string): Shape {
  const part = art.plants.part(name);
  const [o, v] = part;
  if (!o || !v || o.fill !== 'paper' || o.stroke !== 'ink' || v.fill !== 'none' || v.stroke !== 'ink') throw new Error(`glcanopy: ${name} is not fill+outline, veins`);
  return { outline: segments(o.d), veins: segments(v.d), ow: o.width, vw: v.width, oa: o.alpha, va: v.alpha };
}

// ── Shaders

const COMMON = /* glsl */ `
float dot2(vec2 v) { return dot(v, v); }
float dSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-12), 0.0, 1.0);
  return length(pa - ba * h);
}
// distance to a quadratic Bezier (after Inigo Quilez's sdBezier)
float dQuad(vec2 pos, vec2 A, vec2 B, vec2 C) {
  vec2 a = B - A, b = A - 2.0 * B + C, c = a * 2.0, d = A - pos;
  float bb = dot(b, b);
  if (bb < 1e-6 * max(dot(a, a), 1e-9)) return dSeg(pos, A, C);
  float kk = 1.0 / bb, kx = kk * dot(a, b), ky = kk * (2.0 * dot(a, a) + dot(d, b)) / 3.0, kz = kk * dot(d, a);
  float p = ky - kx * kx, q = kx * (2.0 * kx * kx - 3.0 * ky) + kz;
  float h = q * q + 4.0 * p * p * p, res;
  if (h >= 0.0) {
    h = sqrt(h);
    vec2 x = (vec2(h, -h) - q) / 2.0;
    vec2 uv = sign(x) * pow(abs(x), vec2(1.0 / 3.0));
    float t = clamp(uv.x + uv.y - kx, 0.0, 1.0);
    res = dot2(d + (c + b * t) * t);
  } else {
    float z = sqrt(-p);
    float v = acos(clamp(q / (p * z * 2.0), -1.0, 1.0)) / 3.0;
    float m = cos(v), n = sin(v) * 1.732050808;
    vec3 t = clamp(vec3(m + m, -n - m, n - m) * z - kx, 0.0, 1.0);
    res = min(dot2(d + (c + b * t.x) * t.x), dot2(d + (c + b * t.y) * t.y));
  }
  return sqrt(min(res, min(dot2(d), dot2(C - pos))));
}
// crossings of a rightward ray from p, signed (nonzero winding)
float wRoot(vec2 p, vec2 A, vec2 B, vec2 C, float t, float a, float b) {
  if (t < 0.0 || t >= 1.0) return 0.0;
  float mt = 1.0 - t;
  float x = mt * mt * A.x + 2.0 * mt * t * B.x + t * t * C.x;
  return x > p.x ? sign(2.0 * a * t + b) : 0.0;
}
float wQuad(vec2 p, vec2 A, vec2 B, vec2 C) {
  float a = A.y - 2.0 * B.y + C.y, b = 2.0 * (B.y - A.y), c = A.y - p.y;
  if (abs(a) < 1e-7 * (abs(b) + 1e-7)) return abs(b) > 1e-12 ? wRoot(p, A, B, C, -c / b, 0.0, b) : 0.0;
  float disc = b * b - 4.0 * a * c;
  if (disc < 0.0) return 0.0;
  float s = sqrt(disc);
  return wRoot(p, A, B, C, (-b - s) / (2.0 * a), a, b) + wRoot(p, A, B, C, (-b + s) / (2.0 * a), a, b);
}
float wLine(vec2 p, vec2 A, vec2 C) {
  if ((A.y <= p.y) == (C.y <= p.y)) return 0.0;
  float x = A.x + (p.y - A.y) / (C.y - A.y) * (C.x - A.x);
  return x > p.x ? sign(C.y - A.y) : 0.0;
}
// share of a pixel (1 px box) a pen hw px either side of the line covers, d px from it
float pen(float d, float hw) { return clamp(min(hw, d + 0.5) - max(-hw, d - 0.5), 0.0, 1.0); }
`;

const BOUGH_VS = /* glsl */ `#version 300 es
layout(location = 0) in vec2 aUV;
layout(location = 1) in vec3 iPose;
layout(location = 2) in vec3 iShape;
uniform vec2 uOrigin;
uniform float uDensity, uSide, uLine;
out vec2 vP;
flat out vec3 vShape;
void main() {
  float len = iShape.x, cu = iShape.y, w = iShape.z;
  float m = uLine * 0.5 + 1.5 / uDensity;
  float x = -m + aUV.x * (len + 2.0 * m);
  float xn = clamp(x / len, 0.0, 1.0);
  float h = 4.0 / 3.0 * w + 0.05 * abs(cu) * len + 0.5 + m;
  vec2 l = vec2(x, 2.0 * cu * len * xn * (1.0 - xn) + aUV.y * h);
  float c = cos(iPose.z), s = sin(iPose.z);
  vec2 d = (iPose.xy + vec2(l.x * c - l.y * s, l.x * s + l.y * c) - uOrigin) * uDensity / uSide;
  gl_Position = vec4(d.x * 2.0 - 1.0, 1.0 - d.y * 2.0, 0.0, 1.0);
  vP = l;
  vShape = iShape;
}`;

const BOUGH_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vP;
flat in vec3 vShape;
uniform vec4 uA[8];
uniform vec4 uB[8];
uniform ivec4 uR;
uniform int uPass;
uniform float uLine, uDensity;
uniform vec4 uColor;
out vec4 o;
${COMMON}
vec2 bend(vec2 q, float k) {
  float xn = q.x / 100.0;
  return vec2(xn * vShape.x, q.y * vShape.z / 3.0 + k * vShape.y * vShape.x * xn * (1.0 - xn));
}
void main() {
  int i0 = uPass == 2 ? uR.z : uR.x, i1 = uPass == 2 ? uR.w : uR.y;
  float d = 1e9, w = 0.0;
  for (int i = i0; i < i1; i++) {
    vec2 A = bend(uA[i].xy, 2.0), C = bend(uA[i].zw, 2.0);
    if (uB[i].z > 0.5) {
      vec2 B = bend(uB[i].xy, 4.0);
      d = min(d, dQuad(vP, A, B, C));
      if (uPass == 0) w += wQuad(vP, A, B, C);
    } else {
      d = min(d, dSeg(vP, A, C));
      if (uPass == 0) w += wLine(vP, A, C);
    }
  }
  d *= uDensity;
  float cov = uPass == 0 ? clamp(0.5 - (w != 0.0 ? -d : d), 0.0, 1.0) : pen(d, uLine * 0.5 * uDensity);
  float a = uColor.a * cov;
  o = vec4(uColor.rgb * a, a);
}`;

const LEAF_VS = /* glsl */ `#version 300 es
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 iLeaf;
layout(location = 2) in vec2 iStyle;
uniform vec4 uBox[2];
uniform vec4 uW[2];
uniform vec2 uOrigin;
uniform float uDensity, uSide;
out vec2 vP;
flat out vec4 vS;
void main() {
  int k = int(iStyle.x + 0.5);
  float sc = iLeaf.w, weight = clamp(1.0 / sc, 1.0, 1.65);
  float m = max(uW[k].x, uW[k].y) * weight * 0.5 + 1.5 / (sc * uDensity);
  vec4 b = uBox[k] + vec4(-m, -m, m, m);
  vec2 l = mix(b.xy, b.zw, aCorner);
  float c = cos(iLeaf.z) * sc, s = sin(iLeaf.z) * sc;
  vec2 d = (iLeaf.xy + vec2(l.x * c - l.y * s, l.x * s + l.y * c) - uOrigin) * uDensity / uSide;
  gl_Position = vec4(d.x * 2.0 - 1.0, 1.0 - d.y * 2.0, 0.0, 1.0);
  vP = l;
  vS = vec4(iStyle.x, iStyle.y, weight, sc);
}`;

const LEAF_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vP;
flat in vec4 vS;
uniform vec4 uA[40];
uniform vec4 uB[40];
uniform ivec4 uR[2];
uniform vec4 uW[2];
uniform float uDensity, uAlpha;
uniform vec3 uInk, uViolet, uPaper;
out vec4 o;
${COMMON}
void main() {
  int k = int(vS.x + 0.5);
  ivec4 r = uR[k];
  float dO = 1e9, w = 0.0, dV = 1e9;
  for (int i = r.x; i < r.y; i++) {
    vec2 A = uA[i].xy, C = uA[i].zw;
    if (uB[i].z > 0.5) { dO = min(dO, dQuad(vP, A, uB[i].xy, C)); w += wQuad(vP, A, uB[i].xy, C); }
    else { dO = min(dO, dSeg(vP, A, C)); w += wLine(vP, A, C); }
  }
  for (int i = r.z; i < r.w; i++) {
    vec2 A = uA[i].xy, C = uA[i].zw;
    dV = min(dV, uB[i].z > 0.5 ? dQuad(vP, A, uB[i].xy, C) : dSeg(vP, A, C));
  }
  float ppu = vS.w * uDensity, weight = vS.z;
  dO *= ppu; dV *= ppu;
  float covF = clamp(0.5 - (w != 0.0 ? -dO : dO), 0.0, 1.0);
  float covO = pen(dO, uW[k].x * weight * 0.5 * ppu);
  float covV = pen(dV, uW[k].y * weight * 0.5 * ppu);
  bool accent = vS.y > 0.5;
  float a = uAlpha * (accent ? 0.9 : 0.82);
  vec3 ink = accent ? uViolet : uInk;
  vec4 c = vec4(uPaper, 1.0) * (a * uW[k].z * covF);
  vec4 s = vec4(ink, 1.0) * (a * uW[k].z * covO);
  c = s + c * (1.0 - s.a);
  s = vec4(ink, 1.0) * (a * uW[k].w * covV);
  o = s + c * (1.0 - s.a);
}`;

function rgbOf(css: string): [number, number, number] {
  const m = css.match(/[\d.]+/g) ?? ['0', '0', '0'];
  return [Number(m[0]) / 255, Number(m[1]) / 255, Number(m[2]) / 255];
}
const rgb3 = (c: RGB): [number, number, number] => [c.r / 255, c.g / 255, c.b / 255];

type Loc = Record<string, WebGLUniformLocation | null>;

/** What the canopy looks like this frame, besides the flora's pose. */
export interface CanopyStyle { ink: string; violet: RGB; paper: RGB; lm: number; season: Season }

export class GlCanopy {
  /** true once the context is gone; the scene goes back to the Canvas2D canopy */
  lost = false;
  side = 0;
  private gl: WebGL2RenderingContext;
  private canvas: OffscreenCanvas;
  private pb: WebGLProgram; private pl: WebGLProgram;
  private ub: Loc; private ul: Loc;
  private vaoB: WebGLVertexArrayObject; private vaoL: WebGLVertexArrayObject;
  private pose: WebGLBuffer; private shapeBuf: WebGLBuffer; private leafBuf: WebGLBuffer;
  private flora: Flora | null = null;
  private order = new Int32Array(0);
  private depthAt = [0, 0, 0, 0];
  private poseData = new Float32Array(0);
  private leafData = new Float32Array(0);
  private leaves = 0;
  private style: CanopyStyle | null = null;
  /** for inspect(): GL draw calls and bitmaps handed over in the last frame */
  stats = { draws: 0, tiles: 0, leaves: 0, boughs: 0 };

  static create(): GlCanopy | null {
    if (typeof OffscreenCanvas === 'undefined') return null;
    try {
      const canvas = new OffscreenCanvas(1, 1);
      const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false }) as WebGL2RenderingContext | null;
      if (!gl || typeof canvas.transferToImageBitmap !== 'function') return null;
      return new GlCanopy(canvas, gl);
    } catch (e) {
      console.warn('forest: no WebGL2 canopy', e);
      return null;
    }
  }

  private constructor(canvas: OffscreenCanvas, gl: WebGL2RenderingContext) {
    this.canvas = canvas; this.gl = gl;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    const prog = (vs: string, fs: string) => {
      const p = gl.createProgram()!;
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('glcanopy shader: ' + gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('glcanopy link: ' + gl.getProgramInfoLog(p));
      return p;
    };
    const locs = (p: WebGLProgram, names: string[]): Loc => Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)]));
    this.pb = prog(BOUGH_VS, BOUGH_FS);
    this.pl = prog(LEAF_VS, LEAF_FS);
    this.ub = locs(this.pb, ['uOrigin', 'uDensity', 'uSide', 'uLine', 'uA', 'uB', 'uR', 'uPass', 'uColor']);
    this.ul = locs(this.pl, ['uOrigin', 'uDensity', 'uSide', 'uBox', 'uW', 'uA', 'uB', 'uR', 'uAlpha', 'uInk', 'uViolet', 'uPaper']);

    // The bough template (art.ts `bough`): x in percent of the length, y in thirds of the width.
    const branch = art.branch.part('branch');
    const bo = segments(branch[0].d), bd = segments(branch[1].d);
    const bsegs = [...bo, ...bd];
    gl.useProgram(this.pb);
    gl.uniform4fv(this.ub.uA, bsegs.flatMap((s) => [s[0], s[1], s[2], s[3]]));
    gl.uniform4fv(this.ub.uB, bsegs.flatMap((s) => [s[4], s[5], s[6], 0]));
    gl.uniform4i(this.ub.uR, 0, bo.length, bo.length, bsegs.length);

    // The two leaf masters, as Stamper draws them.
    const shapes = [shape('leaf'), shape('oak')];
    const lsegs: Seg[] = [], ranges: number[] = [], boxes: number[] = [], widths: number[] = [];
    for (const sh of shapes) {
      ranges.push(lsegs.length, lsegs.length + sh.outline.length);
      lsegs.push(...sh.outline);
      ranges.push(lsegs.length, lsegs.length + sh.veins.length);
      lsegs.push(...sh.veins);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const s of [...sh.outline, ...sh.veins]) for (const [x, y] of [[s[0], s[1]], [s[2], s[3]], [s[4], s[5]]]) {
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
      boxes.push(x0, y0, x1, y1);
      widths.push(sh.ow, sh.vw, sh.oa, sh.va);
    }
    if (lsegs.length > 40) throw new Error('glcanopy: leaf masters too long');
    gl.useProgram(this.pl);
    gl.uniform4fv(this.ul.uA, lsegs.flatMap((s) => [s[0], s[1], s[2], s[3]]));
    gl.uniform4fv(this.ul.uB, lsegs.flatMap((s) => [s[4], s[5], s[6], 0]));
    gl.uniform4iv(this.ul.uR, ranges);
    gl.uniform4fv(this.ul.uBox, boxes);
    gl.uniform4fv(this.ul.uW, widths);

    // Vertex data: the strip and the quad are shared by every instance.
    const strip: number[] = [];
    for (let k = 0; k <= STRIP; k++) strip.push(k / STRIP, -1, k / STRIP, 1);
    const buf = (data: Float32Array | null, usage: number) => {
      const b = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      if (data) gl.bufferData(gl.ARRAY_BUFFER, data, usage);
      return b;
    };
    this.pose = buf(null, gl.DYNAMIC_DRAW);
    this.shapeBuf = buf(null, gl.STATIC_DRAW);
    this.leafBuf = buf(null, gl.DYNAMIC_DRAW);
    this.vaoB = gl.createVertexArray()!;
    gl.bindVertexArray(this.vaoB);
    buf(Float32Array.from(strip), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2); gl.vertexAttribDivisor(2, 1);
    this.vaoL = gl.createVertexArray()!;
    gl.bindVertexArray(this.vaoL);
    buf(Float32Array.from([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.leafBuf);
    gl.enableVertexAttribArray(1); gl.vertexAttribDivisor(1, 1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(2); gl.vertexAttribDivisor(2, 1); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 24, 16);
    gl.bindVertexArray(null);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
  }

  /** Dev: lose the context, as a GPU reset would (the scene falls back to Canvas2D). */
  loseForTest() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }

  /** bytes of the GL canvas's drawing buffer */
  get bytes() { return this.canvas.width * this.canvas.height * 4; }

  /** A new layout: the boughs' shapes, by depth (each depth is drawn as Canvas2D draws it, in index order). */
  private prepare(f: Flora) {
    const gl = this.gl;
    this.flora = f;
    const order: number[] = [];
    for (let d = 0; d <= 3; d++) {
      this.depthAt[d] = order.length;
      for (let i = 0; i < f.n; i++) if (f.depth[i] === d) order.push(i);
    }
    this.order = Int32Array.from(order);
    const shape = new Float32Array(order.length * 3);
    order.forEach((i, k) => { shape[k * 3] = f.len[i]; shape[k * 3 + 1] = f.curve[i]; shape[k * 3 + 2] = WIDTHS[f.depth[i]] * .9; });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.shapeBuf);
    gl.bufferData(gl.ARRAY_BUFFER, shape, gl.STATIC_DRAW);
    this.poseData = new Float32Array(order.length * 3);
    this.leafData = new Float32Array(f.ln * 6);
  }

  /** This frame's poses to the GPU (once a frame, before the tiles are drawn). */
  frame(f: Flora, style: CanopyStyle) {
    if (f !== this.flora) this.prepare(f);
    const gl = this.gl, { order, poseData } = this;
    for (let k = 0; k < order.length; k++) {
      const i = order[k];
      poseData[k * 3] = f.bx[i]; poseData[k * 3 + 1] = f.by[i]; poseData[k * 3 + 2] = f.ang[i];
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pose);
    gl.bufferData(gl.ARRAY_BUFFER, poseData, gl.DYNAMIC_DRAW);
    // The leaves Canvas2D would stamp (flora.drawLeaves), in its order.
    const keep = style.season === 'winter' ? .16 : 1;
    const colored = style.season === 'autumn' || style.season === 'spring';
    const { W, H } = f.L, ld = this.leafData;
    let n = 0;
    for (let j = 0; j < f.ln; j++) {
      if ((f.lPhase[j] * .1) % 1 > keep) continue;
      const x = f.lX[j], y = f.lY[j], sc = f.lSize[j] / 20, m = 26 * sc;
      if (x < -m || x > W + m || y < -m || y > H + m) continue;
      const o = n * 6;
      ld[o] = x; ld[o + 1] = y; ld[o + 2] = f.lA[j]; ld[o + 3] = sc;
      ld[o + 4] = j % 5 === 0 ? 1 : 0;
      ld[o + 5] = f.lViolet[j] && (colored || j % 9 === 0) ? 1 : 0;
      n++;
    }
    this.leaves = n;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.leafBuf);
    gl.bufferData(gl.ARRAY_BUFFER, ld.subarray(0, n * 6), gl.DYNAMIC_DRAW);
    this.style = style;
    this.stats.draws = 0; this.stats.tiles = 0; this.stats.leaves = n; this.stats.boughs = order.length;
  }

  /** Draw the screen-px square (x0, y0) + side/density at `density`, and hand it over. */
  render(x0: number, y0: number, density: number, side: number, flush = false): ImageBitmap {
    const gl = this.gl, st = this.style!, c = this.canvas;
    if (c.width !== side || c.height !== side) { c.width = side; c.height = side; }
    this.side = side;
    gl.viewport(0, 0, side, side);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const ink = rgbOf(st.ink), alpha = 0.9 * st.lm;

    gl.useProgram(this.pb);
    gl.bindVertexArray(this.vaoB);
    const ub = this.ub;
    gl.uniform2f(ub.uOrigin, x0, y0); gl.uniform1f(ub.uDensity, density); gl.uniform1f(ub.uSide, side);
    for (let d = 0; d <= 2; d++) {
      const start = this.depthAt[d], count = this.depthAt[d + 1] - start;
      if (!count) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pose); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 12, start * 12);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.shapeBuf); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 12, start * 12);
      // flora.drawBranches: paper fill, the outline, the bark lines at .65.
      const passes: [number, number, number[], number][] = [
        [0, d === 0 ? .95 : .65, rgb3(st.paper), alpha],
        [1, d === 0 ? .95 : .65, ink, alpha],
        [2, .5, ink, alpha * .65],
      ];
      for (const [pass, line, col, a] of passes) {
        gl.uniform1i(ub.uPass, pass); gl.uniform1f(ub.uLine, line); gl.uniform4f(ub.uColor, col[0], col[1], col[2], a);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * (STRIP + 1), count);
        this.stats.draws++;
      }
    }
    if (this.leaves) {
      gl.useProgram(this.pl);
      gl.bindVertexArray(this.vaoL);
      const ul = this.ul, v = rgb3(st.violet), p = rgb3(st.paper);
      gl.uniform2f(ul.uOrigin, x0, y0); gl.uniform1f(ul.uDensity, density); gl.uniform1f(ul.uSide, side);
      gl.uniform1f(ul.uAlpha, st.lm);
      gl.uniform3f(ul.uInk, ink[0], ink[1], ink[2]); gl.uniform3f(ul.uViolet, v[0], v[1], v[2]); gl.uniform3f(ul.uPaper, p[0], p[1], p[2]);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.leaves);
      this.stats.draws++;
    }
    gl.bindVertexArray(null);
    if (flush) { const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
    this.stats.tiles++;
    return c.transferToImageBitmap();
  }
}

/** A page canvas that shows the GL canvas's bitmaps (bitmaprenderer), sized by what it was given. */
export class GlTile extends Tile {
  private br: ImageBitmapRenderingContext | null = null;
  bw = 0;
  bh = 0;
  constructor(id: number, s: Surface) { super(id, s); }
  get bytes() { return this.bw * this.bh * 4; }
  set(x: number, y: number, bw: number, bh: number, scale: number) {
    this.bw = bw; this.bh = bh;
    this.x = x; this.y = y; this.w = bw / scale; this.h = bh / scale; this.scale = scale;
    this.moved = true;
  }
  put(b: ImageBitmap) {
    this.br ??= this.s.getContext('bitmaprenderer') as ImageBitmapRenderingContext;
    this.br.transferFromImageBitmap(b);
    this.inked = true;
  }
  wipe() {
    if (!this.inked) return;
    this.br?.transferFromImageBitmap(null);
    this.inked = false;
  }
  release() { this.wipe(); this.key = ''; this.bw = this.bh = 0; }
}

/**
 * The canopy's canvases: a grid of equal squares of `side` screen px over the
 * viewport, a canvas on each square the canopy reaches (and, pinched, that is
 * in view). Drawn at `scale` (the screen's density times the pinch): a new
 * pinch redraws each square at the new density in place, so long as a square
 * stays between half and twice `T0` device px; past that, or once the pinch
 * settles off the grid, the squares are laid out again (and swapped as the
 * page shows the new ones, like every other layer's).
 */
export class GlCanopyLayer extends Layer {
  readonly show = Show.Top;
  scale = 1;
  /** device px on a side of every canvas, and screen px on a side of a grid square */
  T = 0;
  G = 0;
  private W = 0;
  private H = 0;
  private nx = 0;
  private ny = 0;
  private grid = '';
  private span = [0, 0, 0, 0];
  private on = new Uint8Array(0);
  private dirty = false;

  constructor(name: SlotName, ask: (name: SlotName, n: number) => void, sync: Sync, readonly T0: number, private readonly reserve = 6) {
    super(name, ask, sync);
  }

  /**
   * The viewport (screen px), the density, the part in view (all without a
   * clip), and whether the density must land exactly on the grid (no pinch,
   * or a settled one). True when the grid or the part is new, so the canopy's
   * cells are marked again.
   */
  size(W: number, H: number, density: number, clip: Clip | null, exact: boolean): boolean {
    let T = Math.round(this.G * density);
    const fits = this.G > 0 && W === this.W && H === this.H && T >= this.T0 / 2 && T <= Math.min(MAX_SIDE, this.T0 * 2)
      && (!exact || Math.abs(this.G * density - T) < 1e-3);
    let changed = false;
    if (!fits) {
      T = this.T0;
      this.G = T / density; this.W = W; this.H = H;
      this.nx = Math.ceil(W / this.G - 1e-6); this.ny = Math.ceil(H / this.G - 1e-6);
      this.grid = `${this.G} ${this.nx} ${this.ny}`;
      this.on = new Uint8Array(this.nx * this.ny);
      this.span = [-1, -1, -1, -1];
      this.dirty = changed = true;
    }
    this.T = T; this.scale = density;
    const { G, nx, ny } = this;
    const span = clip
      ? [Math.max(0, Math.floor(clip.x0 / G)), Math.max(0, Math.floor(clip.y0 / G)), Math.min(nx, Math.ceil(clip.x1 / G)), Math.min(ny, Math.ceil(clip.y1 / G))]
      : [0, 0, nx, ny];
    if (span.some((v, i) => v !== this.span[i])) {
      this.span = span;
      const [i0, j0, i1, j1] = span, on = this.on;
      for (let k = 0; k < on.length; k++) {
        const i = k % nx, j = (k / nx) | 0;
        if (on[k] && (i < i0 || i >= i1 || j < j0 || j >= j1)) on[k] = 0;
      }
      this.dirty = changed = true;
    }
    return changed;
  }

  /** Something will be drawn in (x0, y0)-(x1, y1), screen px. */
  want = (x0: number, y0: number, x1: number, y1: number) => {
    const G = this.G, nx = this.nx, [si0, sj0, si1, sj1] = this.span;
    const i0 = Math.max(si0, Math.floor(x0 / G)), i1 = Math.min(si1 - 1, Math.floor(x1 / G));
    const j0 = Math.max(sj0, Math.floor(y0 / G)), j1 = Math.min(sj1 - 1, Math.floor(y1 / G));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const k = j * nx + i;
        if (!this.on[k]) { this.on[k] = 1; this.dirty = true; }
      }
    }
  };

  /** Forget every square (a new layout). */
  clear() { this.on.fill(0); this.dirty = true; }

  get cells(): [number, number] { let n = 0; for (const v of this.on) n += v; return [n, this.on.length]; }
  get ready() { return !this.dirty; }
  protected arrived() { this.dirty = true; }

  private assign() {
    const rects: Rects = new Map();
    const { on, nx, G, T, grid } = this;
    for (let k = 0; k < on.length; k++) {
      if (!on[k]) continue;
      const i = k % nx, j = (k / nx) | 0;
      rects.set(`${grid}|${i} ${j}`, [i * G, j * G, T, T]);
    }
    if (!this.fit(rects, this.scale)) return;
    this.dirty = false;
    this.stock(this.reserve);
  }

  /** Draw every canvas in use (on the old ones until new ones can all be had). */
  draw(gl: GlCanopy, flush = false) {
    if (this.dirty) this.assign();
    const pre = this.grid + '|', tiles = this.tiles as GlTile[];
    for (let k = 0; k < tiles.length; k++) {
      const t = tiles[k];
      // in place: same square, the new density
      if (t.key.startsWith(pre) && (t.bw !== this.T || t.scale !== this.scale)) t.set(t.x, t.y, this.T, this.T, this.scale);
      // (profile: one read back after the last tile waits for all of them)
      t.put(gl.render(t.x, t.y, t.scale, t.bw, flush && k === tiles.length - 1));
      t.show(true);
    }
  }

  hide() {
    if (this.dirty) this.assign();
    for (const t of this.tiles) { t.wipe(); t.show(false); }
    this.sig = '';
  }
}
