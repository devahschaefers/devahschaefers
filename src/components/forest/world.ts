// The world's clock, season, weather and wind. Everything here is derived
// from the real time so two tabs (or a return visit tomorrow) see the forest
// in the state it "really" is in. Overrides exist only for the dev hook and
// the ?forest= query (handy for screenshots).

import { clamp, hash1, lerp, noise1, smoothstep } from './rng';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type WeatherKind = 'clear' | 'breezy' | 'rain';

export interface Overrides {
  hour?: number;
  season?: Season;
  weather?: WeatherKind;
}

// Approximate sunrise / sunset per season (local hours). Close enough for
// Berkeley and for mood; nobody is navigating by these.
export const SUN: Record<Season, [number, number]> = {
  spring: [6.5, 19.5],
  summer: [5.9, 20.3],
  autumn: [6.9, 18.6],
  winter: [7.3, 17.1],
};

const RAIN_CHANCE: Record<Season, number> = {
  spring: 0.22,
  summer: 0.06,
  autumn: 0.16,
  winter: 0.24,
};

/** The weather for a moment: a new roll every 12 minutes of wall-clock time,
    so a visitor who stays a while sees it turn, and two pages (and the
    almanac's "today" line) agree. */
export function weatherAt(ms: number, season: Season): WeatherKind {
  const r = hash1(Math.floor(ms / (12 * 60 * 1000)) * 31 + 7);
  if (r < RAIN_CHANCE[season]) return 'rain';
  if (r < RAIN_CHANCE[season] + 0.3) return 'breezy';
  return 'clear';
}

/** The moon's age as a fraction of the synodic month: 0 new, 0.5 full.
    Counted from the new moon of 6 January 2000, 18:14 UTC. */
export function moonPhase(ms: number): number {
  const p = ((ms - 947182440000) / 86400000 / 29.530588853) % 1;
  return p < 0 ? p + 1 : p;
}

export function seasonOf(month: number): Season {
  if (month >= 2 && month <= 4) return 'spring';
  if (month >= 5 && month <= 7) return 'summer';
  if (month >= 8 && month <= 10) return 'autumn';
  return 'winter';
}

/**
 * Wind is a single global field: a slow base breeze plus gust events that
 * sweep across the page from left to right (the gust front travels, so the
 * left trees move first). Everything that moves in the forest asks
 * `wind.at(x, t)` rather than keeping its own oscillator, which is what makes
 * the whole scene feel like one weather system.
 */
export class Wind {
  base = 0.28;
  mult = 1;
  gustStart = -100;
  gustDur = 3;
  gustAmp = 1;
  nextGust = 3;
  /** px per second the gust front travels */
  speed = 520;

  update(t: number, mult: number) {
    this.mult = mult;
    if (t > this.nextGust) {
      this.gustStart = t;
      this.gustDur = 2.2 + Math.random() * 3.2;
      this.gustAmp = (0.5 + Math.random() * 1.3) * mult;
      this.nextGust = t + this.gustDur + (5 + Math.random() * 16) / mult;
    }
  }

  /** Wind push at horizontal position x; ~0.2 in a lull, ~2.5 in a gust. */
  at(x: number, t: number): number {
    const tau = t - this.gustStart - x / this.speed;
    let g = 0;
    if (tau > 0 && tau < this.gustDur) {
      const s = Math.sin((Math.PI * tau) / this.gustDur);
      g = this.gustAmp * s * s;
    }
    return this.base * this.mult + 0.22 * noise1(t * 0.45 + x * 0.0025) + g;
  }

  /**
   * Stir the air now: scrolling the page is moving through the clearing, so
   * the canopy sways and leaves let go in front of the reader. The front is
   * started part-way across so the whole page feels it at once.
   */
  stir(t: number, amp: number) {
    if (t - this.gustStart < 0.9 && this.gustAmp >= amp) return;
    this.gustStart = t - 0.7;
    this.gustDur = 1.5 + amp * 0.6;
    this.gustAmp = amp;
    this.nextGust = Math.max(this.nextGust, t + this.gustDur + 4);
  }

  /** The gust envelope alone (0..1-ish) — used to pace leaf fall. */
  gust(t: number): number {
    const tau = t - this.gustStart;
    if (tau <= 0 || tau >= this.gustDur) return 0;
    const s = Math.sin((Math.PI * tau) / this.gustDur);
    return s * s * this.gustAmp;
  }
}

export class World {
  hour = 12;
  season: Season = 'summer';
  /** 1 at full day, 0 at full night, smooth across twilight */
  daylight = 1;
  dawn = 0;
  dusk = 0;
  /** 0..1 position of the sun across its arc (undefined-ish at night) */
  sunX = 0.5;
  /** 0..1 position of the moon across the night */
  moonX = 0.5;

  weather: WeatherKind = 'clear';
  /** eased rain intensity 0..1 */
  rain = 0;
  /** how wet the ground is; rises fast in rain, dries slowly */
  wet = 0;
  mist = 0;
  wind = new Wind();
  overrides: Overrides = {};

  update(dt: number, t: number) {
    const now = new Date();
    const o = this.overrides;
    this.season = o.season ?? seasonOf(now.getMonth());
    this.hour = o.hour ?? now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;

    const [rise, set] = SUN[this.season];
    const h = this.hour;
    this.daylight = smoothstep(rise - 0.9, rise + 0.9, h) * (1 - smoothstep(set - 0.9, set + 0.9, h));
    this.dawn = Math.max(0, 1 - Math.abs(h - rise) / 1.3);
    this.dusk = Math.max(0, 1 - Math.abs(h - set) / 1.3);
    this.sunX = clamp((h - rise) / (set - rise), 0, 1);
    const nightLen = 24 - (set - rise);
    const sinceSet = h >= set ? h - set : h + 24 - set;
    this.moonX = clamp(sinceSet / nightLen, 0, 1);

    // Weather rolls a new state every 12 minutes of wall-clock time, so a
    // visitor who stays a while sees it turn, and two pages agree.
    const slot = Math.floor(Date.now() / (12 * 60 * 1000));
    this.weather = o.weather ?? weatherAt(Date.now(), this.season);

    const rainTarget = this.weather === 'rain' ? 0.55 + hash1(slot * 17 + 3) * 0.45 : 0;
    this.rain += (rainTarget - this.rain) * Math.min(1, dt * 0.12);
    if (this.rain > 0.05) this.wet = Math.min(1, this.wet + dt * 0.25);
    else this.wet = Math.max(0, this.wet - dt * 0.008);
    this.mist = clamp(this.dawn * 0.85 + this.wet * 0.25 * (1 - this.daylight * 0.6), 0, 1);

    const windMult = this.weather === 'breezy' ? 1.7 : this.weather === 'rain' ? 1.35 : 1;
    this.wind.update(t, windMult);
  }

  /** Sunbeam lean: morning light slants in from the left, afternoon from the right. */
  get sunLean(): number {
    return lerp(0.42, -0.42, this.sunX);
  }
}
