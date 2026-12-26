// SKETCH. The way the trail takes down the margin. It goes past each stop on
// the free side of its drawing and wanders in between, with firs in its bends.
//
// Units: CSS px from the margin's upper left corner.
import { mulberry32 } from '../../forest/world/math';

export const MARGIN = 160;
/** Where the trail goes past a drawing that lies on the outside, and one on the inside. */
const LANE = { outside: 26, inside: 136 };
/** Between stops it swings this far about the middle, once every so many px. */
const SWING = 24, BEND = 105;
/** No path is dead straight: it is off by up to this much, in waves this long (px to a radian). */
const WOBBLE = 2.6, WOBBLES = 21;
/** It is in its lane this far before a drawing and after it. */
const CLEAR = 22;
/** A bend this far from any stop has trees. */
const ROOM = 40;
/** In one bend of so many somebody has put up a tent. */
const CAMP_EVERY = 5;
/** Two stops closer than this lie on the same side: the trail has no room to cross over. */
const CROSSING = 130;

/** Whether each stop lies on the outside: by turns, where there is room. */
export function sides(stops: readonly { top: number; high: number }[]): boolean[] {
  let outside = false;
  return stops.map(({ top }, i) => { const before = stops[i - 1]; if (!before || top - before.top - before.high > CROSSING) outside = !outside; return outside; });
}

export interface Passed { top: number; high: number; outside: boolean }
export interface Bend { y: number; x: number }
export interface Trail { long: number; at: (y: number) => number; trees: { x: number; y: number; kind: number; size: number }[] }

export function layTrail(stops: readonly Passed[], long: number): Trail {
  const rng = mulberry32(63), bends: Bend[] = [{ y: 0, x: MARGIN / 2 }], trees: Trail['trees'] = [];
  let side = 1, groves = 0;
  const wander = (to: number) => {
    const from = bends.at(-1)!.y, count = Math.round((to - from) / BEND) - 1;
    for (let i = 1; i <= count; i++) {
      const y = from + ((to - from) * i) / (count + 1), x = MARGIN / 2 + side * SWING * (0.7 + rng() * 0.6);
      bends.push({ y, x });
      const camp = ++groves % CAMP_EVERY === 0;
      if (y - from > ROOM && to - y > ROOM) for (let tree = 0; tree < 2; tree++) trees.push({ x: MARGIN / 2 - side * (30 + tree * 17 + rng() * 8), y: y + (rng() - 0.5) * 34 + tree * 9, kind: camp && tree ? 1 : 0, size: 0.75 + rng() * 0.5 });
      side = -side;
    }
  };
  for (const { top, high, outside } of stops) {
    const x = outside ? LANE.outside : LANE.inside;
    wander(top - CLEAR);
    bends.push({ y: Math.max(bends.at(-1)!.y + 1, top - CLEAR), x }, { y: top + high + CLEAR, x });
    side = outside ? 1 : -1;
  }
  wander(long);
  bends.push({ y: Math.max(long, bends.at(-1)!.y + 1), x: MARGIN / 2 });
  const at = (y: number) => {
    const next = Math.max(1, bends.findIndex((bend) => bend.y >= y)), a = bends[next - 1], b = bends[next], t = Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y)));
    return a.x + (b.x - a.x) * t * t * (3 - 2 * t) + WOBBLE * Math.sin(y / WOBBLES);
  };
  return { long, at, trees: trees.sort((a, b) => a.y - b.y) };
}

/** The trail's line from one height to another. */
export function lineOf({ at }: Trail, from: number, to: number): string {
  const STEP = 7;
  let d = `M${at(from).toFixed(1)} ${from.toFixed(1)}`;
  for (let y = from + STEP; y < to; y += STEP) d += `L${at(y).toFixed(1)} ${y.toFixed(1)}`;
  return `${d}L${at(to).toFixed(1)} ${to.toFixed(1)}`;
}
