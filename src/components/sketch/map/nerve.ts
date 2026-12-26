// SKETCH. The EEG post's trail is a chain of nerve cells (neuron.ts), one beside
// every drawing and more where the way is long. A signal shoots down them to the
// drawing the reader has got to: down an axon, out into its ends, over the gap
// in sparks, in along the dendrites, and the cell fires and sets its drawing
// off. After that signals go on coming by for as long as they read.
//
// Where a signal is, is told in seconds from the head of the chain. All that is
// lit follows from that: nothing here has a clock of its own.
//
// Units: CSS px in the margin, y down; seconds.
import type { Point } from '../../ink/pen';
import { BODY, HILLOCK, growCell, growEnds, growSpray, sleeve, tapered, type Bulb } from './neuron';
import { MARGIN, lineOf, type Trail } from './trail';

/** Down an axon, px a second. */
const PACE = 430;
/** How long the rest of its way takes from one cell to the next: into the ends, over the gap, in to the body, and until the cell sends it on. */
const INTO_ENDS = 0.16, OVER = 0.15, INWARDS = 0.22, FIRES = 0.1;
/** A first signal hurries: so many times as fast, and faster by this much for every second it still has to go. It draws back faster still. */
const HURRY = 1.35, FURTHER = 1.5, DRAWS_BACK = 7;
/** From one signal to the next. */
const REST = 0.9;
/** The light of a signal, px: its bright head and the glow behind. In the ends and dendrites it is this share of their length. */
const HEAD = 12, TRAILS = 58, SHARE = 0.55;
/** A cell glows up in this time and dies down in this. */
const GLOWS = 0.07, FADES = 0.75;

/** Between two drawings this far apart there is room for a cell in the open, px, and for one more for every so many px on top. */
const OPEN = 165, ONE_MORE = 190;
/** The nerve keeps clear of a drawing by this much, above and below it. */
const PAST = { above: 6, below: 12 };
/** The size of a cell: this many px of way give it size 1; the least, the most beside a drawing and the most in the open, where it also needs room to swing over. */
const ROOM = 108, SMALLEST = 0.66, BESIDE = 0.98, ALONE = 1.4, SWINGS = 34;
/** The nerve is upright from this far above a cell to this far below it, for size 1; in between it swings over. It is never quite straight: off by up to this much, in waves this long (px to a radian). */
const UPRIGHT = { above: 58, below: 20 }, WOBBLE = 1.8, WOBBLES = 19;
/** To get one px to the side the nerve takes at least this many down. */
const GENTLE = 1.6;
/** Cells with the margin to themselves stand this far to one side of its middle, by turns. */
const ASIDE = 20;
/** How near a cell comes to the page's edge, to the words and to its drawing, px. */
const KEEPS_OFF = { edge: 5, words: 1, drawing: 2.5 };
/** From an axon's last sleeve to the bulbs, and from a bulb over to the tip, for a cell of size 1. */
const SPREADS = 17, GAP = 3.2;
/** The sheath: a sleeve's length, the bare axon between two, and half its width. */
const SLEEVE = 29, BARE = 4.5, SHEATH = 2.9;
/** The nerve comes out of the picture at its head this far above the trail, and ends in a spray this wide and high. */
const ROOT = 13, SPRAY = { wide: 74, high: 46 };
/** The branch that goes to the drawing stops this far short of it. */
const SHORT = 7;
const SPARKS = 3;
const SVG = 'http://www.w3.org/2000/svg';

/** What a cell stands beside. `edge`: the side of the drawing that is towards the nerve. */
export interface Beside { y: number; top: number; foot: number; edge: number }
/** A mark along whose line light goes, 0 to 1. */
interface Way { mark: SVGElement; starts: number; takes: number }
interface Spark { mark: SVGElement; from: Point; to: Point; starts: number; takes: number }
interface Glow { marks: SVGElement[]; at: number; most: number }
interface Lights { mark: SVGElement; at: number; on: boolean }
/** One cell with the axon that comes to it. */
interface Link { starts: number; ends: number; axon: { from: number; to: number }; glow: SVGElement; head: SVGElement; ways: Way[]; sparks: Spark[]; glows: Glow[]; lights: Lights[]; dark: boolean }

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

/** Draws the nerve into `into`. `still`: all is lit, and nothing runs. `lit`: how far it was before. */
export function growNerve(into: Element, laid: Trail, besides: readonly Beside[], still: boolean, lit = 0): Nerve {
  // ── Where the cells are ──
  const places: { y: number; beside: number; x: number; size: number; from: number; to: number }[] = [];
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
  // The way it takes: upright through every cell and past every drawing, over from one to the next in a bend.
  const knots = [{ y: 0, x: laid.at(0) }, ...places.flatMap(({ x, from, to }) => [{ y: from, x }, { y: to, x }]), { y: laid.long, x: MARGIN / 2 }];
  // Where two cells are so near that it would have to jump, both give up some of their upright part.
  for (let i = 1; i < knots.length; i += 2) { const above = knots[i - 1], below = knots[i], bend = Math.abs(below.x - above.x) * GENTLE, short = bend - (below.y - above.y); if (short > 0) { below.y += short / 2; if (i > 1) above.y -= short / 2; } }
  knots.forEach((knot, i) => { if (i) knot.y = Math.max(knot.y, knots[i - 1].y + 1); });
  const trail: Trail = { ...laid, at(y) {
    const next = Math.max(1, knots.findIndex((knot) => knot.y >= y)), a = knots[next - 1], b = knots[next], t = clamp((y - a.y) / (b.y - a.y));
    return a.x + (b.x - a.x) * t * t * (3 - 2 * t) + WOBBLE * Math.sin(y / WOBBLES);
  } };

  into.replaceChildren();
  const links: Link[] = [], fired: { y: number; beside: number; at: number }[] = [];
  let clock = 0, axonFrom = -ROOT;
  const at = (y: number) => trail.at(Math.max(0, y));

  /** An axon from where the last cell sent it off down to y, and the marks its light needs. */
  function link(to: number, foot: number): { link: Link; art: SVGElement } {
    const from = axonFrom, high = foot - from + 40, art = add(into, 'svg', 'trail-ink link', { viewBox: `0 ${(from - 20).toFixed(1)} ${MARGIN} ${high.toFixed(1)}`, width: String(MARGIN), height: high.toFixed(1), style: `top:${(from - 20).toFixed(1)}px` });
    const long = to - from, line = from < 0 ? `M${at(0).toFixed(1)} ${from}V0${lineOf(trail, 0, to).replace('M', 'L')}` : lineOf(trail, from, to), lights: Lights[] = [];
    add(art, 'path', 'axon', { d: line });
    const bare = { from: from + (from < 0 ? 0 : 2), to: to - 2 }, count = Math.max(1, Math.round((bare.to - bare.from) / (SLEEVE + BARE))), each = (bare.to - bare.from) / count;
    for (let i = 0; i < count; i++) { const y = bare.from + each * i; lights.push({ mark: add(art, 'path', 'sleeve', { d: sleeve(at, y + BARE / 2, y + each - BARE / 2, SHEATH) }), at: clock + (y + each / 2 - from) / PACE, on: false }); }
    const made: Link = { starts: clock, ends: 0, axon: { from, to }, glow: add(art, 'path', 'glow'), head: add(art, 'path', 'head'), ways: [], sparks: [], glows: [], lights, dark: true };
    links.push(made); clock += long / PACE;
    return { link: made, art };
  }
  /** The ends of an axon, and the sparks that leave its bulbs. */
  function ends(art: SVGElement, { ways, sparks, glows, lights }: Link, { outline, bulbs }: { outline: string; bulbs: Bulb[] }, over: boolean) {
    const group = add(art, 'g', 'cell'); lights.push({ mark: group, at: clock + INTO_ENDS * 0.6, on: false });
    add(group, 'path', 'rim', { d: outline }); add(group, 'path', 'flesh', { d: outline });
    for (const { x, y, r } of bulbs) for (const [dx, dy] of [[-0.35, 0.3], [0.38, 0.36], [0, -0.3]]) add(group, 'circle', 'grain', { cx: x + dx * r, cy: y + dy * r, r: r * 0.17 });
    for (const { x, y, r, from, tip } of bulbs) {
      ways.push({ mark: add(art, 'path', 'way', { d: from, pathLength: '1' }), starts: clock, takes: INTO_ENDS });
      glows.push({ marks: [add(art, 'circle', 'lamp', { cx: x, cy: y, r: r * 1.05 }), add(art, 'circle', 'halo', { cx: x, cy: y, r: r * 2.3 })], at: clock + INTO_ENDS, most: 0.8 });
      if (over) for (let i = 0; i < SPARKS; i++) { const aside = (i - (SPARKS - 1) / 2) * r * 0.75, across: Point = [-Math.sin(tip.points) * aside, Math.cos(tip.points) * aside]; sparks.push({ mark: add(art, 'circle', 'spark', { r: 0.75 }), from: [x + across[0] - Math.cos(tip.points) * r * 0.6, y + across[1] - Math.sin(tip.points) * r * 0.6], to: [tip.x + across[0] * 0.45 - Math.cos(tip.points) * 2, tip.y + across[1] * 0.45 - Math.sin(tip.points) * 2], starts: clock + INTO_ENDS + i * 0.02, takes: OVER }); }
    }
    clock += INTO_ENDS;
  }

  places.forEach(({ y, beside, size }, i) => {
    // Its axon starts where its body ends.
    const { edge } = besides[beside] ?? {}, way = edge === undefined ? 0 : Math.sign(edge - at(y)), down = y + BODY * size * HILLOCK, x = at(y);
    const room: [number, number] = [x + (way < 0 ? -edge! - KEEPS_OFF.drawing : -KEEPS_OFF.words), (way > 0 ? edge! - KEEPS_OFF.drawing : MARGIN - KEEPS_OFF.edge) - x];
    const cell = growCell(i * 7 + 3, x, y, size, room, way), tops = Math.min(...cell.tips.map((tip) => tip.y)), axonEnds = Math.max(axonFrom + SLEEVE * 0.6, tops - (GAP + SPREADS) * size);
    const { link: made, art } = link(axonEnds, y + 40);
    const last = growEnds(i * 7 + 5, [at(axonEnds), axonEnds], cell, size, GAP * size, room);
    ends(art, made, last, true);
    clock += OVER;
    const body = add(art, 'g', 'cell'), { ways, glows, lights, sparks } = made, sends = clock + INWARDS;
    lights.push({ mark: body, at: clock + INWARDS * 0.7, on: false });
    // To the drawing goes a branch of its own.
    let outline = cell.outline, bulb: Point | undefined;
    if (way) {
      const r = 2.4 * size, to: Point = [edge! - way * (SHORT + r), y + 4 * size], reach = growReach(cell.x, y, cell.r, to, way, size); bulb = to;
      outline += reach.outline;
      ways.push({ mark: add(art, 'path', 'way', { d: reach.line, pathLength: '1' }), starts: sends, takes: 0.1 });
    }
    add(body, 'path', 'rim', { d: outline }); add(body, 'path', 'flesh', { d: outline });
    for (const [gx, gy] of cell.grain) add(body, 'circle', 'grain', { cx: gx, cy: gy, r: 0.42 * size });
    for (const { inwards } of cell.tips) ways.push({ mark: add(art, 'path', 'way', { d: inwards, pathLength: '1' }), starts: clock, takes: INWARDS });
    glows.push({ marks: [add(art, 'path', 'lamp', { d: outline }), add(art, 'circle', 'halo', { cx: cell.x, cy: y, r: cell.r * 1.9 }), add(art, 'circle', 'halo', { cx: cell.x, cy: y, r: cell.r * 2.9 })], at: sends, most: 1 });
    add(art, 'circle', 'nucleus', { cx: cell.nucleus[0], cy: cell.nucleus[1], r: 3 * size }); add(art, 'circle', 'nucleolus', { cx: cell.nucleus[0] + 0.7 * size, cy: cell.nucleus[1] - 0.5 * size, r: 1.05 * size });
    if (bulb) for (let n = 0; n < 4; n++) sparks.push({ mark: add(art, 'circle', 'spark', { r: 0.8 }), from: bulb, to: [bulb[0] + way * 12, bulb[1] + (n - 1.5) * 4.2], starts: sends + 0.1 + n * 0.025, takes: 0.3 });
    fired.push({ y, beside, at: sends });
    clock = sends + FIRES;
    made.ends = clock + FADES;
    axonFrom = down;
  });
  // The last axon goes to the foot of the page.
  const { link: lastLink, art: lastArt } = link(trail.long, trail.long + SPRAY.high + 10);
  ends(lastArt, lastLink, growSpray([at(trail.long), trail.long], SPRAY.wide, SPRAY.high), false);
  lastLink.ends = clock + FADES;
  const whole = clock;

  // ── What is lit ──
  let reached = still ? whole : Math.max(0, ...fired.filter(({ y }) => y <= lit).map(({ at }) => at)), signal = NaN, rest = 0;
  const hide = (mark: SVGElement) => mark.setAttribute('visibility', 'hidden'), show = (mark: SVGElement) => mark.removeAttribute('visibility');
  function darken(link: Link) { if (link.dark) return; link.dark = true; for (const mark of [link.glow, link.head, ...link.ways.map(({ mark }) => mark), ...link.sparks.map(({ mark }) => mark), ...link.glows.flatMap(({ marks }) => marks)]) hide(mark); }
  function settle() { for (const { lights } of links) for (const light of lights) { const on = light.at <= reached; if (on !== light.on) { light.on = on; light.mark.classList.toggle('lit', on); } } }

  /** The signal as it is at `now`. Nothing starts past `reached`. */
  function shine(now: number) {
    for (const link of links) {
      if (!(now >= link.starts && now <= link.ends) || link.starts >= reached) { darken(link); continue; }
      link.dark = false;
      const { from, to } = link.axon, y = from + (now - link.starts) * PACE, line = (a: number, b: number) => { const low = clamp(a, from, to), high = clamp(b, from, to); return high - low > 0.3 ? (low < 0 ? `M${at(0).toFixed(1)} ${low.toFixed(1)}${high > 0 ? lineOf(trail, 0, high).replace('M', 'L') : `V${high.toFixed(1)}`}` : lineOf(trail, low, high)) : ''; };
      link.glow.setAttribute('d', line(y - TRAILS, y)); link.head.setAttribute('d', line(y - HEAD, y)); show(link.glow); show(link.head);
      for (const { mark, starts, takes } of link.ways) {
        const t = (now - starts) / takes;
        if (t <= 0 || t >= 1 + SHARE || starts >= reached) { hide(mark); continue; }
        const low = clamp(t - SHARE), high = clamp(t); show(mark); mark.setAttribute('stroke-dasharray', `0 ${low.toFixed(3)} ${(high - low).toFixed(3)} 2`);
      }
      for (const { mark, from: [ax, ay], to: [bx, by], starts, takes } of link.sparks) {
        const t = (now - starts) / takes;
        if (t <= 0 || t >= 1.25 || starts > reached) { hide(mark); continue; }
        const way = 1 - (1 - clamp(t)) ** 2; show(mark); mark.setAttribute('cx', (ax + (bx - ax) * way).toFixed(2)); mark.setAttribute('cy', (ay + (by - ay) * way).toFixed(2)); mark.setAttribute('opacity', clamp((1.25 - t) * 4).toFixed(2));
      }
      for (const { marks, at: starts, most } of link.glows) {
        const since = now - starts, glow = since <= 0 || starts > reached ? 0 : since < GLOWS ? since / GLOWS : clamp(1 - (since - GLOWS) / FADES) ** 2;
        marks.forEach((mark) => { if (glow <= 0) hide(mark); else { show(mark); mark.style.setProperty('--glow', (glow * most).toFixed(3)); } });
      }
    }
  }
  for (const link of links) { link.dark = false; darken(link); }
  settle();

  return {
    told: (beside) => reached >= (fired.find((cell) => cell.beside === beside)?.at ?? 0),
    reached: () => fired.findLast(({ at }) => at <= reached)?.y ?? 0,
    step(dt, goalY, foot, top) {
      if (still) return;
      const goal = foot ? whole : fired.findLast(({ y }) => y <= goalY)?.at ?? 0;
      if (goal < reached) { reached = Math.max(goal, reached - dt * (DRAWS_BACK + (reached - goal) * FURTHER)); signal = NaN; rest = REST; settle(); shine(NaN); return; }
      if (goal > reached) { reached = Math.min(goal, reached + dt * (HURRY + (goal - reached) * FURTHER)); signal = reached; settle(); shine(signal); return; }
      if (Number.isNaN(signal)) { rest -= dt; if (rest > 0) return; signal = links.findLast(({ axon }) => axon.from < top)?.starts ?? 0; }
      signal += dt; shine(signal);
      if (signal > reached + FADES + GLOWS) { signal = NaN; rest = REST; }
    },
  };
}

/** The short thick branch from a cell to the drawing beside it, with a bulb at its end. */
function growReach(x: number, y: number, r: number, [bx, by]: Point, way: number, size: number): { outline: string; line: string } {
  const start: Point = [x + way * r * 0.5, y + r * 0.35], points: Point[] = [start, [start[0] + (bx - start[0]) * 0.35, start[1] + 3.4 * size], [start[0] + (bx - start[0]) * 0.7, by + 1.6 * size], [bx, by]], half = 2.4 * size;
  return { outline: `${tapered(points, 1.7 * size, 0.7 * size)}M${bx.toFixed(2)} ${(by - half).toFixed(2)}A${half} ${half} 0 0 1 ${bx.toFixed(2)} ${(by + half).toFixed(2)}A${half} ${half} 0 0 1 ${bx.toFixed(2)} ${(by - half).toFixed(2)}Z`, line: `M${points.map(([px, py]) => `${px.toFixed(1)} ${py.toFixed(1)}`).join('L')}` };
}
