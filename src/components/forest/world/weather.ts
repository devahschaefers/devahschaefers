// The world's clock, season and weather. Everything here follows the real
// time, so two tabs (or a return visit tomorrow) see the forest in the state
// it "really" is in. Overrides exist only for the dev hooks and the ?forest=
// query (handy for screenshots).

import { clamp, hashToUnit, lerp, smoothstep } from './math';
import { Wind } from './wind';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type WeatherKind = 'clear' | 'breezy' | 'rain';

export interface Overrides {
  hour?: number;
  season?: Season;
  weather?: WeatherKind;
}

/** Approximate sunrise and sunset per season, local hours. Close enough for Berkeley and for mood. */
const SUN: Record<Season, [number, number]> = {
  spring: [6.5, 19.5],
  summer: [5.9, 20.3],
  autumn: [6.9, 18.6],
  winter: [7.3, 17.1],
};

/** Chance that a weather slot is rainy, per season (0-1). */
const RAIN_CHANCE: Record<Season, number> = {
  spring: 0.22,
  summer: 0.06,
  autumn: 0.16,
  winter: 0.24,
};
/** Chance, past the rain, that a slot is breezy. */
const BREEZY_CHANCE = 0.3;
/** Wall-clock minutes a weather slot lasts: a visitor who stays sees it turn, and two pages agree. */
const WEATHER_SLOT_MINUTES = 12;

/** Hours either side of sunrise and sunset over which daylight fades. */
const TWILIGHT_HALF_HOURS = 0.9;
/** Hours either side of sunrise (sunset) over which dawn (dusk) is felt. */
const DAWN_HOURS = 1.3;

/** Rain in a rainy slot: RAIN_MIN plus up to RAIN_SPREAD (0-1)... */
const RAIN_MIN = 0.55;
const RAIN_SPREAD = 0.45;
/** ...eased in and out at this rate (per s). */
const RAIN_EASE_PER_S = 0.12;
/** Rain past RAIN_WETS wets the ground at WET_PER_S per s; it dries at DRY_PER_S. */
const RAIN_WETS = 0.05;
const WET_PER_S = 0.25;
const DRY_PER_S = 0.008;
/** Mist: this much of the dawn, plus this much of the wet ground (less by day). */
const MIST_FROM_DAWN = 0.85;
const MIST_FROM_WET = 0.25;
const MIST_DAY_BURN = 0.6;
/** The wind's strength in each weather (times the base breeze and gusts). */
const WIND_STRENGTH: Record<WeatherKind, number> = { clear: 1, breezy: 1.7, rain: 1.35 };
/** Sunbeam lean (radians) in the morning; the afternoon leans the other way. */
const SUN_LEAN = 0.42;

export function seasonOf(month: number): Season {
  if (month >= 2 && month <= 4) return 'spring';
  if (month >= 5 && month <= 7) return 'summer';
  if (month >= 8 && month <= 10) return 'autumn';
  return 'winter';
}

export class Weather {
  hour = 12;
  season: Season = 'summer';
  /** 1 at full day, 0 at full night, smooth across twilight */
  daylight = 1;
  /** 0-1, peaking at sunrise and sunset */
  dawn = 0;
  dusk = 0;
  /** how far the sun is across its arc today, 0-1 */
  sunArc = 0.5;
  /** how far the moon is across the night, 0-1 */
  moonArc = 0.5;

  kind: WeatherKind = 'clear';
  /** eased rain intensity 0-1 */
  rain = 0;
  /** how wet the ground is, 0-1; rises fast in rain, dries slowly */
  wet = 0;
  /** low mist, 0-1 */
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
    this.daylight = smoothstep(rise - TWILIGHT_HALF_HOURS, rise + TWILIGHT_HALF_HOURS, h)
      * (1 - smoothstep(set - TWILIGHT_HALF_HOURS, set + TWILIGHT_HALF_HOURS, h));
    this.dawn = Math.max(0, 1 - Math.abs(h - rise) / DAWN_HOURS);
    this.dusk = Math.max(0, 1 - Math.abs(h - set) / DAWN_HOURS);
    this.sunArc = clamp((h - rise) / (set - rise), 0, 1);
    const nightLength = 24 - (set - rise);
    const sinceSet = h >= set ? h - set : h + 24 - set;
    this.moonArc = clamp(sinceSet / nightLength, 0, 1);

    const slot = Math.floor(Date.now() / (WEATHER_SLOT_MINUTES * 60 * 1000));
    const roll = hashToUnit(slot * 31 + 7);
    let kind: WeatherKind = 'clear';
    if (roll < RAIN_CHANCE[this.season]) kind = 'rain';
    else if (roll < RAIN_CHANCE[this.season] + BREEZY_CHANCE) kind = 'breezy';
    this.kind = o.weather ?? kind;

    const rainTarget = this.kind === 'rain' ? RAIN_MIN + hashToUnit(slot * 17 + 3) * RAIN_SPREAD : 0;
    this.rain += (rainTarget - this.rain) * Math.min(1, dt * RAIN_EASE_PER_S);
    if (this.rain > RAIN_WETS) this.wet = Math.min(1, this.wet + dt * WET_PER_S);
    else this.wet = Math.max(0, this.wet - dt * DRY_PER_S);
    this.mist = clamp(this.dawn * MIST_FROM_DAWN + this.wet * MIST_FROM_WET * (1 - this.daylight * MIST_DAY_BURN), 0, 1);

    this.wind.update(t, WIND_STRENGTH[this.kind]);
  }

  /** Sunbeam lean, radians: morning light slants in from the left, afternoon from the right. */
  get sunLean(): number {
    return lerp(SUN_LEAN, -SUN_LEAN, this.sunArc);
  }
}
