// The Work tree, planned: how tall each year stands on the trunk, where each
// piece's limb leaves it, and how the limb wanders. One plan, two drawings:
// the Work page draws it at full size (scenery.ts), and the clearing shows the
// same tree from afar, WORK_ZOOM times smaller (forest/world/work-tree.ts),
// which is why the trip can fly to the very trunk it lands on.
//
// Pure numbers, no DOM: it runs at build time and in the forest's worker.
//
// Units: CSS px of the Work page, x from the trunk's centre line, y down from
// the top of the page; angles in radians.

import { WORK_PIECES, type Month, type WorkPiece } from '../../data/work';
import { lerp, mulberry32 } from '../forest/world/math';

/** 'wide' has work on the left limbs and projects on the right; 'narrow' (a phone) has all of them on the right in date order. */
export type PlanKind = 'wide' | 'narrow';
/** There is room for both sides from this many screen px of page (the media queries in WorkTree.astro and global.css say the same). */
export const WIDE_FROM = 1190;
/** How far the wood goes on above the page, CSS px: seen on the way in. */
export const ABOVE_PAGE = 460;
export type Point = readonly [x: number, y: number];

export interface PlannedLimb {
  /** the centreline, from inside the trunk to the tip */
  points: Point[];
  footWidth: number;
  tipWidth: number;
}
export interface PlannedPiece extends WorkPiece {
  side: -1 | 1;
  /** where the limb leaves the trunk */
  y: number;
  limb: PlannedLimb;
  /** where the object stands: its foot, on the limb's upper edge */
  standX: number;
  standY: number;
  /** the top of the name tag under the limb */
  tagY: number;
}
export interface PlannedYear {
  year: number;
  top: number;
  /** under the first of its months: here its date is cut */
  dateTop: number;
  bottom: number;
}
export interface WorkPlan {
  kind: PlanKind;
  years: PlannedYear[];
  pieces: PlannedPiece[];
  /** the trunk's foot, and the page's height */
  footY: number;
  height: number;
  /** half the trunk's width at the foot and at the top of the page */
  footHalf: number;
  topHalf: number;
}

/** 'present' is the end of this year (the site is built with the year it is). */
const LATEST_YEAR = 2026;

interface Shape {
  /** how high each year's twelve months are, newest first: long empty stretches are shorter, never out of order */
  monthsHeights: Record<number, number>;
  /** the room for a year's date, below its months: what was done that year stands above it */
  dateRoom: number;
  /** the first year's top */
  top: number;
  /** what is left of the first year (its months before the oldest piece are cut off) */
  ground: number;
  footHalf: number;
  topHalf: number;
  standX: number;
  limbLength: number;
  limbFootWidth: number;
  limbTipWidth: number;
  /** where selected limbs leave the trunk: within the span, by eye, so that neighbours have air */
  limbAt: Record<string, number>;
}

const SHAPES: Record<PlanKind, Shape> = {
  wide: {
    monthsHeights: { 2026: 760, 2025: 620, 2024: 260, 2023: 220, 2022: 200, 2021: 50 },
    dateRoom: 70, top: 90, ground: 100, footHalf: 64, topHalf: 52, standX: 186,
    limbLength: 268, limbFootWidth: 25, limbTipWidth: 3.6,
    limbAt: { 'abundant-ai': 408, 'habitual-reward-hacking': 214, kiln: 405, 'neurotech-eeg': 640, 'chip-power-gnn': 1042, 'open-project-platform': 1252, 'chess-rag': 1420, 'classroom-scraper': 1716, cubesat: 2042 },
  },
  narrow: {
    monthsHeights: { 2026: 1370, 2025: 1000, 2024: 345, 2023: 235, 2022: 205, 2021: 40 },
    dateRoom: 78, top: 60, ground: 90, footHalf: 25, topHalf: 20, standX: 172,
    limbLength: 268, limbFootWidth: 15, limbTipWidth: 2.8,
    limbAt: { 'abundant-ai': 830, 'habitual-reward-hacking': 202, kiln: 608, 'emotion-representations': 402, 'neurotech-eeg': 1090, 'chip-power-gnn': 1600, 'open-project-platform': 1825, 'chess-rag': 2213, 'classroom-scraper': 2700, cubesat: 2886 },
  },
};

/** The limb is drawn through this many points. */
const LIMB_STEPS = 24;
/** Each limb goes its own way: it rises or sinks as it leaves the trunk, and again past its object, by up to this much. */
const LEAVE_ANGLE = 0.3;
const TIP_RISE_MIN = 0.12;
const TIP_RISE_SPREAD = 0.6;
/** Near its object a limb lies within this many radians of level. */
const STAND_ANGLE = 0.05;
/** A kink: at every KINK_EVERY-th point the limb turns by up to KINK. */
const KINK_EVERY = 4;
const KINK = 0.5;
/** Limb lengths vary by this share either way. */
const LENGTH_JITTER = 0.1;
/** The tag hangs this far below the limb. */
const TAG_DROP = 9;
const MONTHS = 12;

/** How thick a limb is a share `t` along it. */
export const limbWidthAt = (limb: PlannedLimb, t: number) => limb.tipWidth + (limb.footWidth - limb.tipWidth) * (1 - t) ** 1.25;
/** Half the trunk's width at y. */
export const trunkHalfAt = (plan: WorkPlan, y: number) => lerp(plan.topHalf, plan.footHalf, Math.max(0, y / plan.footY) ** 1.6);

function growLimb(seed: number, side: -1 | 1, y: number, shape: Shape): PlannedLimb {
  const rng = mulberry32(seed);
  const length = shape.limbLength * (1 - LENGTH_JITTER + rng() * 2 * LENGTH_JITTER), step = length / LIMB_STEPS;
  const leave = (rng() - 0.35) * 2 * LEAVE_ANGLE, stand = (rng() - 0.5) * 2 * STAND_ANGLE, tip = -TIP_RISE_MIN - rng() * TIP_RISE_SPREAD;
  const points: Point[] = [[side * shape.topHalf * 0.8, y]];
  // Angles are measured as if the limb ran to the right (up is negative), then mirrored.
  let angle = leave, kink = 0;
  for (let i = 1; i <= LIMB_STEPS; i++) {
    const [px, py] = points[i - 1], out = Math.abs(px);
    const nearObject = 1 - Math.min(1, Math.abs(out - shape.standX) / 62);
    const heading = out < shape.standX ? lerp(leave, stand, Math.min(1, out / (shape.standX - 48))) : lerp(stand, tip, Math.min(1, (out - shape.standX) / 80));
    if (i % KINK_EVERY === 0) kink = (rng() - 0.5) * 2 * KINK;
    angle += (heading + kink * (1 - nearObject) - angle) * 0.42;
    points.push([px + side * Math.cos(angle) * step, py + Math.sin(angle) * step]);
  }
  return { points, footWidth: shape.limbFootWidth * (0.9 + rng() * 0.2), tipWidth: shape.limbTipWidth };
}

export function planWork(kind: PlanKind): WorkPlan {
  const shape = SHAPES[kind];
  const years: PlannedYear[] = [];
  let y = shape.top;
  for (let year = LATEST_YEAR; year in shape.monthsHeights; year--) {
    const dateTop = y + shape.monthsHeights[year], bottom = dateTop + shape.dateRoom;
    years.push({ year, top: y, dateTop, bottom });
    y = bottom;
  }
  // The oldest piece begins partway through its year; the months before it are below ground.
  const footY = y + shape.ground;
  /** The y of a point in time: months run up the trunk, January lowest. */
  const at = ([year, month]: Month, share: number) => {
    const { top, dateTop } = years.find((entry) => entry.year === year)!;
    return dateTop - (dateTop - top) * (month - 1 + share) / MONTHS;
  };
  const spans = WORK_PIECES.map(({ from, to }) => ({ top: at(to === 'present' ? [LATEST_YEAR, MONTHS] : to, 1), bottom: at(from, 0) }));
  const base = { kind, years, footY, height: footY + 24, footHalf: shape.footHalf, topHalf: shape.topHalf };
  // Anchor the random sequence so adding newer entries preserves older branch shapes.
  const seedOrigin = WORK_PIECES.findIndex(entry => entry.slug === 'neurotech-eeg');
  const pieces = WORK_PIECES.map((piece, i): PlannedPiece => {
    const side = kind === 'wide' && piece.kind === 'work' ? -1 : 1;
    const { top, bottom } = spans[i], limbY = shape.limbAt[piece.slug] ?? (top + bottom) / 2;
    if (limbY < top || limbY > bottom) throw new Error(`work plan (${kind}): ${piece.slug} would grow from the trunk outside its own dates (${top}-${bottom})`);
    const limb = growLimb(900 + (i - seedOrigin) * 17, side, limbY, shape);
    let near = 0;
    limb.points.forEach(([x], k) => { if (Math.abs(Math.abs(x) - shape.standX) < Math.abs(Math.abs(limb.points[near][0]) - shape.standX)) near = k; });
    const half = limbWidthAt(limb, near / LIMB_STEPS) / 2, [, standCentre] = limb.points[near];
    return { ...piece, side, y: limbY, limb, standX: side * shape.standX, standY: standCentre - half + 0.8, tagY: standCentre + half + TAG_DROP };
  });
  return { ...base, pieces };
}
