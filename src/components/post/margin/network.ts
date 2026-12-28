// Plans the network of nerve cells down the EEG post's margin. One chain of
// cells runs from the portrait to the end of the post. Every arm of a cell forks into
// a few twigs that close up again into one line (tuft.ts). Some of those lines run
// straight back into the chain; others lead to a second cell beside it, and from that
// one the line comes back to the chain further down. Nothing ends loose.
//
// Units: CSS px from the margin's upper-left corner, y down.

import { clamp, lerp, mulberry32 } from '../../forest/world/math';
import type { Point } from '../../ink/pen';
import { curveThrough } from '../../work/trunk';
import type { Space } from './indicator';
import { armTip, buildNeuron, type NeuronGeometry } from './neuron';
import { fork, type Tuft } from './tuft';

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
const ROW_STEP_MIN = 172;
const ROW_STEP_MAX = 208;
/** Free room a cell needs above and below its middle, px. */
const CELL_ROOM = 34;
/** How far up and down from its place a row looks for a wider gap, px. */
const GAP_SEEK_RANGE = 38;
/** The heights of the first cell, and of the last one above the end of the post, px. */
const FIRST_CELL_Y = 62;
const LAST_CELL_ABOVE_END = 24;
/** The least way from the last row to the final cell, px. */
const LAST_STEP_MIN = 150;

/** Room a cell needs on either side of its middle, for its arms, px. */
const CELL_HALF = 26;
/** How far from straight up or down an arm may point, rad: the chain's own, and the ones out to the side. */
const CHAIN_ARM_CONE = 0.42;
const SIDE_ARM_TURN = { least: 1, most: 1.34 };
/** How far the chain's arm leans, rad, so its line sweeps to one side and then the other. */
const LEAN = 0.5;
/** How far a line runs on in the direction of its arm, as a part of its height, and at most, px. */
const RUN_ON = 0.5;
const RUN_ON_MOST = 70;
/** How far from a cell's middle a side arm's line runs back into the chain, px, and the most of the chain's line it goes along. */
const REJOINS = { least: 82, most: 112 };
const REJOINS_WITHIN = { down: 0.52, up: 0.72 };
/** The fork of a line that comes in from above is wide up to this far from the cell's middle, px at scale 1. An arm that goes up rejoins well above that. */
const FORK_REACH = 64;
const ABOVE_FORK = 38;
/** How strongly a side arm runs out before it turns, px, and the parts of that it makes do with where there is less room. */
const RUN_OUT = { least: 60, most: 92 };
const LESS_ROOM = [1, 0.75, 0.5, 0.3] as const;
/** The most arms a cell has, with the one its line comes in by and the one it goes out by. */
const ARMS_MOST = 3;
/** How many times over the last cell looks for room for its second arm, on every side. */
const TRIES_FOR_LAST_CELL = 12;
/** How often a cell that has fewer grows a side arm, if there is room for one: a cell that is alone in its row, and one of two. */
const ARM_GROWS = { alone: 0.7, paired: 0.25 };
/** How often the line parts to a row of two cells, and how often another such row follows. There are never three. */
const PARTS = 0.5;
const PAIR_AGAIN = 0.35;
/** Room between a side arm and a drawing or an edge, px: along its forked part, and after it. */
const ARM_CLEAR = { forked: 11, line: 6 };
/** Room between a side arm and another line, which may be forked too, px. */
const APART = { forked: 17, line: 8 };
/** Room between a side arm and the middle of another cell, px. */
const CELL_CLEAR = 30;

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

/** How heavy a line is: the chain, the lines to and from the cells beside it, and the ones that run straight back. */
export type Weight = 'chain' | 'beside' | 'back';

/** One line. It fills with ink from the top down. */
export interface Strand {
  d: string;
  yStart: number;
  yEnd: number;
  samples: PathSample[];
  weight: Weight;
}

/** The way of a signal from the middle of one cell to the middle of the next. */
export interface Signal {
  yStart: number;
  yEnd: number;
  samples: PathSample[];
}

/** One slice of the network, drawn as its own small picture. */
export interface NetworkBand {
  yMin: number;
  yMax: number;
  neurons: NeuronGeometry[];
  strands: Strand[];
  tufts: Tuft[];
  signals: Signal[];
}

/** Room for the network, and what lies in it that it goes round. */
type Margin = Space & { drawings: readonly Box[] };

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
  weight: 'chain' | 'beside';
  /** Its place among the lines beside it, from the left. */
  order: number;
  /** The directions of its two arms, each pointing out of its cell. */
  leaves: number;
  arrives: number;
  /** Whether its first arm is one out to the side, which forks. The last one always does. */
  forksFirst: boolean;
  points: Point[];
}

/** A side arm whose line runs straight back into the chain. Its points start at the cell. */
interface Back {
  cell: Cell;
  angle: number;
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

    const above = rows[rows.length - 1], beforeThat = rows[rows.length - 2];
    // A cell where two lines have just met has all its arms, so the line does not part there again.
    const mayPart = beforeThat?.length !== 2 && rng() < (above.length === 1 ? PARTS : PAIR_AGAIN);
    if (room >= ROOM_FOR_TWO && mayPart) {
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

/** The direction of an arm that points `turn` from straight down, or from straight up, to the right. */
const downwards = (turn: number) => Math.PI / 2 - turn;
const upwards = (turn: number) => turn - Math.PI / 2;

/** The chain from row to row, and the lines to and from the cells that stand beside it. */
function joinRows(rows: readonly Cell[][]): Link[] {
  const links: Link[] = [], rng = mulberry32(NETWORK_SEED + 1);
  const sideTurn = (on: number) => on * lerp(SIDE_ARM_TURN.least, SIDE_ARM_TURN.most, rng());
  let lean = 1, chain = 0;
  for (let i = 0; i < rows.length - 1; i++) {
    const row = rows[i], next = rows[i + 1], from = row[row.length === 1 ? 0 : chain];
    // Beside a pair the chain keeps to the side it came in on.
    if (next.length === 2 && row.length === 1) chain = Math.abs(next[0].x - from.x) <= Math.abs(next[1].x - from.x) ? 0 : 1;
    const to = next[next.length === 1 ? 0 : chain], on = chain ? -1 : 1;
    const straight = Math.atan2(to.x - from.x, to.y - from.y);
    // It sweeps out to one side, and comes in from the other.
    const sweep = row.length + next.length === 2 ? 1 : 0.4;
    links.push({ from, to, weight: 'chain', order: row.length + next.length > 2 ? chain : 0, leaves: downwards(clamp(straight + lean * LEAN * sweep, -CHAIN_ARM_CONE, CHAIN_ARM_CONE)), arrives: upwards(clamp(-straight - lean * LEAN * sweep, -CHAIN_ARM_CONE, CHAIN_ARM_CONE)), forksFirst: false, points: [] });
    lean *= -1;
    if (row.length === 1 && next.length === 1) continue;
    const start = row.length === 2 ? row[1 - chain] : from, end = next.length === 2 ? next[1 - chain] : to;
    const own = clamp(Math.atan2(end.x - start.x, end.y - start.y), -CHAIN_ARM_CONE, CHAIN_ARM_CONE);
    links.push({
      from: start, to: end, weight: 'beside', order: 1 - chain,
      leaves: downwards(row.length === 1 ? sideTurn(on) : own), arrives: upwards(next.length === 1 ? sideTurn(on) : -own),
      forksFirst: row.length === 1, points: [],
    });
  }
  return links;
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
  const high = end[1] - start[1], reach = (down: number) => Math.min(RUN_ON_MOST, (high * RUN_ON) / Math.abs(down));
  const own = curve(start, towards(start, out, reach(out[1])), towards(end, back, reach(back[1])), end, 60);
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
  const found = line.findIndex((point) => point[1] >= y), i = found < 0 ? line.length - 1 : Math.max(1, found), [x0, y0] = line[i - 1], [x1, y1] = line[i];
  return lerp(x0, x1, y1 > y0 ? clamp((y - y0) / (y1 - y0), 0, 1) : 1);
}

/** The side arms that run straight back into the chain: at most one to a cell, and only where there is room for it. */
function growBacks(rows: readonly Cell[][], links: readonly Link[], drawings: readonly Box[], wide: number): Back[] {
  const backs: Back[] = [], cells = rows.flat();
  // The last cell has only the arm its line comes in by and must have another, so it is the first to look for room.
  for (const row of [rows[rows.length - 1], ...rows.slice(0, -1)]) for (const cell of row) {
    const rng = mulberry32(cell.seed), arms = links.filter(({ from, to }) => from === cell || to === cell).length + (cell === cells[0] ? 1 : 0);
    if (arms >= ARMS_MOST || (arms > 1 && rng() > (row.length === 1 ? ARM_GROWS.alone : ARM_GROWS.paired))) continue;
    const [firstDown, firstOn] = [rng() < 0.5 ? 1 : -1, rng() < 0.5 ? 1 : -1];
    const ways = [[firstDown, firstOn], [firstDown, -firstOn], [-firstDown, firstOn], [-firstDown, -firstOn]];
    // Each try turns out a little different.
    const tries = arms > 1 ? ways : Array.from({ length: TRIES_FOR_LAST_CELL }, () => ways).flat();
    for (const [down, on] of tries) {
      const turn = on * lerp(SIDE_ARM_TURN.least, SIDE_ARM_TURN.most, rng()), rejoins = Math.max(lerp(REJOINS.least, REJOINS.most, rng()), down > 0 ? 0 : FORK_REACH + ABOVE_FORK), run = lerp(RUN_OUT.least, RUN_OUT.most, rng());
      const own = links.filter((link) => (down > 0 ? link.from : link.to) === cell), angle = down > 0 ? downwards(turn) : upwards(turn);
      // Not where a line to a cell beside the chain already goes out on that side.
      const taken = own.some(({ leaves, arrives }) => Math.cos(down > 0 ? leaves : arrives) * on > Math.sin(CHAIN_ARM_CONE) + 0.1);
      const link = own.find(({ leaves, arrives }) => Math.abs(Math.cos(down > 0 ? leaves : arrives)) <= Math.sin(CHAIN_ARM_CONE) + 0.1);
      if (taken || !link) continue;
      // Only what lies at the same heights can be in the way.
      const reach = (line: readonly Point[]) => line.filter(([x, y]) => (y - cell.y) * down > -CELL_ROOM && (y - cell.y) * down < REJOINS.most * 1.2 && Math.hypot(x - cell.x, y - cell.y) > CELL_CLEAR);
      // A line that comes in from above is forked at the cell, and the arm keeps clear of that fork too.
      const ownFork = down > 0 ? [] : reach(link.points).filter(([, y]) => cell.y - y < FORK_REACH * cell.scale);
      const others = [...links.filter((other) => other !== link), ...backs].flatMap(({ points }) => reach(points)).concat(ownFork);
      const points = layBack(cell, link, down, angle, rejoins * cell.scale, run, (shape) => {
        const forked = shape.length * 0.45;
        return shape.every(([x, y], i) => {
          const room = i < forked ? ARM_CLEAR.forked : ARM_CLEAR.line, apart = i < forked ? APART.forked : APART.line;
          return x > EDGE_LEFT - ARM_CLEAR.forked + room && x < wide - EDGE_RIGHT - room + ARM_CLEAR.line
            && !drawings.some(({ left, right, top, foot }) => x > left - room && x < right + room && y > top - room && y < foot + room)
            && !cells.some((other) => other !== cell && Math.hypot(other.x - x, other.y - y) < CELL_CLEAR)
            // Two that meet the chain at the same place may come together there.
            && (i > shape.length - 6 || !others.some(([ox, oy]) => Math.hypot(ox - x, oy - y) < apart));
        });
      });
      if (!points) continue;
      backs.push({ cell, angle, points });
      break;
    }
  }
  return backs;
}

/** The shape of such an arm: out to its side, round, and into the chain in the chain's own direction. */
function layBack(cell: Cell, { points }: Link, down: number, angle: number, rejoins: number, run: number, clear: (shape: readonly Point[]) => boolean): Point[] | null {
  const top = points[0][1], foot = points[points.length - 1][1], within = (foot - top) * (down > 0 ? REJOINS_WITHIN.down : REJOINS_WITHIN.up);
  const y = down > 0 ? Math.min(cell.y + rejoins, top + within) : Math.max(cell.y - rejoins, foot - within);
  const tip = armTip(cell.x, cell.y, cell.scale, angle), into: Point = [xAt(points, y), y];
  const slope = (xAt(points, y + LINE_STEP) - xAt(points, y - LINE_STEP)) / (2 * LINE_STEP), back = Math.abs(y - tip[1]) * 0.5 * -down;
  for (const share of LESS_ROOM) {
    const shape = curve(tip, towards(tip, [Math.cos(angle), Math.sin(angle)], run * share), [into[0] + slope * back, into[1] + back], into, 36);
    if (clear(shape)) return shape;
  }
  return null;
}

export function planNetwork(margin: Margin): PlannedNetwork {
  const { wide, high, portrait, drawings } = margin;
  const rows = placeCells(margin), cells = rows.flat(), links = joinRows(rows);
  for (const link of links) link.points = layLine(link, drawings, wide);
  const backs = growBacks(rows, links, drawings, wide);

  const tufts: Tuft[] = [], strands: Strand[] = [], signals: Signal[] = [];
  const add = (points: Point[], weight: Weight) => {
    if (points[0][1] > points[points.length - 1][1]) points = [...points].reverse();
    strands.push({ d: curveThrough(points), samples: sampleCurveThrough(points), yStart: points[0][1], yEnd: points[points.length - 1][1], weight });
  };
  /** Forks the end of a line that is at the cell. Returns a way through the fork, and the rest of the line. */
  const forkAt = (cell: Cell, fromCell: Point[]) => {
    const { tuft, through, rest } = fork(fromCell, cell.scale, cell.seed + tufts.length);
    tufts.push(tuft);
    return { through, rest };
  };
  const signal = (points: Point[]) => signals.push({ yStart: points[0][1], yEnd: points[points.length - 1][1], samples: sampleCurveThrough(points) });
  for (const { from, to, points, forksFirst, weight } of links) {
    const last = forkAt(to, [...points].reverse()), above = last.rest.reverse();
    const first = forksFirst ? forkAt(from, above) : { through: [], rest: above };
    signal([[from.x, from.y], ...first.through, ...first.rest.slice(first.through.length ? 1 : 0), ...last.through.reverse().slice(1), [to.x, to.y]]);
    add(first.rest, weight);
  }
  for (const { cell, points } of backs) add(forkAt(cell, points).rest, 'back');

  // From the portrait straight into the first cell.
  const [first] = cells, entry = armTip(first.x, first.y, first.scale, -Math.PI / 2);
  signal([[entry[0], 0], entry, [first.x, first.y]]);
  add([[entry[0], 0], [entry[0], entry[1] / 2], entry], 'chain');

  const neurons = cells.map((cell) => {
    const arms = [
      ...links.filter(({ from }) => from === cell).map(({ leaves }) => leaves),
      ...links.filter(({ to }) => to === cell).map(({ arrives }) => arrives),
      ...backs.filter((back) => back.cell === cell).map(({ angle }) => angle),
    ];
    if (cell === first) arms.push(-Math.PI / 2);
    return buildNeuron(cell.x, cell.y, cell.scale, arms, cell.seed);
  });

  const bands: NetworkBand[] = Array.from({ length: Math.ceil(high / BAND_HIGH) }, () => ({ yMin: Infinity, yMax: -Infinity, neurons: [], strands: [], tufts: [], signals: [] }));
  const into = (middle: number, top: number, foot: number) => {
    const band = bands[clamp(Math.floor(middle / BAND_HIGH), 0, bands.length - 1)];
    band.yMin = Math.min(band.yMin, top);
    band.yMax = Math.max(band.yMax, foot);
    return band;
  };
  for (const neuron of neurons) into(neuron.y, neuron.yTop, neuron.yFoot).neurons.push(neuron);
  for (const line of strands) into((line.yStart + line.yEnd) / 2, line.yStart, line.yEnd).strands.push(line);
  for (const line of signals) into((line.yStart + line.yEnd) / 2, line.yStart, line.yEnd).signals.push(line);
  for (const tuft of tufts) into(tuft.yTop, tuft.yTop, tuft.yFoot).tufts.push(tuft);

  return { wide, bands: bands.filter(({ yMax }) => yMax > 0), portraitStub: `M${tenth(entry[0])} ${tenth(portrait.y)}V0` };
}
