// Growing the clearing's scenery for a layout: trees in the gutters with
// their boughs, the canopy drooping in along the top edge, leaves on every
// twig, grass, ferns, pebbles and puddles. Seeded: the same layout always
// grows the same forest.
//
// The generator is drawn from in a fixed order; a change that adds, drops or
// reorders a draw moves every tree after it. (Even a value no longer used is
// still drawn, where marked, to keep the sequence.)
//
// Units: screen px and radians; `zoom` is the page zoom (1-2).

import type { Flora, Trunk } from './flora';
import { clamp, lerp, mulberry32 } from './math';
import type { Layout } from './layout';

/** Boughs fork at most this deep below a root bough (on a phone, the same). */
const MAX_DEPTH = 2;
/** A bough's thickness (the half-width scale of the bough master) by depth, screen px... */
const WIDTH_BY_DEPTH = [2.9, 2.0, 1.35, 0.95];
/** ...drawn at this share of it. */
const WIDTH_SCALE = 0.9;

/** How a bough answers the wind: SWAY_BASE radians per unit push, plus SWAY_PER_DEPTH per depth (finer twigs move more)... */
const SWAY_BASE = 0.028;
const SWAY_PER_DEPTH = 0.022;
/** ...times a factor of SWAY_JITTER_MIN plus up to SWAY_JITTER. */
const SWAY_JITTER_MIN = 0.8;
const SWAY_JITTER = 0.4;
/** A bough's phase is up to this many s. */
const PHASE_RANGE = 10;
/** A bough bows sideways by up to half this share of its length either way. */
const BEND_RANGE = 0.45;

/** Leaves along a twig (depth 1 and deeper): 2 or 3, from LEAF_START along it to the tip, alternating sides... */
const LEAVES_MIN = 2;
const LEAF_START = 0.2;
const LEAF_SPAN = 0.8;
/** ...each at LEAF_ANGLE_MIN plus up to LEAF_ANGLE_SPREAD radians off the twig... */
export const LEAF_ANGLE_MIN = 0.7;
export const LEAF_ANGLE_SPREAD = 0.6;
/** ...LEAF_SIZE_MIN plus up to LEAF_SIZE_SPREAD long (before the leaf scale)... */
export const LEAF_SIZE_MIN = 5.5;
export const LEAF_SIZE_SPREAD = 4;
/** ...and one leaf at the tip, within half TIP_ANGLE_RANGE of straight on, TIP_SIZE_MIN plus up to TIP_SIZE_SPREAD long. */
const TIP_ANGLE_RANGE = 0.5;
const TIP_SIZE_MIN = 6.5;
const TIP_SIZE_SPREAD = 3.5;
/** Leaf sizes are scaled by LEAF_SCALE plus LEAF_SCALE_PER_ZOOM per unit of page zoom. */
const LEAF_SCALE = 1.25;
const LEAF_SCALE_PER_ZOOM = 0.4;
/** This share of the leaves can turn violet. */
const VIOLET_CHANCE = 0.3;

/** A root bough has 2 limbs, or 3 with this chance; a limb has 2 twigs with this chance, else 1. */
export const THIRD_LIMB_CHANCE = 0.6;
const SECOND_TWIG_CHANCE = 0.78;
/** Limbs grow from ROOT_ATTACH_MIN plus up to ROOT_ATTACH_SPREAD along a root bough; twigs from CHILD_ATTACH_MIN plus up to CHILD_ATTACH_SPREAD. */
const ROOT_ATTACH_MIN = 0.42;
const ROOT_ATTACH_SPREAD = 0.55;
const CHILD_ATTACH_MIN = 0.55;
const CHILD_ATTACH_SPREAD = 0.45;
/** A child leaves its parent at FORK_MIN plus up to FORK_SPREAD radians, alternating sides... */
export const FORK_MIN = 0.28;
export const FORK_SPREAD = 0.5;
/** ...turned this share of the way toward its tropism (up for tree limbs, down for the drooping canopy)... */
const TROPISM_PULL = 0.14;
/** ...and is CHILD_LENGTH_MIN plus up to CHILD_LENGTH_SPREAD of its parent's length. */
export const CHILD_LENGTH_MIN = 0.56;
export const CHILD_LENGTH_SPREAD = 0.2;

/** With the fingerpost in the left gutter, its boards reach this far (times the zoom) left of the post; trees keep outside that band when there is room. */
const POST_BOARD_REACH = 70;
/** A gutter narrower than this (px) has room for one tree behind the fingerpost. */
const NARROW_POST_BAND = 60;
/** A gutter holds one tree per this many px, from 1 to MAX_TREES a side. */
const PX_PER_TREE = 85;
const MAX_TREES = 3;
/** A single tree stands at this share across its gutter; several spread from TREES_FROM over TREES_SPREAD of it. */
const SINGLE_TREE_AT = 0.42;
const TREES_FROM = 0.18;
const TREES_SPREAD = 0.62;
/** A tree stands at least this far (px) in from the page's edge; on a phone, PHONE_INSET; behind a narrow post, NARROW_POST_INSET. */
const MIN_INSET = 20;
const PHONE_INSET = 9;
const NARROW_POST_INSET = 22;
/** Trunk width at the foot: PHONE_TRUNK on a phone, else TRUNK_WIDTH plus TRUNK_WIDTH_PER_ZOOM per unit of zoom... */
const PHONE_TRUNK = 16;
const TRUNK_WIDTH = 25;
const TRUNK_WIDTH_PER_ZOOM = 10;
/** ...times TRUNK_JITTER_MIN plus up to TRUNK_JITTER, and SECOND_TREE_SCALE for all but the first tree a side. */
const TRUNK_JITTER_MIN = 0.85;
const TRUNK_JITTER = 0.3;
const SECOND_TREE_SCALE = 0.8;
/** A trunk leans its top up to half this many px either way, and tapers to this share of its foot. */
const TRUNK_LEAN = 26;
const TRUNK_TAPER = 0.6;
/** A trunk runs from this far below the page to this far above it, px. */
const TRUNK_BELOW = 12;
const TRUNK_ABOVE = 50;
/** Inward boughs reach this far (px) past the column's edge (PHONE_OVERREACH on a phone). */
const OVERREACH = 18;
const PHONE_OVERREACH = 6;
/** Root boughs per tree: PHONE_BOUGHS on a phone, else BOUGHS_MIN plus up to 2 more. */
const PHONE_BOUGHS = 4;
const BOUGHS_MIN = 5;
const BOUGHS_EXTRA = 3;
/** They grow from BOUGHS_FROM down the page, over BOUGHS_SPREAD of it, jittered by up to BOUGH_JITTER of a slot. */
const BOUGHS_FROM = 0.06;
const BOUGHS_SPREAD = 0.86;
const BOUGH_JITTER = 0.7;
/** A bough grows from this share of the trunk's width in from its outer edge. */
const BOUGH_INSET = 0.25;
/** This share of boughs reach in over the clearing; the rest out to the page's edge. */
const INWARD_CHANCE = 0.72;
/** A root bough rises UP_MIN plus up to UP_SPREAD radians above level. */
const UP_MIN = 0.12;
const UP_SPREAD = 0.62;
/** An inward bough reaches this share of the way to the column (no further than INWARD_LENGTH_MIN plus up to INWARD_LENGTH_SPREAD, plus INWARD_LENGTH_PER_ZOOM per unit of zoom)... */
const INWARD_SHARE = 0.62;
const INWARD_LENGTH_MIN = 30;
const INWARD_LENGTH_SPREAD = 34;
const INWARD_LENGTH_PER_ZOOM = 26;
/** ...and the upper ones (above UPPER_BOUGHS down the page) are UPPER_REACH times longer, to frame the clearing. */
const UPPER_BOUGHS = 0.25;
const UPPER_REACH = 1.45;
/** An outward bough is OUTWARD_LENGTH_MIN plus up to OUTWARD_LENGTH_SPREAD px long. */
const OUTWARD_LENGTH_MIN = 28;
const OUTWARD_LENGTH_SPREAD = 50;

/** The canopy along the top edge: a frond per this many px of width (PHONE_PX_PER_FROND on a phone), plus EXTRA_FRONDS. */
const PX_PER_FROND = 115;
const PHONE_PX_PER_FROND = 95;
const EXTRA_FRONDS = 2;
/** Each frond is placed in its slot from FROND_SLOT_FROM over FROND_SLOT_SPREAD of it. */
const FROND_SLOT_FROM = 0.15;
const FROND_SLOT_SPREAD = 0.7;
/** Fronds within this many px of the column count as over it: short and near level, so no bough crosses the nav. */
const COLUMN_MARGIN = 24;
/** A frond's foot is FROND_TOP px above the page (PHONE_FROND_TOP on a phone), up to FROND_TOP_SPREAD more. */
const FROND_TOP = -8;
const PHONE_FROND_TOP = -27;
const FROND_TOP_SPREAD = 22;
/** Over the column a frond is COLUMN_FROND_MIN plus up to COLUMN_FROND_SPREAD long, angled COLUMN_DROOP_MIN plus up to COLUMN_DROOP_SPREAD from straight down... */
const COLUMN_FROND_MIN = 38;
const COLUMN_FROND_SPREAD = 26;
const COLUMN_DROOP_MIN = 1.05;
const COLUMN_DROOP_SPREAD = 0.3;
/** ...over the gutters GUTTER_FROND_MIN plus up to GUTTER_FROND_SPREAD long, GUTTER_DROOP_MIN plus up to GUTTER_DROOP_SPREAD from straight down. */
const GUTTER_FROND_MIN = 75;
const GUTTER_FROND_SPREAD = 70;
const GUTTER_DROOP_MIN = 0.3;
const GUTTER_DROOP_SPREAD = 0.6;

/** The owl perches on the inward limb nearest this share down the page (one in the right half counts RIGHT_PENALTY px further). */
const OWL_HEIGHT = 0.46;
const RIGHT_PENALTY = 80;
/** The woodpecker starts PECKER_FROM plus up to PECKER_SPREAD down the page. */
const PECKER_FROM = 0.56;
const PECKER_SPREAD = 0.1;

/** Grass: a tuft every this many px (PHONE_TUFT_SPACING on a phone), skipped under the column with SKIP_CHANCE, jittered by TUFT_JITTER of a space... */
const TUFT_SPACING = 22;
const PHONE_TUFT_SPACING = 23;
const FIRST_TUFT = 4;
const SKIP_CHANCE = 0.22;
const TUFT_JITTER = 0.8;
/** ...TUFT_MIN plus up to TUFT_SPREAD px tall, times the ground scale (COLUMN_TUFT_SCALE under the column). */
const TUFT_MIN = 11;
const TUFT_SPREAD = 15;
const COLUMN_TUFT_SCALE = 0.8;
/** The ground's plants scale by GROUND_SCALE plus GROUND_SCALE_PER_ZOOM per unit of zoom. */
const GROUND_SCALE = 0.8;
const GROUND_SCALE_PER_ZOOM = 0.4;
/** Ferns: one per this many px plus EXTRA_FERNS, mostly in a gutter wider than FERN_GUTTER px (LEFT_FERN_SHARE left, up to RIGHT_FERN_SHARE right)... */
const PX_PER_FERN = 120;
const EXTRA_FERNS = 3;
const FERN_GUTTER = 40;
const LEFT_FERN_SHARE = 0.4;
const RIGHT_FERN_SHARE = 0.8;
/** ...kept FERN_EDGE px from a gutter's edges (FERN_EDGE_NARROW in a narrow one)... */
const FERN_EDGE = 10;
const FERN_EDGE_NARROW = 8;
/** ...FERN_MIN plus up to FERN_SPREAD px tall, times the ground scale. */
const FERN_MIN = 28;
const FERN_SPREAD = 25;
/** Pebbles: one per this many px, up to PEBBLE_DEPTH px up from the bottom, PEBBLE_MIN plus up to PEBBLE_SPREAD px across. */
const PX_PER_PEBBLE = 120;
const PEBBLE_DEPTH = 4;
const PEBBLE_MIN = 1.5;
const PEBBLE_SPREAD = 2.5;
/** Puddles lie this far above the bottom (px); one in each gutter wider than PUDDLE_GUTTER, and one in the column. */
const PUDDLE_Y = 3;
const PUDDLE_GUTTER = 36;
/** The left gutter's puddle: in its middle, LEFT_PUDDLE_SHARE of the gutter wide (at most LEFT_PUDDLE_MAX px times the zoom)... */
const LEFT_PUDDLE_AT = 0.5;
const LEFT_PUDDLE_SHARE = 0.42;
const LEFT_PUDDLE_MAX = 40;
/** ...the right gutter's, a little in from the edge, RIGHT_PUDDLE_SHARE of it wide (at most RIGHT_PUDDLE_MAX px times the zoom)... */
const RIGHT_PUDDLE_AT = 0.55;
const RIGHT_PUDDLE_SHARE = 0.4;
const RIGHT_PUDDLE_MAX = 36;
/** ...both PUDDLE_DEPTH px deep plus one per unit of zoom; the column's somewhere in its middle (COLUMN_PUDDLE_FROM plus up to COLUMN_PUDDLE_SPREAD across), shallower. */
const PUDDLE_DEPTH = 3;
const COLUMN_PUDDLE_FROM = 0.3;
const COLUMN_PUDDLE_SPREAD = 0.4;
const COLUMN_PUDDLE_WIDTH = 30;
const COLUMN_PUDDLE_DEPTH = 2.5;

export function growFlora(flora: Flora, layout: Layout, seed: number) {
  const rng = mulberry32(seed);
  const { W, H, zoom, mobile } = layout;

  const parent: number[] = [], attachAt: number[] = [], length: number[] = [], restAngle: number[] = [];
  const depth: number[] = [], phase: number[] = [], swayAmount: number[] = [], bend: number[] = [];
  const tree: number[] = [], rootX: number[] = [], rootY: number[] = [];
  const leafBough: number[] = [], leafAt: number[] = [], leafRestAngle: number[] = [], leafSize: number[] = [];
  const leafPhase: number[] = [], leafCanBeViolet: number[] = [];
  const leafScale = LEAF_SCALE + LEAF_SCALE_PER_ZOOM * zoom;

  const addBough = (from: number, at: number, len: number, angle: number, d: number, tr: number, x: number, y: number) => {
    parent.push(from); attachAt.push(at); length.push(len); restAngle.push(angle); depth.push(d);
    phase.push(rng() * PHASE_RANGE);
    swayAmount.push((SWAY_BASE + d * SWAY_PER_DEPTH) * (SWAY_JITTER_MIN + rng() * SWAY_JITTER));
    bend.push((rng() - 0.5) * BEND_RANGE); tree.push(tr); rootX.push(x); rootY.push(y);
    return parent.length - 1;
  };
  const addLeaf = (bough: number, at: number, angle: number, size: number) => {
    leafBough.push(bough); leafAt.push(at); leafRestAngle.push(angle); leafSize.push(size * leafScale);
    leafPhase.push(rng() * PHASE_RANGE); leafCanBeViolet.push(rng() < VIOLET_CHANCE ? 1 : 0);
  };

  // Fork a bough, recursively. `tropism` is the direction (radians) children
  // drift toward: up for tree limbs, down for the drooping canopy.
  const fork = (index: number, absAngle: number, len: number, d: number, tr: number, maxDepth: number, tropism: number) => {
    if (d >= 1) {
      const count = LEAVES_MIN + Math.floor(rng() * 2);
      for (let k = 0; k < count; k++) {
        const at = LEAF_START + (k + rng()) / count * LEAF_SPAN;
        const side = k % 2 === 0 ? 1 : -1;
        addLeaf(index, Math.min(1, at), side * (LEAF_ANGLE_MIN + rng() * LEAF_ANGLE_SPREAD), LEAF_SIZE_MIN + rng() * LEAF_SIZE_SPREAD);
      }
      addLeaf(index, 1, (rng() - 0.5) * TIP_ANGLE_RANGE, TIP_SIZE_MIN + rng() * TIP_SIZE_SPREAD);
    }
    if (d >= maxDepth) return;
    const kids = d === 0 ? 2 + (rng() < THIRD_LIMB_CHANCE ? 1 : 0) : rng() < SECOND_TWIG_CHANCE ? 2 : 1;
    for (let k = 0; k < kids; k++) {
      const at = d === 0 ? ROOT_ATTACH_MIN + rng() * ROOT_ATTACH_SPREAD : CHILD_ATTACH_MIN + rng() * CHILD_ATTACH_SPREAD;
      const sign = k % 2 === 0 ? 1 : -1;
      let turn = sign * (FORK_MIN + rng() * FORK_SPREAD);
      turn += angleBetween(absAngle + turn, tropism) * TROPISM_PULL;
      const childLength = len * (CHILD_LENGTH_MIN + rng() * CHILD_LENGTH_SPREAD);
      const child = addBough(index, at, childLength, turn, d + 1, tr, 0, 0);
      fork(child, absAngle + turn, childLength, d + 1, tr, maxDepth, tropism);
    }
  };

  // ── Trees in the gutters
  const trunks: Trunk[] = [];
  const inwardRoots: number[] = [];
  for (const side of [-1, 1]) {
    const gutter = side < 0 ? layout.colL : W - layout.colR;
    // With the fingerpost standing in the left gutter, its left-pointing
    // boards reach past the post. Trees keep outside that band when there is
    // room; on a narrow laptop the one tree stands behind it.
    const post = side < 0 && layout.postX > 0;
    const band = post ? layout.postX - POST_BOARD_REACH * zoom : gutter;
    const count = mobile ? 1 : post && band < NARROW_POST_BAND ? 1 : clamp(Math.floor(band / PX_PER_TREE), 1, MAX_TREES);
    for (let i = 0; i < count; i++) {
      const across = count === 1 ? SINGLE_TREE_AT : TREES_FROM + (i / (count - 1)) * TREES_SPREAD;
      const inset = mobile ? PHONE_INSET
        : post ? (band < NARROW_POST_BAND ? NARROW_POST_INSET : Math.max(MIN_INSET, band * across)) : Math.max(MIN_INSET, gutter * across);
      const x = side < 0 ? inset : W - inset;
      const footWidth = (mobile ? PHONE_TRUNK : TRUNK_WIDTH + TRUNK_WIDTH_PER_ZOOM * zoom) * (TRUNK_JITTER_MIN + rng() * TRUNK_JITTER) * (i === 0 ? 1 : SECOND_TREE_SCALE);
      const lean = (rng() - 0.5) * TRUNK_LEAN;
      rng(); // (once a trunk curve; still drawn, to keep the seeded sequence)
      const tr = trunks.length;
      const trunk: Trunk = {
        footX: x, footY: H + TRUNK_BELOW, bendX: x + lean * 0.5, topX: x + lean, topY: -TRUNK_ABOVE,
        footWidth, topWidth: footWidth * TRUNK_TAPER, side, tree: tr,
      };
      trunks.push(trunk);
      const reach = (side < 0 ? layout.colL - x : x - layout.colR) + (mobile ? PHONE_OVERREACH : OVERREACH);
      const boughs = mobile ? PHONE_BOUGHS : BOUGHS_MIN + Math.floor(rng() * BOUGHS_EXTRA);
      for (let j = 0; j < boughs; j++) {
        const down = BOUGHS_FROM + ((j + rng() * BOUGH_JITTER) / boughs) * BOUGHS_SPREAD;
        const y = down * H;
        const footX = flora.trunkXAt(trunk, y) + side * -flora.trunkWidthAt(trunk, y) * BOUGH_INSET;
        const inward = rng() < INWARD_CHANCE;
        const up = UP_MIN + rng() * UP_SPREAD;
        const angle = inward ? (side < 0 ? -up : Math.PI + up) : (side < 0 ? Math.PI + up : -up);
        let len: number;
        if (inward) {
          len = Math.min((reach * INWARD_SHARE) / Math.cos(up), INWARD_LENGTH_MIN + rng() * INWARD_LENGTH_SPREAD + INWARD_LENGTH_PER_ZOOM * zoom);
          if (down < UPPER_BOUGHS) len *= UPPER_REACH; // the upper limbs reach across and frame the clearing
        } else {
          len = OUTWARD_LENGTH_MIN + rng() * OUTWARD_LENGTH_SPREAD;
        }
        const root = addBough(-1, 0, len, angle, 0, tr, footX, y);
        if (inward) inwardRoots.push(root);
        fork(root, angle, len, 0, tr, mobile ? 2 : MAX_DEPTH, -Math.PI / 2);
      }
    }
  }
  flora.trunks = trunks;
  flora.shake = new Float32Array(trunks.length);

  // ── The canopy along the top edge: fronds drooping in from trees overhead.
  // Over the content column they stay short and near level so the nav never
  // has a bough across it; over the gutters they hang long.
  const fronds = Math.round(W / (mobile ? PHONE_PX_PER_FROND : PX_PER_FROND)) + EXTRA_FRONDS;
  for (let i = 0; i < fronds; i++) {
    const x = ((i + FROND_SLOT_FROM + rng() * FROND_SLOT_SPREAD) / fronds) * W;
    const overColumn = x > layout.colL - COLUMN_MARGIN && x < layout.colR + COLUMN_MARGIN;
    const y = (mobile ? PHONE_FROND_TOP : FROND_TOP) - rng() * FROND_TOP_SPREAD;
    const sign = x < W / 2 ? 1 : -1;
    const len = overColumn ? COLUMN_FROND_MIN + rng() * COLUMN_FROND_SPREAD : GUTTER_FROND_MIN + rng() * GUTTER_FROND_SPREAD;
    const angle = Math.PI / 2 + sign * (overColumn ? COLUMN_DROOP_MIN + rng() * COLUMN_DROOP_SPREAD : GUTTER_DROOP_MIN + rng() * GUTTER_DROOP_SPREAD);
    const root = addBough(-1, 0, len, angle, 0, -1, x, y);
    fork(root, angle, len, 0, -1, overColumn ? 2 : MAX_DEPTH, Math.PI / 2);
  }

  // ── The owl's perch: an inward limb at a comfortable height on a left tree.
  let best = -1, bestScore = 1e9;
  for (const r of inwardRoots) {
    const score = Math.abs(rootY[r] - H * OWL_HEIGHT) + (rootX[r] > W / 2 ? RIGHT_PENALTY : 0);
    if (score < bestScore) { bestScore = score; best = r; }
  }
  flora.owlBough = best;
  if (best >= 0) flora.owlFacing = rootX[best] < W / 2 ? 1 : -1;
  // On the fingerpost the owl sits on the left, so the woodpecker takes the
  // right. It clings to the innermost trunk on its side (the last one added
  // per side is nearest the clearing), where the reader can watch it climb.
  const peckerSide = layout.postX > 0 ? 1 : flora.owlFacing;
  let peckerTrunk = -1;
  for (let i = 0; i < trunks.length; i++) if (trunks[i].side === peckerSide) peckerTrunk = i;
  flora.peckerTrunk = Math.max(0, peckerTrunk);
  flora.peckerHomeY = H * (PECKER_FROM + rng() * PECKER_SPREAD);

  const n = parent.length;
  flora.boughCount = n;
  flora.parent = Int32Array.from(parent); flora.attachAt = Float32Array.from(attachAt);
  flora.length = Float32Array.from(length); flora.restAngle = Float32Array.from(restAngle);
  flora.depth = Uint8Array.from(depth); flora.phase = Float32Array.from(phase);
  flora.swayAmount = Float32Array.from(swayAmount); flora.bend = Float32Array.from(bend);
  flora.width = Float64Array.from(depth, (d) => WIDTH_BY_DEPTH[d] * WIDTH_SCALE);
  flora.tree = Int16Array.from(tree); flora.rootX = Float32Array.from(rootX); flora.rootY = Float32Array.from(rootY);
  flora.rootOf = new Int32Array(n);
  for (let i = 0; i < n; i++) flora.rootOf[i] = flora.parent[i] < 0 ? i : flora.rootOf[flora.parent[i]];
  const byDepth: number[] = [];
  for (let d = 0; d < WIDTH_BY_DEPTH.length; d++) for (let i = 0; i < n; i++) if (flora.depth[i] === d) byDepth.push(i);
  flora.byDepth = Int32Array.from(byDepth);
  flora.baseX = new Float32Array(n); flora.baseY = new Float32Array(n);
  flora.controlX = new Float32Array(n); flora.controlY = new Float32Array(n);
  flora.tipX = new Float32Array(n); flora.tipY = new Float32Array(n);
  flora.angle = new Float32Array(n); flora.push = new Float32Array(n);

  const leaves = leafBough.length;
  flora.leafCount = leaves;
  flora.leafBough = Int32Array.from(leafBough); flora.leafAt = Float32Array.from(leafAt);
  flora.leafRestAngle = Float32Array.from(leafRestAngle); flora.leafSize = Float32Array.from(leafSize);
  flora.leafPhase = Float32Array.from(leafPhase); flora.leafCanBeViolet = Uint8Array.from(leafCanBeViolet);
  flora.leafX = new Float32Array(leaves); flora.leafY = new Float32Array(leaves); flora.leafAngle = new Float32Array(leaves);

  // ── Grass tufts along the bottom, thinner under the text column
  const spacing = mobile ? PHONE_TUFT_SPACING : TUFT_SPACING;
  const tuftX: number[] = [], tuftHeight: number[] = [], tuftPhase: number[] = [], tuftInFront: number[] = [];
  const groundScale = GROUND_SCALE + GROUND_SCALE_PER_ZOOM * zoom;
  for (let x = FIRST_TUFT; x < W; x += spacing) {
    const underColumn = x > layout.colL && x < layout.colR;
    if (underColumn && rng() < SKIP_CHANCE) continue;
    tuftInFront.push(underColumn ? 1 : 0);
    tuftX.push(x + rng() * spacing * TUFT_JITTER);
    tuftHeight.push((TUFT_MIN + rng() * TUFT_SPREAD) * groundScale * (underColumn ? COLUMN_TUFT_SCALE : 1));
    rng(); // (once a blade count; still drawn, to keep the seeded sequence)
    tuftPhase.push(rng() * PHASE_RANGE);
  }
  flora.tuftCount = tuftX.length;
  flora.tuftX = Float32Array.from(tuftX); flora.tuftHeight = Float32Array.from(tuftHeight);
  flora.tuftInFront = Uint8Array.from(tuftInFront);
  flora.tuftPhase = Float32Array.from(tuftPhase);
  flora.tuftLean = new Float32Array(flora.tuftCount); flora.tuftLeanSpeed = new Float32Array(flora.tuftCount);

  // ── Ferns, mostly in the gutters
  const fernX: number[] = [], fernHeight: number[] = [], fernFacing: number[] = [], fernPhase: number[] = [];
  const ferns = Math.floor(W / PX_PER_FERN) + EXTRA_FERNS;
  const leftGutter = layout.colL, rightGutter = W - layout.colR;
  for (let i = 0; i < ferns; i++) {
    let x: number;
    const roll = rng();
    if (leftGutter > FERN_GUTTER && roll < LEFT_FERN_SHARE) x = FERN_EDGE + rng() * (leftGutter - FERN_EDGE);
    else if (rightGutter > FERN_GUTTER && roll < RIGHT_FERN_SHARE) x = W - rightGutter + rng() * (rightGutter - FERN_EDGE);
    else x = i % 2 === 0 ? rng() * Math.max(FERN_EDGE, leftGutter - FERN_EDGE_NARROW) : W - rng() * Math.max(FERN_EDGE, rightGutter - FERN_EDGE_NARROW);
    fernX.push(x); fernHeight.push((FERN_MIN + rng() * FERN_SPREAD) * groundScale); fernFacing.push(rng() < 0.5 ? -1 : 1); fernPhase.push(rng() * PHASE_RANGE);
  }
  flora.fernCount = fernX.length;
  flora.fernX = Float32Array.from(fernX); flora.fernHeight = Float32Array.from(fernHeight); flora.fernFacing = Float32Array.from(fernFacing);
  flora.fernPhase = Float32Array.from(fernPhase); flora.fernLean = new Float32Array(flora.fernCount);

  // ── Pebbles (x, y, r) and puddles
  for (let i = 0; i < Math.floor(W / PX_PER_PEBBLE); i++) {
    flora.pebbles.push(rng() * W, H - 1 - rng() * PEBBLE_DEPTH, PEBBLE_MIN + rng() * PEBBLE_SPREAD);
  }
  if (leftGutter > PUDDLE_GUTTER) {
    flora.puddles.push({ x: leftGutter * LEFT_PUDDLE_AT, y: H - PUDDLE_Y, rx: Math.min(leftGutter * LEFT_PUDDLE_SHARE, LEFT_PUDDLE_MAX * zoom), ry: PUDDLE_DEPTH + zoom });
  }
  if (rightGutter > PUDDLE_GUTTER) {
    flora.puddles.push({ x: W - rightGutter * RIGHT_PUDDLE_AT, y: H - PUDDLE_Y, rx: Math.min(rightGutter * RIGHT_PUDDLE_SHARE, RIGHT_PUDDLE_MAX * zoom), ry: PUDDLE_DEPTH + zoom });
  }
  flora.puddles.push({ x: lerp(layout.colL, layout.colR, COLUMN_PUDDLE_FROM + rng() * COLUMN_PUDDLE_SPREAD), y: H - PUDDLE_Y, rx: COLUMN_PUDDLE_WIDTH * zoom, ry: COLUMN_PUDDLE_DEPTH + zoom });
}

/** The signed turn (radians, -π..π) from one angle to another. */
export function angleBetween(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
