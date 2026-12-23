// The trip under way, if one is. trip.ts makes it; a place that draws
// something itself while the camera moves (the book in flight) asks here where
// the camera is.

import type { Camera } from './camera';
import type { TripPlace } from './places';
import { cameraAt, type Route } from './route';

export interface Trip {
  route: Route;
  /** the place of each of the route's stops */
  places: TripPlace[];
  /** when it began, on the animations' clock, ms, and how far into the route what is now played begins, s */
  began: number;
  playedFrom: number;
  playing: Animation[];
}

export let trip: Trip | null = null;
export function setTrip(next: Trip | null) { trip = next; }

const SECOND = 1000;
/** How far into the route the picture is, s: what is played says so itself. */
export function timeOnRoute(): number {
  if (!trip) return 0;
  const played = trip.playing[0]?.currentTime;
  return trip.playedFrom + Number(played ?? 0) / SECOND;
}

/** The camera now, as a place needs it; null if there is no trip, or none that has to do with that place. */
export function cameraNow(place: TripPlace): Camera | null {
  const stop = trip?.route.stops[trip.places.indexOf(place)];
  return stop ? cameraAt(trip!.route, stop, timeOnRoute()) : null;
}
