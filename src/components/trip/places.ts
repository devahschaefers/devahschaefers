// The places in the wood that the camera can travel to. Each is a file of its
// own in places/, and a line in PLACES; trip.ts does the travelling and knows
// none of them by name. How to add one is in docs/places.md.

import type { TransitionBeforePreparationEvent, TransitionBeforeSwapEvent } from 'astro:transitions/client';
import type { Aim, Strengths, Target } from './camera';
import type { Plane } from './planes';
import type { Pace } from './route';
import { blogs } from './places/blogs';
import { classes } from './places/classes';
import { work } from './places/work';

/** A page changing for another of the same place without a trip, played by the place itself (a write-up picked up, or put back). */
export interface Turn {
  /** called in place of the router's swap: has to call `event.swap` as it was */
  swap(event: TransitionBeforeSwapEvent): void;
  /** the new page is there */
  swapped(): void;
}

export interface TripPlace {
  /** as its pages say in <main data-place> (Layout's `place`) */
  name: string;
  /** whether the page at this path is there */
  holds(path: string): boolean;
  /** what the camera ends up looking at */
  target: Target;
  /** how many times as long as others the way there and the way home take, if there is more to see on it */
  pace?: Pace;
  /** how strong things are by how near the camera is to it, 0 in the clearing and 1 there: where that differs from STRENGTH in camera.ts, and its own planes' */
  strength: Strengths;
  /** what of that is different when the camera comes from another place, or goes to one: the clearing is then not in the picture, and cannot hold up what the place's own page draws a little later */
  strengthFromAnother?: Strengths;
  /** whether what lives in the clearing is still in the picture there; if not it is not drawn */
  seesClearing: boolean;
  /** which of the forest's planes (by strength) its page takes the part of: that one stays until the page has come */
  standsFor?: string;

  /** what the camera looks at, on the page `root` holds (the body, or a page left behind), if it is there */
  page(root: Element): HTMLElement | null;
  /** where the camera has to go: for the page as it is on screen, or, if it is not here yet, for where it will be, read down to `scrolled` px. Null: no trip, the page just changes. */
  aim(page: HTMLElement | null, scrolled: number): Aim | null;
  /** what moves on its page */
  planes(root: Element, zoom: number): Omit<Plane, 'place'>[];

  /** an address there that is not travelled to: from elsewhere the page just changes, and one asked for on the way first ends the trip */
  isInside?(path: string): boolean;
  /** nothing is moving: get ready for a trip there or back (paint bitmaps). Called often. */
  prepare?(): void;
  /** the picture is about to move, and everything lies still */
  beforeMoving?(): void;
  /** the camera sets off from it; `page` as from `page()` */
  leave?(page: HTMLElement | null): void;
  /** a page there was asked for, from wherever */
  heading?(event: TransitionBeforePreparationEvent): void;
  /** a page there was asked for from another page there: null for a plain change */
  turn?(event: TransitionBeforePreparationEvent): Turn | null;
  /** Esc was pressed: true if it was for something there; otherwise it leads home */
  escape?(): boolean;
}

export const PLACES: readonly TripPlace[] = [work, blogs, classes];

export const placeNamed = (name: string | undefined) => PLACES.find((place) => place.name === name) ?? null;
/** The place a path is in, or null for the clearing. */
export const placeAt = (path: string) => PLACES.find((place) => place.holds(path)) ?? null;
