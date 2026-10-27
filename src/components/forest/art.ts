// SVG is the source of truth. Parse once, retain Path2D geometry, then place
// rig parts at the simulation's pivots. Nothing is rasterized before drawing.
import type { Palette } from './palette';

type Color = 'none' | 'paper' | 'ink' | 'violet';
interface Mark { path: Path2D; fill: Color; stroke: Color; width: number; alpha: number }
export type Part = readonly Mark[];
class Drawing {
  private parts: Record<string, Part> = {};
  constructor(source: string) {
    const svg = new DOMParser().parseFromString(source, 'image/svg+xml');
    for (const group of svg.querySelectorAll('[data-part]')) {
      const marks: Mark[] = [];
      for (const p of group.querySelectorAll('path')) marks.push({
        path: new Path2D(p.getAttribute('d')!),
        fill: p.getAttribute('data-fill') as Color,
        stroke: p.getAttribute('data-stroke') as Color,
        width: Number(p.getAttribute('stroke-width')),
        alpha: Number(p.getAttribute('opacity') ?? 1),
      });
      this.parts[group.getAttribute('data-part')!] = marks;
    }
  }
  part(name: string) { return this.parts[name]; }
}
const source: Record<string, string> = JSON.parse(document.querySelector('[data-forest-art]')!.textContent!);
export const art = {
  bear: new Drawing(source['bear']), fox: new Drawing(source['fox']), deer: new Drawing(source['deer']),
  owl: new Drawing(source['owl']), pecker: new Drawing(source['woodpecker']),
  butterfly: new Drawing(source['butterfly']), firefly: new Drawing(source['firefly']),
  plants: new Drawing(source['botanical']), branch: new Drawing(source['branch']),
  trunks: [new Drawing(source['trunk-0']), new Drawing(source['trunk-1']), new Drawing(source['trunk-2'])],
};

/** Paint one SVG group. Parent alpha and transforms are always preserved. */
export function paint(ctx: CanvasRenderingContext2D, part: Part, pal: Palette, ink = pal.ink, weight = 1) {
  const alpha = ctx.globalAlpha;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let i = 0; i < part.length; i++) {
    const mark = part[i];
    ctx.globalAlpha = alpha * mark.alpha;
    if (mark.fill !== 'none') {
      ctx.fillStyle = mark.fill === 'paper' ? pal.bg : mark.fill === 'violet' ? pal.violet : ink;
      ctx.fill(mark.path);
    }
    if (mark.stroke !== 'none') {
      ctx.strokeStyle = mark.stroke === 'violet' ? pal.violet : ink;
      ctx.lineWidth = mark.width * weight;
      ctx.stroke(mark.path);
    }
  }
  ctx.globalAlpha = alpha;
}

export function place(ctx: CanvasRenderingContext2D, part: Part, pal: Palette, ink: string,
  x: number, y: number, angle = 0, sx = 1, sy = sx) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(sx, sy);
  paint(ctx, part, pal, ink, Math.max(1, Math.min(1.65, 1 / Math.abs(sx)))); ctx.restore();
}

/** Commands from the SVG bough, retained as numbers for batched pen strokes. */
const branchCommands = Array.from(new DOMParser().parseFromString(source.branch, 'image/svg+xml')
  .querySelectorAll('path'), (path) => path.getAttribute('d')!.match(/[MLQZ]|-?\d*\.?\d+/g)!);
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
