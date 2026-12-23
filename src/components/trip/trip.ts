// The trip between the clearing and a place in the wood (places.ts), or from
// one place to another: following a board (or Back, Forward, Esc) walks there
// instead of changing the page.
//
// The router still changes the page underneath: this module sets off when a
// navigation begins, lets the swap happen while the camera is moving, keeps
// what was on the old page in the picture until the camera has left it
// behind, and hands over to the new page at rest. Everything on the way is a
// function of where the camera is (camera.ts), and that is one smooth curve
// from wherever it is now to wherever it is to go (route.ts), so a trip can be
// turned round, or given a third place to go to, at any moment.
//
// The picture moves as transforms and opacity played by the compositor
// (planes.ts); the forest's own canvases stand still until it is over.

import { navigate } from 'astro:transitions/client';
import type { TransitionBeforePreparationEvent, TransitionBeforeSwapEvent } from 'astro:transitions/client';
import { CLEARING, placeOf, type Place } from '../forest/present/page';
import { DEPTH, nearForTheWood, notTooNear, OF_A_PLACE, onTheWayTo, SEEN_UP_TO, STRENGTH, wayTo, type Strengths } from './camera';
import { dropLeft, dropLeftOf, leftBehind, setAside } from './aside';
import { placeAt, placeNamed, PLACES, type Turn, type TripPlace } from './places';
import { chosenManner } from './manner';
import { forestPlanes, frame, pagePlanes, type Plane } from './planes';
import { aimAt, along, cameraAt, motionAt, planRoute, RESTS, type Bound, type Motion } from './route';
import { setTrip, timeOnRoute, trip, type Trip } from './underway';

/** The way is written out as this many keyframes a second; the compositor draws the frames between. */
const KEYFRAMES_PER_SECOND = 40;
const SECOND = 1000;

const root = document.documentElement;
const still = window.matchMedia('(prefers-reduced-motion: reduce)');

/** Where the forest is shown from when nothing moves. */
let at: Place = placeOf();
/** What a change of page is, when it is no trip. */
let turning: Turn | null = null;

const now = () => Number(document.timeline.currentTime ?? performance.now());
const goalOf = (path: string): Place => placeAt(path)?.name ?? CLEARING;
/** What the camera looks at in a place: on the page, or on the one left behind. */
const pageOf = (place: TripPlace) => [document.body, ...leftBehind()].map((root) => place.page(root)).find((page) => page) ?? null;

/** Everything where it lies when the camera is at home, so that it can be measured; what is played next moves it again, before anything is painted. */
function layStill() {
  for (const animation of trip?.playing ?? []) animation.cancel();
  for (const { style } of document.querySelectorAll<HTMLElement>('[data-plane]')) { style.transform = ''; style.opacity = ''; }
}

/** Have every place get ready for the next trip, whichever way it goes. */
function prepare() { if (!still.matches && !trip) for (const place of PLACES) place.prepare?.(); }

// ── Moving ─────────────────────────────────────────────────────────────────

const strengthsOf = (place: TripPlace): Strengths => ({ ...STRENGTH, ...place.strength });

/** How a plane looks `t` s into the route. */
function keyframeOf({ place, strength, transform, depth, isCovered, atRest = 1 }: Plane, t: number, { route, places }: Trip, arrived: ReadonlySet<TripPlace>): Keyframe {
  // What is part of a place goes by how near the camera is to that place; the clearing and the wood have a say from each.
  const own = place ? places.indexOf(place) : -1, about = place ? (own < 0 ? [] : [own]) : places.map((_, i) => i);
  if (!about.length) return { opacity: '0' };
  const cameras = about.map((i) => cameraAt(route, route.stops[i], t)), [camera] = cameras;
  const seen = (name: string) => about.reduce((shown, i, k) => {
    const { u } = cameras[k], isStoodFor = name === places[i].standsFor;
    const near = isStoodFor && !arrived.has(places[i]) ? 0 : route.line && !place && !isStoodFor ? nearForTheWood(u) : u;
    const { strengthFromAnother } = places[i], strengths = strengthsOf(places[i]);
    return shown * ((route.line && strengthFromAnother?.[name]) || strengths[name])(near);
  }, atRest);
  /** Straight through the wood the camera also walks past things; on the way from the clearing the strengths alone see to that. */
  const passed = () => {
    if (place) {
      const { depth, zoom } = place.target;
      const left = transform || strength ? notTooNear(camera, depth, zoom * OF_A_PLACE.whole, zoom * OF_A_PLACE.gone) : 1;
      return isCovered ? left ** 6 : left;
    }
    const up = strength && SEEN_UP_TO[strength];
    if (!up || !depth) return 1;
    // A place that keeps some of it in its picture has it as near as it is there.
    return notTooNear(camera, depth, Math.max(up, ...places.filter((any) => strengthsOf(any)[strength](1) > 0).map((any) => DEPTH[depth] / (DEPTH[any.target.depth] / any.target.zoom + DEPTH[depth] - DEPTH[any.target.depth]))));
  };
  const left = route.line ? passed() : 1;
  return {
    ...(transform && { transform: transform(camera), transformOrigin: '0 0' }),
    ...((strength || route.line) && { opacity: String(+((strength ? seen(strength) : 1) * left).toFixed(3)) }),
  };
}

/** Play (or, after the page changed under it, play on) the rest of the route from now. */
function play(t: Trip) {
  layStill();
  const { seconds } = t.route, start = now(), done = Math.min(seconds, (start - t.began) / SECOND), rest = seconds - done, { zoom } = frame();
  for (const place of PLACES) place.beforeMoving?.();
  const steps = Math.max(2, Math.round(rest * KEYFRAMES_PER_SECOND)), moments = Array.from({ length: steps + 1 }, (_, i) => done + (rest * i) / steps);
  const arrived = new Set(t.places.filter((place) => pageOf(place)));
  const planes = [...forestPlanes(zoom), ...[document.body, ...leftBehind()].flatMap((root) => pagePlanes(root, zoom))];
  t.playing = planes.map((plane) => {
    const animation = plane.el.animate(moments.map((moment) => keyframeOf(plane, moment, t, arrived)), { duration: rest * SECOND, fill: 'both', easing: 'linear' });
    // Not when the browser gets round to it: every piece on the one clock.
    animation.startTime = start;
    return animation;
  });
  t.playedFrom = done;
  t.playing[0].finished.then(() => { if (trip === t) arrive(); }, () => {});
}

/** Tells the forest (present/host.ts) that the camera sets off, or has arrived, and whether the clearing is in the picture. */
const tellForest = (what: 'depart' | 'arrive', clearing: boolean) => document.dispatchEvent(new CustomEvent(`forest:${what}`, { detail: { clearing } }));
const seesClearing = (place: Place) => placeNamed(place)?.seesClearing ?? true;

function endTrip() {
  layStill();
  setTrip(null);
  dropLeft();
  delete root.dataset.trip;
}

function arrive() {
  // The page it was for has not come yet (a slow line): wait there for it.
  if (!trip || placeOf() !== at) return;
  endTrip();
  rest();
  tellForest('arrive', seesClearing(at));
  prepare();
}

/** Nothing moves: in a place, what is still to be seen of the forest stays where the camera left it. */
function rest() {
  for (const el of document.querySelectorAll<HTMLElement>('[data-forest], [data-forest-front]')) el.dataset.at = at;
  layStill();
  const place = placeNamed(at), size = frame(), aim = place?.aim(null, 0);
  if (!place) return;
  const strengths = strengthsOf(place);
  for (const { el, strength, transform } of forestPlanes(size.zoom)) {
    const { style } = el as HTMLElement, shown = strengths[strength!](1);
    style.opacity = String(shown);
    if (shown && transform && aim) Object.assign(style, { transformOrigin: '0 0', transform: transform(onTheWayTo(place.target, aim, 1, size)) });
  }
}

// ── Setting off ────────────────────────────────────────────────────────────

/** Sets off for `goal` from wherever the camera is; `read`: how far down its page will be read. False if there is no way to go. */
function setOff(goal: Place, read: number): boolean {
  const here = placeNamed(at), to = placeNamed(goal), t = timeOnRoute(), size = frame();
  layStill();
  /** What the camera is near now, on the way or at rest, and what it is to go to. */
  const near = trip ? trip.places : here ? [here] : [], places = to && !near.includes(to) ? [...near, to] : near;
  const bounds: Bound[] = [];
  for (const place of places) {
    const stop = trip?.route.stops[trip.places.indexOf(place)], page = pageOf(place);
    // Aimed as it was, unless it is where the camera goes and its page has yet to come.
    const aim = stop && (page || place !== to) ? stop.aim : place.aim(page, read);
    if (!aim || (!trip && place === here && !page)) return false;
    bounds.push({ target: place.target, aim, before: stop ? aimAt(stop, trip!.route, t) : aim, ...(stop ? along(stop.leg, t) : { u: place === here ? 1 : 0, speed: 0 }), isGoal: place === to });
  }
  if (!bounds.length) return false;
  const from: Motion = trip ? motionAt(trip.route, t) : here ? { ...RESTS, spot: wayTo(here.target, bounds[places.indexOf(here)].aim, 1, size) } : RESTS;
  if (!trip) here?.leave?.(pageOf(here));
  at = goal;
  const next: Trip = { route: planRoute(bounds, from, !trip?.route.line, size, chosenManner()), places, began: now(), playedFrom: 0, playing: trip?.playing ?? [] };
  setTrip(next);
  root.dataset.trip = goal;
  tellForest('depart', seesClearing(goal) || next.places.some((place) => place !== to));
  play(next);
  return true;
}

// ── With the router ───────────────────────────────────────────────────────

function onDeparture(event: TransitionBeforePreparationEvent) {
  const path = event.to.pathname, goal = goalOf(path), place = placeNamed(goal), isInside = place?.isInside?.(path) ?? false;
  // Something in a place asked for while the camera is still moving: it is there now.
  if (trip && isInside) { at = placeOf(); arrive(); }
  turning = null;
  for (const any of PLACES) any.heading?.(event);
  const from = trip ? at : placeOf();
  if (from === goal && !trip) { turning = place?.turn?.(event) ?? null; return; }
  if (still.matches || isInside) return;
  // Without a way to go a trip under way is over, and the page just changes.
  if (!setOff(goal, event.navigationType === 'traverse' ? Number(history.state?.scrollY) || 0 : 0) && trip) endTrip();
}

function onSwap(event: TransitionBeforeSwapEvent) {
  if (turning) { turning.swap(event); return; }
  if (!trip) return;
  const swap = event.swap;
  event.swap = () => {
    // Pages left earlier on this trip stay in the picture with the one just left; but not the one that is gone back to.
    dropLeftOf(at);
    const hold = setAside(event.newDocument);
    // The new page comes up as the camera nears it, not by its own entrance.
    event.newDocument.documentElement.dataset.trip = at;
    swap();
    hold();
  };
}

function onSwapped() {
  if (turning) {
    const turned = turning;
    turning = null;
    turned.swapped();
    return;
  }
  if (!trip) {
    // A page change without a trip (reduced motion, a write-up opened from its address).
    if (placeOf() !== at) {
      at = placeOf();
      tellForest('depart', seesClearing(at));
      rest();
      tellForest('arrive', seesClearing(at));
    }
    return;
  }
  if (placeOf() !== at) return;
  // Now that the page is here, head for exactly where it is.
  layStill();
  trip.places.forEach((place, i) => {
    const page = place.name === at && place.page(document.body), aim = page && place.aim(page, 0), stop = trip!.route.stops[i];
    if (aim) { stop.aim = aim; stop.before = aim; }
  });
  play(trip);
}

/**
 * While the camera moves, the browser's own picture-to-picture transition
 * must not run: it would hold a photograph of the old page over the trip.
 * The router's swap is then simply done at once.
 */
const photograph = document.startViewTransition?.bind(document);
if (photograph) {
  document.startViewTransition = ((update: ViewTransitionUpdateCallback) => {
    if (!trip && !turning) return photograph(update);
    const done = Promise.resolve().then(() => (typeof update === 'function' ? update() : undefined)).then(() => undefined);
    return { updateCallbackDone: done, ready: done, finished: done, skipTransition() {}, types: new Set() };
  }) as typeof document.startViewTransition;
}

function onKey(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented || event.repeat) return;
  if (PLACES.some((place) => place.escape?.())) return;
  if (at !== CLEARING && goalOf(location.pathname) === at) navigate('/');
}

document.addEventListener('astro:before-preparation', onDeparture);
document.addEventListener('astro:before-swap', onSwap);
document.addEventListener('astro:after-swap', onSwapped);
document.addEventListener('keydown', onKey);
document.addEventListener('forest:drawn', () => { if (!trip) rest(); prepare(); });
document.addEventListener('scrollend', prepare);
window.addEventListener('resize', () => { if (!trip) rest(); });
chosenManner();
rest();
// The scene only knows the clearing by name; a place it is seen from says so.
if (at !== CLEARING && seesClearing(at)) { tellForest('depart', true); tellForest('arrive', true); }
