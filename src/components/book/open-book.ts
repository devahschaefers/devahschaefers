// The book lying open on the Blogs page, seen from straight above: two boards,
// the sheets on either side with their edges showing, the fold between them
// and a ribbon. Its measures are here too, for the same book in the air (large.ts).
//
// The page is as long as what is written on it, so the drawing is in three
// pieces: the head and the foot, and what is between them, which stretches.
//
// Units: the book's own, as on the home page: a page is PAGE_WIDTH wide. Across
// is measured from the fold, down from the edge that a piece is about. The
// markup is written in thousandths of a page.

import { Pen, type Point } from '../ink/pen';

export const PAGE_WIDTH = 44;
/** In the clearing and on the way a page is this high; on the Blogs page as high as it needs to be. */
export const PAGE_HEIGHT = 62;
/** The leaves on either side, laid flat: this deep in all, drawn as so many sheets. Open, the lowest sticks out this much further than the one on top. */
export const LEAVES_DEEP = 5.4;
export const SHEETS = 9;
export const SPREAD = 1.1;
/** The boards stand this far out beyond the leaves all round, and are this thick. */
export const BOARD_PROUD = 0.9;
export const BOARD_THICK = 1.1;
/** The pages dip into the fold over this width, and arch by this much on their way out. */
const DIPS_OVER = 9;
const ARCH = 0.75;
/** Between the boards runs the spine. */
export const SPINE_HALF = 2.4;
export const SPINE_DEEP = 2.2;
/** The ribbon lies this far from the fold, and is this wide; at the foot of the book it comes out by so much, cut to two points. */
export const RIBBON = { across: 0.3, wide: 0.5, out: 5, notch: 0.7 } as const;

/** On the way the book is seen from this far off. */
export const EYE_AWAY = 620;

/** How high above the board the pages' surface is, `across` from the spine; `dip`: 1 lying open, 0 shut, when the leaves are as thick at the fold as anywhere. */
export function surface(across: number, deep: number, dip = 1): number {
  const out = Math.min(1, Math.max(0, across) / DIPS_OVER), rise = 1 - dip * (1 - out) ** 2.4;
  return deep * rise + dip * ARCH * Math.sin(Math.PI * Math.min(1, across / PAGE_WIDTH)) * rise;
}

// ── The page's drawing ─────────────────────────────────────────────────────

/** The markup's units to one of the book's. */
const FINE = 1000 / PAGE_WIDTH;
/** Air for the pen round the boards, and how much of the page's own length the head and the foot take with them. */
const AIR = 0.2, INTO_PAGE = 1.6;
const REACHES = PAGE_WIDTH + SPREAD + BOARD_PROUD + AIR;

/** Of a piece: from where to where, down from the edge it is about. */
export interface Piece { from: number; to: number; ink: string }
const SEED = 733;
/** No sheet lies quite in line: off by up to this. */
const ASTRAY = 0.05;
/** The lower sheets' upper edges, each a little below the one above. */
const LOWER = 0.07;

export function openBook(): Record<'head' | 'middle' | 'foot', Piece> {
  const pen = new Pen(SEED), sides = [-1, 1] as const;
  const at = (across: number, down: number): Point => [across * FINE, down * FINE];
  const outline = (points: readonly Point[]) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;
  /** Sheets from the lowest up. */
  const sheets = Array.from({ length: SHEETS }, (_, i) => {
    const down = SHEETS - 1 - i, isTop = down === 0, out = isTop ? 0 : (SPREAD * down) / (SHEETS - 1) + pen.jitter(ASTRAY);
    return { ink: isTop ? 'ink-paper' : 'ink-paper under', out, below: isTop ? 0 : LOWER * down, longer: isTop ? 0 : (SPREAD * down) / (SHEETS - 1) + pen.jitter(ASTRAY) };
  });
  const board = BOARD_PROUD + SPREAD;
  /** All of it between two heights; `head`, `foot`: whether it ends there, or runs on. */
  const draw = (from: number, to: number, { head = false, foot = false }) => {
    const top = (past: number) => (head ? past : from - AIR), low = (past: number) => (foot ? past : to + AIR);
    pen.add('ink-shape board', outline([at(-SPINE_HALF, top(-BOARD_PROUD * 0.7)), at(SPINE_HALF, top(-BOARD_PROUD * 0.7)), at(SPINE_HALF, low(board - 0.3)), at(-SPINE_HALF, low(board - 0.3))]));
    for (const side of sides) pen.add('ink-shape board', outline([at(side * SPINE_HALF, top(-BOARD_PROUD)), at(side * (PAGE_WIDTH + board), top(-BOARD_PROUD)), at(side * (PAGE_WIDTH + board), low(board)), at(side * SPINE_HALF, low(board))]));
    for (const side of sides) for (const { ink, out, below, longer } of sheets) pen.add(ink, outline([at(0, top(below)), at(side * (PAGE_WIDTH + out), top(below)), at(side * (PAGE_WIDTH + out), low(longer)), at(0, low(longer))]));
    return { from, to, ink: pen.take() };
  };
  return {
    head: draw(-BOARD_PROUD - AIR, INTO_PAGE, { head: true }),
    middle: draw(0, PAGE_WIDTH, {}),
    foot: draw(-INTO_PAGE, board + AIR, { foot: true }),
  };
}

export const pieceBox = ({ from, to }: Piece) => [-REACHES, from, 2 * REACHES, to - from].map((n) => (n * FINE).toFixed(1)).join(' ');
/** Where a piece lies, in shares of the page's width. */
export const pieceSize = ({ from, to }: Piece) => ({ left: -REACHES / PAGE_WIDTH, wide: (2 * REACHES) / PAGE_WIDTH, from: from / PAGE_WIDTH, high: (to - from) / PAGE_WIDTH });

/** The ribbon's end, below the foot of the page. */
export const ribbonEnd = () => { const { wide, out, notch } = RIBBON; return { box: `0 0 ${wide * FINE} ${(out + notch) * FINE}`, d: `M0 0L${1.2} ${(out + notch) * FINE}L${(wide / 2) * FINE} ${out * FINE}L${wide * FINE - 1} ${(out + notch * 0.8) * FINE}L${wide * FINE} 0` }; };
