// SKETCH. The Work tree seen from close by: one limb running across the
// window with the thing standing on it, and the trunk it grows from. Made of
// the tree page's own wood (work/trunk.ts), larger.
//
// Units: CSS px; x from the trunk's centre line, y down from the limb's upper
// edge where the thing stands.

import { mulberry32 } from '../forest/world/math';
import { growBough, type StillTree } from '../forest/world/wood';
import { carvedYears } from '../work/carving';
import type { PlannedLimb, PlannedPiece, Point, WorkPlan } from '../work/plan';
import { foliage } from '../work/scenery';
import { knot, limbWood, trunkWood } from '../work/trunk';

const path = (cls: string, d: string) => `<path class="${cls}" d="${d}"/>`;
const group = (inner: string, attributes = '') => `<g ${attributes}>${inner}</g>`;

/** The drawing's box, from the trunk's centre and the limb's upper edge. */
export const SCENE = { left: -1500, right: 420, up: 760, down: 2600 } as const;
/** The limb: how long it is, how thick where it leaves the trunk and at its end. */
const LIMB = { long: 1330, foot: 62, tip: 5, steps: 44 };
const TRUNK = { foot: 168, top: 138, grain: 8 };

/** A trunk alone, its centre line at 0, from `up` above to `down` below; `year` is cut into it this far down. */
function trunk(seedYear: number, yearAt: number, half: { foot: number; top: number }, grain: number, up: number, down: number, limbs: { y: number; footWidth: number }[] = []): string {
  const pieces = limbs.map(({ y, footWidth }) => ({ side: -1, y: y + up, limb: { footWidth } }) as unknown as PlannedPiece);
  const plan: WorkPlan = { kind: 'wide', years: [], pieces, footY: up + down, height: up + down, footHalf: half.foot, topHalf: half.top };
  const bark = trunkWood(plan, { scale: 1, originX: 0, originY: -up, grain, above: 0 });
  const dated: WorkPlan = { ...plan, years: [{ year: seedYear, top: yearAt + up, bottom: yearAt + up + 900 }] };
  return path('wood', bark.outline) + path('shade', bark.hatch) + path('grain', bark.grain)
    + path('knot', knot(-half.top * 0.25, yearAt + 520, 26))
    + (seedYear ? group(carvedYears(dated), `class="year-cut" transform="translate(0 ${-up})"`) : '');
}

/** The limb's middle line: out of the trunk to the left, level where things stand and hang, then up into its twigs. */
function limbLine(seed: number): PlannedLimb {
  const rng = mulberry32(seed), points: Point[] = [], { long, foot, tip, steps } = LIMB;
  let wander = 0;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, out = -TRUNK.top * 0.7 - long * t;
    wander = wander * 0.72 + (rng() - 0.5) * 5;
    const leaving = 26 * (1 - Math.min(1, t / 0.16)) ** 2, rise = -190 * Math.max(0, (t - 0.72) / 0.28) ** 1.7;
    points.push([out, leaving + rise + wander + (tip + (foot - tip) * (1 - t) ** 1.25) / 2]);
  }
  return { points, footWidth: foot, tipWidth: tip };
}

export function limbScene(seed: number, year: number): string {
  const limb = limbLine(seed), wood = limbWood(limb, 5.2, seed + 1), rng = mulberry32(seed + 2);
  const twigs: StillTree = { trunk: null, boughs: [], leaves: [] }, last = limb.points.length - 1;
  const UP = -Math.PI / 2, HANGS = Math.PI / 2;
  for (const { at, turn, long, tropism } of [
    { at: 1, turn: 0.1, long: 90, tropism: UP }, { at: 0.95, turn: 0.8, long: 86, tropism: UP }, { at: 0.88, turn: -0.75, long: 78, tropism: HANGS },
    { at: 0.8, turn: 0.95, long: 84, tropism: UP }, { at: 0.735, turn: 0.9, long: 62, tropism: UP },
  ]) {
    const i = Math.round(at * last), [x, y] = limb.points[i], [bx, by] = limb.points[i - 2];
    growBough(twigs, rng, x, y, Math.atan2(y - by, x - bx) + turn, long, 6.5, 1.75, tropism, []);
  }
  return foliage(twigs)
    + trunk(year, -262, TRUNK, TRUNK.grain, SCENE.up, SCENE.down, [{ y: 30, footWidth: LIMB.foot }])
    + path('wood', wood.outline) + path('shade', wood.hatch) + path('grain', wood.grain);
}

// ── The trunk with a piece of its bark off ─────────────────────────────────

export const BARK = { half: 460, up: 200, down: 5200 } as const;
/** The trunk filling the window: deep furrows close together, and less shade than a trunk seen whole. */
export function nearTrunk(): string {
  const plan: WorkPlan = { kind: 'wide', years: [], pieces: [], footY: BARK.up + BARK.down, height: BARK.up + BARK.down, footHalf: 446, topHalf: 420 };
  const view = { scale: 1, originX: 0, originY: -BARK.up, above: 0 };
  const furrows = trunkWood(plan, { ...view, grain: 8 }), shade = trunkWood(plan, { ...view, grain: 26 });
  return path('wood', furrows.outline) + path('shade', shade.hatch) + path('grain', furrows.grain) + path('knot', knot(-350, 720, 30));
}
/** The year, on bare wood: cut as on the tree, for a trunk of this half width. */
export const yearCut = (year: number, half: number): string => carvedYears({ kind: 'wide', years: [{ year, top: 0, bottom: 1 }], footY: 1000, height: 1000, footHalf: half, topHalf: half,
  // As if a limb left it on either side, so that no notch is cut there.
  pieces: [-1, 1].map((side) => ({ side, y: 0, limb: { footWidth: 44 } }) as unknown as PlannedPiece),
});

/** Bare wood where the bark came off, in three pieces of which the middle one stretches. It splits along the grain: long splinters at the head and foot, slow edges down the sides. Box 1000 wide, ends END high. */
export const END = 96;
export function peeled(seed: number, runs: number) {
  const rng = mulberry32(seed), at = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  const L = 22, R = 978;
  /** From left to right: each splinter runs up steeply on one side and slopes back on the other. */
  const splinters = (deep: number): Point[] => {
    const points: Point[] = [[L, END]];
    let x = L;
    while (x < R - 34) {
      const wide = 9 + rng() * 30, high = (0.12 + 0.88 * rng() ** 3) * deep, middle = Math.sin((Math.PI * (x - L)) / (R - L)) ** 0.45;
      points.push([x + wide * (0.2 + rng() * 0.25), END - 14 - high * middle], [Math.min(R - 8, x + wide), END - 14 - high * middle * (0.12 + rng() * 0.3)]);
      x += wide;
    }
    points.push([R, END]);
    return points;
  };
  const edge = (x: number, way: 1 | -1): Point[] => {
    const points: Point[] = [[x, 0]];
    for (let i = 1; i < runs; i++) {
      const y = (100 * (i + (rng() - 0.5) * 0.6)) / runs, out = way * rng() * 11;
      points.push([x + out, y]);
      // Now and then a strip still hangs on: the edge jumps in and runs back out.
      if (rng() < 0.3) points.push([x - way * (8 + rng() * 9), y + 100 / runs * 0.12]);
    }
    return [...points, [x, 100]];
  };
  const line = (points: readonly Point[], dx = 0, dy = 0) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${at(x + dx, y + dy)}`).join('');
  const top = splinters(66), foot = splinters(66), left = edge(L, -1), right = edge(R, 1);
  const grain = (lanes: number, high: number, long: number) => Array.from({ length: lanes }, (_, i) => {
    const x = 60 + (880 * (i + rng())) / lanes, y = rng() * (high - long), k = (rng() - 0.5) * 8;
    return `M${at(x, y)}Q${at(x + k, y + long / 2)} ${at(x + k * 0.3, y + long * (0.5 + rng() * 0.5))}`;
  }).join('');
  return {
    top: { edge: line(top), lip: line(top, -4, -7) }, foot: { edge: line(foot), lip: line(foot, -4, -7) },
    middle: { left: line(left), right: line(right), lip: line(left, -7), fill: `${line(left)}${line([...right].reverse()).replace('M', 'L')}Z` },
    grain: grain(26, 100, 26),
  };
}

/** A bracket fungus that grew out of the bark, flat on top: a shelf for the thing. Box 0 0 200 60. */
export function bracket(): string {
  return path('wood', 'M4 9Q40 4 100 4T196 10Q186 23 146 28Q100 33 54 28Q14 22 4 9Z') + path('shade', 'M14 15Q50 21 100 22T186 15M30 21Q60 27 100 28T170 21M50 32l3 6M72 33l2 9M96 34l1 7M118 34l-1 10M140 32l-3 6')
    + path('grain', 'M4 9Q50 14 100 14T196 10');
}
