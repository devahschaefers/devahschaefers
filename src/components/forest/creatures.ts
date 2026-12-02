// The clearing's residents: an owl on a limb who watches the cursor, a
// woodpecker who taps now and then, fireflies at night, butterflies by day, a
// fox that trots through every few minutes, and a deer at dawn and dusk.
// Each is a tiny state machine plus a pen drawing in local coordinates.

import { clamp, snoise1 } from './rng';
import { art, paint, place } from './art';
import { overCopy, type Flora } from './flora';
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
  // A perch given by the page (the fingerpost board or the phone plank)
  // instead of a branch, and the hop between two such perches.
  private perchSet = false;
  private perchX = 0;
  private perchY = 0;
  private hopX0 = 0;
  private hopY0 = 0;
  private hopT = -1;
  private hopDur = 0.5;
  private hopH = 0;
  private owlSquash = 1;
  // reading progress the woodpecker climbs by
  private climbP = 0;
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
    private glow: CanvasImageSource,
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

  inspect() { return { owl: { x: this.owlX, y: this.owlY, yaw: this.owlYaw, blink: this.owlBlink },
    fox: { state: this.foxState, x: this.foxX, phase: this.foxPhase },
    deer: { state: this.deerState, x: this.deerX, dip: this.deerDip }, peck: this.peckT }; }

  summonFox() { if (this.foxState === 0) this.startFox(); }
  summonDeer() { if (this.deerState === 0) this.startDeer(); }

  /**
   * Put the owl on a perch the page chose (screen px, the point its feet
   * stand on). With `hop` it jumps there from where it is; without, it is
   * simply there (first paint, resize, or the plank scrolling under it).
   */
  setPerch(x: number, y: number, hop: boolean) {
    const u = this.flora.L.u;
    const was = this.perchSet;
    this.perchSet = true;
    const moved = Math.abs(x - this.perchX) > 0.5 || Math.abs(y - this.perchY) > 0.5;
    this.perchX = x; this.perchY = y;
    if (!was || !hop) {
      if (this.hopT < 0) { this.owlX = x; this.owlY = y; }
      return;
    }
    if (!moved) return;
    this.hopX0 = this.owlX; this.hopY0 = this.owlY;
    const d = Math.hypot(x - this.hopX0, y - this.hopY0);
    this.hopDur = clamp(0.32 + d / 600, 0.36, 0.7);
    this.hopH = (18 + d * 0.12) * u;
    this.hopT = 0;
  }

  /** Back to the branch (no nav on the page, or reduced motion on a phone). */
  clearPerch() { this.perchSet = false; this.hopT = -1; }

  /** A short burst of taps now, if the woodpecker is not already busy. */
  peck() {
    if (this.peckT >= 0) return;
    this.peckT = 0;
    this.peckN = 3;
    this.peckLast = -1;
  }

  /** How far down the page the reader is, 0..1; the woodpecker climbs with it. */
  climb(progress: number) { this.climbP = clamp(progress, 0, 1); }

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
    if (Math.abs(x - this.owlX) < s * 1.4 && y > this.owlY - s * 4.8 && y < this.owlY + s * 0.5) {
      this.owlHoot = t;
      return true;
    }
    return false;
  }

  update(dt: number, t: number, w: World, px: number, py: number) {
    const F = this.flora, L = F.L, u = L.u;

    // ── Owl: on the board the page gave it (hopping between boards when
    // you change page), else its perch follows the branch
    if (this.perchSet) {
      if (this.hopT >= 0) {
        this.hopT += dt;
        const f = clamp(this.hopT / this.hopDur, 0, 1);
        const e = f * f * (3 - 2 * f);
        this.owlX = this.hopX0 + (this.perchX - this.hopX0) * e;
        this.owlY = this.hopY0 + (this.perchY - this.hopY0) * e - Math.sin(f * Math.PI) * this.hopH;
        // crouch, stretch through the air, land soft
        this.owlSquash = f < 0.14 ? 1 - 0.14 * Math.sin((f / 0.14) * Math.PI)
          : f > 0.84 ? 1 - 0.1 * Math.sin(((f - 0.84) / 0.16) * Math.PI)
          : 1 + 0.07 * Math.sin(((f - 0.14) / 0.7) * Math.PI);
        if (f >= 1) { this.hopT = -1; this.owlSquash = 1; }
      } else {
        this.owlX = this.perchX; this.owlY = this.perchY; this.owlSquash = 1;
      }
    } else if (F.perch >= 0) {
      const tmp = this.tmp;
      F.pointOn(F.perch, F.perchT, tmp, 0);
      this.owlX = tmp[0]; this.owlY = tmp[1];
      this.owlSquash = 1;
    }

    // ── Woodpecker climbs the trunk as you read, in little hitches
    {
      const target = F.peckBase - (F.peckBase - L.H * 0.17) * this.climbP;
      const diff = target - F.peckY;
      if (Math.abs(diff) > 2) F.peckY += Math.sign(diff) * Math.min(Math.abs(diff), (40 + Math.abs(diff) * 1.5) * u * dt);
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

  /** Fireflies by night, in front of the page. */
  drawFireflies(ctx: CanvasRenderingContext2D, ink: string, w: World, t: number,
    x0 = -Infinity, y0 = -Infinity, x1 = Infinity, y1 = Infinity): boolean {
    const L = this.flora.L, u = L.u, pal = this.pal, band = 24 * u;
    let any = false;
    const night = clamp((.45 - w.daylight) / .35, 0, 1) * (1 - w.rain);
    for (let i = 0; i < FF && night > .01; i++) {
      const pulse = .5 + .5 * Math.sin(t * (1.1 + (i % 5) * .25) + this.ffph[i] * 3);
      const x = this.ffx[i], y = this.ffy[i], reach = 13 * u;
      if (x + reach < x0 || x - reach > x1 || y + reach < y0 || y - reach > y1) continue;
      // A firefly drifting in over the words goes dark; it lights again
      // once it is back over the margin or the forest.
      const a = pulse * pulse * pulse * night * (1 - overCopy(L, x, y, band));
      if (a < .02) continue;
      any = true;
      const r = (7 + 5 * pulse) * u;
      ctx.globalAlpha = a * .38;
      ctx.drawImage(this.glow, x - r, y - r, r * 2, r * 2);
      ctx.globalAlpha = a * .9;
      place(ctx, art.firefly.part('body'), pal, ink, x, y, Math.sin(t + i) * .3, .42 * u);
    }
    ctx.globalAlpha = 1;
    return any;
  }

  /** Where the fireflies that show are (x, y, reach in screen px). */
  fireflyMarks(mark: (x: number, y: number, r: number) => void, w: World) {
    const u = this.flora.L.u;
    if (clamp((.45 - w.daylight) / .35, 0, 1) * (1 - w.rain) <= .01) return;
    for (let i = 0; i < FF; i++) mark(this.ffx[i], this.ffy[i], 13 * u);
  }

  /** Butterflies out by day: how many, and where butterfly i is (screen px). */
  butterflies(w: World): number {
    const day = clamp((w.daylight - .45) / .3, 0, 1) * (1 - w.rain);
    return day > .01 && w.season !== 'winter' ? (w.season === 'autumn' ? 2 : BF) : 0;
  }
  butterflyAt(i: number): [number, number] { return [this.bfx[i], this.bfy[i]]; }
  /** half the span of a butterfly, screen px */
  get butterflyReach() { return 32 * .65 * this.flora.L.u; }

  /** Butterfly i, in front of the page. */
  drawButterfly(ctx: CanvasRenderingContext2D, i: number, ink: string, alpha: number, w: World, t: number) {
    const L = this.flora.L, u = L.u, pal = this.pal, band = 24 * u;
    const day = clamp((w.daylight - .45) / .3, 0, 1) * (1 - w.rain);
    {
      {
        const flap = .15 + .85 * Math.abs(Math.cos(t * 16 + this.bfph[i] * 4));
        ctx.save(); ctx.translate(this.bfx[i], this.bfy[i]);
        ctx.rotate(Math.sin(t * 2 + this.bfph[i]) * .3); ctx.scale(.65 * u, .65 * u);
        // Over the words a butterfly is only a faint pass, never a blot on a line.
        ctx.globalAlpha = alpha * day * .9 * (1 - .8 * overCopy(L, this.bfx[i], this.bfy[i], band));
        place(ctx, art.butterfly.part('wing-left'), pal, ink, 0, 0, 0, -flap, 1);
        place(ctx, art.butterfly.part('wing-right'), pal, ink, 0, 0, 0, flap, 1);
        paint(ctx, art.butterfly.part('body'), pal, ink);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Where the owl is and how big: [x, y, scale], or null with no perch. */
  owl(): [number, number, number] | null {
    const F = this.flora, u = F.L.u;
    if (!this.perchSet && F.perch < 0) return null;
    return [this.owlX, this.owlY, this.perchSet ? Math.max(.58, u * .5) : u * .68];
  }

  /**
   * The owl's pose, rounded to what would show: positions to `q` screen px
   * (a fraction of a device pixel), angles and squashes to the same at the
   * owl's size. An unchanged pose need not be redrawn.
   */
  owlPose(px: number, py: number, t: number, q: number): string {
    const o = this.owl();
    if (!o) return '';
    const L = this.flora.L, s = o[2], r = (v: number, unit: number) => Math.round(v * unit / q);
    const age = t - this.owlHoot;
    const dx = px > -1000 ? clamp((px - this.owlX) / (L.W * .35), -1, 1) * 1.3 : this.owlYaw;
    const dy = py > -1000 ? clamp((py - this.owlY) / (L.H * .35), -1, 1) * 1.2 : 0;
    return `${r(this.owlX, 1)} ${r(this.owlY, 1)} ${r(this.owlYaw, 50 * s)} ${r(this.owlBlink, 10 * s)} ${r(this.owlSquash, 60 * s)} ${r(dx, s)} ${r(dy, s)} ${age >= 0 && age < 1.1 ? t : ''}`;
  }

  /** The woodpecker's pose, rounded the same way. */
  peckerPose(t: number, q: number): string {
    const F = this.flora, u = F.L.u;
    for (let i = 0; i < CH; i++) if (this.chAge[i] < 1) return String(t);
    const idx = this.peckT >= 0 ? this.peckT / .085 : -1;
    const tap = idx >= 0 && idx < this.peckN ? Math.pow(Math.sin((idx % 1) * Math.PI), 1.5) : 0;
    const head = -tap * .55 - snoise1(t * .6 + 3) * .08;
    const [x, y] = this.pecker();
    return `${Math.round(x / q)} ${Math.round(y / q)} ${Math.round(head * 12 * .7 * u / q)}`;
  }

  /** The residents keep their original motion; their marks come from SVG. */
  drawOwl(ctx: CanvasRenderingContext2D, ink: string, alpha: number, px: number, py: number, t: number) {
    const F = this.flora, L = F.L, pal = this.pal;
    if (this.perchSet || F.perch >= 0) {
      const scale = this.owl()![2], yaw = this.owlYaw;
      const age = t - this.owlHoot;
      const puff = age >= 0 && age < .6 ? 1 + .1 * Math.sin(age / .6 * Math.PI) : 1;
      const sq = this.owlSquash;
      ctx.save(); ctx.translate(this.owlX, this.owlY); ctx.scale(scale * (1 + (1 - sq) * .6), scale * sq);
      ctx.globalAlpha = alpha * .98;
      place(ctx, art.owl.part('body'), pal, ink, 0, 0, 0, puff, 1);
      ctx.translate(yaw * 3, -48); ctx.rotate(yaw * .065);
      ctx.scale(1 - Math.abs(yaw) * .12, 1);
      paint(ctx, art.owl.part('head'), pal, ink);
      const open = Math.max(.055, 1 - this.owlBlink);
      const dx = px > -1000 ? clamp((px - this.owlX) / (L.W * .35), -1, 1) * 1.3 : yaw;
      const dy = py > -1000 ? clamp((py - this.owlY) / (L.H * .35), -1, 1) * 1.2 : 0;
      for (let side = -1; side <= 1; side += 2) {
        place(ctx, art.owl.part('eye'), pal, ink, side * 9 + yaw * 2, -1, 0, 1, open);
        if (open > .18) place(ctx, art.owl.part('pupil'), pal, ink,
          side * 9 + yaw * 2 + dx, -1 + dy * open, 0, 1, open);
      }
      if (age >= 0 && age < 1.1) {
        ctx.globalAlpha = alpha * (1 - age / 1.1);
        place(ctx, art.owl.part('hoot'), pal, ink, 27 + age * 12, 6, 0, 1 + age);
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** The woodpecker's foot on its trunk (screen px); chips fly from here. */
  pecker(): [number, number] {
    const F = this.flora, tr = F.trunks[F.peckTrunk];
    return [F.trunkXAt(tr, F.peckY) - tr.side * F.trunkWAt(tr, F.peckY) * .5, F.peckY];
  }

  drawPecker(ctx: CanvasRenderingContext2D, ink: string, alpha: number, t: number) {
    const F = this.flora, L = F.L, u = L.u, pal = this.pal;
    const tr = F.trunks[F.peckTrunk];
    const side = -tr.side;
    const x = F.trunkXAt(tr, F.peckY) + side * F.trunkWAt(tr, F.peckY) * .5;
    const idx = this.peckT >= 0 ? this.peckT / .085 : -1;
    const tap = idx >= 0 && idx < this.peckN ? Math.pow(Math.sin((idx % 1) * Math.PI), 1.5) : 0;
    ctx.save(); ctx.translate(x, F.peckY); ctx.scale(side * .7 * u, .7 * u);
    ctx.globalAlpha = alpha * .95;
    paint(ctx, art.pecker.part('body'), pal, ink);
    place(ctx, art.pecker.part('head'), pal, ink, 3, -10, -tap * .55 - snoise1(t * .6 + 3) * .08);
    ctx.restore();
    ctx.strokeStyle = ink; ctx.lineWidth = .8;
    for (let i = 0; i < CH; i++) {
      if (this.chAge[i] >= 1) continue;
      ctx.globalAlpha = alpha * (1 - this.chAge[i]) * .8;
      ctx.beginPath(); ctx.moveTo(this.chX[i], this.chY[i]);
      ctx.lineTo(this.chX[i] + 1.5 * u, this.chY[i] + u); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private deerScale(): number {
    const L = this.flora.L;
    const gutter = this.deerSide < 0 ? L.colL : L.W - L.colR;
    return clamp(gutter / 8.5, 5, 8.2 * L.u);
  }

  /** Height above the ground the deer can reach, screen px; 0 when away. */
  deerTop(): number { return this.deerState === 0 ? 0 : (61 + 95) * this.deerScale() / 10 + 6; }
  /** Height above the ground the fox can reach, screen px; 0 when away. */
  foxTop(): number { return this.foxState === 0 ? 0 : (31 + 48) * this.flora.L.u * .67 + 6; }
  /** Where the deer is drawn about (screen px), and how far it can reach either side of that. */
  deerAt(): [number, number] {
    const L = this.flora.L, ds = this.deerScale();
    const noseX = (this.deerSide < 0 ? 0 : L.W) - this.deerSide * this.deerX;
    const cx = noseX - this.deerDir * (this.deerDir === -this.deerSide ? 5 * ds : -1.2 * ds);
    return [cx, 85 * ds / 10 + 10];
  }
  /** The same for the fox. */
  foxAt(): [number, number] { return [this.foxX, 80 * this.flora.L.u * .67 + 10]; }

  /** The tallest either can stand on this layout, for sizing their layers. */
  actorsMaxTop(): [number, number] {
    const L = this.flora.L;
    const deer = (61 + 95) * Math.max(clamp(L.colL / 8.5, 5, 8.2 * L.u), clamp((L.W - L.colR) / 8.5, 5, 8.2 * L.u)) / 10 + 6;
    return [deer, (31 + 48) * L.u * .67 + 6];
  }

  drawDeer(ctx: CanvasRenderingContext2D, ink: string, alpha: number) {
    const L = this.flora.L, pal = this.pal;
    if (this.deerState !== 0) {
      const ds = this.deerScale(), s = ds / 10;
      const noseX = (this.deerSide < 0 ? 0 : L.W) - this.deerSide * this.deerX;
      const cx = noseX - this.deerDir * (this.deerDir === -this.deerSide ? 5 * ds : -1.2 * ds);
      ctx.save(); ctx.translate(cx, L.H - 61 * s - 2); ctx.scale(this.deerDir * s, s);
      ctx.globalAlpha = alpha * .95;
      const walking = this.deerState !== 2;
      const ph = this.deerPhase;
      this.actorLeg(ctx, 'deer', 'hind-far', -22, 3, walking ? Math.sin(ph + Math.PI) * .19 : 0, ink, .6);
      this.actorLeg(ctx, 'deer', 'fore-far', 20, 4, walking ? Math.sin(ph + .4) * .2 : 0, ink, .6);
      place(ctx, art.deer.part('tail'), pal, ink, -29, -10, this.deerEar * .4);
      paint(ctx, art.deer.part('body'), pal, ink);
      this.actorLeg(ctx, 'deer', 'hind-near', -20, 4, walking ? Math.sin(ph) * .19 : 0, ink, 1);
      this.actorLeg(ctx, 'deer', 'fore-near', 24, 4, walking ? Math.sin(ph + Math.PI + .4) * .2 : 0, ink, 1);
      ctx.save(); ctx.translate(22, -12 + 18 * this.deerDip); ctx.rotate(this.deerDip * 2.35);
      paint(ctx, art.deer.part('neck'), pal, ink);
      ctx.translate(10, -41); ctx.rotate(-this.deerDip * 1.45);
      place(ctx, art.deer.part('ear-far'), pal, ink, -6, -5, -.2);
      paint(ctx, art.deer.part('head'), pal, ink);
      place(ctx, art.deer.part('ear-near'), pal, ink, 2, -7, .62 + this.deerEar * .4);
      ctx.restore(); ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawFox(ctx: CanvasRenderingContext2D, ink: string, alpha: number, t: number) {
    const L = this.flora.L, pal = this.pal;
    if (this.foxState !== 0) {
      const s = L.u * .67, trot = this.foxState === 1, ph = this.foxPhase;
      const bob = trot ? Math.abs(Math.sin(ph)) * 2.5 : 0;
      ctx.save(); ctx.translate(this.foxX, L.H - (28 + bob) * s - 2); ctx.scale(this.foxDir * s, s);
      ctx.globalAlpha = alpha * .94;
      place(ctx, art.fox.part('tail'), pal, ink, -25, 0, Math.sin(t * 3.5) * .07);
      this.actorLeg(ctx, 'fox', 'hind-far', -17, 4, trot ? Math.sin(ph + Math.PI) * .45 : 0, ink, .6);
      this.actorLeg(ctx, 'fox', 'fore-far', 21, 2, trot ? Math.sin(ph) * .45 : 0, ink, .6);
      paint(ctx, art.fox.part('body'), pal, ink);
      this.actorLeg(ctx, 'fox', 'hind-near', -15, 4, trot ? Math.sin(ph) * .45 : 0, ink, 1);
      this.actorLeg(ctx, 'fox', 'fore-near', 23, 2, trot ? Math.sin(ph + Math.PI) * .45 : 0, ink, 1);
      const g = this.foxGlance;
      place(ctx, art.fox.part(g < .5 ? 'head' : 'front'), pal, ink,
        29, -13 + bob * .3, g * .08, .6 + .4 * Math.abs(Math.cos(g * Math.PI)), 1);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  private actorLeg(ctx: CanvasRenderingContext2D, who: 'fox' | 'deer', part: string,
    x: number, y: number, angle: number, ink: string, alpha: number) {
    ctx.save(); ctx.globalAlpha *= alpha;
    place(ctx, art[who].part(part), this.pal, ink, x, y, angle, 1, 1 - Math.max(0, angle) * .24);
    ctx.restore();
  }
}
