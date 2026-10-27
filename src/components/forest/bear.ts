// The bear. Summoned by typing "bears" (or clicking "go bears!" on the home
// page), and very rarely wanders through on its own. It ambles in from the
// left with a proper pacing gait — same-side legs together, the way bears
// actually walk — head bobbing, ears twitching, eye on the cursor. Halfway it
// reaches the right-hand tree, turns, rears up and scratches its back on the
// trunk (which shivers and sheds leaves), drops back down and carries on out
// of frame.
//
// Drawn in local coordinates with the hind hip at the origin and the bear
// facing +x; a scale(dir, 1) flips it. Limbs are drawn as a bg-coloured
// stroke under an ink stroke, so overlapping parts read as clean inked
// shapes rather than a tangle of lines.

import { TAU, clamp, lerp } from './rng';
import type { Flora } from './flora';
import type { Palette } from './palette';

const enum S { Idle, Walk, Turn, Rear, Scratch, Drop, TurnBack, WalkOut }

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

  get active() { return this.state !== S.Idle; }

  trigger() {
    if (this.state !== S.Idle) return;
    const F = this.flora, L = F.L, u = L.u;
    this.state = S.Walk;
    this.dir = 1;
    this.x = -40 * u;
    this.phase = 0;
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
    const i = this.pawN++ % 10;
    this.pawX[i] = this.x + (stride % 2 ? 32 : 2) * u;
    this.pawY[i] = H - 1;
    this.pawAge[i] = 0;
  }

  private drawPaws(ctx: CanvasRenderingContext2D, ink: string, dt: number) {
    const u = this.flora.L.u;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 0.9;
    for (let i = 0; i < 10; i++) {
      if (this.pawAge[i] >= 5) continue;
      this.pawAge[i] += dt;
      const a = Math.max(0, 1 - this.pawAge[i] / 5) * 0.45;
      ctx.globalAlpha = a;
      const x = this.pawX[i], y = this.pawY[i];
      ctx.beginPath();
      ctx.ellipse(x, y, 2.3 * u, 1.3 * u, 0, 0, TAU);
      for (let k = -1; k <= 1; k++) {
        ctx.moveTo(x + k * 1.7 * u + 0.6 * u, y - 2.3 * u + Math.abs(k) * 0.4 * u);
        ctx.arc(x + k * 1.7 * u, y - 2.3 * u + Math.abs(k) * 0.4 * u, 0.6 * u, 0, TAU);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  draw(ctx: CanvasRenderingContext2D, ink: string, px: number, py: number, t: number, dt: number) {
    this.drawPaws(ctx, ink, dt);
    if (this.state === S.Idle) return;
    const L = this.flora.L, u = L.u, pal = this.pal;
    const ground = L.H - 1;
    const BL = 50 * u, BH = 28 * u, LEG = 20 * u, HR = 12.5 * u;
    const walking = this.state === S.Walk || this.state === S.WalkOut;
    const scratching = this.state === S.Scratch;
    const ph = this.phase;
    // squash-flip on the turn
    const flip = this.turn > 0 ? Math.cos(this.turn * Math.PI) : 1;
    const sx = this.dir * flip;
    const shimmy = scratching ? Math.sin(t * 9) : 0;

    const hipX = this.x;
    const hipY = ground - LEG - (walking ? Math.abs(Math.sin(ph * 1)) * 1.2 * u : 0) - (scratching ? (shimmy + 1) * 2.2 * u : 0);

    ctx.save();
    ctx.translate(hipX, hipY);
    ctx.scale(sx === 0 ? 0.001 : sx, 1);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = 0.84;

    const limb = (x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, w: number, near: boolean) => {
      ctx.beginPath();
      ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2);
      ctx.strokeStyle = ink; ctx.lineWidth = w + 2.2; ctx.globalAlpha = near ? 0.84 : 0.55; ctx.stroke();
      ctx.strokeStyle = pal.bg; ctx.lineWidth = w; ctx.globalAlpha = 1; ctx.stroke();
      // paw
      ctx.fillStyle = pal.bg; ctx.strokeStyle = ink; ctx.lineWidth = 1.1; ctx.globalAlpha = near ? 0.84 : 0.55;
      ctx.beginPath();
      ctx.ellipse(x2 + 1.5 * u, y2, 3.6 * u, 2.2 * u, 0, 0, TAU);
      ctx.fill(); ctx.stroke();
    };

    // A walking leg: upper segment swings, lower bends on the forward swing.
    const legPts = (hx: number, hy: number, phase: number, out: number[]) => {
      const sw = walking ? Math.sin(phase) * 0.5 : 0;
      const bend = walking ? Math.max(0, Math.sin(phase - 0.6)) * 0.8 : 0;
      const l1 = LEG * 0.5, l2 = LEG * 0.55;
      const kx = hx + Math.sin(sw) * l1, ky = hy + Math.cos(sw) * l1;
      const a2 = sw - bend;
      out[0] = kx; out[1] = ky;
      out[2] = kx + Math.sin(a2) * l2; out[3] = Math.min(ground - hipY, ky + Math.cos(a2) * l2);
    };
    const p = this.tmp;
    const legW = 7.5 * u;

    // Hind legs stay planted on the ground while rearing: drawn unrotated.
    const rear = this.rear;
    legPts(0, 0, ph + Math.PI + 0.35, p);
    limb(0, 0, p[0], p[1], p[2], p[3], legW, false);
    if (rear < 0.02) {
      legPts(BL * 0.64, 0, ph + Math.PI, p);
      limb(BL * 0.64, 0, p[0], p[1], p[2], p[3], legW, false);
    }

    // Everything from the hips up rotates about the hind hip when rearing.
    ctx.save();
    ctx.rotate(-1.25 * rear);
    const cx = BL * 0.32, cy = -BH * 0.2; // body centre relative to hind hip

    // front far leg (dangles when reared)
    if (rear >= 0.02) {
      const a = lerp(0, 1.1, rear), b = lerp(0, -1.9, rear);
      const kx = BL * 0.64 + Math.sin(a) * LEG * 0.5, ky = Math.cos(a) * LEG * 0.5;
      limb(BL * 0.64, 0, kx, ky, kx + Math.sin(a + b) * LEG * 0.5, ky + Math.cos(a + b) * LEG * 0.5, legW, false);
    }

    // body
    const bob = walking ? Math.sin(ph * 2) * 0.6 * u : 0;
    ctx.save();
    ctx.translate(cx, cy + bob);
    ctx.rotate(walking ? Math.sin(ph * 2 + 1) * 0.02 : scratching ? shimmy * 0.03 : 0);
    ctx.fillStyle = pal.bg;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.25;
    ctx.globalAlpha = 0.84;
    ctx.beginPath();
    ctx.moveTo(-0.48 * BL, 0.05 * BH);
    ctx.bezierCurveTo(-0.58 * BL, -0.5 * BH, -0.25 * BL, -0.6 * BH, 0.02 * BL, -0.52 * BH);
    ctx.bezierCurveTo(0.22 * BL, -0.66 * BH, 0.46 * BL, -0.5 * BH, 0.52 * BL, -0.15 * BH);
    ctx.bezierCurveTo(0.58 * BL, 0.15 * BH, 0.46 * BL, 0.5 * BH, 0.2 * BL, 0.52 * BH);
    ctx.bezierCurveTo(-0.1 * BL, 0.62 * BH, -0.42 * BL, 0.52 * BH, -0.48 * BL, 0.05 * BH);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // fur ticks along the back and belly
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const f = -0.38 + k * 0.15;
      ctx.moveTo(f * BL, -0.48 * BH + Math.abs(f) * 0.2 * BH);
      ctx.lineTo((f - 0.05) * BL, -0.36 * BH + Math.abs(f) * 0.2 * BH);
    }
    for (let k = 0; k < 4; k++) {
      const f = -0.3 + k * 0.17;
      ctx.moveTo(f * BL, 0.5 * BH - Math.abs(f) * 0.15 * BH);
      ctx.lineTo((f - 0.05) * BL, 0.36 * BH - Math.abs(f) * 0.15 * BH);
    }
    ctx.stroke();
    // tail nub
    ctx.globalAlpha = 0.84;
    ctx.beginPath();
    ctx.arc(-0.5 * BL, -0.08 * BH, 0.09 * BH, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // front near leg
    if (rear < 0.02) {
      legPts(BL * 0.64, 0, ph + 0.35, p);
      limb(BL * 0.64, 0, p[0], p[1], p[2], p[3], legW, true);
    } else {
      const a = lerp(0, 1.3, rear), b = lerp(0, -2.1, rear);
      const kx = BL * 0.6 + Math.sin(a) * LEG * 0.5, ky = Math.cos(a) * LEG * 0.5;
      limb(BL * 0.6, 0, kx, ky, kx + Math.sin(a + b) * LEG * 0.5, ky + Math.cos(a + b) * LEG * 0.5, legW, true);
    }

    // head
    const hx = cx + 0.5 * BL + 0.25 * HR, hy = cy - 0.42 * BH - 0.25 * HR + bob * 1.4;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate((walking ? Math.sin(ph * 2 + 0.5) * 0.05 : 0) + (scratching ? -0.35 + shimmy * 0.04 : 0));
    ctx.fillStyle = pal.bg;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.25;
    ctx.globalAlpha = 0.84;
    // ears (far one first)
    const earTw = this.earTwitch;
    for (const [ex, ey, near] of [[-0.55, -0.72, 0], [0.3, -0.85, 1]] as const) {
      const sq = near ? 1 - 0.35 * Math.sin(earTw * Math.PI) : 1;
      ctx.beginPath();
      ctx.ellipse(ex * HR, ey * HR, 0.34 * HR, 0.34 * HR * sq, 0, 0, TAU);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = pal.violet;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.ellipse(ex * HR, ey * HR + 0.03 * HR, 0.16 * HR, 0.16 * HR * sq, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = pal.bg;
      ctx.globalAlpha = 0.84;
    }
    // skull
    ctx.beginPath();
    ctx.ellipse(0, 0, HR, HR * 0.92, 0, 0, TAU);
    ctx.fill(); ctx.stroke();
    // snout
    ctx.beginPath();
    ctx.ellipse(0.72 * HR, 0.22 * HR, 0.5 * HR, 0.36 * HR, 0.1, 0, TAU);
    ctx.fill(); ctx.stroke();
    // nose
    ctx.fillStyle = pal.violet;
    ctx.beginPath();
    ctx.ellipse(1.1 * HR, 0.1 * HR, 0.17 * HR, 0.13 * HR, 0, 0, TAU);
    ctx.fill();
    // mouth
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(1.02 * HR, 0.3 * HR);
    ctx.quadraticCurveTo(0.9 * HR, 0.52 * HR, 0.68 * HR, 0.42 * HR);
    ctx.stroke();
    // eye: tracks the cursor; squeezes shut with bliss while scratching
    const ex0 = 0.28 * HR, ey0 = -0.12 * HR;
    if (scratching) {
      ctx.beginPath();
      ctx.arc(ex0, ey0 + 0.05 * HR, 0.14 * HR, Math.PI + 0.3, TAU - 0.3);
      ctx.stroke();
    } else {
      let dx = 0, dy = 0;
      if (px > -1000) {
        // cursor into local space (undo the flip)
        const wx = (px - hipX) * sx, wy = py - hipY;
        const ddx = wx - (hx + ex0), ddy = wy - (hy + ey0);
        const d = Math.hypot(ddx, ddy) || 1;
        const k = clamp(d / (200 * u), 0, 1) * 0.06 * HR;
        dx = (ddx / d) * k; dy = (ddy / d) * k;
      }
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(ex0 + dx, ey0 + dy, 0.1 * HR, 0, TAU);
      ctx.fill();
      ctx.fillStyle = pal.text;
      ctx.beginPath();
      ctx.arc(ex0 + dx - 0.035 * HR, ey0 + dy - 0.035 * HR, 0.03 * HR, 0, TAU);
      ctx.fill();
      // brow
      ctx.beginPath();
      ctx.arc(ex0, ey0 - 0.1 * HR, 0.18 * HR, Math.PI + 0.5, TAU - 0.6);
      ctx.stroke();
    }
    ctx.restore(); // head
    ctx.restore(); // rotated upper body

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  private tmp = [0, 0, 0, 0];
}
