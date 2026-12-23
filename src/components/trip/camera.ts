// The camera of the trip: where everything in the wood is on screen on the
// way from the clearing to the Work tree. Pure numbers, no DOM.
//
// The wood is flat drawings standing one behind the other, each at a depth.
// The camera looks straight ahead and walks in a straight line from the
// clearing (depth 0) until the Work tree, WORK_ZOOM times nearer, fills the
// page; only the climb, up to where the page begins, comes a little after the
// walk. A drawing at depth d is then d / (d - walked) times as large, so what
// is near rushes past and what is far hardly moves.
//
// The way is told by `u`, 0 in the clearing and 1 at the tree, chosen so that
// the tree grows by the same factor in every step of it.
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

/** How far the camera has walked at `u`. */
const walked = (u: number) => WORK_ZOOM * (1 - WORK_ZOOM ** -u);
/** How far it walks in all. */
const WHOLE_WAY = walked(1);
/** The climb: this power of the share walked. Any earlier, and the live trees' tops come into the picture, where they end. */
const CLIMB = 1.35;
/** What the camera walks past would grow without end: by this size it has long faded out. */
const LARGEST = 5;

/** Where the camera is and what it is heading for. */
export interface Camera {
  u: number;
  W: number;
  H: number;
  /** a point of the Work tree as it stands in the clearing, and where that same point is once at the tree */
  from: Point;
  to: Point;
}

/** How a drawing at some depth lies on screen: every point p of it at home is at `scale` p + `shift`. */
export interface Pose { scale: number; shift: Point }

export function poseAt(camera: Camera, depth: Depth): Pose {
  const { u, W, H, from, to } = camera, d = DEPTH[depth], z = walked(u);
  const left = Math.max(d / LARGEST, d - z), scale = d / left, eye: Point = [W / 2, H * HORIZON];
  const along = (axis: 0 | 1) => {
    // The straight line that brings the tree's point from `from` to `to`.
    const sideways = (to[axis] - eye[axis] - WORK_ZOOM * (from[axis] - eye[axis])) * (z / WHOLE_WAY) ** (axis ? CLIMB : 1) * (WORK_ZOOM - WHOLE_WAY);
    return eye[axis] * (1 - scale) + sideways / left;
  };
  return { scale, shift: [along(0), along(1)] };
}

/** How strong each drawing is on the way: what passes the camera thins out as it does, and the tree's own things come out of the dark as you near them. */
export const STRENGTH = {
  far: (u: number) => 1 - 0.45 * smoothstep(0.25, 1, u),
  mid: (u: number) => 1 - 0.66 * smoothstep(0.2, 1, u),
  /** the tree seen from afar gives way to the one you can read, once that is there */
  farTree: (u: number) => 1 - smoothstep(0.4, 0.6, u),
  words: (u: number) => 1 - smoothstep(0, 0.17, u),
  camp: (u: number) => 1 - smoothstep(0.24, 0.46, u),
  clearing: (u: number) => 1 - smoothstep(0.16, 0.36, u),
  grass: (u: number) => 1 - smoothstep(0.12, 0.3, u),
  air: (u: number) => 1 - smoothstep(0, 0.15, u) + smoothstep(0.88, 1, u),
  signpost: (u: number) => 1 - smoothstep(0.14, 0.34, u),
  /** the Work tree's three layers, and the small boards in its corner */
  wood: (u: number) => smoothstep(0.2, 0.42, u),
  things: (u: number) => smoothstep(0.42, 0.8, u),
  names: (u: number) => smoothstep(0.62, 0.96, u),
  corner: (u: number) => smoothstep(0.75, 1, u),
  /** an open write-up, and the tree dimmed behind it (.parked in global.css) */
  sheet: (u: number) => smoothstep(0.93, 1, u),
  parked: (u: number) => 1 - 0.7 * smoothstep(0.93, 1, u),
} satisfies Record<string, (u: number) => number>;
export type Strength = keyof typeof STRENGTH;

/** One leg of the way: from where the camera is, at the speed it has, to a standstill at the other end. */
export interface Leg { from: number; speed: number; to: number; seconds: number }

/** Out, and the same way back a little quicker, s. */
const SECONDS_OUT = 2.05;
const SECONDS_BACK = 1.65;
/** Turned round half way, the rest takes this long at least. */
const SECONDS_LEAST = 0.55;
/** A leg begun at speed is short enough that the camera need not brake hard, nor run past the end. */
const STOPPING = 2.2;

export function planLeg(from: number, speed: number, to: number): Leg {
  const way = to - from, whole = way > 0 ? SECONDS_OUT : SECONDS_BACK;
  let seconds = Math.max(SECONDS_LEAST, whole * Math.sqrt(Math.min(1, Math.abs(way))));
  if (speed * way > 0) seconds = Math.min(seconds, (STOPPING * way) / speed);
  return { from, speed, to, seconds };
}

/** Where the camera is `t` s into a leg, and how fast it goes: a quintic, so it sets off and stops softly. */
export function along(leg: Leg, t: number): { u: number; speed: number } {
  const { from, speed, to, seconds: T } = leg, s = clamp(t / T, 0, 1), way = to - from, v = speed * T;
  const s2 = s * s, s3 = s2 * s;
  const u = from + way * s3 * (10 - 15 * s + 6 * s2) + v * (s - 6 * s3 + 8 * s3 * s - 3 * s3 * s2);
  const slope = way * 30 * s2 * (1 - s) * (1 - s) + v * (1 - 18 * s2 + 32 * s3 - 15 * s2 * s2);
  return { u: clamp(u, 0, 1), speed: slope / T };
}
