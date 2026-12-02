// Fireflies by night, wandering round a home in a gutter and drifting to the
// cursor (but not onto it); butterflies by day, flitting between flowers that
// are not there. State only; paint/canvas/creatures.ts draws them.
//
// Units: screen px, px/s, seconds.

import type { Layout } from './layout';
import { clamp, signedNoise } from './math';
import { NO_POINTER } from './owl';
import type { Weather } from './weather';

export const FIREFLY_COUNT = 18;
export const BUTTERFLY_COUNT = 3;
/** Fewer butterflies in autumn. */
const AUTUMN_BUTTERFLIES = 2;

/** Fireflies come out as daylight falls under FIREFLY_DUSK, fully by FIREFLY_DUSK - FIREFLY_FADE; butterflies above BUTTERFLY_DAWN, fully by + BUTTERFLY_FADE. Rain sends both in. */
const FIREFLY_DUSK = 0.45;
const FIREFLY_FADE = 0.35;
const BUTTERFLY_DAWN = 0.45;
const BUTTERFLY_FADE = 0.3;
/** Below this much they are not out at all. */
export const OUT = 0.01;

/** A gutter wider than FIREFLY_GUTTER px is home to fireflies, from FIREFLY_HOME_IN to that plus FIREFLY_HOME_SPREAD across it, FIREFLY_HOME_TOP plus up to FIREFLY_HOME_DEPTH of the page down. */
const FIREFLY_GUTTER = 60;
const FIREFLY_HOME_IN = 0.2;
const FIREFLY_HOME_SPREAD = 0.6;
const FIREFLY_HOME_TOP = 0.3;
const FIREFLY_HOME_DEPTH = 0.6;
/** With no gutter they live anywhere across, LOW_HOME_TOP plus up to LOW_HOME_DEPTH down. */
const LOW_HOME_TOP = 0.55;
const LOW_HOME_DEPTH = 0.4;
/** They start within START_SCATTER px of home; a phase up to PHASE_RANGE s. */
const START_SCATTER = 60;
const PHASE_RANGE = 10;
/** They wander WANDER px/s² (the noise at WANDER_RATE_X, WANDER_RATE_Y) and are pulled HOME_PULL per s per px back home. */
const WANDER = 60;
const WANDER_RATE_X = 0.7;
const WANDER_RATE_Y = 0.6;
const WANDER_Y_SEED = 50;
const HOME_PULL = 0.35;
/** The cursor draws them within CURSOR_REACH px (times the zoom), at up to CURSOR_PULL px/s²; inside CURSOR_PERSONAL px they back off at CURSOR_PUSH times that. */
const CURSOR_REACH = 240;
const CURSOR_PULL = 90;
const CURSOR_PERSONAL = 40;
const CURSOR_PUSH = -1.5;
/** Their speed keeps this much a frame (air drag). */
const DRAG = 0.985;
/** A firefly's glow reaches this far, px (times the zoom). */
export const FIREFLY_REACH = 13;

/** Butterflies aim for a gutter wider than BUTTERFLY_GUTTER px: the left LEFT_CHANCE of the time, the right up to RIGHT_CHANCE, else anywhere; staying GUTTER_EDGE px off the page's edge. */
const BUTTERFLY_GUTTER = 50;
const LEFT_CHANCE = 0.45;
const RIGHT_CHANCE = 0.9;
const GUTTER_EDGE = 10;
/** Their targets lie TARGET_TOP plus up to TARGET_DEPTH of the page down; a new one every NEW_TARGET plus up to NEW_TARGET_SPREAD s (the first within FIRST_TARGET). */
const TARGET_TOP = 0.35;
const TARGET_DEPTH = 0.55;
const NEW_TARGET = 3;
const NEW_TARGET_SPREAD = 5;
const FIRST_TARGET = 4;
/** They close on it at TARGET_EASE per s, wandering FLIT px/s sideways (at FLIT_RATE) and bobbing BOB px/s (at BOB_RATE). */
const TARGET_EASE = 0.9;
const FLIT = 30;
const FLIT_RATE = 1.3;
const BOB = 22;
const BOB_RATE = 7;
/** A butterfly is drawn at BUTTERFLY_SCALE of its master (times the zoom), whose wings span BUTTERFLY_HALF_SPAN units each side. */
export const BUTTERFLY_SCALE = 0.65;
const BUTTERFLY_HALF_SPAN = 32;

/** How far out the fireflies are, 0-1. */
export const fireflyNight = (weather: Weather) => clamp((FIREFLY_DUSK - weather.daylight) / FIREFLY_FADE, 0, 1) * (1 - weather.rain);
/** How far out the butterflies are, 0-1. */
export const butterflyDay = (weather: Weather) => clamp((weather.daylight - BUTTERFLY_DAWN) / BUTTERFLY_FADE, 0, 1) * (1 - weather.rain);

export class Fireflies {
  readonly x = new Float32Array(FIREFLY_COUNT);
  readonly y = new Float32Array(FIREFLY_COUNT);
  private vx = new Float32Array(FIREFLY_COUNT);
  private vy = new Float32Array(FIREFLY_COUNT);
  private homeX = new Float32Array(FIREFLY_COUNT);
  private homeY = new Float32Array(FIREFLY_COUNT);
  /** offset in the wander and the glow's pulse */
  readonly phase = new Float32Array(FIREFLY_COUNT);

  constructor(private layout: Layout) {
    const gutterL = layout.colL, gutterR = layout.W - layout.colR;
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      // Home in a gutter when there is one, else the lower third of the page
      let homeX: number, homeY: number;
      if (gutterL > FIREFLY_GUTTER || gutterR > FIREFLY_GUTTER) {
        const left = gutterL > FIREFLY_GUTTER && (gutterR <= FIREFLY_GUTTER || i % 2 === 0);
        homeX = left ? gutterL * (FIREFLY_HOME_IN + Math.random() * FIREFLY_HOME_SPREAD) : layout.W - gutterR * (FIREFLY_HOME_IN + Math.random() * FIREFLY_HOME_SPREAD);
        homeY = layout.H * (FIREFLY_HOME_TOP + Math.random() * FIREFLY_HOME_DEPTH);
      } else {
        homeX = Math.random() * layout.W;
        homeY = layout.H * (LOW_HOME_TOP + Math.random() * LOW_HOME_DEPTH);
      }
      this.homeX[i] = homeX; this.homeY[i] = homeY;
      this.x[i] = homeX + (Math.random() - 0.5) * START_SCATTER; this.y[i] = homeY + (Math.random() - 0.5) * START_SCATTER;
      this.phase[i] = Math.random() * PHASE_RANGE;
    }
  }

  update(dt: number, t: number, weather: Weather, pointerX: number, pointerY: number) {
    if (fireflyNight(weather) <= OUT) return;
    const zoom = this.layout.zoom, reach = CURSOR_REACH * zoom;
    const hasPointer = pointerX > NO_POINTER;
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      const phase = this.phase[i];
      let ax = signedNoise(t * WANDER_RATE_X + phase) * WANDER + (this.homeX[i] - this.x[i]) * HOME_PULL;
      let ay = signedNoise(t * WANDER_RATE_Y + phase + WANDER_Y_SEED) * WANDER + (this.homeY[i] - this.y[i]) * HOME_PULL;
      if (hasPointer) {
        const dx = pointerX - this.x[i], dy = pointerY - this.y[i];
        const d = Math.hypot(dx, dy);
        if (d < reach && d > 1) {
          const pull = (1 - d / reach) * CURSOR_PULL * (d > CURSOR_PERSONAL * zoom ? 1 : CURSOR_PUSH);
          ax += (dx / d) * pull; ay += (dy / d) * pull;
        }
      }
      this.vx[i] = (this.vx[i] + ax * dt) * DRAG;
      this.vy[i] = (this.vy[i] + ay * dt) * DRAG;
      this.x[i] += this.vx[i] * dt;
      this.y[i] += this.vy[i] * dt;
    }
  }

  /** Where the fireflies that show are (x, y, reach in screen px), for the cells they need. */
  marks(mark: (x: number, y: number, r: number) => void, weather: Weather) {
    const zoom = this.layout.zoom;
    if (fireflyNight(weather) <= OUT) return;
    for (let i = 0; i < FIREFLY_COUNT; i++) mark(this.x[i], this.y[i], FIREFLY_REACH * zoom);
  }
}

export class Butterflies {
  readonly x = new Float32Array(BUTTERFLY_COUNT);
  readonly y = new Float32Array(BUTTERFLY_COUNT);
  private targetX = new Float32Array(BUTTERFLY_COUNT);
  private targetY = new Float32Array(BUTTERFLY_COUNT);
  /** offset in the flight and the wingbeat */
  readonly phase = new Float32Array(BUTTERFLY_COUNT);
  private nextTarget = new Float32Array(BUTTERFLY_COUNT);

  constructor(private layout: Layout) {
    for (let i = 0; i < BUTTERFLY_COUNT; i++) {
      this.phase[i] = Math.random() * PHASE_RANGE;
      this.pickTarget(i);
      this.x[i] = this.targetX[i]; this.y[i] = this.targetY[i];
      this.nextTarget[i] = Math.random() * FIRST_TARGET;
    }
  }

  /** How many are out. */
  count(weather: Weather): number {
    return butterflyDay(weather) > OUT && weather.season !== 'winter' ? (weather.season === 'autumn' ? AUTUMN_BUTTERFLIES : BUTTERFLY_COUNT) : 0;
  }

  /** Half a butterfly's span, screen px. */
  get reach() { return BUTTERFLY_HALF_SPAN * BUTTERFLY_SCALE * this.layout.zoom; }

  private pickTarget(i: number) {
    const layout = this.layout;
    const gutterL = layout.colL, gutterR = layout.W - layout.colR;
    let x: number;
    const pick = Math.random();
    if (gutterL > BUTTERFLY_GUTTER && pick < LEFT_CHANCE) x = GUTTER_EDGE + Math.random() * (gutterL - GUTTER_EDGE);
    else if (gutterR > BUTTERFLY_GUTTER && pick < RIGHT_CHANCE) x = layout.W - gutterR + Math.random() * (gutterR - GUTTER_EDGE);
    else x = Math.random() * layout.W;
    this.targetX[i] = x;
    this.targetY[i] = layout.H * (TARGET_TOP + Math.random() * TARGET_DEPTH);
  }

  update(dt: number, t: number, weather: Weather) {
    if (!(butterflyDay(weather) > OUT && weather.season !== 'winter')) return;
    for (let i = 0; i < BUTTERFLY_COUNT; i++) {
      if (t > this.nextTarget[i]) { this.pickTarget(i); this.nextTarget[i] = t + NEW_TARGET + Math.random() * NEW_TARGET_SPREAD; }
      const ease = Math.min(1, dt * TARGET_EASE);
      this.x[i] += (this.targetX[i] - this.x[i]) * ease + signedNoise(t * FLIT_RATE + this.phase[i]) * FLIT * dt;
      this.y[i] += (this.targetY[i] - this.y[i]) * ease + Math.sin(t * BOB_RATE + this.phase[i]) * BOB * dt;
    }
  }
}
