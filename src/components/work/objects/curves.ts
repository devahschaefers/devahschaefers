// Outlines for the things on the Work tree: points in the easel's own units,
// x to the right and y up from the foot.

import { TAU } from '../../forest/world/math';

export type Point = readonly [number, number];

/** Held up close a curve must not show its corners: from one point of it to the next is this far, units, and a round strays this little from a true one. */
const GRAIN = 0.36, TRUE_TO = 0.004;

/** A flowing line through every point given, as a hand would join them. */
export function flowing(through: Point[], closed = false): Point[] {
  const n = through.length, last = closed ? n : n - 1, line: Point[] = [];
  const at = (i: number) => (closed ? through[(i + n) % n] : through[Math.max(0, Math.min(n - 1, i))]);
  for (let i = 0; i < last; i++) {
    const [before, from, to, after] = [at(i - 1), at(i), at(i + 1), at(i + 2)], steps = Math.max(3, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / GRAIN));
    for (let k = 0; k < steps; k++) {
      const t = k / steps, u = t * t, w = u * t;
      const along = (axis: 0 | 1) => 0.5 * (2 * from[axis] + (to[axis] - before[axis]) * t + (2 * before[axis] - 5 * from[axis] + 4 * to[axis] - after[axis]) * u + (3 * from[axis] - before[axis] - 3 * to[axis] + after[axis]) * w);
      line.push([along(0), along(1)]);
    }
  }
  if (!closed) line.push(through[n - 1]);
  return line;
}

/** Part of an oval, from one share of the way round to another; 0 is its right end, a quarter is its top. */
export function arc(x: number, y: number, rx: number, ry: number, from: number, to: number): Point[] {
  const whole = Math.PI / Math.sqrt((2 * TRUE_TO) / Math.max(rx, ry, 0.1)), points = Math.max(3, Math.ceil(whole * Math.abs(to - from)));
  return Array.from({ length: points + 1 }, (_, i) => { const a = (from + ((to - from) * i) / points) * TAU; return [x + Math.cos(a) * rx, y + Math.sin(a) * ry]; });
}
export const oval = (x: number, y: number, rx: number, ry = rx): Point[] => arc(x, y, rx, ry, 0, 1).slice(0, -1);

export const box = (left: number, foot: number, width: number, height: number): Point[] => [[left, foot], [left + width, foot], [left + width, foot + height], [left, foot + height]];
export function roundedBox(left: number, foot: number, width: number, height: number, r: number): Point[] {
  const right = left + width - r, top = foot + height - r;
  return [...arc(right, top, r, r, 0, 0.25), ...arc(left + r, top, r, r, 0.25, 0.5), ...arc(left + r, foot + r, r, r, 0.5, 0.75), ...arc(right, foot + r, r, r, 0.75, 1)];
}

/** A strip of even width along a line, as an outline. */
export function strip(line: Point[], half: number | ((t: number) => number)): Point[] {
  const wide = typeof half === 'number' ? () => half : half, last = line.length - 1;
  const side = (s: 1 | -1) => line.map(([x, y], i): Point => {
    const [ax, ay] = line[Math.max(0, i - 1)], [bx, by] = line[Math.min(last, i + 1)], long = Math.hypot(bx - ax, by - ay) || 1;
    return [x - (s * (by - ay) * wide(i / last)) / long, y + (s * (bx - ax) * wide(i / last)) / long];
  });
  return [...side(1), ...side(-1).reverse()];
}

export const shifted = (line: Point[], dx: number, dy: number): Point[] => line.map(([x, y]) => [x + dx, y + dy]);
/** The other half of something that is the same both sides of x = 0, joined on. */
export const mirrored = (right: Point[]): Point[] => [...right, ...right.map(([x, y]): Point => [-x, y]).reverse()];
export const between = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
