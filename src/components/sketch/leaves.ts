// SKETCH. The open book as it is drawn: the sheets on either side, the fold
// they go into and the boards under them. In three pieces, of which the middle one stretches with the page.
//
// Units: x in thousandths of a page from the fold (the left page is negative),
// y in CSS px from the page's upper edge, down.
import { Pen, type Point } from '../ink/pen';

/** How high the piece at the head of the book is, and at its foot; both reach this far past the page's own line. */
export const HEAD = 70;
export const FOOT = 90;
export const PAST = 34;
export const REACH = 1090;
/** Sheets that show their edges, how much further out each lies than the one above, and how much lower. */
const SHEETS = 9;
const OUT = 3.1;
const LOWER = 1.5;

/** A sheet's upper or lower edge, from the fold out. */
const edgeOf = (side: number, wide: number, y: number): Point[] => [[0, y], [side * wide, y]];

export function pieces() {
  const pen = new Pen(733), sheets = Array.from({ length: SHEETS }, (_, down) => ({ wide: 1000 + OUT * down * (1 + pen.jitter(0.3)) + (down ? pen.jitter(1.6) : 0), low: LOWER * down + (down ? pen.jitter(0.5) : 0) })).reverse();
  const fillOf = (side: number, down: number) => (down ? 'ink-paper under' : `ink-paper top ${side < 0 ? 'left' : 'right'}`);
  // Head: the sheets' upper edges; those below show only at the free side, where they stick out.
  const head = () => {
    for (const side of [-1, 1]) pen.shape('ink-shape board', [[side * 12, 4], [side * 1046, 3], [side * 1046, HEAD + 4], [side * 12, HEAD + 4]], 0.4);
    for (const side of [-1, 1]) sheets.forEach(({ wide, low }, i) => { const edge = edgeOf(side, wide, low); pen.add(fillOf(side, SHEETS - 1 - i), `${line(edge)}L${side * wide} ${HEAD + 4}L0 ${HEAD + 4}Z`); });
    pen.line('ink-line', [[0, 0], [0, HEAD + 4]], 0);
    return pen.take();
  };
  const middle = () => {
    for (const side of [-1, 1]) pen.add('ink-shape board', `M${side * 12} -2L${side * 1046} -2L${side * 1046} 102L${side * 12} 102Z`);
    for (const side of [-1, 1]) sheets.forEach(({ wide }, i) => pen.add(fillOf(side, SHEETS - 1 - i), `M0 -2L${side * wide} -2L${side * (wide + pen.jitter(1.1))} 33L${side * (wide + pen.jitter(1.1))} 66L${side * wide} 102L0 102Z`));
    pen.line('ink-line', [[0, -2], [0, 102]], 0);
    return pen.take();
  };
  const foot = () => {
    const end = FOOT - PAST;
    for (const side of [-1, 1]) pen.shape('ink-shape board', [[side * 12, -2], [side * 1046, -2], [side * 1046, end + 13], [side * 12, end + 11]], 0.4);
    for (const side of [-1, 1]) sheets.forEach(({ wide, low }, i) => { const edge = edgeOf(side, wide, end - 14 + low * 1.5); pen.add(fillOf(side, SHEETS - 1 - i), `M0 -2L${side * wide} -2${line([...edge].reverse()).replace('M', 'L')}Z`); });
    pen.line('ink-line', [[0, -2], [0, end - 14]], 0);
    return pen.take();
  };
  return { head: head(), middle: middle(), foot: foot() };
}
const line = (points: readonly Point[]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(2)}`).join('');

/** The paper itself: short fibres here and there. A tile of `size` px. */
export function fibres(size: number): string {
  const pen = new Pen(17);
  let d = '';
  for (let i = 0; i < 26; i++) {
    const x = 8 + pen.random() * (size - 26), y = 6 + pen.random() * (size - 12), a = pen.random() * Math.PI, long = 2 + pen.random() * 7;
    d += `M${x.toFixed(1)} ${y.toFixed(1)}q${(Math.cos(a) * long * 0.5 + pen.jitter(1.5)).toFixed(1)} ${(Math.sin(a) * long * 0.5 + pen.jitter(1.5)).toFixed(1)} ${(Math.cos(a) * long).toFixed(1)} ${(Math.sin(a) * long).toFixed(1)}`;
  }
  return `<path d="${d}"/>`;
}

/** How big the tile of drawn paper is, px: tall and wide enough that it is not seen to repeat. */
export const GRAIN = { wide: 610, high: 730 };
const LONG_FIBRES = 22, SHORT_FIBRES = 260, HATCHES = 7;
/** What the pen finds on the paper: long curling fibres, short ones, and patches of a few strokes where the sheet is thicker. */
export function grain(): string {
  const pen = new Pen(263), { wide, high } = GRAIN, away = 60;
  const at = () => [away + pen.random() * (wide - 2 * away), away * 0.4 + pen.random() * (high - away)] as const;
  const near = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  const fibre = (long: number) => { const [x, y] = at(), way = pen.random() * Math.PI * 2, dx = Math.cos(way) * long, dy = Math.sin(way) * long, bow = pen.jitter(long * 0.45); return `M${near(x, y)}q${near(dx * 0.5 - (dy / long) * bow, dy * 0.5 + (dx / long) * bow)} ${near(dx, dy)}`; };
  let long = '', short = '', hatch = '';
  for (let i = 0; i < LONG_FIBRES; i++) long += fibre(8 + pen.random() * 9);
  for (let i = 0; i < SHORT_FIBRES; i++) short += fibre(1.2 + pen.random() ** 2 * 5);
  for (let i = 0; i < HATCHES; i++) { const [x, y] = at(), strokes = 4 + Math.floor(pen.random() * 6); for (let k = 0; k < strokes; k++) { const reach = (11 + pen.random() * 13) * Math.sin(((k + 1) / (strokes + 1)) * Math.PI); hatch += `M${near(x + k * 4.6 + pen.jitter(0.8), y + pen.jitter(2))}l${near(reach * 0.8, -reach)}`; } }
  return `<path class="hatch" d="${hatch}"/><path class="long" d="${long}"/><path class="short" d="${short}"/>`;
}

/** Strokes across an edge that lies in shade, longest and closest at the edge: a tile `wide` by `high` px, out of its left side. */
export function edgeShade({ wide, high, gap, slant }: { wide: number; high: number; gap: number; slant: number }, seed: number): string {
  const pen = new Pen(seed);
  let d = '';
  // Strokes swell and thin out along the edge, so that the shade has no beat.
  for (let y = slant; y < high - 1; y += gap * (0.65 + pen.random() * 0.7)) {
    const swell = 0.62 + 0.38 * Math.sin((y / high) * Math.PI * 2 + seed), reach = swell * (0.35 + 0.65 * pen.random());
    d += `M0 ${y.toFixed(1)}l${(wide * reach).toFixed(1)} ${(-slant * reach + pen.jitter(0.8)).toFixed(1)}`;
  }
  return `<path d="${d}"/>`;
}
