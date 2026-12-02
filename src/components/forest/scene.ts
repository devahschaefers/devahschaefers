// The forest clearing: one rAF loop. It runs in a worker where the browser allows (see worker.ts), so it never
// touches the DOM: the page is measured on the main thread (page.ts) and
// arrives as a PageInfo, and what the DOM needs back (the night's ink, the
// quality tier to remember, the first frame, the trunks' SVG, canvases to
// draw on and where they go) goes out through SceneOut.
//
// Coordinates are screen pixels. The site zooms <html> (1.35 at md, 1.7 at
// lg), so a fixed element's CSS size is viewport/zoom while its bounding rect
// and pointer events are in real screen pixels; the bitmap is sized from the
// rect. Zoom (rect / offsetWidth) is only used to scale the creatures so they
// stay in proportion with the type.
//
// The trunks, which never move, are handed to the page as one SVG. All that
// moves, the canopy first (every bough, twig and leaf on its own hinge in the
// wind), is drawn here each frame from the vector masters, on canvases at the
// screen's own density, each only as big as what is on it (layers.ts):
// behind the page and in front of it (falling leaves, rain, fireflies,
// butterflies, the grass under the sheet, the bear), so the world continues
// across the copy instead of stopping at the edge of the paper.

import { Bear } from './bear';
import { Creatures } from './creatures';
import { Flora, type Layout } from './flora';
import { GlCanopy, GlCanopyLayer, GlTile } from './glcanopy';
import { BoxLayer, CellLayer, MAX_SIDE, PINCH_SIDE, Show, SLOTS, Tile, type Clip, type Layer, type SlotName, type Sync } from './layers';
import { Light } from './light';
import type { PageInfo } from './page';
import type { Palette } from './palette';
import { Particles } from './particles';
import { clamp } from './rng';
import type { Surface } from './surface';
import { World, type Overrides } from './world';

// Quality tiers, best first. Everything is drawn at the screen's own
// density on every tier; what gives way on a slow machine is how often a
// frame is drawn (and how often the soft light behind the trees, which
// changes slowly, is redrawn). Frames are timed, the forest steps down while
// a frame costs more than it can spare, it remembers where it settled, and
// after a few good seconds it tries the tier above once.
const TIERS = [
  { fps: 60, soft: 6 },
  { fps: 30, soft: 6 },
  { fps: 20, soft: 4 },
  { fps: 15, soft: 3 },
  { fps: 12, soft: 2 },
] as const;
/**
 * Ms a drawn frame may take. On the main thread, about 40% of the interval,
 * so the page keeps the rest; in a worker the page is not waiting, but the
 * forest still shouldn't keep a laptop's core busy: about half of it, and on
 * the slowest tiers (where all that is left to give is frames) up to 70%.
 */
const budget = (fps: number, offThread: boolean) =>
  fps >= 60 ? (offThread ? 10 : 8) : fps >= 30 ? (offThread ? 17 : 13) : (offThread ? Math.round(700 / fps) : Math.round(400 / fps));
/** the best tier where the browser composites on the CPU */
const FLOOR_CPU = 1;
/**
 * Cell sides of the layers drawn only where something is, in device px
 * (clamped to a range of screen px): the canopy's boughs and the stars stay
 * put, so their cells are small enough to hug them; what falls and flies
 * moves on, so its cells are a little larger.
 */
const cellPx = (d: number, device: number, lo: number, hi: number) => clamp(device / d, lo, hi);
/**
 * How far the canopy's cells are laid out for it to sway before it has
 * (radians about each bough's foot); past that they are added as the wind
 * takes it there, from a few canvases kept spare.
 */
const SWAY = 0.1;

/**
 * Pinch zoom. While the page is magnified, what is in view is drawn at the
 * screen's density times the pinch, with this much of the view's size to
 * spare on each side for panning; a pan that brings an edge of the view
 * within half of that draws it again around the view. Only a pinch past
 * PINCHED counts.
 */
const PAN_SPARE = 0.12;
const PINCHED = 1.02;

/** The visual viewport (the part of the page a pinch shows), from the page. */
export interface Viewport { s: number; x: number; y: number; w: number; h: number; settled: boolean }

/** How the layers are drawn: at k times the screen's density, inside `clip` (all of the page when null). */
interface View { k: number; clip: Clip | null }
const WHOLE: View = { k: 1, clip: null };

/** What the page shows as SVG: the trunks. */
export interface SvgScene { trunks: string }

export interface SceneOut {
  /** the night's ink and the dimming, shared with the DOM wood (Nav, Sheet...) and the SVG */
  ink(ink: string, lm: string): void;
  /** the tier the governor settled on, and whether a try above failed */
  tier(t: number, lock: boolean): void;
  /** the first frame is on the canvases */
  ready(): void;
  /** the vectors for this layout */
  svg(s: SvgScene): void;
  /** more canvases, please, in these slots */
  grow(want: [SlotName, number][]): void;
  /**
   * A frame's changes for the page: the canvases that moved, showed or hid
   * (BOX floats each), numbered so the page can say when it has placed
   * them, and the ground haze's opacity when it changed (else -1).
   */
  frame(boxes: Float32Array | null, seq: number, haze: number): void;
}

type Layers = {
  sky: CellLayer; soft: BoxLayer; moon: BoxLayer; canopy: CellLayer; canopygl: GlCanopyLayer; owl: BoxLayer; pecker: BoxLayer;
  ground: BoxLayer; deer: BoxLayer; fox: BoxLayer; grass: BoxLayer; bear: BoxLayer; rain: BoxLayer;
  air: CellLayer; bf0: BoxLayer; bf1: BoxLayer; bf2: BoxLayer;
};

/** How the canopy is drawn: on the GPU (glcanopy.ts) unless asked not to or there is no WebGL2, and its tile side in device px. */
export interface CanopyOpts { gl: boolean; tile: number }

export class Scene {
  readonly world = new World();
  /** the GPU canopy, or null for the Canvas2D one (no WebGL2, asked for 2d, or the context was lost) */
  private gl: GlCanopy | null = null;
  /** how the GPU canopy is drawn: the pinch as it is now, on every viewport update */
  private glView: View = WHOLE;
  private glExact = true;
  private glMs = 0;
  private Y: Layers;
  private list: Layer[];
  private asks = new Map<SlotName, number>();
  /** frame messages sent, and placed by the page */
  private sync: Sync = { seq: 0, acked: 0 };
  /** how the layers are drawn now (a pinch), and the last visual viewport */
  private view: View = WHOLE;
  private vv: Viewport | null = null;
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
  private svgDue = true;
  private lastHaze = -1;
  private softAt = -1;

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

  constructor(readonly reduce: boolean, private readonly offThread: boolean, private pal: Palette, page: PageInfo,
    saved: [number, boolean], cpuComposited: boolean, private readonly out: SceneOut,
    canopy: CanopyOpts = { gl: true, tile: 1024 }, private readonly fixedStep = 0) {
    const ask = (name: SlotName, n: number) => this.asks.set(name, (this.asks.get(name) ?? 0) + n);
    const sync = this.sync;
    const box = (name: SlotName, show: Show = Show.Top) => new BoxLayer(name, ask, sync, show);
    this.Y = {
      sky: new CellLayer('sky', ask, sync, false, 1), soft: box('soft', Show.Stretch), moon: box('moon'),
      canopy: new CellLayer('canopy', ask, sync, true, Infinity, 4),
      canopygl: new GlCanopyLayer('canopygl', ask, sync, Math.max(64, Math.min(MAX_SIDE / 2, canopy.tile | 0 || 1024))), owl: box('owl'), pecker: box('pecker'),
      ground: box('ground', Show.Bottom), deer: box('deer', Show.Bottom), fox: box('fox', Show.Bottom),
      grass: box('grass', Show.Bottom), bear: box('bear', Show.Bottom), rain: box('rain'),
      air: new CellLayer('air', ask, sync, false, 1, 2), bf0: box('bf0'), bf1: box('bf1'), bf2: box('bf2'),
    };
    this.list = SLOTS.map((k) => this.Y[k]);
    if (canopy.gl) this.gl = GlCanopy.create();
    if (!reduce && saved[0] >= 0 && saved[0] < TIERS.length) [this.tier, this.tierLocked] = saved;
    if (cpuComposited && !reduce) this.floor = FLOOR_CPU;
    this.tier = Math.max(this.tier, this.floor);
    this.measure(page);
    this.build();
    this.syncTrail(false);
  }

  /** Canvases the page made for us, in their slots. */
  canvases(got: [SlotName, number, Surface][]) {
    for (const [slot, id, s] of got) this.Y[slot]?.add(slot === 'canopygl' ? new GlTile(id, s) : new Tile(id, s));
    // A still frame (reduced motion, or a window without focus) is drawn again on them now.
    if (!this.running) this.draw();
  }

  /**
   * The page has placed the canvases of frame message `seq`: the ones it hid
   * can be used again. A still frame still waiting on canvases is finished.
   */
  placed(seq: number) {
    if (seq > this.sync.acked) this.sync.acked = seq;
    if (!this.running && this.list.some((l) => !(l as BoxLayer | CellLayer).ready)) this.draw();
  }

  /**
   * The visual viewport moved or scaled (a pinch, a pan of the magnified
   * page). While a pinch is under way the canvases stay as they are, the
   * browser stretching them; once it settles, what is in view is drawn again
   * at the new magnification. A pan near the edge of what was drawn draws
   * around the view again at once, and a pinch out of a magnified view goes
   * back to the whole page straight away, so nothing in view is ever blank.
   */
  viewport(v: Viewport) {
    this.vv = v;
    // The GPU canopy follows the pinch as it goes: every update draws what
    // is in view at the screen's density times the scale it is at now.
    if (this.gl) {
      this.glView = v.s > PINCHED ? this.around(v, v.s) : WHOLE;
      this.glExact = v.settled || v.s <= PINCHED;
      this.sizeGl();
      if (!this.running) this.draw();
    }
    const cur = this.view, s = Math.round(v.s * 1000) / 1000;
    const zoomed = cur.k > 1, rescaled = Math.abs(s / cur.k - 1) > 0.01;
    let next: View | null = null;
    if (zoomed && rescaled) next = WHOLE;
    else if (zoomed && this.nearEdge(v, cur.clip!)) next = this.around(v, s);
    if (v.settled) {
      if (s <= PINCHED) next = WHOLE;
      else if (!zoomed || rescaled || this.nearEdge(v, cur.clip!)) next = this.around(v, s);
    }
    if (!next || (next === WHOLE && cur === WHOLE)) return;
    this.view = next;
    this.sizeLayers();
    this.place();
    if (!this.running) this.draw();
  }

  /** What to draw for a view of the page at pinch `k`: the view and some to spare, clipped to the page. */
  private around(v: Viewport, k: number): View {
    const mx = v.w * PAN_SPARE, my = v.h * PAN_SPARE;
    return { k, clip: {
      x0: Math.max(0, Math.floor(v.x - mx)), y0: Math.max(0, Math.floor(v.y - my)),
      x1: Math.min(this.W, Math.ceil(v.x + v.w + mx)), y1: Math.min(this.H, Math.ceil(v.y + v.h + my)),
    } };
  }

  /** The view has come within half the spare of an edge of what is drawn (not one at the page's edge). */
  private nearEdge(v: Viewport, c: Clip) {
    const mx = v.w * PAN_SPARE / 2, my = v.h * PAN_SPARE / 2;
    return (c.x0 > 0 && v.x < c.x0 + mx) || (c.y0 > 0 && v.y < c.y0 + my)
      || (c.x1 < this.W && v.x + v.w > c.x1 - mx) || (c.y1 < this.H && v.y + v.h > c.y1 - my);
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
    this.svgDue = true;
    this.light = new Light(this.L, this.pal);
    this.particles = new Particles(this.flora);
    this.creatures = new Creatures(this.flora, this.pal, this.light.fireflyGlow, this.particles);
    this.bear = new Bear(this.flora, this.pal);
    // The canopy's pose before the wind has moved it, to lay out its cells by.
    this.flora.simulate(this.t, 0, this.world.wind, this.px, this.py);
    if (this.gl) this.Y.canopygl.clear();
    else this.Y.canopy.clear();
    this.sizeLayers();
    this.flora.canopyBoxes('summer', this.gl ? this.Y.canopygl.want : this.Y.canopy.want, SWAY);
    this.place();
    this.recolumn();
  }

  /** Device px per screen px the layers are drawn at: the screen's density, times a settled pinch. */
  private get density() { return (this.deviceDpr || 1) * this.view.k; }

  /**
   * Bitmap sizes, all at the screen's density (times a pinch, on the part in
   * view): the strips by what stands on them, the boxes by the creature they
   * follow, the cells by the viewport. Only the soft light behind the trees
   * is drawn at most at 1x (and less, past MAX_SIDE screen px), since it is
   * nothing but sunbeams and glow, blurred shafts without an edge that look
   * the same scaled up.
   */
  private sizeLayers() {
    const { W, H, u, Y } = this;
    let { clip } = this.view;
    if (clip && (clip.x1 > W || clip.y1 > H)) clip = { x0: Math.min(clip.x0, W), y0: Math.min(clip.y0, H), x1: Math.min(clip.x1, W), y1: Math.min(clip.y1, H) };
    const d = this.density, side = clip ? PINCH_SIDE : MAX_SIDE;
    const hs = 0.8 + 0.4 * u;
    Y.soft.size(W, H, Math.min(this.deviceDpr || 1, 1, MAX_SIDE / W, MAX_SIDE / H));
    Y.sky.size(W, H, d, cellPx(d, 128, 24, 64), clip);
    if (this.gl) this.sizeGl();
    else if (Y.canopy.size(W, H, d, cellPx(d, 256, 32, 256), clip)) this.flora.canopyBoxes('summer', Y.canopy.want, SWAY);
    Y.rain.size(W, H, d, clip, side);
    Y.air.size(W, H, d, cellPx(d, 384, 64, 192), clip);
    Y.ground.size(W, Math.max(6 + 80 * u, 53 * hs * 1.15, 46 + 28 * u) + 4, d, clip, side);
    Y.grass.size(W, Math.max(26 * hs * 1.05, 14 * u) + 6, d, clip, side);
    const [deer, fox] = this.creatures.actorsMaxTop();
    // A walker's box is twice its own reach wide, so it moves now and then rather than every frame.
    Y.deer.size(4 * (85 * 8.2 * u / 10 + 10), deer, d, clip, side);
    Y.fox.size(4 * this.creatures.foxAt()[1], fox, d, clip, side);
    Y.bear.size(4 * this.bear.at[1], this.bear.reach, d, clip, side);
    const o = this.creatures.owl(), os = o ? o[2] : u * .68;
    Y.owl.size(2 * (105 * os + 20 * u), 2 * (100 * os + 20 * u), d, clip, side);
    Y.pecker.size(2 * (75 * u + 16 * u), 2 * (60 * u + 16 * u), d, clip, side);
    const r = 9 + 6 * u;
    Y.moon.size(2 * (4 * r + 4), 2 * (4 * r + 4), d, clip, side);
    const b = this.creatures.butterflyReach + 30 * u;
    Y.bf0.size(2 * b, 2 * b, d, clip, side); Y.bf1.size(2 * b, 2 * b, d, clip, side); Y.bf2.size(2 * b, 2 * b, d, clip, side);
  }

  /** The GPU canopy's grid, at the pinch as it is now (see viewport). */
  private sizeGl() {
    const { W, H } = this;
    let clip = this.glView.clip;
    if (clip && (clip.x1 > W || clip.y1 > H)) clip = { x0: Math.min(clip.x0, W), y0: Math.min(clip.y0, H), x1: Math.min(clip.x1, W), y1: Math.min(clip.y1, H) };
    if (this.Y.canopygl.size(W, H, (this.deviceDpr || 1) * this.glView.k, clip, this.glExact)) this.flora.canopyBoxes('summer', this.Y.canopygl.want, SWAY);
  }

  /** The GPU canopy is gone (its context was lost): back to the Canvas2D one. */
  private dropGl() {
    this.gl = null;
    this.Y.canopygl.hide();
    this.Y.canopy.clear();
    this.sizeLayers();
    this.flora.canopyBoxes('summer', this.Y.canopy.want, SWAY);
  }

  /** The layers that do not follow anything stay where the layout puts them. */
  private place() {
    const { H, Y } = this;
    Y.soft.at(0, 0); Y.rain.at(0, 0);
    for (const l of [Y.ground, Y.grass, Y.deer, Y.fox, Y.bear]) l.at(l.x, H - l.h);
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
    return { stages, branches: this.flora.n, leaves: this.flora.ln, grass: this.flora.gn, canopyCells: this.gl ? this.Y.canopygl.cells : this.Y.canopy.cells, canopyRenderer: this.gl ? 'webgl2' : 'canvas2d' };
  }

  private lap(k: string, since: number, l?: Layer) {
    if (!this.stages) return;
    if (this.flush && l) for (const t of l.tiles) if (t.vis) t.ctx.getImageData(0, 0, 1, 1);
    this.stages[k] = (this.stages[k] ?? 0) + performance.now() - since;
  }

  inspect() {
    const worst = this.worst;
    this.worst = 0;
    const layers = Object.fromEntries(this.list.map((l) => [l.name, {
      shown: l.shown, scale: (l as BoxLayer | CellLayer).scale, canvases: l.tiles.length, spare: l.all().length - l.tiles.length,
      bitmaps: l.tiles.map((t) => t instanceof GlTile ? [t.bw, t.bh] : [t.s.width, t.s.height]), MB: +(l.bytes / 1048576).toFixed(2),
      ...(l instanceof CellLayer || l instanceof GlCanopyLayer ? { cells: l.cells } : { box: [+(l as BoxLayer).x.toFixed(2), +(l as BoxLayer).y.toFixed(2), +(l as BoxLayer).w.toFixed(2), +(l as BoxLayer).h.toFixed(2)] }),
    }]));
    const bytes = this.list.reduce((a, l) => a + l.bytes, 0);
    const canvases = this.list.reduce((a, l) => a + l.all().length, 0);
    const maxSide = Math.max(...this.list.flatMap((l) => l.tiles.map((t) => t instanceof GlTile ? t.bw : Math.max(t.s.width, t.s.height))));
    return { bear: this.bear.inspect(), creatures: this.creatures.inspect(), running: this.running, time: this.t, pointer: [this.px, this.py],
      tier: this.tier, floor: this.floor, fps: TIERS[this.tier].fps, soft: TIERS[this.tier].soft, locked: this.tierLocked, size: [this.W, this.H, this.deviceDpr],
      view: this.view, vv: this.vv, sync: { ...this.sync },
      layers, bitmapMB: +(bytes / 1048576).toFixed(1), canvases, maxSide,
      builds: this.builds, svgPosts: this.svgPosts, worstMs: +worst.toFixed(1),
      drawn: this.drawn, frameMs: +this.lastWork.toFixed(2), gapMs: +this.lastGap.toFixed(1), offThread: this.offThread,
      canopy: this.canopyInfo() };
  }

  /** What draws the canopy and what it holds (for benchmarks). */
  private canopyInfo() {
    const gl = this.gl, l = this.Y.canopygl;
    if (!gl) return { renderer: 'canvas2d', ms: +this.glMs.toFixed(2), MB: +(this.Y.canopy.bytes / 1048576).toFixed(2), canvases: this.Y.canopy.tiles.length };
    return { renderer: 'webgl2', ms: +this.glMs.toFixed(2), tile: l.T, gridPx: +l.G.toFixed(3), density: l.scale, exact: this.glExact,
      canvases: l.tiles.length, all: l.all().length, cells: l.cells, MB: +(l.bytes / 1048576).toFixed(2), glMB: +(gl.bytes / 1048576).toFixed(2),
      ...gl.stats };
  }
  /** Dev only: pin a tier (the governor stands down), or read the current one. */
  quality(k?: number) {
    if (k !== undefined) { this.tierPinned = true; this.setTier(clamp(Math.round(k), 0, TIERS.length - 1)); }
    return { tier: this.tier, ...TIERS[this.tier], dpr: this.deviceDpr };
  }
  /** Dev: lose the GPU canopy's context, to see the Canvas2D one take over. */
  loseGl() { this.gl?.loseForTest(); return !!this.gl; }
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
    this.step(this.fixedStep || Math.min(0.1, gap / 1000));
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
    // The tier above: frames as costly, more often.
    const up = TIERS[this.tier - 1];
    if (w < budget(up.fps, off) * 0.6) {
      if (++this.fastWins >= 8) {
        this.fastWins = 0;
        this.probing = true;
        this.setTier(this.tier - 1);
      }
    } else this.fastWins = 0;
  }

  private setTier(k: number) {
    if (k === this.tier) return;
    this.tier = k;
    this.warm = 3; this.winN = 0;
    if (!this.tierPinned) this.out.tier(k, this.tierLocked);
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

  private draw() {
    const { Y, W, world, pal, flora, light, particles, creatures, bear, t, px, py, u } = this;
    for (const l of this.list) l.settle();
    this.reread();
    if (this.svgDue) {
      this.svgDue = false;
      this.svgPosts++;
      this.out.svg({ trunks: flora.trunksSvg() });
    }
    const nightIdx = Math.round((1 - world.daylight) * 8);
    const ink = pal.nightInk[nightIdx];
    const lm = 0.72 + 0.28 * world.daylight;
    this.shareInk(nightIdx, lm);
    let s = performance.now();

    // ── Behind the page, back to front. The night sky (stars and a shooting
    // star, on cells round each), then the soft light: sunbeams by day, the
    // moonbeam by night, redrawn only as often as the tier allows.
    const night = light.sky(world, t);
    Y.sky.tick(t);
    if (night) {
      light.skyMarks(t, Y.sky.want);
      Y.sky.draw((c, x0, y0, x1, y1) => light.drawStars(c, world, t, x0, y0, x1, y1));
    } else Y.sky.hide();
    if (this.reduce || this.softAt < 0 || t - this.softAt >= 1 / TIERS[this.tier].soft - 0.004 || t < this.softAt) {
      this.softAt = t;
      Y.soft.draw((c) => light.drawBeams(c, world, t));
    }
    this.lap('sky+soft', s, Y.soft); s = performance.now();
    const moon = light.moon(world);
    if (!moon) Y.moon.hide();
    else {
      Y.moon.follow(moon[0], moon[1], moon[2], moon[2]);
      const sig = `${moon[0].toFixed(1)} ${moon[1].toFixed(1)} ${moon[3].toFixed(3)}`;
      if (sig !== Y.moon.sig || !Y.moon.shown || !Y.moon.ready) {
        Y.moon.draw((c) => light.drawMoon(c, world));
        Y.moon.sig = sig;
      }
    }
    // (the trunks are SVG here)
    // The canopy: every branch on its own hinge and every leaf on its twig,
    // drawn in this frame's pose on the cells the boughs cover.
    if (this.gl?.lost) this.dropGl();
    const gl = this.gl;
    if (gl) {
      Y.canopy.hide();
      flora.canopyBoxes(world.season, Y.canopygl.want);
      gl.frame(flora, { ink, violet: pal.violetRGB, paper: pal.bgRGB, lm, season: world.season });
      Y.canopygl.draw(gl, !!this.stages && this.flush);
    } else {
      Y.canopygl.hide();
      flora.canopyBoxes(world.season, Y.canopy.want);
      Y.canopy.draw((c, x0, y0, x1, y1) => {
        flora.drawBranches(c, ink, 0.9 * lm, x0, y0, x1, y1);
        flora.drawLeaves(c, ink, pal.violet, lm, world.season, x0, y0, x1, y1);
      });
    }
    this.glMs = performance.now() - s;
    this.lap('canopy', s, Y.canopy); s = performance.now();
    // The owl and the woodpecker sit still most of the time: they are
    // redrawn when their pose has moved by a quarter of a device pixel.
    const q = 0.25 / this.density, inked = `${nightIdx} ${lm.toFixed(3)} `;
    const owl = creatures.owl();
    if (!owl) Y.owl.hide();
    else {
      Y.owl.follow(owl[0], owl[1] - 35 * owl[2], 105 * owl[2], 100 * owl[2]);
      const sig = inked + creatures.owlPose(px, py, t, q);
      if (sig !== Y.owl.sig || !Y.owl.shown || !Y.owl.ready) { Y.owl.draw((c) => creatures.drawOwl(c, ink, lm, px, py, t)); Y.owl.sig = sig; }
    }
    const pk = creatures.pecker();
    Y.pecker.follow(pk[0], pk[1] + 10 * u, 75 * u, 60 * u);
    const psig = inked + creatures.peckerPose(t, q);
    if (psig !== Y.pecker.sig || !Y.pecker.shown || !Y.pecker.ready) { Y.pecker.draw((c) => creatures.drawPecker(c, ink, lm, t)); Y.pecker.sig = psig; }
    this.lap('owl+pecker', s, Y.owl); s = performance.now();
    // (the ground haze is a CSS gradient here)
    Y.ground.draw((c) => {
      light.drawDapples(c, world, t);
      flora.drawPuddles(c, ink, world.wet * lm);
      particles.drawRipples(c, pal, u);
      light.drawMist(c, world, t);
      flora.drawGround(c, ink, lm);
    });
    this.lap('ground', s, Y.ground); s = performance.now();
    if (creatures.deerTop() > 0) {
      const [x, r] = creatures.deerAt();
      Y.deer.follow(x, Y.deer.y + Y.deer.h / 2, r, 0);
      Y.deer.draw((c) => creatures.drawDeer(c, ink, lm));
    } else Y.deer.hide();
    if (creatures.foxTop() > 0) {
      const [x, r] = creatures.foxAt();
      Y.fox.follow(x, Y.fox.y + Y.fox.h / 2, r, 0);
      Y.fox.draw((c) => creatures.drawFox(c, ink, lm, t));
    } else Y.fox.hide();

    // ── In front of the page: the grass under the sheet, the bear, what
    // falls and what flies.
    Y.grass.draw((c) => {
      flora.drawGround(c, ink, lm, true);
      bear.drawPaws(c, pal.ink);
    });
    this.lap('grass', s, Y.grass); s = performance.now();
    if (bear.out) {
      const [x, r] = bear.at;
      Y.bear.follow(x, Y.bear.y + Y.bear.h / 2, r, 0);
      Y.bear.draw((c) => bear.draw(c, pal.ink, px, py, t, this.lastDt));
    } else Y.bear.hide();
    // What falls and flies: on cells round each leaf, drop and firefly; when
    // it rains or snows it is everywhere, and goes on the whole viewport.
    Y.air.tick(t);
    const near = (c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) => {
      particles.drawDrips(c, pal, u, x0, y0, x1, y1);
      particles.drawFalling(c, pal, ink, lm, x0, y0, x1, y1);
      particles.drawRain(c, pal, world, t, x0, y0, x1, y1);
      creatures.drawFireflies(c, ink, world, t, x0, y0, x1, y1);
    };
    if (particles.dense(world)) {
      Y.air.hide();
      Y.rain.draw(near);
    } else {
      Y.rain.hide();
      particles.marks(Y.air.wantAt);
      creatures.fireflyMarks(Y.air.wantAt, world);
      Y.air.draw(near);
    }
    this.lap('air', s, Y.air); s = performance.now();
    const nb = creatures.butterflies(world), reach = creatures.butterflyReach;
    for (let i = 0; i < 3; i++) {
      const l = i === 0 ? Y.bf0 : i === 1 ? Y.bf1 : Y.bf2;
      if (i >= nb) { l.hide(); continue; }
      const [bx, by] = creatures.butterflyAt(i);
      if (bx < -reach || bx > W + reach) { l.hide(); continue; }
      l.follow(bx, by, reach, reach);
      l.draw((c) => creatures.drawButterfly(c, i, ink, lm, world, t));
    }

    // ── What the page moves: the canvases, the haze; more canvases to make.
    let boxes: number[] | null = null;
    const H = this.L.H, seq = this.sync.seq + 1;
    for (const l of this.list) {
      for (const tl of l.all()) {
        if (!tl.moved) continue;
        tl.moved = false;
        tl.sent = seq;
        const y = l.show === Show.Bottom ? Math.round((H - tl.y - tl.h) * tl.scale) / tl.scale : tl.y;
        (boxes ??= []).push(tl.id, tl.x, y, tl.w, tl.h, tl.vis ? l.show : Show.Hidden, tl.scale);
      }
    }
    if (boxes) this.sync.seq = seq;
    let haze = light.haze(world);
    if (Math.abs(haze - this.lastHaze) < 0.004) haze = -1;
    else this.lastHaze = haze;
    if (boxes || haze >= 0) this.out.frame(boxes ? Float32Array.from(boxes) : null, boxes ? seq : 0, haze);
    if (this.asks.size) {
      this.out.grow([...this.asks]);
      this.asks.clear();
    }
    this.lap('post', s);
    if (!this.readied && this.list.every((l) => (l as BoxLayer | CellLayer).ready)) { this.readied = true; this.out.ready(); }
  }
}

function median(a: Float32Array) {
  const s = Float32Array.from(a).sort();
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
}
