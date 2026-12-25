// How the bag is opened, and the notebook taken out of it, on the last part of
// the way to Classes; on the way back the same is played the other way round.
// Pure numbers, no DOM: everything is a function of `u`, how far the camera
// has come (trip/camera.ts), so it can be turned round anywhere.

import { clamp, lerp, smoothstep } from '../forest/world/math';

/** An affine map of the plane: x' = a x + c y + e, y' = b x + d y + f. */
export type Affine = readonly [a: number, b: number, c: number, d: number, e: number, f: number];
export const STILL: Affine = [1, 0, 0, 1, 0, 0];
/** `after` done after `first`. */
export const then = ([a, b, c, d, e, f]: Affine, [A, B, C, D, E, F]: Affine): Affine =>
  [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
export const applied = ([a, b, c, d, e, f]: Affine, [x, y]: readonly [number, number]) => [a * x + c * y + e, b * x + d * y + f] as const;

// ── The clock ──────────────────────────────────────────────────────────────
// The camera sets off and stops softly, so `u` hardly changes at the end, when
// most of this happens. The parts are therefore timed by the share of the
// trip's time that has gone by when an undisturbed camera is at `u`.

const way = (r: number) => r * r * r * (10 - 15 * r + 6 * r * r);
export function clock(u: number): number {
  let low = 0, high = 1;
  for (let i = 0; i < 24; i++) { const mid = (low + high) / 2; if (way(mid) < u) low = mid; else high = mid; }
  return u >= 1 ? 1 : (low + high) / 2;
}

/** When each part happens, on that clock. The next begins before the last is over. */
const FLAP = [0.48, 0.66] as const;
const CONTENTS = [0.5, 0.68] as const;
const RISE = [0.58, 0.71] as const;
const TRAVEL = [0.685, 0.91] as const;
/** The longest part: the cover is to be seen opening, not to be gone. */
const TURN = [0.7, 1] as const;
/** Where the notebook has one page its cover is laid open sooner, and then goes on, round behind. */
const TURN_ONE_PAGE = [0.7, 0.95] as const;
const ROUND = [0.86, 1] as const;
const part = ([from, to]: readonly [number, number], u: number) => smoothstep(from, to, clock(u));

// ── The bag ────────────────────────────────────────────────────────────────

/** How far round the flap is: 0 shut, 1 open. Half way it is seen edge on. */
const flapAngle = (u: number) => Math.PI * part(FLAP, u);
/** The flap shut, seen from outside, and open, seen from inside: each as tall as it looks while it turns, on a hinge at `hinge`. */
export const flapShut = (u: number, hinge: number): Affine => tall(Math.max(0, Math.cos(flapAngle(u))), hinge);
export const flapOpen = (u: number, hinge: number): Affine => tall(Math.max(0, -Math.cos(flapAngle(u))), hinge);
const tall = (d: number, hinge: number): Affine => [1, 0, 0, d, 0, hinge * (1 - d)];

/** What sticks out of the bag stood deeper in it by `sunk`, under the flap. */
export const contentsUp = (u: number, sunk: number): Affine => [1, 0, 0, 1, 0, sunk * (1 - part(CONTENTS, u))];

// ── The notebook ───────────────────────────────────────────────────────────

/** Shut, in the page: its left edge (the wire), its middle and its foot, and how large it is. */
export interface ShutBook { left: number; middle: number; foot: number; width: number; height: number }
/** The mouth of the bag: its middle, the height the notebook's foot is clear of it at, and how wide it is. */
export interface Mouth { x: number; y: number; width: number }

/** The notebook leans this much as it is drawn out (radians), and comes out this share of the mouth wide. */
const LEAN = -0.07;
const SNUG = 0.84;

/** Where the shut notebook is: in the bag, over it, or on its way to its place. */
export function carried(u: number, book: ShutBook, mouth: Mouth): Affine {
  const rise = part(RISE, u), travel = part(TRAVEL, u), small = (mouth.width * SNUG) / book.width;
  const scale = lerp(small, 1, travel), lean = LEAN * Math.sin(Math.PI * clamp((rise + travel) / 2, 0, 1));
  const x = lerp(mouth.x, book.middle, travel), y = lerp(mouth.y + book.height * small * 1.04 * (1 - rise), book.foot, travel);
  const cos = Math.cos(lean) * scale, sin = Math.sin(lean) * scale;
  return [cos, sin, -sin, cos, x - cos * book.middle + sin * book.foot, y - sin * book.middle - cos * book.foot];
}

/** The cover turns on the wire until it lies flat at the left; and from there on round, until the notebook hides it. Degrees. */
const FLAT = 180;
const FLAT_TO_HIDDEN = 120;
/** How far the outside of the cover has been turned, in degrees: 0 shut, 90 edge on, and from there on it is not seen. */
export const coverTurned = (u: number, isSpread: boolean) => FLAT * part(isSpread ? TURN : TURN_ONE_PAGE, u);
/** What is on its back is drawn as it lies once that is flat, so it begins half a turn before: the left-hand page, or the bare inside, which goes on round. */
export const backTurned = (u: number, isSpread: boolean) => coverTurned(u, isSpread) - FLAT + (isSpread ? 0 : FLAT_TO_HIDDEN * part(ROUND, u));
/**
 * Which side of the cover is towards the eye: one gives way to the other as it
 * is edge on. Told here and not by backface-visibility, with which Safari
 * shows a bitmap's back all the same.
 */
const EDGE_ON = 90;
export const outsideSeen = (isSpread: boolean) => (u: number) => (coverTurned(u, isSpread) < EDGE_ON ? 1 : 0);
export const backSeen = (isSpread: boolean) => (u: number) => (Math.abs(backTurned(u, isSpread)) < EDGE_ON ? 1 : 0);
/** The eye is this many widths of the cover away from it: the nearer, the larger its free edge as it comes round. */
const EYE_AWAY = 3.8;

/** What the cover turns on: the wire's place and the notebook's middle height, from the corner of what is turned, and how wide the cover is, CSS px. */
export interface Hinge { x: number; y: number; width: number }
/**
 * The CSS transform of something on that hinge, turned by `degrees` towards
 * the eye. Always the same functions, so that the browser goes from one
 * keyframe to the next by the angle, and not by way of a matrix.
 */
export function onHinge({ x, y, width }: Hinge, degrees: number): string {
  const px = (n: number) => `${n.toFixed(2)}px`;
  return `translate(${px(x)},${px(y)}) perspective(${px(width * EYE_AWAY)}) rotateY(${(-degrees).toFixed(3)}deg) translate(${px(-x)},${px(-y)})`;
}

// ── What is there when ─────────────────────────────────────────────────────

const on = (at: number) => (u: number) => (clock(u) >= at ? 1 : 0);
/** The notebook is only there once the bag is open. */
export const bookThere = on(RISE[0]);
/** The front of the bag is in front of the notebook until it is out. */
export const rimInFront = (u: number) => (clock(u) >= RISE[0] - 0.005 && clock(u) < (RISE[1] + TRAVEL[0]) / 2 + 0.008 ? 1 : 0);
