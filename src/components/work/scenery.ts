// Everything on the Work page that is wood: the tree itself with the years
// and the spans marked on its bark, the grass at its foot, and the trees that
// stand either side of the page. Built once, as SVG markup; grown with the
// live forest's own generator (forest/world/wood.ts) and masters, so it is in
// the same hand.
//
// Units: CSS px of the Work page. The tree is measured from the trunk's
// centre line, the side trees from the edge of the page they stand at.

import { mulberry32 } from '../forest/world/math';
import { growBough, type Box, type StillTree } from '../forest/world/wood';
import type { Trunk } from '../forest/world/flora';
import { masters } from '../forest/paint/masters';
import { boughData, leafData } from '../forest/paint/svg/marks';
import { svgPart, trunkMatrix, type SvgInk } from '../forest/paint/svg/trunks';
import { ABOVE_PAGE, trunkHalfAt, type PlannedPiece, type WorkPlan } from './plan';
import { knot, limbWood, trunkWood } from './trunk';

/** Half the width of the tree's drawing: it reaches past every leaf. */
export const TREE_REACH = 380;
/** One CSS px of an object's drawing unit. */
export const OBJECT_UNIT = 5.5;

const INK: SvgInk = { ink: 'currentColor', paper: 'var(--color-bg)', violet: 'var(--color-pop)' };
/** The masters' pens are drawn for screen px; on this page a screen px is this many CSS px. */
const MASTER_PEN = 'calc(1 / var(--zoom))';
const UP = -Math.PI / 2;

/** The gap between strokes of shade on the bark and on the limbs. */
const BARK_GAP = 7;
const LIMB_GAP = 4.4;

/** Room kept clear of leaves round an object and its tag: half widths, and heights. */
const OBJECT_ROOM = { half: 70, high: 108 };
const TAG_ROOM = { half: 132, high: 66 };
const BOARD_ROOM = { half: 62, high: 88 };

/** The twigs a limb ends in. */
const TWIG_LENGTH = 34;
const TWIG_LENGTH_SPREAD = 20;
const TWIG_WIDTH = 3;
const TWIG_LEAF_SCALE = 1.05;
/** Where along the last stretch of a limb twigs grow, and how far they turn from it. */
const TWIGS = [{ at: 1, turn: 0 }, { at: 0.86, turn: -0.75 }];

/** The fringe of leaves along the top of the page. */
const FRINGE = { spacing: 74, length: 46, width: 1.7, leafScale: 0.86 };

const KNOTS = [{ across: 0.18, y: 1236, size: 17 }, { across: -0.1, y: 1840, size: 13 }];

interface SideTree {
  /** how far in from the edge of the page, and its trunk's width */
  inset: number;
  width: number;
  alpha: number;
  /** its boughs: one every `gap`, this long, thinner the further off it stands */
  gap: number;
  reach: number;
  leafScale: number;
  /** only where the page is at least this wide, screen px: it would crowd the limbs */
  from: number;
}
const LEFT_TREES: SideTree[] = [
  { inset: 372, width: 8, alpha: 0.12, gap: 250, reach: 42, leafScale: 0.62, from: 2380 },
  { inset: 288, width: 9, alpha: 0.17, gap: 230, reach: 48, leafScale: 0.66, from: 2090 },
  { inset: 202, width: 9, alpha: 0.24, gap: 210, reach: 52, leafScale: 0.72, from: 1800 },
  { inset: 138, width: 13, alpha: 0.42, gap: 190, reach: 62, leafScale: 0.84, from: 1550 },
  { inset: 58, width: 20, alpha: 0.8, gap: 176, reach: 74, leafScale: 0.98, from: 0 },
];
const RIGHT_TREES: SideTree[] = [
  { inset: 384, width: 8, alpha: 0.12, gap: 240, reach: 42, leafScale: 0.62, from: 2420 },
  { inset: 270, width: 9, alpha: 0.18, gap: 236, reach: 48, leafScale: 0.66, from: 2040 },
  { inset: 196, width: 8, alpha: 0.24, gap: 200, reach: 52, leafScale: 0.72, from: 1780 },
  { inset: 118, width: 14, alpha: 0.42, gap: 196, reach: 62, leafScale: 0.84, from: 1550 },
  { inset: 36, width: 19, alpha: 0.8, gap: 168, reach: 74, leafScale: 0.98, from: 0 },
];
/** Half the width of a side drawing, from the page's edge inwards. */
export const SIDE_REACH = 480;

const tenth = (n: number) => String(Math.round(n * 10) / 10);
const path = (cls: string, d: string) => (d ? `<path class="${cls}" d="${d}"/>` : '');

/** Boughs, then their leaves, each colour in one path. `near`: with the grain and the veins. */
function foliage(tree: StillTree, near = true): string {
  let out = '', barks = '';
  // Each limb hides the foot of the ones before it, so the outlines stay apart.
  for (const bough of tree.boughs) { const { outline, grain } = boughData(bough); out += path('bough', outline); barks += grain; }
  if (near) out += path('grain', barks);
  for (const violet of [false, true]) {
    let leaves = '', veins = '';
    for (const leaf of tree.leaves) if (leaf.violet === violet) { const data = leafData(leaf); leaves += data.outline; veins += data.veins; }
    out += path(violet ? 'leaf violet' : 'leaf', leaves) + (near ? path(violet ? 'vein violet' : 'vein', veins) : '');
  }
  return out;
}
const bare = (): StillTree => ({ trunk: null, boughs: [], leaves: [] });

/** What the leaves keep clear of. */
function roomFor(plan: WorkPlan): Box[] {
  const boxes = plan.pieces.flatMap(({ standX, standY, tagY }) => [
    { left: standX - OBJECT_ROOM.half, right: standX + OBJECT_ROOM.half, top: standY - OBJECT_ROOM.high, bottom: standY },
    { left: standX - TAG_ROOM.half, right: standX + TAG_ROOM.half, top: tagY - 6, bottom: tagY + TAG_ROOM.high },
  ]);
  for (const { standX } of plan.pieces) boxes.push({ left: standX - BOARD_ROOM.half, right: standX + BOARD_ROOM.half, top: -ABOVE_PAGE, bottom: BOARD_ROOM.high });
  return boxes;
}

function twigs({ limb, side }: PlannedPiece, seed: number, clear: readonly Box[]): string {
  const rng = mulberry32(seed), tree = bare(), { points } = limb, last = points.length - 1;
  for (const { at, turn } of TWIGS) {
    const i = Math.round(at * last), [x, y] = points[i], [bx, by] = points[i - 2];
    growBough(tree, rng, x, y, Math.atan2(y - by, x - bx) + turn * side, TWIG_LENGTH + rng() * TWIG_LENGTH_SPREAD, TWIG_WIDTH, TWIG_LEAF_SCALE, UP, clear);
  }
  return foliage(tree);
}

/** Round the bark where a year begins, a line that sags as a ring round a trunk does. */
function yearRing(plan: WorkPlan, y: number, seed: number): string {
  const rng = mulberry32(seed), half = trunkHalfAt(plan, y), sag = half * 0.09;
  const at = (t: number) => `${tenth(-half + 2 * half * t)} ${tenth(y + sag * 4 * t * (1 - t) + (rng() - 0.5) * 1.6)}`;
  return `M${at(0)}Q${at(0.2)} ${at(0.4)}M${at(0.63)}Q${at(0.82)} ${at(1)}`;
}

/** The spans on the bark: a line with a tick at each end for a job, a dot for a project, each led to its limb. */
function spans(plan: WorkPlan): string {
  let lines = '', dots = '';
  const dot = (x: number, y: number) => `<circle cx="${tenth(x)}" cy="${tenth(y)}" r="2.3"/>`;
  for (const { kind, lane, side, y, spanTop, spanBottom } of plan.pieces) {
    const edge = side * trunkHalfAt(plan, y);
    if (kind === 'project') {
      const x = edge - side * 7;
      lines += `M${tenth(x)} ${tenth(y)}H${tenth(edge + side * 4)}`;
      dots += dot(x, y);
      continue;
    }
    const x = plan.laneX + lane * plan.laneGap, tick = 2;
    // Neighbours in a lane do not touch.
    const top = spanTop + 1.5, bottom = spanBottom - 1.5;
    lines += `M${tenth(x)} ${tenth(top)}V${tenth(bottom)}M${tenth(x - tick)} ${tenth(top)}h${tick * 2}M${tenth(x - tick)} ${tenth(bottom)}h${tick * 2}M${tenth(x)} ${tenth(y)}H${tenth(edge + side * 4)}`;
    dots += dot(x, y);
  }
  return `${path('span', lines)}<g class="dots">${dots}</g>`;
}

/** Grass and ferns along the ground, from one x to another; `gap` left bare for the roots. */
function growth(seed: number, y: number, from: number, to: number, gap: number): string {
  const rng = mulberry32(seed);
  let out = '';
  for (let x = from; x < to; x += 9 + rng() * 17) {
    const scale = 0.4 + rng() * 0.36, isFern = rng() < 0.28, py = y + rng() * 7;
    if (Math.abs(x) > gap) out += `<use href="#${isFern ? 'work-fern' : 'work-grass'}" transform="translate(${tenth(x)} ${tenth(py)}) scale(${scale.toFixed(2)})"/>`;
  }
  return out;
}

export function treeSvg(plan: WorkPlan): string {
  const clear = roomFor(plan), bark = trunkWood(plan, { scale: 1, originX: 0, originY: 0, grain: BARK_GAP, above: ABOVE_PAGE });
  const fringe = bare(), rng = mulberry32(67);
  const reach = plan.kind === 'wide' ? TREE_REACH : 0;
  for (let x = -reach + 30; x < reach; x += FRINGE.spacing * (0.7 + rng() * 0.6)) {
    growBough(fringe, rng, x, -16, Math.PI / 2 + (rng() - 0.5) * 1.5, FRINGE.length * (0.6 + rng() * 0.7), FRINGE.width, FRINGE.leafScale, Math.PI / 2, clear);
  }
  let out = `<g class="fringe">${foliage(fringe)}</g>`;
  out += plan.pieces.map((piece, i) => twigs(piece, 500 + i * 7, clear)).join('');
  out += path('wood', bark.outline) + path('shade', bark.hatch) + path('grain', bark.grain);
  if (plan.kind === 'wide') for (const { across, y, size } of KNOTS) out += path('knot', knot(across * trunkHalfAt(plan, y), y, size));
  out += path('ring', plan.years.map(({ top }, i) => yearRing(plan, top, 21 + i)).join(''));
  plan.pieces.forEach(({ limb }, i) => {
    const wood = limbWood(limb, LIMB_GAP, 300 + i);
    out += path('wood', wood.outline) + path('shade', wood.hatch) + path('grain', wood.grain);
  });
  out += spans(plan);
  return out;
}

function sideTree(spec: SideTree, side: -1 | 1, seed: number, footY: number): string {
  const rng = mulberry32(seed), { inset, width, gap, reach, leafScale } = spec;
  // Measured from the edge of the page inwards: to the right on the left-hand side.
  const x = -side * inset, topX = x + (rng() - 0.5) * 16, topY = -ABOVE_PAGE;
  const trunk: Trunk = { footX: x, footY, bendX: (x + topX) / 2, topX, topY, footWidth: width, topWidth: width * 0.72, side: 1, tree: -1 };
  const tree = bare();
  let way = rng() < 0.5 ? -1 : 1;
  for (let y = footY - 190; y > topY; y -= gap * (0.6 + rng() * 0.8)) {
    way = rng() < 0.3 ? way : -way;
    const rise = 0.1 + rng() * 0.6, angle = way > 0 ? -rise : Math.PI + rise;
    growBough(tree, rng, x + (topX - x) * (footY - y) / (footY - topY) + way * width * 0.25, y, angle, reach * (0.65 + rng() * 0.7), Math.max(1, width * 0.14), leafScale, UP, []);
  }
  const wide = spec.from ? ` data-from="${spec.from}"` : '';
  return `<g class="side-tree" opacity="${spec.alpha}"${wide}><g transform="${trunkMatrix(trunk)}">${svgPart(masters.trunks[seed % masters.trunks.length].part('trunk'), INK, '1', MASTER_PEN)}</g>${foliage(tree, !spec.from)}</g>`;
}

/** The trees at one side of the page, furthest first. */
export function sideSvg(side: -1 | 1, footY: number): string {
  const trees = side < 0 ? LEFT_TREES : RIGHT_TREES;
  return trees.map((spec, i) => sideTree(spec, side, 85 + i * 3 + (side > 0 ? 40 : 0), footY - 8 + i * 3)).join('');
}

/** One tuft of grass and one fern, which the whole ground is made of. */
function plants(): string {
  const plant = (part: string) => `<g id="work-${part}">${svgPart(masters.plants.part(part), INK, '1', MASTER_PEN)}</g>`;
  return `<defs>${plant('grass')}${plant('fern')}</defs>`;
}

/** The ground across the whole page: measured from its middle. */
export function groundSvg(footY: number, half: number): string {
  return `${plants()}<g class="ground far">${growth(3, footY - 14, -half, half, 78)}</g><g class="ground">${growth(4, footY + 8, -half, half, 60)}</g>`;
}
