// The whole world: the weather, the scenery and everything that lives or
// falls in it, on one clock. Stepped once a frame; then the painters read
// it, and the canopy's draw list is filled for them. Nothing here draws or
// knows about canvases.
//
// Each frame steps everything in a fixed order (it shares Math.random, and
// the order is part of how a visit plays out): weather, scenery, what falls,
// the creatures, the bear.

import { Bear } from './bear';
import { CanopyDrawList } from './canopy';
import { Creatures } from './creatures';
import { Flora } from './flora';
import type { Layout } from './layout';
import { clamp } from './math';
import { NO_POINTER } from './owl';
import { Falling, GROUND_LINE, Particles } from './particles';
import { Sky } from './sky';
import { Weather } from './weather';
import { growWood, type Wood } from './wood';

/** The scenery's seed: the same trees in the same places on every visit. */
const FLORA_SEED = 7331;
/** Scrolling is moving through the clearing: past STIR_SPEED px/s the wind stirs, by the speed over STIR_SCALE (held to STIR_MIN..STIR_MAX). */
const STIR_SPEED = 700;
const STIR_SCALE = 2200;
const STIR_MIN = 0.5;
const STIR_MAX = 1.5;
/** Scroll speed is eased at SCROLL_EASE per s, from a step no shorter than MIN_STEP s. */
const SCROLL_EASE = 6;
const MIN_STEP = 1 / 120;
/** Where nothing is pointed at. */
export const NOWHERE = -9999;
/** A click shakes a trunk within its half-width plus TRUNK_HIT px, by TRUNK_SHAKE; leaves fall from there, no lower than SHOWER_TOP of the page, SHOWER_COUNT of them. */
const TRUNK_HIT = 8;
const TRUNK_SHAKE = 0.9;
const SHOWER_TOP = 0.4;
const SHOWER_COUNT = 4;
/** A click within PUDDLE_REACH px of the bottom (times the zoom) rings the puddles, once the ground is wetter than WET_ENOUGH. */
const PUDDLE_REACH = 40;
const WET_ENOUGH = 0.1;
/** The still frame (reduced motion): the clock at STILL_AT s, settled over STILL_STEPS steps of STILL_STEP s, with STILL_LEAVES leaves in the air (within STILL_LEAVES_TOP of the page). */
const STILL_AT = 4;
const STILL_STEPS = 12;
const STILL_STEP = 1 / 30;
const STILL_LEAVES = 8;
const STILL_LEAVES_TOP = 0.7;

export class World {
  readonly weather = new Weather();
  /** forest time, s */
  t = 0;
  /** the last step, s */
  lastStep = 1 / 60;
  /** the cursor, screen px (NOWHERE when it is off the page) */
  pointerX = NOWHERE;
  pointerY = NOWHERE;
  layout!: Layout;
  flora!: Flora;
  /** the still trees that stand back from the clearing */
  wood!: Wood;
  sky!: Sky;
  particles!: Particles;
  creatures!: Creatures;
  bear!: Bear;
  /** the canopy's marks this frame (see describe) */
  readonly canopy = new CanopyDrawList();
  private lastScrollY = 0;
  private scrollSpeed = 0;

  constructor(private readonly owlLanded: () => void) {}

  /** Grow the world for a layout (a new one on every resize). */
  build(layout: Layout) {
    this.layout = layout;
    this.flora = new Flora(layout, FLORA_SEED);
    this.wood = growWood(layout, this.flora.innerTrunk(1).footX);
    this.sky = new Sky(layout);
    this.particles = new Particles(this.flora);
    this.creatures = new Creatures(this.flora, this.owlLanded);
    this.bear = new Bear(this.flora);
    // The canopy's pose before the wind has moved it, to lay out its canvases by.
    this.flora.simulate(this.t, 0, this.weather.wind, this.pointerX, this.pointerY);
  }

  /** Scroll position to measure the next step's scroll speed from. */
  scrolledTo(y: number) { this.lastScrollY = y; }

  /**
   * One step of dt s. `scrollY` is where the page is scrolled to, `reading`
   * how far through it the reader is (0-1), and `movingPerch` where the
   * owl's perch is now, when it scrolls with the page.
   */
  step(dt: number, scrollY: number, reading: number, movingPerch: [number, number] | null) {
    this.t += dt;
    this.lastStep = dt;
    const { t, weather } = this;
    // Scrolling is moving through the clearing: fast scrolls stir the wind.
    const speed = Math.abs(scrollY - this.lastScrollY) / Math.max(dt, MIN_STEP);
    this.lastScrollY = scrollY;
    this.scrollSpeed += (speed - this.scrollSpeed) * Math.min(1, dt * SCROLL_EASE);
    if (this.scrollSpeed > STIR_SPEED) weather.wind.stir(t, clamp(this.scrollSpeed / STIR_SCALE, STIR_MIN, STIR_MAX));
    weather.update(dt, t);
    this.flora.simulate(t, dt, weather.wind, this.pointerX, this.pointerY);
    let shake = 0;
    for (let i = 0; i < this.flora.shake.length; i++) shake += this.flora.shake[i];
    this.particles.update(dt, t, weather, shake);
    if (movingPerch) this.creatures.owl.setPerch(movingPerch[0], movingPerch[1], false);
    this.creatures.pecker.climb(reading);
    this.creatures.update(dt, t, weather, this.pointerX, this.pointerY);
    this.bear.update(dt, t);
  }

  /** Settle a still frame (reduced motion): a few steps from a fixed time, and some leaves in the air. */
  still(scrollY: number, reading: number, movingPerch: [number, number] | null) {
    this.t = STILL_AT;
    this.lastScrollY = scrollY;
    for (let i = 0; i < STILL_STEPS; i++) this.step(STILL_STEP, scrollY, reading, movingPerch);
    const layout = this.layout;
    for (let i = 0; i < STILL_LEAVES; i++) {
      this.particles.shower(Math.random() * layout.W, Math.random() * layout.H * STILL_LEAVES_TOP, 1, this.weather.season === 'winter' ? Falling.Snow : Falling.Leaf);
    }
  }

  /** The canopy's draw list for this frame, for a W x H view. */
  describeCanopy() { this.canopy.describe(this.flora, this.weather.season, this.layout.W, this.layout.H); }

  /** A click on the empty page: hoot the owl, or shake a trunk, or ring a puddle. */
  click(x: number, y: number) {
    const flora = this.flora, layout = this.layout;
    if (this.creatures.click(x, y, this.t)) return;
    for (const trunk of flora.trunks) {
      const trunkX = flora.trunkXAt(trunk, y), width = flora.trunkWidthAt(trunk, y);
      if (Math.abs(x - trunkX) < width * 0.5 + TRUNK_HIT) {
        flora.shakeTree(trunk.tree, TRUNK_SHAKE);
        this.particles.shower(trunkX, Math.min(y, layout.H * SHOWER_TOP), SHOWER_COUNT, this.weather.season === 'spring' ? Falling.Petal : Falling.Leaf);
        return;
      }
    }
    if (y > layout.H - PUDDLE_REACH * layout.zoom && this.weather.wet > WET_ENOUGH) this.particles.ripple(x, layout.H - GROUND_LINE);
  }

  pointer(x: number, y: number) { this.pointerX = x; this.pointerY = y; }
  pointerGone() { this.pointerX = NOWHERE; this.pointerY = NOWHERE; }
  /** Is the cursor on the page? */
  get pointing() { return this.pointerX > NO_POINTER; }
}
