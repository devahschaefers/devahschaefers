// The forest clearing: one rAF loop. It runs in a worker where the browser allows (see worker.ts), so it never
// touches the DOM: the page is measured on the main thread (page.ts) and
// arrives as a PageInfo, and what the DOM needs back (the night's ink, the
// quality tier to remember, the first frame, the vectors and where the
// layers are) goes out through SceneOut.
//
// Coordinates are screen pixels. The site zooms <html> (1.35 at md, 1.7 at
// lg), so a fixed element's CSS size is viewport/zoom while its bounding rect
// and pointer events are in real screen pixels; the bitmap is sized from the
// rect. Zoom (rect / offsetWidth) is only used to scale the creatures so they
// stay in proportion with the type.
//
// The scenery that only sways (trunks, boughs, leaves) is handed to the page
// as SVG, which the browser draws as vectors at the screen's own density;
// the page turns each bough about its root as the wind moves it. The rest is
// drawn here each frame on small canvases at that same density (layers.ts),
// behind the page and in front of it (falling leaves, rain, fireflies,
// butterflies, the grass under the sheet, the bear), so the world continues
// across the copy instead of stopping at the edge of the paper.

import { Bear } from './bear';
import { Creatures } from './creatures';
import { Flora, type BoughSvg, type Layout } from './flora';
import { BOX, Layer, LAYERS, MODE, type LayerName } from './layers';
import { Light } from './light';
import type { PageInfo } from './page';
import type { Palette } from './palette';
import { Particles } from './particles';
import { clamp } from './rng';
import type { Surface } from './surface';
import { World, type Overrides } from './world';

// Quality tiers, best first. The trunks and canopy are vectors the page
// shows (no per-frame cost that grows with the screen), and the creatures
// and the ground are small canvases at the screen's full density. What is
// left to give way on a slow machine is the frame rate, and only after it
// the density of the two full-viewport layers (`full`: soft light behind,
// what falls and flies in front), as a fraction of the device's own.
// `sway` is how often the page is told to turn the boughs and ferns: the
// browser redraws what they cover each time, which in a browser that
// composites on the CPU (no GPU, or none it will use) costs more than the
// frame itself, and the frame timing cannot see it. So where the page finds
// no hardware WebGL it starts at FLOOR_CPU and never climbs above it. Frames
// are timed, the forest steps down while a frame costs more than it can
// spare, it remembers where it settled, and after a few good seconds it tries
// the tier above once.
const TIERS = [
  { fps: 60, sway: 30, full: 1 },
  { fps: 30, sway: 30, full: 1 },
  { fps: 20, sway: 20, full: 1 },
  { fps: 20, sway: 10, full: 1 },
  { fps: 20, sway: 5, full: 1 },
  { fps: 20, sway: 5, full: 0.75 },
  { fps: 20, sway: 5, full: 0.5 },
] as const;
/**
 * Ms a drawn frame may take. On the main thread, about 40% of the interval,
 * so the page keeps the rest; in a worker the page is not waiting, but the
 * forest still shouldn't keep a laptop's core busy: about half of it, and at
 * 20 fps (the floor, where all that is left to give is density) 70%.
 */
const budget = (fps: number, offThread: boolean) =>
  fps >= 60 ? (offThread ? 10 : 8) : fps >= 30 ? (offThread ? 17 : 13) : (offThread ? 35 : 20);
/**
 * Most pixels a full-viewport layer may have (96 MB). Past it (a 4K window at
 * 3x, a 16K panel) the layer of what falls and flies is drawn below the
 * screen's density rather than take more memory than a phone has.
 */
const FULL_PX = 24e6;
/** the best tier where the browser composites on the CPU */
const FLOOR_CPU = 4;
/** soft light behind the trees changes slowly; it is redrawn at most this often */
const SOFT_FPS = 6;

/** What the page shows as SVG: the trunks, and the canopy one root bough at a time. */
export interface SvgScene {
  trunks: string;
  defs: string;
  boughs: SvgPiece[];
  /** the ferns, which stand in front of the ground strip */
  ferns: SvgPiece[];
}
export interface SvgPiece { x: number; y: number; w: number; h: number; ox: number; oy: number; html: string }

export interface SceneOut {
  /** the night's ink and the dimming, shared with the DOM wood (Nav, Sheet...) and the SVG */
  ink(ink: string, lm: string): void;
  /** the tier the governor settled on, and whether a try above failed */
  tier(t: number, lock: boolean): void;
  /** the first frame is on the canvases */
  ready(): void;
  /** the vectors for this layout (and season) */
  svg(s: SvgScene): void;
  /**
   * A frame's changes for the page: the layers' boxes (BOX floats each, in
   * LAYERS order) when any moved, the boughs that turned enough to show
   * (index, radians pairs), the ground haze's opacity when it changed.
   */
  frame(boxes: Float32Array | null, turns: Float32Array | null, haze: number): void;
}

export class Scene {
  readonly world = new World();
  private layers: Record<LayerName, Layer>;
  private list: Layer[];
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
  /** device pixels per screen px: devicePixelRatio, browser zoom included */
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
  // the canopy as the page shows it
  private boughs: BoughSvg[] = [];
  private ferns: BoughSvg[] = [];
  private turned = new Float32Array(0);
  private svgSeason = '';
  private lastHaze = -1;
  private softAt = -1;
  private swayAt = -1;

  private px = -9999;
  private py = -9999;
  private t = 0;
  private last = 0;
  private raf = 0;
  private running = false;
  /** index into TIERS, and the governor's measuring window */
  private tier = 0;
  /** the best tier allowed here (FLOOR_CPU without a GPU compositor) */
  private floor = 0;
  private tierLocked = false;
  private tierPinned = false;
  private probing = false;
  private warm = 3;
  private winN = 0;
  private winWork = new Float32Array(12);
  private winGap = new Float32Array(12);
  private fastWins = 0;
  private slowWins = 0;
  /** frames before this time (the page still loading) are not judged */
  private settleAt = 0;
  /** for inspect(): frames drawn, and the last window's median ms and gap */
  private drawn = 0;
  /** for inspect(): layouts built, SVG handed over, the slowest frame since the last look */
  private builds = 0;
  private svgPosts = 0;
  private worst = 0;
  private lastWork = 0;
  private lastGap = 0;
  /** profile(): ms per stage, when timing */
  private stages: Record<string, number> | null = null;
  private flush = false;

  constructor(surfaces: Record<LayerName, Surface>, readonly reduce: boolean,
    private readonly offThread: boolean, private pal: Palette, page: PageInfo,
    saved: [number, boolean], cpuComposited: boolean, private readonly out: SceneOut) {
    this.layers = Object.fromEntries(LAYERS.map((k) => [k, new Layer(k, surfaces[k])])) as Record<LayerName, Layer>;
    this.list = LAYERS.map((k) => this.layers[k]);
    if (!reduce && saved[0] >= 0 && saved[0] < TIERS.length) [this.tier, this.tierLocked] = saved;
    if (cpuComposited && !reduce) this.floor = FLOOR_CPU;
    this.tier = Math.max(this.tier, this.floor);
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
    const dprChanged = p.dpr !== this.deviceDpr;
    this.deviceDpr = p.dpr;
    if (p.W === 0 || p.H === 0) return false;
    const changed = p.W !== this.W || Math.abs(p.H - this.H) > 90;
    this.W = p.W; this.H = p.H;
    this.u = p.u;
    // A new density (browser zoom, another screen) only resizes the bitmaps;
    // the vectors take care of themselves.
    if (!changed && dprChanged && this.flora) { this.sizeLayers(); this.place(); }
    return changed;
  }

  private build() {
    this.builds++;
    const { W, H } = this;
    const { colL, colR, trail: mode, postX } = this.page;
    this.trailMode = mode;
    this.L = { W, H, colL, colR, u: this.u, mobile: W < 640, postX: mode === 'post' ? postX : -1, readL: Infinity, readT: 0, readR: -Infinity, readB: 0 };
    this.flora = new Flora(this.L, 7331);
    this.flora.prepare(this.pal);
    this.light = new Light(this.L, this.pal);
    this.particles = new Particles(this.flora);
    this.creatures = new Creatures(this.flora, this.pal, this.light.fireflyGlow, this.particles);
    this.bear = new Bear(this.flora, this.pal);
    // The canopy is drawn once, in a pose the wind has had a moment to set.
    this.flora.simulate(this.t, 0, this.world.wind, this.px, this.py);
    this.sizeLayers();
    this.place();
    this.recolumn();
    this.svgSeason = '';
  }

  /** Bitmap sizes: the strips by what stands on them, the full layers by the tier. */
  private sizeLayers() {
    const { W, H, u, layers: Y } = this;
    const d = this.deviceDpr || 1, f = TIERS[this.tier].full;
    const hs = 0.8 + 0.4 * u;
    const cap = Math.sqrt(FULL_PX / (W * H));
    Y.soft.size(W, H, Math.min(d, 1, cap) * f);
    Y.air.size(W, H, Math.min(d * f, cap));
    Y.ground.size(W, Math.max(6 + 80 * u, 53 * hs * 1.15, 46 + 28 * u) + 4, d);
    Y.grass.size(W, Math.max(26 * hs * 1.05, 14 * u) + 6, d);
    const [deer, fox] = this.creatures.actorsMaxTop();
    Y.deer.size(W, deer, d);
    Y.fox.size(W, fox, d);
    Y.bear.size(W, this.bear.reach, d);
    const o = this.creatures.owl(), os = o ? o[2] : u * .68;
    Y.owl.size(2 * (105 * os + 20 * u), 2 * (100 * os + 20 * u), d);
    Y.pecker.size(2 * (75 * u + 16 * u), 2 * (60 * u + 16 * u), d);
    const r = 9 + 6 * u;
    Y.moon.size(2 * (4 * r + 4), 2 * (4 * r + 4), d);
    const b = this.creatures.butterflyReach + 30 * u;
    Y.bf0.size(2 * b, 2 * b, d); Y.bf1.size(2 * b, 2 * b, d); Y.bf2.size(2 * b, 2 * b, d);
  }

  /** The layers that do not follow anything stay where the layout puts them. */
  private place() {
    const { H, layers: Y } = this;
    for (const l of this.list) {
      if (l.name === 'soft' || l.name === 'air') l.at(0, 0);
      else if (MODE[l.name] === 'bottom') l.at(0, H - l.h);
    }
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
    return max > 0 ? clamp(this.scrollY / max, 0, 1) : 0;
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

  scroll(y: number, max: number) {
    this.scrollY = y;
    this.page.scrollMax = max;
    if (this.reduce) this.scrolled();
  }

  /** Board hover: the woodpecker answers with a few taps. */
  peck() { this.creatures.peck(); }

  /**
   * Reduced motion on a phone: the still frame has the owl on the plank, and
   * the plank scrolls, so repaint (no simulation step) as the page moves.
   */
  private scrolled() {
    if (!this.reduce || this.trailMode !== 'plank') return;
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
   * Dev only: ms per layer over 20 frames, plus object counts. With `flush`
   * each layer is forced through the rasteriser (a 1px readback) so the cost
   * includes painting, not just recording the commands.
   */
  profile(flush = false) {
    this.stages = {}; this.flush = flush;
    for (let i = 0; i < 20; i++) {
      const s = performance.now();
      this.step(1 / 60);
      this.lap('step', s);
      this.draw();
    }
    const stages = this.stages;
    for (const k in stages) stages[k] = +(stages[k] / 20).toFixed(2);
    this.stages = null;
    return { stages, branches: this.flora.n, leaves: this.flora.ln, grass: this.flora.gn, boughs: this.boughs.length };
  }

  private lap(k: string, since: number, l?: Layer) {
    if (!this.stages) return;
    if (this.flush && l?.shown) l.ctx.getImageData(0, 0, 1, 1);
    this.stages[k] = (this.stages[k] ?? 0) + performance.now() - since;
  }

  inspect() {
    const worst = this.worst;
    this.worst = 0;
    const layers = Object.fromEntries(this.list.map((l) => [l.name,
      { bitmap: [l.s.width, l.s.height], box: [+l.x.toFixed(2), +l.y.toFixed(2), +l.w.toFixed(2), +l.h.toFixed(2)], scale: l.scale, shown: l.shown }]));
    const bytes = this.list.reduce((a, l) => a + l.bytes, 0);
    return { bear: this.bear.inspect(), creatures: this.creatures.inspect(), running: this.running, time: this.t, pointer: [this.px, this.py],
      tier: this.tier, floor: this.floor, fps: TIERS[this.tier].fps, sway: TIERS[this.tier].sway, full: TIERS[this.tier].full, locked: this.tierLocked, size: [this.W, this.H, this.deviceDpr],
      layers, bitmapMB: +(bytes / 1048576).toFixed(1), boughs: this.boughs.length,
      builds: this.builds, svgPosts: this.svgPosts, worstMs: +worst.toFixed(1),
      drawn: this.drawn, frameMs: +this.lastWork.toFixed(2), gapMs: +this.lastGap.toFixed(1), offThread: this.offThread };
  }
  /** Dev only: pin a tier (the governor stands down), or read the current one. */
  quality(k?: number) {
    if (k !== undefined) { this.tierPinned = true; this.setTier(clamp(Math.round(k), 0, TIERS.length - 1)); }
    return { tier: this.tier, ...TIERS[this.tier], dpr: this.deviceDpr };
  }
  summonFox() { this.creatures.summonFox(); }
  summonDeer() { this.creatures.summonDeer(); }

  // ── loop ─────────────────────────────────────────────────────────────────

  start() {
    if (this.reduce) { this.still(); return; }
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    // The first second shares the CPU with the page loading (fonts, the
    // SVG going in): it says nothing about the tier.
    if (this.drawn === 0) this.settleAt = this.last + 3000;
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
    // nothing); on a slower tier, every second or third frame.
    const gap = now - this.last;
    if (gap < 1000 / TIERS[this.tier].fps - 4) return;
    this.last = now;
    const t0 = performance.now();
    this.step(Math.min(0.1, gap / 1000));
    this.draw();
    this.drawn++;
    const work = performance.now() - t0;
    if (work > this.worst) this.worst = work;
    this.govern(work, gap);
  };

  /**
   * Judge a window of a dozen drawn frames. Too slow means the frame took more
   * than its budget, or frames arrived under ~15 fps (a GPU process falling
   * behind shows up there; a browser capped at 30 for energy saving does not
   * trip it). Then the forest steps down a tier.
   */
  private govern(work: number, gap: number) {
    // The first frames on a tier, or after a pause, carry the resize and warm-up.
    if (this.tierPinned) return;
    if (this.warm > 0) { this.warm--; return; }
    if (performance.now() < this.settleAt) return;
    this.winWork[this.winN] = work;
    this.winGap[this.winN] = gap;
    if (++this.winN < 12) return;
    this.winN = 0;
    // Medians: one long frame (a page swap, a GC) says nothing about the tier.
    const w = median(this.winWork), g = median(this.winGap);
    this.lastWork = w; this.lastGap = g;
    const cur = TIERS[this.tier], off = this.offThread;
    const heavy = w > budget(cur.fps, off);
    if (heavy || g > 1000 / cur.fps * 2.4) {
      this.fastWins = 0;
      // Two slow windows in a row: one can be the page doing something else.
      if (++this.slowWins < 2 && !this.probing) return;
      this.slowWins = 0;
      if (this.probing) this.tierLocked = true;
      this.probing = false;
      this.setTier(Math.min(this.tier + 1, TIERS.length - 1));
      return;
    }
    this.probing = false;
    this.slowWins = 0;
    if (this.tier <= this.floor || this.tierLocked) return;
    // The tier above: frames as costly (or a little more, if it is denser), more often.
    const up = TIERS[this.tier - 1];
    if (w * (up.full / cur.full) ** 2 < budget(up.fps, off) * 0.6) {
      if (++this.fastWins >= 8) {
        this.fastWins = 0;
        this.probing = true;
        this.setTier(this.tier - 1);
      }
    } else this.fastWins = 0;
  }

  private setTier(k: number) {
    if (k === this.tier) return;
    const resize = TIERS[k].full !== TIERS[this.tier].full;
    this.tier = k;
    this.warm = 3; this.winN = 0;
    if (!this.tierPinned) this.out.tier(k, this.tierLocked);
    if (!resize) return;
    // Resizing clears the full layers; paint this frame again so nothing blinks.
    this.sizeLayers();
    this.place();
    this.softAt = -1;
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
    this.flora.simulate(t, dt, world.wind, this.px, this.py);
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

  /** Let the DOM wood (Nav.astro) and the SVG canopy share the night's ink and dimming. */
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
    // The still frame's canopy is drawn in exactly this pose.
    this.svgSeason = '';
    this.softAt = -1;
    this.draw();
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

  /** The vectors, when the layout or the season is new. */
  private svg() {
    const season = this.world.season;
    if (season === this.svgSeason) return;
    this.svgSeason = season;
    this.svgPosts++;
    const { defs, boughs } = this.flora.boughsSvg(season);
    this.boughs = boughs;
    this.ferns = this.flora.fernsSvg();
    this.turned = new Float32Array(boughs.length + this.ferns.length);
    const piece = ({ x, y, w, h, ox, oy, html }: BoughSvg): SvgPiece => ({ x, y, w, h, ox, oy, html });
    this.out.svg({ trunks: this.flora.trunksSvg(), defs, boughs: boughs.map(piece), ferns: this.ferns.map(piece) });
  }

  /**
   * Boughs and ferns whose sway would now show (a third of a device pixel at
   * the tip). Indexed boughs first, then ferns.
   */
  private turns(): Float32Array | null {
    const { boughs, ferns, turned, flora, t } = this;
    if (!this.reduce && this.swayAt >= 0 && t >= this.swayAt && t - this.swayAt < 1 / TIERS[this.tier].sway - 0.004) return null;
    this.swayAt = t;
    const px = 0.35 / (this.deviceDpr || 1), nb = boughs.length;
    let out: number[] | null = null;
    for (let k = 0; k < turned.length; k++) {
      const b = k < nb ? boughs[k] : ferns[k - nb];
      const a = k < nb ? flora.boughTurn(b.root, b.a0) : flora.fernTurn(b.root, b.a0);
      if (Math.abs(a - turned[k]) * b.reach < px) continue;
      turned[k] = a;
      (out ??= []).push(k, a);
    }
    return out ? Float32Array.from(out) : null;
  }

  private draw() {
    const { layers: Y, W, world, pal, flora, light, particles, creatures, bear, t, px, py, u } = this;
    this.reread();
    this.svg();
    const nightIdx = Math.round((1 - world.daylight) * 8);
    const ink = pal.nightInk[nightIdx];
    const lm = 0.72 + 0.28 * world.daylight;
    this.shareInk(nightIdx, lm);
    let s = performance.now();
    let c: CanvasRenderingContext2D;

    // ── Behind the page, back to front. Soft light behind the trees.
    if (this.reduce || this.softAt < 0 || t - this.softAt >= 1 / SOFT_FPS - 0.004 || t < this.softAt || light.shooting(t)) {
      this.softAt = t;
      c = Y.soft.begin();
      light.drawSky(c, world, t);
      light.drawBeams(c, world, t);
      this.lap('soft', s, Y.soft); s = performance.now();
    }
    const moon = light.moon(world);
    if (!moon) Y.moon.hide();
    else {
      Y.moon.follow(moon[0], moon[1], moon[2], moon[2]);
      const sig = `${moon[0].toFixed(1)} ${moon[1].toFixed(1)} ${moon[3].toFixed(3)}`;
      if (sig !== Y.moon.sig || !Y.moon.shown) {
        light.drawMoon(Y.moon.begin(), world);
        Y.moon.sig = sig;
      }
    }
    // (the trunks and the canopy are SVG between these and what follows)
    // The owl and the woodpecker sit still most of the time: they are
    // redrawn when their pose has moved by a quarter of a device pixel.
    const q = 0.25 / (this.deviceDpr || 1), inked = `${nightIdx} ${lm.toFixed(3)} `;
    const owl = creatures.owl();
    if (!owl) Y.owl.hide();
    else {
      Y.owl.follow(owl[0], owl[1] - 35 * owl[2], 105 * owl[2], 100 * owl[2]);
      const sig = inked + creatures.owlPose(px, py, t, q);
      if (sig !== Y.owl.sig || !Y.owl.shown) { creatures.drawOwl(Y.owl.begin(), ink, lm, px, py, t); Y.owl.sig = sig; }
    }
    const pk = creatures.pecker();
    Y.pecker.follow(pk[0], pk[1] + 10 * u, 75 * u, 60 * u);
    const psig = inked + creatures.peckerPose(t, q);
    if (psig !== Y.pecker.sig || !Y.pecker.shown) { creatures.drawPecker(Y.pecker.begin(), ink, lm, t); Y.pecker.sig = psig; }
    this.lap('owl+pecker', s, Y.owl); s = performance.now();
    // (the ground haze is a CSS gradient here)
    c = Y.ground.begin();
    light.drawDapples(c, world, t);
    this.lap('dapples', s); s = performance.now();
    flora.drawPuddles(c, ink, world.wet * lm);
    particles.drawRipples(c, pal, u);
    light.drawMist(c, world, t);
    flora.drawGround(c, ink, lm);
    this.lap('ground', s, Y.ground); s = performance.now();
    if (creatures.deerTop() > 0) creatures.drawDeer(Y.deer.begin(), ink, lm); else Y.deer.hide();
    if (creatures.foxTop() > 0) creatures.drawFox(Y.fox.begin(), ink, lm, t); else Y.fox.hide();

    // ── In front of the page: the grass under the sheet, the bear, what
    // falls and what flies.
    c = Y.grass.begin();
    flora.drawGround(c, ink, lm, true);
    bear.drawPaws(c, pal.ink);
    this.lap('grass', s, Y.grass); s = performance.now();
    if (bear.out) bear.draw(Y.bear.begin(), pal.ink, px, py, t, this.lastDt); else Y.bear.hide();
    if (particles.busy() || world.daylight < 0.45) {
      c = Y.air.begin(true);
      particles.drawDrips(c, pal, u);
      particles.drawFalling(c, pal, ink, lm);
      particles.drawRain(c, pal, world, t);
      creatures.drawFireflies(c, ink, world, t);
      // Rain is everywhere; otherwise remember the spots to wipe next frame.
      if (particles.raining) Y.air.smear();
      else { particles.marks(Y.air.mark); creatures.fireflyMarks(Y.air.mark); }
      this.lap('air', s, Y.air); s = performance.now();
    } else Y.air.hide();
    const nb = creatures.butterflies(world), reach = creatures.butterflyReach;
    for (let i = 0; i < 3; i++) {
      const l = i === 0 ? Y.bf0 : i === 1 ? Y.bf1 : Y.bf2;
      if (i >= nb) { l.hide(); continue; }
      const [bx, by] = creatures.butterflyAt(i);
      if (bx < -reach || bx > W + reach) { l.hide(); continue; }
      l.follow(bx, by, reach, reach);
      creatures.drawButterfly(l.begin(), i, ink, lm, world, t);
    }

    // ── What the page moves: boxes, the canopy's sway, the haze.
    let boxes: Float32Array | null = null;
    if (this.list.some((l) => l.moved)) {
      boxes = new Float32Array(LAYERS.length * BOX);
      this.list.forEach((l, i) => {
        boxes!.set([l.x, l.y, l.w, l.h, l.shown ? 1 : 0, l.scale], i * BOX);
        l.moved = false;
      });
    }
    const turns = this.turns();
    let haze = light.haze(world);
    if (Math.abs(haze - this.lastHaze) < 0.004) haze = -1;
    else this.lastHaze = haze;
    if (boxes || turns || haze >= 0) this.out.frame(boxes, turns, haze);
    this.lap('post', s);
    if (!this.readied) { this.readied = true; this.out.ready(); }
  }
}

function median(a: Float32Array) {
  const s = Float32Array.from(a).sort();
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
}
