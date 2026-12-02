// The woodpecker: clings to a trunk, climbs it as the reader goes down the
// page, and taps in bursts (more when a nav board is hovered), each tap
// throwing a chip of bark. State only; paint/canvas/creatures.ts draws it.
//
// Units: screen px, seconds.

import type { Flora } from './flora';
import { clamp, signedNoise } from './math';

/** Chips of bark in flight at once. */
export const MAX_CHIPS = 6;
/** It climbs from its start to this share down the page as the reader reaches the end... */
const CLIMB_TOP = 0.17;
/** ...in hitches: still within CLIMB_SLOP px, else at CLIMB_SPEED px/s plus CLIMB_CATCH_UP per px to go (times the zoom). */
const CLIMB_SLOP = 2;
const CLIMB_SPEED = 40;
const CLIMB_CATCH_UP = 1.5;
/** The first burst comes FIRST_BURST s in; a tap every TAP_SECONDS; a burst is BURST_MIN plus up to BURST_EXTRA taps (HOVER_TAPS when a board is hovered), then a rest of BURST_REST taps' time. */
const FIRST_BURST = 14;
export const TAP_SECONDS = 0.085;
const BURST_MIN = 4;
const BURST_EXTRA = 5;
const HOVER_TAPS = 3;
const BURST_REST = 3;
/** One in AGAIN_CHANCE bursts comes again after AGAIN_SECONDS; the rest after QUIET plus up to QUIET_SPREAD s. */
const AGAIN_CHANCE = 0.3;
const AGAIN_SECONDS = 1.5;
const QUIET = 18;
const QUIET_SPREAD = 35;
/** The head swings back TAP_SWING radians at a tap (the tap's curve to TAP_SHARPNESS) and bobs IDLE_BOB at IDLE_BOB_RATE. */
const TAP_SHARPNESS = 1.5;
const TAP_SWING = 0.55;
const IDLE_BOB = 0.08;
const IDLE_BOB_RATE = 0.6;
const IDLE_BOB_SEED = 3;
/** A chip lives CHIP_SECONDS, falling at CHIP_GRAVITY px/s² and flung out CHIP_OUT plus up to CHIP_OUT_SPREAD px/s, up CHIP_UP plus up to CHIP_UP_SPREAD (times the zoom). */
const CHIP_SECONDS = 0.7;
const CHIP_GRAVITY = 500;
const CHIP_OUT = 30;
const CHIP_OUT_SPREAD = 60;
const CHIP_UP = 40;
const CHIP_UP_SPREAD = 60;

export class Pecker {
  /** how far down the page its feet are, screen px */
  y: number;
  /** how far the reader is through the page, 0-1 */
  private climbTo = 0;
  private nextBurst = FIRST_BURST;
  /** s into the current burst, or -1 */
  tapTime = -1;
  /** taps in the current burst */
  taps = 6;
  private lastTap = -1;
  // Chips: where, how fast, and how far through their life (1 is gone).
  readonly chipX = new Float32Array(MAX_CHIPS);
  readonly chipY = new Float32Array(MAX_CHIPS);
  private chipVX = new Float32Array(MAX_CHIPS);
  private chipVY = new Float32Array(MAX_CHIPS);
  readonly chipAge = new Float32Array(MAX_CHIPS).fill(2);

  constructor(private flora: Flora) { this.y = flora.peckerHomeY; }

  /** Which way it faces (-1 left, 1 right): away from its trunk's side of the page. */
  get facing() { return -this.flora.trunks[this.flora.peckerTrunk].side; }

  /** Where its feet grip the bark, screen px: the trunk's edge at its height. */
  get footX() {
    const F = this.flora, trunk = F.trunks[F.peckerTrunk];
    return F.trunkXAt(trunk, this.y) + this.facing * F.trunkWidthAt(trunk, this.y) * 0.5;
  }

  /** A short burst of taps now (a board hovered), if it is not already tapping. */
  peck() {
    if (this.tapTime >= 0) return;
    this.tapTime = 0;
    this.taps = HOVER_TAPS;
    this.lastTap = -1;
  }

  /** How far down the page the reader is, 0-1; it climbs with them. */
  climb(progress: number) { this.climbTo = clamp(progress, 0, 1); }

  /** Climb toward the reader's place on the trunk, in little hitches. */
  move(dt: number) {
    const F = this.flora, zoom = F.layout.zoom;
    const target = F.peckerHomeY - (F.peckerHomeY - F.layout.H * CLIMB_TOP) * this.climbTo;
    const diff = target - this.y;
    if (Math.abs(diff) > CLIMB_SLOP) this.y += Math.sign(diff) * Math.min(Math.abs(diff), (CLIMB_SPEED + Math.abs(diff) * CLIMB_CATCH_UP) * zoom * dt);
  }

  /** Bursts of taps, each throwing a chip; the chips fly. */
  tap(dt: number, t: number) {
    const zoom = this.flora.layout.zoom;
    if (this.tapTime < 0 && t > this.nextBurst) {
      this.tapTime = 0;
      this.taps = BURST_MIN + Math.floor(Math.random() * BURST_EXTRA);
      this.lastTap = -1;
    }
    if (this.tapTime >= 0) {
      this.tapTime += dt;
      const tap = Math.floor(this.tapTime / TAP_SECONDS);
      if (tap !== this.lastTap && tap < this.taps) {
        this.lastTap = tap;
        this.chip();
      }
      if (tap >= this.taps + BURST_REST) {
        this.tapTime = -1;
        this.nextBurst = t + (Math.random() < AGAIN_CHANCE ? AGAIN_SECONDS : QUIET + Math.random() * QUIET_SPREAD);
      }
    }
    for (let i = 0; i < MAX_CHIPS; i++) {
      if (this.chipAge[i] >= 1) continue;
      this.chipAge[i] += dt / CHIP_SECONDS;
      this.chipVY[i] += CHIP_GRAVITY * zoom * dt;
      this.chipX[i] += this.chipVX[i] * dt;
      this.chipY[i] += this.chipVY[i] * dt;
    }
  }

  /** Any chip in flight? */
  get chipping() {
    for (let i = 0; i < MAX_CHIPS; i++) if (this.chipAge[i] < 1) return true;
    return false;
  }

  /** The head's turn now, radians: thrown back at each tap, bobbing between. */
  headAngle(t: number) {
    const at = this.tapTime >= 0 ? this.tapTime / TAP_SECONDS : -1;
    const tap = at >= 0 && at < this.taps ? Math.pow(Math.sin((at % 1) * Math.PI), TAP_SHARPNESS) : 0;
    return -tap * TAP_SWING - signedNoise(t * IDLE_BOB_RATE + IDLE_BOB_SEED) * IDLE_BOB;
  }

  private chip() {
    const zoom = this.flora.layout.zoom;
    for (let i = 0; i < MAX_CHIPS; i++) {
      if (this.chipAge[i] < 1) continue;
      const side = this.facing;
      this.chipAge[i] = 0;
      this.chipX[i] = this.footX; this.chipY[i] = this.y;
      this.chipVX[i] = side * (CHIP_OUT + Math.random() * CHIP_OUT_SPREAD) * zoom;
      this.chipVY[i] = -(CHIP_UP + Math.random() * CHIP_UP_SPREAD) * zoom;
      return;
    }
  }
}
