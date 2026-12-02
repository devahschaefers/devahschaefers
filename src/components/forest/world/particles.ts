// Things that fall: leaves tumbling off the canopy (petals in spring, snow in
// winter), rain, drops gathering on leaf tips, and the rings they make in the
// puddles. State only, in fixed-size pools: nothing is allocated while
// running. paint/canvas/particles.ts draws it.
//
// Units: screen px, px/s, seconds.

import type { Flora } from './flora';
import { TAU } from './math';
import type { Weather } from './weather';

/** What a falling thing is. */
export const Falling = { Leaf: 0, Petal: 1, Snow: 2 } as const;
export type Falling = (typeof Falling)[keyof typeof Falling];

/** A drop's life: none, gathering on a leaf tip, falling. */
export const Drip = { Idle: 0, Gathering: 1, Falling: 2 } as const;

/** Pool sizes: things falling at once, raindrops, drops on leaves, rings in the puddles. */
export const MAX_FALLING = 110;
export const MAX_RAINDROPS = 180;
export const MAX_DRIPS = 10;
export const MAX_RIPPLES = 18;

/** Rain streaks are RAIN_LENGTH px plus up to RAIN_LENGTH_SPREAD long, falling RAIN_SPEED px/s plus up to RAIN_SPEED_SPREAD (all times the zoom). */
const RAIN_LENGTH = 9;
const RAIN_LENGTH_SPREAD = 9;
const RAIN_SPEED = 520;
const RAIN_SPEED_SPREAD = 260;
/** A streak that lands starts again RAIN_RESTART px above the top plus up to RAIN_RESTART_SPREAD, anywhere across the page and RAIN_SIDE px past each side. */
const RAIN_RESTART = 20;
const RAIN_RESTART_SPREAD = 40;
const RAIN_SIDE = 100;
/** The wind beyond this much leans the rain, by RAIN_LEAN per unit (and carries the leaves). */
const STILL_AIR = 0.3;
const RAIN_LEAN = 0.25;

/** Falling things start at this speed, px/s: snow faster. */
const FALL_START = 5;
const SNOW_START = 10;
/** They spin up to SPIN_SPREAD / 2 radians/s either way. */
const SPIN_SPREAD = 6;
/** Petals are always violet, leaves this often. */
const LEAF_VIOLET_CHANCE = 0.35;
/** Snowflakes are SNOW_SIZE px plus up to SNOW_SIZE_SPREAD (times the zoom); leaves LEAF_SIZE plus up to LEAF_SIZE_SPREAD, times LEAF_ZOOM_BASE plus LEAF_ZOOM_SCALE per unit of zoom. */
const SNOW_SIZE = 1.2;
const SNOW_SIZE_SPREAD = 1.6;
const LEAF_SIZE = 4;
const LEAF_SIZE_SPREAD = 3.5;
const LEAF_ZOOM_BASE = 0.85;
const LEAF_ZOOM_SCALE = 0.35;
/** A shower scatters over this many px across and down. */
const SHOWER_ACROSS = 30;
const SHOWER_DOWN = 20;

/** Leaves fall per second, by season, before the wind... */
const FALL_RATE = { autumn: 1.3, spring: 0.35, summer: 0.18, winter: 0.05 } as const;
/** ...times FALL_CALM plus FALL_PER_GUST per unit of gust; plus SHAKEN_FALL per unit of shaking. */
const FALL_CALM = 0.45;
const FALL_PER_GUST = 0.9;
const SHAKEN_FALL = 7;
/** Spring adds petals: SPRING_PETALS times (PETALS_CALM plus PETALS_PER_GUST per unit of gust) a second; this share of what falls in spring is a petal. */
const SPRING_PETALS = 0.7;
const PETALS_CALM = 0.5;
const PETALS_PER_GUST = 0.6;
const PETAL_CHANCE = 0.7;
/** A tree shaking more than this sheds its own leaves: up to SHAKEN_TRIES picks to find one. */
const SHAKEN = 0.05;
const SHAKEN_TRIES = 12;
/** Snowflakes per second per unit of rain, while winter's rain is more than SNOWING; they start SNOW_TOP px above the page, from SNOW_SIDE px past each side. */
const SNOW_RATE = 16;
const SNOWING = 0.02;
const SNOW_TOP = -6;
const SNOW_SIDE = 50;

/** Terminal speeds (times the zoom), px/s, reached at FALL_EASE and carried sideways at WIND_CARRY px/s per unit of wind, eased at CARRY_EASE. */
const SNOW_TERMINAL = 26;
const PETAL_TERMINAL = 42;
const LEAF_TERMINAL = 58;
const FALL_EASE = 1.4;
const WIND_CARRY = 46;
const CARRY_EASE = 1.6;
/** Side-to-side flutter, px/s (times the zoom), at FLUTTER_RATE; leaves slow and quicken in it between LEAF_DRIFT_MIN and that plus LEAF_DRIFT_SWING of their speed, and spin by FLUTTER_SPIN. */
const SNOW_FLUTTER = 8;
const LEAF_FLUTTER = 34;
const FLUTTER_RATE = 2.6;
const LEAF_DRIFT_MIN = 0.85;
const LEAF_DRIFT_SWING = 0.3;
const FLUTTER_SPIN = 2.5;
/** What falls is gone FALLEN_BELOW px under the page or GONE_SIDE px past a side. */
const FALLEN_BELOW = 12;
const GONE_SIDE = 60;

/** Drops gather while it rains more than DRIPPING (never in winter), DRIP_RATE a second per unit of rain per drop. */
const DRIPPING = 0.08;
const DRIP_RATE = 1.6;
/** A drop takes DRIP_GATHER s plus up to DRIP_GATHER_SPREAD to gather... */
const DRIP_GATHER = 0.9;
const DRIP_GATHER_SPREAD = 1.4;
/** ...then falls at DRIP_SPEED px/s gaining DRIP_GAIN each second (times the zoom), to land GROUND_LINE px above the bottom. */
const DRIP_SPEED = 260;
const DRIP_GAIN = 500;
export const GROUND_LINE = 3;
/** A ring takes this many s to spread and fade. */
const RIPPLE_SECONDS = 1.2;

/** What falls reaches FALLING_REACH times its size plus FALLING_PAD px from its centre; a drop DRIP_REACH px (times the zoom). */
const FALLING_REACH = 1.6;
const FALLING_PAD = 3;
export const DRIP_REACH = 6;

/** How far a falling thing's ink reaches, screen px. */
export const fallingReach = (size: number) => size * FALLING_REACH + FALLING_PAD;

export class Particles {
  // Things falling: kind, where, how fast, how turned, the flutter's phase, size.
  readonly fallingX = new Float32Array(MAX_FALLING);
  readonly fallingY = new Float32Array(MAX_FALLING);
  private fallingVX = new Float32Array(MAX_FALLING);
  private fallingVY = new Float32Array(MAX_FALLING);
  readonly fallingSpin = new Float32Array(MAX_FALLING);
  private fallingSpinSpeed = new Float32Array(MAX_FALLING);
  readonly fallingPhase = new Float32Array(MAX_FALLING);
  readonly fallingSize = new Float32Array(MAX_FALLING);
  readonly fallingKind = new Uint8Array(MAX_FALLING);
  readonly fallingViolet = new Uint8Array(MAX_FALLING);
  readonly fallingAlive = new Uint8Array(MAX_FALLING);
  /** things due to fall, carried between frames */
  private due = 0;
  // Rain: the first rainCount streaks fall.
  readonly rainX = new Float32Array(MAX_RAINDROPS);
  readonly rainY = new Float32Array(MAX_RAINDROPS);
  readonly rainLength = new Float32Array(MAX_RAINDROPS);
  private rainSpeed = new Float32Array(MAX_RAINDROPS);
  rainCount = 0;
  /** how far the rain leans this frame (px across per px down) */
  rainLean = 0;
  // Drops on leaves: state (Drip), the leaf, where, how far through (gathering: 0-1; falling: s).
  readonly dripState = new Uint8Array(MAX_DRIPS);
  private dripLeaf = new Int32Array(MAX_DRIPS);
  readonly dripX = new Float32Array(MAX_DRIPS);
  readonly dripY = new Float32Array(MAX_DRIPS);
  readonly dripProgress = new Float32Array(MAX_DRIPS);
  private dripGatherSeconds = new Float32Array(MAX_DRIPS);
  // Rings in the puddles: where, and how far through (1 is done).
  readonly rippleX = new Float32Array(MAX_RIPPLES);
  readonly rippleY = new Float32Array(MAX_RIPPLES);
  readonly rippleAge = new Float32Array(MAX_RIPPLES).fill(2);

  constructor(private flora: Flora) {
    const layout = flora.layout;
    for (let i = 0; i < MAX_RAINDROPS; i++) {
      this.rainX[i] = Math.random() * layout.W;
      this.rainY[i] = Math.random() * layout.H;
      this.rainLength[i] = (RAIN_LENGTH + Math.random() * RAIN_LENGTH_SPREAD) * layout.zoom;
      this.rainSpeed[i] = (RAIN_SPEED + Math.random() * RAIN_SPEED_SPREAD) * layout.zoom;
    }
  }

  private spawn(kind: Falling, x: number, y: number) {
    const alive = this.fallingAlive;
    for (let i = 0; i < MAX_FALLING; i++) {
      if (alive[i]) continue;
      alive[i] = 1;
      this.fallingX[i] = x; this.fallingY[i] = y;
      this.fallingVX[i] = 0; this.fallingVY[i] = kind === Falling.Snow ? SNOW_START : FALL_START;
      this.fallingSpin[i] = Math.random() * TAU;
      this.fallingSpinSpeed[i] = (Math.random() - 0.5) * SPIN_SPREAD;
      this.fallingPhase[i] = Math.random() * TAU;
      this.fallingKind[i] = kind;
      this.fallingViolet[i] = Math.random() < (kind === Falling.Petal ? 1 : LEAF_VIOLET_CHANCE) ? 1 : 0;
      const zoom = this.flora.layout.zoom;
      this.fallingSize[i] = kind === Falling.Snow
        ? (SNOW_SIZE + Math.random() * SNOW_SIZE_SPREAD) * zoom
        : (LEAF_SIZE + Math.random() * LEAF_SIZE_SPREAD) * (LEAF_ZOOM_BASE + LEAF_ZOOM_SCALE * zoom);
      return;
    }
  }

  /** A tree shaken (by the bear, or a click): `count` things fall round (x, y). */
  shower(x: number, y: number, count: number, kind: Falling) {
    for (let k = 0; k < count; k++) this.spawn(kind, x + (Math.random() - 0.5) * SHOWER_ACROSS, y + (Math.random() - 0.5) * SHOWER_DOWN);
  }

  /** A ring in the puddles at (x, y), in place of the oldest. */
  ripple(x: number, y: number) {
    let oldest = 0, oldestAge = -1;
    for (let i = 0; i < MAX_RIPPLES; i++) {
      if (this.rippleAge[i] >= 1) { oldest = i; break; }
      if (this.rippleAge[i] > oldestAge) { oldestAge = this.rippleAge[i]; oldest = i; }
    }
    this.rippleX[oldest] = x; this.rippleY[oldest] = y; this.rippleAge[oldest] = 0;
  }

  update(dt: number, t: number, weather: Weather, shakeTotal: number) {
    const flora = this.flora, layout = flora.layout;
    const season = weather.season;

    // What falls from the canopy
    const gust = weather.wind.gust(t);
    let rate: number = FALL_RATE[season];
    rate *= FALL_CALM + gust * FALL_PER_GUST;
    rate += shakeTotal * SHAKEN_FALL;
    if (season === 'spring') rate += SPRING_PETALS * (PETALS_CALM + gust * PETALS_PER_GUST);
    this.due += rate * dt;
    while (this.due >= 1 && flora.leafCount > 0) {
      this.due -= 1;
      let j = Math.floor(Math.random() * flora.leafCount);
      if (shakeTotal > SHAKEN) {
        // A shaken tree sheds its own leaves: pick again until one is.
        for (let k = 0; k < SHAKEN_TRIES; k++) {
          const tree = flora.tree[flora.leafBough[j]];
          if (tree >= 0 && flora.shake[tree] > SHAKEN) break;
          j = Math.floor(Math.random() * flora.leafCount);
        }
      }
      const petal = season === 'spring' && Math.random() < PETAL_CHANCE;
      this.spawn(petal ? Falling.Petal : Falling.Leaf, flora.leafX[j], flora.leafY[j]);
    }
    if (season === 'winter' && weather.rain > SNOWING) {
      this.due += SNOW_RATE * weather.rain * dt;
      while (this.due >= 1) { this.due -= 1; this.spawn(Falling.Snow, Math.random() * (layout.W + 2 * SNOW_SIDE) - SNOW_SIDE, SNOW_TOP); }
    }

    // Falling: towards a terminal speed, carried by the wind, fluttering side to side
    for (let i = 0; i < MAX_FALLING; i++) {
      if (!this.fallingAlive[i]) continue;
      const kind = this.fallingKind[i];
      const terminal = (kind === Falling.Snow ? SNOW_TERMINAL : kind === Falling.Petal ? PETAL_TERMINAL : LEAF_TERMINAL) * layout.zoom;
      const wind = weather.wind.at(this.fallingX[i], t) - STILL_AIR;
      this.fallingVY[i] += (terminal - this.fallingVY[i]) * Math.min(1, dt * FALL_EASE);
      this.fallingVX[i] += (wind * WIND_CARRY * layout.zoom - this.fallingVX[i]) * Math.min(1, dt * CARRY_EASE);
      const flutter = kind === Falling.Snow ? SNOW_FLUTTER : LEAF_FLUTTER;
      const swing = t * FLUTTER_RATE + this.fallingPhase[i];
      this.fallingX[i] += (this.fallingVX[i] + Math.sin(swing) * flutter * layout.zoom) * dt;
      this.fallingY[i] += this.fallingVY[i] * dt * (kind === Falling.Snow ? 1 : LEAF_DRIFT_MIN + LEAF_DRIFT_SWING * Math.abs(Math.cos(swing)));
      this.fallingSpin[i] += (this.fallingSpinSpeed[i] + Math.cos(swing) * FLUTTER_SPIN) * dt;
      if (this.fallingY[i] > layout.H + FALLEN_BELOW || this.fallingX[i] < -GONE_SIDE || this.fallingX[i] > layout.W + GONE_SIDE) this.fallingAlive[i] = 0;
    }

    // Rain (snow, in winter)
    this.rainCount = season === 'winter' ? 0 : Math.floor(MAX_RAINDROPS * weather.rain);
    const lean = this.rainLean = (weather.wind.at(layout.W / 2, t) - STILL_AIR) * RAIN_LEAN;
    for (let i = 0; i < this.rainCount; i++) {
      this.rainY[i] += this.rainSpeed[i] * dt;
      this.rainX[i] += this.rainSpeed[i] * lean * dt;
      if (this.rainY[i] > layout.H) {
        this.rainY[i] = -RAIN_RESTART - Math.random() * RAIN_RESTART_SPREAD;
        this.rainX[i] = Math.random() * (layout.W + 2 * RAIN_SIDE) - RAIN_SIDE;
      }
    }

    // Drops: gather on a leaf tip while it rains, then fall and ring the puddles
    for (let i = 0; i < MAX_DRIPS; i++) {
      const state = this.dripState[i];
      if (state === Drip.Idle) {
        if (weather.rain > DRIPPING && season !== 'winter' && Math.random() < dt * weather.rain * DRIP_RATE && flora.leafCount > 0) {
          this.dripState[i] = Drip.Gathering;
          this.dripLeaf[i] = Math.floor(Math.random() * flora.leafCount);
          this.dripProgress[i] = 0;
          this.dripGatherSeconds[i] = DRIP_GATHER + Math.random() * DRIP_GATHER_SPREAD;
        }
      } else if (state === Drip.Gathering) {
        const j = this.dripLeaf[i];
        this.dripX[i] = flora.leafX[j] + Math.cos(flora.leafAngle[j]) * flora.leafSize[j];
        this.dripY[i] = flora.leafY[j] + Math.sin(flora.leafAngle[j]) * flora.leafSize[j];
        this.dripProgress[i] += dt / this.dripGatherSeconds[i];
        if (this.dripProgress[i] >= 1) { this.dripState[i] = Drip.Falling; this.dripProgress[i] = 0; }
      } else {
        this.dripProgress[i] += dt;
        this.dripY[i] += (DRIP_SPEED + DRIP_GAIN * this.dripProgress[i]) * layout.zoom * dt;
        if (this.dripY[i] >= layout.H - GROUND_LINE) {
          this.ripple(this.dripX[i], layout.H - GROUND_LINE);
          this.dripState[i] = Drip.Idle;
        }
      }
    }

    for (let i = 0; i < MAX_RIPPLES; i++) if (this.rippleAge[i] < 1) this.rippleAge[i] += dt / RIPPLE_SECONDS;
  }

  /** Rain or snow: what falls is all over the page. */
  dense(weather: Weather): boolean { return this.rainCount > 0 || (weather.season === 'winter' && weather.rain > SNOWING); }

  /** Where everything falling is (x, y, reach in screen px), for the cells it needs. */
  marks(mark: (x: number, y: number, r: number) => void) {
    const zoom = this.flora.layout.zoom;
    for (let i = 0; i < MAX_FALLING; i++) if (this.fallingAlive[i]) mark(this.fallingX[i], this.fallingY[i], fallingReach(this.fallingSize[i]));
    for (let i = 0; i < MAX_DRIPS; i++) if (this.dripState[i]) mark(this.dripX[i], this.dripY[i], DRIP_REACH * zoom);
  }
}
