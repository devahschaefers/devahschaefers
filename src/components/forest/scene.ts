// The forest clearing: one fixed canvas behind the page, one rAF loop.
//
// Coordinates are screen pixels. The site zooms <html> (1.35 at md, 1.7 at
// lg), so a fixed element's CSS size is viewport/zoom while its bounding rect
// and pointer events are in real screen pixels; we size the bitmap from the
// rect and never touch the CSS value. Zoom (rect / offsetWidth) is only used
// to scale the creatures so they stay in proportion with the type.
//
// SVG artwork is cached as paths and numeric pen commands. The light,
// weather and creatures share this loop. Two canvases: the forest behind the
// page, and a near layer in front of it (falling leaves, rain, fireflies,
// butterflies, the grass under the sheet, the bear), so the world continues
// across the copy instead of stopping at the edge of the paper.

import { Bear } from './bear';
import { Creatures } from './creatures';
import { Flora, type Layout } from './flora';
import { Light } from './light';
import { readPalette, type Palette } from './palette';
import { Particles } from './particles';
import { clamp } from './rng';
import { World, type Overrides } from './world';

export class Scene {
  readonly world = new World();
  private ctx: CanvasRenderingContext2D;
  private fctx: CanvasRenderingContext2D;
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
  private lastScrollY = 0;
  private scrollV = 0;
  // the trail (Nav.astro): fingerpost in the gutter or plank at the top
  private trailMode: 'post' | 'plank' | 'none' = 'none';
  private plankPerchX = 0;
  private plankPerchY = 0;
  private plankScroll = 0;
  private lastInkIdx = -1;
  private lastLm = -1;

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
  /** last resort for machines that cannot keep up even at half rate: a DPR 1 bitmap */
  private lowRes = false;

  constructor(readonly canvas: HTMLCanvasElement, readonly front: HTMLCanvasElement, readonly reduce: boolean) {
    this.ctx = canvas.getContext('2d', { alpha: true })!;
    this.fctx = front.getContext('2d', { alpha: true })!;
    this.measure();
    this.build();
    this.syncTrail(false);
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
    const { W, H, ctx } = this;
    this.sizeBitmaps();

    const [colL, colR] = this.column();
    const { mode, postX } = this.trail();
    this.trailMode = mode;
    this.L = { W, H, colL, colR, u: this.u, mobile: W < 640, postX: mode === 'post' ? postX : -1 };
    this.pal = readPalette();
    this.flora = new Flora(this.L, 7331);
    this.light = new Light(this.L, this.pal, ctx);
    this.particles = new Particles(this.flora);
    this.creatures = new Creatures(this.flora, this.pal, this.light.fireflyGlow, this.particles);
    this.bear = new Bear(this.flora, this.pal);

    this.paintStatic();
    this.recolumn();
  }

  private sizeBitmaps() {
    const { canvas, ctx, front, fctx, W, H } = this;
    this.dpr = this.lowRes ? 1 : Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * this.dpr);
    canvas.height = Math.round(H * this.dpr);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    front.width = canvas.width;
    front.height = canvas.height;
    fctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  private paintStatic() {
    this.staticLayer.width = this.canvas.width;
    this.staticLayer.height = this.canvas.height;
    const sctx = this.staticLayer.getContext('2d')!;
    sctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.flora.drawStatic(sctx, this.pal);
  }

  /** The column may move between pages (note vs. sheet); creatures home by it. */
  private recolumn() {
    const [colL, colR] = this.column();
    this.L.colL = colL; this.L.colR = colR;
  }

  /** Where the nav is and what it is. */
  private trail(): { mode: 'post' | 'plank' | 'none'; postX: number } {
    const nav = document.querySelector<HTMLElement>('[data-trail]');
    if (!nav) return { mode: 'none', postX: -1 };
    const fixed = getComputedStyle(nav).position === 'fixed';
    if (!fixed) return { mode: 'plank', postX: -1 };
    const post = nav.querySelector<HTMLElement>('[data-post]');
    const r = post?.getBoundingClientRect();
    return { mode: 'post', postX: r ? r.left + r.width / 2 : -1 };
  }

  /**
   * Seat the owl on the active board (or the plank above the active word)
   * and aim the key beam at the hero. `hop` when the scene persisted across
   * a navigation, so the owl jumps to the board you chose.
   */
  private syncTrail(hop: boolean) {
    let mode = this.trail().mode;
    if (mode !== this.trailMode) { this.build(); mode = this.trailMode; }
    const perch = document.querySelector<HTMLElement>('[data-board][aria-current="page"] [data-perch]');
    const r = perch?.getBoundingClientRect();
    if (!r || mode === 'none') {
      this.creatures.clearPerch();
    } else if (mode === 'post') {
      this.creatures.setPerch(r.left, r.top, hop);
    } else {
      this.plankPerchX = r.left; this.plankPerchY = r.top; this.plankScroll = window.scrollY;
      this.creatures.setPerch(r.left, r.top, hop);
    }
    const hero = document.querySelector<HTMLElement>('[data-hero]');
    if (hero) {
      const h = hero.getBoundingClientRect();
      this.light.focus(h.left + h.width * 0.5, h.top + h.height * 0.45);
    } else {
      this.light.focus(NaN, 0);
    }
    this.creatures.climb(this.scrollProgress());
  }

  /** 0..1 through a page that is long enough to be read, else 0. */
  private scrollProgress(): number {
    const doc = document.documentElement;
    const max = doc.scrollHeight - doc.clientHeight;
    if (max <= 0 || doc.scrollHeight < doc.clientHeight * 1.4) return 0;
    return clamp(doc.scrollTop / max, 0, 1);
  }

  /** After a client-side navigation the column may differ; re-measure cheaply. */
  pageLoad(hop = true) {
    if (this.measure()) this.build();
    else this.recolumn();
    this.lastScrollY = window.scrollY;
    this.syncTrail(hop);
    if (this.reduce) this.still();
  }

  resize() {
    window.clearTimeout(this.resizeTimer);
    this.resizeTimer = window.setTimeout(() => {
      if (this.measure()) this.build();
      else this.recolumn();
      this.syncTrail(false);
      if (this.reduce) this.still();
    }, 160);
  }

  /** Board hover: the woodpecker answers with a few taps. */
  peck() { this.creatures.peck(); }

  /**
   * Reduced motion on a phone: the still frame has the owl on the plank, and
   * the plank scrolls, so repaint (no simulation step) as the page moves.
   */
  scrolled() {
    if (!this.reduce || this.trailMode !== 'plank') return;
    this.creatures.setPerch(this.plankPerchX, this.plankPerchY + this.plankScroll - window.scrollY, false);
    this.creatures.update(0, this.t, this.world, this.px, this.py);
    this.draw();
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

  /**
   * Dev only: ms per stage over 20 frames, plus object counts. With `flush`
   * each stage is forced through the rasteriser (a 1px readback) so the cost
   * includes painting, not just recording the commands.
   */
  profile(flush = false) {
    const stages: Record<string, number> = {};
    const sync = () => { if (flush) { this.ctx.getImageData(0, 0, 1, 1); this.fctx.getImageData(0, 0, 1, 1); } };
    const time = (k: string, fn: () => void) => { sync(); const s = performance.now(); fn(); sync(); stages[k] = (stages[k] ?? 0) + (performance.now() - s) / 20; };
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
      time('particles', () => { particles.drawDripsAndRipples(ctx, pal, this.u); particles.drawFalling(this.fctx, pal, ink, 1); particles.drawRain(this.fctx, pal, world, t); });
      time('creatures', () => { creatures.drawMid(ctx, ink, 1, world, t, px, py); creatures.drawAir(this.fctx, ink, 1, world, t); });
      time('mist', () => light.drawMist(ctx, world, t));
      time('ground', () => { flora.drawGround(ctx, ink, 1); flora.drawGround(this.fctx, ink, 1, true); });
      time('actors', () => { creatures.drawActors(ctx, ink, 1, px, py, t); bear.draw(this.fctx, pal.inkSoft, px, py, t, 1 / 60); });
    }
    return { stages, branches: flora.n, leaves: flora.ln, grass: flora.gn, dpr: this.dpr, W, H };
  }
  inspect() { return { bear: this.bear.inspect(), creatures: this.creatures.inspect(), running: this.running, time: this.t, pointer: [this.px, this.py], half: this.half, size: [this.W, this.H, this.dpr] }; }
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
    // Machines that can't keep up drop to every other frame rather than
    // jank, and if that is still not enough, to a DPR 1 bitmap (a quarter of
    // the pixels), so the page under the forest stays responsive. "Can't keep
    // up" is under ~22 fps: a browser capped at 30 (energy saver, low power
    // mode, a 30 Hz panel) is keeping up and must not be halved to 15.
    this.odd = !this.odd;
    if (this.half && this.odd) return;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (!this.lowRes) {
      if (dt > 0.045) this.slow++; else this.slow = Math.max(0, this.slow - 2);
      if (!this.half) {
        if (this.slow > 90) { this.half = true; this.slow = 0; }
      } else if (this.slow > 45 && this.dpr > 1) {
        this.lowRes = true;
        this.sizeBitmaps();
        this.paintStatic();
      }
    }
    this.step(dt);
    this.draw();
  };

  private lastDt = 1 / 60;

  private step(dt: number) {
    this.t += dt;
    this.lastDt = dt;
    const { t, world } = this;
    // Scrolling is moving through the clearing: fast scrolls stir the wind.
    const sy = window.scrollY;
    const v = Math.abs(sy - this.lastScrollY) / Math.max(dt, 1 / 120);
    this.lastScrollY = sy;
    this.scrollV += (v - this.scrollV) * Math.min(1, dt * 6);
    if (this.scrollV > 700) world.wind.stir(t, clamp(this.scrollV / 2200, 0.5, 1.5));
    world.update(dt, t);
    this.flora.simulate(t, dt, world.wind, this.px, this.py);
    let shake = 0;
    for (let i = 0; i < this.flora.shake.length; i++) shake += this.flora.shake[i];
    this.particles.update(dt, t, world, shake);
    if (this.trailMode === 'plank') {
      // The plank scrolls with the page; the owl rides it.
      this.creatures.setPerch(this.plankPerchX, this.plankPerchY + this.plankScroll - window.scrollY, false);
    }
    this.creatures.climb(this.scrollProgress());
    this.creatures.update(dt, t, world, this.px, this.py);
    this.bear.update(dt, t);
  }

  /** Let the DOM wood (Nav.astro) share the night's ink and dimming. */
  private shareInk(nightIdx: number, lm: number) {
    const root = document.documentElement.style;
    if (nightIdx !== this.lastInkIdx) {
      this.lastInkIdx = nightIdx;
      root.setProperty('--forest-ink', this.pal.nightInk[nightIdx]);
    }
    if (Math.abs(lm - this.lastLm) > 0.03) {
      this.lastLm = lm;
      root.setProperty('--forest-lm', lm.toFixed(2));
    }
  }

  /** Reduced motion: settle the scene and paint a single frame. */
  private still() {
    this.t = 4;
    this.lastScrollY = window.scrollY;
    for (let i = 0; i < 12; i++) this.step(1 / 30);
    for (let i = 0; i < 8; i++) this.particles.shower(Math.random() * this.W, Math.random() * this.H * 0.7, 1, this.world.season === 'winter' ? 2 : 0);
    this.draw();
  }

  private draw() {
    const { ctx, fctx, W, H, world, pal, flora, light, particles, creatures, bear, t, px, py } = this;
    ctx.clearRect(0, 0, W, H);
    fctx.clearRect(0, 0, W, H);
    const nightIdx = Math.round((1 - world.daylight) * 8);
    const ink = pal.nightInk[nightIdx];
    const lm = 0.72 + 0.28 * world.daylight;
    this.shareInk(nightIdx, lm);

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
    creatures.drawMid(ctx, ink, lm, world, t, px, py);
    light.drawMist(ctx, world, t);
    flora.drawGround(ctx, ink, lm);
    creatures.drawActors(ctx, ink, lm, px, py, t);

    // In front of the page: the grass under the sheet, the bear, what falls
    // and what flies.
    flora.drawGround(fctx, ink, lm, true);
    bear.draw(fctx, pal.ink, px, py, t, this.lastDt);
    particles.drawFalling(fctx, pal, ink, lm);
    particles.drawRain(fctx, pal, world, t);
    creatures.drawAir(fctx, ink, lm, world, t);
  }
}
