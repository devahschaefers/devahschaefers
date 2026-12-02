// The bear. Summoned by typing "bears" (or clicking "go bears!" on the home
// page), and very rarely wandering through on its own. It ambles in from the
// left with a pacing gait (same-side legs together, the way bears walk),
// reaches the right-hand tree, turns, rears up and scratches its back on the
// trunk (which shivers and sheds leaves), drops back down and carries on out
// of the page, leaving paw prints in the grass. State only;
// paint/canvas/bear.ts draws it.
//
// Units: screen px, seconds; its drawing is in master units (bear.svg), at
// BEAR_SCALE screen px per unit per unit of zoom.

import type { Flora } from './flora';

export const BearState = { Idle: 0, Walk: 1, Turn: 2, Rear: 3, Scratch: 4, Drop: 5, TurnBack: 6, WalkOut: 7, Rest: 8 } as const;
const STATE_NAMES = ['idle', 'walk', 'turn', 'rear', 'scratch', 'drop', 'turn-back', 'walk-out', 'rest'];

/** Master units to screen px, per unit of zoom. */
export const BEAR_SCALE = 0.94;
/** Paw prints kept at once, and how long one takes to fade, s. */
export const PAW_PRINTS = 10;
export const PAW_PRINT_SECONDS = 5;
/** The near paws land this many master units ahead of the hind ones. */
const PAW_STRIDE = 51;
/** Prints lie PRINT_DOWN px above the bottom, alternate ones PRINT_STAGGER px higher (times the zoom). */
const PRINT_DOWN = 1;
const PRINT_STAGGER = 2;

/** It first wanders in AUTO_FIRST plus up to AUTO_FIRST_SPREAD s in; after a walk, AUTO_GAP plus up to AUTO_GAP_SPREAD. */
const AUTO_FIRST = 900;
const AUTO_FIRST_SPREAD = 900;
const AUTO_GAP = 900;
const AUTO_GAP_SPREAD = 1200;
/** It enters ENTER px left of the page and is gone EXIT px past the right (times the zoom). */
const ENTER = 40;
const EXIT = 90;
/** It walks at SPEED px/s, a stride per STRIDE px (times the zoom; the phase in radians). */
const SPEED = 92;
const STRIDE = 17;
/** An ear twitches every TWITCH_GAP plus up to TWITCH_GAP_SPREAD s, settling at TWITCH_SETTLE per s. */
const TWITCH_GAP = 1.5;
const TWITCH_GAP_SPREAD = 4;
const TWITCH_SETTLE = 6;
/** It scratches on the trunk at SCRATCH_HEIGHT px up, its back SCRATCH_GAP px off the bark (times the zoom); with no tree, at SCRATCH_FALLBACK of the width. */
const SCRATCH_HEIGHT = 50;
const SCRATCH_GAP = 4;
const SCRATCH_FALLBACK = 0.62;
/** Its hind hip stops HIP_SHORT px short of the scratch so its back lands on the bark, and settles HIP_SETTLE px short once turned (times the zoom). */
const HIP_SHORT = 30;
const HIP_SETTLE = 6;
/** Seconds: to turn, to rear, to scratch, to drop back down. */
const TURN_SECONDS = 0.4;
const REAR_SECONDS = 0.8;
const SCRATCH_SECONDS = 2.8;
const DROP_SECONDS = 0.55;
/** The tree shakes this much per s of scratching. */
const SCRATCH_SHAKE = 1.4;
/** Rearing overshoots and settles: a back-out ease with this much overshoot. */
const REAR_OVERSHOOT = 1.4;
/** Resting (reduced motion): at REST_IN of the left gutter, at least REST_MIN px in. */
const REST_IN = 0.6;
const REST_MIN = 50;
/** In master units: it reaches HALF_LENGTH either side of its hip, and REARED above the ground; plus PAD px. */
const HALF_LENGTH = 125;
const REARED = 170;
const PAD = 10;

const ease = (x: number) => x * x * (3 - 2 * x);
const backOut = (x: number) => { const c = REAR_OVERSHOOT; const t = x - 1; return 1 + t * t * ((c + 1) * t + c); };

export class Bear {
  state: number = BearState.Idle;
  /** its hind hip, screen px */
  x = 0;
  /** 1 facing right, -1 left */
  dir = 1;
  /** the stride, radians */
  phase = 0;
  /** how far reared up, 0-1 (overshooting while it rises) */
  rear = 0;
  /** how far through a turn, 0-1 */
  turn = 0;
  /** an ear's twitch, 0-1 */
  earTwitch = 0;
  private timer = 0;
  private scratchX = 0;
  private scratchTree = -1;
  private nextTwitch = 0;
  private nextAuto = AUTO_FIRST + Math.random() * AUTO_FIRST_SPREAD;
  // Paw prints left in the grass, fading.
  readonly pawX = new Float32Array(PAW_PRINTS);
  readonly pawY = new Float32Array(PAW_PRINTS);
  readonly pawAge = new Float32Array(PAW_PRINTS).fill(9);
  private paws = 0;
  private lastStride = 0;

  constructor(private flora: Flora) {}

  inspect() {
    return { state: STATE_NAMES[this.state], x: this.x, rear: this.rear, phase: this.phase, scratchX: this.scratchX };
  }

  /** Out of the den (walking, scratching, resting)? */
  get out() { return this.state !== BearState.Idle; }
  /** Where it is drawn about (screen px), and how far it can reach either side of that. */
  get at(): [number, number] { return [this.x, HALF_LENGTH * this.flora.layout.zoom * BEAR_SCALE + PAD]; }
  /** How high above the ground it can reach, rearing, screen px. */
  get reach() { return REARED * this.flora.layout.zoom * BEAR_SCALE + PAD; }

  trigger() {
    if (this.state !== BearState.Idle) return;
    const F = this.flora, layout = F.layout, zoom = layout.zoom;
    this.state = BearState.Walk;
    this.dir = 1;
    this.x = -ENTER * zoom;
    this.phase = 0;
    this.lastStride = 0;
    this.rear = 0;
    this.turn = 0;
    const tree = F.trunkNear(layout.W, 1);
    this.scratchTree = tree;
    if (tree >= 0) {
      const trunk = F.trunks[tree];
      const y = layout.H - SCRATCH_HEIGHT * zoom;
      this.scratchX = F.trunkXAt(trunk, y) - F.trunkWidthAt(trunk, y) * 0.5 - SCRATCH_GAP * zoom;
    } else {
      this.scratchX = layout.W * SCRATCH_FALLBACK;
    }
  }

  /** A summoned reduced-motion bear is a planted pose, with no loop. */
  rest() {
    this.trigger();
    this.x = Math.max(REST_MIN, this.flora.layout.colL * REST_IN);
    this.state = BearState.Rest;
    this.rear = 0;
  }

  update(dt: number, t: number) {
    const layout = this.flora.layout, zoom = layout.zoom;
    for (let i = 0; i < PAW_PRINTS; i++) this.pawAge[i] += dt;
    if (this.state === BearState.Idle) {
      if (t > this.nextAuto) { this.trigger(); this.nextAuto = t + AUTO_GAP + Math.random() * AUTO_GAP_SPREAD; }
      return;
    }
    const speed = SPEED * zoom;
    this.earTwitch = Math.max(0, this.earTwitch - dt * TWITCH_SETTLE);
    if (t > this.nextTwitch) { this.earTwitch = 1; this.nextTwitch = t + TWITCH_GAP + Math.random() * TWITCH_GAP_SPREAD; }

    switch (this.state) {
      case BearState.Walk:
        this.x += speed * dt;
        this.phase += (speed / (STRIDE * zoom)) * dt;
        this.stamp(layout.H);
        if (this.x >= this.scratchX - HIP_SHORT * zoom) { this.state = BearState.Turn; this.timer = 0; }
        break;
      case BearState.Turn:
        this.timer += dt;
        this.turn = Math.min(1, this.timer / TURN_SECONDS);
        if (this.turn >= 1) { this.dir = -1; this.turn = 0; this.state = BearState.Rear; this.timer = 0; this.x = this.scratchX - HIP_SETTLE * zoom; }
        break;
      case BearState.Rear:
        this.timer += dt;
        this.rear = backOut(Math.min(1, this.timer / REAR_SECONDS));
        if (this.timer >= REAR_SECONDS) { this.state = BearState.Scratch; this.timer = 0; }
        break;
      case BearState.Scratch:
        this.timer += dt;
        this.flora.shakeTree(this.scratchTree, dt * SCRATCH_SHAKE);
        if (this.timer >= SCRATCH_SECONDS) { this.state = BearState.Drop; this.timer = 0; }
        break;
      case BearState.Drop:
        this.timer += dt;
        this.rear = 1 - ease(Math.min(1, this.timer / DROP_SECONDS));
        if (this.timer >= DROP_SECONDS) { this.state = BearState.TurnBack; this.timer = 0; }
        break;
      case BearState.TurnBack:
        this.timer += dt;
        this.turn = Math.min(1, this.timer / TURN_SECONDS);
        if (this.turn >= 1) { this.dir = 1; this.turn = 0; this.state = BearState.WalkOut; }
        break;
      case BearState.WalkOut:
        this.x += speed * dt;
        this.phase += (speed / (STRIDE * zoom)) * dt;
        this.stamp(layout.H);
        if (this.x > layout.W + EXIT * zoom) this.state = BearState.Idle;
        break;
    }
  }

  /** Each half-stride a pair of paws lands; leave prints there. */
  private stamp(H: number) {
    const stride = Math.floor(this.phase / Math.PI);
    if (stride === this.lastStride) return;
    this.lastStride = stride;
    const zoom = this.flora.layout.zoom;
    for (let foot = 0; foot < 2; foot++) {
      const i = this.paws++ % PAW_PRINTS;
      this.pawX[i] = this.x + foot * PAW_STRIDE * BEAR_SCALE * zoom;
      this.pawY[i] = H - PRINT_DOWN - (stride % 2) * PRINT_STAGGER * zoom;
      this.pawAge[i] = 0;
    }
  }
}
