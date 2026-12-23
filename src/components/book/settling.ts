// The book is put down: held open towards us, it turns over, the covers
// closing to a tent as it goes, comes down on their edges and gives a little
// under its own weight; the grass beside it is pushed aside and comes back.
// Numbers and markup only; life.ts plays it.

import { clamp, lerp, smoothstep } from '../forest/world/math';
import { Pen } from '../ink/pen';
import { drawBook } from './draw';
import { between, faceDown, moved, reading, ridgeHeight, type Pose } from './poses';
import { radians } from './space';

export const SETTLING_SECONDS = 0.85;

/** It comes down after this share of the time, its covers this much further closed than they end. */
export const TOUCHES = 0.74;
const TOUCHES_CLOSED = radians(8);
/** Where it is held open, from where it will lie; and on the way over it is lifted by so much that no corner drags on the ground. */
const HELD = [-30, 9, 0] as const;
const LIFT = 17;

/** Lying on the edges of its covers, opened so far. */
const lying = (open: number): Pose => ({ ...faceDown, open, foot: [0, ridgeHeight(open), 0] });
const held = moved(reading, HELD), touching = lying(faceDown.open - TOUCHES_CLOSED);

/** The book at `t`, 0 held open to 1 at rest. */
export function settling(t: number): Pose {
  if (t < TOUCHES) {
    const turn = smoothstep(0, 1, t / TOUCHES);
    return moved(between(held, touching, turn), [0, LIFT * Math.sin(Math.PI * turn), 0]);
  }
  const rest = 1 - (1 - (t - TOUCHES) / (1 - TOUCHES)) ** 3;
  return lying(lerp(touching.open, faceDown.open, rest));
}

// ── The grass it lies in ───────────────────────────────────────────────────

/** Two tufts before the near edge of the cover: where each blade is rooted, how it grows (px, y down), and which way the book pushes it. */
const BLADES = [
  { root: [-68, 8], tip: [-8, -9], away: -1 }, { root: [-66, 8], tip: [-2, -17], away: -1 }, { root: [-64, 9], tip: [5, -11], away: -1 },
  { root: [-19, 15], tip: [-6, -9], away: 1 }, { root: [-17, 15], tip: [1, -16], away: 1 }, { root: [-15, 15], tip: [8, -10], away: 1 },
] as const;
/** A blade is this wide at its root. */
const BLADE = 2.6;
/** A blade pushed aside: its tip goes this far out and down, px; it comes back a little past upright. */
const PUSHED = [6, 5] as const;
const SPRING = { turns: 1, fades: 3 } as const;

/** How far the grass is pushed aside: all at once as the book comes down, and back by the end. */
function pushed(t: number): number {
  const before = smoothstep(TOUCHES - 0.1, TOUCHES, t), after = clamp((t - TOUCHES) / (1 - TOUCHES), 0, 1);
  return before * Math.cos(after * Math.PI * (SPRING.turns + 0.5)) * Math.exp(-SPRING.fades * after) * (1 - after);
}

function grass(t: number): string {
  const push = pushed(t), pen = new Pen(71);
  for (const { root: [x, y], tip: [dx, dy], away } of BLADES) {
    const tip = `${(x + dx + away * PUSHED[0] * push).toFixed(2)} ${(y + dy + PUSHED[1] * Math.abs(push)).toFixed(2)}`;
    const side = (at: number) => `${(at + dx * 0.15).toFixed(2)} ${(y + dy * 0.65).toFixed(2)}`;
    pen.add('ink-shape', `M${x - BLADE / 2} ${y}Q${side(x - BLADE / 2)} ${tip}Q${side(x + BLADE / 2)} ${x + BLADE / 2} ${y}`);
  }
  return pen.take();
}

/** All there is to see of it at `t`. */
export const drawSettling = (t: number): string => drawBook(settling(t)) + grass(t);
export const drawLying = (): string => drawSettling(1);
