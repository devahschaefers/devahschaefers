// Points and turns in space, as far as the book needs them. x runs to the
// right, y up and z towards whoever looks.

import { clamp } from '../forest/world/math';
import type { Point } from '../ink/pen';

export type Vec = readonly [x: number, y: number, z: number];

export const add = (...vs: Vec[]): Vec => vs.reduce((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
export const times = (v: Vec, k: number): Vec => [v[0] * k, v[1] * k, v[2] * k];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v: Vec): Vec => times(v, 1 / Math.hypot(...v));

export const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** `v` turned by `angle` about the unit vector `axis`. */
export function turned(v: Vec, axis: Vec, angle: number): Vec {
  const c = Math.cos(angle), s = Math.sin(angle);
  return add(times(v, c), times(cross(axis, v), s), times(axis, dot(axis, v) * (1 - c)));
}

/** The one turn that takes three directions at right angles into three others: about what, and how far. */
export function turnBetween(from: readonly Vec[], to: readonly Vec[]): { axis: Vec; angle: number } {
  // Of the matrix that does it: its diagonal tells the angle, its skew part the axis.
  const m = (row: number, column: number) => from.reduce((sum, f, i) => sum + to[i][row] * f[column], 0);
  const angle = Math.acos(clamp((m(0, 0) + m(1, 1) + m(2, 2) - 1) / 2, -1, 1));
  if (angle < 1e-4) return { axis: [0, 1, 0], angle: 0 };
  return { axis: unit([m(2, 1) - m(1, 2), m(0, 2) - m(2, 0), m(1, 0) - m(0, 1)]), angle };
}

/** The eye is far off and looks a little down: what is on the ground nearer to it lies lower in the picture. */
const PITCH = radians(18);
export const TO_EYE: Vec = [0, Math.sin(PITCH), Math.cos(PITCH)];
/** Where a point is in the picture (y down, as SVG has it). */
export const seen = ([x, y, z]: Vec): Point => [x, -y * Math.cos(PITCH) + z * Math.sin(PITCH)];
