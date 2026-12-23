// The manner of going from place to place: route.ts draws the line, and these
// numbers say how long it takes and how far it eases back on the way.

import { SOFT_PEAK } from './soft';

/** A line from one place to another, before it eases back at all. */
export interface Crossing {
  /** how far apart its ends are across the window, in windows */
  windows: number;
  /** how far the camera has walked into the wood half way, in depths */
  middle: number;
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

/** What the camera goes towards may cross the window this fast, in windows a second. If a straight line is faster the camera eases back, by just so much that it is not. */
export const CALM = 1.9;

/** Heads straight for the new place. */
export const STRAIGHT: Manner = {
  seconds: 1.9,
  putAway: 0.62,
  comesAfter: 0.2,
  easesBackTo: ({ windows, middle, depth, seconds }) => Math.min(middle, depth - (SOFT_PEAK * windows) / (seconds * CALM)),
};
