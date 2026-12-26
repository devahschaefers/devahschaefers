// SKETCH. How a nerve cell is drawn: one flat shape, a body with dendrites all
// round it that taper and fork once, and a dark nucleus. No two are the same.
//
// Units: CSS px, y down.
import { mulberry32 } from '../../forest/world/math';
import type { Point } from '../../ink/pen';

const num = (n: number) => n.toFixed(2);
/** A round line through points, as quadratics from middle to middle. */
export function flowing(points: readonly Point[]): string {
  const last = points.length - 1, middle = ([ax, ay]: Point, [bx, by]: Point) => `${num((ax + bx) / 2)} ${num((ay + by) / 2)}`;
  let d = `M${num(points[0][0])} ${num(points[0][1])}`;
  for (let i = 1; i < last; i++) d += `Q${num(points[i][0])} ${num(points[i][1])} ${i === last - 1 ? `${num(points[last][0])} ${num(points[last][1])}` : middle(points[i], points[i + 1])}`;
  return last < 2 ? `${d}L${num(points[last][0])} ${num(points[last][1])}` : d;
}
/** The outline round a line that gets thinner from `thick` to `thin` (both half widths). */
export function tapered(points: readonly Point[], thick: number, thin: number): string {
  const left: Point[] = [], right: Point[] = [], last = points.length - 1;
  points.forEach(([x, y], i) => {
    const [ax, ay] = points[Math.max(0, i - 1)], [bx, by] = points[Math.min(last, i + 1)], long = Math.hypot(bx - ax, by - ay) || 1, half = thin + (thick - thin) * (1 - i / last) ** 1.5;
    left.push([x + ((by - ay) / long) * half, y - ((bx - ax) / long) * half]); right.unshift([x - ((by - ay) / long) * half, y + ((bx - ax) / long) * half]);
  });
  return `${flowing(left)}A${num(thin)} ${num(thin)} 0 0 1 ${flowing(right).slice(1)}Z`;
}

/** A body's radius, and how far its dendrites reach from its middle, for size 1. */
export const BODY = 6.5, REACH = 20;
/** Its dendrites: so many, all round but for this much to each side of the axon, radians. Each starts and ends this thick (half widths). */
const DENDRITES = 8, FREE = 0.62, THICK = 1.9, THIN = 0.42;
/** They fork at about this share of their length, by this much to each side, radians. */
const FORKS = 0.58, WIDE = 0.42;

export interface Shape { outline: string; /** the ways in from the tips of the dendrites to the middle */ inwards: string[] }

/** A cell about x, y. `down`: which way its axon leaves, radians. `room`: how far it may reach to its left and right, px. */
export function growCell(seed: number, x: number, y: number, size: number, down: number, [left, right]: readonly [left: number, right: number]): Shape {
  const rng = mulberry32(seed), about = (amount: number) => (rng() - 0.5) * 2 * amount, R = BODY * size, parts: string[] = [], inwards: string[] = [], ways: number[] = [];
  const at = (from: Point, way: number, far: number): Point => [from[0] + Math.cos(way) * far, from[1] + Math.sin(way) * far];
  for (let i = 0; i < DENDRITES; i++) {
    const way = down + FREE + ((Math.PI * 2 - 2 * FREE) * (i + 0.5 + about(0.2))) / DENDRITES, across = Math.cos(way), space = across < 0 ? left / -across : right / Math.max(across, 1e-6);
    const reach = Math.min(REACH * size * (0.86 + rng() * 0.26), space), bend = about(0.3), root = at([x, y], way, R * 0.6), fork = at([x, y], way + bend * 0.4, reach * FORKS);
    ways.push(way);
    parts.push(tapered([root, at([x, y], way, (R * 0.6 + reach * FORKS) / 2), fork], THICK * size, THIN * 1.7 * size));
    // One branch goes on, the other is shorter.
    const longer = rng() < 0.5 ? 1 : -1;
    for (const side of [1, -1]) {
      const turn = way + bend + side * WIDE * (0.8 + rng() * 0.5), long = reach * (1 - FORKS) * (side === longer ? 1.05 : 0.7), tip = at(fork, turn, long), bow = at(fork, turn + side * 0.25, long * 0.5);
      parts.push(tapered([fork, bow, tip], THIN * 1.7 * size, THIN * size));
      if (side === longer) inwards.push(flowing([tip, bow, fork, root, [x, y]]));
    }
  }
  const ROUND = 48, body = Array.from({ length: ROUND }, (_, i): Point => { const a = (i / ROUND) * Math.PI * 2, out = Math.max(0, ...[...ways, down].map((way) => Math.exp(-((Math.atan2(Math.sin(a - way), Math.cos(a - way)) / 0.2) ** 2)))); return at([x, y], a, R * (0.86 + 0.42 * out)); });
  parts.push(`${flowing([...body, body[0]])}Z`);
  return { outline: parts.join(''), inwards };
}
