// The book of the Blogs page, lying open towards the reader: two boards, the
// leaves between them, the gutter they dip into, and a ribbon. Drawn from a
// small solid model seen through one eye, so that it is the same book however
// far its left half is folded up (a small window has no room for both pages).
//
// Units: the book's own, as on the home page: a page is PAGE_WIDTH by
// PAGE_HEIGHT. Across is measured from the spine, up from the foot of the
// pages, and out of the page towards the reader. The markup is written
// INK_UNITS times larger, so that a pen's rounding does not show.

import { Pen, type Point } from '../ink/pen';
import { curveThrough } from '../work/trunk';

export const PAGE_WIDTH = 44;
export const PAGE_HEIGHT = 62;
/** The boards stand this far out all round the pages, and are this thick. */
export const BOARD_PROUD = 1.35;
export const BOARD_THICK = 1.1;
/** The leaves on either side, laid flat: this deep in all, drawn as so many sheets, each sticking out a little more than the one above. */
export const LEAVES_DEEP = 5.4;
export const SHEETS = 6;
const SHEET_STAGGER = 0.17;
/** Folded up, the left half's leaves are pressed together: this share of their depth, or they would stand over the other page. */
export const PRESSED = 0.38;
/** The pages dip into the gutter over this width, and arch by this much on their way out. */
const GUTTER = 9;
const ARCH = 0.75;
/** Between the boards runs the spine. */
export const SPINE_HALF = 2.4;
export const SPINE_DEEP = 2.2;

/** The eye is this far off, level with the middle of the page; the book leans back from it by this angle. */
export const EYE_AWAY = 620;
export const LEANS_BACK = 0.22;
/** How far the left half is folded up towards the reader, radians: flat, or nearly on edge. */
export const FOLD = { flat: 0, up: 1.36 } as const;
export type Fold = keyof typeof FOLD;

export const INK_UNITS = 10;
/** What the drawing covers, from the spine and the foot of the pages: room for the boards and the ribbon's ends. */
export const BOOK_BOX = { left: -52, right: 52, up: 70, down: 9 } as const;

/** The strokes along the fold: how far from it, and how much of the way each is drawn. */
const FOLD_SHADE = [{ across: 0.28, drawn: 0.95 }, { across: 0.62, drawn: 0.85 }, { across: 1.08, drawn: 0.7 }, { across: 1.7, drawn: 0.5 }, { across: 2.55, drawn: 0.3 }];

/** The ribbon's way down the right-hand page and out over the foot of the book, and half its width. */
export const RIBBON: readonly (readonly [across: number, up: number])[] = [[0.25, 62.1], [0.35, 57], [0.9, 48], [1.5, 38], [1.5, 28], [0.9, 18], [1, 9], [1.9, 2.5], [2.6, -0.4], [3.1, -2.6], [3.3, -4.6]];
export const RIBBON_HALF = 0.4;

const SEED = 611;
/** A curve is drawn through this many points. */
const STEPS = 16;
/** The points of a page's edge stand closer together towards the fold, where it bends most: their places are raised to this power. */
const TOWARDS_FOLD = 1.9;

type Side = -1 | 1;

/** How high above the board the pages' surface is, `across` from the spine; `dip`: 1 lying open, 0 shut, when the leaves are as thick at the fold as anywhere. */
export function surface(across: number, deep: number, dip = 1): number {
  const out = Math.min(1, Math.max(0, across) / GUTTER), rise = 1 - dip * (1 - out) ** 2.4;
  return deep * rise + dip * ARCH * Math.sin(Math.PI * Math.min(1, across / PAGE_WIDTH)) * rise;
}

export function openBook(foldLeft: number): string {
  const pen = new Pen(SEED);
  const see = (x: number, up: number, out: number): Point => {
    const above = up - PAGE_HEIGHT / 2, back = Math.cos(LEANS_BACK), lean = Math.sin(LEANS_BACK);
    const nearer = out * back - above * lean, high = above * back + out * lean, larger = EYE_AWAY / (EYE_AWAY - nearer);
    return [x * larger * INK_UNITS, -(high * larger + PAGE_HEIGHT / 2) * INK_UNITS];
  };
  const at = (side: Side, across: number, up: number, out: number): Point => {
    const fold = side < 0 ? foldLeft : 0, cos = Math.cos(fold), sin = Math.sin(fold);
    return see(side * (across * cos - out * sin), up, across * sin + out * cos);
  };
  const run = (from: number, to: number, point: (at: number) => Point) => Array.from({ length: STEPS + 1 }, (_, i) => point(from + ((to - from) * i) / STEPS));

  /** How deep the leaves of a side are, folded as it is. */
  const deepOf = (side: Side) => LEAVES_DEEP * (side < 0 ? 1 - (1 - PRESSED) * (foldLeft / FOLD.up) : 1);

  const board = (side: Side) => {
    const inner = SPINE_HALF, outer = PAGE_WIDTH + BOARD_PROUD, low = -BOARD_PROUD, high = PAGE_HEIGHT + BOARD_PROUD;
    const face = (grow: number, out: number) => [at(side, inner, low - grow, out), at(side, outer + grow, low - grow, out), at(side, outer + grow, high + grow, out), at(side, inner, high + grow, out)];
    // Its thickness first, then the inside with the cloth turned in over its edge.
    pen.shape('ink-shape board', face(0.14, -BOARD_THICK), 1.4);
    pen.shape('ink-shape board', face(0, 0), 1.4);
    pen.line('ink-fine', face(-0.62, 0), 1);
  };

  const spine = () => {
    const hollow = (up: number) => run(-1, 1, (t) => see(t * SPINE_HALF * 1.15, up, -BOARD_THICK - SPINE_DEEP * (1 - t * t)));
    pen.shape('ink-shape board', [...hollow(PAGE_HEIGHT + BOARD_PROUD), ...hollow(-BOARD_PROUD).reverse()], 0.6);
    // The headbands the leaves are sewn to.
    for (const up of [PAGE_HEIGHT + 0.35, -0.35]) {
      const band = run(-1, 1, (t) => see(t * 1.9, up, SPINE_DEEP * 0.4 * t * t - 0.4));
      pen.line('ink-line', band, 0.5);
      for (let i = 2; i < STEPS - 1; i += 2) pen.line('ink-fine', [band[i], [band[i][0] + 1.5, band[i][1] + (up > 0 ? 5 : -5)]], 0.2);
    }
  };

  /** One sheet, `down` of them from the top. */
  const sheet = (side: Side, down: number) => {
    const deep = deepOf(side) * (1 - (down + (down ? pen.jitter(0.3) : 0)) / SHEETS), wide = PAGE_WIDTH + SHEET_STAGGER * down * (1 + pen.jitter(0.35)), short = 0.05 * down;
    const edge = (up: number) => run(0, 1, (t) => { const across = wide * t ** TOWARDS_FOLD; return at(side, across, up, surface(across, deep)); });
    const head = edge(PAGE_HEIGHT - short), foot = edge(short);
    const fore = [0.7, 0.36].map((share) => at(side, wide + pen.jitter(0.06), PAGE_HEIGHT * share, surface(wide, deep)));
    pen.shape(down ? 'ink-paper under' : 'ink-paper', [...head, ...fore, ...foot.reverse()], 0.5);
  };

  /** The fold, in broken strokes that run along it as grain runs along a trunk: close together where the page dips, then further apart. */
  const gutter = (side: Side) => {
    let strokes = '';
    for (const { across, drawn } of FOLD_SHADE) {
      let up = 0.6 + pen.random() * 5;
      while (up < PAGE_HEIGHT - 1) {
        const long = 3 + pen.random() * 13;
        if (pen.random() < drawn) {
          const to = Math.min(PAGE_HEIGHT - 0.6, up + long), off = across + pen.jitter(0.12);
          strokes += curveThrough([0, 0.35, 0.7, 1].map((t) => { const out = Math.max(0.05, off + pen.jitter(0.07)); return at(side, out, up + (to - up) * t, surface(out, deepOf(side))); }));
        }
        up += long + 0.6 + pen.random() * 2.4;
      }
    }
    pen.add('ink-fine', strokes);
  };

  /** The ribbon lies in the fold and comes out over the foot of the book, cut to two points. */
  const ribbon = () => {
    const way = RIBBON, half = RIBBON_HALF;
    const edge = (off: number) => way.map(([across, up]) => up > 0 ? at(1, Math.max(0.05, across + off), up, surface(across, LEAVES_DEEP) + 0.12) : at(1, across + off, up, 2.2 + up * 0.4));
    const [left, right] = [edge(-half), edge(half)], [lx, ly] = left.at(-1)!, [rx, ry] = right.at(-1)!;
    const tail = `L${lx + 1} ${ly + 15}L${(lx + rx) / 2 + 1} ${(ly + ry) / 2 + 9}L${rx + 1} ${ry + 14}`;
    pen.add('ink-ribbon', `${curveThrough(left)}${tail}${curveThrough(right.reverse(), 'L')}Z`);
  };

  board(-1); board(1); spine();
  for (const side of [-1, 1] as const) for (let down = SHEETS - 1; down >= 0; down--) sheet(side, down);
  gutter(-1); gutter(1);
  pen.line('ink-line', run(0.2, PAGE_HEIGHT - 0.2, (up) => see(0, up, 0)), 0.6);
  ribbon();
  return pen.take();
}

export const bookViewBox = [BOOK_BOX.left, -BOOK_BOX.up, BOOK_BOX.right - BOOK_BOX.left, BOOK_BOX.up + BOOK_BOX.down].map((n) => n * INK_UNITS).join(' ');
