// ┌───────────────────────────────────────────────────────────────────────────┐
// │ TWO WAYS OF GOING FROM PLACE TO PLACE, KEPT TO COMPARE                     │
// │                                                                           │
// │   ?trip=straight   heads straight for the new place (what everyone gets)  │
// │   ?trip=arc        draws back until the two places are seen together,     │
// │                    drifts across, and goes in                             │
// │                                                                           │
// │ On any address; remembered until the tab is closed. Both are the same     │
// │ line in route.ts and differ in the numbers below only.                    │
// │                                                                           │
// │ Once one is chosen: delete the other from MANNERS with its constants, and │
// │ `chosenManner`; trip.ts then passes MANNERS.<the one that stays>.          │
// └───────────────────────────────────────────────────────────────────────────┘

import { SOFT_PEAK } from './soft';

/** A line from one place to another, before it eases back at all. */
export interface Crossing {
  /** how far apart its ends are across the window, in windows */
  windows: number;
  /** how far apart they are into the wood, in depths */
  apart: number;
  /** how far the camera has walked into the wood half way, and at the end that is nearer to the clearing, in depths */
  middle: number;
  nearer: number;
  /** how deep in the wood what it goes past or towards stands */
  depth: number;
  seconds: number;
}
export interface Manner {
  /** from place to place, s */
  seconds: number;
  /** what is left is put away in this share of the time it takes on the way home */
  putAway: number;
  /** what is ahead waits for this share of the trip before it comes out */
  comesAfter: number;
  /** how far into the wood the camera still is where it has eased back furthest */
  easesBackTo(crossing: Crossing): number;
}

// ── straight ───────────────────────────────────────────────────────────────

/** What the camera goes towards may cross the window this fast, in windows a second. If a straight line is faster the camera eases back, by just so much that it is not. */
export const CALM = 1.9;

// ── arc ────────────────────────────────────────────────────────────────────

/** Between two places one window apart the camera draws back about this share of the way to the clearing; more the further apart they are, never all of it. */
const DRAWS_BACK = 0.3;
/** However close they are, it draws back as if they were this far apart. */
const APART_LEAST = 0.8;

export const MANNERS = {
  straight: {
    seconds: 1.9,
    putAway: 0.62,
    comesAfter: 0.2,
    easesBackTo: ({ windows, middle, depth, seconds }) => Math.min(middle, depth - (SOFT_PEAK * windows) / (seconds * CALM)),
  },
  arc: {
    seconds: 2.05,
    putAway: 0.7,
    comesAfter: 0.36,
    easesBackTo: ({ windows, apart, nearer }) => nearer / (1 + DRAWS_BACK * Math.max(APART_LEAST, Math.hypot(windows, apart))),
  },
} satisfies Record<string, Manner>;

const REMEMBERED_AS = 'trip';
type Name = keyof typeof MANNERS;
const isOne = (name: string | null): name is Name => name !== null && Object.hasOwn(MANNERS, name);

let name: Name = 'straight';
/** The one the address asks for, or asked for earlier in this tab. */
export function chosenManner(): Manner {
  const asked = new URLSearchParams(location.search).get('trip');
  if (isOne(asked)) name = asked;
  try {
    if (isOne(asked)) sessionStorage.setItem(REMEMBERED_AS, asked);
    const kept = sessionStorage.getItem(REMEMBERED_AS);
    if (isOne(kept)) name = kept;
  } catch { /* until the page is loaded anew */ }
  return MANNERS[name];
}
