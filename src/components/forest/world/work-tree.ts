// The Work tree as it stands in the clearing: the trunk of the Work page
// (components/work/plan.ts), WORK_ZOOM times further off. Its boughs leave the
// trunk where the page's limbs do, so on the way there each bough becomes the
// limb it was all along. It should not be noticed: one more trunk, a little
// thicker than the rest, going up out of the picture.

import { planWork, WIDE_FROM, type WorkPlan } from '../../work/plan';
import { trunkWood, type Wood as Bark } from '../../work/trunk';
import type { Layout } from './layout';
import { lerp, mulberry32 } from './math';
import { DRAWN_ZOOM, growBough, openMiddle, undergrowth, type Box, type StillTree, type Undergrowth } from './wood';

/** How many times larger the tree is once you stand at it. */
export const WORK_ZOOM = 4;
/** Its foot, as a share of the page's height, and where it stands between the words and the nearest live trunk. */
export const WORK_TREE_FOOT = 0.892;
const WORK_TREE_ACROSS = 0.68;
/** On a phone it stands in the right edge of the wood, this many px in. */
const PHONE_INSET = 30;
/** The gap between bark strokes, px. */
const BARK_GAP = 5.2;
/** The trunk goes on this many screens above the page. */
const ABOVE = 1;
/** Boughs above the timeline: one every this many px. */
const CROWN_GAP = 120;
/**
 * From afar only some of the limbs can be made out, and none at its full
 * reach (the twigs go on from there): this share of its length for the pieces
 * named here, the rest left for the walk up to it.
 */
const SEEN_FROM_AFAR: Record<string, number> = {
  'resume-editing-agent': 0.72, 'chip-power-gnn': 0.86, 'ai-file-organizer': 0.5, 'chess-rag': 0.55, 'disaster-nlp': 0.6, cubesat: 0.94, 'raycast-calendar': 0.5,
};
const LEAF_SCALE = 1.25;
const BOUGH_WIDTH = 3.4;
const CROWN_SEED = 74;

/** The tree from afar: its bark, its boughs and leaves, and what grows at its foot. */
export interface DistantWorkTree {
  stand: WorkTreeStand;
  bark: Bark;
  crown: StillTree;
  ground: Undergrowth[];
}

/** Where the tree stands: its centre line and foot (screen px), its plan, and how many screen px a plan px is from here. */
export interface WorkTreeStand { x: number; footY: number; plan: WorkPlan; scale: number }

export function workTreeStand(layout: Layout, innerRight: number): WorkTreeStand {
  return {
    x: layout.mobile ? layout.W - PHONE_INSET : lerp(openMiddle(layout).right, innerRight, WORK_TREE_ACROSS),
    footY: layout.H * WORK_TREE_FOOT,
    plan: planWork(layout.W < WIDE_FROM ? 'narrow' : 'wide'),
    scale: layout.zoom / WORK_ZOOM,
  };
}

export function growWorkTree(layout: Layout, stand: WorkTreeStand, keepClear: readonly Box[]): DistantWorkTree {
  const { x, footY, plan, scale } = stand;
  const above = (layout.H * (1 + ABOVE)) / scale - plan.footY, originY = footY - plan.footY * scale;
  const crown: StillTree = { trunk: null, boughs: [], leaves: [] };
  const rng = mulberry32(CROWN_SEED), leafScale = LEAF_SCALE * layout.zoom / DRAWN_ZOOM;
  for (const { slug, limb, side } of plan.pieces) {
    const seen = SEEN_FROM_AFAR[slug];
    if (!seen) continue;
    const [footX, limbY] = limb.points[0], [tipX, tipY] = limb.points[limb.points.length - 1];
    const angle = Math.atan2(tipY - limbY, tipX - footX), length = Math.hypot(tipX - footX, tipY - limbY) * scale * seen;
    growBough(crown, rng, x + (footX + side * 8) * scale, originY + limbY * scale, angle, length, BOUGH_WIDTH, leafScale, -Math.PI / 2, keepClear);
  }
  // Above the timeline it is a tree like any other.
  let side = 1;
  for (let y = originY; y > -layout.H * ABOVE; y -= CROWN_GAP * (0.7 + rng() * 0.6)) {
    side = -side;
    const angle = side > 0 ? -0.2 - rng() * 0.5 : Math.PI + 0.2 + rng() * 0.5;
    growBough(crown, rng, x + side * plan.topHalf * scale * 0.7, y, angle, (80 + rng() * 50) * layout.zoom / DRAWN_ZOOM, BOUGH_WIDTH, leafScale, -Math.PI / 2, keepClear);
  }
  return {
    stand,
    bark: trunkWood(plan, { scale, originX: x, originY, grain: BARK_GAP, above }),
    crown,
    ground: undergrowth(6, layout, footY + 6, 0.45, x - 70, x + 70, []),
  };
}
