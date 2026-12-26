// SKETCH. Plans the network of nerve cells down the EEG post's margin: where the
// cells sit, two side by side where there is room, and the one line that joins each
// to the next. Around a cell several arms run together into that line, and at the
// other end it fans out into the arms of the next cell. No arm ends loose.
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

/** Room a cell needs on either side of its middle, for its arms, px. */
const CELL_HALF = 26;
/** How far from straight up or down an arm may point, rad: the line's own arm, and the ones that run into the line. */
const LINE_ARM_CONE = 0.75;
const ROOT_TURN = { least: 0.92, most: 1.36 };
/** The least angle between two arms on the same side of a cell, rad. */
const ARM_GAP = 0.8;
/** How far the line's arm leans, rad, so the line sweeps to one side and then the other. */
const LEAN = 0.5;
/** How far a line runs on in the direction of its arm, as a part of its height. */
const RUN_ON = 0.5;
/** How far from the cell's middle an arm joins the line, px: one sooner, the other later. At most this part of the line. */
const JOINS = [{ least: 38, most: 54 }, { least: 64, most: 98 }] as const;
const JOINS_WITHIN = 0.46;
/** How far an arm runs out before it turns to the line, px, and the parts of that it makes do with where there is less room. */
const ROOT_RUN = { least: 12, most: 34 };
const LESS_ROOM = [1, 0.65, 0.35, 0.15] as const;
/** How often a cell goes without one of its side arms, so that no two look the same. */
const ARM_MISSING = 0.3;

/** Room between a line and a drawing, and between two lines that both go round it, px. */
const LINE_CLEAR = 9;
const LINES_APART = 11;
/** The spacing of the points a line is worked out at, px. */
const LINE_STEP = 5;
/** Rounds of straightening for a line that is pushed aside; by then it no longer moves. */
const LINE_ROUNDS = 800;
/** How strongly such a line is drawn back to its own curve, against its stiffness of 1. */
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

/** One stroke: the line between two cells, or an arm that runs into it. */
export interface Strand {
  d: string;
  yStart: number;
  yEnd: number;
  samples: PathSample[];
  /** Whether it is the line, down which the signal's bright point runs. An arm only fills with ink. */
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

/** The line between two cells. */
interface Link {
  from: Cell;
  to: Cell;
  /** Which way it leans first, -1, 0 or 1. */
  lean: number;
  /** Its place among the lines beside it, from the left. */
  order: number;
  /** The directions of its two arms, each pointing out of its cell. */
  leaves: number;
  arrives: number;
  points: Point[];
}

/** An arm that runs into a line near a cell, or out of it. */
interface Root {
  link: Link;
  end: 'from' | 'to';
  /** Which side of the line it lies on. */
  on: number;
  /** Its direction, pointing out of the cell. */
  angle: number;
  /** How far from the cell's middle it joins the line, px. */
  joins: number;
  /** How far it runs out first, px. */
  run: number;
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
  const inside = (gap: Interval, x: number, y: number, scale: number) => cell(clamp(x, gap.left + CELL_HALF, gap.right - CELL_HALF), y, scale);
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
        const free = freeIntervals(wide, drawings, ...around(own)).some((iv) => x >= iv.left + CELL_HALF && x <= iv.right - CELL_HALF);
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

/** Every row leads to the next. */
function joinRows(rows: readonly Cell[][]): Link[] {
  const links: Link[] = [];
  const link = (from: Cell, to: Cell, lean: number, order: number) => links.push({ from, to, lean, order, leaves: 0, arrives: 0, points: [] });
  let lean = 1;
  for (let i = 0; i < rows.length - 1; i++) {
    const row = rows[i], next = rows[i + 1];
    if (row.length === next.length) row.forEach((from, k) => link(from, next[k], row.length === 1 ? lean : k ? 1 : -1, k));
    else for (const from of row) next.forEach((to, k) => link(from, to, 0, Math.max(k, row.indexOf(from))));
    lean *= -1;
  }
  return links;
}

/** Turns the arms of a cell: the lines' own towards where they go, and one out to each side, that joins the nearest line. */
function growArms(cells: readonly Cell[], links: readonly Link[]): Root[] {
  const roots: Root[] = [];
  for (const cell of cells) {
    const rng = mulberry32(cell.seed);
    for (const end of ['from', 'to'] as const) {
      // How far each points from straight on, rad, to the right: from down for a line that leaves, from up for one that arrives.
      const lines = links.filter((link) => link[end] === cell).map((link) => {
        const other = end === 'from' ? link.to : link.from;
        // It sweeps out to one side, and comes in from the other.
        return { link, turn: Math.atan2(other.x - cell.x, Math.abs(other.y - cell.y)) + link.lean * LEAN * (end === 'from' ? 1 : -1) };
      }).sort((a, b) => a.turn - b.turn);
      if (!lines.length) continue;
      const sides = [-1, 1].map((on) => ({ on, turn: on * lerp(ROOT_TURN.least, ROOT_TURN.most, rng()) }));
      const spare = LINE_ARM_CONE * 2 - ARM_GAP * (lines.length - 1);
      lines.forEach((line, k) => {
        const from = -LINE_ARM_CONE + ARM_GAP * k;
        line.turn = clamp(line.turn, Math.max(from, sides[0].turn + ARM_GAP * (k + 1)), Math.min(from + spare, sides[1].turn - ARM_GAP * (lines.length - k)));
      });
      const point = (turn: number) => (end === 'from' ? Math.PI / 2 - turn : turn - Math.PI / 2);
      for (const { link, turn } of lines) if (end === 'from') link.leaves = point(turn); else link.arrives = point(turn);
      const soonest = rng() < 0.5 ? 0 : 1;
      const missing = rng() < ARM_MISSING ? Math.floor(rng() * 2) : -1;
      sides.forEach(({ on, turn }, k) => {
        if (k === missing) return;
        const { least, most } = JOINS[k === soonest ? 0 : 1];
        roots.push({ link: lines[on < 0 ? 0 : lines.length - 1].link, end, on, angle: point(turn), joins: lerp(least, most, rng()) * cell.scale, run: lerp(ROOT_RUN.least, ROOT_RUN.most, rng()) });
      });
    }
  }
  return roots;
}

/** A curve from `a` to `b` by way of the two points it is drawn towards. */
function curve(a: Point, c1: Point, c2: Point, b: Point, steps: number): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps, u = 1 - t, at = (k: 0 | 1) => u ** 3 * a[k] + 3 * u * u * t * c1[k] + 3 * u * t * t * c2[k] + t ** 3 * b[k];
    return [at(0), at(1)];
  });
}
const towards = ([x, y]: Point, [dx, dy]: Point, far: number): Point => [x + dx * far, y + dy * far];

/**
 * The shape of a line: a smooth curve out of one arm and into the other. Where a drawing is in the
 * way it is pushed aside as a springy wire would be, so it has no corners there either.
 */
function layLine({ from, to, order, leaves, arrives }: Link, drawings: readonly Box[], wide: number): Point[] {
  const start = armTip(from.x, from.y, from.scale, leaves), end = armTip(to.x, to.y, to.scale, arrives);
  const out: Point = [Math.cos(leaves), Math.sin(leaves)], back: Point = [Math.cos(arrives), Math.sin(arrives)];
  const high = end[1] - start[1], own = curve(start, towards(start, out, (high * RUN_ON) / out[1]), towards(end, back, (high * RUN_ON) / -back[1]), end, 60);
  const count = Math.max(8, Math.round(high / LINE_STEP)), step = high / count;
  const heights = Array.from({ length: count + 1 }, (_, i) => start[1] + i * step), aims = heights.map((y) => xAt(own, y));
  // Of two that go round the same drawing, the farther one leaves room for the nearer.
  const obstacles = drawings.map(({ left, right, top, foot }) => ({ left: left - (order === 0 ? LINES_APART : 0), right: right + (order === 1 ? LINES_APART : 0), top, foot }));
  const free = heights.map((y, i) => bestInterval(wide, obstacles, y - step, y + step, aims[i], 12, LINE_CLEAR, 4));
  const xs = [...aims];
  if (aims.some((x, i) => i > 1 && i < count - 1 && (x < free[i].left || x > free[i].right))) {
    for (let round = 0; round < LINE_ROUNDS; round++) for (let i = 2; i < count - 1; i++) {
      const rest = (4 * (xs[i - 1] + xs[i + 1]) - xs[i - 2] - xs[i + 2] + CURVE_PULL * aims[i]) / (6 + CURVE_PULL);
      xs[i] = clamp(rest, free[i].left, free[i].right);
    }
  }
  return heights.map((y, i) => [xs[i], y]);
}

/** Where a line that only runs down is at the height `y`. */
function xAt(line: readonly Point[], y: number): number {
  const i = clamp(line.findIndex((point) => point[1] >= y), 1, line.length - 1), [x0, y0] = line[i - 1], [x1, y1] = line[i];
  return lerp(x0, x1, y1 > y0 ? clamp((y - y0) / (y1 - y0), 0, 1) : 1);
}

/** The shape of an arm: out to its side, round, and into the line in the line's own direction. Points run downwards. */
function layRoot({ link, end, angle, joins, run }: Root, drawings: readonly Box[], wide: number): Point[] | null {
  const cell = link[end], down = end === 'from' ? 1 : -1, { points } = link;
  const top = points[0][1], foot = points[points.length - 1][1], within = (foot - top) * JOINS_WITHIN;
  const y = end === 'from' ? Math.min(cell.y + joins, top + within) : Math.max(cell.y - joins, foot - within);
  const tip = armTip(cell.x, cell.y, cell.scale, angle), into: Point = [xAt(points, y), y];
  const slope = (xAt(points, y + LINE_STEP) - xAt(points, y - LINE_STEP)) / (2 * LINE_STEP), back = (Math.abs(y - tip[1]) * 0.55) * -down;
  for (const part of LESS_ROOM) {
    const shape = curve(tip, towards(tip, [Math.cos(angle), Math.sin(angle)], run * part), [into[0] + slope * back, into[1] + back], into, 14);
    const clear = shape.every(([px, py]) => px > EDGE_LEFT - 6 && px < wide - EDGE_RIGHT + 4
      && !drawings.some(({ left, right, top: t, foot: f }) => px > left - 5 && px < right + 5 && py > t - 5 && py < f + 5));
    if (clear) return down > 0 ? shape : shape.reverse();
  }
  return null;
}

export function planNetwork(margin: Margin): PlannedNetwork {
  const { wide, high, portrait, drawings } = margin;
  const rows = placeCells(margin), cells = rows.flat(), links = joinRows(rows), grown = growArms(cells, links);
  for (const link of links) link.points = layLine(link, drawings, wide);
  const roots = grown.flatMap((root) => { const points = layRoot(root, drawings, wide); return points ? [{ ...root, points }] : []; });

  const strand = (points: Point[], leads: boolean): Strand => ({
    d: curveThrough(points), samples: sampleCurveThrough(points), yStart: points[0][1], yEnd: points[points.length - 1][1], leads,
  });
  const strands = [...links.map(({ points }) => strand(points, true)), ...roots.map(({ points }) => strand(points, false))];

  // From the portrait straight into the first cell.
  const [first] = cells, entry = armTip(first.x, first.y, first.scale, -Math.PI / 2);
  strands.push(strand([[entry[0], 0], [entry[0], entry[1] / 2], entry], true));

  const neurons = cells.map((cell) => {
    const arms = [
      ...links.filter(({ from }) => from === cell).map(({ leaves }) => leaves),
      ...links.filter(({ to }) => to === cell).map(({ arrives }) => arrives),
      ...roots.filter(({ link, end }) => link[end] === cell).map(({ angle }) => angle),
    ];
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
