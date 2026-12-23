// How strong each thing is while the camera moves, and with that how a plane
// looks at any moment of a route: its transform and its opacity.
//
// How strong a thing is goes by how near the camera is to each place that has
// to do with the route. On a line from one place to another (route.ts) there
// is more to it: the wood carries the middle of the way, and the camera also
// walks through and past things, which thin out before they fill the window.

import { DEPTH, nearForTheWood, notTooNear, OF_A_PLACE, SEEN_UP_TO, STRENGTH, type Depth, type Spot, type Strengths } from './camera';
import type { TripPlace } from './places';
import type { Plane } from './planes';
import { along, cameraAt } from './route';
import type { Trip } from './underway';

export const strengthsOf = (place: TripPlace): Strengths => ({ ...STRENGTH, ...place.strength });

/** What is covered by something faint is fainter still: this power of it. */
const COVERED = 6;

/** How much a place, at nearness `u`, lets be seen of what goes by `strength`; `isOwn`: a thing of that place, not of the wood. */
function letsBeSeen(place: TripPlace, strength: string, u: number, { isOwn, isOnLine, isArrived }: { isOwn: boolean; isOnLine: boolean; isArrived: boolean }): number {
  const isStoodFor = place.standsFor === strength;
  // Its page takes the part of this one, but is not here yet.
  if (isStoodFor && !isArrived) return strengthsOf(place)[strength](0);
  if (!isOnLine) return strengthsOf(place)[strength](u);
  const goesBy = place.strengthFromAnother?.[strength] ?? strengthsOf(place)[strength];
  return goesBy(isOwn || isStoodFor ? u : nearForTheWood(u));
}

/** How many times its size at home a drawing at `depth` has for a camera at the place. */
function sizeSeenFrom({ target: { depth: at, zoom } }: TripPlace, depth: Depth): number {
  const left = DEPTH[at] / zoom;
  return DEPTH[depth] / (left + DEPTH[depth] - DEPTH[at]);
}

/** How much is left of a plane that the camera is about to walk through or past. */
function notPassed({ place, strength, transform, depth, isCovered }: Plane, camera: Spot, places: readonly TripPlace[]): number {
  if (place) {
    if (!transform && !strength) return 1;
    const { depth, zoom } = place.target, left = notTooNear(camera, depth, zoom * OF_A_PLACE.whole, zoom * OF_A_PLACE.gone);
    return isCovered ? left ** COVERED : left;
  }
  const most = strength && SEEN_UP_TO[strength];
  if (!most || !depth) return 1;
  // A place that keeps some of it in its picture has it as near as it is there.
  const kept = places.filter((any) => strengthsOf(any)[strength](1) > 0).map((any) => sizeSeenFrom(any, depth));
  return notTooNear(camera, depth, Math.max(most, ...kept));
}

/** How a plane looks `t` s into the route; `arrived`: the places whose page is in the picture. */
export function keyframeOf(plane: Plane, t: number, { route, places }: Trip, arrived: ReadonlySet<TripPlace>): Keyframe {
  const { place, strength, transform, atRest = 1 } = plane, isOnLine = route.line !== null;
  // What is part of a place goes by how near the camera is to that place; the clearing and the wood have a say from each.
  const about = place ? places.filter((any) => any === place) : places;
  if (!about.length) return { opacity: '0' };
  const stopOf = (any: TripPlace) => route.stops[places.indexOf(any)], camera = cameraAt(route, stopOf(about[0]), t);
  const seen = (name: string) => about.reduce((shown, any) => {
    const u = Math.min(1, along(stopOf(any).leg, t).u);
    return shown * letsBeSeen(any, name, u, { isOwn: place !== null, isOnLine, isArrived: arrived.has(any) });
  }, atRest);
  const opacity = (strength ? seen(strength) : 1) * (isOnLine ? notPassed(plane, camera, places) : 1);
  return {
    ...(transform && { transform: transform(camera), transformOrigin: '0 0' }),
    ...((strength || isOnLine) && { opacity: String(+opacity.toFixed(3)) }),
  };
}
