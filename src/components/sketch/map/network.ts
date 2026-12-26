// SKETCH. Plans the network of nerve cells down the EEG post's margin: where the
// cells sit, two side by side where there is room, and the strands between them.
// Every arm of a cell carries on as a strand to another cell; none ends loose.
//
// Units: CSS px from the margin's upper-left corner, y down.

import { clamp, lerp, mulberry32 } from '../../forest/world/math';
import type { Point } from '../../ink/pen';
import { curveThrough } from '../../work/trunk';
import type { Margin } from './indicator';
import { armTip, buildNeuron, type NeuronGeometry } from './neuron';

/** The same network every time, whatever the size of the window. */
const NETWORK_SEED = 137;
/** Room kept free at the margin's left (the text) and right (the page's edge), px. */
const EDGE_LEFT = 14;
const EDGE_RIGHT = 10;
/** Room kept free around every drawing, px. */
const DRAWING_PAD_X = 12;
const DRAWING_PAD_Y = 14;
/** The narrowest gap a cell sits in, and the narrowest that holds two side by side, px. */
const ROOM_FOR_ONE = 64;
const ROOM_FOR_TWO = 124;
/** The way down from one row of cells to the next, px. */
const ROW_STEP_MIN = 148;
const ROW_STEP_MAX = 184;
/** Free room a cell needs above and below its middle, px. */
const CELL_ROOM = 34;
/** How far up and down from its place a row looks for a wider gap, px. */
const GAP_SEEK_RANGE = 38;
/** The heights of the first cell, and of the last one above the end of the post, px. */
const FIRST_CELL_Y = 54;
const LAST_CELL_ABOVE_END = 24;
/** The least way from the last row to the final cell, px. */
const LAST_STEP_MIN = 112;

/** Fewest arms on a cell: with two it would look like a bead on a line. */
const FEWEST_ARMS = 3;
/** How far from straight up or down an arm may point, rad: the signal's own arm, and one for a strand out to the side. */
const LEAD_ARM_CONE = 0.8;
const SIDE_ARM_TURN = 1.12;
/** The least angle between two arms on the same side of a cell, rad: wide, so a cell is a star. */
const ARM_GAP = 1;
/** How far the signal's arm leans, rad, so its strand sweeps to one side and then the other. */
const LEAN = 0.5;
/** How far a strand runs on in the direction of its arm, as a part of its height. */
const RUN_ON = 0.5;

/** How far out a side strand goes from the cells it is beside, px, and the least that still looks like its own strand. */
const PASS_BY = [40, 30] as const;
const PASS_BY_LEAST = 24;
/** Free height a side strand needs at its farthest, above and below, px. */
const PASS_BY_ROOM = 20;
/** Room between a strand and a drawing, and between two strands that both go round it, px. */
const STRAND_CLEAR = 9;
const STRANDS_APART = 10;
/** Room between a strand and the middle of a cell it only passes, px. */
const CELL_CLEAR = { across: 14, down: 20 };
/** Two strands may come together this near to an end of either, px. Elsewhere a side strand keeps `STRANDS_APART` from every other. */
const STRANDS_MEET = 30;
/** The tightest bend a side strand may make, as a radius, px. */
const TIGHTEST_BEND = 11;
/** The spacing of the points a strand is worked out at, px. */
const STRAND_STEP = 5;
/** Rounds of straightening for a strand that is pushed aside; by then it no longer moves. */
const STRAND_ROUNDS = 1500;
/** How strongly such a strand is drawn back to its own curve, against its stiffness of 1. */
const CURVE_PULL = 0.003;

/** Height of one slice of the drawing, px. Only the slices near the reader are repainted. */
const BAND_HIGH = 360;

/** One point along a strand, worked out beforehand so that no frame has to ask the page. */
export interface PathSample {
  x: number;
  y: number;
  /** How far along the strand it lies, 0 to 1. */
  s: number;
}

/** A line from one cell to another. */
export interface Strand {
  d: string;
  yStart: number;
  yEnd: number;
  samples: PathSample[];
  /** Whether the signal's bright point runs down it. The others only fill with ink. */
  leads: boolean;
}

/** One slice of the network, drawn as its own small picture. */
export interface NetworkBand {
  yMin: number;
  yMax: number;
  neurons: NeuronGeometry[];
  strands: Strand[];
}

export interface PlannedNetwork {
  wide: number;
  /** From the foot of the portrait to the head of the post. */
  portraitStub: string;
  bands: NetworkBand[];
}

interface Box {
  left: number;
  right: number;
  top: number;
  foot: number;
}

interface Interval {
  left: number;
  right: number;
}

interface Cell {
  x: number;
  y: number;
  scale: number;
  seed: number;
}

/** A strand before it has a shape. */
interface Link {
  from: Cell;
  to: Cell;
  /** For a side strand: which side it keeps to and the place it goes out to. */
  aside?: { on: number; via: Point };
  /** Whether the signal runs down it. */
  leads: boolean;
  /** Which way it leans first, -1, 0 or 1. */
  lean: number;
  /** Its place among the strands beside it, from the left. */
  order: number;
  /** The directions of its two arms, each pointing out of its cell. */
  leaves: number;
  arrives: number;
  points: Point[];
}

const tenth = (n: number) => `${Math.round(n * 10) / 10}`;

/** The gaps between the drawings, from the text to the page's edge, over the heights y0 to y1. */
function freeIntervals(
  wide: number,
  drawings: readonly Box[],
  y0: number,
  y1: number,
  padX = DRAWING_PAD_X,
  padY = DRAWING_PAD_Y,
): Interval[] {
  let intervals: Interval[] = [{ left: EDGE_LEFT, right: Math.max(EDGE_LEFT + 10, wide - EDGE_RIGHT) }];
  for (const box of drawings) {
    if (box.foot + padY < y0 || box.top - padY > y1) continue;
    const cutLeft = box.left - padX;
    const cutRight = box.right + padX;
    const next: Interval[] = [];
    for (const iv of intervals) {
      if (cutRight <= iv.left || cutLeft >= iv.right) {
        next.push(iv);
      } else {
        if (cutLeft > iv.left + 2) next.push({ left: iv.left, right: cutLeft });
        if (cutRight < iv.right - 2) next.push({ left: cutRight, right: iv.right });
      }
    }
    intervals = next;
  }
  return intervals;
}

/** The gap over the heights y0 to y1 that is nearest to `preferX`. */
function bestInterval(
  wide: number,
  drawings: readonly Box[],
  y0: number,
  y1: number,
  preferX: number,
  minWidth = 14,
  padX = DRAWING_PAD_X,
  padY = DRAWING_PAD_Y,
): Interval {
  const intervals = freeIntervals(wide, drawings, y0, y1, padX, padY);
  const viable = intervals.filter((iv) => iv.right - iv.left >= minWidth);
  const pool = viable.length > 0 ? viable : intervals;
  if (pool.length === 0) {
    const cx = clamp(preferX, EDGE_LEFT, wide - EDGE_RIGHT);
    return { left: Math.max(EDGE_LEFT, cx - 8), right: Math.min(wide - EDGE_RIGHT, cx + 8) };
  }
  let best = pool[0];
  let bestScore = Infinity;
  for (const iv of pool) {
    const clamped = clamp(preferX, iv.left, iv.right);
    const dist = Math.abs(clamped - preferX);
    const widthBonus = (iv.right - iv.left) * 0.1;
    const score = dist - widthBonus;
    if (score < bestScore) {
      bestScore = score;
      best = iv;
    }
  }
  return best;
}

/** Sample a smooth quadratic spline (`curveThrough` convention) into dense {x, y, s} arc-length samples. */
function sampleCurveThrough(controlPoints: readonly Point[]): PathSample[] {
  const raw: Point[] = [];
  if (controlPoints.length < 2) {
    const p = controlPoints[0] ?? [0, 0];
    return [{ x: p[0], y: p[1], s: 0 }];
  }
  if (controlPoints.length === 2) {
    const [a, b] = controlPoints;
    const steps = 10;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      raw.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]);
    }
  } else {
    let curr: Point = controlPoints[0];
    raw.push(curr);
    for (let i = 1; i < controlPoints.length - 1; i++) {
      const ctrl = controlPoints[i];
      const next = controlPoints[i + 1];
      const end: Point = i === controlPoints.length - 2 ? next : [(ctrl[0] + next[0]) / 2, (ctrl[1] + next[1]) / 2];
      const segSteps = 6;
      for (let k = 1; k <= segSteps; k++) {
        const t = k / segSteps;
        const u = 1 - t;
        raw.push([
          u * u * curr[0] + 2 * u * t * ctrl[0] + t * t * end[0],
          u * u * curr[1] + 2 * u * t * ctrl[1] + t * t * end[1],
        ]);
      }
      curr = end;
    }
  }

  let total = 0;
  const dists = [0];
  for (let i = 1; i < raw.length; i++) {
    total += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]);
    dists.push(total);
  }
  const denom = total || 1;
  return raw.map(([x, y], i) => ({ x, y, s: dists[i] / denom }));
}

/** The point on a strand at the height `y`, and how far along it that is. */
export function strandAtY(samples: readonly PathSample[], y: number): { s: number; x: number; y: number } {
  const first = samples[0];
  const last = samples[samples.length - 1];
  if (y <= first.y) return { s: 0, x: first.x, y: first.y };
  if (y >= last.y) return { s: 1, x: last.x, y: last.y };
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i];
    if (b.y >= y) {
      const span = b.y - a.y;
      const t = span > 0.0001 ? clamp((y - a.y) / span, 0, 1) : 1;
      return {
        s: lerp(a.s, b.s, t),
        x: lerp(a.x, b.x, t),
        y: lerp(a.y, b.y, t),
      };
    }
  }
  return { s: 1, x: last.x, y: last.y };
}

/** Rows of one or two cells, from under the portrait to the end of the post. */
function placeCells({ wide, high, portrait, drawings }: Margin): Cell[][] {
  const rng = mulberry32(NETWORK_SEED);
  const cell = (x: number, y: number, scale: number): Cell => ({ x, y, scale, seed: Math.floor(rng() * 1e6) });
  const inside = (gap: Interval, x: number, y: number, scale: number) => cell(clamp(x, gap.left + PASS_BY_LEAST, gap.right - PASS_BY_LEAST), y, scale);
  const around = (y: number) => [y - CELL_ROOM, y + CELL_ROOM] as const;

  const first = bestInterval(wide, drawings, ...around(FIRST_CELL_Y), portrait.x, ROOM_FOR_ONE);
  const rows = [[inside(first, portrait.x, FIRST_CELL_Y, 1)]];
  const lastY = high - LAST_CELL_ABOVE_END, lowest = lastY - LAST_STEP_MIN;

  let wanted = FIRST_CELL_Y + ROW_STEP_MIN;
  let lowerSide = 1;
  while (wanted < lowest) {
    let y = wanted, gap: Interval | null = null, best = -Infinity;
    for (let tryY = wanted - GAP_SEEK_RANGE; tryY <= Math.min(lowest, wanted + GAP_SEEK_RANGE); tryY += 12) {
      for (const free of freeIntervals(wide, drawings, ...around(tryY))) {
        const score = free.right - free.left - Math.abs(tryY - wanted) * 0.45;
        if (score > best) { best = score; gap = free; y = tryY; }
      }
    }
    const room = gap ? gap.right - gap.left : 0;
    if (!gap || room < ROOM_FOR_ONE) { wanted += 42; continue; }

    const above = rows[rows.length - 1];
    if (room >= ROOM_FOR_TWO && (above.length === 1 || rng() < 0.6)) {
      // One a little lower than the other, by turns.
      const lower = lowerSide * (12 + rng() * 8);
      lowerSide *= -1;
      rows.push([-1, 1].map((side) => {
        const x = gap.left + room * (0.5 + side * 0.27), own = y + side * lower;
        const free = freeIntervals(wide, drawings, ...around(own)).some((iv) => x >= iv.left + PASS_BY_LEAST && x <= iv.right - PASS_BY_LEAST);
        return cell(x, free ? own : y, 0.88 + rng() * 0.14);
      }));
    } else {
      const middle = (gap.left + gap.right) / 2, aboveX = above.reduce((sum, { x }) => sum + x, 0) / above.length;
      const aside = room > ROOM_FOR_TWO ? Math.sign(middle - aboveX || 1) * room * 0.16 : 0;
      rows.push([inside(gap, middle + aside, y, clamp((room - 16) / 84, 0.82, 1.02))]);
    }
    wanted = y + lerp(ROW_STEP_MIN, ROW_STEP_MAX, rng());
  }
  const last = bestInterval(wide, drawings, ...around(lastY), wide / 2, ROOM_FOR_ONE);
  rows.push([inside(last, wide / 2, lastY, 1.04)]);
  return rows;
}

interface Arm {
  link: Link;
  /** How far from straight on it points, rad, to the right: from down for a strand that leaves, from up for one that arrives. */
  turn: number;
}

/** Turns each cell's arms towards where their strands go, and apart from each other. */
function aimArms(cells: readonly Cell[], links: readonly Link[]) {
  for (const cell of cells) for (const end of ['from', 'to'] as const) {
    const arms = links.filter((link) => link[end] === cell).map((link): Arm => {
      if (link.aside) return { link, turn: link.aside.on * SIDE_ARM_TURN };
      const other = end === 'from' ? link.to : link.from;
      // It sweeps out to one side, and comes in from the other.
      return { link, turn: Math.atan2(other.x - cell.x, Math.abs(other.y - cell.y)) + link.lean * LEAN * (end === 'from' ? 1 : -1) };
    }).sort((a, b) => a.turn - b.turn);
    for (let round = 0; round < 40; round++) {
      for (let i = 1; i < arms.length; i++) {
        const a = arms[i - 1], b = arms[i], short = ARM_GAP - (b.turn - a.turn);
        if (short <= 0) continue;
        // A side arm stays where it is.
        const share = a.link.leads === b.link.leads ? 0.5 : a.link.leads ? 1 : 0;
        a.turn -= short * share;
        b.turn += short * (1 - share);
      }
      for (const arm of arms) if (arm.link.leads) arm.turn = clamp(arm.turn, -LEAD_ARM_CONE, LEAD_ARM_CONE);
    }
    for (const { link, turn } of arms) if (end === 'from') link.leaves = Math.PI / 2 - turn; else link.arrives = turn - Math.PI / 2;
  }
}

/** A bend from `a` to `b` that sets out along `out` and comes in along `into`, both leading down. It never runs back up or past where it is going. */
function bend(a: Point, out: Point, b: Point, into: Point, aside: boolean): Point[] {
  const high = b[1] - a[1], across = Math.abs(b[0] - a[0]);
  const reach = ([dx, dy]: Point) => {
    const down = (high * RUN_ON) / Math.max(dy, 0.01);
    return aside && Math.abs(dx) > 0.01 ? Math.min(down, across / Math.abs(dx)) : down;
  };
  const first = reach(out), second = reach(into);
  const c1: Point = [a[0] + out[0] * first, a[1] + out[1] * first], c2: Point = [b[0] - into[0] * second, b[1] - into[1] * second];
  const steps = 48;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps, u = 1 - t, at = (k: 0 | 1) => u ** 3 * a[k] + 3 * u * u * t * c1[k] + 3 * u * t * t * c2[k] + t ** 3 * b[k];
    return [at(0), at(1)];
  });
}

/**
 * The shape of a strand: a smooth curve out of one arm and into the other. Where something is in the
 * way it is pushed aside as a springy wire would be, so it has no corners there either.
 */
function layStrand({ from, to, aside, leaves, arrives }: Link, obstacles: readonly Box[], wide: number): Point[] {
  const start = armTip(from.x, from.y, from.scale, leaves), end = armTip(to.x, to.y, to.scale, arrives);
  const out: Point = [Math.cos(leaves), Math.sin(leaves)], into: Point = [-Math.cos(arrives), -Math.sin(arrives)], down: Point = [0, 1];
  const curve = aside ? [...bend(start, out, aside.via, down, true), ...bend(aside.via, down, end, into, true).slice(1)] : bend(start, out, end, into, false);

  const high = end[1] - start[1], count = Math.max(8, Math.round(high / STRAND_STEP)), step = high / count;
  const heights = Array.from({ length: count + 1 }, (_, i) => start[1] + i * step);
  const own = heights.map((y) => {
    const i = Math.max(1, curve.findIndex((point) => point[1] >= y - 1e-6)), [x0, y0] = curve[i - 1], [x1, y1] = curve[i];
    return lerp(x0, x1, y1 > y0 ? clamp((y - y0) / (y1 - y0), 0, 1) : 1);
  });
  const free = heights.map((y, i) => bestInterval(wide, obstacles, y - step, y + step, own[i], 12, STRAND_CLEAR, 4));
  const xs = [...own];
  const blocked = (i: number) => own[i] < free[i].left - 0.5 || own[i] > free[i].right + 0.5;
  if (heights.some((_, i) => i > 1 && i < count - 1 && blocked(i))) {
    for (let round = 0; round < STRAND_ROUNDS; round++) for (let i = 2; i < count - 1; i++) {
      const rest = (4 * (xs[i - 1] + xs[i + 1]) - xs[i - 2] - xs[i + 2] + CURVE_PULL * own[i]) / (6 + CURVE_PULL);
      xs[i] = clamp(rest, free[i].left, free[i].right);
    }
  }
  return heights.map((y, i) => [xs[i], y]);
}

/** Whether a side strand lies well: no tight bend, clear of the cells it passes, and of every other strand, crossing none. */
function liesWell(link: Link, links: readonly Link[], cells: readonly Cell[]): boolean {
  const { points, from, to } = link, xAt = (line: readonly Point[], y: number) => {
    const at = (y - line[0][1]) / (line[1][1] - line[0][1]), i = clamp(Math.floor(at), 0, line.length - 2);
    return lerp(line[i][0], line[i + 1][0], at - i);
  };
  for (let i = 1; i < points.length - 1; i++) {
    const [[x0, y0], [x1, y1], [x2, y2]] = [points[i - 1], points[i], points[i + 1]];
    const turn = Math.abs(Math.atan2(x2 - x1, y2 - y1) - Math.atan2(x1 - x0, y1 - y0));
    if (turn * TIGHTEST_BEND > (Math.hypot(x1 - x0, y1 - y0) + Math.hypot(x2 - x1, y2 - y1)) / 2) return false;
  }
  if (cells.some(({ x, y }) => points.some(([px, py]) => Math.abs(py - y) < CELL_CLEAR.down && Math.abs(px - x) < CELL_CLEAR.across) && !(x === from.x && y === from.y) && !(x === to.x && y === to.y))) return false;
  const top = points[0][1], foot = points[points.length - 1][1];
  return links.every((other) => {
    if (other === link) return true;
    const line = other.points, start = Math.max(top, line[0][1]) + STRANDS_MEET, end = Math.min(foot, line[line.length - 1][1]) - STRANDS_MEET;
    const shared = points.filter(([, y]) => y >= line[0][1] && y <= line[line.length - 1][1]).map(([x, y]) => ({ y, apart: x - xAt(line, y) }));
    return shared.every(({ y, apart }, i) => (y < start || y > end || Math.abs(apart) >= STRANDS_APART) && (!i || apart * shared[i - 1].apart >= 0));
  });
}

/** Joins the cells. Every row leads to the next, and side strands give each cell enough arms, where there is room for them. */
function joinCells(rows: readonly Cell[][], { wide, drawings }: Margin): Link[] {
  const cells = rows.flat(), links: Link[] = [];
  const link = (from: Cell, to: Cell, lean: number, order: number, aside?: Link['aside']): Link =>
    ({ from, to, aside, leads: !aside, lean, order, leaves: 0, arrives: 0, points: [] });
  // The first cell also has the arm to the portrait.
  const arms = (cell: Cell) => links.filter(({ from, to }) => from === cell || to === cell).length + (cell === cells[0] ? 1 : 0);
  const lay = (of: readonly Link[]) => {
    for (const one of of) {
      const passed = cells.filter((cell) => cell !== one.from && cell !== one.to)
        .map(({ x, y }) => ({ left: x - CELL_CLEAR.across, right: x + CELL_CLEAR.across, top: y - CELL_CLEAR.down, foot: y + CELL_CLEAR.down }));
      // Of two that go round the same drawing, the farther one leaves room for the nearer.
      const kept = drawings.map(({ left, right, top, foot }) => ({
        left: left - (one.leads && one.order === 0 ? STRANDS_APART : 0), right: right + (one.leads && one.order === 1 ? STRANDS_APART : 0), top, foot,
      }));
      one.points = layStrand(one, [...kept, ...passed], wide);
    }
  };

  let lean = 1;
  for (let i = 0; i < rows.length - 1; i++) {
    const row = rows[i], next = rows[i + 1];
    if (row.length === next.length) row.forEach((from, k) => links.push(link(from, next[k], row.length === 1 ? lean : k ? 1 : -1, k)));
    else for (const from of row) next.forEach((to, k) => links.push(link(from, to, 0, Math.max(k, row.indexOf(from)))));
    lean *= -1;
  }
  aimArms(cells, links);
  lay(links);

  /** Joins two cells by a strand out to that side of (x, y), if one lies well there. */
  const joinAside = (from: Cell, to: Cell, on: number, x: number, y: number): boolean => {
    if (links.some((other) => other.aside?.on === on && (other.from === from || other.to === to))) return false;
    const gap = freeIntervals(wide, drawings, y - PASS_BY_ROOM, y + PASS_BY_ROOM, STRAND_CLEAR, 0).find((iv) => x > iv.left && x < iv.right);
    const room = gap ? (on < 0 ? x - gap.left : gap.right - x) : 0;
    if (room < PASS_BY_LEAST) return false;
    // Its arms push the others at both cells aside, so those strands change too.
    const touched = links.filter((other) => [other.from, other.to].some((cell) => cell === from || cell === to));
    const before = touched.map(({ leaves, arrives, points }) => ({ leaves, arrives, points }));
    for (const out of PASS_BY) {
      const added = link(from, to, 0, 0, { on, via: [x + on * Math.min(out, room), y] });
      links.push(added);
      aimArms([from, to], links);
      lay([...touched, added]);
      if (liesWell(added, links, cells) && touched.every((other) => other.leads || liesWell(other, links, cells))) return true;
      links.pop();
      touched.forEach((other, i) => Object.assign(other, before[i]));
    }
    return false;
  };

  // Past a cell that stands alone, by turns to its left and right.
  let side = -1;
  for (let i = 0; i < rows.length - 2; i++) {
    const [passed, second] = rows[i + 1];
    if (second) continue;
    const on = [side, -side].find((way) => {
      const outer = (row: Cell[]) => row[way > 0 ? row.length - 1 : 0];
      return joinAside(outer(rows[i]), outer(rows[i + 2]), way, passed.x, passed.y);
    });
    // Not past two in a row, or it would be a rope.
    if (on) { side = -on; i++; }
  }
  // A cell still short of an arm gets a second strand to a neighbour.
  rows.forEach((row, i) => row.forEach((cell, k) => {
    // Of two side by side, each tries its own outer side first.
    const first = row.length === 2 ? (k ? 1 : -1) : side;
    side *= -1;
    for (const on of [first, -first]) for (const down of [true, false]) {
      if (arms(cell) >= FEWEST_ARMS) return;
      for (const other of rows[down ? i + 1 : i - 1] ?? []) {
        const outer = on > 0 ? Math.max(cell.x, other.x) : Math.min(cell.x, other.x), y = (cell.y + other.y) / 2;
        if (joinAside(down ? cell : other, down ? other : cell, on, (outer + (cell.x + other.x) / 2) / 2, y)) break;
      }
    }
  }));
  return links;
}

export function planNetwork(margin: Margin): PlannedNetwork {
  const { wide, high, portrait, drawings } = margin;
  let rows = placeCells(margin), links = joinCells(rows, margin);
  // Of two side by side, one that finds no room for a third arm is left out.
  const armsOf = (cell: Cell) => links.filter(({ from, to }) => from === cell || to === cell).length;
  for (let left = rows.length; left > 0; left--) {
    const poor = rows.find((row) => row.length === 2 && row.some((cell) => armsOf(cell) < FEWEST_ARMS));
    if (!poor) break;
    const [a, b] = poor, out = armsOf(a) < armsOf(b) ? a : b;
    rows = rows.map((row) => (row === poor ? row.filter((cell) => cell !== out) : row));
    links = joinCells(rows, margin);
  }
  const cells = rows.flat();

  const strand = (points: Point[], leads: boolean): Strand => ({
    d: curveThrough(points), samples: sampleCurveThrough(points), yStart: points[0][1], yEnd: points[points.length - 1][1], leads,
  });
  const strands = links.map(({ points, leads }) => strand(points, leads));

  // From the portrait straight into the first cell.
  const [first] = cells, entry = armTip(first.x, first.y, first.scale, -Math.PI / 2);
  strands.push(strand([[entry[0], 0], [entry[0], entry[1] / 2], entry], true));

  const neurons = cells.map((cell) => {
    const arms = links.flatMap((link) => [...(link.from === cell ? [link.leaves] : []), ...(link.to === cell ? [link.arrives] : [])]);
    if (cell === first) arms.push(-Math.PI / 2);
    return buildNeuron(cell.x, cell.y, cell.scale, arms, cell.seed);
  });

  const bands: NetworkBand[] = Array.from({ length: Math.ceil(high / BAND_HIGH) }, () => ({ yMin: Infinity, yMax: -Infinity, neurons: [], strands: [] }));
  const into = (middle: number, top: number, foot: number) => {
    const band = bands[clamp(Math.floor(middle / BAND_HIGH), 0, bands.length - 1)];
    band.yMin = Math.min(band.yMin, top);
    band.yMax = Math.max(band.yMax, foot);
    return band;
  };
  for (const neuron of neurons) into(neuron.y, neuron.yTop, neuron.yFoot).neurons.push(neuron);
  for (const line of strands) into((line.yStart + line.yEnd) / 2, line.yStart, line.yEnd).strands.push(line);

  return { wide, bands: bands.filter(({ yMax }) => yMax > 0), portraitStub: `M${tenth(entry[0])} ${tenth(portrait.y)}V0` };
}
