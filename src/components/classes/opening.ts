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
const FLAP = [0.5, 0.7] as const;
const CONTENTS = [0.52, 0.72] as const;
const RISE = [0.63, 0.79] as const;
const TRAVEL = [0.755, 0.985] as const;
const TURN = [0.8, 1] as const;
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

/** The nearer edge of a turning cover looks taller by this much. */
const SWING = 0.05;
/** The cover turns on the wire: first its outside, over the right-hand page, then its inside with the left-hand page on it. */
const coverAngle = (u: number) => Math.PI * part(TURN, u);
/** Something `wide` (0 to 1) as it looks while it turns on x = `spine`, its far edge raised by `swing` for each px of its width. */
const turned = (wide: number, swing: number, spine: number): Affine => [wide, swing, 0, 1, spine * (1 - wide), -swing * spine];
export function coverOver(u: number, spine: number): Affine {
  const angle = coverAngle(u);
  return turned(Math.max(0, Math.cos(angle)), -SWING * Math.sin(angle), spine);
}
export function pageOver(u: number, spine: number): Affine {
  const angle = coverAngle(u);
  return turned(Math.max(0, -Math.cos(angle)), SWING * Math.sin(angle), spine);
}

// ── What is there when ─────────────────────────────────────────────────────

const on = (at: number) => (u: number) => (clock(u) >= at ? 1 : 0);
/** The notebook is only there once the bag is open. */
export const bookThere = on(RISE[0]);
/** The front of the bag is in front of the notebook until it is out. */
export const rimInFront = (u: number) => (clock(u) >= RISE[0] - 0.005 && clock(u) < (RISE[1] + TRAVEL[0]) / 2 + 0.008 ? 1 : 0);
