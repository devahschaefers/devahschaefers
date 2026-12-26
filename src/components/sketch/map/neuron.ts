// SKETCH. The shape of a nerve cell, as simple as it can be: a plump body, six
// thick arms that each fork once, and a dot for its nucleus. The line that comes
// down to it ends in three twigs, and two of those touch its arms, so that one
// line can be followed through the whole chain.
//
// Units: radii of the body, from its middle, x to the side its axon leaves, y down.
import type { Point } from '../../ink/pen';

/** An arm: where it points, degrees (0 is the axon's side, 90 is down), how far to its fork and how far its two prongs go on. */
const ARMS = [
  { way: -138, trunk: 1.75, prongs: [0.95, 1.15] }, { way: -88, trunk: 1.8, prongs: [0.8, 1.1] }, { way: -34, trunk: 1.75, prongs: [1.05, 0.8] },
  { way: 178, trunk: 1.8, prongs: [0.8, 1] }, { way: 130, trunk: 1.7, prongs: [0.8, 0.95] }, { way: 86, trunk: 1.65, prongs: [0.9, 0.7] },
];
/** The prongs go off to either side by this much, degrees. */
const FORK = 34;
/** Half widths: of an arm at the body, at its fork and at its tips; of the ends of the line above. */
const THICK = { root: 0.42, fork: 0.17, tip: 0.1, twig: 0.115 };
const BULB = 0.27;
/** The arm the line above is joined to, and which of its prongs; and the arm that a second twig touches. */
const JOINED = { arm: 0, prong: 1 }, TOUCHED = { arm: 1, prong: 1 };
/** Where the line above forks, and where its third twig ends. */
const FORKS: Point = [-0.35, -5.3], LOOSE: Point = [-2.15, -3.75];
/** How far the whole shape goes from the body's middle. */
export const SPAN = { above: -FORKS[1], below: 2.75, aside: 2.85 };

const num = (n: number) => n.toFixed(2);
const at = ([x, y]: Point, degrees: number, far: number): Point => [x + Math.cos((degrees * Math.PI) / 180) * far, y + Math.sin((degrees * Math.PI) / 180) * far];
/** Points on the curve from a over b (bent towards it) to c. */
export const bent = (a: Point, b: Point, c: Point, steps = 12): Point[] => Array.from({ length: steps + 1 }, (_, i): Point => { const t = i / steps, u = 1 - t; return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]]; });
/** The outline round a line that goes from `thick` to `thin` (half widths), with a round end. */
function tapered(points: readonly Point[], thick: number, thin: number): Point[][] {
  const left: Point[] = [], right: Point[] = [], last = points.length - 1;
  points.forEach(([x, y], i) => {
    const [ax, ay] = points[Math.max(0, i - 1)], [bx, by] = points[Math.min(last, i + 1)], long = Math.hypot(bx - ax, by - ay) || 1, half = thin + (thick - thin) * (1 - i / last) ** 1.7;
    left.push([x + ((by - ay) / long) * half, y - ((bx - ax) / long) * half]); right.unshift([x - ((by - ay) / long) * half, y + ((bx - ax) / long) * half]);
  });
  const [[bx, by], [ax, ay]] = [points[last - 1], points[last]], long = Math.hypot(ax - bx, ay - by) || 1;
  return [[...left, [ax + ((ax - bx) / long) * thin, ay + ((ay - by) / long) * thin], ...right]];
}

export interface Neuron { /** closed outlines */ shapes: Point[][]; /** round spots: middle and radius */ bulbs: { at: Point; r: number }[]; /** where the line above comes to an end */ forks: Point; /** the way on from there through the twig that touches, an arm and the body */ through: Point[]; /** only the ends of the line above: their outlines, and the way down the longest */ ends: Point[][]; down: Point[] }

export function neuron(): Neuron {
  const shapes: Point[][] = [], arms = ARMS.map(({ way, trunk, prongs }, i) => {
    const turn = i % 2 ? 9 : -9, root = at([0, 0], way, 0.55), fork = at([0, 0], way + turn, trunk), stem = bent(root, at([0, 0], way - turn, trunk * 0.6), fork);
    shapes.push(...tapered(stem, THICK.root, THICK.fork));
    return { stem, prongs: prongs.map((far, side) => { const off = way + (side ? 1 : -1) * FORK, prong = bent(fork, at(fork, off, far * 0.6), at(fork, off - (side ? 1 : -1) * 16, far)); shapes.push(...tapered(prong, THICK.fork, THICK.tip)); return prong; }) };
  });
  // The body is drawn out a little towards each arm.
  const ROUND = 48;
  shapes.push(Array.from({ length: ROUND }, (_, i): Point => { const a = (i / ROUND) * 360, near = Math.max(0, ...[...ARMS.map(({ way }) => way), 32].map((way) => { const off = ((a - way + 540) % 360) - 180; return Math.exp(-((off / 17) ** 2)); })); return at([0, 0], a, 0.93 + 0.27 * near); }));
  // The ends of the line above.
  const tip = ({ arm, prong }: typeof JOINED) => arms[arm].prongs[prong].at(-1)!, joined = tip(JOINED), touched = tip(TOUCHED);
  const down = bent(FORKS, [FORKS[0] - 0.1, (FORKS[1] + joined[1]) / 2], joined), over = bent(FORKS, [touched[0] + 0.25, FORKS[1] + 0.55], touched), loose = bent(down[4], [LOOSE[0] + 0.7, down[4][1] + 0.35], LOOSE);
  const ends = [down, over, loose].flatMap((twig) => tapered(twig, THICK.twig * 1.2, THICK.twig));
  return { shapes: [...shapes, ...ends], ends, down, bulbs: [joined, touched, LOOSE].map((middle) => ({ at: middle, r: BULB })), forks: FORKS, through: [...down, ...[...arms[JOINED.arm].prongs[JOINED.prong]].reverse(), ...[...arms[JOINED.arm].stem].reverse(), [0, 0]] };
}

/** Outlines as path data. */
export const outlined = (shapes: readonly (readonly Point[])[]) => shapes.map((points) => `M${points.map(([x, y]) => `${num(x)} ${num(y)}`).join('L')}Z`).join('');
