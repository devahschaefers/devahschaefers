// SVG is the source of truth. Parse once, retain Path2D geometry, then place
// rig parts at the simulation's pivots. Nothing is rasterized before drawing.
import bearSource from '../../../public/worlds/forest/bear.svg?raw';
import foxSource from '../../../public/worlds/forest/fox.svg?raw';
import deerSource from '../../../public/worlds/forest/deer.svg?raw';
import owlSource from '../../../public/worlds/forest/owl.svg?raw';
import peckerSource from '../../../public/worlds/forest/woodpecker.svg?raw';
import butterflySource from '../../../public/worlds/forest/butterfly.svg?raw';
import fireflySource from '../../../public/worlds/forest/firefly.svg?raw';
import botanicalSource from '../../../public/worlds/forest/botanical.svg?raw';
import branchSource from '../../../public/worlds/forest/branch.svg?raw';
import trunk0 from '../../../public/worlds/forest/trunk-0.svg?raw';
import trunk1 from '../../../public/worlds/forest/trunk-1.svg?raw';
import trunk2 from '../../../public/worlds/forest/trunk-2.svg?raw';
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
export const art = {
  bear: new Drawing(bearSource), fox: new Drawing(foxSource), deer: new Drawing(deerSource),
  owl: new Drawing(owlSource), pecker: new Drawing(peckerSource),
  butterfly: new Drawing(butterflySource), firefly: new Drawing(fireflySource),
  plants: new Drawing(botanicalSource), branch: new Drawing(branchSource),
  trunks: [new Drawing(trunk0), new Drawing(trunk1), new Drawing(trunk2)],
};

/** Paint one SVG group. Parent alpha and transforms are always preserved. */
export function paint(ctx: CanvasRenderingContext2D, part: Part, pal: Palette, ink = pal.ink) {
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
      ctx.lineWidth = mark.width;
      ctx.stroke(mark.path);
    }
  }
  ctx.globalAlpha = alpha;
}

export function place(ctx: CanvasRenderingContext2D, part: Part, pal: Palette, ink: string,
  x: number, y: number, angle = 0, sx = 1, sy = sx) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(sx, sy);
  paint(ctx, part, pal, ink); ctx.restore();
}

/** Bend the authored tapered bough to the branch's quadratic centerline once.
 * The live wind rotates this cached contour, including every bark stroke. */
export function bough(length: number, curve: number, width: number): Part {
  const k = curve * length;
  return [
    { path: new Path2D(`M0 ${-width} Q${length / 2} ${k - width * .55} ${length} 0 Q${length / 2} ${k + width * .55} 0 ${width}Z`), fill:'paper', stroke:'ink', width:.7, alpha:1 },
    { path: new Path2D(`M4 ${width * .25} Q${length * .32} ${k * .75} ${length * .7} ${k * .42}`), fill:'none', stroke:'ink', width:.45, alpha:.6 },
  ];
}
