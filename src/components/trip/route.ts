// The way of the camera, from wherever it is to any place, or home. Pure
// numbers, no DOM, and one rule for all of them:
//
//   From the clearing to each place leads a way of its own (camera.ts), told
//   by how near the camera is to that place: 0 in the clearing, 1 there. The
//   camera is at the SUM of these ways, each as far along as it is near.
//
// To go somewhere, that place's nearness goes softly to 1 and all others go
// softly to 0. Home to a place is then simply that place's way. From one place
// to another the second begins before the first is over, so the camera draws
// back only part of the way to the clearing, is carried across meanwhile, and
// goes in again: one curve, without a corner or a stop. How early the second
// begins, and with it how far the camera draws back, follows from how far
// apart the two are (backTo).
//
// Being a sum, it can be given a new goal at any moment: every nearness goes
// on from where it is at the speed it has. And what no single way shows (the
// edge of a drawing), no sum of them does.

import { clamp, lerp, smoothstep } from '../forest/world/math';
import { LARGEST, wayTo, type Aim, type Camera, type Spot, type Target, type View } from './camera';

/** The going of one nearness from `from` to `to`, begun `starts` s into the route at `speed` a second. */
export interface Leg { from: number; speed: number; to: number; starts: number; seconds: number }

/** Out to a place, and the same way back a little quicker, s. */
const SECONDS_OUT = 2.05;
const SECONDS_BACK = 1.65;
/** From place to place either is part of one movement, and quicker. */
const BETWEEN = 0.76;
/** Turned round half way, the rest takes this long at least, and a part of the way its share to this power. */
const SECONDS_LEAST = 0.55;
const PART_OF_WAY = 0.5;
/** A leg begun at speed is short enough that the camera need not brake hard, nor run past the end. */
const STOPPING = 2.2;

function planLeg(from: number, speed: number, to: number, pace = 1): Leg {
  const way = to - from;
  let seconds = pace * Math.max(SECONDS_LEAST, (to ? SECONDS_OUT : SECONDS_BACK) * Math.abs(way) ** PART_OF_WAY);
  if (speed * way > 0) seconds = Math.min(seconds, (STOPPING * way) / speed);
  return { from, speed, to, starts: 0, seconds };
}

/** How near `t` s into the route, and how fast that changes: a quintic, so it sets off and stops softly. */
export function along(leg: Leg, t: number): { u: number; speed: number } {
  const { from, speed, to, starts, seconds: T } = leg, r = clamp((t - starts) / T, 0, 1), way = to - from, v = speed * T;
  const r2 = r * r, r3 = r2 * r;
  const u = from + way * r3 * (10 - 15 * r + 6 * r2) + v * (r - 6 * r3 + 8 * r3 * r - 3 * r3 * r2);
  const slope = way * 30 * r2 * (1 - r) * (1 - r) + v * (1 - 18 * r2 + 32 * r3 - 15 * r2 * r2);
  if (to < from || u >= from) return { u: Math.max(0, u), speed: slope / T };
  // Turned back to a place while still leaving it: the camera goes on a little first, ever less, and never beyond the clearing.
  const soft = Math.exp((u - from) / from);
  return { u: from * soft, speed: (slope / T) * soft };
}

/** A place on the route: what the camera sees there, and how its nearness goes. */
export interface Stop {
  target: Target;
  aim: Aim;
  /** the aim it was headed for before this route: the new one is taken up on the way */
  before: Aim;
  leg: Leg;
}
/** What is known of a stop when a route is planned. */
export interface Bound { target: Target; aim: Aim; before: Aim; u: number; speed: number; isGoal: boolean }

export interface Size { W: number; H: number }
export interface Route { stops: Stop[]; seconds: number; size: Size }

// ── How far back ───────────────────────────────────────────────────────────

/** Between two places one window apart the camera draws back about this share of the way to the clearing; more the further apart they are, but never all of it. */
const BACK = 0.3;
/** However close they are, it steps back as if they were this far apart: any less, and it would waver between the two. */
const APART_LEAST = 0.8;

/** How far into the wood the camera still is where it has drawn back furthest between two spots. */
export function backTo(a: Spot, b: Spot, { W, H }: Size): number {
  // In windows, to the side and up; into the wood, in the depths the wood is measured in.
  const apart = Math.hypot((a.x - b.x) / W, (a.y - b.y) / H, a.z - b.z);
  return Math.min(a.z, b.z) / (1 + BACK * Math.max(APART_LEAST, apart));
}

const between = (a: number, b: number, isBefore: (t: number) => boolean) => {
  let low = a, high = b;
  for (let i = 0; i < 30; i++) { const mid = (low + high) / 2; if (isBefore(mid)) low = mid; else high = mid; }
  return (low + high) / 2;
};

/** When the way to the goal begins, so that, where the camera goes from leaving to arriving, it is as far back as it should be. */
function startOf(goal: Stop, leaving: readonly Stop[], size: Size): number {
  const walked = (stop: Stop, t: number) => wayTo(stop.target, stop.aim, along(stop.leg, t).u, size).z;
  const there = (stop: Stop) => wayTo(stop.target, stop.aim, 1, size);
  const over = Math.max(...leaving.map(({ leg }) => leg.seconds));
  const nearest = leaving.reduce((a, b) => (walked(a, 0) >= walked(b, 0) ? a : b));
  const least = backTo(there(nearest), there(goal), size);
  const left = (t: number) => leaving.reduce((sum, stop) => sum + walked(stop, t), 0);
  const isTooEarly = (starts: number) => {
    const begun = { ...goal, leg: { ...goal.leg, starts } };
    const crossing = between(0, starts + goal.leg.seconds, (t) => left(t) > walked(begun, t));
    return left(crossing) + walked(begun, crossing) > least;
  };
  return isTooEarly(0) ? between(0, over, isTooEarly) : 0;
}

// ── The route ──────────────────────────────────────────────────────────────

/** From how near the camera is to each place, and how fast that changes, to the goal; without one, home. */
export function planRoute(bounds: readonly Bound[], size: Size): Route {
  const isBetween = bounds.some(({ isGoal }) => isGoal) && bounds.length > 1;
  const planned = bounds.map(({ isGoal, target, aim, before, u, speed }) => ({ isGoal, stop: { target, aim, before, leg: planLeg(u, speed, isGoal ? 1 : 0, isBetween ? BETWEEN : 1) } }));
  const goal = planned.find(({ isGoal }) => isGoal)?.stop, stops = planned.map(({ stop }) => stop);
  // One that is still near, or coming nearer, is simply gone on to.
  if (goal && isBetween && !goal.leg.from) goal.leg.starts = startOf(goal, stops.filter((stop) => stop !== goal), size);
  return { stops, seconds: Math.max(...stops.map(({ leg }) => leg.starts + leg.seconds)), size };
}

const mix = (a: Aim, b: Aim, share: number): Aim => {
  const point = (p: Aim['from'], q: Aim['from']) => [lerp(p[0], q[0], share), lerp(p[1], q[1], share)] as const;
  return { from: point(a.from, b.from), to: point(a.to, b.to) };
};
/** What a stop is aimed at `t` s into the route. */
export const aimAt = ({ before, aim }: Stop, { seconds }: Route, t: number) => (before === aim ? aim : mix(before, aim, smoothstep(0, seconds, t)));

/** What the camera sees `t` s into the route. */
export function viewAt(route: Route, t: number): View {
  const { stops, size } = route, view = { x: 0, y: 0, z: 0, W: size.W, H: size.H, largest: Math.max(LARGEST, ...stops.map(({ target }) => target.zoom)) };
  for (const stop of stops) {
    const { x, y, z } = wayTo(stop.target, aimAt(stop, route, t), along(stop.leg, t).u, size);
    view.x += x; view.y += y; view.z += z;
  }
  return view;
}

/** The same, as one of its places needs it. */
export function cameraAt(route: Route, stop: Stop, t: number): Camera {
  return { ...viewAt(route, t), u: Math.min(1, along(stop.leg, t).u), there: wayTo(stop.target, aimAt(stop, route, t), 1, route.size) };
}
