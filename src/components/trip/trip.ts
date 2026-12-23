// The trip between the clearing and a place in the wood (places.ts), or from
// one place to another: following a board (or Back, Forward, Esc) walks there
// instead of changing the page.
//
// The router still changes the page underneath: this module sets off when a
// navigation begins, lets the swap happen while the camera is moving, keeps
// what was on the old page in the picture until the camera has left it
// behind, and hands over to the new page at rest. Everything on the way is a
// function of where the camera is (camera.ts), so a trip can be turned round
// at any moment: the next leg starts from the place and the speed of the last.
//
// Where the camera is, is one number: 0 in the clearing, 1 at the place ahead.
// From one place to another the way leads back through the clearing, and the
// one it comes from is at -1.
//
// The picture moves as transforms and opacity played by the compositor
// (planes.ts); the forest's own canvases stand still until it is over.

import { navigate } from 'astro:transitions/client';
import type { TransitionBeforePreparationEvent, TransitionBeforeSwapEvent } from 'astro:transitions/client';
import { CLEARING, placeOf, type Place } from '../forest/present/page';
import { along, planLeg, STRENGTH, type Camera, type Leg, type Strengths } from './camera';
import { dropLeft, leftBehind, setAside } from './aside';
import { placeAt, placeNamed, PLACES, type Aim, type Turn, type TripPlace } from './places';
import { forestPlanes, frame, pagePlanes, type Frame, type Plane } from './planes';

/** The way is written out as this many keyframes a second; the compositor draws the frames between. */
const KEYFRAMES_PER_SECOND = 40;
const SECOND = 1000;

const root = document.documentElement;
const still = window.matchMedia('(prefers-reduced-motion: reduce)');

/** An end of the way: a place, and where the camera has to go for it. */
interface End {
  place: TripPlace;
  aim: Aim;
  /** the aim the leg set off with: a new one is taken up on the way */
  before: Aim;
}
interface Trip {
  leg: Leg;
  /** when the leg began, on the animations' clock, ms */
  began: number;
  /** the place at 1, and the one at -1 if it goes between two */
  ahead: End;
  behind: End | null;
  playing: Animation[];
}
let trip: Trip | null = null;
/** Where the forest is shown from when nothing moves. */
let at: Place = placeOf();
/** What a change of page is, when it is no trip. */
let turning: Turn | null = null;

const now = () => Number(document.timeline.currentTime ?? performance.now());
const goalOf = (path: string): Place => placeAt(path)?.name ?? CLEARING;
/** What the camera looks at in a place: on the page, or on the one left behind. */
const pageOf = (place: TripPlace) => { const left = leftBehind(); return place.page(document.body) ?? (left && place.page(left)); };

/** Part way from one aim to another. */
function between(a: Aim, b: Aim, share: number): Aim {
  const mix = (p: readonly [number, number], q: readonly [number, number]) => [p[0] + (q[0] - p[0]) * share, p[1] + (q[1] - p[1]) * share] as const;
  return { from: mix(a.from, b.from), to: mix(a.to, b.to) };
}
/** What an end is aimed at now, on the way or not. */
const aimNow = ({ before, aim }: End) => (trip ? between(before, aim, Math.min(1, (now() - trip.began) / SECOND / trip.leg.seconds)) : aim);

/** Everything where it lies when the camera is at home, so that it can be measured; what is played next moves it again, before anything is painted. */
function layStill() {
  for (const animation of trip?.playing ?? []) animation.cancel();
  for (const { style } of document.querySelectorAll<HTMLElement>('[data-plane]')) { style.transform = ''; style.opacity = ''; }
}

/** Have every place get ready for the next trip, whichever way it goes. */
function prepare() { if (!still.matches && !trip) for (const place of PLACES) place.prepare?.(); }

// ── Moving ─────────────────────────────────────────────────────────────────

/** Where the camera is at some moment: `s` along the way, and what it is headed for at either end. */
interface Moment { s: number; ahead: Aim; behind: Aim | null }

/** How a plane looks at a moment. */
function keyframeOf({ place, strength, transform, atRest = 1 }: Plane, moment: Moment, { ahead, behind }: Trip, { W, H }: Frame, arrived: ReadonlySet<TripPlace>): Keyframe {
  // What is part of a place is seen on the way to it, and lies as it would from the clearing beyond that.
  const isBehind = place ? place === behind?.place : moment.s < 0, end = isBehind && behind ? behind.place : ahead.place;
  if (place && place !== end) return { opacity: '0' };
  const way = place ? (isBehind ? -moment.s : moment.s) : Math.abs(moment.s), u = Math.max(0, way);
  const camera: Camera = { ...(isBehind && moment.behind ? moment.behind : moment.ahead), target: end.target, u, W, H, beyond: Math.max(0, -way) };
  const waits = strength === end.standsFor && !arrived.has(end), strengths: Strengths = { ...STRENGTH, ...end.strength };
  return {
    ...(transform && { transform: transform(camera), transformOrigin: '0 0' }),
    ...(strength && { opacity: String(+(atRest * strengths[strength](waits ? 0 : u)).toFixed(3)) }),
  };
}

/** Play (or, after the page changed under it, play on) the rest of the leg from now. */
function play(t: Trip) {
  layStill();
  const size = frame(), start = now(), done = (start - t.began) / SECOND, rest = Math.max(0, t.leg.seconds - done), left = leftBehind();
  for (const place of PLACES) place.beforeMoving?.();
  const steps = Math.max(2, Math.round(rest * KEYFRAMES_PER_SECOND));
  const moments = Array.from({ length: steps + 1 }, (_, i): Moment => {
    const share = Math.min(1, (done + (rest * i) / steps) / t.leg.seconds), aim = (end: End) => between(end.before, end.aim, share);
    return { s: along(t.leg, share * t.leg.seconds).s, ahead: aim(t.ahead), behind: t.behind && aim(t.behind) };
  });
  const arrived = new Set([t.ahead, t.behind].flatMap((end) => (end && pageOf(end.place) ? [end.place] : [])));
  const planes = [...forestPlanes(size.zoom), ...pagePlanes(document.body, size.zoom), ...(left ? pagePlanes(left, size.zoom) : [])];
  t.playing = planes.map((plane) => {
    const animation = plane.el.animate(moments.map((moment) => keyframeOf(plane, moment, t, size, arrived)), { duration: rest * SECOND, fill: 'both', easing: 'linear' });
    // Not when the browser gets round to it: every piece on the one clock.
    animation.startTime = start;
    return animation;
  });
  t.playing[0].finished.then(() => { if (trip === t) arrive(); }, () => {});
}

/** Tells the forest (present/host.ts) that the camera sets off, or has arrived, and whether the clearing is in the picture. */
const tellForest = (what: 'depart' | 'arrive', clearing: boolean) => document.dispatchEvent(new CustomEvent(`forest:${what}`, { detail: { clearing } }));
const seesClearing = (place: Place) => placeNamed(place)?.seesClearing ?? true;

function endTrip() {
  layStill();
  trip = null;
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
  const strengths: Strengths = { ...STRENGTH, ...place.strength };
  for (const { el, strength, transform } of forestPlanes(size.zoom)) {
    const { style } = el as HTMLElement, shown = strengths[strength!](1);
    style.opacity = String(shown);
    if (shown && transform && aim) Object.assign(style, { transformOrigin: '0 0', transform: transform({ ...aim, target: place.target, u: 1, W: size.W, H: size.H }) });
  }
}

// ── Setting off ────────────────────────────────────────────────────────────

/** Sets off for `goal` from wherever the camera is; `read`: how far down its page will be read. False if there is no way to go. */
function setOff(goal: Place, read: number): boolean {
  const known = (place: TripPlace | null) => (trip ? [trip.ahead, trip.behind].find((end) => end?.place === place) : undefined) ?? null;
  /** An end of the way: aimed as it was, unless it is where the camera goes and its page has yet to come. */
  const endAt = (place: TripPlace): End | null => {
    const end = known(place), page = pageOf(place), aim = end && (page || place !== to) ? end.aim : place.aim(page, read);
    return aim && { place, aim, before: end ? aimNow(end) : aim };
  };
  const here = placeNamed(at), to = placeNamed(goal);
  let { s, speed } = trip ? along(trip.leg, (now() - trip.began) / SECOND) : { s: here ? 1 : 0, speed: 0 };
  layStill();
  let ahead = trip ? endAt(trip.ahead.place) : here && pageOf(here) && endAt(here), behind = trip?.behind ? endAt(trip.behind.place) : null, end = 0;
  if (!ahead && s) return false;
  if (to && to === behind?.place) end = -1;
  else if (to) {
    if (to !== ahead?.place) {
      // Another place: the one it is nearer to is now behind, and the way leads through the clearing.
      if (s > 0) { behind = ahead; s = -s; speed = -speed; }
      else if (!s) behind = null;
      ahead = endAt(to);
    }
    end = 1;
  }
  if (!ahead) return false;
  const leaves = !trip && here;
  if (leaves) leaves.leave?.(pageOf(leaves));
  at = goal;
  trip = { leg: planLeg(s, speed, end), began: now(), ahead, behind, playing: trip?.playing ?? [] };
  root.dataset.trip = goal;
  tellForest('depart', seesClearing(goal) || s * end < 0);
  play(trip);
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
    // Only the page just left goes on; what an earlier leg left behind is on the new page again.
    dropLeft();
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
  for (const end of [trip.ahead, trip.behind]) {
    const page = end?.place.name === at && end.place.page(document.body), aim = page && end.place.aim(page, 0);
    if (aim) { end.aim = aim; end.before = aim; }
  }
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
rest();
// The scene only knows the clearing by name; a place it is seen from says so.
if (at !== CLEARING && seesClearing(at)) { tellForest('depart', true); tellForest('arrive', true); }
