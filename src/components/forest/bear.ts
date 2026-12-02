// The bear. Summoned by typing "bears" (or clicking "go bears!" on the home
// page), and very rarely wanders through on its own. It ambles in from the
// left with a proper pacing gait — same-side legs together, the way bears
// actually walk — head bobbing, ears twitching, eye on the cursor. Halfway it
// reaches the right-hand tree, turns, rears up and scratches its back on the
// trunk (which shivers and sheds leaves), drops back down and carries on out
// of frame.
//
// SVG groups use the hind hip as the origin, with +x facing forward.
// Upper legs and paws have separate pivots; the upper body rotates around
// the planted hip for the back scratch. Geometry lives in bear.svg.

import { clamp } from './rng';
import { art, paint, place } from './art';
import type { Flora } from './flora';
import type { Palette } from './palette';

const enum S { Idle, Walk, Turn, Rear, Scratch, Drop, TurnBack, WalkOut, Rest }

const ease = (x: number) => x * x * (3 - 2 * x);
const backOut = (x: number) => { const c = 1.4; const t = x - 1; return 1 + t * t * ((c + 1) * t + c); };

export class Bear {
  private state = S.Idle;
  private x = 0;
  private dir = 1;
  private phase = 0;
  private timer = 0;
  private rear = 0;
  private turn = 0;
  private scratchX = 0;
  private scratchTree = -1;
  private earTwitch = 0;
  private nextTwitch = 0;
  private nextAuto = 900 + Math.random() * 900;
  // paw prints left in the grass, fading
  private pawX = new Float32Array(10);
  private pawY = new Float32Array(10);
  private pawAge = new Float32Array(10).fill(9);
  private pawN = 0;
  private lastStride = 0;

  constructor(private flora: Flora, private pal: Palette) {}

  inspect() {
    return { state: ['idle', 'walk', 'turn', 'rear', 'scratch', 'drop', 'turn-back', 'walk-out', 'rest'][this.state],
      x: this.x, rear: this.rear, phase: this.phase, scratchX: this.scratchX };
  }

  get active() { return this.state !== S.Idle; }

  trigger() {
    if (this.state !== S.Idle) return;
    const F = this.flora, L = F.L, u = L.u;
    this.state = S.Walk;
    this.dir = 1;
    this.x = -40 * u;
    this.phase = 0;
    this.lastStride = 0;
    this.rear = 0;
    this.turn = 0;
    const ti = F.trunkNear(L.W, 1);
    this.scratchTree = ti;
    if (ti >= 0) {
      const tr = F.trunks[ti];
      const y = L.H - 50 * u;
      this.scratchX = F.trunkXAt(tr, y) - F.trunkWAt(tr, y) * 0.5 - 4 * u;
    } else {
      this.scratchX = L.W * 0.62;
    }
  }

  update(dt: number, t: number) {
    const L = this.flora.L, u = L.u;
    for (let i = 0; i < 10; i++) this.pawAge[i] += dt;
    if (this.state === S.Idle) {
      if (t > this.nextAuto) { this.trigger(); this.nextAuto = t + 900 + Math.random() * 1200; }
      return;
    }
    const speed = 92 * u;
    this.earTwitch = Math.max(0, this.earTwitch - dt * 6);
    if (t > this.nextTwitch) { this.earTwitch = 1; this.nextTwitch = t + 1.5 + Math.random() * 4; }

    switch (this.state) {
      case S.Walk:
        this.x += speed * dt;
        this.phase += (speed / (17 * u)) * dt;
        this.stamp(L.H);
        // the hind hip stops a body-length short of the trunk so the back lands on it
        if (this.x >= this.scratchX - 30 * u) { this.state = S.Turn; this.timer = 0; }
        break;
      case S.Turn:
        this.timer += dt;
        this.turn = Math.min(1, this.timer / 0.4);
        if (this.turn >= 1) { this.dir = -1; this.turn = 0; this.state = S.Rear; this.timer = 0; this.x = this.scratchX - 6 * u; }
        break;
      case S.Rear:
        this.timer += dt;
        this.rear = backOut(Math.min(1, this.timer / 0.8));
        if (this.timer >= 0.8) { this.state = S.Scratch; this.timer = 0; }
        break;
      case S.Scratch:
        this.timer += dt;
        this.flora.shakeTree(this.scratchTree, dt * 1.4);
        if (this.timer >= 2.8) { this.state = S.Drop; this.timer = 0; }
        break;
      case S.Drop:
        this.timer += dt;
        this.rear = 1 - ease(Math.min(1, this.timer / 0.55));
        if (this.timer >= 0.55) { this.state = S.TurnBack; this.timer = 0; }
        break;
      case S.TurnBack:
        this.timer += dt;
        this.turn = Math.min(1, this.timer / 0.4);
        if (this.turn >= 1) { this.dir = 1; this.turn = 0; this.state = S.WalkOut; }
        break;
      case S.WalkOut:
        this.x += speed * dt;
        this.phase += (speed / (17 * u)) * dt;
        this.stamp(L.H);
        if (this.x > L.W + 90 * u) this.state = S.Idle;
        break;
    }
  }

  /** Each half-stride a paw lands; leave a print there. */
  private stamp(H: number) {
    const stride = Math.floor(this.phase / Math.PI);
    if (stride === this.lastStride) return;
    this.lastStride = stride;
    const u = this.flora.L.u;
    for (let foot = 0; foot < 2; foot++) {
      const i = this.pawN++ % 10;
      this.pawX[i] = this.x + foot * 51 * .94 * u;
      this.pawY[i] = H - 1 - (stride % 2) * 2 * u;
      this.pawAge[i] = 0;
    }
  }

  drawPaws(ctx: CanvasRenderingContext2D, ink: string) {
    for (let i = 0; i < 10; i++) {
      if (this.pawAge[i] >= 5) continue;
      ctx.globalAlpha = (1 - this.pawAge[i] / 5) * .5;
      place(ctx, art.bear.part('paw'), this.pal, ink,
        this.pawX[i], this.pawY[i] - 3 * this.flora.L.u, 0, this.flora.L.u);
    }
    ctx.globalAlpha = 1;
  }

  /** A summoned reduced-motion bear is a visible planted pose, with no loop. */
  rest() {
    this.trigger();
    this.x = Math.max(50, this.flora.L.colL * .6);
    this.state = S.Rest;
    this.rear = 0;
  }

  /** Out of the den (walking, scratching, resting)? */
  get out() { return this.state !== S.Idle; }
  /** Where the bear is drawn about (screen px), and how far it can reach either side of that. */
  get at(): [number, number] { return [this.x, 125 * this.flora.L.u * .94 + 10]; }
  /** Height above the ground the bear can reach, rearing, screen px. */
  get reach() { return 170 * this.flora.L.u * .94 + 10; }

  draw(ctx: CanvasRenderingContext2D, ink: string, px: number, py: number, t: number, _dt: number) {
    if (this.state === S.Idle) return;
    const L = this.flora.L, s = L.u * .94;
    const walking = this.state === S.Walk || this.state === S.WalkOut;
    const scratch = this.state === S.Scratch && this.rear > .5;
    const ph = this.phase;
    const shimmy = scratch ? Math.sin(t * 9) : 0;
    const flip = this.turn ? Math.cos(this.turn * Math.PI) : 1;
    const bob = walking ? Math.cos(ph * 2) * 1.1 : 0;
    ctx.save();
    ctx.translate(this.x, L.H - 26 * s - 3 - bob * s - (shimmy + (scratch ? 1 : 0)) * 2 * s);
    ctx.scale(this.dir * flip * s, s);
    ctx.globalAlpha = .94;

    // Same-side feet move together. Hind limbs stay beneath the hip on rearing.
    this.leg(ctx, 'hind-far', 4, 0, ph + Math.PI, walking, 0, ink, .62);
    ctx.save(); ctx.rotate(-1.24 * this.rear);
    this.leg(ctx, 'fore-far', 50, -2, ph + Math.PI + .2, walking, this.rear, ink, .62);
    paint(ctx, art.bear.part('body'), this.pal, ink);
    this.leg(ctx, 'fore-near', 51, 0, ph + .2, walking, this.rear, ink, .94);

    // Counter-bob the head. The chin lifts and both lids squeeze during a rub.
    ctx.save(); ctx.translate(69, -27 - bob * .55);
    ctx.rotate(scratch ? -.18 + shimmy * .035 : walking ? Math.sin(ph * 2 + .7) * .045 : 0);
    place(ctx, art.bear.part('ear-far'), this.pal, ink, 1, -21, -.1);
    paint(ctx, art.bear.part('head'), this.pal, ink);
    place(ctx, art.bear.part('ear-near'), this.pal, ink, -10, -20,
      -.1 + Math.sin(this.earTwitch * Math.PI) * .25);
    if (scratch) paint(ctx, art.bear.part('squeezed-eye'), this.pal, ink);
    else place(ctx, art.bear.part('eye'), this.pal, ink,
      px > -1000 ? clamp((px - this.x) / L.W, -1, 1) * this.dir * .7 : 0,
      py > -1000 ? clamp((py - L.H) / L.H, -1, 1) * .6 : 0);
    ctx.restore(); ctx.restore();
    this.leg(ctx, 'hind-near', 0, 0, ph, walking, 0, ink, .94);
    ctx.restore(); ctx.globalAlpha = 1;
  }

  private leg(ctx: CanvasRenderingContext2D, name: string, x: number, y: number,
    phase: number, walking: boolean, rear: number, ink: string, alpha: number) {
    const swing = walking ? Math.sin(phase) : 0;
    const family = name.startsWith('hind') ? 'hind' : 'fore';
    const bend = walking ? Math.max(0, Math.sin(phase - .6)) * -.75 : rear * .95;
    ctx.save(); ctx.translate(x, y);
    ctx.rotate(rear > .02 ? -.9 * rear : swing * .32);
    ctx.globalAlpha = alpha;
    paint(ctx, art.bear.part(family === 'hind' ? 'hind-upper' : 'fore-upper'), this.pal, ink);
    ctx.translate(0, 11); ctx.rotate(bend);
    paint(ctx, art.bear.part(family === 'hind' ? 'hind-shin' : 'fore-shin'), this.pal, ink);
    ctx.restore();
  }
}
