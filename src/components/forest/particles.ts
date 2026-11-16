// Things that fall: leaves tumbling off the canopy (petals in spring, snow in
// winter), rain, drips gathering on leaf tips, and the ripples they make in
// the puddles. All fixed-size pools; nothing is allocated while running.

import { art, place } from './art';
import { TAU, snoise1 } from './rng';
import { overCopy, type Flora } from './flora';
import type { Palette } from './palette';
import type { World } from './world';

const FN = 110;
const RN = 180;
const DN = 10;
const PN = 18;

export class Particles {
  // falling bits: 0 leaf, 1 petal, 2 snow
  private fx = new Float32Array(FN);
  private fy = new Float32Array(FN);
  private fvx = new Float32Array(FN);
  private fvy = new Float32Array(FN);
  private frot = new Float32Array(FN);
  private fvr = new Float32Array(FN);
  private fph = new Float32Array(FN);
  private fsz = new Float32Array(FN);
  private ftype = new Uint8Array(FN);
  private fviolet = new Uint8Array(FN);
  private falive = new Uint8Array(FN);
  // resting on the bough: seconds left (> 0), never landed (0), landed once (< 0)
  private frest = new Float32Array(FN);
  private resting = 0;
  private acc = 0;
  // rain
  private rx = new Float32Array(RN);
  private ry = new Float32Array(RN);
  private rl = new Float32Array(RN);
  private rs = new Float32Array(RN);
  private rainCount = 0;
  // drips: 0 idle, 1 gathering on a leaf, 2 falling
  private dState = new Uint8Array(DN);
  private dLeaf = new Int32Array(DN);
  private dX = new Float32Array(DN);
  private dY = new Float32Array(DN);
  private dT = new Float32Array(DN);
  private dDur = new Float32Array(DN);
  // ripples
  private px = new Float32Array(PN);
  private py = new Float32Array(PN);
  private page = new Float32Array(PN).fill(2);

  constructor(private flora: Flora) {
    const L = flora.L;
    for (let i = 0; i < RN; i++) {
      this.rx[i] = Math.random() * L.W;
      this.ry[i] = Math.random() * L.H;
      this.rl[i] = (9 + Math.random() * 9) * L.u;
      this.rs[i] = (520 + Math.random() * 260) * L.u;
    }
  }

  private spawn(type: number, x: number, y: number) {
    const f = this.falive;
    for (let i = 0; i < FN; i++) {
      if (f[i]) continue;
      f[i] = 1;
      this.fx[i] = x; this.fy[i] = y;
      this.fvx[i] = 0; this.fvy[i] = type === 2 ? 10 : 5;
      this.frot[i] = Math.random() * TAU;
      this.fvr[i] = (Math.random() - 0.5) * 6;
      this.fph[i] = Math.random() * TAU;
      this.ftype[i] = type;
      this.frest[i] = 0;
      this.fviolet[i] = Math.random() < (type === 1 ? 1 : 0.35) ? 1 : 0;
      const u = this.flora.L.u;
      this.fsz[i] = type === 2 ? (1.2 + Math.random() * 1.6) * u : (4 + Math.random() * 3.5) * (0.85 + 0.35 * u);
      return;
    }
  }

  /** Dev: how many bits are falling, and how many rest on the bough. */
  inspect() {
    let alive = 0;
    for (let i = 0; i < FN; i++) alive += this.falive[i];
    return { falling: alive - this.resting, resting: this.resting, ledge: this.flora.L.ledge ? this.flora.L.ledge.length / 2 : 0 };
  }

  /** Called by the trees when the bear (or a click) shakes one. */
  shower(x: number, y: number, count: number, type: number) {
    for (let k = 0; k < count; k++) this.spawn(type, x + (Math.random() - 0.5) * 30, y + (Math.random() - 0.5) * 20);
  }

  ripple(x: number, y: number) {
    let oldest = 0, oa = -1;
    for (let i = 0; i < PN; i++) {
      if (this.page[i] >= 1) { oldest = i; break; }
      if (this.page[i] > oa) { oa = this.page[i]; oldest = i; }
    }
    this.px[oldest] = x; this.py[oldest] = y; this.page[oldest] = 0;
  }

  update(dt: number, t: number, w: World, shakeTotal: number) {
    const F = this.flora, L = F.L;
    const season = w.season;

    // ── spawn falling things from the canopy
    const gust = w.wind.gust(t);
    let rate = season === 'autumn' ? 1.3 : season === 'spring' ? 0.35 : season === 'summer' ? 0.18 : 0.05;
    rate *= 0.45 + gust * 0.9;
    rate += shakeTotal * 7;
    if (season === 'spring') rate += 0.7 * (0.5 + gust * 0.6);
    this.acc += rate * dt;
    while (this.acc >= 1 && F.ln > 0) {
      this.acc -= 1;
      let j = Math.floor(Math.random() * F.ln);
      if (shakeTotal > 0.05) {
        // a shaken tree sheds its own leaves: resample until we hit one
        for (let k = 0; k < 12; k++) {
          const tr = F.tree[F.lBranch[j]];
          if (tr >= 0 && F.shake[tr] > 0.05) break;
          j = Math.floor(Math.random() * F.ln);
        }
      }
      const petal = season === 'spring' && Math.random() < 0.7;
      this.spawn(petal ? 1 : 0, F.lX[j], F.lY[j]);
    }
    if (season === 'winter' && w.rain > 0.02) {
      this.acc += 16 * w.rain * dt;
      while (this.acc >= 1) { this.acc -= 1; this.spawn(2, Math.random() * (L.W + 100) - 50, -6); }
    }

    // ── falling physics: terminal velocity, wind carry, side-to-side flutter
    const lg = L.ledge, lgN = lg ? lg.length / 2 : 0;
    const lgX0 = lg ? lg[0] : 0, lgDX = lg && lgN > 1 ? (lg[lg.length - 2] - lg[0]) / (lgN - 1) : 1;
    for (let i = 0; i < FN; i++) {
      if (!this.falive[i]) continue;
      const ty = this.ftype[i];
      // resting on the bough: lie still, lift a little in the wind, then slip off
      if (this.frest[i] > 0) {
        this.frest[i] -= dt;
        this.frot[i] += Math.sin(t * 1.7 + this.fph[i]) * 0.04 * dt;
        if (this.frest[i] <= 0) { this.frest[i] = -1; this.resting--; this.fvy[i] = 2; this.fvx[i] = 0; }
        continue;
      }
      const y0 = this.fy[i];
      const term = (ty === 2 ? 26 : ty === 1 ? 42 : 58) * L.u;
      const wind = w.wind.at(this.fx[i], t) - 0.3;
      this.fvy[i] += (term - this.fvy[i]) * Math.min(1, dt * 1.4);
      this.fvx[i] += (wind * 46 * L.u - this.fvx[i]) * Math.min(1, dt * 1.6);
      const flut = ty === 2 ? 8 : 34;
      this.fx[i] += (this.fvx[i] + Math.sin(t * 2.6 + this.fph[i]) * flut * L.u) * dt;
      this.fy[i] += this.fvy[i] * dt * (ty === 2 ? 1 : 0.85 + 0.3 * Math.abs(Math.cos(t * 2.6 + this.fph[i])));
      this.frot[i] += (this.fvr[i] + Math.cos(t * 2.6 + this.fph[i]) * 2.5) * dt;
      // crossing the top of the bough: about half come to rest on it
      if (lg && this.frest[i] === 0) {
        const k = (this.fx[i] - lgX0) / lgDX, j = Math.floor(k);
        if (j >= 0 && j < lgN - 1) {
          const ly = lg[j * 2 + 1] + (lg[j * 2 + 3] - lg[j * 2 + 1]) * (k - j);
          if (y0 < ly && this.fy[i] >= ly) {
            if (this.resting < 16 && Math.random() < (ty === 2 ? 0.7 : 0.5)) {
              const slope = Math.atan2(lg[j * 2 + 3] - lg[j * 2 + 1], lgDX);
              this.fy[i] = ly - this.fsz[i] * (ty === 2 ? 0.6 : 0.22);
              this.frot[i] = slope + (Math.random() < 0.5 ? 0 : Math.PI) + (Math.random() - 0.5) * 0.5;
              this.fvx[i] = 0; this.fvy[i] = 0;
              this.frest[i] = ty === 2 ? 14 + Math.random() * 16 : 5 + Math.random() * 11;
              this.resting++;
            } else this.frest[i] = -1;
          }
        }
      }
      if (this.fy[i] > L.H + 12 || this.fx[i] < -60 || this.fx[i] > L.W + 60) this.falive[i] = 0;
    }

    // ── rain
    this.rainCount = season === 'winter' ? 0 : Math.floor(RN * w.rain);
    const lean = (w.wind.at(L.W / 2, t) - 0.3) * 0.25;
    for (let i = 0; i < this.rainCount; i++) {
      this.ry[i] += this.rs[i] * dt;
      this.rx[i] += this.rs[i] * lean * dt;
      if (this.ry[i] > L.H) {
        this.ry[i] = -20 - Math.random() * 40;
        this.rx[i] = Math.random() * (L.W + 200) - 100;
      }
    }

    // ── drips: form on a leaf while it rains, then fall and ripple
    for (let i = 0; i < DN; i++) {
      const s = this.dState[i];
      if (s === 0) {
        if (w.rain > 0.08 && season !== 'winter' && Math.random() < dt * w.rain * 1.6 && F.ln > 0) {
          this.dState[i] = 1;
          this.dLeaf[i] = Math.floor(Math.random() * F.ln);
          this.dT[i] = 0;
          this.dDur[i] = 0.9 + Math.random() * 1.4;
        }
      } else if (s === 1) {
        const j = this.dLeaf[i];
        this.dX[i] = F.lX[j] + Math.cos(F.lA[j]) * F.lSize[j];
        this.dY[i] = F.lY[j] + Math.sin(F.lA[j]) * F.lSize[j];
        this.dT[i] += dt / this.dDur[i];
        if (this.dT[i] >= 1) { this.dState[i] = 2; this.dT[i] = 0; }
      } else {
        this.dT[i] += dt;
        this.dY[i] += (260 + 500 * this.dT[i]) * L.u * dt;
        if (this.dY[i] >= L.H - 3) {
          this.ripple(this.dX[i], L.H - 3);
          this.dState[i] = 0;
        }
      }
    }

    for (let i = 0; i < PN; i++) if (this.page[i] < 1) this.page[i] += dt / 1.2;
  }

  drawFalling(ctx: CanvasRenderingContext2D, pal: Palette, ink: string, alpha: number) {
    ctx.fillStyle = pal.text;
    const L = this.flora.L, band = 24 * L.u;
    for (let i = 0; i < FN; i++) {
      if (!this.falive[i]) continue;
      const x = this.fx[i], y = this.fy[i], s = this.fsz[i];
      // Still falling across the sheet, but only a shadow of itself over the words.
      const a = alpha * (1 - .72 * overCopy(L, x, y, band));
      if (this.ftype[i] === 2) {
        ctx.globalAlpha = a * .5;
        ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.fill();
      } else {
        ctx.globalAlpha = a * .78;
        place(ctx, art.plants.part(i % 5 === 0 ? 'oak' : 'leaf'), pal,
          this.fviolet[i] || this.ftype[i] === 1 ? pal.violet : ink,
          x, y, this.frot[i], s / 20, s / 20 * (.55 + .45 * Math.abs(Math.sin(this.fph[i]))));
      }
    }
    ctx.globalAlpha = 1;
  }

  drawRain(ctx: CanvasRenderingContext2D, pal: Palette, w: World, t: number) {
    if (this.rainCount === 0) return;
    const lean = (w.wind.at(this.flora.L.W / 2, t) - 0.3) * 0.25;
    ctx.strokeStyle = pal.inkSoft;
    ctx.lineWidth = 0.8;
    ctx.globalAlpha = 0.16 + 0.12 * w.rain;
    ctx.beginPath();
    for (let i = 0; i < this.rainCount; i++) {
      const x = this.rx[i], y = this.ry[i], l = this.rl[i];
      ctx.moveTo(x, y);
      ctx.lineTo(x + lean * l, y + l);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  drawDripsAndRipples(ctx: CanvasRenderingContext2D, pal: Palette, u: number) {
    ctx.strokeStyle = pal.inkSoft;
    ctx.fillStyle = pal.inkSoft;
    ctx.lineWidth = 0.8;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    for (let i = 0; i < DN; i++) {
      const s = this.dState[i];
      if (s === 0) continue;
      const x = this.dX[i], y = this.dY[i];
      if (s === 1) {
        const r = 0.6 + this.dT[i] * 1.5 * u;
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x - r, y + r * 1.4, x, y + r * 2.2);
        ctx.quadraticCurveTo(x + r, y + r * 1.4, x, y);
      } else {
        ctx.moveTo(x, y - 3 * u);
        ctx.lineTo(x, y + 1.5 * u);
      }
    }
    ctx.stroke();
    for (let i = 0; i < PN; i++) {
      const a = this.page[i];
      if (a >= 1) continue;
      const r = (2 + a * 15) * u;
      ctx.globalAlpha = (1 - a) * 0.55;
      ctx.beginPath();
      ctx.ellipse(this.px[i], this.py[i], r, r * 0.26, 0, 0, TAU);
      if (a > 0.3) ctx.ellipse(this.px[i], this.py[i], r * 0.55, r * 0.14, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
