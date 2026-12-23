// Two small things of Devah's left among the live trees on the right: a
// closed book leaning against the nearest trunk (Blogs) and a backpack hung
// on the next one (Classes). They are found, not announced: no label, no
// link. When their board on the signpost is pointed at they answer a little
// (Forest.astro).
//
// Units: screen px.

import { TRUNK_WIDE } from '../../classes/backpack';
import type { Flora, Trunk } from './flora';
import type { Layout } from './layout';

/** Where a thing's own origin goes, how large it is drawn, and how it is turned (radians). */
export interface Belonging { x: number; y: number; scale: number; tilt: number }
/** On a phone there is no ground for the book to stand on. */
export interface Belongings { book?: Belonging; backpack: Belonging }

/** Things are drawn for this page zoom. */
const DRAWN_ZOOM = 1.7;
/** The book's lower corner stands this far from the trunk's edge and above the page's foot, px at DRAWN_ZOOM, leaning by BOOK_LEAN. */
const BOOK_FROM_TRUNK = 18;
const BOOK_UP = 20;
const BOOK_LEAN = 0.2;
/** The backpack hangs this far down the page: on the second trunk, or higher up the only one, clear of the woodpecker. */
const BACKPACK_DOWN = 0.445;
const BACKPACK_DOWN_ALONE = 0.33;
/** On a phone it hangs lower, below the words' last long line and above the woodpecker. */
const BACKPACK_DOWN_PHONE = 0.44;
/** The bag is as large as its trunk makes it, as on the Classes page: this wide a trunk (px) for a bag at scale 1. */
const BACKPACK_TRUNK = TRUNK_WIDE / 10;
/** Its bottle and its far strap must stay in the window: the peg is at least this far from the edge at scale 1. */
const BACKPACK_TO_EDGE = 33;

function hangBackpack(flora: Flora, layout: Layout, trunk: Trunk, down: number): Belonging {
  const y = layout.H * down, scale = flora.trunkWidthAt(trunk, y) / BACKPACK_TRUNK;
  return { x: Math.min(flora.trunkXAt(trunk, y), layout.W - BACKPACK_TO_EDGE * scale), y, scale, tilt: 0 };
}

export function placeBelongings(flora: Flora, layout: Layout): Belongings | null {
  const scale = layout.zoom / DRAWN_ZOOM;
  const right = flora.trunks.filter((trunk) => trunk.side > 0).sort((a, b) => a.footX - b.footX);
  const nearest = right[0], second = right[1];
  if (!nearest) return null;
  if (layout.mobile) return { backpack: hangBackpack(flora, layout, nearest, BACKPACK_DOWN_PHONE) };
  const bookY = layout.H - BOOK_UP * scale;
  return {
    book: { x: flora.trunkXAt(nearest, bookY) - flora.trunkWidthAt(nearest, bookY) / 2 - BOOK_FROM_TRUNK * scale, y: bookY, scale, tilt: BOOK_LEAN },
    backpack: second ? hangBackpack(flora, layout, second, BACKPACK_DOWN) : hangBackpack(flora, layout, nearest, BACKPACK_DOWN_ALONE),
  };
}
