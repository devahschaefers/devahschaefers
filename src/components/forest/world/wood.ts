// The deep wood: the still trees that stand back from the clearing in rings,
// and a light fringe of leaves overhead. They are grown the way the live
// trees are (grow.ts: the same boughs, forks and leaves) but from their own
// seeds, so the live scenery stays exactly where it was, and they never move:
// the page shows them as SVG (paint/svg/wood.ts), rasterised once.
//
// Mostly bare branches: each bough forks once and carries a few leaves, and a
// bough that would reach the open middle (the words) or the signpost's boards
// is left out.
//
// Units: screen px and radians.

import { CHILD_LENGTH_MIN, CHILD_LENGTH_SPREAD, FORK_MIN, FORK_SPREAD, LEAF_ANGLE_MIN, LEAF_ANGLE_SPREAD, LEAF_SIZE_MIN, LEAF_SIZE_SPREAD, THIRD_LIMB_CHANCE, angleBetween } from './grow';
import type { Trunk } from './flora';
import type { Layout } from './layout';
import { lerp, mulberry32 } from './math';
import { growWorkTree, workTreeStand, type DistantWorkTree } from './work-tree';

/** A bough: its foot, direction, length, sideways bow (a share of the length) and thickness. */
export interface StillBough { x: number; y: number; angle: number; length: number; bend: number; width: number }
/** A leaf: its stem, direction, length, and whether it is an oak leaf or a violet one. */
export interface StillLeaf { x: number; y: number; angle: number; size: number; oak: boolean; violet: boolean }
/** Some boughs and the leaves on them, on a trunk or hanging from above the page. */
export interface StillTree { trunk: Trunk | null; boughs: StillBough[]; leaves: StillLeaf[] }
/** A tuft of grass or a fern at the foot of the wood. */
export interface Undergrowth { x: number; y: number; scale: number; fern: boolean }
export interface Box { left: number; top: number; right: number; bottom: number }

export interface Wood {
  /** the furthest ring; `farMiddle` are those of it behind the open middle, which fade out below the words */
  far: StillTree[];
  farMiddle: StillTree[];
  /** the nearer ring */
  mid: StillTree[];
  /** leaves hanging in along the top edge, further and nearer */
  fringeFar: StillTree[];
  fringeNear: StillTree[];
  /** grass and ferns where each ring meets the ground */
  farGround: Undergrowth[];
  midGround: Undergrowth[];
  /** where the words are: nothing of the wood shows here */
  words: Box;
  /** the Work tree, seen from the clearing */
  workTree: DistantWorkTree;
}

/** What a kind of tree looks like. Lengths in px at DRAWN_ZOOM, scaled by the page zoom. */
interface Growth {
  /** boughs up the trunk, from the top of the page to `boughsTo` of the way down it */
  boughs: number;
  boughsTo: number;
  /** a bough's length: at least `length` times LENGTH_MIN, up to LENGTH_SPREAD more */
  length: number;
  /** leaf sizes are the live ones times this */
  leafScale: number;
  /** a bough's thickness as a share of the trunk's width */
  boughWidth: number;
}

/** The sizes below were drawn at this page zoom (1870 x 1180). */
export const DRAWN_ZOOM = 1.7;
const FAR: Growth = { boughs: 5, boughsTo: 0.86, length: 95, leafScale: 0.92, boughWidth: 0.16 };
const MID: Growth = { boughs: 5, boughsTo: 0.8, length: 125, leafScale: 1.3, boughWidth: 0.13 };
const LENGTH_MIN = 0.6;
const LENGTH_SPREAD = 0.7;
/** A bough rises this much to this much above level, radians. */
const RISE_MIN = 0.1;
const RISE_SPREAD = 0.6;
/** It bows sideways by up to half this share of its length either way. */
const BEND_RANGE = 0.5;
/** A limb is this share as thick as the bough it grows from. */
const LIMB_WIDTH = 0.66;
/** Limbs grow from ATTACH_MIN plus up to ATTACH_SPREAD along a bough; the last carries it on from its tip. */
const ATTACH_MIN = 0.35;
const ATTACH_SPREAD = 0.45;
/** Along a limb a leaf grows at each of LEAF_PLACES, but for LEAF_SKIPPED of them. */
const LEAF_PLACES = 4;
const LEAF_SKIPPED = 0.35;
const OAK_CHANCE = 0.4;
const VIOLET_CHANCE = 0.05;
/** The thinnest bough drawn, px. */
const MIN_BOUGH_WIDTH = 1.1;

/** Trunks run this far above the page (they are seen from lower down on the way to the Work tree). */
const TRUNK_ABOVE = 0.35;
const TRUNK_TAPER = 0.72;
const TRUNK_LEAN = 14;

/** How far apart the far ring's trees stand is set by how many there are: this many left and right of the middle. */
const FAR_LEFT = 7;
const FAR_RIGHT = 6;
/** The wood runs from this share across the page to 1 minus it. */
const WOOD_EDGE = 0.125;
/** The open middle, px either side of the centre at DRAWN_ZOOM: no trunk stands in it. */
const MIDDLE_LEFT = 150;
const MIDDLE_RIGHT = 145;
/** Trees keep this far from the signpost, px at DRAWN_ZOOM. */
const POST_CLEAR = 62;
/** A trunk is moved by up to this share of its slot. */
const SLOT_JITTER = 0.26;
/** The rings' feet, as shares of the page's height, give or take FOOT_JITTER px. */
export const FAR_FOOT = 0.829;
export const MID_FOOT = 0.861;
const FOOT_JITTER = 9;
const FAR_WIDTH = 11;
const FAR_WIDTH_SPREAD = 6;
const MID_WIDTH = 19;
const MID_WIDTH_SPREAD = 5;

/**
 * The words on the home page, as pages/index.astro places them (.words), px at
 * DRAWN_ZOOM: half their width and their height, with a margin of
 * WORDS_MARGIN round them. They begin at WORDS_TOP of the page's height, or in
 * a low window higher, WORDS_BELOW short of WORDS_LOW of it. Without a
 * signpost they are a little wider and stand under the plank, ending at
 * PLANK_WORDS_BOTTOM; on a phone they have the whole width down to
 * PHONE_WORDS_BOTTOM of the height.
 */
const WORDS_HALF_WIDTH = 238;
const WORDS_HEIGHT = 311;
const WORDS_MARGIN = 24;
const WORDS_TOP = 0.31;
const WORDS_LOW = 0.75;
const WORDS_BELOW = 405;
const PLANK_WORDS_HALF_WIDTH = 294;
const PLANK_WORDS_BOTTOM = 584;
const PHONE_WORDS_BOTTOM = 0.62;
/** The signpost's boards: their reach either side of the post, and the shares of the height they lie between. */
const BOARDS_REACH = 142;
const BOARDS_TOP = 0.17;
const BOARDS_BOTTOM = 0.47;

/** The fringe: one frond per this many px at DRAWN_ZOOM, this long, hanging from above the page. */
const FRINGE_FAR = { spacing: 125, length: 95, leafScale: 1.15, width: 2.1 };
const FRINGE_NEAR = { spacing: 185, length: 112, leafScale: 1.55, width: 2.5 };
/** Each hangs on a bare twig that goes on up this many page heights, for when the page is seen from further up. */
const FRINGE_ABOVE = 0.8;
const FRINGE_EDGE = 0.2;
const FRINGE_TOP = -24;
/** A frond hangs within this many radians of straight down. */
const FRINGE_SWING = 0.85;

/** Undergrowth: something every UNDERGROWTH_GAP px or so; FERN_CHANCE of them ferns. */
const UNDERGROWTH_GAP = 16;
const UNDERGROWTH_GAP_SPREAD = 30;
const UNDERGROWTH_DROP = 8;
const FERN_CHANCE = 0.3;

type Rng = () => number;
const inside = (box: Box, x: number, y: number) => x > box.left && x < box.right && y > box.top && y < box.bottom;

/**
 * Grow one bough from (x, y) with its limbs and leaves into `tree`, unless
 * any of it would reach a box in `keepClear`.
 */
export function growBough(tree: StillTree, rng: Rng, x: number, y: number, angle: number, length: number, width: number, leafScale: number, tropism: number, keepClear: readonly Box[]) {
  const boughs: StillBough[] = [], leaves: StillLeaf[] = [];
  const main: StillBough = { x, y, angle, length, bend: (rng() - 0.5) * BEND_RANGE, width };
  boughs.push(main);
  const limbs = 2 + (rng() < THIRD_LIMB_CHANCE ? 1 : 0);
  for (let i = 0; i < limbs; i++) {
    const last = i === limbs - 1, side = i % 2 ? 1 : -1;
    const at = last ? 1 : ATTACH_MIN + rng() * ATTACH_SPREAD;
    let turn = last ? side * rng() * FORK_MIN : side * (FORK_MIN + rng() * FORK_SPREAD);
    turn += angleBetween(angle + turn, tropism) * 0.14;
    const [footX, footY] = alongBough(main, at);
    const limb: StillBough = {
      x: footX, y: footY, angle: angle + turn, length: length * (CHILD_LENGTH_MIN + rng() * CHILD_LENGTH_SPREAD),
      bend: (rng() - 0.5) * BEND_RANGE, width: Math.max(MIN_BOUGH_WIDTH * 0.7, width * LIMB_WIDTH),
    };
    boughs.push(limb);
    for (let k = 1; k <= LEAF_PLACES; k++) {
      const tip = k === LEAF_PLACES;
      const skip = rng() < LEAF_SKIPPED && !tip;
      const [leafX, leafY] = alongBough(limb, k / LEAF_PLACES);
      const leaf: StillLeaf = {
        x: leafX, y: leafY,
        angle: limb.angle + (tip ? (rng() - 0.5) * 0.5 : (k % 2 ? 1 : -1) * (LEAF_ANGLE_MIN + rng() * LEAF_ANGLE_SPREAD)),
        size: (LEAF_SIZE_MIN + rng() * LEAF_SIZE_SPREAD) * leafScale, oak: rng() < OAK_CHANCE, violet: rng() < VIOLET_CHANCE,
      };
      if (!skip) leaves.push(leaf);
    }
  }
  for (const box of keepClear) {
    for (const bough of boughs) for (const at of [0.25, 0.5, 0.75, 1]) if (inside(box, ...alongBough(bough, at))) return;
    for (const leaf of leaves) if (inside(box, leaf.x + Math.cos(leaf.angle) * leaf.size, leaf.y + Math.sin(leaf.angle) * leaf.size)) return;
  }
  tree.boughs.push(...boughs);
  tree.leaves.push(...leaves);
}

/** The point a share `t` along a bough's bowed centreline (a parabola, as the bough master is drawn). */
export function alongBough(bough: StillBough, t: number): [number, number] {
  const along = t * bough.length, across = 2 * bough.bend * bough.length * t * (1 - t);
  const cos = Math.cos(bough.angle), sin = Math.sin(bough.angle);
  return [bough.x + along * cos - across * sin, bough.y + along * sin + across * cos];
}

function standTree(seed: number, x: number, footY: number, width: number, growth: Growth, layout: Layout, keepClear: readonly Box[]): StillTree {
  const rng = mulberry32(seed), scale = layout.zoom / DRAWN_ZOOM;
  const topY = -TRUNK_ABOVE * layout.H, topX = x + (rng() - 0.5) * TRUNK_LEAN;
  const trunk: Trunk = { footX: x, footY, bendX: (x + topX) / 2, topX, topY, footWidth: width, topWidth: width * TRUNK_TAPER, side: 1, tree: -1 };
  const tree: StillTree = { trunk, boughs: [], leaves: [] };
  // Above the page as well, a little barer, for the climb to the Work tree.
  const spacing = footY * growth.boughsTo / growth.boughs;
  let side = rng() < 0.5 ? -1 : 1;
  for (let y = footY * growth.boughsTo; y > topY; y -= spacing * (0.65 + rng() * 0.7)) {
    side = rng() < 0.3 ? side : -side;
    const rise = RISE_MIN + rng() * RISE_SPREAD, angle = side > 0 ? -rise : Math.PI + rise;
    const length = growth.length * scale * (LENGTH_MIN + rng() * LENGTH_SPREAD);
    const at = (footY - y) / (footY - topY);
    growBough(tree, rng, lerp(x, topX, at) + side * width * 0.25, y, angle, length, Math.max(MIN_BOUGH_WIDTH, width * growth.boughWidth), growth.leafScale * scale, -Math.PI / 2, keepClear);
  }
  return tree;
}

/** `count` places between two ends, jittered, clear of the signpost. */
function places(rng: Rng, from: number, to: number, count: number, postX: number, clear: number): number[] {
  const slot = (to - from) / count;
  return Array.from({ length: count }, (_, i) => {
    const x = from + slot * (i + 0.5 + (rng() - 0.5) * 2 * SLOT_JITTER);
    return Math.abs(x - postX) < clear ? postX + (x < postX ? -clear : clear) : x;
  });
}

function hangFringe(seed: number, layout: Layout, kind: typeof FRINGE_FAR, words: Box): StillTree[] {
  const rng = mulberry32(seed), scale = layout.zoom / DRAWN_ZOOM, out: StillTree[] = [];
  const from = layout.W * FRINGE_EDGE, to = layout.W * (1 - FRINGE_EDGE);
  for (let x = from; x < to; x += kind.spacing * scale * (0.7 + rng() * 0.6)) {
    const tree: StillTree = { trunk: null, boughs: [], leaves: [] };
    growBough(tree, rng, x, FRINGE_TOP * scale, Math.PI / 2 + (rng() - 0.5) * 2 * FRINGE_SWING, kind.length * scale * (LENGTH_MIN + rng() * LENGTH_SPREAD), kind.width, kind.leafScale * scale, Math.PI / 2, [words]);
    if (tree.boughs.length) tree.boughs.unshift({ x, y: FRINGE_TOP * scale, angle: -Math.PI / 2 + (rng() - 0.5) * 0.2, length: layout.H * FRINGE_ABOVE, bend: (rng() - 0.5) * 0.12, width: kind.width });
    out.push(tree);
  }
  return out;
}

export function undergrowth(seed: number, layout: Layout, y: number, size: number, from: number, to: number, gaps: readonly [number, number][]): Undergrowth[] {
  const rng = mulberry32(seed), scale = layout.zoom / DRAWN_ZOOM, out: Undergrowth[] = [];
  for (let x = from; x < to; x += (UNDERGROWTH_GAP + rng() * UNDERGROWTH_GAP_SPREAD) * scale) {
    const plant = { x, y: y + rng() * UNDERGROWTH_DROP * scale, scale: size * scale * (0.6 + rng() * 0.5), fern: rng() < FERN_CHANCE };
    if (!gaps.some(([a, b]) => x > a && x < b)) out.push(plant);
  }
  return out;
}

/** Where the words go on the home page: the open middle of the clearing. */
export function openMiddle(layout: Layout): Box {
  const centre = (layout.colL + layout.colR) / 2, scale = layout.zoom / DRAWN_ZOOM;
  if (layout.mobile) return { left: 0, right: layout.W, top: 0, bottom: layout.H * PHONE_WORDS_BOTTOM };
  const box = (halfWidth: number, top: number, bottom: number) => ({ left: centre - (halfWidth + WORDS_MARGIN) * scale, right: centre + (halfWidth + WORDS_MARGIN) * scale, top, bottom: bottom + WORDS_MARGIN * scale });
  if (layout.postX <= 0) return box(PLANK_WORDS_HALF_WIDTH, 0, PLANK_WORDS_BOTTOM * scale);
  const top = Math.min(layout.H * WORDS_TOP, layout.H * WORDS_LOW - WORDS_BELOW * scale);
  return box(WORDS_HALF_WIDTH, top - WORDS_MARGIN * scale, top + WORDS_HEIGHT * scale);
}

/** `innerRight` is the live trunk nearest the clearing on the right; the Work tree and the rings stand short of it. */
export function growWood(layout: Layout, innerRight: number): Wood {
  const { W, H, colL, colR, postX } = layout;
  const scale = layout.zoom / DRAWN_ZOOM, centre = (colL + colR) / 2, words = openMiddle(layout);
  const keepClear: Box[] = [words];
  if (postX > 0) keepClear.push({ left: postX - BOARDS_REACH * scale, right: postX + BOARDS_REACH * scale, top: H * BOARDS_TOP, bottom: H * BOARDS_BOTTOM });
  const rng = mulberry32(8117);
  const clear = POST_CLEAR * scale;
  const farX = [
    ...places(rng, W * WOOD_EDGE, centre - MIDDLE_LEFT * scale, layout.mobile ? 3 : FAR_LEFT, postX, clear),
    ...places(rng, centre + MIDDLE_RIGHT * scale, W * (1 - WOOD_EDGE), layout.mobile ? 3 : FAR_RIGHT, postX, clear),
  ];
  const far: StillTree[] = [], farMiddle: StillTree[] = [];
  farX.forEach((x, i) => {
    const tree = standTree(3100 + i, x, H * FAR_FOOT + (rng() - 0.5) * 2 * FOOT_JITTER, (FAR_WIDTH + rng() * FAR_WIDTH_SPREAD) * scale, FAR, layout, keepClear);
    (x > words.left && x < words.right ? farMiddle : far).push(tree);
  });
  const left = postX > 0 ? postX : W * WOOD_EDGE;
  const midX = layout.mobile ? [] : [W * 0.068, lerp(left, words.left, 0.42), lerp(left, words.left, 0.78), lerp(words.right, innerRight, 0.24), W * 0.852];
  const mid = midX.map((x, i) => standTree(5200 + i, x, H * MID_FOOT + (rng() - 0.5) * 2 * FOOT_JITTER, (MID_WIDTH + rng() * MID_WIDTH_SPREAD) * scale, MID, layout, keepClear));
  return {
    far, farMiddle, mid, words,
    workTree: growWorkTree(layout, workTreeStand(layout, innerRight), keepClear),
    fringeFar: layout.mobile ? [] : hangFringe(61, layout, FRINGE_FAR, words),
    fringeNear: layout.mobile ? [] : hangFringe(62, layout, FRINGE_NEAR, words),
    farGround: undergrowth(3, layout, H * FAR_FOOT + FOOT_JITTER, 0.42, W * WOOD_EDGE, W * (1 - WOOD_EDGE), []),
    midGround: undergrowth(4, layout, H * MID_FOOT + FOOT_JITTER, 0.5, W * WOOD_EDGE, W * (1 - WOOD_EDGE), [[centre - 250 * scale, centre + 300 * scale]]),
  };
}
