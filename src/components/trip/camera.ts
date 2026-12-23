// The camera of the trip: where everything in the wood is on screen on the
// way from the clearing to a place in it. Pure numbers, no DOM.
//
// The wood is flat drawings standing one behind the other, each at a depth.
// The camera looks straight ahead and walks in a straight line from the
// clearing (depth 0) until what the place is about, its target, is `zoom`
// times nearer; only the climb, up to where the page begins, comes a little
// after the walk. A drawing at depth d is then d / (d - walked) times as
// large, so what is near rushes past and what is far hardly moves.
//
// The way is told by `u`, 0 in the clearing and 1 at the place, chosen so that
// the target grows by the same factor in every step of it.
//
// Units: screen px; the depths only matter relative to each other.

import { WORK_ZOOM } from '../forest/world/work-tree';
import { clamp, smoothstep } from '../forest/world/math';

export type Point = readonly [x: number, y: number];

/** How far off each drawing stands. The Work tree's depth gives the others their scale. */
export const DEPTH = {
  far: WORK_ZOOM * 2,
  mid: WORK_ZOOM * 1.35,
  tree: WORK_ZOOM,
  /** the words, the fire and the log; a sheet, on the pages that have one */
  camp: 2.9,
  /** the live trees, the signpost and what lives there */
  clearing: 2.06,
  grass: 1.9,
} as const;
export type Depth = keyof typeof DEPTH;

/** The camera looks at the middle of the page, a little above the ground. */
const HORIZON = 0.76;

/** What the camera walks up to: how deep in the wood it stands, and how many times larger it is once there. */
export interface Target { depth: Depth; zoom: number }

/** How far the camera has walked at `u`. */
const walked = ({ depth, zoom }: Target, u: number) => DEPTH[depth] * (1 - zoom ** -u);
/** The climb: this power of the share walked. Any earlier, and the live trees' tops come into the picture, where they end. */
const CLIMB = 1.35;
/** What the camera walks past would grow without end: by this size it has long faded out. */
const LARGEST = 5;

/** Where the camera is and what it is heading for. */
export interface Camera {
  target: Target;
  u: number;
  W: number;
  H: number;
  /** a point of the target as it is seen from the clearing, and where on screen that same point is once there */
  from: Point;
  to: Point;
  /** between two places, while the camera is still (or again) on the other one's side of the clearing: how far, 0 to 1. `u` is then 0 */
  beyond?: number;
}

/** How a drawing at some depth lies on screen: every point p of it at home is at `scale` p + `shift`. */
export interface Pose { scale: number; shift: Point }

export function poseAt(camera: Camera, depth: Depth): Pose {
  const { target, u, W, H, from, to } = camera, d = DEPTH[depth], z = walked(target, u), whole = walked(target, 1);
  const left = Math.max(d / Math.max(LARGEST, target.zoom), d - z), scale = d / left, eye: Point = [W / 2, H * HORIZON];
  const along = (axis: 0 | 1) => {
    // The straight line that brings the target's point from `from` to `to`.
    const sideways = (to[axis] - eye[axis] - target.zoom * (from[axis] - eye[axis])) * (z / whole) ** (axis ? CLIMB : 1) * (DEPTH[target.depth] - whole);
    return eye[axis] * (1 - scale) + sideways / left;
  };
  return { scale, shift: [along(0), along(1)] };
}

/** How strong a drawing is at each point of the way, 0 to 1. */
export type Strengths = Record<string, (u: number) => number>;

/** What passes the camera thins out as it does. A place says what is different on the way to it, and adds what is its own (places.ts). */
export const STRENGTH = {
  far: () => 1,
  mid: () => 1,
  /** the Work tree as the clearing shows it */
  farTree: () => 1,
  words: (u: number) => 1 - smoothstep(0, 0.17, u),
  camp: (u: number) => 1 - smoothstep(0.24, 0.46, u),
  clearing: (u: number) => 1 - smoothstep(0.16, 0.36, u),
  grass: (u: number) => 1 - smoothstep(0.12, 0.3, u),
  air: (u: number) => 1 - smoothstep(0, 0.15, u) + smoothstep(0.88, 1, u),
  signpost: (u: number) => 1 - smoothstep(0.14, 0.34, u),
  /** the small boards in the corner of a place's page */
  corner: (u: number) => smoothstep(0.75, 1, u),
} satisfies Strengths;

/**
 * One leg of the way: from where the camera is, at the speed it has, to a
 * standstill at the other end. The clearing is 0, the place ahead 1, and on a
 * trip between two places the one it comes from is -1.
 */
export interface Leg { from: number; speed: number; to: number; seconds: number }

/** Out to a place, and the same way back a little quicker, s. */
const SECONDS_OUT = 2.05;
const SECONDS_BACK = 1.65;
/** Turned round half way, the rest takes this long at least. */
const SECONDS_LEAST = 0.55;
/** A part of the way takes its share to this power; from place to place, twice as far, is quicker for its length. */
const PART_OF_WAY = 0.5;
const PLACE_TO_PLACE = 0.4;
/** A leg begun at speed is short enough that the camera need not brake hard, nor run past the end. */
const STOPPING = 2.2;

export function planLeg(from: number, speed: number, to: number): Leg {
  const way = to - from, long = Math.abs(way), whole = to === 0 ? SECONDS_BACK : SECONDS_OUT;
  let seconds = Math.max(SECONDS_LEAST, whole * long ** (long > 1 ? PLACE_TO_PLACE : PART_OF_WAY));
  if (speed * way > 0) seconds = Math.min(seconds, (STOPPING * way) / speed);
  return { from, speed, to, seconds };
}

/** Where the camera is `t` s into a leg, and how fast it goes: a quintic, so it sets off and stops softly. */
export function along(leg: Leg, t: number): { s: number; speed: number } {
  const { from, speed, to, seconds: T } = leg, r = clamp(t / T, 0, 1), way = to - from, v = speed * T;
  const r2 = r * r, r3 = r2 * r;
  const s = from + way * r3 * (10 - 15 * r + 6 * r2) + v * (r - 6 * r3 + 8 * r3 * r - 3 * r3 * r2);
  const slope = way * 30 * r2 * (1 - r) * (1 - r) + v * (1 - 18 * r2 + 32 * r3 - 15 * r2 * r2);
  // Never past the clearing, unless the way leads through it.
  return { s: clamp(s, from < 0 || to < 0 ? -1 : 0, from > 0 || to > 0 ? 1 : 0), speed: slope / T };
}
