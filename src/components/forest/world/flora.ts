// Trees, canopy, grass and ferns: the standing scenery of the clearing.
//
// The structure is grown once per layout (world/grow.ts, seeded, so a resize
// puts the same tree back in the same spot) into flat typed arrays, one entry
// per bough, leaf, tuft or fern. Every frame `simulate` walks the boughs
// parent first, turns each on its hinge by the wind, and writes where it lies
// into the pose arrays; each leaf follows the point on its bough it grows from.
// Nothing here draws: the canopy's marks go to painters as a draw list
// (world/canopy.ts), the ground's as these arrays, read only.
//
// Units: positions and lengths are screen px, angles radians, times seconds.

import { growFlora } from './grow';
import { clamp, lerp, signedNoise } from './math';
import type { Layout } from './layout';
import type { Wind } from './wind';

/** A trunk in a gutter: a tapering quadratic from its foot below the page to its top above it. */
export interface Trunk {
  footX: number;
  footY: number;
  /** control point of the centreline (its y is the midpoint, so y is linear along it) */
  bendX: number;
  topX: number;
  topY: number;
  footWidth: number;
  topWidth: number;
  /** -1 in the left gutter, 1 in the right */
  side: number;
  /** its index, which its boughs carry as their `tree` */
  tree: number;
}

/** A trunk's shiver (from a click or the bear) decays at this rate, per s. */
const SHAKE_DECAY_PER_S = 2.6;
/** A shaken bough shivers at this angular rate (rad/s), boughs out of step by SHAKE_PHASE_SPREAD per unit of phase... */
const SHAKE_RATE = 24;
const SHAKE_PHASE_SPREAD = 5;
/** ...and swings this many times its sway amount per unit of shake. */
const SHAKE_SWING = 1.6;
/** Each bough feels the wind this many s late per unit of its phase, so a gust ripples through a tree. */
const WIND_LAG_PER_PHASE = 0.05;
/** The push a bough rests at: a lull below it lets the boughs spring back up. */
const REST_PUSH = 0.35;
/**
 * How much a push bends a bough depends on its lie: a bough pointing up
 * (or down) is bent by the sine of its angle, but never by less than this,
 * so level boughs still move.
 */
const MIN_LEVER = 0.35;
/** Every bough also flutters on its own: noise at this rate (per s), out of step by this per unit of phase... */
const FLUTTER_RATE = 1.7;
const FLUTTER_PHASE_SPREAD = 7;
/** ...this big (push units)... */
const FLUTTER = 0.35;
/** ...at this much in a calm, plus this much per unit of push. */
const FLUTTER_CALM = 0.3;
const FLUTTER_PER_PUSH = 0.5;
/** A leaf flutters on its stalk at LEAF_FLUTTER_RATE rad/s (plus this per unit of push)... */
const LEAF_FLUTTER_RATE = 2.4;
const LEAF_FLUTTER_RATE_PER_PUSH = 2;
/** ...through LEAF_FLUTTER radians (plus this per unit of push). */
const LEAF_FLUTTER = 0.12;
const LEAF_FLUTTER_PER_PUSH = 0.22;

/** The cursor parts the grass within this many screen px (plus this per unit of page zoom)... */
const CURSOR_REACH = 50;
const CURSOR_REACH_PER_ZOOM = 18;
/** ...when it is within this many reaches above the bottom of the page (or GROUND_BELOW px below it). */
const CURSOR_HEIGHT_REACHES = 1.2;
const GROUND_BELOW = 10;
/** Frames longer than this (s) are taken as this long by the grass's spring. */
const SPRING_MAX_STEP = 0.05;
/** A tuft leans by this much of the wind's push, plus noise this big at this rate (per s). */
const TUFT_WIND_LEAN = 0.16;
const TUFT_FLUTTER = 0.07;
const TUFT_FLUTTER_RATE = 2.2;
/** The cursor pushes a tuft over by this much at its nearest. */
const TUFT_CURSOR_LEAN = 0.95;
/** The tuft's lean is a spring: this stiff (per s²) and this damped (per s). */
const TUFT_SPRING = 42;
const TUFT_DAMPING = 6.5;
/** A fern leans by this much of the push, plus noise this big at this rate (per s); the cursor pushes it this much... */
const FERN_WIND_LEAN = 0.1;
const FERN_FLUTTER = 0.04;
const FERN_FLUTTER_RATE = 1.5;
const FERN_CURSOR_LEAN = 0.35;
/** ...and it follows at this rate (per s). */
const FERN_FOLLOW_PER_S = 5;
/** The most a tree's shake can build up to. */
const MAX_SHAKE = 1.2;

export class Flora {
  // ── Boughs: what each is (fixed for the layout)
  boughCount = 0;
  /** the bough it grows from, or -1 for one growing from a trunk or the top edge; parents come before children */
  parent!: Int32Array;
  /** where along its parent it grows, 0 (foot) to 1 (tip) */
  attachAt!: Float32Array;
  length!: Float32Array;
  /** its angle to its parent at rest (to the screen's x axis for a root bough) */
  restAngle!: Float32Array;
  /** 0 for a bough from a trunk or the top edge, 1 and 2 for its limbs and twigs */
  depth!: Uint8Array;
  /** its own offset in the wind's timing and its flutter, s */
  phase!: Float32Array;
  /** how far (radians) it swings per unit of push */
  swayAmount!: Float32Array;
  /** its sideways bow, as a share of its length (signed) */
  bend!: Float32Array;
  /** how thick it is drawn: the half-width scale of the bough master, screen px */
  width!: Float64Array;
  /** the trunk it grows on, or -1 for the canopy along the top edge */
  tree!: Int16Array;
  /** the foot of a root bough (parent -1), screen px */
  rootX!: Float32Array;
  rootY!: Float32Array;
  /** the root bough each bough hangs from */
  rootOf!: Int32Array;
  /** every bough, depth 0 first, then 1, then 2, each in index order: the order they are inked in */
  byDepth!: Int32Array;

  // ── Boughs: where each is this frame
  baseX!: Float32Array;
  baseY!: Float32Array;
  /** the control point of its centreline (a quadratic Bezier from base to tip) */
  controlX!: Float32Array;
  controlY!: Float32Array;
  tipX!: Float32Array;
  tipY!: Float32Array;
  angle!: Float32Array;
  /** the wind's push at its base, less REST_PUSH */
  push!: Float32Array;

  // ── Leaves: what each is
  leafCount = 0;
  /** the bough it grows on, and how far along it (0-1) */
  leafBough!: Int32Array;
  leafAt!: Float32Array;
  /** its angle to its bough at rest */
  leafRestAngle!: Float32Array;
  /** its length, screen px (the leaf masters are 20 units long) */
  leafSize!: Float32Array;
  /** its offset in the flutter, s; also decides which leaves winter keeps (see world/canopy.ts) */
  leafPhase!: Float32Array;
  /** 1 for a leaf that turns violet (in autumn and spring; one in nine of them all year) */
  leafCanBeViolet!: Uint8Array;
  // ── Leaves: where each is this frame
  leafX!: Float32Array;
  leafY!: Float32Array;
  leafAngle!: Float32Array;

  // ── The ground: grass tufts along the bottom, ferns, pebbles and puddles
  tuftCount = 0;
  tuftX!: Float32Array;
  tuftHeight!: Float32Array;
  /** 1 for a tuft under the column, which the front layer draws over the sheet */
  tuftInFront!: Uint8Array;
  tuftPhase!: Float32Array;
  /** its lean this frame (radians, before the painter's scale) and how fast that is changing */
  tuftLean!: Float32Array;
  tuftLeanSpeed!: Float32Array;
  fernCount = 0;
  fernX!: Float32Array;
  fernHeight!: Float32Array;
  /** -1 or 1: which way it arches */
  fernFacing!: Float32Array;
  fernPhase!: Float32Array;
  fernLean!: Float32Array;
  /** x, y, radius of each pebble, flat, screen px */
  pebbles: number[] = [];
  puddles: { x: number; y: number; rx: number; ry: number }[] = [];

  trunks: Trunk[] = [];
  /** how hard each tree is shaking (0-MAX_SHAKE) */
  shake!: Float32Array;
  /** the bough the owl sits on (an inward limb at a comfortable height), how far along it, and its side */
  owlBough = -1;
  owlBoughAt = 0.68;
  owlFacing = 1;
  /** the trunk the woodpecker clings to, and where on it it starts (screen px down the page) */
  peckerTrunk = 0;
  peckerHomeY = 0;

  constructor(readonly layout: Layout, seed: number) {
    growFlora(this, layout, seed);
  }

  /** The point at `at` (0-1) along bough i this frame, into out[o], out[o + 1]. */
  pointOn(i: number, at: number, out: Float32Array, o: number) {
    const rest = 1 - at;
    const a = rest * rest, b = 2 * rest * at, c = at * at;
    out[o] = a * this.baseX[i] + b * this.controlX[i] + c * this.tipX[i];
    out[o + 1] = a * this.baseY[i] + b * this.controlY[i] + c * this.tipY[i];
  }

  private point = new Float32Array(2);

  /** The trunk's centreline x at screen y. */
  trunkXAt(t: Trunk, y: number): number {
    const f = clamp((t.footY - y) / (t.footY - t.topY), 0, 1);
    const m = 1 - f;
    return m * m * t.footX + 2 * m * f * t.bendX + f * f * t.topX;
  }

  /** The trunk nearest the clearing on a side (the last one grown there). */
  innerTrunk(side: number): Trunk {
    return this.trunks.filter((trunk) => trunk.side === side).reduce((a, b) => (b.footX * side < a.footX * side ? b : a));
  }

  /** The trunk's width at screen y. */
  trunkWidthAt(t: Trunk, y: number): number {
    return lerp(t.footWidth, t.topWidth, clamp((t.footY - y) / (t.footY - t.topY), 0, 1));
  }

  /** Nudge a tree so its boughs shiver and drop leaves. */
  shakeTree(tree: number, amount: number) {
    if (tree >= 0 && tree < this.shake.length) this.shake[tree] = Math.min(MAX_SHAKE, this.shake[tree] + amount);
  }

  /** The trunk nearest x on the given side (or either side), or -1. */
  trunkNear(x: number, side = 0): number {
    let best = -1, bestDistance = 1e9;
    for (let i = 0; i < this.trunks.length; i++) {
      const t = this.trunks[i];
      if (side && t.side !== side) continue;
      const d = Math.abs(t.footX - x);
      if (d < bestDistance) { bestDistance = d; best = i; }
    }
    return best;
  }

  /** Pose every bough, leaf, tuft and fern for time t, dt s after the last; the cursor at (pointerX, pointerY). */
  simulate(t: number, dt: number, wind: Wind, pointerX: number, pointerY: number) {
    const { boughCount, parent, attachAt, length, restAngle, phase, swayAmount, bend, tree, rootX, rootY } = this;
    const { baseX, baseY, controlX, controlY, tipX, tipY, angle, push, shake, point } = this;
    const decay = Math.max(0, 1 - dt * SHAKE_DECAY_PER_S);
    for (let i = 0; i < shake.length; i++) shake[i] *= decay;

    for (let i = 0; i < boughCount; i++) {
      const p = parent[i];
      let parentAngle = 0;
      if (p < 0) {
        baseX[i] = rootX[i]; baseY[i] = rootY[i];
      } else {
        this.pointOn(p, attachAt[i], point, 0);
        baseX[i] = point[0]; baseY[i] = point[1];
        parentAngle = angle[p];
      }
      const tr = tree[i];
      const shiver = tr >= 0 ? shake[tr] * Math.sin(t * SHAKE_RATE + phase[i] * SHAKE_PHASE_SPREAD) : 0;
      const w = wind.at(baseX[i], t - phase[i] * WIND_LAG_PER_PHASE) - REST_PUSH;
      push[i] = w;
      const rest = parentAngle + restAngle[i];
      const sin = Math.sin(rest);
      const lever = sin < 0 ? Math.max(MIN_LEVER, -sin) : Math.min(-MIN_LEVER, -sin);
      const flutter = signedNoise(t * FLUTTER_RATE + phase[i] * FLUTTER_PHASE_SPREAD) * FLUTTER;
      const a = rest + swayAmount[i] * (w * lever + flutter * (FLUTTER_CALM + Math.max(0, w) * FLUTTER_PER_PUSH) + shiver * SHAKE_SWING);
      angle[i] = a;
      const cos = Math.cos(a), sinA = Math.sin(a), l = length[i];
      tipX[i] = baseX[i] + l * cos; tipY[i] = baseY[i] + l * sinA;
      const bow = bend[i] * l;
      controlX[i] = (baseX[i] + tipX[i]) * 0.5 - sinA * bow;
      controlY[i] = (baseY[i] + tipY[i]) * 0.5 + cos * bow;
    }

    const { leafCount, leafBough, leafAt, leafRestAngle, leafPhase, leafX, leafY, leafAngle } = this;
    for (let j = 0; j < leafCount; j++) {
      const b = leafBough[j];
      this.pointOn(b, leafAt[j], point, 0);
      leafX[j] = point[0]; leafY[j] = point[1];
      const w = Math.max(0, push[b]);
      leafAngle[j] = angle[b] + leafRestAngle[j]
        + Math.sin(t * (LEAF_FLUTTER_RATE + w * LEAF_FLUTTER_RATE_PER_PUSH) + leafPhase[j]) * (LEAF_FLUTTER + LEAF_FLUTTER_PER_PUSH * w);
    }

    // Grass: wind lean plus a spring-return part where the cursor passes.
    const H = this.layout.H;
    const reach = CURSOR_REACH + CURSOR_REACH_PER_ZOOM * this.layout.zoom;
    const step = Math.min(dt, SPRING_MAX_STEP);
    const near = pointerY > H - reach * CURSOR_HEIGHT_REACHES && pointerY < H + GROUND_BELOW;
    for (let i = 0; i < this.tuftCount; i++) {
      const x = this.tuftX[i];
      let target = TUFT_WIND_LEAN * wind.at(x, t) + TUFT_FLUTTER * signedNoise(t * TUFT_FLUTTER_RATE + this.tuftPhase[i]);
      if (near) {
        const dx = x - pointerX;
        if (dx > -reach && dx < reach) {
          const k = 1 - Math.abs(dx) / reach;
          target += (dx < 0 ? -1 : 1) * k * k * TUFT_CURSOR_LEAN;
        }
      }
      this.tuftLeanSpeed[i] += (target - this.tuftLean[i]) * TUFT_SPRING * step;
      this.tuftLeanSpeed[i] *= Math.max(0, 1 - TUFT_DAMPING * step);
      this.tuftLean[i] += this.tuftLeanSpeed[i] * step;
    }
    for (let i = 0; i < this.fernCount; i++) {
      const x = this.fernX[i];
      let target = FERN_WIND_LEAN * wind.at(x, t) + FERN_FLUTTER * signedNoise(t * FERN_FLUTTER_RATE + this.fernPhase[i]);
      if (near) {
        const dx = x - pointerX;
        if (dx > -reach && dx < reach) target += (dx < 0 ? -1 : 1) * (1 - Math.abs(dx) / reach) * FERN_CURSOR_LEAN;
      }
      this.fernLean[i] += (target - this.fernLean[i]) * Math.min(1, step * FERN_FOLLOW_PER_S);
    }
  }
}
