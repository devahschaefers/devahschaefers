// The conductor: one rAF loop that steps the world, has the stage draw it,
// and has the presenter tell the page what moved. It runs in a worker where
// the browser allows (present/worker.ts), so it never touches the DOM: the
// page is measured on the main thread (present/page.ts) and arrives as a
// PageInfo, and what the page needs back goes out through SceneOut.
//
//   world/    what is where: weather, scenery, creatures (no drawing)
//   paint/    how it looks: the ink (style.ts) and the painters
//   present/  the canvases on the page: tiles, density, pinch, frame rate
//   stage.ts  which painter draws on which canvas, in what order
//
// Coordinates are screen pixels (see present/page.ts for the site's zoom).

import { BoxLayer } from './present/box-layer';
import { CellLayer } from './present/cell-layer';
import { Governor, SETTLE_MS, TIERS } from './present/governor';
import type { PageInfo } from './present/page';
import { Pinch, type Viewport } from './present/pinch';
import { Presenter, type PresenterOut } from './present/presenter';
import { SheetLayer } from './present/sheet-layer';
import { DEFAULT_GL_TILE, type SlotName } from './present/tile';
import type { Surface } from './present/surface';
import type { Palette } from './paint/palette';
import { Stage, type CanopyOpts, type StageOut } from './stage';
import type { Layout } from './world/layout';
import { clamp } from './world/math';
import type { Overrides } from './world/weather';
import { World } from './world/world';

export type { CanopyOpts, StillScenery } from './stage';
export type { Viewport } from './present/pinch';

export interface SceneOut extends StageOut, PresenterOut {
  /** the tier the governor settled on, and whether a try above failed */
  tier(t: number, lock: boolean): void;
  /** the owl has come down on its board from a flight */
  owlLanded(): void;
}

/** A phone-width layout (fewer, smaller trees) is under this many px wide. */
const PHONE_WIDTH = 640;
/** A height change of more than this many px (not a phone's address bar) is a new layout. */
const NEW_HEIGHT = 90;
/** The longest step, s: after a stall the world jumps no further. */
const MAX_STEP = 0.1;
/** A step for one frame drawn outside the loop. */
const ONE_FRAME = 1 / 60;
/** profile(): frames timed. */
const PROFILE_FRAMES = 20;
const MB = 1048576;

export class Scene {
  readonly world: World;
  private stage: Stage;
  private presenter: Presenter;
  private governor: Governor;
  private pinch = new Pinch();
  private page!: PageInfo;
  private W = 0;
  private H = 0;
  private zoom = 1;
  /** device pixels per screen px: devicePixelRatio, browser zoom included */
  private deviceDpr = 1;
  private scrollY = 0;
  // the trail (Nav.astro): fingerpost in the gutter or plank at the top
  private trailMode: 'post' | 'plank' | 'none' = 'none';
  /** where the owl's perch was when the page was measured, and how far the page was scrolled then; null: it is not on the page, but on the post */
  private pagePerch: { x: number; y: number; scrollY: number } | null = null;
  private owlOnName = false;
  private last = 0;
  private raf = 0;
  private running = false;
  /** for inspect(): frames drawn, layouts built, the slowest frame since the last look */
  private drawn = 0;
  private builds = 0;
  private worst = 0;
  /** frames that threw (the loop goes on), and the errors already reported */
  private failed = 0;
  private readonly reported = new Set<string>();

  constructor(readonly reduce: boolean, private readonly offThread: boolean, palette: Palette, page: PageInfo,
    saved: [number, boolean], cpuComposited: boolean, out: SceneOut,
    canopy: CanopyOpts = { gl: true, tile: DEFAULT_GL_TILE }, private readonly fixedStep = 0, clearing = true) {
    this.world = new World(() => out.owlLanded());
    this.presenter = new Presenter(out);
    this.stage = new Stage(palette, this.presenter, canopy, out, reduce);
    this.stage.clearingSeen = clearing;
    this.governor = new Governor(saved, cpuComposited, reduce, (tier, locked) => out.tier(tier, locked));
    this.measure(page);
    this.build();
    this.syncTrail(false);
  }

  /** Canvases the page made for us, in their slots. */
  canvases(got: [SlotName, number, Surface][]) {
    this.presenter.canvases(got, (slot) => this.stage.layers[slot], 'canopygl');
    // A still frame (reduced motion, or a window without focus) is drawn again on them now.
    if (!this.running) this.draw();
  }

  /**
   * The page has placed the canvases of frame message `seq`: the ones it hid
   * can be used again. A still frame still waiting on canvases is finished.
   */
  placed(seq: number) {
    this.presenter.placed(seq);
    if (!this.running && !this.presenter.ready) this.draw();
  }

  /** The visual viewport moved or scaled (a pinch, a pan of the magnified page): see present/pinch.ts. */
  viewport(v: Viewport) {
    const { pinch, stage } = this;
    if (stage.gl) {
      pinch.updateGrid(v, this.W, this.H);
      stage.sizeGrid(this.deviceDpr, pinch.gridView, pinch.gridExact);
      if (!this.running) this.draw();
    }
    if (!pinch.updateLayers(v, this.W, this.H)) return;
    this.size();
    stage.anchor();
    if (!this.running) this.draw();
  }

  /**
   * The visitor sets off for another part of the wood. The page shows the
   * loop as it stood while they are on the way (host.ts stops it), so what
   * can be seen from there is drawn once now.
   */
  showClearing(seen: boolean) {
    if (seen === this.stage.clearingSeen) return;
    this.stage.clearingSeen = seen;
    if (this.reduce) this.still();
    else if (!this.running) this.draw();
  }

  set overrides(o: Overrides) {
    this.world.weather.overrides = o;
    if (this.reduce) this.still();
  }

  // ── layout ───────────────────────────────────────────────────────────────

  private size() { this.stage.size(this.deviceDpr, this.pinch.view, this.pinch.gridView, this.pinch.gridExact); }

  private measure(p: PageInfo): boolean {
    this.page = p;
    this.scrollY = p.scrollY;
    const dprChanged = p.dpr !== this.deviceDpr;
    this.deviceDpr = p.dpr;
    if (p.W === 0 || p.H === 0) return false;
    const changed = p.W !== this.W || Math.abs(p.H - this.H) > NEW_HEIGHT;
    this.W = p.W; this.H = p.H;
    this.zoom = p.zoom;
    // A new density (browser zoom, another screen) only resizes the bitmaps;
    // the vectors take care of themselves.
    if (!changed && dprChanged && this.world.flora) { this.size(); this.stage.anchor(); }
    return changed;
  }

  private build() {
    this.builds++;
    const { W, H } = this;
    const { colL, colR, trail: mode, postX } = this.page;
    this.trailMode = mode;
    const layout: Layout = { W, H, colL, colR, zoom: this.zoom, mobile: W < PHONE_WIDTH, postX: mode === 'post' ? postX : -1, readL: Infinity, readT: 0, readR: -Infinity, readB: 0 };
    this.world.build(layout);
    this.stage.build(this.world);
    this.size();
    this.stage.layOutCanopy();
    this.stage.anchor();
    this.recolumn();
  }

  /** The column may move between pages (note vs. sheet); creatures home by it. */
  private recolumn() {
    const layout = this.world.layout;
    layout.colL = this.page.colL; layout.colR = this.page.colR;
  }

  /** Where the owl's perch is now, when it scrolls with the page: the plank, or the name on the home page. */
  private movingPerch(): [number, number] | null {
    const perch = this.pagePerch;
    return perch && [perch.x, perch.y + perch.scrollY - this.scrollY];
  }

  /**
   * Seat the owl on the active board (or the plank above the active word)
   * and aim the key beam at the hero. `hop` when the scene persisted across
   * a navigation, so the owl jumps to the board you chose. From the name on
   * the home page, where it waits at first, it flies.
   */
  private syncTrail(hop: boolean) {
    let mode = this.page.trail;
    if (mode !== this.trailMode) { this.build(); mode = this.trailMode; }
    this.stage.owlOnPlank = mode === 'plank';
    const perch = this.page.perch, owl = this.world.creatures.owl;
    const flies = this.owlOnName && !this.page.owlOnName && hop;
    this.owlOnName = this.page.owlOnName;
    this.pagePerch = perch && (mode === 'plank' || this.owlOnName) ? { x: perch[0], y: perch[1], scrollY: this.scrollY } : null;
    if (!perch || mode === 'none') owl.clearPerch();
    else if (flies) owl.flyTo(perch[0], perch[1]);
    else owl.setPerch(perch[0], perch[1], hop);
    const hero = this.page.hero;
    if (hero) this.world.sky.focus(hero[0], hero[1]);
    else this.world.sky.focus(NaN, 0);
    this.world.creatures.pecker.climb(this.reading());
  }

  /** 0-1 through a page that is long enough to be read, else 0. */
  private reading(): number {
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
    this.world.scrolledTo(this.scrollY);
    this.syncTrail(hop);
    if (this.reduce) this.still();
  }

  scroll(y: number, max: number) {
    this.scrollY = y;
    this.page.scrollMax = max;
    if (this.reduce) this.scrolled();
  }

  /** The visitor sets off while the owl is not on its board yet: it is there at once. */
  settleOwl() {
    this.world.creatures.owl.settle();
    if (!this.running) this.draw();
  }

  /** Board hover: the woodpecker answers with a few taps. */
  peck() { this.world.creatures.pecker.peck(); }

  /**
   * Reduced motion on a phone: the still frame has the owl on the plank, and
   * the plank scrolls, so repaint (no simulation step) as the page moves.
   */
  private scrolled() {
    const perch = this.movingPerch();
    if (!this.reduce || !perch) return;
    const { world } = this;
    world.creatures.owl.setPerch(perch[0], perch[1], false);
    world.creatures.update(0, world.t, world.weather, world.pointerX, world.pointerY);
    this.draw();
  }

  // ── input ────────────────────────────────────────────────────────────────

  pointer(x: number, y: number) { this.world.pointer(x, y); }
  pointerGone() { this.world.pointerGone(); }
  /** Clicks on the empty page: shake a trunk, wake the owl, ring a puddle. */
  click(x: number, y: number) { this.world.click(x, y); }

  summonBear() {
    if (this.reduce) { this.world.bear.rest(); this.draw(); }
    else this.world.bear.trigger();
  }
  summonFox() { this.world.creatures.fox.summon(); }
  summonDeer() { this.world.creatures.deer.summon(); }

  // ── dev hooks ────────────────────────────────────────────────────────────

  /**
   * Dev only: ms per stage over 20 frames, plus object counts. With `flush`
   * each layer is forced through the rasteriser (a 1px readback) so the cost
   * includes painting, not just recording the commands.
   */
  profile(flush = false) {
    const stage = this.stage;
    stage.timing = {}; stage.flush = flush;
    for (let i = 0; i < PROFILE_FRAMES; i++) {
      const s = performance.now();
      this.step(ONE_FRAME);
      stage.lap('step', s);
      this.draw();
    }
    const stages = stage.timing;
    for (const k in stages) stages[k] = +(stages[k] / PROFILE_FRAMES).toFixed(2);
    stage.timing = null;
    const { flora } = this.world;
    return { stages, branches: flora.boughCount, leaves: flora.leafCount, grass: flora.tuftCount,
      canopyCells: stage.gl ? stage.layers.canopygl.cells : stage.layers.canopy.cells, canopyRenderer: stage.gl ? 'webgl2' : 'canvas2d' };
  }

  inspect() {
    const worst = this.worst;
    this.worst = 0;
    const list = this.stage.list, g = this.governor;
    const layers = Object.fromEntries(list.map((l) => [l.name, {
      shown: l.shown, scale: (l as BoxLayer | CellLayer).scale, canvases: l.tiles.length, spare: l.all().length - l.tiles.length,
      bitmaps: l.tiles.map((t) => [t.s.width, t.s.height]), MB: +(l.bytes / MB).toFixed(2),
      ...(l instanceof CellLayer || l instanceof SheetLayer ? { cells: l.cells } : { box: [+(l as BoxLayer).x.toFixed(2), +(l as BoxLayer).y.toFixed(2), +(l as BoxLayer).w.toFixed(2), +(l as BoxLayer).h.toFixed(2)] }),
    }]));
    const bytes = list.reduce((a, l) => a + l.bytes, 0);
    const canvases = list.reduce((a, l) => a + l.all().length, 0);
    const maxSide = Math.max(...list.flatMap((l) => l.tiles.map((t) => Math.max(t.s.width, t.s.height))));
    const { world } = this;
    return { bear: world.bear.inspect(), creatures: world.creatures.inspect(), running: this.running, time: world.t, pointer: [world.pointerX, world.pointerY],
      tier: g.tier, floor: g.floor, fps: g.fps, soft: g.soft, locked: g.locked, size: [this.W, this.H, this.deviceDpr],
      view: this.pinch.view, vv: this.pinch.last, sync: { ...this.presenter.sync },
      layers, bitmapMB: +(bytes / MB).toFixed(1), canvases, maxSide,
      builds: this.builds, svgPosts: this.stage.svgPosts, worstMs: +worst.toFixed(1), failedFrames: this.failed,
      drawn: this.drawn, frameMs: +g.lastWork.toFixed(2), gapMs: +g.lastGap.toFixed(1), offThread: this.offThread,
      canopy: this.canopyInfo() };
  }

  /** What draws the canopy and what it holds (for benchmarks). */
  private canopyInfo() {
    const { stage, pinch } = this, gl = stage.gl, sheets = stage.layers.canopygl;
    if (!gl) return { renderer: 'canvas2d', ms: +stage.canopyMs.toFixed(2), MB: +(stage.layers.canopy.bytes / MB).toFixed(2), canvases: stage.layers.canopy.tiles.length };
    return { renderer: 'webgl2', ms: +stage.canopyMs.toFixed(2), square: sheets.side, gridPx: +sheets.square.toFixed(3), density: sheets.scale, exact: pinch.gridExact,
      canvases: sheets.tiles.length, all: sheets.all().length, cells: sheets.cells, sizes: sheets.tiles.map((t) => [t.s.width, t.s.height]), MB: +(sheets.bytes / MB).toFixed(2),
      ...gl.stats };
  }

  /** Dev only: pin a tier (the governor stands down), or read the current one. */
  quality(k?: number) {
    if (k !== undefined) this.governor.pin(k);
    const g = this.governor;
    return { tier: g.tier, ...TIERS[g.tier], dpr: this.deviceDpr };
  }

  /** Dev: lose the GPU canopy's context, to see the Canvas2D one take over. */
  loseGl() { this.stage.gl?.loseForTest(); return !!this.stage.gl; }

  // ── loop ─────────────────────────────────────────────────────────────────

  start() {
    if (this.reduce) { this.still(); return; }
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    // The first seconds share the CPU with the page loading (fonts, the
    // SVG going in): they say nothing about the tier.
    if (this.drawn === 0) this.governor.settleAt = this.last + SETTLE_MS;
    this.governor.restart();
    this.raf = requestAnimationFrame(this.tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** One frame without starting the loop: the page opened in a window without focus. */
  paint() {
    if (this.reduce) { this.still(); return; }
    this.step(ONE_FRAME);
    this.draw();
  }

  private tick = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.tick);
    // On a slower tier, every second or third frame.
    const gap = now - this.last;
    if (!this.governor.due(gap)) return;
    this.last = now;
    const t0 = performance.now();
    try {
      this.step(this.fixedStep || Math.min(MAX_STEP, gap / 1000));
      this.draw();
    } catch (e) {
      // One bad frame must not end the loop: report it (once per kind) and carry on with the next.
      this.failed++;
      const kind = String(e);
      if (!this.reported.has(kind)) { this.reported.add(kind); console.error('forest: a frame failed', e); }
      return;
    }
    this.drawn++;
    const work = performance.now() - t0;
    if (work > this.worst) this.worst = work;
    this.governor.judge(work, gap, this.offThread);
  };

  private step(dt: number) { this.world.step(dt, this.scrollY, this.reading(), this.movingPerch()); }

  /** Reduced motion: settle the scene and paint a single frame. */
  private still() {
    this.world.still(this.scrollY, this.reading(), this.movingPerch());
    this.stage.softNow();
    this.draw();
  }

  /**
   * Where the words are on screen now: the box measured with the page, moved
   * by the scroll since. A still frame (reduced motion) is not redrawn as the
   * page scrolls under it, so there the whole height of the column counts.
   */
  private reread() {
    const layout = this.world.layout, r = this.page.read;
    if (!r) { layout.readL = Infinity; layout.readR = -Infinity; return; }
    const dy = this.scrollY - this.page.scrollY;
    layout.readL = r[0]; layout.readR = r[2];
    layout.readT = this.reduce ? -Infinity : r[1] - dy;
    layout.readB = this.reduce ? Infinity : r[3] - dy;
  }

  private draw() {
    const { presenter, pinch } = this;
    presenter.settle();
    this.reread();
    const haze = this.stage.draw(this.governor.soft, this.deviceDpr, pinch.view, pinch.gridView, pinch.gridExact);
    presenter.post(haze, this.world.layout.H);
    this.stage.lap('post', this.stage.postFrom);
  }
}
