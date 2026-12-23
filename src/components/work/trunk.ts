// The Work tree's wood as path data, from the plan: the trunk with its roots,
// bark and knots, and the limbs. The same outline serves both drawings of the
// tree. `scale` is how many output units one plan px becomes, and `grain` how
// far apart (output units) the bark's strokes lie, so the tree seen from afar
// has the same shape but only the strokes a pen would give it there.
//
// Light falls from the upper left, as on every trunk of the wood: the hatching
// is on the right of the trunk and on the underside of the limbs.

import { mulberry32 } from '../forest/world/math';
import { ABOVE_PAGE, limbWidthAt, trunkHalfAt, type PlannedLimb, type Point, type WorkPlan } from './plan';

export interface Wood { outline: string; hatch: string; grain: string }

export interface TrunkView {
  scale: number;
  /** the plan's centre line and top of page, in output units */
  originX: number;
  originY: number;
  /** the gap between hatch strokes, output units */
  grain: number;
  /** how far above the page the trunk goes on, plan px */
  above: number;
}

const OUTLINE_SEED = 41;
const BARK_SEED = 43;
/** The gap between bark strokes seen from close by, plan px. */
const NEAR_STEP = 7;
/** The trunk's edge wanders by up to this much, plan px, at points this far apart. */
const EDGE_WANDER = 1.9;
const EDGE_STEP = 52;
/** Roots: how far (plan px) each runs out from the trunk's edge, how high it leaves, how far down it goes. */
const ROOTS = [{ side: -1, out: 78, up: 78, down: 6 }, { side: 1, out: 88, up: 86, down: 8 }];

const tenth = (v: number) => String(Math.round(v * 10) / 10);
const line = (points: readonly Point[]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${tenth(x)} ${tenth(y)}`).join('');

/** A curve through the points (each a control point, the curve passing midway between them), as a pen would run. */
export function curveThrough(points: readonly Point[], start: 'M' | 'L' = 'M'): string {
  let d = `${start}${tenth(points[0][0])} ${tenth(points[0][1])}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i], [nextX, nextY] = points[i + 1];
    const last = i === points.length - 2;
    d += `Q${tenth(x)} ${tenth(y)} ${tenth(last ? nextX : (x + nextX) / 2)} ${tenth(last ? nextY : (y + nextY) / 2)}`;
  }
  return d;
}

/** The trunk's two edges in plan px, from high above the page to the ground, roots included. */
function edges(plan: WorkPlan, above: number): { left: Point[]; right: Point[] } {
  const rng = mulberry32(OUTLINE_SEED), left: Point[] = [], right: Point[] = [];
  const flare = plan.footHalf / 64;
  const until = plan.footY - 92 * flare;
  // Counted up from the ground, so the shape does not depend on how far up it is drawn.
  for (let y = until; y > -above; y -= EDGE_STEP) {
    const half = trunkHalfAt(plan, y);
    left.unshift([-half + (rng() - 0.5) * 2 * EDGE_WANDER * flare, y]);
    right.unshift([half + (rng() - 0.5) * 2 * EDGE_WANDER * flare, y + 7]);
  }
  for (const root of ROOTS) {
    const edge = root.side < 0 ? left : right, half = plan.footHalf;
    const at = (out: number, up: number): Point => [root.side * (half + out * flare), plan.footY - up * flare];
    edge.push(at(2, root.up * 0.72), at(9, root.up * 0.42), at(26, root.up * 0.17), at(root.out * 0.66, 3), at(root.out, -root.down));
  }
  return { left, right };
}

/** Where the trunk's drawn edge is at `y`, plan px from the centre line. */
export function trunkEdgeAt(plan: WorkPlan, side: -1 | 1, y: number): number {
  const { left, right } = edges(plan, ABOVE_PAGE), edge = side < 0 ? left : right;
  const below = Math.max(1, edge.findIndex((point) => point[1] >= y)), [ax, ay] = edge[below - 1], [bx, by] = edge[below];
  return ax + ((bx - ax) * (y - ay)) / (by - ay);
}

export function trunkWood(plan: WorkPlan, view: TrunkView): Wood {
  const { scale, originX, originY, grain: gap } = view;
  const place = ([x, y]: Point): Point => [originX + x * scale, originY + y * scale];
  const { left, right } = edges(plan, view.above), flare = plan.footHalf / 64, half = plan.footHalf;
  // The foot between the roots: a few toes in the ground.
  const toes: Point[] = [[half * 1.05, 1], [half * 0.62, 5], [half * 0.3, 0], [-half * 0.12, 6], [-half * 0.5, 0], [-half * 0.98, 4]].map(([x, up]) => [x, plan.footY - up * flare]);
  const outline = `${curveThrough(left.map(place))}${line([...toes].reverse().map(place)).replace('M', 'L')}${curveThrough([...right].reverse().map(place), 'L')}`;

  const rng = mulberry32(BARK_SEED), top = -view.above, bottom = plan.footY - 26 * flare;
  let hatch = '', bark = '';
  const step = gap / scale;
  /** From afar the pen makes fewer, longer strokes. */
  const stretch = Math.max(1, step / NEAR_STEP);
  for (let y = top; y < bottom; y += step * (0.55 + rng() * 0.8)) {
    const edge = trunkHalfAt(plan, y) - 1.5 * flare;
    // Strokes slope down from the edge into the light; every few of them reach further in, and now and then one is left out.
    if (rng() < 0.12) continue;
    const reach = (rng() < 0.2 ? 0.62 : 0.3) * (0.55 + rng() * 0.75) * edge;
    const from = place([edge, y]), to = place([edge - reach, y + reach * (0.55 + rng() * 0.45)]);
    hatch += line([from, to]);
  }
  // Long broken lines up the bark, thinner towards the light.
  const lanes = Math.max(2, Math.round((plan.topHalf * 2 * scale) / (gap * 2.1)));
  for (let lane = 0; lane < lanes; lane++) {
    const across = -0.8 + 1.35 * (lane + 0.3 + rng() * 0.4) / lanes;
    let y = top + rng() * 90;
    while (y < bottom) {
      const length = (26 + rng() * 105) * (lane < lanes / 3 ? 0.7 : 1) * stretch, points: Point[] = [];
      for (let k = 0; k <= 4; k++) {
        const at = Math.min(bottom, y + length * k / 4);
        points.push(place([trunkHalfAt(plan, at) * (across + (rng() - 0.5) * 0.045), at]));
      }
      bark += curveThrough(points);
      y += length + (16 + rng() * (lane < lanes / 3 ? 190 : 95)) * stretch;
    }
  }
  // Roots: a few strokes running down into them.
  for (const side of [-1, 1]) for (let k = 0; k < 4; k++) {
    const x = half * (0.45 + k * 0.17);
    bark += curveThrough([[x, 74 - k * 9], [x + 6 + k * 3, 40 - k * 5], [x + 18 + k * 9, 15 - k * 2]].map(([px, up]) => place([side * px, plan.footY - up * flare])));
  }
  return { outline, hatch, grain: bark };
}

/** A knot in the bark: two rings and the lines that part round it, plan px. */
export function knot(x: number, y: number, size: number): string {
  const eye = (k: number) => `M${tenth(x)} ${tenth(y - size * k)}C${tenth(x - size * 0.62 * k)} ${tenth(y - size * 0.4 * k)} ${tenth(x - size * 0.55 * k)} ${tenth(y + size * 0.5 * k)} ${tenth(x)} ${tenth(y + size * k)}C${tenth(x + size * 0.6 * k)} ${tenth(y + size * 0.42 * k)} ${tenth(x + size * 0.55 * k)} ${tenth(y - size * 0.45 * k)} ${tenth(x)} ${tenth(y - size * k)}Z`;
  return `${eye(1)}${eye(0.5)}M${tenth(x - size * 0.75)} ${tenth(y - size * 0.9)}q${tenth(-size * 0.4)} ${tenth(size * 0.9)} 0 ${tenth(size * 1.8)}`;
}

/** One limb: its outline (open where it joins the trunk), hatching below, and grain along it. */
export function limbWood(limb: PlannedLimb, gap: number, seed: number): Wood {
  const { points } = limb, last = points.length - 1, rng = mulberry32(seed);
  const side = Math.sign(points[last][0]);
  const upper: Point[] = [], lower: Point[] = [];
  /** A point of the limb: `t` along it, `off` across it from -1 (upper edge) to 1 (lower). */
  const at = (t: number, off: number): Point => {
    const i = Math.min(last - 1, Math.floor(t * last)), u = t * last - i;
    const [ax, ay] = points[i], [bx, by] = points[i + 1], d = Math.hypot(bx - ax, by - ay) || 1;
    const half = limbWidthAt(limb, t) / 2 * off;
    return [ax + (bx - ax) * u - (by - ay) / d * half * side, ay + (by - ay) * u + (bx - ax) / d * half * side];
  };
  for (let i = 0; i <= last; i++) {
    const t = i / last, bump = 1 + (rng() - 0.5) * 0.16;
    upper.push(at(t, -bump)); lower.push(at(t, 1 + (rng() - 0.5) * 0.16));
  }
  // It swells into the trunk.
  const collar = limb.footWidth * 0.34;
  upper[0] = [upper[0][0], upper[0][1] - collar]; lower[0] = [lower[0][0], lower[0][1] + collar];
  const outline = `${curveThrough(upper)}${curveThrough([...lower].reverse(), 'L')}`;
  let hatch = '', grain = '';
  const length = points.reduce((sum, p, i) => i ? sum + Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0, 0);
  for (let along = length * 0.1; along < length * 0.9; along += gap * (0.6 + rng() * 0.8)) {
    if (rng() < 0.1) continue;
    const t = along / length, reach = 0.35 + rng() * 0.45;
    hatch += line([at(t, 0.96), at(Math.min(1, t + reach * limbWidthAt(limb, t) * 0.5 / length), 0.96 - reach)]);
  }
  const rows = Math.max(1, Math.round(limb.footWidth / (gap * 2.2)));
  for (let row = 0; row < rows; row++) {
    let t = 0.08 + rng() * 0.1;
    while (t < 0.8) {
      const run = 0.05 + rng() * 0.16, off = -0.7 + 1.1 * (row + 0.3 + rng() * 0.4) / rows;
      grain += curveThrough([0, 1, 2, 3].map((k) => at(Math.min(0.92, t + run * k / 3), off + (rng() - 0.5) * 0.12)));
      t += run + 0.05 + rng() * 0.16;
    }
  }
  return { outline, hatch, grain };
}
