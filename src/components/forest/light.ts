// Light and air: sunbeams through the canopy, moon and stars, dappled light on
// the ground, dawn mist, and the odd shooting star. Soft shapes are drawn from
// small pre-rendered sprites (built once per palette) so a frame never
// allocates a gradient.

import { TAU, clamp, lerp, mulberry32, noise1, snoise1 } from './rng';
import { rgba, type Palette, type RGB } from './palette';
import type { Layout } from './flora';
import type { World } from './world';
import { context, surface, type Surface } from './surface';

function radialSprite(size: number, c: RGB, inner: number): Surface {
  const s = surface(size, size);
  const g = context(s);
  const r = size / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, rgba(c, inner));
  grad.addColorStop(0.35, rgba(c, inner * 0.45));
  grad.addColorStop(1, rgba(c, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return s;
}

/** A tall soft-edged shaft: fades along its length and feathers at the sides. */
function beamSprite(c: RGB): Surface {
  const w = 96, h = 512;
  const s = surface(w, h);
  const g = context(s);
  const img = g.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    const fy = y / h;
    const ay = Math.pow(1 - fy, 1.6);
    for (let x = 0; x < w; x++) {
      const fx = x / w;
      const ax = Math.sin(fx * Math.PI);
      const i = (y * w + x) * 4;
      d[i] = c.r; d[i + 1] = c.g; d[i + 2] = c.b;
      d[i + 3] = Math.round(255 * ax * ax * ay);
    }
  }
  g.putImageData(img, 0, 0);
  return s;
}

export class Light {
  private beamWarm: Surface;
  private beamCool: Surface;
  private glowWarm: Surface;
  private glowViolet: Surface;
  private mist: Surface;
  private stars: Float32Array;
  private dapples: Float32Array;
  private shootAt = 20;
  private shootStart = -10;
  private shootX = 0;
  private shootY = 0;
  /** where the key sunbeam should land (the hero copy), screen px, or NaN */
  private focusX = NaN;
  private focusY = 0;

  constructor(private L: Layout, private pal: Palette) {
    this.beamWarm = beamSprite(pal.textRGB);
    this.beamCool = beamSprite(pal.violetRGB);
    this.glowWarm = radialSprite(64, pal.textRGB, 1);
    this.glowViolet = radialSprite(64, pal.violetRGB, 1);
    this.mist = radialSprite(128, pal.inkSoftRGB, 0.9);

    const rng = mulberry32(4242);
    const ns = 44;
    this.stars = new Float32Array(ns * 3);
    for (let i = 0; i < ns; i++) {
      this.stars[i * 3] = rng() * L.W;
      this.stars[i * 3 + 1] = rng() * L.H * 0.38;
      this.stars[i * 3 + 2] = rng() * 10;
    }
    const nd = Math.floor(L.W / 140) + 4;
    this.dapples = new Float32Array(nd * 4);
    for (let i = 0; i < nd; i++) {
      this.dapples[i * 4] = rng() * L.W;
      this.dapples[i * 4 + 1] = L.H - 4 - rng() * 60 * L.u;
      this.dapples[i * 4 + 2] = (26 + rng() * 40) * L.u;
      this.dapples[i * 4 + 3] = rng() * 10;
    }
  }

  /**
   * Night sky, once a frame: whether there is one, and the shooting star's
   * schedule (every few minutes, somewhere along the top of the screen).
   */
  sky(w: World, t: number): boolean {
    const night = 1 - w.daylight;
    if (night < 0.03) return false;
    if (t > this.shootAt) {
      const L = this.L;
      this.shootAt = t + 150 + Math.random() * 300;
      this.shootStart = t;
      this.shootX = L.W * (0.1 + Math.random() * 0.8);
      this.shootY = 10 + Math.random() * L.H * 0.2;
    }
    return true;
  }

  /** The shooting star's line now (x0, y0, x1, y1), or null. */
  private shoot(t: number): [number, number, number, number] | null {
    const sp = (t - this.shootStart) / 0.7;
    if (!(sp > 0 && sp < 1)) return null;
    const len = 70 * this.L.u;
    const x = this.shootX + sp * len * 1.6, y = this.shootY + sp * len * 0.7;
    return [x - len * 0.9, y - len * 0.4, x, y];
  }

  /** Where the stars (and a shooting star) are, screen px boxes, for the cells they need. */
  skyMarks(t: number, want: (x0: number, y0: number, x1: number, y1: number) => void) {
    const st = this.stars;
    for (let i = 0; i < st.length; i += 3) want(st[i] - 1, st[i + 1] - 1, st[i] + 2.6, st[i + 1] + 2.6);
    const s = this.shoot(t);
    if (s) want(s[0] - 2, s[1] - 2, s[2] + 2, s[3] + 2);
  }

  /** Stars and the occasional shooting star (see `sky`), within x0..x1, y0..y1. */
  drawStars(ctx: CanvasRenderingContext2D, w: World, t: number,
    x0 = -Infinity, y0 = -Infinity, x1 = Infinity, y1 = Infinity) {
    const night = 1 - w.daylight;
    if (night < 0.03) return;
    const { pal } = this;
    const clear = 1 - w.rain * 0.9;

    ctx.fillStyle = pal.text;
    const st = this.stars;
    for (let i = 0; i < st.length; i += 3) {
      const s = i % 9 === 0 ? 1.6 : 1.1;
      if (st[i] > x1 || st[i] + s < x0 || st[i + 1] > y1 || st[i + 1] + s < y0) continue;
      const tw = noise1(t * 1.6 + st[i + 2]);
      ctx.globalAlpha = night * clear * (0.15 + 0.55 * tw * tw);
      ctx.fillRect(st[i], st[i + 1], s, s);
    }

    // Shooting star through a gap in the canopy
    const sh = this.shoot(t);
    if (sh) {
      const sp = (t - this.shootStart) / 0.7;
      ctx.strokeStyle = pal.text;
      ctx.lineWidth = 1;
      ctx.globalAlpha = night * clear * Math.sin(sp * Math.PI) * 0.8;
      ctx.beginPath();
      ctx.moveTo(sh[0], sh[1]);
      ctx.lineTo(sh[2], sh[3]);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /**
   * The moon: in the left gutter through the first half of the night, the
   * right gutter in the second. Crescent waxes toward full across the month.
   * Its own small layer, so it is drawn at the screen's density and only
   * redrawn when it changes. Returns [x, y, reach, alpha], or null by day.
   */
  moon(w: World): [number, number, number, number] | null {
    const night = 1 - w.daylight;
    if (night < 0.03) return null;
    const { L } = this;
    const left = w.moonX < 0.5;
    const r = 9 + 6 * L.u;
    const gutter = left ? L.colL : L.W - L.colR;
    const mx = left ? Math.max(gutter * 0.5, r + 8) : Math.min(L.W - gutter * 0.5, L.W - r - 8);
    const my = 34 + 26 * L.u + Math.abs(w.moonX - 0.5) * 2 * 30;
    return [mx, my, r * 4 + 2, night * (1 - w.rain * 0.9)];
  }

  drawMoon(ctx: CanvasRenderingContext2D, w: World) {
    const m = this.moon(w);
    if (!m) return;
    const { L, pal } = this;
    const [mx, my, , clear] = m;
    const left = w.moonX < 0.5;
    const r = 9 + 6 * L.u;
    ctx.globalAlpha = clear * 0.22;
    ctx.drawImage(this.glowViolet, mx - r * 4, my - r * 4, r * 8, r * 8);
    ctx.strokeStyle = pal.inkSoft;
    ctx.lineWidth = 1.1;
    ctx.globalAlpha = clear * 0.85;
    ctx.beginPath();
    ctx.arc(mx, my, r, 0, TAU);
    ctx.stroke();
    // shadow hatch on the dark limb
    const phase = (Date.now() / 86400000 / 29.53) % 1; // lunar-ish
    const shade = Math.abs(phase - 0.5) * 2; // 0 full, 1 new
    const dir = left ? -1 : 1;
    ctx.globalAlpha = clear * 0.45;
    ctx.beginPath();
    const lines = Math.round(2 + shade * 7);
    for (let i = 0; i < lines; i++) {
      const f = (i + 0.5) / lines;
      const yy = my - r + 2 * r * f;
      const half = Math.sqrt(Math.max(0, r * r - (yy - my) * (yy - my)));
      const span = half * (0.15 + 0.85 * shade);
      ctx.moveTo(mx + dir * half, yy + 0.3);
      ctx.lineTo(mx + dir * (half - span), yy - 0.3);
    }
    ctx.stroke();

    ctx.globalAlpha = 1;
  }

  /** Aim the key beam at a point on the page (or NaN to let it wander). */
  focus(x: number, y: number) { this.focusX = x; this.focusY = y; }

  /** Sunbeams by day (angle tracks the hour), a cool moonbeam by night. */
  drawBeams(ctx: CanvasRenderingContext2D, w: World, t: number) {
    const { L } = this;
    const clear = 1 - w.rain * 0.85;
    const day = w.daylight * clear;
    const len = L.H * 1.15;
    if (day > 0.02) {
      const n = 2 + Math.floor(L.W / 520);
      const lean = w.sunLean;
      // The key beam: one wider, brighter shaft that falls on the hero copy,
      // so the words sit in the light instead of beside it.
      if (!Number.isNaN(this.focusX)) {
        const depth = this.focusY + 30;
        const x = this.focusX + depth * Math.sin(lean);
        const wd = (110 + 40 * noise1(t * 0.05)) * (0.8 + 0.3 * L.u);
        const flick = 0.7 + 0.3 * noise1(t * 0.2 + 11);
        ctx.globalAlpha = day * flick * 0.13;
        ctx.save();
        ctx.translate(x, -30);
        ctx.rotate(lean);
        ctx.drawImage(this.beamWarm, -wd / 2, 0, wd, len);
        ctx.restore();
      }
      for (let i = 0; i < n; i++) {
        const f = (i + 0.5) / n;
        const x = L.W * f + snoise1(i * 3.7) * 60 - lean * 80;
        const wd = (34 + 40 * noise1(i * 9.1)) * (0.8 + 0.3 * L.u);
        const flick = 0.55 + 0.45 * noise1(t * 0.25 + i * 4.3);
        ctx.globalAlpha = day * flick * 0.11 * (0.7 + 0.6 * (1 - w.dawn * 0.5));
        ctx.save();
        ctx.translate(x, -30);
        ctx.rotate(lean);
        ctx.drawImage(this.beamWarm, -wd / 2, 0, wd, len);
        ctx.restore();
      }
    }
    const night = (1 - w.daylight) * clear;
    if (night > 0.02) {
      const left = w.moonX < 0.5;
      const x = left ? L.colL * 0.5 + 40 : L.W - (L.W - L.colR) * 0.5 - 40;
      ctx.globalAlpha = night * 0.05 * (0.6 + 0.4 * noise1(t * 0.2));
      ctx.save();
      ctx.translate(x, -10);
      ctx.rotate(left ? 0.25 : -0.25);
      ctx.drawImage(this.beamCool, -70 * L.u, 0, 140 * L.u, len);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** Spots of light on the ground that swim as the canopy moves. */
  drawDapples(ctx: CanvasRenderingContext2D, w: World, t: number) {
    const clear = 1 - w.rain * 0.9;
    const day = w.daylight * clear, night = (1 - w.daylight) * clear;
    if (day < 0.02 && night < 0.02) return;
    const d = this.dapples;
    const sprite = day > night ? this.glowWarm : this.glowViolet;
    const a = Math.max(day * 0.045, night * 0.035);
    for (let i = 0; i < d.length; i += 4) {
      const ph = d[i + 3];
      const gust = w.wind.gust(t);
      const x = d[i] + snoise1(t * 0.35 + ph) * 18 + gust * 9;
      const rx = d[i + 2] * (0.8 + 0.2 * noise1(t * 0.5 + ph));
      const ry = rx * 0.28;
      ctx.globalAlpha = a * (0.5 + 0.5 * noise1(t * 0.4 + ph * 2));
      ctx.drawImage(sprite, x - rx, d[i + 1] - ry, rx * 2, ry * 2);
    }
    ctx.globalAlpha = 1;
  }

  /**
   * The thin ground haze under low mist: a gradient over the lower 40% of
   * the screen from clear to inkSoft at .16, at this opacity. The page shows
   * it as a CSS gradient, which costs nothing per frame.
   */
  haze(w: World): number { return w.mist < 0.02 ? 0 : w.mist * 0.55; }

  /** Low mist at dawn and after rain: drifting pads (the haze is `haze`). */
  drawMist(ctx: CanvasRenderingContext2D, w: World, t: number) {
    if (w.mist < 0.02) return;
    const { L } = this;
    const n = 3 + Math.floor(L.W / 400);
    const span = L.W + 400;
    for (let i = 0; i < n; i++) {
      const x = ((t * (6 + i * 1.5) + i * 331) % span) - 200;
      const y = L.H - 10 - (i % 3) * 14 * L.u - noise1(t * 0.1 + i) * 10;
      const wd = (160 + 90 * noise1(i * 7.7)) * L.u;
      ctx.globalAlpha = w.mist * 0.11 * (0.6 + 0.4 * noise1(t * 0.2 + i * 3));
      ctx.drawImage(this.mist, x - wd / 2, y - 22, wd, 44);
    }
    ctx.globalAlpha = 1;
  }

  /** Little glow used by fireflies; exposed so creatures can share the sprite. */
  get fireflyGlow() { return this.glowViolet; }
}

export { clamp, lerp };
