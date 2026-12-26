// SKETCH. The fork in an arm of a nerve cell. The arm runs plain for a bit, splits in
// two, each half splits again, and then the tips are drawn together until a single
// line carries on.
//
// Units: CSS px in margin coordinates, y down.

import { lerp, mulberry32 } from '../../forest/world/math';
import type { Point } from '../../ink/pen';
import { curveThrough } from '../../work/trunk';

export interface Tuft {
  /** The plain part of the arm, from the cell to the first split. */
  stem: string;
  twigs: string;
  yTop: number;
  yFoot: number;
}

interface Range {
  least: number;
  most: number;
}

/** The plain part of the arm, and from the first split to where all the tips are one line, px at scale 1. */
const STEM: Range = { least: 9, most: 14 };
const FORKED: Range = { least: 46, most: 58 };
/** The most of a line's length that one tuft takes. */
const MOST_OF_LINE = 0.6;
/** Points along the arm where it is forked. */
const ARM_POINTS = 60;

/** Where along the fork (0 at the first split, 1 at the single line) the tips are furthest apart. */
const SPREAD_AT: Range = { least: 0.46, most: 0.54 };
/** How far the four tips are then from the arm's own course, px at scale 1. The wide half lies on the outside of a bend. */
const WIDE_TIP: Range = { least: 7.2, most: 9.2 };
const WIDE_INNER_TIP: Range = { least: 2.4, most: 3.4 };
const NARROW_TIP: Range = { least: -6.5, most: -5 };
const NARROW_INNER_TIP: Range = { least: -1.8, most: -0.8 };
/** Where the wide and the narrow half split again. */
const WIDE_SPLITS: Range = { least: 0.17, most: 0.23 };
const NARROW_SPLITS: Range = { least: 0.24, most: 0.31 };
/** Where each tip is back on the line, in the order of the tips above, so that they come in one by one. */
const GATHERED = [0.9, 0.78, 1, 0.84] as const;
/** A tip crosses the line a little before it settles on it, as a part of how far out it was. */
const CROSSES = 0.12;

const lengthOf = (line: readonly Point[]) => line.reduce((sum, [x, y], i) => (i ? sum + Math.hypot(x - line[i - 1][0], y - line[i - 1][1]) : 0), 0);

/** `count` + 1 points at even distances along a line, from `from` to `to` px along it. */
function evenly(line: readonly Point[], from: number, to: number, count: number): Point[] {
  const out: Point[] = [];
  let i = 1, gone = 0;
  for (let k = 0; k <= count; k++) {
    const far = lerp(from, to, k / count);
    for (;;) {
      const [a, b] = [line[i - 1], line[i]], step = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (far <= gone + step || i === line.length - 1) {
        const t = step ? Math.min(1, (far - gone) / step) : 1;
        out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]);
        break;
      }
      gone += step;
      i++;
    }
  }
  return out;
}

/** One point of a twig: how far along the fork it is, and how far to the side of the arm's course, px. */
type Beside = readonly [along: number, aside: number];

/** Forks the start of a line that sets out from a cell. Returns the tuft, a way through it for a signal, and what is left of the line. */
export function fork(line: readonly Point[], scale: number, seed: number): { tuft: Tuft; through: Point[]; rest: Point[] } {
  const rng = mulberry32(seed), pick = ({ least, most }: Range) => lerp(least, most, rng());
  const long = lengthOf(line), plainPart = pick(STEM) * scale, wanted = plainPart + pick(FORKED) * scale;
  // On a short line the whole fork is made smaller.
  const fits = Math.min(1, (long * MOST_OF_LINE) / wanted), stem = plainPart * fits, end = wanted * fits;
  const course = evenly(line, stem, end, ARM_POINTS);
  const headingAt = (k: number) => {
    const a = course[Math.max(0, k - 3)], b = course[Math.min(ARM_POINTS, k + 3)];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  };
  // Positive is to the right of the way the line runs, on screen; a bend to the right has its outside on the left.
  const turn = Math.sin(headingAt(ARM_POINTS) - headingAt(0)), outside = turn > 0 ? -1 : 1;
  const place = ([along, aside]: Beside): Point => {
    const k = Math.round(along * ARM_POINTS), [x, y] = course[k], heading = headingAt(k), off = aside * outside * scale * fits;
    return [x - Math.sin(heading) * off, y + Math.cos(heading) * off];
  };

  const spread = pick(SPREAD_AT);
  /** From the furthest point of a tip back onto the line. */
  const gather = (tip: number, back: number): Beside[] => [
    [spread, tip],
    [lerp(spread, back, 0.35), tip * 0.68],
    [lerp(spread, back, 0.72), -tip * CROSSES],
    [back, 0],
  ];
  /** The two twigs of one half: the outer one from the first split on, and the inner one that leaves it at `splits`. */
  const half = (tip: number, inner: number, splits: number, [back, innerBack]: readonly number[]): Point[][] => {
    // The pen runs midway between two points (see curveThrough), so the inner twig starts there.
    const before = place([splits * 0.75, tip * 0.38]), after = place([splits * 1.25, tip * 0.66]);
    const split: Point = [(before[0] + after[0]) / 2, (before[1] + after[1]) / 2];
    return [
      [place([0, 0]), before, after, ...gather(tip, back).map(place)],
      [split, place([lerp(splits, spread, 0.5), lerp(tip * 0.52, inner, 0.6)]), ...gather(inner, innerBack).map(place)],
    ];
  };
  const twigs = [
    ...half(pick(WIDE_TIP), pick(WIDE_INNER_TIP), pick(WIDE_SPLITS), [GATHERED[0], GATHERED[1]]),
    ...half(pick(NARROW_TIP), pick(NARROW_INNER_TIP), pick(NARROW_SPLITS), [GATHERED[2], GATHERED[3]]),
  ];

  const plain = evenly(line, 0, stem, 3), rest = evenly(line, end, long, Math.max(4, Math.round((long - end) / 5)));
  // The narrow half's outer twig runs the whole way, so a signal takes that one. The others end on the
  // line before the last tip is in, so the line itself is drawn from where the first of them comes back.
  const single = evenly(line, lerp(stem, end, GATHERED[1]), end, 6);
  const ys = [...plain, ...twigs.flat()].map(([, y]) => y);
  return {
    tuft: { stem: curveThrough(plain), twigs: [...twigs, single].map((twig) => curveThrough(twig)).join(''), yTop: Math.min(...ys), yFoot: Math.max(...ys) },
    through: [...plain, ...twigs[2].slice(1)],
    rest,
  };
}
