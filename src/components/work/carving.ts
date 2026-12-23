// The years on the Work tree, cut into the bark with a pocket knife. A digit
// is two or three cuts; a cut is a V-shaped groove, wide where the knife went
// deep and running out to nothing where it was drawn off, so where two meet
// they overshoot a little. Light falls from the upper left (trunk.ts), so in
// every groove the wall towards the light lies in shade, and the one across
// from it is lit.
//
// Over each date the edges of the trunk are nicked. No two digits are the
// same: every cut is made anew, a little off.
//
// Units: CSS px of the Work page; the digits' own cuts are in shares of the
// digit's width and height.

import { mulberry32 } from '../forest/world/math';
import { trunkHalfAt, type PlannedYear, type Point, type WorkPlan } from './plan';
import { curveThrough, trunkEdgeAt } from './trunk';

type Cut = readonly Point[];

/** Each digit's cuts, in the order they are made: two points are a straight cut, more a curved one. */
const DIGITS: Record<string, readonly Cut[]> = {
  0: [[[0.66, -0.04], [0.2, 0.2], [0.05, 0.54], [0.24, 0.86], [0.62, 1.03]], [[0.34, 0.01], [0.82, 0.18], [0.95, 0.5], [0.78, 0.84], [0.4, 1.04]]],
  1: [[[0.12, 0.3], [0.66, -0.04]], [[0.57, -0.04], [0.52, 1.03]], [[0.12, 0.98], [0.96, 0.96]]],
  2: [[[0.02, 0.33], [0.17, 0.09], [0.52, 0]], [[0.32, -0.01], [0.82, 0.12], [0.84, 0.47]], [[0.95, 0.33], [0, 1.01]], [[-0.05, 0.96], [1.06, 0.93]]],
  3: [[[0.02, 0.06], [0.98, 0.02]], [[0.95, 0], [0.34, 0.45]], [[0.27, 0.42], [0.84, 0.5], [0.96, 0.77], [0.6, 1], [0, 0.93]]],
  4: [[[0.7, -0.06], [-0.02, 0.69]], [[-0.07, 0.66], [1.1, 0.62]], [[0.74, 0.12], [0.7, 1.06]]],
  5: [[[0.24, -0.04], [0.14, 0.5]], [[0.12, 0.03], [1.02, 0]], [[0.06, 0.48], [0.6, 0.36], [0.96, 0.62], [0.7, 0.94], [0, 0.98]]],
  6: [[[0.88, -0.05], [0.3, 0.3], [0.05, 0.76]], [[0.04, 0.58], [0.16, 0.92], [0.6, 1.02]], [[0.06, 0.68], [0.5, 0.42], [0.95, 0.6], [0.84, 0.92], [0.4, 1.03]]],
};

/** How the date lies on the trunk: in one row where that is wide enough, else in two. Shares of half the trunk's width. */
const LAYOUT = {
  wide: { rows: 1, width: 0.305, height: 0.645, gap: 0.083, groove: 0.102 },
  narrow: { rows: 2, width: 0.505, height: 0.915, gap: 0.19, groove: 0.158 },
} as const;
/** The space between two rows, as a share of a digit's height. */
const ROW_GAP = 0.3;
/** Every date begins this far under its notches, px. */
const UNDER_NOTCH = 13;
/** The knife slips: a cut's points are off by up to this share of the digit, a digit turned by up to this many radians and set off by this share. */
const SLIP = 0.035;
const TURN = 0.055;
const SET_OFF = 0.045;
/** The middle of the trunk is nearest: a line round it sags by this share of half its width. */
const SAG = 0.07;
/** A groove is open by this share of its length; from there the knife rises, until at the end it is this much shallower, and slips out. */
const OPENS = 0.16;
const RISES = 0.5;
const SLIPS_OUT = 0.12;
/** Points along a groove. */
const STEPS = 14;
/** Its edges are ragged by up to this share of its width. */
const RAGGED = 0.09;
/** Bark right beside a cut is bare of grain, this much wider than the groove all round, px. */
const BARE = 2.2;
/** Where light comes from. */
const LIGHT: Point = [-0.62, -0.78];
/** Notches in the trunk's edges over a date: how far in, and how wide open, px on the wide trunk; and how far beyond the edge its line is broken. */
const NOTCH = { deep: 15, open: 9, beyond: 2 };
/** Splinters the knife left beside the cuts: how many to a date, how long, px. */
const CHIPS = { count: 3, length: 4.5, width: 1.7 };
/** The grain parts round the date in this many lines a side, this far apart, px. */
const PARTING = { lines: 2, apart: 3.6, past: 15 };

const tenth = (n: number) => String(Math.round(n * 10) / 10);
const line = (cls: string, d: string) => `<path class="${cls}" d="${d}"/>`;
const area = (one: readonly Point[], other: readonly Point[]) => `${curveThrough(one)}${curveThrough([...other].reverse(), 'L')}Z`;

/** Evenly spread points on a smooth curve through `points` (Catmull-Rom). */
function smooth(points: Cut, steps: number): Point[] {
  const last = points.length - 1, at = (i: number) => points[Math.max(0, Math.min(last, i))];
  return Array.from({ length: steps + 1 }, (_, k) => {
    const t = (k / steps) * last, i = Math.min(last - 1, Math.floor(t)), u = t - i;
    const mix = (axis: 0 | 1) => {
      const a = at(i - 1)[axis], b = at(i)[axis], c = at(i + 1)[axis], d = at(i + 2)[axis];
      return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
    };
    return [mix(0), mix(1)];
  });
}

/** One groove, `width` px at its deepest, along `way`. */
function groove(way: readonly Point[], width: number, rng: () => number): { bare: string; cut: string } {
  const last = way.length - 1, near: Point[] = [], floor: Point[] = [], far: Point[] = [], bare: Point[][] = [[], []];
  const [ax, ay] = way[0], [bx, by] = way[last];
  // The wall towards the light is the dark one, for the whole of the cut.
  const towards = (by - ay) * LIGHT[0] - (bx - ax) * LIGHT[1] > 0 ? 1 : -1;
  way.forEach(([x, y], i) => {
    const [px, py] = way[Math.max(0, i - 1)], [qx, qy] = way[Math.min(last, i + 1)], d = Math.hypot(qx - px, qy - py) || 1;
    const nx = ((qy - py) / d) * towards, ny = (-(qx - px) / d) * towards, t = i / last;
    const deep = Math.min(1, (t / OPENS) ** 0.7) * (1 - RISES * t ** 1.4) * Math.min(1, ((1 - t) / SLIPS_OUT) ** 0.7), half = (width / 2) * deep;
    const off = (by: number): Point => [x + nx * by, y + ny * by];
    near.push(off(half * (1 + (rng() - 0.5) * 2 * RAGGED)));
    far.push(off(-half * (1 + (rng() - 0.5) * 2 * RAGGED)));
    floor.push(off(-half * (0.12 + rng() * 0.16)));
    bare[0].push(off(half + BARE)); bare[1].push(off(-half - BARE));
  });
  return {
    bare: line('bare', area(bare[0], bare[1])),
    cut: line('groove', area(near, far)) + line('groove-lit', area(floor, far)) + line('groove-near', curveThrough(near)) + line('groove-far', curveThrough(far)),
  };
}

/** Where a year is marked, notches and the date under them: where it begins, or the first place below that where no limb leaves the trunk. */
function placeFor(plan: WorkPlan, { top, bottom }: PlannedYear, high: number): number {
  const feet = plan.pieces.map(({ y, limb }) => ({ top: y - limb.footWidth - NOTCH.open, bottom: y + limb.footWidth + NOTCH.open })).sort((a, b) => a.top - b.top);
  let y = top;
  for (const foot of feet) if (foot.top < y + UNDER_NOTCH + high && foot.bottom > y) y = foot.bottom;
  return y + UNDER_NOTCH + high < bottom ? y : top;
}

function date(plan: WorkPlan, entry: PlannedYear): string {
  const missing = [...String(entry.year)].find((digit) => !(digit in DIGITS));
  if (missing) throw new Error(`carving: ${entry.year} needs the cuts of a ${missing} (DIGITS)`);
  const rng = mulberry32(entry.year * 7 + (plan.kind === 'wide' ? 0 : 3)), slip = (by: number) => (rng() - 0.5) * 2 * by;
  const { rows, width, height, gap, groove: thick } = LAYOUT[plan.kind], half = trunkHalfAt(plan, entry.top);
  const w = width * half, h = height * half, between = gap * half, digits = [...String(entry.year)], perRow = digits.length / rows;
  const high = h * (rows + (rows - 1) * ROW_GAP), notch = placeFor(plan, entry, high), top = notch + UNDER_NOTCH, left = -(perRow * w + (perRow - 1) * between) / 2;
  let bare = '', cuts = '';
  digits.forEach((digit, i) => {
    const column = i % perRow, row = Math.floor(i / perRow), middle = left + column * (w + between) + w / 2;
    const cx = middle + slip(SET_OFF) * w, cy = top + row * h * (1 + ROW_GAP) + h / 2 + slip(SET_OFF) * h + SAG * half * (1 - (middle / half) ** 2);
    const turn = slip(TURN), cos = Math.cos(turn), sin = Math.sin(turn);
    for (const cut of DIGITS[digit]) {
      const made = cut.map(([x, y]): Point => {
        const dx = (x - 0.5 + slip(SLIP)) * w, dy = (y - 0.5 + slip(SLIP)) * h;
        return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
      });
      const { bare: around, cut: groovy } = groove(smooth(made, STEPS), thick * half * (0.9 + rng() * 0.25), rng);
      bare += around; cuts += groovy;
    }
  });
  const right = -left, bottom = top + high;
  let parting = '';
  for (const side of [-1, 1]) for (let i = 0; i < PARTING.lines; i++) {
    const x = (side < 0 ? left : right) + side * (PARTING.apart * (i + 1) + slip(0.8)), past = PARTING.past * (0.6 + rng() * 0.8), back = side * PARTING.apart * 1.4;
    if (Math.abs(x) < half * 0.94) parting += curveThrough([[x - back, top - past], [x, top], [x + slip(0.8), (top + bottom) / 2], [x, bottom], [x - back, bottom + past]]);
  }
  for (let i = 0; plan.kind === 'wide' && i < CHIPS.count; i++) {
    const x = left + (right - left) * (i + 0.2 + rng() * 0.6) / CHIPS.count, y = rng() < 0.5 ? top - 5 - rng() * 3 : bottom + 6 + rng() * 4, angle = rng() * Math.PI, long = CHIPS.length * (0.7 + rng() * 0.6);
    cuts += groove(smooth([[x, y], [x + Math.cos(angle) * long, y + Math.sin(angle) * long]], 4), CHIPS.width, rng).cut;
  }
  return bare + line('grain', parting) + cuts + notches(plan, notch, rng);
}

/** Over a date: a nick in each edge of the trunk, unless a limb leaves it there. */
function notches(plan: WorkPlan, y: number, rng: () => number): string {
  const size = (trunkHalfAt(plan, y) / plan.topHalf) * (plan.kind === 'wide' ? 1 : 0.5);
  let out = '';
  for (const side of [-1, 1] as const) {
    if (plan.pieces.some((piece) => piece.side === side && Math.abs(piece.y - y) < piece.limb.footWidth + NOTCH.open - 1)) continue;
    const edge = trunkEdgeAt(plan, side, y), at = (into: number, down: number): Point => [edge - side * into * size, y + down * size];
    const upper = at(0, -NOTCH.open / 2), lower = at(0, NOTCH.open / 2 + 1), tip = at(NOTCH.deep * (0.85 + rng() * 0.3), 1.5 + rng()), floor = at(0, 1.2);
    const above = at(NOTCH.deep * 0.4, -NOTCH.open * 0.22), below = at(NOTCH.deep * 0.45, NOTCH.open * 0.36);
    const through = (points: readonly Point[]) => points.map(([px, py], i) => `${i ? 'L' : 'M'}${tenth(px)} ${tenth(py)}`).join('');
    out += line('bare', `${through([at(-NOTCH.beyond, -NOTCH.open / 2), above, tip, below, at(-NOTCH.beyond, NOTCH.open / 2 + 1)])}Z`);
    out += line('groove', `${through([upper, above, tip, below, lower])}Z`) + line('groove-lit', `${through([floor, tip, below, lower])}Z`) + line('groove-near', through([upper, above, tip])) + line('groove-far', through([tip, below, lower]));
  }
  return out;
}

/** The years cut into the trunk, as SVG markup (inked by wood.css). */
export const carvedYears = (plan: WorkPlan): string => plan.years.map((entry) => date(plan, entry)).join('');
