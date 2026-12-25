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
