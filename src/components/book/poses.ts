// How the book is held or lies: closed and leaning, open towards whoever
// reads it, or face down in the grass; and every way of holding it between
// two of these. Numbers only; draw.ts draws a pose.
//
// The book has its own three directions: `out` from the spine to the
// fore-edge, halfway between the covers; `up` from its foot to its head;
// `side` from the plain cover to the one with the leaf.
//
// Units: the book's own px (screen px at the largest page zoom).

import { lerp } from '../forest/world/math';
import { BOOK } from './shape';
import { add, cross, radians, times, turnBetween, turned, type Vec } from './space';

export interface Pose {
  /** where the foot of the spine is; y = 0 is the ground */
  foot: Vec;
  out: Vec;
  up: Vec;
  /** the angle between a cover and `out`, radians: 0 closed, a quarter turn lying flat open */
  open: number;
}

/** The third direction follows from the other two. */
export const sideOf = ({ out, up }: Pose): Vec => cross(up, out);

/** Turned in the picture, clockwise. */
const leant = (v: Vec, angle: number): Vec => turned(v, [0, 0, 1], -angle);

/** Closed, on its foot, its spine half towards us; its head leans to the right by LEAN. */
const LEAN = radians(15), LEAN_AWAY = radians(38);
export const leaning: Pose = {
  foot: [0, 0, 0],
  out: leant([-Math.sin(LEAN_AWAY), 0, -Math.cos(LEAN_AWAY)], LEAN),
  up: leant([0, 1, 0], LEAN),
  open: 0,
};

/** Open towards the reader, upright, the leaf's cover on the right. */
const READING_OPEN = radians(80), READING_TILT = radians(12);
export const reading: Pose = {
  foot: [0, 0, 0],
  out: turned([0, 0, 1], [1, 0, 0], -READING_TILT),
  up: turned([0, 1, 0], [1, 0, 0], -READING_TILT),
  open: READING_OPEN,
};

/** Put down open on its face to keep the page, its head to the left and a little away, the leaf's cover to us. */
const TENT_OPEN = radians(39), TENT_AWAY = radians(27);
/** The covers' edges are on the ground, so the spine is this high above it. */
export const ridgeHeight = (open: number) => BOOK.width * Math.cos(open);
export const faceDown: Pose = {
  foot: [0, ridgeHeight(TENT_OPEN), 0],
  out: [0, -1, 0],
  up: [-Math.cos(TENT_AWAY), 0, -Math.sin(TENT_AWAY)],
  open: TENT_OPEN,
};

/** The middle of the spine: what the book turns about. */
const middle = ({ foot, up }: Pose): Vec => add(foot, times(up, BOOK.height / 2));

/** Part way from one pose to another: carried straight, turned the one shortest way, opened evenly. */
export function between(from: Pose, to: Pose, share: number): Pose {
  const { axis, angle } = turnBetween([from.out, from.up, sideOf(from)], [to.out, to.up, sideOf(to)]);
  const out = turned(from.out, axis, angle * share), up = turned(from.up, axis, angle * share), a = middle(from), b = middle(to);
  const at: Vec = [lerp(a[0], b[0], share), lerp(a[1], b[1], share), lerp(a[2], b[2], share)];
  return { foot: add(at, times(up, -BOOK.height / 2)), out, up, open: lerp(from.open, to.open, share) };
}

/** The same pose somewhere else. */
export const moved = (pose: Pose, by: Vec): Pose => ({ ...pose, foot: add(pose.foot, by) });
