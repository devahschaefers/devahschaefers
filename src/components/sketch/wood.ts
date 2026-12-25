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
    + (seedYear ? group(carvedYears(dated), `transform="translate(0 ${-up})"`) : '');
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
    + trunk(year, -330, TRUNK, TRUNK.grain, SCENE.up, SCENE.down, [{ y: 30, footWidth: LIMB.foot }])
    + path('wood', wood.outline) + path('shade', wood.hatch) + path('grain', wood.grain);
}

// ── The trunk with a piece of its bark off ─────────────────────────────────

export const BARK = { half: 460, up: 200, down: 5200 } as const;
/** The trunk filling the window. */
export function nearTrunk(): string {
  return trunk(0, 0, { foot: 446, top: 420 }, 15, BARK.up, BARK.down);
}
/** The year, on bare wood: cut as on the tree, for a trunk of this half width. */
export function yearCut(year: number, half: number): string {
  const plan: WorkPlan = {
    kind: 'wide', years: [{ year, top: 0, bottom: 900 }], footY: 1000, height: 1000, footHalf: half, topHalf: half,
    // Something in the way at either edge, so that no notch is cut there.
    pieces: [-1, 1].map((side) => ({ side, y: -40, limb: { footWidth: 44 } }) as unknown as PlannedPiece),
  };
  return carvedYears(plan);
}

/** The edge of the bark round the bare wood: outline points in shares of its box, ragged as bark comes off: long down the grain, short across. */
export function peeled(seed: number, runs: number): { wood: string; lip: string; curls: string } {
  const rng = mulberry32(seed), W = 1000, H = 1000;
  const side = (x: number, inwards: number): Point[] => {
    const points: Point[] = [];
    let off = 0;
    for (let i = 0; i <= runs; i++) {
      off = off * 0.5 + (rng() - 0.5) * 9;
      const step = rng() < 0.22 ? inwards * (7 + rng() * 9) : 0, y = 22 + (956 * i) / runs;
      if (step) points.push([x + off, y - 956 / runs * 0.35]);
      points.push([x + off + step, y]);
    }
    return points;
  };
  const across = (y: number, way: 1 | -1): Point[] => {
    // Bark breaks off across in splinters: points that run on up or down the grain.
    const points: Point[] = [], count = 17;
    for (let i = 1; i < count; i++) points.push([30 + (940 * (i + (rng() - 0.5) * 0.5)) / count, y - way * (i % 2 ? rng() * 5 : 9 + rng() * 15)]);
    return points;
  };
  const left = side(16, 1), right = side(984, -1), top = across(20, 1), foot = across(980, -1);
  const round = [...left].reverse().concat(top, right, [...foot].reverse());
  const line = (points: readonly Point[], dx = 0, dy = 0) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${(x + dx).toFixed(1)} ${(y + dy).toFixed(2)}`).join('');
  void W; void H;
  return { wood: `${line(round)}Z`, lip: `${line(round, -6, -4)}Z`, curls: '' };
}

/** A bracket fungus that grew out of the bark, flat on top: a shelf for the thing. Box 0 0 200 60. */
export function bracket(): string {
  const rim = 'M6 12Q40 5 100 6T194 13Q190 38 142 50Q100 58 58 49Q12 37 6 12Z';
  return path('wood', rim) + path('shade', 'M12 20Q46 30 100 31T188 21M20 29Q54 40 100 41T180 30M34 38Q64 47 100 48T166 39')
    + path('grain', 'M6 12Q40 19 100 19T194 13M60 9Q90 12 130 9');
}
