// The forest clearing: one fixed canvas behind the page, one rAF loop.
//
// Coordinates are screen pixels. The site zooms <html> (1.35 at md, 1.7 at
// lg), so a fixed element's CSS size is viewport/zoom while its bounding rect
// and pointer events are in real screen pixels; we size the bitmap from the
// rect and never touch the CSS value. Zoom (rect / offsetWidth) is only used
// to scale the creatures so they stay in proportion with the type.
//
// Draw order, back to front: sky → sunbeams → trunks (static layer) →
// branches and leaves → dapples → puddles → falling things and rain → owl,
// woodpecker, fireflies, butterflies → mist → grass → deer and fox → the
// column scrim → the bear. Everything under the scrim is dimmed where it
// passes behind the text; only the bear (which you summoned) walks in front
// of it, translucent and hugging the bottom edge.

import { Bear } from './bear';
import { Creatures } from './creatures';
import { Flora, type Layout } from './flora';
import { Light } from './light';
import { readPalette, rgba, type Palette } from './palette';
import { Particles } from './particles';
import { clamp } from './rng';
import { World, type Overrides } from './world';

export class Scene {
  readonly world = new World();
  private ctx: CanvasRenderingContext2D;
  private staticLayer = document.createElement('canvas');
  private dpr = 1;
  private W = 0;
  private H = 0;
  private u = 1;
  private L!: Layout;
  private pal!: Palette;
  private flora!: Flora;
  private light!: Light;
  private particles!: Particles;
  private creatures!: Creatures;
  private bear!: Bear;
  private scrim!: CanvasGradient;
  private scrimX = 0;
  private scrimW = 0;
  private reading = false;

  private px = -9999;
  private py = -9999;
  private t = 0;
  private last = 0;
  private raf = 0;
  private running = false;
  private resizeTimer = 0;
  private slow = 0;
  private half = false;
  private odd = false;

  constructor(readonly canvas: HTMLCanvasElement, readonly reduce: boolean) {
    this.ctx = canvas.getContext('2d', { alpha: true })!;
    this.measure();
    this.build();
  }

  set overrides(o: Overrides) {
    this.world.overrides = o;
    if (this.reduce) this.still();
  }

  // ── layout ───────────────────────────────────────────────────────────────

  private measure(): boolean {
    const rect = this.canvas.getBoundingClientRect();
    const W = Math.round(rect.width), H = Math.round(rect.height);
    if (W === 0 || H === 0) return false;
    const changed = W !== this.W || Math.abs(H - this.H) > 90;
    this.W = W; this.H = H;
    const zoom = this.canvas.offsetWidth ? rect.width / this.canvas.offsetWidth : 1;
    this.u = clamp(zoom, 1, 2);
    return changed;
  }

  /** Where the text column is, so the scenery can keep clear of it. */
  private column(): [number, number] {
    const main = document.querySelector('main');
    if (!main) return [this.W * 0.1, this.W * 0.9];
    const r = main.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(main).paddingLeft || '0') * this.u;
    return [r.left + pad * 0.45, r.right - pad * 0.45];
  }

  private build() {
    const { canvas, ctx, W, H } = this;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * this.dpr);
    canvas.height = Math.round(H * this.dpr);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const [colL, colR] = this.column();
    this.L = { W, H, colL, colR, u: this.u, mobile: W < 640 };
    this.pal = readPalette();
    this.flora = new Flora(this.L, 7331);
    this.light = new Light(this.L, this.pal, ctx);
    this.particles = new Particles(this.flora);
    this.creatures = new Creatures(this.flora, this.pal, this.light.fireflyGlow, this.particles);
    this.bear = new Bear(this.flora, this.pal);

    this.staticLayer.width = canvas.width;
    this.staticLayer.height = canvas.height;
    const sctx = this.staticLayer.getContext('2d')!;
    sctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.flora.drawStatic(sctx, this.pal);

    this.rescrim();
  }

  /** Soft darkening behind the text column; feathered so it has no edge. */
  private rescrim() {
    const [colL, colR] = this.column();
    this.reading = !!document.querySelector('main article');
    const feather = this.W < 640 ? 12 : 30;
    const wide = (colR - colL) / this.W;
    const a = this.reading ? .9 : wide > .85 ? .58 : .52;
    this.scrimX = colL - feather;
    this.scrimW = colR - colL + feather * 2;
    const g = this.ctx.createLinearGradient(this.scrimX, 0, this.scrimX + this.scrimW, 0);
    const f = feather / this.scrimW;
    g.addColorStop(0, rgba(this.pal.bgRGB, 0));
    g.addColorStop(f, rgba(this.pal.bgRGB, a));
    g.addColorStop(1 - f, rgba(this.pal.bgRGB, a));
    g.addColorStop(1, rgba(this.pal.bgRGB, 0));
    this.scrim = g;
    this.L.colL = colL; this.L.colR = colR;
  }

  /** After a client-side navigation the column may differ; re-measure cheaply. */
  pageLoad() {
    if (this.measure()) this.build();
    else this.rescrim();
    if (this.reduce) this.still();
  }

  resize() {
    window.clearTimeout(this.resizeTimer);
    this.resizeTimer = window.setTimeout(() => {
      if (this.measure()) this.build();
      else this.rescrim();
      if (this.reduce) this.still();
    }, 160);
  }

  // ── input ────────────────────────────────────────────────────────────────

  pointer(x: number, y: number) { this.px = x; this.py = y; }
  pointerGone() { this.px = -9999; this.py = -9999; }

  /** Clicks on empty page: shake a trunk, wake the owl, ripple a puddle. */
  click(x: number, y: number) {
    const F = this.flora;
    if (this.creatures.click(x, y, this.t)) return;
    for (const tr of F.trunks) {
      const tx = F.trunkXAt(tr, y), w = F.trunkWAt(tr, y);
      if (Math.abs(x - tx) < w * 0.5 + 8) {
        F.shakeTree(tr.tree, 0.9);
        this.particles.shower(tx, Math.min(y, this.H * 0.4), 4, this.world.season === 'spring' ? 1 : 0);
        return;
      }
    }
    if (y > this.H - 40 * this.u && this.world.wet > 0.1) this.particles.ripple(x, this.H - 3);
  }

  summonBear() {
    if (this.reduce) { this.bear.rest(); this.draw(); }
    else this.bear.trigger();
  }

  /** Dev only: ms per stage over 20 frames, plus object counts. */
  profile() {
    const stages: Record<string, number> = {};
    const time = (k: string, fn: () => void) => { const s = performance.now(); fn(); stages[k] = (stages[k] ?? 0) + (performance.now() - s) / 20; };
    const { ctx, W, H, world, pal, flora, light, particles, creatures, bear, t, px, py } = this;
    for (let i = 0; i < 20; i++) {
      const ink = pal.nightInk[0];
      time('step', () => this.step(1 / 60));
      time('clear', () => ctx.clearRect(0, 0, W, H));
      time('sky+beams', () => { light.drawSky(ctx, world, t); light.drawBeams(ctx, world, t); });
      time('static', () => ctx.drawImage(this.staticLayer, 0, 0, W, H));
      time('branches', () => flora.drawBranches(ctx, ink, 0.9));
      time('leaves', () => flora.drawLeaves(ctx, ink, pal.violet, 1, world.season));
      time('dapples', () => light.drawDapples(ctx, world, t));
      time('particles', () => { particles.drawDripsAndRipples(ctx, pal, this.u); particles.drawFalling(ctx, pal, ink, 1); particles.drawRain(ctx, pal, world, t); });
      time('creatures', () => creatures.drawMid(ctx, ink, 1, world, t, px, py));
      time('mist', () => light.drawMist(ctx, world, t));
      time('ground', () => flora.drawGround(ctx, ink, 1));
      time('scrim', () => { ctx.fillStyle = this.scrim; ctx.fillRect(this.scrimX, 0, this.scrimW, H); });
      time('actors', () => { creatures.drawActors(ctx, ink, 1, px, py, t); bear.draw(ctx, pal.inkSoft, px, py, t, 1 / 60); });
    }
    return { stages, branches: flora.n, leaves: flora.ln, grass: flora.gn, dpr: this.dpr, W, H };
  }
  inspect() { return { bear: this.bear.inspect(), creatures: this.creatures.inspect(), running: this.running, time: this.t }; }
  summonFox() { this.creatures.summonFox(); }
  summonDeer() { this.creatures.summonDeer(); }

  // ── loop ─────────────────────────────────────────────────────────────────

  start() {
    if (this.reduce) { this.still(); return; }
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  private tick = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.tick);
    // Phones that can't hold 60 drop to every other frame rather than jank.
    this.odd = !this.odd;
    if (this.half && this.odd) return;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (!this.half) {
      if (dt > 0.03) { if (++this.slow > 90) this.half = true; } else this.slow = Math.max(0, this.slow - 2);
    }
    this.step(dt);
    this.draw();
  };

  private lastDt = 1 / 60;

  private step(dt: number) {
    this.t += dt;
    this.lastDt = dt;
    const { t, world } = this;
    world.update(dt, t);
    this.flora.simulate(t, dt, world.wind, this.px, this.py);
    let shake = 0;
    for (let i = 0; i < this.flora.shake.length; i++) shake += this.flora.shake[i];
    this.particles.update(dt, t, world, shake);
    this.creatures.update(dt, t, world, this.px, this.py);
    this.bear.update(dt, t);
  }

  /** Reduced motion: settle the scene and paint a single frame. */
  private still() {
    this.t = 4;
    for (let i = 0; i < 12; i++) this.step(1 / 30);
    for (let i = 0; i < 8; i++) this.particles.shower(Math.random() * this.W, Math.random() * this.H * 0.7, 1, this.world.season === 'winter' ? 2 : 0);
    this.draw();
  }

  private draw() {
    const { ctx, W, H, world, pal, flora, light, particles, creatures, bear, t, px, py } = this;
    ctx.clearRect(0, 0, W, H);
    const nightIdx = Math.round((1 - world.daylight) * 8);
    const ink = pal.nightInk[nightIdx];
    const lm = 0.72 + 0.28 * world.daylight;

    light.drawSky(ctx, world, t);
    light.drawBeams(ctx, world, t);
    ctx.globalAlpha = lm;
    ctx.drawImage(this.staticLayer, 0, 0, W, H);
    ctx.globalAlpha = 1;
    flora.drawBranches(ctx, ink, 0.9 * lm);
    flora.drawLeaves(ctx, ink, pal.violet, lm, world.season);
    light.drawDapples(ctx, world, t);
    flora.drawPuddles(ctx, ink, world.wet * lm);
    particles.drawDripsAndRipples(ctx, pal, this.u);
    particles.drawFalling(ctx, pal, ink, lm);
    particles.drawRain(ctx, pal, world, t);
    creatures.drawMid(ctx, ink, lm, world, t, px, py);
    light.drawMist(ctx, world, t);
    flora.drawGround(ctx, ink, lm);
    creatures.drawActors(ctx, ink, lm, px, py, t);

    if (this.reading) bear.draw(ctx, pal.ink, px, py, t, this.lastDt);
    ctx.fillStyle = this.scrim;
    ctx.fillRect(this.scrimX, 0, this.scrimW, H);
    if (!this.reading) bear.draw(ctx, pal.ink, px, py, t, this.lastDt);
  }
}
