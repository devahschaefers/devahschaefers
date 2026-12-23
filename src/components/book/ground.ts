// Where the book is in the clearing: closed and leaning against the nearest
// trunk on the right, and, once it has been read, put down on its face in the
// grass beside the same trunk. life.ts says which; the clearing's scenery
// (forest/world/belongings.ts) carries both places to the page.
//
// Units: screen px; the book's own px times `scale`.

import type { Flora, Trunk } from '../forest/world/flora';
import type { Layout } from '../forest/world/layout';
import { outline } from './draw';
import { faceDown, leaning, type Pose } from './poses';

export interface Spot { x: number; y: number }
export interface BookOnGround { scale: number; leaning: Spot; faceDown: Spot }

/** The book is drawn in screen px for this page zoom, this much larger. */
const DRAWN_ZOOM = 1.7;
const SIZE = 1.05;
/** The ground it stands on, and the ground it lies on, a little further off, above the page's foot, px at DRAWN_ZOOM. */
const STANDS_UP = 14;
const LIES_UP = 27;
/** Its rounded spine reaches this much further than the corners of its covers do. */
const SPINE_ROUND = 1.5;
/** Lying, it is this far from the trunk; for the ferns' sake it may lie this far in front of it, or this far off, and is moved by steps of so much. */
const FROM_TRUNK = 3;
const BEFORE_TRUNK = 22;
const OFF_TRUNK = 66;
const STEP = 2;
/** A fern reaches this share of its height to each side, and is given this much air. */
const FERN_REACH = 0.36;
const FERN_AIR = 5;

/** How far right a pose can stand with its rightmost point touching the trunk. */
function againstTrunk(pose: Pose, y: number, scale: number, flora: Flora, trunk: Trunk): number {
  const edge = (at: number) => flora.trunkXAt(trunk, at) - flora.trunkWidthAt(trunk, at) / 2;
  return Math.min(...outline(pose).map(([px, py]) => edge(y + py * scale) - px * scale));
}

export function layBook(flora: Flora, { H, zoom }: Layout, trunk: Trunk): BookOnGround {
  const scale = (zoom / DRAWN_ZOOM) * SIZE, stands = H - STANDS_UP * scale, lies = H - LIES_UP * scale;
  return {
    scale,
    leaning: { x: againstTrunk(leaning, stands, scale, flora, trunk) - SPINE_ROUND * scale, y: stands },
    faceDown: { x: clearOfFerns(againstTrunk(faceDown, lies, scale, flora, trunk) - FROM_TRUNK * scale, scale, flora), y: lies },
  };
}

/** The place nearest to `beside` where no fern stands before the lying book, or the fewest px of it. */
function clearOfFerns(beside: number, scale: number, flora: Flora): number {
  const xs = outline(faceDown).map(([x]) => x * scale), left = Math.min(...xs), right = Math.max(...xs);
  const hidden = (x: number) => {
    let px = 0;
    for (let i = 0; i < flora.fernCount; i++) {
      const reach = flora.fernHeight[i] * FERN_REACH + FERN_AIR * scale;
      px += Math.max(0, Math.min(x + right, flora.fernX[i] + reach) - Math.max(x + left, flora.fernX[i] - reach));
    }
    return px;
  };
  let best = beside;
  for (let by = -OFF_TRUNK; by <= BEFORE_TRUNK; by += STEP) {
    const x = beside + by * scale, less = hidden(x) - hidden(best);
    if (less < 0 || (less === 0 && Math.abs(x - beside) < Math.abs(best - beside))) best = x;
  }
  return best;
}

/** An empty place for it: life.ts draws the book there once it knows how it was left. */
export const bookPlace = (book: BookOnGround) => `<g data-book='${JSON.stringify(book, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v))}'><g class="belonging" data-belonging="book"></g></g>`;
