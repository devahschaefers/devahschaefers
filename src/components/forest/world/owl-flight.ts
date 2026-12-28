// The owl's flight from one perch to another that is too far to hop to. It
// turns its head to where it is going, crouches, beats itself up into the air,
// glides, comes in from above, and brakes with its wings before its feet are
// down. A flight is a function of its time: nothing is carried from one frame
// to the next.
//
// Units: screen px (y down), seconds, radians.

import { clamp, lerp, smoothstep } from './math';

/** It looks where it is going for this long before it is off, s. */
const LOOKS = 0.5;
/** In the air for so long, plus a second for so many px of way (times the zoom), at most so long. */
const AIR_LEAST = 0.75, AIR_PX_PER_S = 430, AIR_MOST = 1.9;
/** How far it rises over the higher perch: px, and a share of the way (times the zoom); it stays below the window's top by its own height, up to HEAD_ROOM px (times the zoom). */
const RISE = 14, RISE_PER_PX = 0.1, HEAD_ROOM = 42;
/** The shares of the air time in which it crouches, takes off, glides and brakes. */
const CROUCHED = 0.1, SPREAD = [0.07, 0.17], BEATS_UNTIL = [0.42, 0.56], BRAKES_FROM = [0.74, 0.82], FOLDS = [0.93, 1];
/** Wing beats a second; how far up and down they go in a full beat, and where they are held in a glide (1 is straight up). */
const BEATS_PER_S = 4.4, BEAT_UP = 0.72, BEAT_DOWN = -0.5, GLIDE = 0.2;
/** It leans into its way, and back as it brakes. */
const LEANS_IN = 0.3, LEANS_BACK = -0.2;
/** How it is squashed crouching and landing, and stretched on its way. */
const CROUCH = 0.16, STRETCH = 0.05, LAND_SQUASH = 0.12;
/** How far it looks to the side it flies to (1 is all the way). */
const LOOKS_ASIDE = 0.95;

export interface FlightPose {
  x: number;
  y: number;
  /** how far its wings are out, 0 (folded, not to be seen) to 1 */
  spread: number;
  /** where they are: 1 straight up, 0 level, -1 straight down */
  lift: number;
  /** how it leans, clockwise */
  lean: number;
  squash: number;
  yaw: number;
}

export class OwlFlight {
  private readonly air: number;
  private readonly top: number;

  constructor(private readonly fromX: number, private readonly fromY: number, toX: number, toY: number, private readonly zoom: number) {
    const way = Math.hypot(toX - fromX, toY - fromY), highest = Math.min(fromY, toY);
    this.air = Math.min(AIR_MOST, AIR_LEAST + way / (AIR_PX_PER_S * zoom));
    this.top = Math.max(Math.min(highest, HEAD_ROOM * zoom), highest - (RISE + way * RISE_PER_PX) * zoom);
  }

  get seconds() { return LOOKS + this.air; }

  /** `t` s into it. The perch it flies to may move meanwhile (the page scrolls). */
  at(t: number, toX: number, toY: number): FlightPose {
    const f = clamp((t - LOOKS) / this.air, 0, 1), way = Math.sign(toX - this.fromX) || 1;
    // Up early and down late: across it goes evenly, and it comes in from above.
    const over = smoothstep(CROUCHED, 0.97, f), up = smoothstep(CROUCHED, 0.5, f), down = smoothstep(0.52, 1, f);
    const x = lerp(this.fromX, toX, over), y = lerp(lerp(this.fromY, this.top, up), toY, down);
    const spread = smoothstep(SPREAD[0], SPREAD[1], f) * (1 - smoothstep(FOLDS[0], FOLDS[1], f));
    const works = Math.max(1 - smoothstep(BEATS_UNTIL[0], BEATS_UNTIL[1], f), smoothstep(BRAKES_FROM[0], BRAKES_FROM[1], f));
    // The first beat starts from the top, as it leaves its perch.
    const beat = Math.cos((f - SPREAD[0]) * this.air * BEATS_PER_S * Math.PI * 2);
    const lift = lerp(GLIDE, lerp(BEAT_DOWN, BEAT_UP, (beat + 1) / 2), works);
    const lean = way * (LEANS_IN * smoothstep(0.08, 0.3, f) * (1 - smoothstep(0.55, 0.76, f)) + LEANS_BACK * smoothstep(0.7, 0.86, f) * (1 - smoothstep(0.92, 1, f)));
    const squash = f < CROUCHED ? 1 - CROUCH * Math.sin((f / CROUCHED) * Math.PI)
      : f > FOLDS[0] ? 1 - LAND_SQUASH * Math.sin(((f - FOLDS[0]) / (1 - FOLDS[0])) * Math.PI)
      : 1 + STRETCH * Math.sin(((f - CROUCHED) / (FOLDS[0] - CROUCHED)) * Math.PI);
    return { x, y, spread, lift, lean, squash, yaw: way * LOOKS_ASIDE * smoothstep(0, LOOKS * 0.6, t) };
  }
}
