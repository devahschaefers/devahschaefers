// What the objects on the Work tree are drawn on. A drawing is made of shapes
// and lines in layers, the higher in front, in units of about a sixth of a
// centimetre with y up from the foot, and comes out as SVG in the site's own
// pen: warm grey line on dark paper, violet only as a small accent (the
// colours are in components/work/WorkTree.astro).

import type { Point } from './curves';

/** One drawing's marks: how strong the pen is, how light the paper, how far each leans to violet (0-1). */
export interface Ink {
  /** pen width, in ordinary pens */
  pen: number;
  /** 0 the night, 1 a lit page */
  paper: number;
  violet: number;
}

/** The pens every object is drawn with, so that they are all in one hand. */
export const LINE = {
  /** round the outside of a thing */
  edge: { pen: 1.3 },
  /** where one part of it meets another */
  part: { pen: 0.95 },
  /** what is on it */
  mark: { pen: 0.8 },
  /** its shade */
  shade: { pen: 0.62 },
  /** only to be seen from near by */
  fine: { pen: 0.55 },
} satisfies Record<string, Partial<Ink>>;

/** What the objects are made of. */
export const STUFF = {
  dark: { paper: 0.06 },
  wood: { paper: 0.4 },
  paper: { paper: 0.92 },
  card: { paper: 0.66 },
  violet: { paper: 0.7, violet: 0.95 },
  lilac: { paper: 0.7, violet: 0.4 },
} satisfies Record<string, Partial<Ink>>;

export interface Dice {
  (): number;
  between(lo: number, hi: number): number;
  /** a number in (-spread, spread) */
  about(spread: number): number;
  chance(p: number): boolean;
}

/** The dice the drawings were made with (their hatching depends on the exact numbers). */
function dice(seed: number): Dice {
  let state = seed >>> 0;
  const roll = (() => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }) as Dice;
  roll.between = (lo, hi) => lo + (hi - lo) * roll();
  roll.about = (spread) => (roll() * 2 - 1) * spread;
  roll.chance = (p) => roll() < p;
  return roll;
}

/** Violet from this much on is drawn in the accent. */
const VIOLET = 0.5;
/** Paper darker than this is a hole in the thing. */
const HOLE = 0.1;
/** The thinnest pen, and how much lighter the pens are here than the drawings give them, screen px. */
const THINNEST = 0.75;
const PEN_SHARE = 0.95;
/** A ring's line lies just in front of its own paper. */
const LINE_LIFT = 0.01;

export class Easel {
  private angle = 0;
  private pivot: Point = [0, 0];
  private marks: { layer: number; svg: string }[] = [];
  readonly roll = dice(1);

  /** `unit`: CSS px in one unit. */
  constructor(private readonly unit: number) {}

  private path(points: readonly Point[], closed: boolean): string {
    const c = Math.cos(this.angle), s = Math.sin(this.angle), [px, py] = this.pivot;
    let d = '', before = '';
    for (const [x, y] of points) {
      const dx = x - px, dy = y - py;
      const at = `${((px + dx * c - dy * s) * this.unit).toFixed(1)} ${(-(py + dx * s + dy * c) * this.unit).toFixed(1)}`.replace(/\.0(?= |$)/g, '').replace('-0 ', '0 ');
      // Points closer than the last decimal say nothing.
      if (at !== before) d += (d ? 'L' : 'M') + at;
      before = at;
    }
    return closed ? `${d}Z` : d;
  }

  private stroke(points: readonly Point[], layer: number, ink: Partial<Ink>, closed: boolean) {
    const pen = Math.max(THINNEST, (ink.pen ?? 1) * PEN_SHARE).toFixed(2);
    this.marks.push({ layer: layer + LINE_LIFT, svg: `<path class="${(ink.violet ?? 0) > VIOLET ? 'v' : 'l'}" style="--pen:${pen}" d="${this.path(points, closed)}"/>` });
  }

  /** Draw what follows turned anticlockwise by `degrees` about a point. */
  turned(degrees: number, pivot: Point, draw: () => void) {
    const before = { angle: this.angle, pivot: this.pivot };
    this.angle = (degrees * Math.PI) / 180; this.pivot = pivot;
    draw();
    Object.assign(this, before);
  }

  /** A flat piece with a line round it. */
  shape(outline: Point[], layer: number, ink: Partial<Ink>, line = true) {
    const stuff = (ink.violet ?? 0) > VIOLET ? 'pv' : (ink.paper ?? 0) < HOLE ? 'ph' : 'p';
    this.marks.push({ layer, svg: `<path class="${stuff}" d="${this.path(outline, true)}"/>` });
    if (line) this.stroke(outline, layer, ink, true);
  }
  line(points: Point[], layer: number, ink: Partial<Ink>, _even = false) { this.stroke(points, layer, ink, false); }
  ring(outline: Point[], layer: number, ink: Partial<Ink>) { this.stroke(outline, layer, ink, true); }

  /** Short slanting strokes inward from an edge, the way the trees are shaded. `way`: which way they lean, as a step from the edge. */
  hatch(edge: Point[], layer: number, way: Point, every = 0.42, ink: Partial<Ink> = LINE.shade) {
    const { roll } = this;
    let left = every * roll();
    for (let i = 1; i < edge.length; i++) {
      const [ax, ay] = edge[i - 1], [bx, by] = edge[i], long = Math.hypot(bx - ax, by - ay);
      for (; left < long; left += every * roll.between(0.75, 1.25)) {
        const t = left / long, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, reach = roll.between(0.55, 1.1);
        this.stroke([[x, y], [x + way[0] * reach, y + way[1] * reach]], layer, ink, false);
      }
      left -= long;
    }
  }

  /** The drawing: back to front, neighbours in the same pen joined into one path. */
  svg(): string {
    const sorted = this.marks.map((mark, i) => ({ ...mark, i })).sort((a, b) => a.layer - b.layer || a.i - b.i);
    return sorted.map((mark) => mark.svg).join('').replace(/(<path class="[lv]" style="--pen:[\d.]+" d=")([^"]*)"\/>(?:\1([^"]*)"\/>)+/g, (run, open: string) => `${open}${[...run.matchAll(/ d="([^"]*)"/g)].map((m) => m[1]).join('')}"/>`);
  }
}
