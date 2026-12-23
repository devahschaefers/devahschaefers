// Two small things of Devah's left among the live trees on the right: a
// closed book leaning against the nearest trunk (Blogs) and a backpack hung
// on the next one (Classes). They are found, not announced: no label, no
// link. When their board on the signpost is pointed at they answer a little
// (Forest.astro).
//
// Units: screen px.

import type { Flora } from './flora';
import type { Layout } from './layout';

/** Where a thing's own origin goes, how large it is drawn, and how it is turned (radians). */
export interface Belonging { x: number; y: number; scale: number; tilt: number }
export interface Belongings { book: Belonging; backpack: Belonging }

/** Things are drawn for this page zoom. */
const DRAWN_ZOOM = 1.7;
/** The book's lower corner stands this far from the trunk's edge and above the page's foot, px at DRAWN_ZOOM, leaning by BOOK_LEAN. */
const BOOK_FROM_TRUNK = 18;
const BOOK_UP = 20;
const BOOK_LEAN = 0.2;
/** The backpack hangs this far down the page: on the second trunk, or higher up the only one, clear of the woodpecker. */
const BACKPACK_DOWN = 0.445;
const BACKPACK_DOWN_ALONE = 0.33;
/** It hangs this far to the clearing's side of the trunk's middle, as a share of the trunk's width. */
const BACKPACK_ASIDE = 0.12;

export function placeBelongings(flora: Flora, layout: Layout): Belongings | null {
  if (layout.mobile) return null;
  const scale = layout.zoom / DRAWN_ZOOM;
  const right = flora.trunks.filter((trunk) => trunk.side > 0).sort((a, b) => a.footX - b.footX);
  const nearest = right[0], second = right[1] ?? nearest;
  const bookY = layout.H - BOOK_UP * scale, packY = layout.H * (right.length > 1 ? BACKPACK_DOWN : BACKPACK_DOWN_ALONE);
  return {
    book: { x: flora.trunkXAt(nearest, bookY) - flora.trunkWidthAt(nearest, bookY) / 2 - BOOK_FROM_TRUNK * scale, y: bookY, scale, tilt: BOOK_LEAN },
    backpack: { x: flora.trunkXAt(second, packY) - flora.trunkWidthAt(second, packY) * BACKPACK_ASIDE, y: packY, scale, tilt: 0 },
  };
}
