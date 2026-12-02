// Light and sky: where the stars are, the shooting star's schedule, the moon's
// place and phase, where the dapples of light fall, and where the key sunbeam
// is aimed. State only; paint/canvas/light.ts draws it.
//
// Units: screen px, seconds of forest time.

import { mulberry32 } from './math';
import type { Layout } from './layout';
import type { Weather } from './weather';

/** The stars and dapples are seeded, so they stay put across visits. */
const SKY_SEED = 4242;
const STAR_COUNT = 44;
/** Stars lie in the top share of the page. */
const STAR_BAND = 0.38;
/** A star's twinkle phase, a dapple's drift phase: up to this many s. */
const PHASE_RANGE = 10;
/** One dapple per this many px of width, plus EXTRA_DAPPLES. */
const PX_PER_DAPPLE = 140;
const EXTRA_DAPPLES = 4;
/** Dapples lie DAPPLE_FROM px up from the bottom, spread up DAPPLE_SPREAD more (times the zoom)... */
const DAPPLE_FROM = 4;
const DAPPLE_SPREAD = 60;
/** ...DAPPLE_MIN plus up to DAPPLE_RANGE px across (times the zoom). */
const DAPPLE_MIN = 26;
const DAPPLE_RANGE = 40;

/** There is a night sky once the night is this deep (1 - daylight). */
export const NIGHT_SKY = 0.03;
/** The first shooting star comes this many s in; then one every SHOOT_GAP_MIN plus up to SHOOT_GAP_SPREAD s. */
const FIRST_SHOOT = 20;
const SHOOT_GAP_MIN = 150;
const SHOOT_GAP_SPREAD = 300;
/** It crosses in this many s... */
export const SHOOT_SECONDS = 0.7;
/** ...somewhere across the middle SHOOT_ACROSS of the page (from SHOOT_FROM), SHOOT_TOP px plus up to SHOOT_DROP of the height down... */
const SHOOT_FROM = 0.1;
const SHOOT_ACROSS = 0.8;
const SHOOT_TOP = 10;
const SHOOT_DROP = 0.2;
/** ...its head travelling SHOOT_LENGTH px (times the zoom) times (SHOOT_RUN, SHOOT_FALL), its tail SHOOT_TAIL_X, SHOOT_TAIL_Y lengths behind. */
const SHOOT_LENGTH = 70;
const SHOOT_RUN = 1.6;
const SHOOT_FALL = 0.7;
const SHOOT_TAIL_X = 0.9;
const SHOOT_TAIL_Y = 0.4;
/** Cells round a star reach this far (px) up-left and STAR_CELL_FAR down-right of it; round the shooting star SHOOT_CELL. */
const STAR_CELL_NEAR = 1;
const STAR_CELL_FAR = 2.6;
const SHOOT_CELL = 2;

/** The moon's radius: MOON_RADIUS plus MOON_RADIUS_PER_ZOOM px per unit of zoom. */
const MOON_RADIUS = 9;
const MOON_RADIUS_PER_ZOOM = 6;
/** It hangs in the middle of a gutter, at least MOON_EDGE px clear of the page's edge... */
const MOON_EDGE = 8;
/** ...MOON_TOP px plus MOON_TOP_PER_ZOOM per unit of zoom down, dropping MOON_DIP px at the night's ends. */
const MOON_TOP = 34;
const MOON_TOP_PER_ZOOM = 26;
const MOON_DIP = 30;
/** Its glow reaches this many radii (plus MOON_GLOW_PAD px). */
export const MOON_GLOW_RADII = 4;
const MOON_GLOW_PAD = 2;
/** Rain hides this much of the moon and stars. */
const RAIN_HIDES_SKY = 0.9;
/** A lunar month, days: the phase follows the real calendar (roughly). */
const LUNAR_MONTH_DAYS = 29.53;
const MS_PER_DAY = 86400000;

export class Sky {
  starX: Float32Array;
  starY: Float32Array;
  /** offset in the twinkle */
  starPhase: Float32Array;
  dappleX: Float32Array;
  dappleY: Float32Array;
  dappleRadius: Float32Array;
  dapplePhase: Float32Array;
  /** the next shooting star's time, and the current (or last) one's start and where it begins */
  private shootAt = FIRST_SHOOT;
  shootStart = -10;
  private shootX = 0;
  private shootY = 0;
  /** where the key sunbeam should land (the hero copy), screen px, or NaN to let it wander */
  focusX = NaN;
  focusY = 0;

  constructor(private layout: Layout) {
    const rng = mulberry32(SKY_SEED);
    this.starX = new Float32Array(STAR_COUNT); this.starY = new Float32Array(STAR_COUNT); this.starPhase = new Float32Array(STAR_COUNT);
    for (let i = 0; i < STAR_COUNT; i++) {
      this.starX[i] = rng() * layout.W;
      this.starY[i] = rng() * layout.H * STAR_BAND;
      this.starPhase[i] = rng() * PHASE_RANGE;
    }
    const dapples = Math.floor(layout.W / PX_PER_DAPPLE) + EXTRA_DAPPLES;
    this.dappleX = new Float32Array(dapples); this.dappleY = new Float32Array(dapples);
    this.dappleRadius = new Float32Array(dapples); this.dapplePhase = new Float32Array(dapples);
    for (let i = 0; i < dapples; i++) {
      this.dappleX[i] = rng() * layout.W;
      this.dappleY[i] = layout.H - DAPPLE_FROM - rng() * DAPPLE_SPREAD * layout.zoom;
      this.dappleRadius[i] = (DAPPLE_MIN + rng() * DAPPLE_RANGE) * layout.zoom;
      this.dapplePhase[i] = rng() * PHASE_RANGE;
    }
  }

  /**
   * The night sky, once a frame: whether there is one, and the shooting
   * star's schedule (every few minutes, somewhere along the top of the page).
   */
  night(weather: Weather, t: number): boolean {
    if (1 - weather.daylight < NIGHT_SKY) return false;
    if (t > this.shootAt) {
      const layout = this.layout;
      this.shootAt = t + SHOOT_GAP_MIN + Math.random() * SHOOT_GAP_SPREAD;
      this.shootStart = t;
      this.shootX = layout.W * (SHOOT_FROM + Math.random() * SHOOT_ACROSS);
      this.shootY = SHOOT_TOP + Math.random() * layout.H * SHOOT_DROP;
    }
    return true;
  }

  /** How far through its flight the shooting star is (0-1), or NaN when there is none. */
  shootProgress(t: number): number {
    const p = (t - this.shootStart) / SHOOT_SECONDS;
    return p > 0 && p < 1 ? p : NaN;
  }

  /** The shooting star's line now (tail x, y, head x, y), or null. */
  shootingStar(t: number): [number, number, number, number] | null {
    const p = this.shootProgress(t);
    if (Number.isNaN(p)) return null;
    const len = SHOOT_LENGTH * this.layout.zoom;
    const x = this.shootX + p * len * SHOOT_RUN, y = this.shootY + p * len * SHOOT_FALL;
    return [x - len * SHOOT_TAIL_X, y - len * SHOOT_TAIL_Y, x, y];
  }

  /** Where the stars (and a shooting star) are, screen px boxes, for the cells they need. */
  marks(t: number, want: (x0: number, y0: number, x1: number, y1: number) => void) {
    for (let i = 0; i < this.starX.length; i++) {
      const x = this.starX[i], y = this.starY[i];
      want(x - STAR_CELL_NEAR, y - STAR_CELL_NEAR, x + STAR_CELL_FAR, y + STAR_CELL_FAR);
    }
    const s = this.shootingStar(t);
    if (s) want(s[0] - SHOOT_CELL, s[1] - SHOOT_CELL, s[2] + SHOOT_CELL, s[3] + SHOOT_CELL);
  }

  /** The moon's radius, screen px. */
  get moonRadius() { return MOON_RADIUS + MOON_RADIUS_PER_ZOOM * this.layout.zoom; }

  /**
   * The moon: in the left gutter through the first half of the night, the
   * right gutter in the second. Returns [x, y, reach, clearness], or null by
   * day.
   */
  moon(weather: Weather): [number, number, number, number] | null {
    const night = 1 - weather.daylight;
    if (night < NIGHT_SKY) return null;
    const { layout } = this;
    const left = weather.moonArc < 0.5;
    const r = this.moonRadius;
    const gutter = left ? layout.colL : layout.W - layout.colR;
    const x = left ? Math.max(gutter * 0.5, r + MOON_EDGE) : Math.min(layout.W - gutter * 0.5, layout.W - r - MOON_EDGE);
    const y = MOON_TOP + MOON_TOP_PER_ZOOM * layout.zoom + Math.abs(weather.moonArc - 0.5) * 2 * MOON_DIP;
    return [x, y, r * MOON_GLOW_RADII + MOON_GLOW_PAD, night * (1 - weather.rain * RAIN_HIDES_SKY)];
  }

  /** How much of the moon is in shadow now: 0 full, 1 new (from the real date). */
  moonShade(): number {
    const phase = (Date.now() / MS_PER_DAY / LUNAR_MONTH_DAYS) % 1;
    return Math.abs(phase - 0.5) * 2;
  }

  /** Aim the key beam at a point on the page (or NaN to let it wander). */
  focus(x: number, y: number) { this.focusX = x; this.focusY = y; }
}
