// The one book there is, as a solid: two boards hinged on a rounded spine,
// and between them the pages, half on each board once it is open. All of it
// is a section, drawn out from its foot to its head; the section is given in
// the book's own directions (poses.ts), `out` and `side`.

export const BOOK = {
  /** spine to fore-edge, foot to head, and through the closed book */
  width: 44,
  height: 62,
  thickness: 13,
  /** the thickness of a board, and how far it stands proud of the pages */
  board: 1.7,
  overhang: 2.2,
  /** how far the spine bulges when closed, and what is left of that when it lies flat open */
  bulge: 2.6,
  bulgeOpen: 0.8,
  /** the fore-edge is hollow by this much */
  hollow: 1.5,
} as const;

/** A point of the section. */
export type InSection = readonly [out: number, side: number];
/** Which half: 1 the leaf's cover, -1 the plain one. */
export type Half = 1 | -1;

/** Half of all the pages. */
const PAGES = BOOK.thickness / 2 - BOOK.board;
const PAGE_WIDTH = BOOK.width - BOOK.overhang;
/** Open, the page rises from the gutter to its full height over this much of its width. */
const GUTTER = 12;
const STEPS = 8;

/** A point `along` a cover from its hinge and `inward` from its outer face. */
export function onBoard(half: Half, open: number, along: number, inward: number): InSection {
  const c = Math.cos(open), s = Math.sin(open);
  return [along * c + inward * s, half * (BOOK.thickness / 2 + along * s - inward * c)];
}

/** A cover, seen on end. */
export const boardSection = (half: Half, open: number): InSection[] =>
  [onBoard(half, open, 0, 0), onBoard(half, open, BOOK.width, 0), onBoard(half, open, BOOK.width, BOOK.board), onBoard(half, open, 0, BOOK.board)];

/** A leaf of one half, from the spine to the fore-edge: `depth` 0 is the page that lies open, 1 the one on the cover. */
export function leafSection(half: Half, open: number, depth: number): InSection[] {
  const c = Math.cos(open), s = Math.sin(open);
  // The open page begins in the gutter, in the middle of the spine.
  const from = -PAGES * s * (1 - depth), low = PAGES * c, end = PAGE_WIDTH - BOOK.hollow * depth * (1 - depth) * 4 * 0.5 - BOOK.hollow * (1 - depth) * c;
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    // Closer together in the gutter, where it bends.
    const t = (i / STEPS) ** 1.6, along = from + (end - from) * t, r = Math.min(1, (along - from) / GUTTER), rise = r * (2 - r);
    return onBoard(half, open, along, BOOK.board + (low + (PAGES - low) * rise) * (1 - depth));
  });
}

/** Where the pages of one half end, from the cover to the open page. */
export const foreEdge = (half: Half, open: number): InSection[] =>
  Array.from({ length: STEPS + 1 }, (_, i) => leafSection(half, open, 1 - i / STEPS)[STEPS]);

/** The back of the spine, from the plain cover's hinge to the leaf's. */
export function spineSection(open: number): InSection[] {
  const bulge = BOOK.bulge + (BOOK.bulgeOpen - BOOK.bulge) * Math.sin(open), steps = 12;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = Math.PI * (i / steps - 0.5);
    return [-bulge * Math.cos(angle), (BOOK.thickness / 2) * Math.sin(angle)] as const;
  });
}
