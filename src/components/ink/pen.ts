// A pen that never draws a dead-straight line: SVG path builder for the
// things that stand in the clearing (the campfire, the book, the backpack).
// Every shape is a one-pixel outline filled with the night, so it hides what
// stands behind it, with thinner strokes for grain and shade. The classes it
// writes are styled in styles/ink.css.

import { mulberry32 } from '../forest/world/math';

export type Point = readonly [x: number, y: number];

const tenth = (n: number) => Math.round(n * 10) / 10;

export class Pen {
  private readonly rng: () => number;
  private marks: string[] = [];

  constructor(seed: number) { this.rng = mulberry32(seed); }

  /** A number within `amount` of 0. */
  jitter(amount = 1) { return (this.rng() - 0.5) * 2 * amount; }
  random() { return this.rng(); }

  add(cls: string, d: string) {
    this.marks.push(`<path class="${cls}" d="${d}"/>`);
    return this;
  }

  /** Path data through the points, each run bowed a touch off true. */
  through(points: readonly Point[], closed = false, wobble = 1.1): string {
    let d = `M${tenth(points[0][0])} ${tenth(points[0][1])}`;
    const runs = points.length + (closed ? 1 : 0);
    for (let i = 1; i < runs; i++) {
      const [ax, ay] = points[i - 1], [bx, by] = points[i % points.length];
      const bow = Math.min(wobble, Math.hypot(bx - ax, by - ay) * 0.04);
      d += `Q${tenth((ax + bx) / 2 + this.jitter(bow))} ${tenth((ay + by) / 2 + this.jitter(bow))} ${tenth(bx)} ${tenth(by)}`;
    }
    return closed ? `${d}Z` : d;
  }

  shape(cls: string, points: readonly Point[], wobble?: number) { return this.add(cls, this.through(points, true, wobble)); }
  line(cls: string, points: readonly Point[], wobble?: number) { return this.add(cls, this.through(points, false, wobble)); }

  /** A broken stroke from a to b: grain, a seam. */
  grain(cls: string, [ax, ay]: Point, [bx, by]: Point, gaps = 2) {
    let d = '';
    for (let i = 0; i <= gaps; i++) {
      const from = (i + (i ? 0.08 + this.jitter(0.12) : 0)) / (gaps + 1), to = (i + 0.9 + this.jitter(0.08)) / (gaps + 1);
      d += this.through([[ax + (bx - ax) * from, ay + (by - ay) * from], [ax + (bx - ax) * to, ay + (by - ay) * to]], false, 0.8);
    }
    return this.add(cls, d);
  }

  /** `count` short strokes along a to b, each running off by (dx, dy): shade. */
  hatch(cls: string, [ax, ay]: Point, [bx, by]: Point, count: number, dx: number, dy: number) {
    let d = '';
    for (let i = 0; i < count; i++) {
      const at = (i + 0.5 + this.jitter(0.2)) / count, reach = 0.7 + this.rng() * 0.5;
      d += `M${tenth(ax + (bx - ax) * at)} ${tenth(ay + (by - ay) * at)}l${tenth(dx * reach)} ${tenth(dy * reach)}`;
    }
    return this.add(cls, d);
  }

  /** What has been drawn since the last call, as SVG markup. */
  take(): string {
    const markup = this.marks.join('');
    this.marks = [];
    return markup;
  }
}
