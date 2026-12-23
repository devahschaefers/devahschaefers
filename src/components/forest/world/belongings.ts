// Two small things of Devah's left among the live trees on the right: a book
// by the nearest trunk (Blogs; where it is, and how, is in components/book/)
// and a backpack hung on the next one (Classes). They are found, not
// announced: no label, no link. When their board on the signpost is pointed at
// they answer a little (Forest.astro).
//
// Units: screen px.

import { layBook, type BookOnGround } from '../../book/ground';
import { TRUNK_WIDE } from '../../classes/backpack';
import type { Flora, Trunk } from './flora';
import type { Layout } from './layout';

/** Where a thing's own origin goes, how large it is drawn, and how it is turned (radians). */
export interface Belonging { x: number; y: number; scale: number; tilt: number }
/** On a phone there is no ground for the book to stand on. */
export interface Belongings { book?: BookOnGround; backpack: Belonging }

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
  const right = flora.trunks.filter((trunk) => trunk.side > 0).sort((a, b) => a.footX - b.footX);
  const nearest = right[0], second = right[1];
  if (!nearest) return null;
  if (layout.mobile) return { backpack: hangBackpack(flora, layout, nearest, BACKPACK_DOWN_PHONE) };
  return {
    book: layBook(flora, layout, nearest),
    backpack: second ? hangBackpack(flora, layout, second, BACKPACK_DOWN) : hangBackpack(flora, layout, nearest, BACKPACK_DOWN_ALONE),
  };
}
