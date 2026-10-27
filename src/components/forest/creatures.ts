// The clearing's residents: an owl on a limb who watches the cursor, a
// woodpecker who taps now and then, fireflies at night, butterflies by day, a
// fox that trots through every few minutes, and a deer at dawn and dusk.
// Each is a tiny state machine plus a pen drawing in local coordinates.

import { TAU, clamp, lerp, noise1, snoise1 } from './rng';
import type { Flora } from './flora';
import type { Palette } from './palette';
import type { Particles } from './particles';
import type { World } from './world';

const FF = 18;
const BF = 3;
const CH = 6;

export class Creatures {
  // owl
  private owlYaw = 0;
  private owlBlink = 0;
  private owlNextBlink = 2.5;
  private owlBlinkT = -1;
  private owlDouble = false;
  private owlHoot = -5;
  owlX = 0;
  owlY = 0;
  // woodpecker
  private peckNext = 14;
  private peckT = -1;
  private peckN = 6;
  private peckLast = -1;
  private chX = new Float32Array(CH);
  private chY = new Float32Array(CH);
  private chVX = new Float32Array(CH);
  private chVY = new Float32Array(CH);
  private chAge = new Float32Array(CH).fill(2);
  // fireflies
  private ffx = new Float32Array(FF);
  private ffy = new Float32Array(FF);
  private ffvx = new Float32Array(FF);
  private ffvy = new Float32Array(FF);
  private ffhx = new Float32Array(FF);
  private ffhy = new Float32Array(FF);
  private ffph = new Float32Array(FF);
  // butterflies
  private bfx = new Float32Array(BF);
  private bfy = new Float32Array(BF);
  private bftx = new Float32Array(BF);
  private bfty = new Float32Array(BF);
  private bfph = new Float32Array(BF);
  private bfNext = new Float32Array(BF);
  // fox
  private foxState = 0; // 0 away, 1 trotting, 2 glancing
  private foxX = 0;
  private foxDir = 1;
  private foxPhase = 0;
  private foxTimer = 0;
  private foxGlance = 0;
  private foxGlanced = false;
  private foxNext = 45 + Math.random() * 60;
  // deer
  private deerState = 0; // 0 hidden, 1 stepping in, 2 grazing, 3 leaving
  private deerX = 0; // how far the nose is inside the frame
  private deerSide = -1;
  private deerDir = 1;
  private deerPhase = 0;
  private deerTimer = 0;
  private deerDip = 0;
  private deerDipTarget = 0;
  private deerDipNext = 0;
  private deerEar = 0;
  private deerNext = 20 + Math.random() * 40;

  constructor(
    private flora: Flora,
    private pal: Palette,
    private glow: HTMLCanvasElement,
    private particles: Particles,
  ) {
    const L = flora.L;
    const gL = L.colL, gR = L.W - L.colR;
    for (let i = 0; i < FF; i++) {
      // Home in a gutter when there is one, else the lower third of the page
      let hx: number, hy: number;
      if (gL > 60 || gR > 60) {
        const left = gL > 60 && (gR <= 60 || i % 2 === 0);
        hx = left ? gL * (0.2 + Math.random() * 0.6) : L.W - gR * (0.2 + Math.random() * 0.6);
        hy = L.H * (0.3 + Math.random() * 0.6);
      } else {
        hx = Math.random() * L.W;
        hy = L.H * (0.55 + Math.random() * 0.4);
      }
      this.ffhx[i] = hx; this.ffhy[i] = hy;
      this.ffx[i] = hx + (Math.random() - 0.5) * 60; this.ffy[i] = hy + (Math.random() - 0.5) * 60;
      this.ffph[i] = Math.random() * 10;
    }
    for (let i = 0; i < BF; i++) {
      this.bfph[i] = Math.random() * 10;
      this.pickButterflyTarget(i);
      this.bfx[i] = this.bftx[i]; this.bfy[i] = this.bfty[i];
      this.bfNext[i] = Math.random() * 4;
    }
  }

  summonFox() { if (this.foxState === 0) this.startFox(); }
  summonDeer() { if (this.deerState === 0) this.startDeer(); }

  private startFox() {
    const L = this.flora.L;
    this.foxState = 1;
    this.foxDir = Math.random() < 0.5 ? 1 : -1;
    this.foxX = this.foxDir > 0 ? -70 * L.u : L.W + 70 * L.u;
    this.foxGlanced = false;
    this.foxGlance = 0;
  }

  private startDeer() {
    const L = this.flora.L;
    const gL = L.colL, gR = L.W - L.colR;
    this.deerSide = gL === gR ? (Math.random() < 0.5 ? -1 : 1) : gL > gR ? -1 : 1;
    this.deerDir = -this.deerSide; // facing into the clearing
    this.deerState = 1;
    this.deerX = -10;
    this.deerTimer = 0;
    this.deerDip = 0; this.deerDipTarget = 0; this.deerDipNext = 2;
  }

  private pickButterflyTarget(i: number) {
    const L = this.flora.L;
    const gL = L.colL, gR = L.W - L.colR;
    let x: number;
    const r = Math.random();
    if (gL > 50 && r < 0.45) x = 10 + Math.random() * (gL - 10);
    else if (gR > 50 && r < 0.9) x = L.W - gR + Math.random() * (gR - 10);
    else x = Math.random() * L.W;
    this.bftx[i] = x;
    this.bfty[i] = L.H * (0.35 + Math.random() * 0.55);
  }

  /** The owl hoots when clicked; returns true if (x,y) hit it. */
  click(x: number, y: number, t: number): boolean {
    const s = 11 * this.flora.L.u;
    if (Math.abs(x - this.owlX) < s * 1.4 && y > this.owlY - s * 3.4 && y < this.owlY + s * 0.5) {
      this.owlHoot = t;
      return true;
    }
    return false;
  }

  update(dt: number, t: number, w: World, px: number, py: number) {
    const F = this.flora, L = F.L, u = L.u;

    // ── Owl: perch position follows the branch; head turns toward the cursor
    if (F.perch >= 0) {
      const tmp = this.tmp;
      F.pointOn(F.perch, F.perchT, tmp, 0);
      this.owlX = tmp[0]; this.owlY = tmp[1];
    }
    const hasPointer = px > -1000;
    const yawTarget = hasPointer ? clamp((px - this.owlX) / (L.W * 0.35), -1, 1) : snoise1(t * 0.15) * 0.4;
    this.owlYaw += (yawTarget - this.owlYaw) * Math.min(1, dt * 3);
    if (this.owlBlinkT < 0 && t > this.owlNextBlink) {
      this.owlBlinkT = 0;
      this.owlDouble = Math.random() < 0.25;
    }
    if (this.owlBlinkT >= 0) {
      this.owlBlinkT += dt;
      const d = this.owlDouble ? 0.5 : 0.26;
      const f = this.owlBlinkT / d;
      this.owlBlink = f < 1 ? Math.pow(Math.sin(f * Math.PI * (this.owlDouble ? 2 : 1)), 2) : 0;
      if (f >= 1) { this.owlBlinkT = -1; this.owlNextBlink = t + 3 + Math.random() * 6; }
    }

    // ── Woodpecker: bursts of taps, each throwing a chip
    if (this.peckT < 0 && t > this.peckNext) {
      this.peckT = 0;
      this.peckN = 4 + Math.floor(Math.random() * 5);
      this.peckLast = -1;
    }
    if (this.peckT >= 0) {
      this.peckT += dt;
      const idx = Math.floor(this.peckT / 0.085);
      if (idx !== this.peckLast && idx < this.peckN) {
        this.peckLast = idx;
        this.chip();
      }
      if (idx >= this.peckN + 3) {
        this.peckT = -1;
        this.peckNext = t + (Math.random() < 0.3 ? 1.5 : 18 + Math.random() * 35);
      }
    }
    for (let i = 0; i < CH; i++) {
      if (this.chAge[i] >= 1) continue;
      this.chAge[i] += dt / 0.7;
      this.chVY[i] += 500 * u * dt;
      this.chX[i] += this.chVX[i] * dt;
      this.chY[i] += this.chVY[i] * dt;
    }

    // ── Fireflies: wander around a home point, drift toward the cursor
    const night = clamp((0.45 - w.daylight) / 0.35, 0, 1) * (1 - w.rain);
    if (night > 0.01) {
      const R = 240 * u;
      for (let i = 0; i < FF; i++) {
        const ph = this.ffph[i];
        let ax = snoise1(t * 0.7 + ph) * 60 + (this.ffhx[i] - this.ffx[i]) * 0.35;
        let ay = snoise1(t * 0.6 + ph + 50) * 60 + (this.ffhy[i] - this.ffy[i]) * 0.35;
        if (hasPointer) {
          const dx = px - this.ffx[i], dy = py - this.ffy[i];
          const d = Math.hypot(dx, dy);
          if (d < R && d > 1) {
            const k = (1 - d / R) * 90 * (d > 40 * u ? 1 : -1.5);
            ax += (dx / d) * k; ay += (dy / d) * k;
          }
        }
        this.ffvx[i] = (this.ffvx[i] + ax * dt) * 0.985;
        this.ffvy[i] = (this.ffvy[i] + ay * dt) * 0.985;
        this.ffx[i] += this.ffvx[i] * dt;
        this.ffy[i] += this.ffvy[i] * dt;
      }
    }

    // ── Butterflies: wander between targets with a bobbing flight
    const day = clamp((w.daylight - 0.45) / 0.3, 0, 1) * (1 - w.rain);
    if (day > 0.01 && w.season !== 'winter') {
      for (let i = 0; i < BF; i++) {
        if (t > this.bfNext[i]) { this.pickButterflyTarget(i); this.bfNext[i] = t + 3 + Math.random() * 5; }
        const k = Math.min(1, dt * 0.9);
        this.bfx[i] += (this.bftx[i] - this.bfx[i]) * k + snoise1(t * 1.3 + this.bfph[i]) * 30 * dt;
        this.bfy[i] += (this.bfty[i] - this.bfy[i]) * k + Math.sin(t * 7 + this.bfph[i]) * 22 * dt;
      }
    }

    // ── Fox
    if (this.foxState === 0) {
      if (t > this.foxNext) { this.startFox(); this.foxNext = t + 150 + Math.random() * 180; }
    } else if (this.foxState === 1) {
      const speed = 95 * u;
      this.foxX += speed * this.foxDir * dt;
      this.foxPhase += (speed / (14 * u)) * dt;
      this.foxGlance = Math.max(0, this.foxGlance - dt * 2.5);
      const mid = this.foxX > L.W * 0.4 && this.foxX < L.W * 0.6;
      if (mid && !this.foxGlanced) {
        this.foxGlanced = true;
        this.foxState = 2;
        this.foxTimer = 0;
      }
      if (this.foxX < -90 * u || this.foxX > L.W + 90 * u) { this.foxState = 0; this.foxNext = t + 150 + Math.random() * 180; }
    } else {
      this.foxTimer += dt;
      this.foxGlance = Math.min(1, this.foxGlance + dt * 3);
      if (this.foxTimer > 1.5) this.foxState = 1;
    }

    // ── Deer: only around sunrise / sunset
    const twilight = Math.max(w.dawn, w.dusk);
    if (this.deerState === 0) {
      if (twilight > 0.15 && t > this.deerNext) { this.startDeer(); this.deerNext = t + 200 + Math.random() * 160; }
    } else {
      const ds = this.deerScale();
      const full = 7 * ds;
      const gutter = this.deerSide < 0 ? L.colL : L.W - L.colR;
      const stand = Math.min(gutter - 4, full + 1.5 * ds);
      if (this.deerState === 1) {
        this.deerX += 3.2 * ds * dt;
        this.deerPhase += 3.2 * dt;
        if (this.deerX >= stand) { this.deerState = 2; this.deerTimer = 10 + Math.random() * 10; this.deerDipNext = 1 + Math.random() * 2; }
      } else if (this.deerState === 2) {
        this.deerTimer -= dt;
        this.deerDipNext -= dt;
        if (this.deerDipNext < 0) {
          this.deerDipTarget = this.deerDipTarget > 0.5 ? 0 : 1;
          this.deerDipNext = this.deerDipTarget > 0.5 ? 2.5 + Math.random() * 3 : 1.5 + Math.random() * 3;
        }
        this.deerDip += (this.deerDipTarget - this.deerDip) * Math.min(1, dt * 2.2);
        this.deerEar = Math.max(0, this.deerEar - dt * 4);
        if (Math.random() < dt * 0.4) this.deerEar = 1;
        if (this.deerTimer <= 0 || twilight < 0.05) { this.deerState = 3; this.deerDir = -this.deerDir; }
      } else {
        this.deerDip += (0 - this.deerDip) * Math.min(1, dt * 3);
        this.deerX -= 3.6 * ds * dt;
        this.deerPhase += 3.4 * dt;
        if (this.deerX < -full - 3 * ds) this.deerState = 0;
      }
    }
  }

  private tmp = new Float32Array(2);

  private chip() {
    const F = this.flora, L = F.L, u = L.u;
    for (let i = 0; i < CH; i++) {
      if (this.chAge[i] < 1) continue;
      const tr = F.trunks[F.peckTrunk];
      const side = -tr.side;
      const x = F.trunkXAt(tr, F.peckY) + side * F.trunkWAt(tr, F.peckY) * 0.5;
      this.chAge[i] = 0;
      this.chX[i] = x; this.chY[i] = F.peckY;
      this.chVX[i] = side * (30 + Math.random() * 60) * u;
      this.chVY[i] = -(40 + Math.random() * 60) * u;
      return;
    }
  }

  /** Owl, woodpecker, fireflies, butterflies — drawn under the column scrim. */
  drawMid(ctx: CanvasRenderingContext2D, ink: string, alpha: number, w: World, t: number, px: number, py: number) {
    const F = this.flora, L = F.L, u = L.u, pal = this.pal;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // ── Fireflies
    const night = clamp((0.45 - w.daylight) / 0.35, 0, 1) * (1 - w.rain);
    if (night > 0.01) {
      ctx.fillStyle = pal.violet;
      for (let i = 0; i < FF; i++) {
        const p = 0.5 + 0.5 * Math.sin(t * (1.1 + (i % 5) * 0.25) + this.ffph[i] * 3);
        const a = p * p * p * night;
        if (a < 0.02) continue;
        const x = this.ffx[i], y = this.ffy[i];
        const r = (7 + 5 * p) * u;
        ctx.globalAlpha = a * 0.6;
        ctx.drawImage(this.glow, x - r, y - r, r * 2, r * 2);
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.arc(x, y, 1.1 * u, 0, TAU);
        ctx.fill();
      }
    }

    // ── Butterflies
    const day = clamp((w.daylight - 0.45) / 0.3, 0, 1) * (1 - w.rain);
    if (day > 0.01 && w.season !== 'winter') {
      const n = w.season === 'autumn' ? 2 : BF;
      ctx.strokeStyle = pal.violet;
      ctx.fillStyle = pal.violet;
      ctx.lineWidth = 0.9;
      const s = 5.5 * u;
      for (let i = 0; i < n; i++) {
        const flap = Math.cos(t * 16 + this.bfph[i] * 4);
        const dir = this.bftx[i] > this.bfx[i] ? 1 : -1;
        ctx.save();
        ctx.translate(this.bfx[i], this.bfy[i]);
        ctx.rotate(dir * 0.35 + Math.sin(t * 2 + this.bfph[i]) * 0.2);
        ctx.globalAlpha = alpha * day * 0.85;
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.5);
        ctx.lineTo(0, s * 0.5);
        ctx.stroke();
        for (const side of [-1, 1]) {
          const sx = side * (0.25 + 0.75 * Math.abs(flap));
          ctx.save();
          ctx.scale(sx, 1);
          ctx.beginPath();
          ctx.moveTo(0, -s * 0.2);
          ctx.quadraticCurveTo(s * 1.4, -s * 1.3, s * 1.2, -s * 0.1);
          ctx.quadraticCurveTo(s * 1.1, s * 0.9, 0, s * 0.3);
          ctx.globalAlpha = alpha * day * 0.14;
          ctx.fill();
          ctx.globalAlpha = alpha * day * 0.85;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(s * 0.75, -s * 0.45, s * 0.14, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }
    }

    // ── Owl
    if (F.perch >= 0) {
      const s = 11 * u;
      const x = this.owlX, y = this.owlY;
      const yaw = this.owlYaw * F.perchSide;
      const hootAge = t - this.owlHoot;
      const puff = hootAge < 0.6 ? 1 + 0.12 * Math.sin((hootAge / 0.6) * Math.PI) : 1;
      ctx.strokeStyle = ink;
      ctx.fillStyle = pal.bg;
      ctx.lineWidth = 1;
      ctx.globalAlpha = alpha * 0.9;
      // body
      ctx.beginPath();
      ctx.ellipse(x, y - 1.25 * s, 0.82 * s * puff, 1.2 * s * puff, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      // breast chevrons
      ctx.globalAlpha = alpha * 0.5;
      ctx.beginPath();
      for (let r = 0; r < 3; r++) {
        for (let c = -1; c <= 1; c++) {
          const cx = x + c * 0.36 * s + (r % 2) * 0.18 * s, cy = y - 1.5 * s + r * 0.42 * s;
          ctx.moveTo(cx - 0.14 * s, cy - 0.1 * s);
          ctx.lineTo(cx, cy + 0.06 * s);
          ctx.lineTo(cx + 0.14 * s, cy - 0.1 * s);
        }
      }
      ctx.stroke();
      // wing lines
      ctx.globalAlpha = alpha * 0.7;
      ctx.beginPath();
      ctx.moveTo(x - 0.75 * s, y - 1.6 * s);
      ctx.quadraticCurveTo(x - 0.55 * s, y - 0.9 * s, x - 0.35 * s, y - 0.25 * s);
      ctx.moveTo(x + 0.75 * s, y - 1.6 * s);
      ctx.quadraticCurveTo(x + 0.55 * s, y - 0.9 * s, x + 0.35 * s, y - 0.25 * s);
      ctx.stroke();
      // feet
      ctx.beginPath();
      for (const fx of [-0.3, 0.3]) {
        for (const k of [-1, 0, 1]) {
          ctx.moveTo(x + fx * s, y - 0.1 * s);
          ctx.lineTo(x + fx * s + k * 0.14 * s, y + 0.2 * s);
        }
      }
      ctx.stroke();
      // head (turned by yaw: features slide, far ear tuft shrinks)
      const hx = x + yaw * 0.12 * s, hy = y - 2.5 * s - Math.sin(t * 1.3) * 0.5;
      ctx.globalAlpha = alpha * 0.9;
      ctx.beginPath();
      ctx.ellipse(hx, hy, 0.8 * s, 0.72 * s, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      // ear tufts
      ctx.beginPath();
      for (const side of [-1, 1]) {
        const k = 1 - 0.45 * Math.max(0, side * yaw);
        const bx = hx + side * 0.55 * s, by = hy - 0.45 * s;
        ctx.moveTo(bx - side * 0.2 * s, by + 0.1 * s);
        ctx.lineTo(bx + side * 0.25 * s * k, by - 0.55 * s * k);
        ctx.lineTo(bx + side * 0.05 * s, by + 0.2 * s);
      }
      ctx.stroke();
      // facial disc
      ctx.globalAlpha = alpha * 0.45;
      ctx.beginPath();
      ctx.arc(hx - 0.32 * s + yaw * 0.2 * s, hy + 0.05 * s, 0.36 * s, 0.6, Math.PI * 2 - 0.6);
      ctx.moveTo(hx + 0.32 * s + yaw * 0.2 * s + 0.36 * s * Math.cos(Math.PI - 0.6), hy + 0.05 * s + 0.36 * s * Math.sin(Math.PI - 0.6));
      ctx.arc(hx + 0.32 * s + yaw * 0.2 * s, hy + 0.05 * s, 0.36 * s, Math.PI + 0.6, Math.PI - 0.6);
      ctx.stroke();
      // eyes
      const blink = this.owlBlink;
      const er = 0.21 * s;
      const glowN = clamp((0.5 - w.daylight) / 0.4, 0, 1);
      for (const side of [-1, 1]) {
        const ex = hx + (side * 0.3 + yaw * 0.2) * s, ey = hy + 0.05 * s;
        const open = 1 - blink;
        if (glowN > 0) {
          ctx.globalAlpha = alpha * glowN * 0.35 * open;
          ctx.drawImage(this.glow, ex - er * 2.2, ey - er * 2.2, er * 4.4, er * 4.4);
        }
        ctx.globalAlpha = alpha * 0.95;
        ctx.strokeStyle = ink;
        ctx.fillStyle = pal.bg;
        ctx.beginPath();
        ctx.ellipse(ex, ey, er, Math.max(0.06 * s, er * open), 0, 0, TAU);
        ctx.fill();
        ctx.stroke();
        if (open > 0.25) {
          // pupil drifts toward the cursor
          let dx = 0, dy = 0;
          if (px > -1000) {
            const ddx = px - ex, ddy = py - ey, d = Math.hypot(ddx, ddy) || 1;
            dx = (ddx / d) * er * 0.4; dy = (ddy / d) * er * 0.3;
          }
          ctx.fillStyle = glowN > 0.5 ? pal.violet : ink;
          ctx.beginPath();
          ctx.arc(ex + dx, ey + dy, er * 0.42 * open, 0, TAU);
          ctx.fill();
          ctx.fillStyle = pal.text;
          ctx.globalAlpha = alpha * 0.9;
          ctx.beginPath();
          ctx.arc(ex + dx - er * 0.15, ey + dy - er * 0.18, er * 0.12, 0, TAU);
          ctx.fill();
        }
      }
      // beak
      ctx.strokeStyle = ink;
      ctx.globalAlpha = alpha * 0.9;
      ctx.beginPath();
      ctx.moveTo(hx + yaw * 0.2 * s - 0.08 * s, hy + 0.28 * s);
      ctx.lineTo(hx + yaw * 0.2 * s, hy + 0.45 * s);
      ctx.lineTo(hx + yaw * 0.2 * s + 0.08 * s, hy + 0.28 * s);
      ctx.stroke();
      // hoot: two little arcs ringing out
      if (hootAge > 0 && hootAge < 1.1) {
        const f = hootAge / 1.1;
        ctx.globalAlpha = alpha * (1 - f) * 0.8;
        ctx.beginPath();
        const rr = (0.6 + f * 1.6) * s;
        ctx.arc(hx + yaw * 0.2 * s, hy + 0.4 * s, rr, -0.5, 0.5);
        ctx.arc(hx + yaw * 0.2 * s, hy + 0.4 * s, rr * 0.7, -0.4, 0.4);
        ctx.stroke();
      }
    }

    // ── Woodpecker
    {
      const tr = F.trunks[F.peckTrunk];
      const side = -tr.side; // clings to the side facing the clearing
      const s = 6.5 * u;
      const ty = F.peckY;
      const tx = F.trunkXAt(tr, ty) + side * F.trunkWAt(tr, ty) * 0.5;
      const idx = this.peckT >= 0 ? this.peckT / 0.085 : -1;
      const tap = idx >= 0 && idx < this.peckN ? Math.pow(Math.sin((idx % 1) * Math.PI), 1.5) : 0;
      const idle = snoise1(t * 0.6 + 3) * 0.08;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.scale(side, 1); // local +x points away from the trunk
      ctx.strokeStyle = ink;
      ctx.fillStyle = pal.bg;
      ctx.lineWidth = 0.95;
      ctx.globalAlpha = alpha * 0.9;
      // tail propped on the bark
      ctx.beginPath();
      ctx.moveTo(0.6 * s, 1.6 * s);
      ctx.lineTo(0.1 * s, 3.2 * s);
      ctx.moveTo(0.9 * s, 1.7 * s);
      ctx.lineTo(0.5 * s, 3.3 * s);
      ctx.stroke();
      // body, leaning in toward the trunk
      ctx.beginPath();
      ctx.ellipse(0.9 * s, 0.3 * s, 0.75 * s, 1.5 * s, 0.35, 0, TAU);
      ctx.fill();
      ctx.stroke();
      // wing bars
      ctx.globalAlpha = alpha * 0.5;
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        ctx.moveTo(1.1 * s, (-0.4 + k * 0.5) * s);
        ctx.lineTo(1.55 * s, (-0.1 + k * 0.5) * s);
      }
      ctx.stroke();
      // feet
      ctx.beginPath();
      ctx.moveTo(0.4 * s, 1.3 * s); ctx.lineTo(0, 1.6 * s);
      ctx.moveTo(0.5 * s, 1.6 * s); ctx.lineTo(0.05 * s, 2.0 * s);
      ctx.stroke();
      // head pivots at the shoulder; a tap is a quick nod into the trunk
      ctx.globalAlpha = alpha * 0.9;
      ctx.translate(0.75 * s, -1.0 * s);
      ctx.rotate(-(tap * 0.75 + idle) );
      ctx.beginPath();
      ctx.ellipse(0, -0.2 * s, 0.55 * s, 0.5 * s, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      // beak toward the trunk (local -x)
      ctx.beginPath();
      ctx.moveTo(-0.45 * s, -0.25 * s);
      ctx.lineTo(-1.25 * s, -0.05 * s);
      ctx.lineTo(-0.45 * s, 0.05 * s);
      ctx.stroke();
      // crest in violet
      ctx.strokeStyle = pal.violet;
      ctx.fillStyle = pal.violet;
      ctx.beginPath();
      ctx.moveTo(-0.2 * s, -0.6 * s);
      ctx.lineTo(0.15 * s, -1.15 * s);
      ctx.lineTo(0.4 * s, -0.55 * s);
      ctx.globalAlpha = alpha * 0.35; ctx.fill();
      ctx.globalAlpha = alpha * 0.9; ctx.stroke();
      // eye
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(-0.15 * s, -0.3 * s, 0.09 * s, 0, TAU);
      ctx.fill();
      ctx.restore();
      // chips
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1;
      for (let i = 0; i < CH; i++) {
        if (this.chAge[i] >= 1) continue;
        ctx.globalAlpha = alpha * (1 - this.chAge[i]) * 0.8;
        ctx.beginPath();
        ctx.moveTo(this.chX[i], this.chY[i]);
        ctx.lineTo(this.chX[i] + 1.5 * u, this.chY[i] + 1 * u);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Deer size follows the gutter: a narrow gutter reads as a deer further off. */
  private deerScale(): number {
    const L = this.flora.L;
    const gutter = this.deerSide < 0 ? L.colL : L.W - L.colR;
    return clamp(gutter / 8.5, 5, 8.2 * L.u);
  }

  /** Fox and deer — ground actors. Drawn under the column scrim so they pass
   *  behind the text at low contrast rather than over it. */
  drawActors(ctx: CanvasRenderingContext2D, ink: string, alpha: number, px: number, py: number, t: number) {
    const L = this.flora.L, u = L.u, pal = this.pal;
    const ground = L.H - 1;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // ── Deer
    if (this.deerState !== 0) {
      const s = this.deerScale();
      const edgeX = this.deerSide < 0 ? 0 : L.W;
      const facingIn = this.deerDir === -this.deerSide;
      const noseX = edgeX - this.deerSide * this.deerX;
      // nose is ~5.6s ahead of the body centre when facing in
      const cx = noseX - this.deerDir * (facingIn ? 5.0 * s : -1.2 * s);
      const cy = ground - 5.6 * s;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(this.deerDir, 1);
      ctx.strokeStyle = ink;
      ctx.fillStyle = pal.bg;
      ctx.lineWidth = 1.05;
      const walking = this.deerState !== 2;
      const ph = this.deerPhase;
      // Slender legs with a hock on the hind pair
      const leg = (hx: number, hy: number, phase: number, hind: boolean, near: boolean) => {
        const sw = walking ? Math.sin(phase) * 0.3 : 0;
        const bend = walking ? Math.max(0, Math.sin(phase - 0.9)) * 0.6 : 0;
        const l1 = 2.2 * s, l2 = 2.7 * s;
        const a1 = sw + (hind ? -0.4 : 0.04);
        const a2 = a1 + (hind ? 0.6 + bend * 0.5 : -0.04 - bend);
        const kx = hx + Math.sin(a1) * l1, ky = hy + Math.cos(a1) * l1;
        const fx = kx + Math.sin(a2) * l2, fy = Math.min(ground - cy, ky + Math.cos(a2) * l2);
        ctx.globalAlpha = alpha * (near ? 0.85 : 0.5);
        ctx.beginPath();
        ctx.moveTo(hx, hy); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy);
        ctx.moveTo(fx - 0.2 * s, fy); ctx.lineTo(fx + 0.22 * s, fy);
        ctx.stroke();
      };
      leg(-1.6 * s, 0.5 * s, ph + Math.PI, true, false);
      leg(1.5 * s, 0.6 * s, ph + 0.4, false, false);
      // slim body: a long back, deeper through the chest than the flank
      ctx.globalAlpha = alpha * 0.85;
      ctx.beginPath();
      ctx.moveTo(-2.4 * s, -0.5 * s);
      ctx.bezierCurveTo(-2.2 * s, -1.15 * s, -0.8 * s, -1.05 * s, 0.6 * s, -0.95 * s);
      ctx.bezierCurveTo(1.5 * s, -0.9 * s, 2.3 * s, -0.8 * s, 2.3 * s, 0.0);
      ctx.bezierCurveTo(2.3 * s, 0.75 * s, 1.0 * s, 0.95 * s, -0.4 * s, 0.9 * s);
      ctx.bezierCurveTo(-1.7 * s, 0.85 * s, -2.5 * s, 0.4 * s, -2.4 * s, -0.5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.4;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) { ctx.moveTo((-1.5 + k * 0.6) * s, 0.5 * s); ctx.lineTo((-1.35 + k * 0.6) * s, 0.8 * s); }
      ctx.stroke();
      // tail: short, flicks
      ctx.globalAlpha = alpha * 0.85;
      ctx.beginPath();
      ctx.moveTo(-2.35 * s, -0.55 * s);
      ctx.quadraticCurveTo(-2.9 * s, (-0.35 + this.deerEar * 0.3) * s, -2.65 * s, 0.2 * s);
      ctx.stroke();
      leg(-1.3 * s, 0.6 * s, ph, true, true);
      leg(1.8 * s, 0.7 * s, ph + Math.PI + 0.4, false, true);
      // neck: thick at the chest, slim under the head; rotates down to graze
      const dip = this.deerDip;
      const neckA = lerp(-1.3, 0.0, dip);
      const nl = 3.1 * s;
      const sx = 1.8 * s, sy = -0.5 * s;
      const hx = sx + Math.cos(neckA) * nl, hy = sy + Math.sin(neckA) * nl;
      const nx = -Math.sin(neckA), ny = Math.cos(neckA); // neck normal
      ctx.beginPath();
      ctx.moveTo(sx - nx * 0.7 * s - 0.3 * s, sy - ny * 0.7 * s + 0.2 * s);
      ctx.quadraticCurveTo(sx + Math.cos(neckA) * nl * 0.5 - nx * 0.4 * s, sy + Math.sin(neckA) * nl * 0.5 - ny * 0.4 * s, hx - nx * 0.3 * s, hy - ny * 0.3 * s);
      ctx.lineTo(hx + nx * 0.3 * s, hy + ny * 0.3 * s);
      ctx.quadraticCurveTo(sx + Math.cos(neckA) * nl * 0.5 + nx * 0.55 * s, sy + Math.sin(neckA) * nl * 0.5 + ny * 0.55 * s, sx + nx * 0.75 * s + 0.4 * s, sy + ny * 0.75 * s);
      ctx.fill();
      ctx.stroke();
      // head: a small rounded wedge with a soft muzzle
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(lerp(0.3, 1.2, dip));
      ctx.beginPath();
      ctx.moveTo(-0.55 * s, -0.45 * s);
      ctx.bezierCurveTo(0.3 * s, -0.75 * s, 1.1 * s, -0.5 * s, 1.5 * s, 0.0);
      ctx.bezierCurveTo(1.6 * s, 0.35 * s, 1.2 * s, 0.55 * s, 0.7 * s, 0.55 * s);
      ctx.bezierCurveTo(0.1 * s, 0.6 * s, -0.5 * s, 0.4 * s, -0.55 * s, -0.45 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // ears: two leaf shapes, the near one flicks
      const flick = this.deerEar;
      const ear = (bx: number, by: number, tx: number, ty: number, w: number) => {
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx + (tx - bx) * 0.5 - w, by + (ty - by) * 0.5, tx, ty);
        ctx.quadraticCurveTo(bx + (tx - bx) * 0.5 + w, by + (ty - by) * 0.5, bx, by);
        ctx.fill();
        ctx.stroke();
      };
      ear(-0.45 * s, -0.35 * s, -1.25 * s, -1.0 * s, 0.25 * s);
      ear(-0.1 * s, -0.5 * s, (-0.55 + flick * 0.3) * s, (-1.55 + flick * 0.15) * s, 0.3 * s);
      // big eye with a glint, violet nose
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.ellipse(0.25 * s, -0.12 * s, 0.17 * s, 0.14 * s, 0.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = pal.text;
      ctx.beginPath();
      ctx.arc(0.3 * s, -0.17 * s, 0.045 * s, 0, TAU);
      ctx.fill();
      ctx.fillStyle = pal.violet;
      ctx.beginPath();
      ctx.ellipse(1.42 * s, 0.05 * s, 0.14 * s, 0.11 * s, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
      ctx.restore();
    }

    // ── Fox
    if (this.foxState !== 0) {
      const s = 10.5 * u;
      const x = this.foxX, dir = this.foxDir;
      const trot = this.foxState === 1;
      const ph = this.foxPhase;
      const bob = trot ? Math.abs(Math.sin(ph)) * 0.22 * s : 0;
      const g = this.foxGlance;
      ctx.save();
      ctx.translate(x, ground - 2.0 * s - bob);
      ctx.scale(dir, 1);
      ctx.strokeStyle = ink;
      ctx.fillStyle = pal.bg;
      ctx.lineWidth = 1.05;
      const leg = (hx: number, hy: number, phase: number, near: boolean) => {
        const sw = trot ? Math.sin(phase) * 0.55 : 0.02;
        const bend = trot ? Math.max(0, Math.sin(phase - 0.7)) * 0.9 : 0.1;
        const l1 = 0.95 * s, l2 = 1.1 * s;
        const kx = hx + Math.sin(sw) * l1, ky = hy + Math.cos(sw) * l1;
        const a2 = sw - bend;
        const fx = kx + Math.sin(a2) * l2, fy = Math.min(2.0 * s + bob, ky + Math.cos(a2) * l2);
        ctx.globalAlpha = alpha * (near ? 0.88 : 0.5);
        ctx.beginPath();
        ctx.moveTo(hx, hy); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.lineTo(fx + 0.3 * s, fy);
        ctx.stroke();
      };
      // tail: big and bushy, swishing; a pale tip
      const sw = Math.sin(t * 3.5) * 0.3 + (trot ? Math.sin(ph) * 0.12 : 0);
      ctx.globalAlpha = alpha * 0.88;
      ctx.beginPath();
      ctx.moveTo(-1.5 * s, -0.35 * s);
      ctx.bezierCurveTo(-2.6 * s, -0.9 * s, -3.8 * s, (-0.5 + sw) * s, -4.4 * s, (-1.4 + sw * 2) * s);
      ctx.bezierCurveTo(-4.1 * s, (0.2 + sw * 1.5) * s, -3.0 * s, 0.95 * s, -1.4 * s, 0.55 * s);
      ctx.fill();
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.45;
      ctx.beginPath();
      for (let k = 0; k < 4; k++) {
        const f = -2.2 - k * 0.45;
        ctx.moveTo(f * s, (-0.55 + sw * (k + 1) * 0.3) * s);
        ctx.lineTo((f - 0.25) * s, (0.1 + sw * (k + 1) * 0.3) * s);
      }
      ctx.stroke();
      ctx.strokeStyle = pal.text;
      ctx.globalAlpha = alpha * 0.5;
      ctx.beginPath();
      ctx.moveTo(-4.0 * s, (-0.9 + sw * 1.8) * s);
      ctx.lineTo(-4.25 * s, (-1.2 + sw * 1.9) * s);
      ctx.stroke();
      ctx.strokeStyle = ink;
      leg(-0.95 * s, 0.4 * s, ph + Math.PI, false);
      leg(1.05 * s, 0.4 * s, ph + 0.3, false);
      // body
      ctx.globalAlpha = alpha * 0.88;
      ctx.beginPath();
      ctx.ellipse(0, 0, 1.8 * s, 0.78 * s, -0.05, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.4;
      ctx.beginPath();
      for (let k = 0; k < 4; k++) { ctx.moveTo((-0.9 + k * 0.5) * s, 0.5 * s); ctx.lineTo((-0.75 + k * 0.5) * s, 0.72 * s); }
      ctx.stroke();
      leg(-0.75 * s, 0.45 * s, ph, true);
      leg(1.25 * s, 0.45 * s, ph + Math.PI + 0.3, true);
      // head: profile while trotting; turns to face the visitor for the glance
      ctx.globalAlpha = alpha * 0.88;
      ctx.save();
      ctx.translate(1.85 * s, -0.75 * s);
      ctx.rotate(g * 0.18);
      const turn = Math.abs(Math.cos(g * Math.PI));
      ctx.scale(Math.max(0.12, turn), 1);
      if (g < 0.5) {
        // profile: skull, long snout, two tall ears
        ctx.beginPath();
        ctx.moveTo(-0.55 * s, -0.45 * s);
        ctx.bezierCurveTo(0.2 * s, -0.75 * s, 0.8 * s, -0.45 * s, 1.45 * s, 0.12 * s);
        ctx.bezierCurveTo(0.9 * s, 0.4 * s, 0.2 * s, 0.6 * s, -0.5 * s, 0.45 * s);
        ctx.bezierCurveTo(-0.8 * s, 0.2 * s, -0.8 * s, -0.2 * s, -0.55 * s, -0.45 * s);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-0.55 * s, -0.3 * s); ctx.lineTo(-0.5 * s, -1.3 * s); ctx.lineTo(0.05 * s, -0.45 * s);
        ctx.moveTo(-0.15 * s, -0.45 * s); ctx.lineTo(0.05 * s, -1.25 * s); ctx.lineTo(0.5 * s, -0.4 * s);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.ellipse(0.2 * s, -0.12 * s, 0.13 * s, 0.1 * s, 0.3, 0, TAU);
        ctx.fill();
        ctx.fillStyle = pal.violet;
        ctx.beginPath();
        ctx.arc(1.42 * s, 0.1 * s, 0.13 * s, 0, TAU);
        ctx.fill();
      } else {
        // frontal: round face, two big ears, two eyes, nose in the middle
        ctx.beginPath();
        ctx.moveTo(-0.8 * s, -0.35 * s);
        ctx.quadraticCurveTo(-0.85 * s, 0.65 * s, 0, 0.8 * s);
        ctx.quadraticCurveTo(0.85 * s, 0.65 * s, 0.8 * s, -0.35 * s);
        ctx.quadraticCurveTo(0, -0.75 * s, -0.8 * s, -0.35 * s);
        ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-0.8 * s, -0.3 * s); ctx.lineTo(-1.05 * s, -1.35 * s); ctx.lineTo(-0.15 * s, -0.7 * s);
        ctx.moveTo(0.8 * s, -0.3 * s); ctx.lineTo(1.05 * s, -1.35 * s); ctx.lineTo(0.15 * s, -0.7 * s);
        ctx.fill(); ctx.stroke();
        // cheek fur
        ctx.beginPath();
        ctx.moveTo(-0.75 * s, 0.25 * s); ctx.lineTo(-1.0 * s, 0.45 * s);
        ctx.moveTo(0.75 * s, 0.25 * s); ctx.lineTo(1.0 * s, 0.45 * s);
        ctx.stroke();
        ctx.fillStyle = ink;
        for (const e of [-1, 1]) {
          let dx = 0, dy = 0;
          if (px > -1000) { dx = clamp((px - x) / L.W, -1, 1) * dir * 0.05 * s; dy = clamp((py - (ground - 2.7 * s)) / L.H, -1, 1) * 0.05 * s; }
          ctx.beginPath();
          ctx.ellipse(e * 0.28 * s + dx, -0.12 * s + dy, 0.1 * s, 0.13 * s, 0, 0, TAU);
          ctx.fill();
        }
        ctx.fillStyle = pal.violet;
        ctx.beginPath();
        ctx.arc(0, 0.3 * s, 0.13 * s, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}
