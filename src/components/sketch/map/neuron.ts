// SKETCH. How a nerve cell is drawn: a body with its nucleus, dendrites that
// taper and fork, and the ends of the axon that comes to it, each a bulb a
// hair's breadth from the tip of a dendrite. No two are the same.
//
// Every part is a closed outline of its own. They are drawn twice, first as
// lines and then as flat fill over those, so that what is left of the lines
// goes round all of them together.
//
// Units: CSS px, y down.
import { mulberry32 } from '../../forest/world/math';
import type { Point } from '../../ink/pen';

const num = (n: number) => n.toFixed(2);
const open = (points: readonly Point[]) => `M${points.map(([x, y]) => `${num(x)} ${num(y)}`).join('L')}`;
/** A round line through points, as quadratics from middle to middle. */
export function flowing(points: readonly Point[]): string {
  let d = `M${num(points[0][0])} ${num(points[0][1])}`;
  for (let i = 1; i < points.length - 1; i++) { const [x, y] = points[i], [nx, ny] = points[i + 1], last = i === points.length - 2; d += `Q${num(x)} ${num(y)} ${num(last ? nx : (x + nx) / 2)} ${num(last ? ny : (y + ny) / 2)}`; }
  return points.length < 3 ? open(points) : d;
}
function closed(points: readonly Point[]): string {
  const middle = (i: number): Point => { const a = points[i % points.length], b = points[(i + 1) % points.length]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  const [sx, sy] = middle(0);
  return `M${num(sx)} ${num(sy)}${points.map((_, i) => { const c = points[(i + 1) % points.length], [x, y] = middle(i + 1); return `Q${num(c[0])} ${num(c[1])} ${num(x)} ${num(y)}`; }).join('')}Z`;
}
/** The outline round a line that gets thinner from `thick` to `thin` (both half widths). Always the same way round, so that overlapping parts add up. */
export function tapered(points: readonly Point[], thick: number, thin: number): string {
  const left: Point[] = [], right: Point[] = [], last = points.length - 1;
  points.forEach(([x, y], i) => {
    const [ax, ay] = points[Math.max(0, i - 1)], [bx, by] = points[Math.min(last, i + 1)], long = Math.hypot(bx - ax, by - ay) || 1, half = thin + (thick - thin) * (1 - i / last) ** 1.6;
    left.push([x + ((by - ay) / long) * half, y - ((bx - ax) / long) * half]); right.unshift([x - ((by - ay) / long) * half, y + ((bx - ax) / long) * half]);
  });
  return `${flowing(left)}L${flowing(right).slice(1)}Z`;
}
const round = (x: number, y: number, r: number) => `M${num(x)} ${num(y - r)}A${num(r)} ${num(r)} 0 0 1 ${num(x)} ${num(y + r)}A${num(r)} ${num(r)} 0 0 1 ${num(x)} ${num(y - r)}Z`;

/** The tip of a dendrite: where it is, which way it points, and the way from it to the body. */
export interface Tip { x: number; y: number; points: number; inwards: string }
export interface Bulb { x: number; y: number; r: number; /** the way to it from the axon's end */ from: string; /** the tip it is at */ tip: Tip }
export interface Cell { x: number; y: number; r: number; outline: string; grain: Point[]; nucleus: Point; tips: Tip[] }
/** How far from its middle a cell's body runs out into the axon, in its radii. */
export const HILLOCK = 1.6;

const UP = -Math.PI / 2;
/** How far dendrites spread to a side if nothing is in the way, in body radii. */
const SPREAD = 3.5;
/** Makes a cell narrower on a side where it has less room than that. */
const kept = (x: number, reach: number, [left, right]: readonly [number, number]) => (px: number) => x + (px - x) * Math.min(1, (px < x ? left : right) / reach);
/** With less than this share of that room, the dendrites on that side fork once less: they would only be a tangle. */
const TIGHT = 0.72;
/** Bulbs go to tips that are at least this far above the middle of the body, in its radii: to lower ones they would have to pass behind the cell. */
const ABOVE = 1.1;
/** Where the main dendrites leave the body, from straight up, radians, and how long they are, in body radii: the upper ones reach for the axon above, two short ones hang below. */
const DENDRITES = [{ at: -1.12, long: 1.5, forks: 2 }, { at: -0.4, long: 1.75, forks: 2 }, { at: 0.36, long: 1.65, forks: 2 }, { at: 1.08, long: 1.5, forks: 2 }, { at: 2.05, long: 1.15, forks: 1 }, { at: -2.12, long: 1.15, forks: 1 }];
/** The radius of a body of size 1. */
export const BODY = 7.4;

/** A cell about x, y. `size` 1 is some 50 px across. `room`: how far it may spread to its left and right, px. `reaches`: 1 or -1 if it has a branch to something on its right or left, which then has the room of a dendrite. */
export function growCell(seed: number, x: number, y: number, size: number, room: readonly [left: number, right: number], reaches: number): Cell {
  const rng = mulberry32(seed), about = (amount: number) => (rng() - 0.5) * 2 * amount, R = BODY * size, within = kept(x, R * SPREAD, room), parts: string[] = [], tips: Tip[] = [];
  const limb = (from: Point, way: number, long: number): Point[] => {
    const STEPS = 5, bend = about(0.42), points: Point[] = [from];
    for (let i = 1; i <= STEPS; i++) { const [px, py] = points[i - 1], a = way + bend * (i / STEPS) + about(0.13); points.push([px + (Math.cos(a) * long) / STEPS, py + (Math.sin(a) * long) / STEPS]); }
    return points.map(([px, py]): Point => [within(px), py]);
  };
  const grow = (from: Point, way: number, long: number, thick: number, forks: number, trunk: readonly Point[]) => {
    const points = limb(from, way, long), end = points.at(-1)!, before = points.at(-2)!, ends = Math.atan2(end[1] - before[1], end[0] - before[0]), thin = Math.max(0.42 * size, thick * 0.5), whole = [...trunk, ...points];
    parts.push(tapered(points, thick, thin));
    if (forks === 0) { tips.push({ x: end[0], y: end[1], points: ends, inwards: flowing([...whole].reverse()) }); return; }
    const open = 0.36 + rng() * 0.2;
    for (const side of [-1, 1]) grow(end, ends + side * open + about(0.12), long * (0.6 + rng() * 0.16), thin * 1.05, forks - 1, whole);
  };
  const dendrites = DENDRITES.filter(({ at }) => Math.abs(at) < Math.PI / 2 || Math.sign(at) !== reaches);
  const ways = dendrites.map(({ at }) => UP + at + about(0.12));
  dendrites.forEach(({ long, forks }, i) => grow([x + Math.cos(ways[i]) * R * 0.7, y + Math.sin(ways[i]) * R * 0.7], ways[i], R * long * (0.9 + rng() * 0.2), 2.1 * size, forks - (forks > 1 && room[Math.cos(ways[i]) < 0 ? 0 : 1] < R * SPREAD * TIGHT ? 1 : 0), [[x, y]]));
  // The body is drawn out towards each dendrite, and most of all down into the axon.
  const ROUND = 30, body = Array.from({ length: ROUND }, (_, i): Point => {
    const a = (i / ROUND) * Math.PI * 2, near = (way: number, wide: number) => { const off = Math.atan2(Math.sin(a - way), Math.cos(a - way)); return Math.exp(-((off / wide) ** 2)); };
    const out = R * (0.88 + ways.reduce((sum, way) => sum + 0.26 * near(way, 0.24), 0) + 0.78 * near(-UP, 0.27));
    return [x + Math.cos(a) * out, y + Math.sin(a) * out];
  });
  parts.push(closed(body));
  const nucleus: Point = [x + about(0.8) * size, y + about(0.6) * size], grain = Array.from({ length: 9 }, (): Point => { const a = rng() * Math.PI * 2, far = R * (0.56 + rng() * 0.2); return [x + Math.cos(a) * far, y + Math.sin(a) * far]; });
  return { x, y, r: R, outline: parts.join(''), grain, nucleus, tips };
}

/** The ends of an axon that stops at `from`, one bulb to each of the cell's topmost tips. `gap`: between bulb and tip. */
export function growEnds(seed: number, from: Point, { tips, y: middle, r: body }: Cell, size: number, gap: number, [left, right]: readonly [left: number, right: number]): { outline: string; bulbs: Bulb[] } {
  const rng = mulberry32(seed), MOST = 5, r = 2.5 * size, APART = 2.9 * r;
  const bulbs: { tip: Tip; x: number; y: number }[] = [];
  for (const tip of [...tips].filter(({ points, y }) => Math.sin(points) < -0.25 && y < middle - ABOVE * body).sort((a, b) => a.y - b.y)) {
    const bulb = { tip, x: Math.min(from[0] + right - r, Math.max(from[0] - left + r, tip.x + Math.cos(tip.points) * (gap + r))), y: tip.y + Math.sin(tip.points) * (gap + r) };
    if (bulbs.length < MOST && bulbs.every(({ x, y }) => Math.hypot(x - bulb.x, y - bulb.y) > APART) && tips.every(({ x, y }) => Math.hypot(x - bulb.x, y - bulb.y) > r + gap * 0.6)) bulbs.push(bulb);
  }
  return endsAt(from, bulbs, r, size, () => (rng() - 0.5) * 2);
}
function endsAt([fx, fy]: Point, places: { tip: Tip; x: number; y: number }[], r: number, size: number, about: () => number): { outline: string; bulbs: Bulb[] } {
  const parts: string[] = [], bulbs = places.map(({ tip, x, y }): Bulb => {
    const STEPS = 7, points = Array.from({ length: STEPS + 1 }, (_, i): Point => {
      const t = i / STEPS, back = 1 - t, high = y - fy;
      // Down out of the axon, across, and down onto the tip.
      const cx = [fx, fx + about() * 0.6, x + (fx - x) * 0.12, x], cy = [fy, fy + high * 0.55, fy + high * 0.35, y], mix = (c: number[]) => back ** 3 * c[0] + 3 * back ** 2 * t * c[1] + 3 * back * t ** 2 * c[2] + t ** 3 * c[3];
      return [mix(cx), mix(cy)];
    });
    parts.push(tapered(points, 1.25 * size, 0.55 * size), round(x, y, r));
    return { x, y, r, tip, from: flowing(points) };
  });
  return { outline: parts.join(''), bulbs };
}
/** The ends at the foot of the whole nerve, with no cell to go to: a spray, `wide` and `high`. */
export function growSpray(from: Point, wide: number, high: number): { outline: string; bulbs: Bulb[] } {
  const FANS = [-1, -0.62, -0.24, 0.2, 0.6, 1];
  return endsAt(from, FANS.map((fan) => { const x = from[0] + (fan * wide) / 2, y = from[1] + high * (1 - 0.42 * fan * fan); return { x, y, tip: { x, y: y + 4, points: UP, inwards: '' } }; }), 3.2, 1.25, () => 0);
}

/** A sleeve of the axon's sheath, from y to y along `at`, its ends round. `half`: half as wide as it is. */
export function sleeve(at: (y: number) => number, from: number, to: number, half: number): string {
  const STEPS = 6, left: string[] = [], right: string[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const y = from + half + ((to - from - 2 * half) * i) / STEPS, x = at(y), slope = (at(y + 1) - at(y - 1)) / 2, long = Math.hypot(1, slope), wide = half * (i === 0 || i === STEPS ? 0.86 : 1);
    left.push(`${num(x - wide / long)} ${num(y + (wide * slope) / long)}`); right.unshift(`${num(x + wide / long)} ${num(y - (wide * slope) / long)}`);
  }
  const cap = `A${num(half)} ${num(half * 0.9)} 0 0 0 `;
  return `M${left.join('L')}${cap}${right.join('L')}${cap}${left[0]}Z`;
}
