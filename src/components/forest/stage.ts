// The stage: which painter draws on which layer, how big each layer is, and
// the order a frame is drawn in. The world (world/) says what is where; the
// painters (paint/) say how it looks; the layers (present/) are canvases on
// the page. This is the one place that wires the three together.
//
// Back to front, behind the page: the night sky, the soft light, the moon,
// (the trunks, an SVG on the page), the canopy, the owl and the woodpecker,
// (the ground haze, a CSS gradient), the ground, the deer and the fox. In
// front of the page: the grass under the sheet, the bear, what falls and
// flies, the butterflies.

import { CanopyPainter } from './paint/canvas/canopy';
import { BearPainter } from './paint/canvas/bear';
import { BOX_PAD, CreaturePainter, OWL_BOX_UP, OWL_BOX_X, OWL_BOX_Y, PECKER_BOX_PAD } from './paint/canvas/creatures';
import { GroundPainter } from './paint/canvas/ground';
import { LightPainter } from './paint/canvas/light';
import { ParticlePainter } from './paint/canvas/particles';
import { WalkerPainter } from './paint/canvas/walkers';
import type { Palette } from './paint/palette';
import { dimming, hazeOpacity, nightInkStep } from './paint/style';
import { trunksSvg } from './paint/svg/trunks';
import { GlCanopyPainter } from './paint/webgl/canopy';
import { BitmapGridLayer } from './present/bitmap-grid';
import { BoxLayer } from './present/box-layer';
import { CellLayer } from './present/cell-layer';
import type { Layer } from './present/layer';
import { within, type View } from './present/pinch';
import type { Presenter } from './present/presenter';
import { MAX_SIDE, PINCH_SIDE, Show, SLOTS, type SlotName } from './present/tile';
import { canopyReach } from './world/canopy';
import { BUTTERFLY_COUNT } from './world/insects';
import { clamp } from './world/math';
import { MOON_GLOW_RADII } from './world/sky';
import { deerMaxReach, walkersMaxTop } from './world/walkers';
import type { World } from './world/world';

/**
 * Cell sides of the layers drawn only where something is, in device px
 * (clamped to a range of screen px): the canopy's boughs and the stars stay
 * put, so their cells are small enough to hug them; what falls and flies
 * moves on, so its cells are a little larger.
 */
const cellPx = (density: number, device: number, lo: number, hi: number) => clamp(device / density, lo, hi);
const SKY_CELL = { device: 128, lo: 24, hi: 64 };
const CANOPY_CELL = { device: 256, lo: 32, hi: 256 };
const AIR_CELL = { device: 384, lo: 64, hi: 192 };
/** The sky's cells go a second after the last star leaves them; the air's after two; the canopy keeps its cells. */
const SKY_KEEP = 1;
const AIR_KEEP = 2;
/** Spare canvases kept for the canopy's cells and the air's, so a sway or a gust need not wait for the page. */
const CANOPY_SPARE = 4;
const AIR_SPARE = 2;
/** The GPU canopy's square side, device px: 64 at least, at most half of MAX_SIDE; 1024 unless asked. */
const MIN_GL_TILE = 64;
export const DEFAULT_GL_TILE = 1024;
/**
 * How far the canopy's cells are laid out for it to sway before it has
 * (radians about each bough's foot); past that they are added as the wind
 * takes it there, from a few canvases kept spare.
 */
const SWAY = 0.1;
/** The canopy's cells are laid out for summer, when it holds every leaf. */
const FULLEST = 'summer';
/** Soft light is redrawn at the tier's rate, give or take this many s. */
const SOFT_SLACK = 0.004;
/** The night's ink is shared again when the dimming moves this much. */
const DIMMING_STEP = 0.03;
/** The owl and the woodpecker are redrawn when their pose moves this many device px. */
const POSE_STEP = 0.25;
/** Strips along the bottom, by what stands on them (px, and per unit of zoom u; `hs` is the ground's scale, 0.8 + 0.4u): */
const groundScale = (u: number) => 0.8 + 0.4 * u;
/** the ground: the dapples (6 + 80u), the tallest fern (53 hs) with its fronds' reach (1.15), the mist pads (46 + 28u), and a pen's room (4) */
const groundStrip = (u: number) => Math.max(6 + 80 * u, 53 * groundScale(u) * 1.15, 46 + 28 * u) + 4;
/** the grass in front: the tallest tuft (26 hs) leaning (1.05), the paw prints (14u), and room (6) */
const grassStrip = (u: number) => Math.max(26 * groundScale(u) * 1.05, 14 * u) + 6;
/** A walker's box is this many times its reach wide, so it moves now and then rather than every frame. */
const WALKER_BOX = 4;
/** The moon's box reaches its glow plus MOON_PAD px each way. */
const MOON_PAD = 4;
/** A butterfly's box reaches it plus BUTTERFLY_PAD px (times the zoom) each way. */
const BUTTERFLY_PAD = 30;

/** How the canopy is drawn: on the GPU unless asked not to or there is no WebGL2, and its tile side in device px. */
export interface CanopyOpts { gl: boolean; tile: number }

/** What the stage sends the page besides canvases. */
export interface StageOut {
  /** the night's ink and the dimming, shared with the DOM wood (Nav, Sheet...) and the SVG */
  ink(ink: string, dimming: string): void;
  /** the trunks' SVG for this layout */
  svg(s: { trunks: string }): void;
}

type Layers = {
  sky: CellLayer; soft: BoxLayer; moon: BoxLayer; canopy: CellLayer; canopygl: BitmapGridLayer; owl: BoxLayer; pecker: BoxLayer;
  ground: BoxLayer; deer: BoxLayer; fox: BoxLayer; grass: BoxLayer; bear: BoxLayer; rain: BoxLayer;
  air: CellLayer; bf0: BoxLayer; bf1: BoxLayer; bf2: BoxLayer;
};

export class Stage {
  readonly layers: Layers;
  readonly list: Layer[];
  /** the GPU canopy, or null for the Canvas2D one (no WebGL2, asked for 2d, or the context was lost) */
  gl: GlCanopyPainter | null = null;
  /** ms the canopy took last frame (for benchmarks) */
  canopyMs = 0;
  /** profile(): ms per stage while timing, and whether each layer is forced through the rasteriser */
  timing: Record<string, number> | null = null;
  flush = false;
  svgPosts = 0;
  /** when the last stage of the frame began (the butterflies and the post are timed together) */
  postFrom = 0;
  private light!: LightPainter;
  private canopy2d: CanopyPainter;
  private ground!: GroundPainter;
  private particles!: ParticlePainter;
  private creatures!: CreaturePainter;
  private walkers!: WalkerPainter;
  private bear!: BearPainter;
  private world!: World;
  private svgDue = true;
  private softAt = -1;
  private lastInkStep = -1;
  private lastDimming = -1;

  constructor(private palette: Palette, presenter: Presenter, canopy: CanopyOpts, private out: StageOut, private reduce: boolean) {
    const { ask, sync } = presenter;
    const box = (name: SlotName, show: Show = Show.Top) => new BoxLayer(name, ask, sync, show);
    this.layers = {
      sky: new CellLayer('sky', ask, sync, false, SKY_KEEP), soft: box('soft', Show.Stretch), moon: box('moon'),
      canopy: new CellLayer('canopy', ask, sync, true, Infinity, CANOPY_SPARE),
      canopygl: new BitmapGridLayer('canopygl', ask, sync, Math.max(MIN_GL_TILE, Math.min(MAX_SIDE / 2, canopy.tile | 0 || DEFAULT_GL_TILE))),
      owl: box('owl'), pecker: box('pecker'),
      ground: box('ground', Show.Bottom), deer: box('deer', Show.Bottom), fox: box('fox', Show.Bottom),
      grass: box('grass', Show.Bottom), bear: box('bear', Show.Bottom), rain: box('rain'),
      air: new CellLayer('air', ask, sync, false, AIR_KEEP, AIR_SPARE), bf0: box('bf0'), bf1: box('bf1'), bf2: box('bf2'),
    };
    this.list = SLOTS.map((k) => this.layers[k]);
    presenter.layers = this.list;
    if (canopy.gl) this.gl = GlCanopyPainter.create();
    this.canopy2d = new CanopyPainter(palette);
  }

  /** The canopy's layer for the painter in use. */
  private get canopyLayer() { return this.gl ? this.layers.canopygl : this.layers.canopy; }

  /** A new layout: painters for the new world, and the canopy's canvases laid out again. */
  build(world: World) {
    this.world = world;
    const { palette } = this, L = world.L;
    this.svgDue = true;
    this.light = new LightPainter(L, palette, world.sky);
    this.ground = new GroundPainter(world.flora, palette);
    this.particles = new ParticlePainter(world.particles, L, palette);
    this.creatures = new CreaturePainter(world.creatures, L, palette, this.light.fireflyGlow);
    this.walkers = new WalkerPainter(world.creatures.fox, world.creatures.deer, L, palette);
    this.bear = new BearPainter(world.bear, L, palette);
    if (this.gl) this.layers.canopygl.clear();
    else this.layers.canopy.clear();
  }

  /** Lay out the canopy's canvases for it to sway into (after sizing). */
  layOutCanopy() { canopyReach(this.world.flora, FULLEST, this.canopyLayer.want, SWAY); }

  /**
   * Bitmap sizes, all at `density` (the screen's, times a pinch, on the part
   * in view): the strips by what stands on them, the boxes by the creature
   * they follow, the cells by the viewport. Only the soft light behind the
   * trees is drawn at most at 1x (and less, past MAX_SIDE screen px), since
   * it is nothing but sunbeams and glow, blurred shafts without an edge that
   * look the same scaled up.
   */
  size(deviceDpr: number, view: View, gridView: View, gridExact: boolean) {
    const L = this.world.L, { W, H, u } = L, Y = this.layers, { creatures } = this.world;
    const clip = within(view.clip, W, H);
    const d = (deviceDpr || 1) * view.k, side = clip ? PINCH_SIDE : MAX_SIDE;
    Y.soft.size(W, H, Math.min(deviceDpr || 1, 1, MAX_SIDE / W, MAX_SIDE / H));
    Y.sky.size(W, H, d, cellPx(d, SKY_CELL.device, SKY_CELL.lo, SKY_CELL.hi), clip);
    if (this.gl) this.sizeGrid(deviceDpr, gridView, gridExact);
    else if (Y.canopy.size(W, H, d, cellPx(d, CANOPY_CELL.device, CANOPY_CELL.lo, CANOPY_CELL.hi), clip)) this.layOutCanopy();
    Y.rain.size(W, H, d, clip, side);
    Y.air.size(W, H, d, cellPx(d, AIR_CELL.device, AIR_CELL.lo, AIR_CELL.hi), clip);
    Y.ground.size(W, groundStrip(u), d, clip, side);
    Y.grass.size(W, grassStrip(u), d, clip, side);
    const [deerTop, foxTop] = walkersMaxTop(L);
    Y.deer.size(WALKER_BOX * deerMaxReach(u), deerTop, d, clip, side);
    Y.fox.size(WALKER_BOX * creatures.fox.at()[1], foxTop, d, clip, side);
    Y.bear.size(WALKER_BOX * this.world.bear.at[1], this.world.bear.reach, d, clip, side);
    const owl = creatures.owl.place(), owlScale = owl ? owl[2] : u * .68;
    Y.owl.size(2 * (OWL_BOX_X * owlScale + BOX_PAD * u), 2 * (OWL_BOX_Y * owlScale + BOX_PAD * u), d, clip, side);
    const [, , peckerX, peckerY] = this.creatures.peckerBox();
    Y.pecker.size(2 * (peckerX + PECKER_BOX_PAD * u), 2 * (peckerY + PECKER_BOX_PAD * u), d, clip, side);
    const moon = this.world.sky.moonRadius;
    Y.moon.size(2 * (MOON_GLOW_RADII * moon + MOON_PAD), 2 * (MOON_GLOW_RADII * moon + MOON_PAD), d, clip, side);
    const reach = creatures.butterflies.reach + BUTTERFLY_PAD * u;
    for (const l of [Y.bf0, Y.bf1, Y.bf2]) l.size(2 * reach, 2 * reach, d, clip, side);
  }

  /** The GPU canopy's grid, at the pinch as it is now. */
  sizeGrid(deviceDpr: number, gridView: View, gridExact: boolean) {
    const { W, H } = this.world.L;
    if (this.layers.canopygl.size(W, H, (deviceDpr || 1) * gridView.k, within(gridView.clip, W, H), gridExact)) this.layOutCanopy();
  }

  /** The GPU canopy is gone (its context was lost): back to the Canvas2D one. */
  private dropGl(deviceDpr: number, view: View, gridView: View, gridExact: boolean) {
    this.gl = null;
    this.layers.canopygl.hide();
    this.layers.canopy.clear();
    this.size(deviceDpr, view, gridView, gridExact);
    this.layOutCanopy();
  }

  /** The layers that do not follow anything stay where the layout puts them. */
  place() {
    const H = this.world.L.H, Y = this.layers;
    Y.soft.at(0, 0); Y.rain.at(0, 0);
    for (const l of [Y.ground, Y.grass, Y.deer, Y.fox, Y.bear]) l.at(l.x, H - l.h);
  }

  /** profile(): add the ms since `since` to a stage (forcing layer `l` through the rasteriser first, when flushing). */
  lap(stage: string, since: number, l?: Layer) {
    if (!this.timing) return;
    if (this.flush && l) for (const t of l.tiles) if (t.vis) t.ctx.getImageData(0, 0, 1, 1);
    this.timing[stage] = (this.timing[stage] ?? 0) + performance.now() - since;
  }

  /** Let the DOM wood (Nav.astro) and the SVG trunks share the night's ink and dimming. */
  private shareInk(step: number, dim: number) {
    let changed = false;
    if (step !== this.lastInkStep) { this.lastInkStep = step; changed = true; }
    if (Math.abs(dim - this.lastDimming) > DIMMING_STEP) { this.lastDimming = dim; changed = true; }
    if (changed) this.out.ink(this.palette.nightInk[this.lastInkStep], this.lastDimming.toFixed(2));
  }

  /** Redraw the soft light on the next frame whatever the tier (a still frame). */
  softNow() { this.softAt = -1; }

  /**
   * Draw a frame on every layer; returns the ground haze's opacity. `soft`
   * is how many times a second the soft light may be redrawn; the sizes are
   * as for `size`.
   */
  draw(soft: number, deviceDpr: number, view: View, gridView: View, gridExact: boolean): number {
    const Y = this.layers, world = this.world, { palette } = this;
    const { weather, flora, sky, creatures, bear, t, pointerX, pointerY } = world;
    const L = world.L, { W, u } = L;
    if (this.svgDue) {
      this.svgDue = false;
      this.svgPosts++;
      this.out.svg({ trunks: trunksSvg(flora.trunks, palette) });
    }
    const inkStep = nightInkStep(weather.daylight);
    const ink = palette.nightInk[inkStep];
    const dim = dimming(weather.daylight);
    this.shareInk(inkStep, dim);
    let s = performance.now();

    // Behind the page, back to front. The night sky (stars and a shooting
    // star, on cells round each), then the soft light: sunbeams by day, the
    // moonbeam by night, redrawn only as often as the tier allows.
    const night = sky.night(weather, t);
    Y.sky.tick(t);
    if (night) {
      sky.marks(t, Y.sky.want);
      Y.sky.draw((c, x0, y0, x1, y1) => this.light.drawStars(c, weather, t, x0, y0, x1, y1));
    } else Y.sky.hide();
    if (this.reduce || this.softAt < 0 || t - this.softAt >= 1 / soft - SOFT_SLACK || t < this.softAt) {
      this.softAt = t;
      Y.soft.draw((c) => this.light.drawBeams(c, weather, t));
    }
    this.lap('sky+soft', s, Y.soft); s = performance.now();
    const moon = sky.moon(weather);
    if (!moon) Y.moon.hide();
    else {
      Y.moon.follow(moon[0], moon[1], moon[2], moon[2]);
      const sig = `${moon[0].toFixed(1)} ${moon[1].toFixed(1)} ${moon[3].toFixed(3)}`;
      if (sig !== Y.moon.sig || !Y.moon.shown || !Y.moon.ready) {
        Y.moon.draw((c) => this.light.drawMoon(c, weather));
        Y.moon.sig = sig;
      }
    }
    // (the trunks are SVG on the page)
    // The canopy: every bough on its own hinge and every leaf on its twig,
    // in this frame's pose, on the canvases the boughs cover.
    if (this.gl?.lost) this.dropGl(deviceDpr, view, gridView, gridExact);
    world.describeCanopy();
    const gl = this.gl;
    if (gl) {
      Y.canopy.hide();
      canopyReach(flora, weather.season, Y.canopygl.want);
      gl.frame(world.canopy, { ink, violet: palette.violetRGB, paper: palette.bgRGB, dimming: dim });
      Y.canopygl.draw((x0, y0, density, side, flush) => gl.render(x0, y0, density, side, flush), !!this.timing && this.flush);
    } else {
      Y.canopygl.hide();
      canopyReach(flora, weather.season, Y.canopy.want);
      Y.canopy.draw((c, x0, y0, x1, y1) => this.canopy2d.draw(c, world.canopy, ink, dim, x0, y0, x1, y1));
    }
    this.canopyMs = performance.now() - s;
    this.lap('canopy', s, Y.canopy); s = performance.now();
    // The owl and the woodpecker sit still most of the time: they are
    // redrawn when their pose has moved by a quarter of a device pixel.
    const q = POSE_STEP / ((deviceDpr || 1) * view.k), inked = `${inkStep} ${dim.toFixed(3)} `;
    const owl = creatures.owl.place();
    if (!owl) Y.owl.hide();
    else {
      Y.owl.follow(owl[0], owl[1] - OWL_BOX_UP * owl[2], OWL_BOX_X * owl[2], OWL_BOX_Y * owl[2]);
      const sig = inked + this.creatures.owlPose(pointerX, pointerY, t, q);
      if (sig !== Y.owl.sig || !Y.owl.shown || !Y.owl.ready) { Y.owl.draw((c) => this.creatures.drawOwl(c, ink, dim, pointerX, pointerY, t)); Y.owl.sig = sig; }
    }
    const [peckerX, peckerY, peckerReachX, peckerReachY] = this.creatures.peckerBox();
    Y.pecker.follow(peckerX, peckerY, peckerReachX, peckerReachY);
    const peckerSig = inked + this.creatures.peckerPose(t, q);
    if (peckerSig !== Y.pecker.sig || !Y.pecker.shown || !Y.pecker.ready) { Y.pecker.draw((c) => this.creatures.drawPecker(c, ink, dim, t)); Y.pecker.sig = peckerSig; }
    this.lap('owl+pecker', s, Y.owl); s = performance.now();
    // (the ground haze is a CSS gradient on the page)
    Y.ground.draw((c) => {
      this.light.drawDapples(c, weather, t);
      this.ground.drawPuddles(c, ink, weather.wet * dim);
      this.particles.drawRipples(c);
      this.light.drawMist(c, weather, t);
      this.ground.drawGround(c, ink, dim);
    });
    this.lap('ground', s, Y.ground); s = performance.now();
    const { deer, fox } = creatures;
    if (deer.top() > 0) {
      const [x, r] = deer.at();
      Y.deer.follow(x, Y.deer.y + Y.deer.h / 2, r, 0);
      Y.deer.draw((c) => this.walkers.drawDeer(c, ink, dim));
    } else Y.deer.hide();
    if (fox.top() > 0) {
      const [x, r] = fox.at();
      Y.fox.follow(x, Y.fox.y + Y.fox.h / 2, r, 0);
      Y.fox.draw((c) => this.walkers.drawFox(c, ink, dim, t));
    } else Y.fox.hide();

    // In front of the page: the grass under the sheet, the bear, what falls
    // and what flies.
    Y.grass.draw((c) => {
      this.ground.drawGround(c, ink, dim, true);
      this.bear.drawPaws(c, palette.ink);
    });
    this.lap('grass', s, Y.grass); s = performance.now();
    if (bear.out) {
      const [x, r] = bear.at;
      Y.bear.follow(x, Y.bear.y + Y.bear.h / 2, r, 0);
      Y.bear.draw((c) => this.bear.draw(c, palette.ink, pointerX, pointerY, t));
    } else Y.bear.hide();
    // What falls and flies: on cells round each leaf, drop and firefly; when
    // it rains or snows it is everywhere, and goes on the whole viewport.
    Y.air.tick(t);
    const near = (c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) => {
      this.particles.drawDrips(c, x0, y0, x1, y1);
      this.particles.drawFalling(c, ink, dim, x0, y0, x1, y1);
      this.particles.drawRain(c, weather, x0, y0, x1, y1);
      this.creatures.drawFireflies(c, ink, weather, t, x0, y0, x1, y1);
    };
    if (world.particles.dense(weather)) {
      Y.air.hide();
      Y.rain.draw(near);
    } else {
      Y.rain.hide();
      world.particles.marks(Y.air.wantAt);
      creatures.fireflies.marks(Y.air.wantAt, weather);
      Y.air.draw(near);
    }
    this.lap('air', s, Y.air); s = performance.now();
    const flies = creatures.butterflies, out = flies.count(weather), reach = flies.reach;
    const butterflyLayers = [Y.bf0, Y.bf1, Y.bf2];
    for (let i = 0; i < BUTTERFLY_COUNT; i++) {
      const l = butterflyLayers[i];
      if (i >= out) { l.hide(); continue; }
      const x = flies.x[i], y = flies.y[i];
      if (x < -reach || x > W + reach) { l.hide(); continue; }
      l.follow(x, y, reach, reach);
      l.draw((c) => this.creatures.drawButterfly(c, i, ink, dim, weather, t));
    }
    this.postFrom = s;
    return hazeOpacity(weather.mist);
  }
}
