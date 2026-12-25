// The way of the camera, from wherever it is to any place, or home. Pure
// numbers, no DOM. Two things go on at once:
//
//   where the camera is. From the clearing to a place, and home again, it goes
//   the way that camera.ts gives (wayTo). From anywhere else to anywhere, it
//   goes there in one line through the wood, begun and ended softly. How far
//   that line eases back on the way, if at all, is manner.ts's to say.
//
//   how near it is to each place: 1 there, 0 when it is gone from there. All
//   that a place does (the book opening, the words) goes by its own nearness.
//   What is left is put away quickly, what is ahead comes out late.
//
// No pair of places is known here. At any moment there can be a new goal: the
// camera goes on from where it is, as fast as it was going, and so does every
// nearness.

import { clamp, lerp, smoothstep } from '../forest/world/math';
import type { Manner } from './manner';
import { arc, soft, softSlope, spent, spentSlope } from './soft';
import { DEPTH, LARGEST, wayTo, type Aim, type Camera, type Spot, type Target, type View } from './camera';

/** The going of one nearness from `from` to `to`, begun `starts` s into the route at `speed` a second. */
export interface Leg { from: number; speed: number; to: number; starts: number; seconds: number }

/** From the clearing out to a place, and the same way back a little quicker, s. */
const SECONDS_OUT = 2.05;
const SECONDS_BACK = 1.65;
/** Turned round half way, the rest takes this long at least, and a part of the way its share to this power. */
const SECONDS_LEAST = 0.55;
const PART_OF_WAY = 0.5;
/** Begun at speed, a movement is short enough that the camera need not brake hard, nor run past the end. */
const STOPPING = 2.2;

/** Given a new goal on the way, a line takes at least so long, s. */
const SECONDS_LINE_LEAST = 1.1;

function planLeg(from: number, speed: number, to: number, pace = 1): Leg {
  const way = to - from;
  let seconds = pace * Math.max(SECONDS_LEAST, (to ? SECONDS_OUT : SECONDS_BACK) * Math.abs(way) ** PART_OF_WAY);
  if (speed * way > 0) seconds = Math.min(seconds, (STOPPING * way) / speed);
  return { from, speed, to, starts: 0, seconds };
}

/** How near `t` s into the route, and how fast that changes. */
export function along({ from, speed, to, starts, seconds }: Leg, t: number): { u: number; speed: number } {
  const r = clamp((t - starts) / seconds, 0, 1), way = to - from, v = speed * seconds;
  const u = from + way * soft(r) + v * spent(r), slope = (way * softSlope(r) + v * spentSlope(r)) / seconds;
  if (to < from || u >= from) return { u: Math.max(0, u), speed: slope };
  // Turned back to a place while still leaving it: it goes on a little first, ever less, and never beyond 0.
  const less = Math.exp((u - from) / from);
  return { u: from * less, speed: slope * less };
}

/** A place that has to do with the route: what the camera sees there, and how its nearness goes. */
export interface Stop {
  target: Target;
  aim: Aim;
  /** the aim it was headed for before this route: the new one is taken up on the way */
  before: Aim;
  leg: Leg;
}
/** How many times as long as usual the way to a place, and the way back from it, take. */
export interface Pace { there: number; home: number }
const USUAL: Pace = { there: 1, home: 1 };
/** What is known of a stop when a route is planned. */
export interface Bound { target: Target; aim: Aim; before: Aim; u: number; speed: number; isGoal: boolean; pace?: Pace }

export interface Size { W: number; H: number }
/** Where the camera is and where it is going, a second. */
export interface Motion { spot: Spot; speed: Spot }
/** To a stop, or home (null), from a motion; eased back half way by `back`, a share of the way to the clearing. */
interface Line { from: Motion; to: Stop | null; back: number }
/** `line`: null on the way between the clearing and the one stop there is. */
export interface Route { stops: Stop[]; line: Line | null; seconds: number; size: Size }

const AXES = ['x', 'y', 'z'] as const;
const HOME: Spot = { x: 0, y: 0, z: 0 };
export const RESTS: Motion = { spot: HOME, speed: HOME };
const map = (each: (axis: 'x' | 'y' | 'z') => number): Spot => ({ x: each('x'), y: each('y'), z: each('z') });
const spotOf = (stop: Stop | null, size: Size) => (stop ? wayTo(stop.target, stop.aim, 1, size) : HOME);

/** A line before it eases back. Still going away from where it is to go, it goes on a little first, ever less, and never out of the wood. */
function straightOn({ spot, speed }: Motion, to: Spot, seconds: number, r: number): Spot {
  const { x, y, z } = map((axis) => lerp(spot[axis], to[axis], soft(r)) + speed[axis] * seconds * spent(r)), nearer = Math.min(spot.z, to.z);
  return { x, y, z: z < nearer && nearer > 0 ? nearer * Math.exp((z - nearer) / nearer) : z };
}

const SAMPLES = 50;
/** The share of the way to the clearing that a line is to ease back half way, so that nowhere it is further back than `least`; 0 if it does without. */
function easeTo(least: number, from: Motion, to: Spot, seconds: number): number {
  const room = Array.from({ length: SAMPLES - 1 }, (_, i) => (i + 1) / SAMPLES).map((r) => (1 - least / straightOn(from, to, seconds, r).z) / arc(r));
  return clamp(Math.min(...room), 0, 1);
}

/**
 * From how near the camera is to each place, and how fast that changes, to the
 * goal; without one, home. `now`: where it is; `isOnWay`: on the way between
 * the clearing and a place (or at either end of it), not on a line. `manner`
 * is only about lines.
 */
export function planRoute(bounds: readonly Bound[], now: Motion, isOnWay: boolean, size: Size, manner: Manner): Route {
  if (isOnWay && bounds.length === 1) {
    const [{ isGoal, target, aim, before, u, speed, pace = USUAL }] = bounds, leg = isGoal ? planLeg(u, speed, 1, pace.there) : planLeg(u, speed, 0, pace.home);
    return { stops: [{ target, aim, before, leg }], line: null, seconds: leg.seconds, size };
  }
  const goal = bounds.find(({ isGoal }) => isGoal), to = goal ? wayTo(goal.target, goal.aim, 1, size) : HOME;
  const way = map((axis) => to[axis] - now.spot[axis]), inWindows = (a: Spot, b: Spot) => (a.x * b.x) / size.W ** 2 + (a.y * b.y) / size.H ** 2 + a.z * b.z;
  let seconds = goal ? Math.max(SECONDS_LINE_LEAST, manner.seconds * (goal.pace ?? USUAL).there * (1 - goal.u) ** PART_OF_WAY) : SECONDS_BACK;
  const towards = inWindows(now.speed, way);
  if (towards > 0) seconds = Math.min(seconds, Math.max(SECONDS_LEAST, (STOPPING * inWindows(way, way)) / towards));
  const stops = bounds.map(({ isGoal, target, aim, u, speed, pace = USUAL }): Stop => {
    const starts = isGoal && !u ? manner.comesAfter * seconds : 0;
    return { target, aim, before: aim, leg: isGoal ? { from: u, speed, to: 1, starts, seconds: seconds - starts } : planLeg(u, speed, 0, manner.putAway * pace.home) };
  });
  const least = goal ? manner.easesBackTo({
    windows: Math.hypot(way.x / size.W, way.y / size.H), middle: (now.spot.z + to.z) / 2,
    depth: Math.max(...bounds.map(({ target }) => DEPTH[target.depth])), seconds,
  }) : 0;
  return { stops, line: { from: now, to: stops.find((_, i) => bounds[i].isGoal) ?? null, back: goal ? easeTo(Math.max(0, least), now, to, seconds) : 0 }, seconds, size };
}

const mix = (a: Aim, b: Aim, share: number): Aim => {
  const point = (p: Aim['from'], q: Aim['from']) => [lerp(p[0], q[0], share), lerp(p[1], q[1], share)] as const;
  return { from: point(a.from, b.from), to: point(a.to, b.to) };
};
/** What a stop is aimed at `t` s into the route. */
export const aimAt = ({ before, aim }: Stop, { seconds }: Route, t: number) => (before === aim ? aim : mix(before, aim, smoothstep(0, seconds, t)));

function spotAt(route: Route, t: number): Spot {
  const { line, stops: [stop], seconds, size } = route;
  if (!line) return wayTo(stop.target, aimAt(stop, route, t), along(stop.leg, t).u, size);
  const r = clamp(t / seconds, 0, 1), spot = straightOn(line.from, spotOf(line.to, size), seconds, r);
  // Back towards the clearing: from anywhere on that way the wood fills the window, if it did before.
  return map((axis) => spot[axis] * (1 - line.back * arc(r)));
}

const MOMENT = 1e-4;
/** Where the camera is `t` s into the route, and how fast it goes. */
export function motionAt(route: Route, t: number): Motion {
  const before = Math.max(0, t - MOMENT), after = Math.min(route.seconds, t + MOMENT), a = spotAt(route, before), b = spotAt(route, after);
  return { spot: spotAt(route, t), speed: map((axis) => (b[axis] - a[axis]) / Math.max(MOMENT, after - before)) };
}

/** Straight past a place, its things may grow this much larger than they are there; camera.ts has them gone by then. */
const PAST = 2;
/** What the camera sees `t` s into the route. */
export function viewAt(route: Route, t: number): View {
  const nearest = Math.max(LARGEST, ...route.stops.map(({ target }) => target.zoom));
  return { ...spotAt(route, t), ...route.size, largest: route.line ? nearest * PAST : nearest };
}

/** The same, as one of its places needs it. */
export function cameraAt(route: Route, stop: Stop, t: number): Camera {
  return { ...viewAt(route, t), u: Math.min(1, along(stop.leg, t).u), there: wayTo(stop.target, aimAt(stop, route, t), 1, route.size) };
}
