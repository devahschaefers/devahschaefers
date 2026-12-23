// The trunk the backpack hangs on, seen from as close as the bag, and the limb
// the open notebook stands on. The strokes are those of the Work tree
// (work/trunk.ts): long broken lines up the bark, and shade on the right.
//
// Units: the trunk is in the bag's own (backpack.ts); the limb is in CSS px of
// the page, x to the left of the trunk's middle being negative.

import { mulberry32 } from '../forest/world/math';
import type { StillTree } from '../forest/world/wood';
import { growBough } from '../forest/world/wood';
import { curveThrough, limbWood, knot, trunkWood } from '../work/trunk';
import type { Point, WorkPlan } from '../work/plan';
import { foliage } from '../work/scenery';
import { TRUNK_WIDE } from './backpack';

/** The trunk reaches this far above the peg and below it: past the edges of any window, also from some way off, on a trip. */
export const TRUNK_ABOVE = 4200;
export const TRUNK_BELOW = 7600;
/** The gap between strokes of shade, and between those along the limb. */
const BARK_GAP = 13;
const LIMB_GAP = 4.4;
/** The trunk hardly tapers over the little of it that shows. */
const FOOT = 1.05;
const TOP = 0.96;
const KNOTS = [{ across: -0.2, y: -560, size: 46 }, { across: 0.16, y: 1290, size: 40 }];
const MARKS = { wood: 'wood', shade: 'shade', grain: 'grain', knot: 'knot' } as const;

const path = (kind: keyof typeof MARKS, d: string) => `<path class="${MARKS[kind]}" d="${d}"/>`;

export function trunkSvg(): string {
  // Only the parts of a plan that say how thick the trunk is; its foot is far below the window.
  const half = TRUNK_WIDE / 2, plan = { footHalf: half * FOOT, topHalf: half * TOP, footY: TRUNK_ABOVE + TRUNK_BELOW } as WorkPlan;
  const bark = trunkWood(plan, { scale: 1, originX: 0, originY: -TRUNK_ABOVE, grain: BARK_GAP, above: 0 });
  return path('wood', bark.outline) + path('shade', bark.hatch) + path('grain', bark.grain) + KNOTS.map(({ across, y, size }) => path('knot', knot(across * half, y, size))).join('');
}

/** Where the limb goes, from inside the trunk to its tip, for a notebook whose foot is y = 0 here: it dips under it twice and rises at the end. */
const LIMB: Point[] = [[40, -78], [-60, -62], [-130, -40], [-205, 2], [-290, 17], [-380, 12], [-470, 19], [-560, 31], [-650, 26], [-735, 13], [-820, 14], [-905, 8], [-985, -8], [-1050, -34], [-1100, -66], [-1136, -108]];
const LIMB_WIDTH = { foot: 40, tip: 5 };
/** Twigs along it: how far along, how they turn from it, how long. */
const TWIGS = [{ at: 1, turn: 0.1, length: 46 }, { at: 0.94, turn: 0.9, length: 52 }, { at: 0.88, turn: -0.95, length: 40 }, { at: 0.55, turn: -1.1, length: 34 }];

export function limbSvg(): string {
  const wood = limbWood({ points: LIMB, footWidth: LIMB_WIDTH.foot, tipWidth: LIMB_WIDTH.tip }, LIMB_GAP, 88);
  const tree: StillTree = { trunk: null, boughs: [], leaves: [] }, rng = mulberry32(93), last = LIMB.length - 1;
  for (const { at, turn, length } of TWIGS) {
    const i = Math.round(at * last), [x, y] = LIMB[i], [bx, by] = LIMB[i - 1];
    growBough(tree, rng, x, y, Math.atan2(y - by, x - bx) + turn, length, 3.4, 1.1, -Math.PI / 2, []);
  }
  return foliage(tree) + path('wood', wood.outline) + path('shade', wood.hatch) + path('grain', wood.grain);
}
