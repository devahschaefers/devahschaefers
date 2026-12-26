// SKETCH. The EEG post's trail is a chain of nerve cells (neuron.ts), one beside
// every drawing and more where the way is long. From each a single line runs on
// down the page, its axon, and forks just short of the next. A signal shoots
// down to the drawing the reader has got to: down the axon, out into its ends,
// over the gap, in along the dendrites, and the cell fires and sets its drawing
// off. After that signals go on coming by for as long as they read.
//
// Where a signal is, is told in seconds from the head of the chain. All that is
// lit follows from that: nothing here has a clock of its own.
//
// Units: CSS px in the margin, y down; seconds.
import type { Point } from '../../ink/pen';
import { BODY, REACH, flowing, growCell, tapered } from './neuron';
import { MARGIN, type Trail } from './trail';

/** Down an axon, px a second. */
const PACE = 430;
/** How long the rest of its way takes from one cell to the next: into the ends, over the gap, in to the body, and until the cell sends it on. */
const INTO_ENDS = 0.13, OVER = 0.12, INWARDS = 0.18, FIRES = 0.08;
/** A first signal goes so many times as fast, and faster by this much for every second it still has to go. It draws back faster still. */
const HURRY = 1.3, FURTHER = 1.5, DRAWS_BACK = 7;
/** From one signal to the next. */
const REST = 0.9;
/** The light of a signal, px: its bright head and the glow behind. */
const HEAD = 11, TRAILS = 46;
/** A cell flares up in this time and dies down in this. */
const FLARES = 0.07, FADES = 0.8;

/** Between two drawings this far apart there is room for a cell in the open, px, and for one more for every so many px on top. */
const OPEN = 165, ONE_MORE = 215;
/** The nerve keeps clear of a drawing by this much, above and below it. */
const PAST = { above: 6, below: 12 };
/** The size of a cell: this many px of way give it size 1; the least, the most beside a drawing and the most in the open, where it also needs room to swing over. */
const ROOM = 92, SMALLEST = 0.7, BESIDE = 1.02, ALONE = 1.65, SWINGS = 34;
/** The nerve goes straight down on from this far above a cell to this far below it, for size 1; in between it swings over, this many px down for one to the side at least. */
const UPRIGHT = { above: 42, below: 18 }, GENTLE = 1.6;
/** An axon winds: once for every so many px, by up to this much, less where it is short. */
const WINDS = 150, WINDING = 8.5, SHORT = 0.085;
/** Cells with the margin to themselves stand this far to one side of its middle, by turns. */
const ASIDE = 24;
/** How near a cell comes to the page's edge, to the words and to its drawing, px. */
const KEEPS_OFF = { edge: 6, words: 3, drawing: 5 };
/** The ends of an axon, for size 1: where they lie round the next cell (radians from straight up), how far beyond its dendrites, and how far above those it forks. */
const ENDS = [-0.86, -0.3, 0.26, 0.8], GAP = 4.5, FORKS = 17;
/** Half as wide as an axon is, where it leaves the cell and further on; its ends are thinner. The first stretch, in which it thins, is this long. */
const AXON = { root: 2.6, half: 1.15, ends: 0.8 }, THINS = 15;
const BULB = 1.65;
/** The nerve comes out of the picture at its head this far above the trail, and its last ends lie on an arc this wide and high. */
const ROOT = 13, SPRAY = { ends: 6, wide: 66, high: 40 };
const SVG = 'http://www.w3.org/2000/svg';

/** What a cell stands beside. `edge`: the side of the drawing that is towards the nerve. */
export interface Beside { y: number; top: number; foot: number; edge: number }
/** A line that light goes along. `laid`: the part of the nerve that is lit for good once it has. */
interface Way { line: string; long: number; starts: number; takes: number; into: Element; laid?: SVGElement; grown: number; pulse?: SVGElement[] }
interface Spark { mark: SVGElement; from: Point; to: Point; starts: number; takes: number }
/** What flares up when it is reached and stays lit. */
interface Spot { mark: SVGElement; flares: SVGElement[]; at: number; lit: boolean; dark: boolean }

const clamp = (n: number, low = 0, high = 1) => Math.min(high, Math.max(low, n));
const add = (to: Element, name: string, cls: string, attributes: Record<string, string | number> = {}) => { const mark = document.createElementNS(SVG, name) as SVGElement; mark.setAttribute('class', cls); for (const [key, value] of Object.entries(attributes)) mark.setAttribute(key, typeof value === 'number' ? value.toFixed(2) : value); to.append(mark); return mark; };

export interface Nerve {
  /** Whether the signal has got to what stands beside the nerve there. */
  told: (beside: number) => boolean;
  /** `goal`: it should have got to every cell above this height; `foot`: and to the end. `top`: the window's upper edge. All px down the nerve. */
  step: (dt: number, goal: number, foot: boolean, top: number) => void;
  /** How far down it has got, px, for when the page is laid out anew. */
  reached: () => number;
}

interface Place { y: number; x: number; beside: number; size: number; from: number; to: number }
/** Where the cells are, and the way from one to the next, past the drawings. */
function layNerve(laid: Trail, besides: readonly Beside[]): { places: Place[]; at: (y: number) => number } {
  const places: Place[] = [];
  let side = 1, last = 0;
  besides.forEach(({ y, top, foot }, beside) => {
    const open = top - PAST.above - last, count = open < OPEN ? 0 : 1 + Math.floor((open - OPEN) / ONE_MORE), each = open / count;
    for (let i = 0; i < count; i++) {
      const size = clamp((each - 2 * SWINGS) / (UPRIGHT.above + UPRIGHT.below), SMALLEST, ALONE), middle = last + each * (i + 0.5) + ((UPRIGHT.above - UPRIGHT.below) / 2) * size;
      places.push({ y: middle, beside: -1, x: MARGIN / 2 + (side = -side) * ASIDE, size, from: middle - UPRIGHT.above * size, to: middle + UPRIGHT.below * size });
    }
    const near = Math.min(y - (besides[beside - 1]?.y ?? -ROOT), (besides[beside + 1]?.y ?? laid.long) - y), size = clamp(near / ROOM, SMALLEST, BESIDE);
    places.push({ y, beside, x: laid.at(y), size, from: Math.min(top - PAST.above, y - UPRIGHT.above * size), to: last = Math.max(foot + PAST.below, y + UPRIGHT.below * size) });
  });
  const knots = [{ y: 0, x: laid.at(0) }, ...places.flatMap(({ x, from, to }) => [{ y: from, x }, { y: to, x }]), { y: laid.long, x: MARGIN / 2 }];
  // Where two cells are so near that it would have to jump, it swings over a little closer to both. It does not come nearer to a cell than its ends do.
  for (let i = 1; i < knots.length; i += 2) {
    const above = knots[i - 1], below = knots[i], short = Math.abs(below.x - above.x) * GENTLE - (below.y - above.y), over = places[(i - 1) / 2 - 1], next = places[(i - 1) / 2];
    if (short > 0) { if (over) above.y = Math.max(over.y + BODY, above.y - short / 2); if (next) below.y = Math.min(next.y - UPRIGHT.above * next.size, below.y + short / 2); }
  }
  knots.forEach((knot, i) => { if (i) knot.y = Math.max(knot.y, knots[i - 1].y + 1); });
  return { places, at(y) {
    const next = Math.max(1, knots.findIndex((knot) => knot.y >= y)), a = knots[next - 1], b = knots[next], t = clamp((y - a.y) / (b.y - a.y));
    return a.x + (b.x - a.x) * t * t * (3 - 2 * t);
  } };
}

/** Out of a fork to one side and down to its end. */
function bow([ax, ay]: Point, [bx, by]: Point): Point[] {
  const STEPS = 8, mix = (a: number, b: number, c: number, d: number, t: number) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d;
  return Array.from({ length: STEPS + 1 }, (_, i): Point => [mix(ax, ax + (bx - ax) * 0.5, bx, bx, i / STEPS), mix(ay, ay + (by - ay) * 0.3, ay + (by - ay) * 0.45, by, i / STEPS)]);
}

/** Draws the nerve into `into`. `still`: all is lit, and nothing runs. `lit`: how far it was before. */
export function growNerve(into: Element, laid: Trail, besides: readonly Beside[], still: boolean, lit = 0): Nerve {
  const { places, at } = layNerve(laid, besides);
  into.replaceChildren();
  const ways: Way[] = [], sparks: Spark[] = [], spots: Spot[] = [], fired: { y: number; beside: number; at: number }[] = [], starts: { y: number; at: number }[] = [];
  let clock = 0, wound = 1;

  /** The points of an axon from one height to another. It leaves the cell to one side and winds. */
  function axon(from: Point, to: Point): Point[] {
    const long = to[1] - from[1], STEP = 5, count = Math.max(3, Math.round(long / STEP)), winds = Math.max(1, Math.round(long / WINDS)), far = Math.min(WINDING, long * SHORT) * (wound = -wound);
    return Array.from({ length: count + 1 }, (_, i): Point => { const t = i / count, y = from[1] + long * t; return [(i === 0 ? from[0] : i === count ? to[0] : at(Math.max(0, y))) + far * Math.sin(t * winds * Math.PI * 2) * (1 - t ** 5), y]; });
  }
  const lengthOf = (points: readonly Point[]) => points.reduce((sum, [x, y], i) => (i ? sum + Math.hypot(x - points[i - 1][0], y - points[i - 1][1]) : 0), 0);
  /** A line of the nerve: grey, over it its lit double, and over that its light. */
  function lay(points: readonly Point[], cls: string, art: { behind: Element; light: Element }, from: number, takes: number) {
    const line = flowing(points); add(art.behind, 'path', cls, { d: line });
    ways.push({ line, long: lengthOf(points), starts: from, takes, into: art.light, laid: add(art.behind, 'path', `${cls} lit`, { d: line, pathLength: '1', visibility: 'hidden' }), grown: 0 });
  }
  function spot(mark: SVGElement, flares: SVGElement[], when: number) { flares.forEach((flare) => flare.setAttribute('visibility', 'hidden')); spots.push({ mark, flares, at: when, lit: false, dark: true }); }
  function piece(from: number, to: number) {
    const high = to - from, art = add(into, 'svg', 'trail-ink nerve', { viewBox: `0 ${from.toFixed(1)} ${MARGIN} ${high.toFixed(1)}`, width: String(MARGIN), height: high.toFixed(1), style: `top:${from.toFixed(1)}px` });
    return { art, behind: add(art, 'g', ''), light: add(art, 'g', '') };
  }
  /** The ends an axon forks into, each with its bulb. */
  function forks(art: ReturnType<typeof piece>, from: Point, bulbs: Point[], size: number) {
    for (const [x, y] of bulbs) {
      lay(bow(from, [x, y]), 'end', art, clock, INTO_ENDS);
      spot(add(art.art, 'circle', 'bulb', { cx: x, cy: y, r: BULB * size }), [add(art.art, 'circle', 'halo', { cx: x, cy: y, r: BULB * size * 2.4 })], clock + INTO_ENDS);
    }
    clock += INTO_ENDS;
  }

  let leaves: Point = [laid.at(0), -ROOT];
  const plans = places.map((place) => { const { x, y, size } = place, far = (REACH + GAP) * size, ends = ENDS.map((a): Point => [x + Math.sin(a) * far, y - Math.cos(a) * far]); return { ...place, ends, fork: [x, y - (REACH + GAP + FORKS) * size] as Point }; });
  plans.forEach(({ x, y, size, beside, ends, fork }, i) => {
    // Comes in: the axon of the one before.
    const art = piece(leaves[1] - 20, y + REACH * size + 20), points = axon(leaves, fork), long = lengthOf(points);
    starts.push({ y: leaves[1], at: clock });
    lay(points, 'axon', art, clock, long / PACE); clock += long / PACE;
    const { edge } = besides[beside] ?? {}, room: [number, number] = [x - (edge !== undefined && edge < x ? edge + KEEPS_OFF.drawing : KEEPS_OFF.words), (edge !== undefined && edge > x ? edge - KEEPS_OFF.drawing : MARGIN - KEEPS_OFF.edge) - x];
    const inRoom = ends.map(([ex, ey]): Point => [clamp(ex, x - room[0], x + room[1]), ey]);
    forks(art, fork, inRoom, size);
    for (const [ex, ey] of inRoom) { const share = 0.3; sparks.push({ mark: add(art.art, 'circle', 'spark', { r: 0.95 * size, visibility: 'hidden' }), from: [ex, ey], to: [ex + (x - ex) * share, ey + (y - ey) * share], starts: clock, takes: OVER }); }
    clock += OVER;
    // The cell, and the first stretch of its own axon, in which that gets thin.
    const next = plans[i + 1], after = wound, goes = axon([x, y], next?.fork ?? [MARGIN / 2, laid.long]); wound = after;
    const first = goes.filter(([, gy]) => gy - y < BODY * size + THINS), [ax, ay] = first.at(-1)!, down = Math.atan2(ay - y, ax - x), cell = growCell(i * 7 + 3, x, y, size, down, room), outline = `${cell.outline}${tapered(first, AXON.root * size, AXON.half)}`, sends = clock + INWARDS;
    const body = add(art.art, 'g', 'body');
    add(body, 'path', 'flesh', { d: outline });
    const lamp = add(body, 'path', 'lamp', { d: outline }), halos = [2.1, 3.4].map((far) => add(art.art, 'circle', 'halo', { cx: x, cy: y, r: BODY * size * far }));
    for (const line of cell.inwards) ways.push({ line, long: REACH * size, starts: clock, takes: INWARDS, into: body, grown: 0 });
    spot(body, [lamp, ...halos], sends);
    add(art.art, 'circle', 'nucleus', { cx: x, cy: y, r: BODY * 0.5 * size }); add(art.art, 'circle', 'nucleolus', { cx: x + 0.4 * size, cy: y - 0.3 * size, r: BODY * 0.2 * size });
    fired.push({ y, beside, at: sends });
    clock = sends + FIRES; leaves = [x, y];
  });
  // The last axon goes to the foot of the page.
  const foot: Point = [MARGIN / 2, laid.long], end = piece(leaves[1] - 20, foot[1] + SPRAY.high + 10), points = axon(leaves, foot), long = lengthOf(points);
  starts.push({ y: leaves[1], at: clock });
  lay(points, 'axon', end, clock, long / PACE); clock += long / PACE;
  forks(end, foot, Array.from({ length: SPRAY.ends }, (_, i): Point => { const fan = (i / (SPRAY.ends - 1)) * 2 - 1; return [foot[0] + (fan * SPRAY.wide) / 2, foot[1] + SPRAY.high * (1 - 0.5 * fan * fan)]; }), 1.3);
  // Each cell lies over the axon that leaves it.
  into.replaceChildren(...[...into.children].reverse());
  const whole = clock;

  // ── What is lit ──
  let reached = still ? whole : fired.findLast(({ y }) => y <= lit)?.at ?? 0, signal = NaN, rest = 0;
  // Only what changes is written: even writing the same again costs a browser a new look at the mark.
  const hide = (mark: SVGElement) => { if (!mark.hasAttribute('visibility')) mark.setAttribute('visibility', 'hidden'); }, show = (mark: SVGElement) => { if (mark.hasAttribute('visibility')) mark.removeAttribute('visibility'); };
  function settle() {
    for (const way of ways) {
      const grown = clamp((reached - way.starts) / way.takes);
      if (!way.laid || grown === way.grown) continue;
      way.grown = grown;
      if (grown === 0) hide(way.laid); else { show(way.laid); if (grown === 1) way.laid.removeAttribute('stroke-dasharray'); else way.laid.setAttribute('stroke-dasharray', `${grown.toFixed(4)} 2`); }
    }
    for (const one of spots) { const on = one.at <= reached; if (on !== one.lit) one.mark.classList.toggle('lit', one.lit = on); }
  }
  /** The signal as it is at `now`. Nothing starts past `reached`. */
  function shine(now: number) {
    for (const way of ways) {
      const gone = (now - way.starts) / way.takes, tail = TRAILS / way.long;
      if (!(gone > 0 && gone < 1 + tail) || way.starts >= reached) { way.pulse?.forEach((mark) => mark.remove()); way.pulse = undefined; continue; }
      way.pulse ??= ['glow', 'head'].map((cls) => add(way.into, 'path', cls, { d: way.line, pathLength: '1' }));
      [tail, HEAD / way.long].forEach((share, i) => {
        const low = clamp(gone - share), high = clamp(gone), mark = way.pulse![i];
        if (high - low < 0.002) hide(mark); else { show(mark); mark.setAttribute('stroke-dasharray', `${(high - low).toFixed(4)} 3`); mark.setAttribute('stroke-dashoffset', (-low).toFixed(4)); }
      });
    }
    for (const { mark, from: [ax, ay], to: [bx, by], starts, takes } of sparks) {
      const t = (now - starts) / takes;
      if (!(t > 0 && t < 1.2) || starts > reached) { hide(mark); continue; }
      show(mark); mark.setAttribute('cx', (ax + (bx - ax) * clamp(t)).toFixed(2)); mark.setAttribute('cy', (ay + (by - ay) * clamp(t)).toFixed(2));
    }
    for (const one of spots) {
      const since = now - one.at, dark = !(since > 0 && since < FLARES + FADES) || one.at > reached;
      if (dark) { if (!one.dark) one.flares.forEach(hide); one.dark = true; continue; }
      const glow = since < FLARES ? since / FLARES : clamp(1 - (since - FLARES) / FADES) ** 2;
      for (const flare of one.flares) { if (one.dark) show(flare); flare.style.setProperty('--glow', glow.toFixed(3)); }
      one.dark = false;
    }
  }
  settle();

  return {
    told: (beside) => reached >= (fired.find((cell) => cell.beside === beside)?.at ?? 0),
    reached: () => fired.findLast(({ at }) => at <= reached)?.y ?? 0,
    step(dt, goalY, atFoot, top) {
      if (still) return;
      const goal = atFoot ? whole : fired.findLast(({ y }) => y <= goalY)?.at ?? 0, left = Math.abs(goal - reached);
      if (goal < reached) { reached = Math.max(goal, reached - dt * (DRAWS_BACK + left * FURTHER)); signal = NaN; rest = REST; settle(); shine(NaN); return; }
      if (goal > reached) { reached = Math.min(goal, reached + dt * (HURRY + left * FURTHER)); signal = reached; settle(); shine(signal); return; }
      if (Number.isNaN(signal)) { rest -= dt; if (rest > 0) return; signal = starts.findLast(({ y }) => y < top)?.at ?? 0; }
      signal += dt; shine(signal);
      if (signal > reached + FADES + FLARES) { signal = NaN; rest = REST; }
    },
  };
}
