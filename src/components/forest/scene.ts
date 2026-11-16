// The forest clearing: one fixed canvas behind the page, one rAF loop. It
// runs in a worker where the browser allows (see worker.ts), so it never
// touches the DOM: the page is measured on the main thread (page.ts) and
// arrives as a PageInfo, and what the DOM needs back (the night's ink, the
// quality tier to remember, the first frame) goes out through SceneOut.
//
// Coordinates are screen pixels. The site zooms <html> (1.35 at md, 1.7 at
// lg), so a fixed element's CSS size is viewport/zoom while its bounding rect
// and pointer events are in real screen pixels; the bitmap is sized from the
// rect. Zoom (rect / offsetWidth) is only used to scale the creatures so they
// stay in proportion with the type.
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
import type { PageInfo } from './page';
import type { Palette } from './palette';
import { Particles } from './particles';
import { clamp } from './rng';
import { context, surface, type Surface } from './surface';
import { World, type Overrides } from './world';

// Quality tiers, best first. Where canvas is drawn on the GPU (Chrome, Safari)
// the forest stays on the first. Where it is drawn on the CPU (Firefox on
// many machines) the cost goes with pixels: about 60 ms a frame for two
// 1440x900 bitmaps at DPR 2, which leaves the page nothing. So drawn frames
// are timed, and the forest steps down until a frame costs what the page can
// spare: the frame rate first, then the bitmap resolution. Below the top tier
// the canopy (trunks, boughs, leaves: half the frame) is redrawn into a cache
// every other frame and the cache is copied in between; leaves sway about a
// pixel per redraw at that rate, while animals, light and rain keep the full
// rate. Where it settles is remembered for the next visit, and after a few
// good seconds it tries the tier above once.
const TIERS = [
  { dpr: 2, fps: 60, lazy: false },
  { dpr: 2, fps: 30, lazy: true },
  { dpr: 1.5, fps: 30, lazy: true },
  { dpr: 1, fps: 30, lazy: true },
] as const;
/** share of a frame's cost left once the canopy is redrawn every other frame */
const LAZY = 0.65;
/**
 * Ms a drawn frame may take. On the main thread, about half the interval at
 * 60 and 40% at 30, so the page keeps the rest. In a worker the page is not
 * waiting, but the forest still shouldn't keep a laptop's core busy.
 */
const budget = (fps: number, offThread: boolean) =>
  offThread ? (fps >= 60 ? 10 : 17) : (fps >= 60 ? 8 : 13);

export interface SceneOut {
  /** the night's ink and the dimming, shared with the DOM wood (Nav, Sheet...) */
  ink(ink: string, lm: string): void;
  /** the tier the governor settled on, and whether a try above failed */
  tier(t: number, lock: boolean): void;
  /** the first frame is on the canvases */
  ready(): void;
}

export class Scene {
  readonly world = new World();
  private ctx: CanvasRenderingContext2D;
  private fctx: CanvasRenderingContext2D;
  private staticLayer = surface(1, 1);
  /** trunks + boughs + leaves, for the lazy tiers */
  private canopyLayer = surface(1, 1);
  private canopyDue = true;
  private dpr = 1;
  private W = 0;
  private H = 0;
  private u = 1;
  private L!: Layout;
  private flora!: Flora;
  private light!: Light;
  private particles!: Particles;
  private creatures!: Creatures;
  private bear!: Bear;
  private page!: PageInfo;
  private scrollY = 0;
  // page beyond the viewport: the canopy fringe belongs to the top of the
  // page and the ground to its foot, so both leave as the visitor climbs
  private above = 0;
  private below = 0;
  private stillNear = true;
  private deviceDpr = 1;
  private readied = false;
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
  /** index into TIERS, and the governor's measuring window */
  private tier = 0;
  private tierLocked = false;
  private tierPinned = false;
  private probing = false;
  private warm = 3;
  private winN = 0;
  private winWork = new Float32Array(12);
  private winGap = new Float32Array(12);
  private fastWins = 0;
  /** for inspect(): frames drawn, and the last window's median ms and gap */
  private drawn = 0;
  private lastWork = 0;
  private lastGap = 0;

  constructor(readonly canvas: Surface, readonly front: Surface, readonly reduce: boolean,
    private readonly offThread: boolean, private pal: Palette, page: PageInfo,
    saved: [number, boolean], private readonly out: SceneOut) {
    this.ctx = context(canvas, { alpha: true });
    this.fctx = context(front, { alpha: true });
    if (!reduce && saved[0] >= 0 && saved[0] < TIERS.length) [this.tier, this.tierLocked] = saved;
    this.measure(page);
    this.build();
    this.syncTrail(false);
  }

  set overrides(o: Overrides) {
    this.world.overrides = o;
    if (this.reduce) this.still();
  }

  // ── layout ───────────────────────────────────────────────────────────────

  private measure(p: PageInfo): boolean {
    this.page = p;
    this.scrollY = p.scrollY;
    this.above = p.above; this.below = p.below;
    const dprChanged = p.dpr !== this.deviceDpr;
    this.deviceDpr = p.dpr;
    if (p.W === 0 || p.H === 0) return false;
    const changed = p.W !== this.W || Math.abs(p.H - this.H) > 90 || (dprChanged && this.tierDpr(this.tier) !== this.dpr);
    this.W = p.W; this.H = p.H;
    this.u = p.u;
    return changed;
  }

  private build() {
    const { W, H, ctx } = this;
    this.sizeBitmaps();

    const { colL, colR, trail: mode, postX } = this.page;
    this.trailMode = mode;
    this.L = { W, H, colL, colR, u: this.u, mobile: W < 640, postX: mode === 'post' ? postX : -1, readL: Infinity, readT: 0, readR: -Infinity, readB: 0 };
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
    this.dpr = this.tierDpr(this.tier);
    canvas.width = Math.round(W * this.dpr);
    canvas.height = Math.round(H * this.dpr);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    front.width = canvas.width;
    front.height = canvas.height;
    fctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  private paintStatic() {
    this.canopyDue = true;
    this.canopyLayer.width = 1; // sized on first use, so the top tier never pays for it
    this.staticLayer.width = this.canvas.width;
    this.staticLayer.height = this.canvas.height;
    const sctx = context(this.staticLayer);
    sctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.flora.drawStatic(sctx, this.pal);
  }

  /** The column may move between pages (note vs. sheet); creatures home by it. */
  private recolumn() {
    this.L.colL = this.page.colL; this.L.colR = this.page.colR;
  }

  /**
   * Seat the owl on the active board (or the plank above the active word)
   * and aim the key beam at the hero. `hop` when the scene persisted across
   * a navigation, so the owl jumps to the board you chose.
   */
  private syncTrail(hop: boolean) {
    let mode = this.page.trail;
    if (mode !== this.trailMode) { this.build(); mode = this.trailMode; }
    const r = this.page.perch;
    if (!r || mode === 'none') {
      this.creatures.clearPerch();
    } else if (mode === 'post') {
      this.creatures.setPerch(r[0], r[1], hop);
    } else {
      this.plankPerchX = r[0]; this.plankPerchY = r[1]; this.plankScroll = this.scrollY;
      this.creatures.setPerch(r[0], r[1], hop);
    }
    const h = this.page.hero;
    if (h) this.light.focus(h[0], h[1]);
    else this.light.focus(NaN, 0);
    this.creatures.climb(this.scrollProgress());
  }

  /** 0..1 through a page that is long enough to be read, else 0. */
  private scrollProgress(): number {
    const max = this.page.scrollMax;
    const p = max > 0 ? clamp(this.scrollY / max, 0, 1) : 0;
    // On the tall tree the page is climbed from the foot: height is progress.
    return this.page.tall && max > 0 ? 1 - p : p;
  }

  /**
   * The page changed under the scene: a client-side navigation (the column
   * may differ; `hop` the owl to the new board), a resize, the webfont.
   */
  layout(p: PageInfo, hop = false) {
    if (this.measure(p)) this.build();
    else this.recolumn();
    this.lastScrollY = this.scrollY;
    this.syncTrail(hop);
    if (this.reduce) this.still();
  }

  scroll(y: number, max: number, above = 0, below = 0) {
    this.scrollY = y;
    this.page.scrollMax = max;
    this.above = above; this.below = below;
    if (this.reduce) this.scrolled();
  }

  /** Board hover: the woodpecker answers with a few taps. */
  peck() { this.creatures.peck(); }

  /**
   * Reduced motion on a phone: the still frame has the owl on the plank, and
   * the plank scrolls, so repaint (no simulation step) as the page moves.
   */
  private scrolled() {
    if (!this.reduce) return;
    if (this.trailMode !== 'plank') {
      // the ground and the fringe still belong to the page: repaint while
      // either is in view, and once more when both have left
      const near = this.above < this.H * 1.3 || this.below < this.H * 0.8;
      if (!near && !this.stillNear) return;
      this.stillNear = near;
      this.flora.simulate(this.t, 0, this.world.wind, this.px, this.py, this.above);
      this.creatures.climb(this.scrollProgress());
      this.creatures.update(0, this.t, this.world, this.px, this.py);
      this.draw();
      return;
    }
    this.creatures.setPerch(this.plankPerchX, this.plankPerchY + this.plankScroll - this.scrollY, false);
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
  inspect() { return { bear: this.bear.inspect(), creatures: this.creatures.inspect(), running: this.running, time: this.t, pointer: [this.px, this.py], tier: this.tier, fps: TIERS[this.tier].fps, locked: this.tierLocked, size: [this.W, this.H, this.dpr], drawn: this.drawn, frameMs: +this.lastWork.toFixed(2), gapMs: +this.lastGap.toFixed(1), offThread: this.offThread }; }
  /** Dev only: pin a tier (the governor stands down), or read the current one. */
  quality(k?: number) {
    if (k !== undefined) { this.tierPinned = true; this.setTier(clamp(Math.round(k), 0, TIERS.length - 1)); }
    return { tier: this.tier, ...TIERS[this.tier], dpr: this.dpr };
  }
  summonFox() { this.creatures.summonFox(); }
  summonDeer() { this.creatures.summonDeer(); }

  // ── loop ─────────────────────────────────────────────────────────────────

  start() {
    if (this.reduce) { this.still(); return; }
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.warm = 3; this.winN = 0;
    this.raf = requestAnimationFrame(this.tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** One frame without starting the loop: the page opened in a window without focus. */
  paint() {
    if (this.reduce) { this.still(); return; }
    this.step(1 / 60);
    this.draw();
  }

  private tick = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.tick);
    // Never faster than ~60 (a 120 Hz panel would double the cost for
    // nothing); on a 30 tier, every other frame.
    const gap = now - this.last;
    if (gap < 1000 / TIERS[this.tier].fps - 4) return;
    this.last = now;
    const t0 = performance.now();
    this.step(Math.min(0.1, gap / 1000));
    this.draw();
    this.drawn++;
    this.govern(performance.now() - t0, gap);
  };

  /**
   * Judge a window of a dozen drawn frames. Too slow means the frame took more
   * than its budget on the main thread, or frames arrived under ~25 fps (a
   * GPU process falling behind shows up there; a browser capped at 30 for
   * energy saving does not trip it). Since cost goes with pixels, a slow
   * window jumps straight to the first tier the measured frame would fit.
   */
  private govern(work: number, gap: number) {
    // The first frames on a tier, or after a pause, carry the resize and warm-up.
    if (this.tierPinned) return;
    if (this.warm > 0) { this.warm--; return; }
    this.winWork[this.winN] = work;
    this.winGap[this.winN] = gap;
    if (++this.winN < 12) return;
    this.winN = 0;
    // Medians: one long frame (a page swap, a GC) says nothing about the tier.
    const w = median(this.winWork), g = median(this.winGap);
    this.lastWork = w; this.lastGap = g;
    const cur = TIERS[this.tier], d = this.tierDpr(this.tier), off = this.offThread;
    const cost = (k: number) => w * (this.tierDpr(k) / d) ** 2 * (TIERS[k].lazy ? LAZY : 1) / (cur.lazy ? LAZY : 1);
    const heavy = w > budget(cur.fps, off);
    if (heavy || g > (cur.fps >= 60 ? 40 : 55)) {
      this.fastWins = 0;
      if (this.probing) this.tierLocked = true;
      this.probing = false;
      let k = this.tier + 1;
      if (heavy) while (k < TIERS.length - 1 && cost(k) > budget(TIERS[k].fps, off)) k++;
      this.setTier(Math.min(k, TIERS.length - 1));
      return;
    }
    this.probing = false;
    if (this.tier === 0 || this.tierLocked) return;
    if (cost(this.tier - 1) < budget(TIERS[this.tier - 1].fps, off) * 0.6) {
      if (++this.fastWins >= 8) {
        this.fastWins = 0;
        this.probing = true;
        this.setTier(this.tier - 1);
      }
    } else this.fastWins = 0;
  }

  private tierDpr(k: number) {
    return Math.min(TIERS[k].dpr, this.deviceDpr || 1);
  }

  private setTier(k: number) {
    if (k === this.tier) return;
    const resize = this.tierDpr(k) !== this.dpr;
    this.tier = k;
    this.warm = 3; this.winN = 0; this.canopyDue = true;
    if (!this.tierPinned) this.out.tier(k, this.tierLocked);
    if (!resize) return;
    // Resizing clears both bitmaps; paint this frame again so nothing blinks.
    this.sizeBitmaps();
    this.paintStatic();
    this.draw();
  }

  private lastDt = 1 / 60;

  private step(dt: number) {
    this.t += dt;
    this.lastDt = dt;
    const { t, world } = this;
    // Scrolling is moving through the clearing: fast scrolls stir the wind.
    const sy = this.scrollY;
    const v = Math.abs(sy - this.lastScrollY) / Math.max(dt, 1 / 120);
    this.lastScrollY = sy;
    this.scrollV += (v - this.scrollV) * Math.min(1, dt * 6);
    if (this.scrollV > 700) world.wind.stir(t, clamp(this.scrollV / 2200, 0.5, 1.5));
    world.update(dt, t);
    this.flora.simulate(t, dt, world.wind, this.px, this.py, this.above);
    let shake = 0;
    for (let i = 0; i < this.flora.shake.length; i++) shake += this.flora.shake[i];
    this.particles.update(dt, t, world, shake);
    if (this.trailMode === 'plank') {
      // The plank scrolls with the page; the owl rides it.
      this.creatures.setPerch(this.plankPerchX, this.plankPerchY + this.plankScroll - this.scrollY, false);
    }
    this.creatures.climb(this.scrollProgress());
    this.creatures.update(dt, t, world, this.px, this.py);
    this.bear.update(dt, t);
  }

  /** Let the DOM wood (Nav.astro) share the night's ink and dimming. */
  private shareInk(nightIdx: number, lm: number) {
    let changed = false;
    if (nightIdx !== this.lastInkIdx) { this.lastInkIdx = nightIdx; changed = true; }
    if (Math.abs(lm - this.lastLm) > 0.03) { this.lastLm = lm; changed = true; }
    if (changed) this.out.ink(this.pal.nightInk[this.lastInkIdx], this.lastLm.toFixed(2));
  }

  /** Reduced motion: settle the scene and paint a single frame. */
  private still() {
    this.t = 4;
    this.lastScrollY = this.scrollY;
    for (let i = 0; i < 12; i++) this.step(1 / 30);
    for (let i = 0; i < 8; i++) this.particles.shower(Math.random() * this.W, Math.random() * this.H * 0.7, 1, this.world.season === 'winter' ? 2 : 0);
    this.draw();
  }

  private drawCanopy(c: CanvasRenderingContext2D, ink: string, lm: number) {
    const { W, H, world, pal, flora } = this;
    if (c !== this.ctx) c.clearRect(0, 0, W, H);
    c.globalAlpha = lm;
    c.drawImage(this.staticLayer, 0, 0, W, H);
    c.globalAlpha = 1;
    flora.drawBranches(c, ink, 0.9 * lm);
    flora.drawLeaves(c, ink, pal.violet, lm, world.season);
  }

  private canopyContext(): CanvasRenderingContext2D {
    const layer = this.canopyLayer;
    if (layer.width !== this.canvas.width || layer.height !== this.canvas.height) {
      layer.width = this.canvas.width;
      layer.height = this.canvas.height;
    }
    const c = context(layer);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    return c;
  }

  /**
   * Where the words are on screen now: the box measured with the page, moved
   * by the scroll since. A still frame (reduced motion) is not redrawn as the
   * page scrolls under it, so there the whole height of the column counts.
   */
  private reread() {
    const L = this.L, r = this.page.read;
    if (!r) { L.readL = Infinity; L.readR = -Infinity; return; }
    const dy = this.scrollY - this.page.scrollY;
    L.readL = r[0]; L.readR = r[2];
    L.readT = this.reduce ? -Infinity : r[1] - dy;
    L.readB = this.reduce ? Infinity : r[3] - dy;
  }

  private draw() {
    const { ctx, fctx, W, H, world, pal, flora, light, particles, creatures, bear, t, px, py } = this;
    this.reread();
    ctx.clearRect(0, 0, W, H);
    fctx.clearRect(0, 0, W, H);
    const nightIdx = Math.round((1 - world.daylight) * 8);
    const ink = pal.nightInk[nightIdx];
    const lm = 0.72 + 0.28 * world.daylight;
    this.shareInk(nightIdx, lm);

    light.drawSky(ctx, world, t);
    light.drawBeams(ctx, world, t);
    if (TIERS[this.tier].lazy && !this.reduce) {
      if (this.canopyDue) this.drawCanopy(this.canopyContext(), ink, lm);
      this.canopyDue = !this.canopyDue;
      ctx.drawImage(this.canopyLayer, 0, 0, W, H);
    } else this.drawCanopy(ctx, ink, lm);
    // The ground lies at the foot of the page. Up the tree it is below the
    // viewport: shifted down while it is near, not drawn at all once gone.
    const drop = Math.round(this.below);
    const ground = drop < H * 0.75;
    if (ground) {
      ctx.save(); ctx.translate(0, drop);
      light.drawDapples(ctx, world, t);
      flora.drawPuddles(ctx, ink, world.wet * lm);
      particles.drawDripsAndRipples(ctx, pal, this.u);
      ctx.restore();
    }
    creatures.drawMid(ctx, ink, lm, world, t, px, py);
    if (ground) {
      ctx.save(); ctx.translate(0, drop);
      light.drawMist(ctx, world, t);
      flora.drawGround(ctx, ink, lm);
      creatures.drawActors(ctx, ink, lm, px, py, t);
      ctx.restore();

      // In front of the page: the grass under the sheet, the bear.
      fctx.save(); fctx.translate(0, drop);
      flora.drawGround(fctx, ink, lm, true);
      bear.draw(fctx, pal.ink, px, py, t, this.lastDt);
      fctx.restore();
    }
    // What falls and what flies passes at every height.
    particles.drawFalling(fctx, pal, ink, lm);
    particles.drawRain(fctx, pal, world, t);
    creatures.drawAir(fctx, ink, lm, world, t);
    if (creatures.owlNear) creatures.drawOwl(fctx, ink, lm, t, px, py);
    if (!this.readied) { this.readied = true; this.out.ready(); }
  }
}

function median(a: Float32Array) {
  const s = Float32Array.from(a).sort();
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
}
