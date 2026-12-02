// Wind is one global field: a slow base breeze plus gust events that sweep
// across the page from left to right (the gust front travels, so the left
// trees move first). Everything that moves in the forest asks `at(x, t)`
// rather than keeping its own oscillator, which is what makes the whole scene
// feel like one weather system.
//
// Units: push is unitless (about 0.2 in a lull, 2.5 in a gust); times are
// seconds of forest time; x is screen px.

import { valueNoise } from './math';

/** Push of the steady breeze, before the weather's multiplier. */
const BASE_BREEZE = 0.28;
/** Push of the slow wobble on top of it, and how fast it wanders in time (per s) and across the page (per px). */
const WOBBLE = 0.22;
const WOBBLE_PER_SECOND = 0.45;
const WOBBLE_PER_PX = 0.0025;
/** Screen px per second the gust front travels across the page. */
const GUST_FRONT_SPEED = 520;
/** A gust lasts GUST_MIN_S plus up to GUST_SPREAD_S seconds... */
const GUST_MIN_S = 2.2;
const GUST_SPREAD_S = 3.2;
/** ...peaks at GUST_MIN_PUSH plus up to GUST_SPREAD_PUSH (times the weather's multiplier)... */
const GUST_MIN_PUSH = 0.5;
const GUST_SPREAD_PUSH = 1.3;
/** ...and the next comes LULL_MIN_S plus up to LULL_SPREAD_S seconds after it ends (divided by the multiplier). */
const LULL_MIN_S = 5;
const LULL_SPREAD_S = 16;
/** A first gust this many seconds in. */
const FIRST_GUST_S = 3;
/** A stir (scrolling) is a gust whose front started this many s ago, so the whole page feels it at once... */
const STIR_HEAD_START_S = 0.7;
/** ...that does not restart one this fresh (s) and at least as strong... */
const STIR_FRESH_S = 0.9;
/** ...lasting STIR_MIN_S plus STIR_S_PER_PUSH per unit of push, and keeping the next gust at least STIR_LULL_S after it. */
const STIR_MIN_S = 1.5;
const STIR_S_PER_PUSH = 0.6;
const STIR_LULL_S = 4;

export class Wind {
  /** the weather's multiplier on the breeze (breezy, rain) */
  strength = 1;
  /** the current (or last) gust: when it started (s), how long it lasts (s), its peak push */
  gustStart = -100;
  gustLength = 3;
  gustPeak = 1;
  /** when the next gust starts (s) */
  nextGust = FIRST_GUST_S;

  update(t: number, strength: number) {
    this.strength = strength;
    if (t > this.nextGust) {
      this.gustStart = t;
      this.gustLength = GUST_MIN_S + Math.random() * GUST_SPREAD_S;
      this.gustPeak = (GUST_MIN_PUSH + Math.random() * GUST_SPREAD_PUSH) * strength;
      this.nextGust = t + this.gustLength + (LULL_MIN_S + Math.random() * LULL_SPREAD_S) / strength;
    }
  }

  /** Wind push at horizontal position x (screen px) at time t (s). */
  at(x: number, t: number): number {
    const sinceFront = t - this.gustStart - x / GUST_FRONT_SPEED;
    let gust = 0;
    if (sinceFront > 0 && sinceFront < this.gustLength) {
      const s = Math.sin((Math.PI * sinceFront) / this.gustLength);
      gust = this.gustPeak * s * s;
    }
    return BASE_BREEZE * this.strength + WOBBLE * valueNoise(t * WOBBLE_PER_SECOND + x * WOBBLE_PER_PX) + gust;
  }

  /**
   * Stir the air now: scrolling the page is moving through the clearing, so
   * the canopy sways and leaves let go in front of the reader. The front is
   * started part-way across so the whole page feels it at once.
   */
  stir(t: number, push: number) {
    if (t - this.gustStart < STIR_FRESH_S && this.gustPeak >= push) return;
    this.gustStart = t - STIR_HEAD_START_S;
    this.gustLength = STIR_MIN_S + push * STIR_S_PER_PUSH;
    this.gustPeak = push;
    this.nextGust = Math.max(this.nextGust, t + this.gustLength + STIR_LULL_S);
  }

  /** The gust's envelope alone (0 to its peak), wherever its front is: paces the leaf fall. */
  gust(t: number): number {
    const since = t - this.gustStart;
    if (since <= 0 || since >= this.gustLength) return 0;
    const s = Math.sin((Math.PI * since) / this.gustLength);
    return s * s * this.gustPeak;
  }
}
