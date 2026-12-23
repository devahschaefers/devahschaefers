// The camera of the trip: where everything in the wood is on screen, seen from
// anywhere in it. Pure numbers, no DOM.
//
// The wood is flat drawings standing one behind the other, each at a depth.
// The camera looks straight ahead and is somewhere before them: so far into
// the wood, and so far to the side and up (a View). In the clearing it is at
// 0, 0, 0. A drawing at depth d is d / (d - walked) times as large as from
// there, so what is near rushes past and what is far hardly moves.
//
// From the clearing to a place it walks in a straight line until what the
// place is about, its target, is `zoom` times nearer; only the climb, up to
// where the page begins, comes a little after the walk (wayTo). How near it is
// to the place on that way is told by `u`, 0 in the clearing and 1 at the
// place, chosen so that the target grows by the same factor in every step of
// it. How the camera gets from any place to any other is in route.ts.
//
// Units: screen px; the depths only matter relative to each other.

import { WORK_ZOOM } from '../forest/world/work-tree';
import { smoothstep } from '../forest/world/math';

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

/** What the camera heads for: a point of the target as it is seen from the clearing, and where on screen that point is once there. */
export interface Aim { from: Point; to: Point }

/** The climb: this power of the share walked. Any earlier, and the live trees' tops come into the picture, where they end. */
const CLIMB = 1.35;
/** What the camera walks past would grow without end: by this size it has long faded out. */
export const LARGEST = 5;

/** Where the camera is: `z` walked into the wood, in depths, and `x` to the right and `y` down, in screen px at depth 1. */
export interface Spot { x: number; y: number; z: number }
/** What it sees from there: the window, and the size nothing grows beyond. */
export interface View extends Spot { W: number; H: number; largest: number }
/** The view, as a place needs it: how near to the place the camera is (`u`), and where it will be, or was, when it is there. */
export interface Camera extends View { u: number; there: Spot }

export const eyeOf = ({ W, H }: { W: number; H: number }): Point => [W / 2, H * HORIZON];

/** Where the camera is at `u` on its way from the clearing to a target. */
export function wayTo({ depth, zoom }: Target, { from, to }: Aim, u: number, size: { W: number; H: number }): Spot {
  const eye = eyeOf(size), walked = DEPTH[depth] * (1 - zoom ** -u), whole = DEPTH[depth] * (1 - 1 / zoom), share = walked / whole;
  // The straight line that brings the target's point from `from` to `to`.
  const line = (axis: 0 | 1) => (eye[axis] + zoom * (from[axis] - eye[axis]) - to[axis]) * (DEPTH[depth] - whole);
  return { x: line(0) * share, y: line(1) * share ** CLIMB, z: walked };
}

/** The camera at `u` on the way from the clearing to a place, with no other place involved. */
export function onTheWayTo(target: Target, aim: Aim, u: number, size: { W: number; H: number }): Camera {
  return { ...wayTo(target, aim, u, size), W: size.W, H: size.H, largest: Math.max(LARGEST, target.zoom), u, there: wayTo(target, aim, 1, size) };
}

/** How a drawing at some depth lies on screen: every point p of it at home is at `scale` p + `shift`. */
export interface Pose { scale: number; shift: Point }

export function poseAt(view: View, depth: Depth): Pose {
  const { x, y, z, largest } = view, d = DEPTH[depth], eye = eyeOf(view);
  const left = Math.max(d / largest, d - z), scale = d / left;
  return { scale, shift: [eye[0] * (1 - scale) - x / left, eye[1] * (1 - scale) - y / left] };
}

/** How strong a drawing is by how near the camera is to a place, 0 to 1. */
export type Strengths = Record<string, (u: number) => number>;

/**
 * On a line from place to place the wood is all there is to see half way. It
 * gives way to a place only once that is in the picture, and is there again as
 * soon as it has gone: this is how near the wood takes the camera to be.
 */
export const nearForTheWood = (u: number) => u ** 5;

/** What passes the camera thins out as it does. A place says what is different on the way to it, and adds what is its own (places.ts). Between two places the forest has both: what either lets through. */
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
 * On a straight line from one place to another the camera walks through what
 * stands in the clearing, and past the things of either place. Each is seen as
 * long as it is no larger than on the way from the clearing, and is gone before
 * it would fill the window: how many times its size at home that is.
 */
export const SEEN_UP_TO: Record<string, number> = { words: 1.05, signpost: 1.6, camp: 2, grass: 2, clearing: 2.1 };
/** The things of a place, from how large they are once there: whole up to here, gone from there on. */
export const OF_A_PLACE = { whole: 1.2, gone: 1.9 };
const GONE_AT = 1.25;
/** How much is left of a drawing at `depth` that is whole up to `most` times its size at home, and gone at `gone` times. */
export const notTooNear = ({ z }: Spot, depth: Depth, most: number, gone = most * GONE_AT) => 1 - smoothstep(most, gone, DEPTH[depth] / Math.max(1e-6, DEPTH[depth] - z));
