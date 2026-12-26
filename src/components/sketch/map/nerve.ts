// SKETCH. The EEG post's trail is a nerve, and shows how far the post is read:
// it is lit down to where the reader is. It is one line from the head of the
// page to its foot, through a few simple cells (neuron.ts) on the way. While
// they read on, signals shoot down it to that place.
//
// Units: CSS px in the margin, y down; seconds.
import type { Point } from '../../ink/pen';
import { SPAN, neuron, outlined } from './neuron';
import { MARGIN, type Trail } from './trail';

/** The radius of a cell's body beside a drawing, and where the margin is free, by the room there. */
const BODY = { beside: 7, least: 8.5, most: 13 };
/** A gap between two drawings this high has a cell, and one this high two. Cells are at least this far apart. */
const GAP = { one: 125, two: 420 }, APART = 175;
/** The nerve is in its lane this far before a drawing and after it. */
const PAST = 8;
/** The axon leaves a cell in a bow to the side: this wide and this long, in radii. After that it winds, by up to this much, half a wave for every so many px. */
const BOW = { wide: 1.75, long: 7 }, WINDS = { by: 7.5, share: 0.075, every: 95 };
/** A cell in a gap stands under the lane the nerve comes from, moved in by a share of the room there, px; and that share of the way down it, so that the nerve can cross over below. It keeps this far from the margin's sides. */
const INWARDS = { share: 0.22, least: 8, most: 46 }, DOWN = 0.3, KEEPS_OFF = 4;
/** Corners in the line are rounded over this far, px, so many times. */
const ROUNDS = { over: 22, times: 3 };
/** The size of the ends at the foot. */
const FOOT = 11;
/** Its line is told every so many px. */
const STEP = 2;
/** It comes out of the picture at its head this far above the trail. */
const ROOT = 13;
/** A signal: px a second, its bright head and the glow behind, px; and from one to the next, s. */
const PACE = 560, HEAD = 13, TRAILS = 60, REST = 1.5;
/** A cell flares up as light gets to it and dies down in this time, ms. */
const FLARES = 900;
/** It is drawn in pieces this high, so that only the one the reader is at is painted again. */
const PIECE = 400;
const SVG = 'http://www.w3.org/2000/svg';

const clamp = (n: number, low = 0, high = 1) => Math.min(high, Math.max(low, n));
const add = (to: Element, name: string, cls: string, attributes: Record<string, string> = {}) => { const mark = document.createElementNS(SVG, name) as SVGElement; mark.setAttribute('class', cls); for (const [key, value] of Object.entries(attributes)) mark.setAttribute(key, value); to.append(mark); return mark; };
const box = (to: Element, cls: string, top: number, high: number) => { const made = document.createElement('div'); made.className = cls; made.style.cssText = `top:${top}px;height:${high}px`; to.append(made); return made; };

/** A drawing it goes past. `y`: where a cell beside it would be. */
export interface Beside { y: number; top: number; foot: number }
interface Cell { x: number; y: number; r: number; side: number }
export interface Nerve {
  /** Lights it down to `y`, and lets signals run there from the window's upper edge, `top`. */
  step: (dt: number, y: number, top: number) => void;
}

/** Where the cells are: wherever there is room for one, and beside a drawing where it would be long without. */
function placeCells(laid: Trail, besides: readonly Beside[]): Cell[] {
  const cells: Omit<Cell, 'side'>[] = [], high = SPAN.above + SPAN.below;
  let last = 0, lane = laid.at(0);
  for (const { y, top, foot } of besides) {
    const gap = top - last, count = gap > GAP.two ? 2 : gap > GAP.one ? 1 : 0, each = gap / count;
    for (let i = 0; i < count; i++) { const r = clamp(each / (high * 1.5), BODY.least, BODY.most); const inwards = Math.sign(MARGIN / 2 - lane) * Math.min(Math.abs(MARGIN / 2 - lane), clamp((each - GAP.one) * INWARDS.share, INWARDS.least, INWARDS.most)), off = SPAN.aside * r + KEEPS_OFF; cells.push({ r, x: clamp(lane + inwards, off, MARGIN - off), y: last + each * i + PAST + SPAN.above * r + Math.max(0, each - PAST - high * r) * DOWN }); }
    last = foot; lane = laid.at(y);
  }
  for (const { y } of besides) if (y > APART / 2 && laid.long - y > APART * 0.6 && cells.every((cell) => Math.abs(cell.y - y) > APART)) cells.push({ r: BODY.beside, x: laid.at(y), y });
  // The axon leaves to the side where it has to go next.
  let side = 1;
  return cells.sort((a, b) => a.y - b.y).map((cell, i) => { const next = Math.min(cells[i + 1]?.y ?? Infinity, besides.find(({ top }) => top > cell.y)?.y ?? Infinity), way = (Number.isFinite(next) ? laid.at(next) : MARGIN / 2) - cell.x; side = Math.abs(way) > cell.r * 2 ? Math.sign(way) : -side; return { ...cell, side }; });
}

/** Takes the corners off a line. Its ends stay where they are. */
function rounded(points: Point[]): Point[] {
  const most = Math.round(ROUNDS.over / 2 / STEP);
  for (let time = 0; time < ROUNDS.times; time++) points = points.map(([, y], i) => { const over = Math.min(most, i, points.length - 1 - i); let sum = 0; for (let j = i - over; j <= i + over; j++) sum += points[j][0]; return [sum / (2 * over + 1), y]; });
  return points;
}

/** Draws the nerve into `into`. `still`: no signals run down it, and nothing flares. */
export function growNerve(into: Element, laid: Trail, besides: readonly Beside[], still: boolean): Nerve {
  const cells = placeCells(laid, besides), shape = neuron(), placed = ({ x, y, r, side }: Cell) => ([px, py]: Point): Point => [x + px * r * side, y + py * r];

  // ── The one line, from head to foot ──
  /** Through every cell upright and past every drawing in its lane; from one to the next in a bend. */
  const knots = [{ y: 0, x: laid.at(0) }, ...cells.map((cell) => ({ from: cell.y - SPAN.above * cell.r, to: cell.y + cell.r, x: cell.x })), ...besides.map(({ y, top, foot }) => ({ from: top - PAST, to: foot + PAST, x: laid.at(y) }))].flatMap((one) => ('from' in one ? [{ y: one.from, x: one.x }, { y: one.to, x: one.x }] : [one])).concat({ y: laid.long, x: MARGIN / 2 }).sort((a, b) => a.y - b.y);
  const base = (y: number) => { const next = Math.max(1, knots.findIndex((knot) => knot.y >= y)), a = knots[next - 1], b = knots[next === 0 ? 1 : next], t = clamp((y - a.y) / Math.max(1, b.y - a.y)); return a.x + (b.x - a.x) * t * t * (3 - 2 * t); };
  function axon(from: Point, to: Point, cell?: Cell): Point[] {
    const long = to[1] - from[1], bow = cell ? Math.min(BOW.long * cell.r, long * 0.6) : 0, rest = long - bow, waves = Math.max(1, Math.round(rest / WINDS.every)), by = Math.min(WINDS.by, rest * WINDS.share), side = cell?.side ?? 1;
    // The base line may be off from where it begins and ends: that is made up for on the way.
    const [offAtFirst, offAtLast] = [from[0] - base(from[1]), to[0] - base(to[1])];
    return rounded(Array.from({ length: Math.ceil(long / STEP) + 1 }, (_, i): Point => {
      const y = Math.min(to[1], from[1] + i * STEP), t = (y - from[1]) / long, down = y - from[1];
      const aside = cell && down < bow ? BOW.wide * cell.r * Math.sin(Math.PI * (down / bow) ** 0.62) : -by * Math.sin((Math.PI * waves * (down - bow)) / rest);
      return [base(y) + offAtFirst * (1 - t) ** 2 + offAtLast * t ** 2 + side * aside, y];
    }));
  }
  const line: Point[] = [], axons: Point[][] = [];
  let from: Point = [laid.at(0), -ROOT], before: Cell | undefined;
  for (const cell of cells) {
    const put = placed(cell), stretch = axon(from, put(shape.forks), before);
    axons.push(stretch); line.push(...stretch, ...shape.through.map(put));
    from = [cell.x, cell.y]; before = cell;
  }
  // At the foot it ends as it does above every cell, only with nothing to touch.
  const foot = placed({ x: MARGIN / 2, y: laid.long - shape.down.at(-1)![1] * FOOT, r: FOOT, side: 1 }), end = axon(from, foot(shape.forks), before); axons.push(end); line.push(...end, ...shape.down.map(foot));
  const onLine = (y: number): Point => { let low = 0, high = line.length - 1; while (high - low > 1) { const middle = (low + high) >> 1; if (line[middle][1] <= y) low = middle; else high = middle; } const [ax, ay] = line[low], [bx, by] = line[high], t = clamp((y - ay) / Math.max(0.01, by - ay)); return [ax + (bx - ax) * t, Math.max(ay, Math.min(y, by))]; };

  // ── Drawn twice, waiting and lit; of the lit one as much shows as is read ──
  into.replaceChildren();
  const bodies = cells.map((cell) => { const put = placed(cell); return { cell, d: outlined(shape.shapes.map((points) => points.map(put))), bulbs: shape.bulbs.map(({ at, r }) => ({ at: put(at), r: r * cell.r })) }; });
  const strokes = axons.map((points) => ({ top: points[0][1], foot: points.at(-1)![1], d: `M${points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}` }));
  function draw(to: Element, top: number, high: number) {
    const art = add(to, 'svg', 'trail-ink', { viewBox: `0 ${top} ${MARGIN} ${high}`, width: String(MARGIN), height: String(high) }), within = (from: number, till: number) => till > top && from < top + high;
    for (const { top: from, foot, d } of strokes) if (within(from - 4, foot + 4)) add(art, 'path', 'axon', { d });
    if (top + high > laid.long - FOOT * SPAN.above) { add(art, 'path', 'flesh', { d: outlined(shape.ends.map((points) => points.map(foot))) }); for (const { at, r } of shape.bulbs) { const [cx, cy] = foot(at); add(art, 'circle', 'flesh', { cx: cx.toFixed(2), cy: cy.toFixed(2), r: (r * FOOT).toFixed(2) }); } }
    for (const { cell: { x, y, r }, d, bulbs } of bodies) if (within(y - (SPAN.above + 1) * r, y + (SPAN.below + 1) * r)) {
      add(art, 'path', 'flesh', { d });
      for (const { at: [cx, cy], r: wide } of bulbs) add(art, 'circle', 'flesh', { cx: cx.toFixed(2), cy: cy.toFixed(2), r: wide.toFixed(2) });
      add(art, 'circle', 'nucleus', { cx: x.toFixed(2), cy: y.toFixed(2), r: (r * 0.4).toFixed(2) });
    }
  }
  const pieces: { top: number; high: number; lit: HTMLElement; shown: number }[] = [];
  for (let top = -Math.ceil(ROOT); top < laid.long; top += PIECE) { const high = Math.min(PIECE, laid.long + 6 - top); draw(box(into, 'nerve', top, high), top, high); const lit = box(into, 'nerve lit', top, 0); draw(lit, top, high); pieces.push({ top, high, lit, shown: 0 }); }
  const flares = bodies.map(({ cell: { x, y, r }, d }) => { const far = (SPAN.above + 1) * r, holds = box(into, 'nerve flare', y - far, far * 2), art = add(holds, 'svg', 'trail-ink', { viewBox: `0 ${y - far} ${MARGIN} ${far * 2}`, width: String(MARGIN), height: String(far * 2) }); add(art, 'path', 'flesh', { d }); add(art, 'circle', 'nucleus', { cx: String(x), cy: String(y), r: (r * 0.4).toFixed(2) }); return { y, holds }; });
  const flare = (from: number, to: number) => { if (still) return; for (const { y, holds } of flares) if (y > from && y <= to) holds.animate([{ opacity: 0 }, { opacity: 0.95, offset: 0.1 }, { opacity: 0 }], { duration: FLARES, easing: 'ease-out' }); };
  /** What goes along it lies in a small drawing of its own that is moved along. */
  const runs = box(into, 'nerve runs', 0, 1), light = add(runs, 'svg', 'trail-ink', { viewBox: '0 0 1 1', width: '1', height: '1' }), glow = add(light, 'path', 'glow'), head = add(light, 'path', 'head');
  const here = box(into, 'nerve here', 0, 1), spot = add(here, 'svg', 'trail-ink', { viewBox: '0 0 1 1', width: '1', height: '1' }); add(spot, 'circle', 'halo', { r: '8' }); add(spot, 'circle', 'spot', { r: '3' });
  const stretch = (from: number, to: number) => { if (to - from < 0.5) return ''; let d = ''; for (let y = from; ; y = Math.min(to, y + STEP)) { const [x] = onLine(y); d += `${d ? 'L' : 'M'}${x.toFixed(2)} ${(y - to).toFixed(2)}`; if (y >= to) return d; } };

  let read = NaN, signal = NaN, rest = REST;
  return {
    step(dt, y, top) {
      const to = clamp(y, -ROOT, laid.long);
      if (to !== read) {
        flare(Number.isNaN(read) ? to : read, to); read = to;
        for (const piece of pieces) { const shown = clamp(to + (to >= laid.long ? 6 : 0) - piece.top, 0, piece.high); if (shown !== piece.shown) piece.lit.style.height = `${(piece.shown = shown).toFixed(2)}px`; }
        here.style.transform = `translate(${onLine(to)[0].toFixed(2)}px, ${to.toFixed(2)}px)`;
      }
      if (still) return;
      if (Number.isNaN(signal)) { rest -= dt; if (rest > 0) return; signal = Math.max(-ROOT, Math.min(top, read)); }
      const went = signal; signal += dt * PACE;
      flare(went, Math.min(signal, read));
      const low = Math.max(-ROOT, signal - TRAILS), high = Math.min(read, signal);
      if (low >= read) { signal = NaN; rest = REST; glow.removeAttribute('d'); head.removeAttribute('d'); return; }
      runs.style.transform = `translateY(${high.toFixed(2)}px)`;
      glow.setAttribute('d', stretch(low, high)); head.setAttribute('d', stretch(Math.max(low, signal - HEAD), high));
    },
  };
}
