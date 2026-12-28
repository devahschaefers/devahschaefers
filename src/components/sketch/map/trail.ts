// SKETCH. The way the pencil's line takes down the margin: it wanders from side to side.
//
// Units: CSS px from the margin's upper left corner.
import { mulberry32 } from '../../forest/world/math';

/** It swings about this far from the middle, once every so many px. */
const SWING = 26, BEND = 150;
/** No path is dead straight: it is off by up to this much, in waves this long (px to a radian). */
const WOBBLE = 2.6, WOBBLES = 21;

interface Bend { y: number; x: number }
export interface Trail { long: number; at: (y: number) => number }

export function layTrail(wide: number, long: number): Trail {
  const rng = mulberry32(63), middle = wide / 2, count = Math.max(0, Math.round(long / BEND) - 1);
  const swings = Array.from({ length: count }, (_, i): Bend => ({ y: (long * (i + 1)) / (count + 1), x: middle + (i % 2 ? -1 : 1) * SWING * (0.7 + rng() * 0.6) }));
  const bends: Bend[] = [{ y: 0, x: middle }, ...swings, { y: long, x: middle }];
  const at = (y: number) => {
    const next = Math.max(1, bends.findIndex((bend) => bend.y >= y)), a = bends[next - 1], b = bends[next], t = Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y)));
    return a.x + (b.x - a.x) * t * t * (3 - 2 * t) + WOBBLE * Math.sin(y / WOBBLES);
  };
  return { long, at };
}

/** The trail's line from one height to another. */
export function lineOf({ at }: Trail, from: number, to: number): string {
  const STEP = 7;
  let d = `M${at(from).toFixed(1)} ${from.toFixed(1)}`;
  for (let y = from + STEP; y < to; y += STEP) d += `L${at(y).toFixed(1)} ${y.toFixed(1)}`;
  return `${d}L${at(to).toFixed(1)} ${to.toFixed(1)}`;
}
