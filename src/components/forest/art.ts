// SVG is the source of truth. Parse once, retain Path2D geometry, then place
// rig parts at the simulation's pivots. Nothing is rasterized before drawing.
import type { Palette } from './palette';
import bearSvg from '../../../public/worlds/forest/bear.svg?raw';
import foxSvg from '../../../public/worlds/forest/fox.svg?raw';
import deerSvg from '../../../public/worlds/forest/deer.svg?raw';
import owlSvg from '../../../public/worlds/forest/owl.svg?raw';
import woodpeckerSvg from '../../../public/worlds/forest/woodpecker.svg?raw';
import butterflySvg from '../../../public/worlds/forest/butterfly.svg?raw';
import fireflySvg from '../../../public/worlds/forest/firefly.svg?raw';
import botanicalSvg from '../../../public/worlds/forest/botanical.svg?raw';
import branchSvg from '../../../public/worlds/forest/branch.svg?raw';
import trunk0Svg from '../../../public/worlds/forest/trunk-0.svg?raw';
import trunk1Svg from '../../../public/worlds/forest/trunk-1.svg?raw';
import trunk2Svg from '../../../public/worlds/forest/trunk-2.svg?raw';

type Color = 'none' | 'paper' | 'ink' | 'violet';
interface Mark { path: Path2D; d: string; fill: Color; stroke: Color; width: number; alpha: number }
export type Part = readonly Mark[];

type Attrs = Record<string, string>;
/**
 * The masters are our own flat SVG, read with a small tag scanner rather than
 * DOMParser, which a worker does not have. Like `group.querySelectorAll('path')`
 * it gives every <path> under each [data-part] element, in document order.
 */
function scan(source: string): { parts: Record<string, Attrs[]>; paths: Attrs[] } {
  const parts: Record<string, Attrs[]> = {}, paths: Attrs[] = [];
  const open: (string | null)[] = [];
  const body = source.replace(/<!--[\s\S]*?-->/g, '').replace(/<[?!][\s\S]*?>/g, '');
  for (const m of body.matchAll(/<(\/?)([\w:-]+)((?:[^>"]|"[^"]*")*?)(\/?)>/g)) {
    if (m[1]) { open.pop(); continue; }
    const a: Attrs = {};
    for (const at of m[3].matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)) a[at[1]] = at[2];
    if (m[2] === 'path') {
      paths.push(a);
      for (const p of open) if (p) parts[p].push(a);
    }
    const part = a['data-part'] ?? null;
    if (part) parts[part] = [];
    if (!m[4]) open.push(part);
  }
  return { parts, paths };
}

class Drawing {
  private parts: Record<string, Part> = {};
  constructor(source: string) {
    for (const [name, paths] of Object.entries(scan(source).parts)) {
      this.parts[name] = paths.map((p) => ({
        path: new Path2D(p.d),
        d: p.d,
        fill: p['data-fill'] as Color,
        stroke: p['data-stroke'] as Color,
        width: Number(p['stroke-width'] ?? null),
        alpha: Number(p.opacity ?? 1),
      }));
    }
  }
  part(name: string) { return this.parts[name]; }
}
// The masters ride in this module rather than in each page's HTML: the bundle
// is fetched once and cached, where an inline copy was ~76 KB re-downloaded
// and re-parsed on every navigation.
const source: Record<string, string> = {
  'bear': bearSvg,
  'fox': foxSvg,
  'deer': deerSvg,
  'owl': owlSvg,
  'woodpecker': woodpeckerSvg,
  'butterfly': butterflySvg,
  'firefly': fireflySvg,
  'botanical': botanicalSvg,
  'branch': branchSvg,
  'trunk-0': trunk0Svg,
  'trunk-1': trunk1Svg,
  'trunk-2': trunk2Svg,
};
export const art = {
  bear: new Drawing(source['bear']), fox: new Drawing(source['fox']), deer: new Drawing(source['deer']),
  owl: new Drawing(source['owl']), pecker: new Drawing(source['woodpecker']),
  butterfly: new Drawing(source['butterfly']), firefly: new Drawing(source['firefly']),
  plants: new Drawing(source['botanical']), branch: new Drawing(source['branch']),
  trunks: [new Drawing(source['trunk-0']), new Drawing(source['trunk-1']), new Drawing(source['trunk-2'])],
};

/**
 * Paint one SVG group. Parent alpha and transforms are always preserved.
 * Canvas state is only touched when it actually changes between marks: a
 * fern is fifty marks in one ink, and the setters were a third of the frame.
 */
export function paint(ctx: CanvasRenderingContext2D, part: Part, pal: Palette, ink = pal.ink, weight = 1) {
  const alpha = ctx.globalAlpha;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  let a = alpha, fill = '', stroke = '', width = -1;
  for (let i = 0; i < part.length; i++) {
    const mark = part[i];
    const ma = alpha * mark.alpha;
    if (ma !== a) { ctx.globalAlpha = ma; a = ma; }
    if (mark.fill !== 'none') {
      const f = mark.fill === 'paper' ? pal.bg : mark.fill === 'violet' ? pal.violet : ink;
      if (f !== fill) { ctx.fillStyle = f; fill = f; }
      ctx.fill(mark.path);
    }
    if (mark.stroke !== 'none') {
      const st = mark.stroke === 'violet' ? pal.violet : ink;
      if (st !== stroke) { ctx.strokeStyle = st; stroke = st; }
      const w = mark.width * weight;
      if (w !== width) { ctx.lineWidth = w; width = w; }
      ctx.stroke(mark.path);
    }
  }
  if (a !== alpha) ctx.globalAlpha = alpha;
}

/**
 * Many small copies of one or two parts (the canopy's leaves): one
 * setTransform per copy instead of save/translate/rotate/scale/restore, and
 * the same change-only state as `paint`, carried across the whole run.
 * Call `begin` once, `put` per copy, `end` to restore the transform.
 */
export class Stamper {
  private A = 1; private B = 0; private C = 0; private D = 1; private E = 0; private F = 0;
  private a = -1; private fill = ''; private stroke = ''; private width = -1;
  private ctx!: CanvasRenderingContext2D;
  private pal!: Palette;

  begin(ctx: CanvasRenderingContext2D, pal: Palette) {
    const m = ctx.getTransform();
    this.A = m.a; this.B = m.b; this.C = m.c; this.D = m.d; this.E = m.e; this.F = m.f;
    this.ctx = ctx; this.pal = pal;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    this.a = -1; this.fill = ''; this.stroke = ''; this.width = -1;
  }

  put(part: Part, ink: string, alpha: number, x: number, y: number, angle: number, scale: number) {
    const { ctx, pal, A, B, C, D } = this;
    const c = Math.cos(angle) * scale, s = Math.sin(angle) * scale;
    ctx.setTransform(A * c + C * s, B * c + D * s, C * c - A * s, D * c - B * s, A * x + C * y + this.E, B * x + D * y + this.F);
    const weight = Math.max(1, Math.min(1.65, 1 / scale));
    for (let i = 0; i < part.length; i++) {
      const mark = part[i];
      const ma = alpha * mark.alpha;
      if (ma !== this.a) { ctx.globalAlpha = ma; this.a = ma; }
      if (mark.fill !== 'none') {
        const f = mark.fill === 'paper' ? pal.bg : mark.fill === 'violet' ? pal.violet : ink;
        if (f !== this.fill) { ctx.fillStyle = f; this.fill = f; }
        ctx.fill(mark.path);
      }
      if (mark.stroke !== 'none') {
        const st = mark.stroke === 'violet' ? pal.violet : ink;
        if (st !== this.stroke) { ctx.strokeStyle = st; this.stroke = st; }
        const w = mark.width * weight;
        if (w !== this.width) { ctx.lineWidth = w; this.width = w; }
        ctx.stroke(mark.path);
      }
    }
  }

  end() {
    this.ctx.setTransform(this.A, this.B, this.C, this.D, this.E, this.F);
    this.ctx.globalAlpha = 1;
  }
}

export function place(ctx: CanvasRenderingContext2D, part: Part, pal: Palette, ink: string,
  x: number, y: number, angle = 0, sx = 1, sy = sx) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(sx, sy);
  paint(ctx, part, pal, ink, Math.max(1, Math.min(1.65, 1 / Math.abs(sx)))); ctx.restore();
}

/** Commands from the SVG bough, retained as numbers for batched pen strokes. */
const branchCommands = scan(source.branch).paths.map((path) => path.d.match(/[MLQZ]|-?\d*\.?\d+/g)!);
export type BranchInk = readonly Float32Array[];

export function bough(length: number, curve: number, width: number): BranchInk {
  return branchCommands.map((tokens) => {
    const points: number[] = [];
    for (let i = 0; i < tokens.length;) {
      const command = tokens[i++];
      const op = command === 'M' ? 0 : command === 'L' ? 1 : command === 'Q' ? 2 : 3;
      points.push(op);
      const pairs = op === 3 ? 0 : op === 2 ? 2 : 1;
      for (let j = 0; j < pairs; j++) {
        const x = Number(tokens[i++]) / 100, y = Number(tokens[i++]);
        const bend = (op === 2 && j === 0 ? 4 : 2) * curve * length * x * (1 - x);
        points.push(x * length, y * width / 3 + bend);
      }
    }
    return Float32Array.from(points);
  });
}

/** Append a cached SVG part to the current path without allocating per frame. */
export function appendBough(ctx: CanvasRenderingContext2D, p: Float32Array,
  x: number, y: number, angle: number) {
  const c = Math.cos(angle), s = Math.sin(angle);
  for (let i = 0; i < p.length;) {
    const op = p[i++];
    if (op === 3) { ctx.closePath(); continue; }
    const px = p[i++], py = p[i++];
    if (op === 0) ctx.moveTo(x + px * c - py * s, y + px * s + py * c);
    else if (op === 1) ctx.lineTo(x + px * c - py * s, y + px * s + py * c);
    else {
      const qx = p[i++], qy = p[i++];
      ctx.quadraticCurveTo(x + px * c - py * s, y + px * s + py * c,
        x + qx * c - qy * s, y + qx * s + qy * c);
    }
  }
}

// ── The same marks as SVG markup, for the scenery that the page shows as
// vectors (trunks, boughs and leaves): the browser rasterises them at the
// screen's own density, whatever it is, and keeps the result.

/** Colours for SVG marks: CSS colour expressions (var() allowed). */
export interface SvgInk { ink: string; paper: string; violet: string }

const n2 = (v: number) => Math.round(v * 100) / 100;
export const svgNum = n2;

function svgStyle(mark: Mark, c: SvgInk, alpha: string, weight: string): string {
  const col = (k: Color) => k === 'paper' ? c.paper : k === 'violet' ? c.violet : c.ink;
  const a = mark.alpha === 1 ? alpha : `calc(${alpha} * ${mark.alpha})`;
  let st = mark.fill === 'none' ? 'fill:none' : `fill:${col(mark.fill)};fill-opacity:${a}`;
  if (mark.stroke !== 'none') st += `;stroke:${col(mark.stroke)};stroke-opacity:${a};stroke-width:${weight === '1' ? mark.width : `calc(${weight} * ${mark.width})`}`;
  return st;
}

/**
 * One SVG group as path markup. `alpha` and `weight` are CSS number
 * expressions; per mark they multiply in the mark's own opacity and width,
 * as `paint` does with globalAlpha and lineWidth.
 */
export function svgPart(part: Part, c: SvgInk, alpha: string, weight = '1'): string {
  let out = '';
  for (const mark of part) out += `<path d="${mark.d}" style="${svgStyle(mark, c, alpha, weight)}"/>`;
  return out;
}

/** An SVG transform for translate(x, y) rotate(angle) scale(sx, sy). */
export function svgMatrix(x: number, y: number, angle: number, sx: number, sy = sx): string {
  const c = Math.cos(angle), s = Math.sin(angle);
  return `matrix(${n2(c * sx * 1000) / 1000} ${n2(s * sx * 1000) / 1000} ${n2(-s * sy * 1000) / 1000} ${n2(c * sy * 1000) / 1000} ${n2(x)} ${n2(y)})`;
}

/** The bough outline of `appendBough` as SVG path data. */
export function boughD(p: Float32Array, x: number, y: number, angle: number): string {
  const c = Math.cos(angle), s = Math.sin(angle);
  let d = '';
  for (let i = 0; i < p.length;) {
    const op = p[i++];
    if (op === 3) { d += 'Z'; continue; }
    const px = p[i++], py = p[i++];
    const X = n2(x + px * c - py * s), Y = n2(y + px * s + py * c);
    if (op === 0) d += `M${X} ${Y}`;
    else if (op === 1) d += `L${X} ${Y}`;
    else {
      const qx = p[i++], qy = p[i++];
      d += `Q${X} ${Y} ${n2(x + qx * c - qy * s)} ${n2(y + qx * s + qy * c)}`;
    }
  }
  return d;
}
