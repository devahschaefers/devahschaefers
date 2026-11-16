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

// Typical sunrise / sunset per season (local hours), for a season forced by
// the ?forest= override. Otherwise the day's own times (sunTimes) are used.
const SUN: Record<Season, [number, number]> = {
  spring: [6.5, 19.5],
  summer: [5.9, 20.3],
  autumn: [6.9, 18.6],
  winter: [7.3, 17.1],
};

// Berkeley, where the almanac is kept.
const LAT = 37.87, LON = -122.27;
let sunMemo: { key: number; v: [number, number] } = { key: -1, v: SUN.autumn };

/**
 * Today's sunrise and sunset in local clock hours: the solar declination
 * and equation of time for the date (NOAA's short series, within a couple
 * of minutes at mid latitudes) at Berkeley's latitude. The longitude is
 * Berkeley's for a visitor on Pacific time and otherwise the middle of the
 * visitor's own zone, so the times read right on any clock, daylight saving
 * included. Worked out once a day.
 */
export function sunTimes(d: Date): [number, number] {
  const key = d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate();
  if (key === sunMemo.key) return sunMemo.v;
  const y = d.getFullYear();
  const noon = new Date(y, d.getMonth(), d.getDate(), 12);
  const doy = Math.round((noon.getTime() - new Date(y, 0, 1, 12).getTime()) / 86400000) + 1;
  const g = ((2 * Math.PI) / 365) * (doy - 0.5);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g)
    + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const lat = (LAT * Math.PI) / 180;
  const cosH = Math.cos((90.833 * Math.PI) / 180) / (Math.cos(lat) * Math.cos(decl)) - Math.tan(lat) * Math.tan(decl);
  const ha = (Math.acos(clamp(cosH, -1, 1)) * 180) / Math.PI;
  // minutes east of UTC on this date, and in the zone's standard time
  const tz = -noon.getTimezoneOffset();
  const std = Math.min(-new Date(y, 0, 1).getTimezoneOffset(), -new Date(y, 6, 1).getTimezoneOffset());
  let pacific = false;
  try { pacific = Intl.DateTimeFormat().resolvedOptions().timeZone === 'America/Los_Angeles'; } catch { /* no Intl: use the zone's middle */ }
  const lon = pacific ? LON : std / 4;
  const solarNoon = 720 - 4 * lon - eqt + tz;
  const v: [number, number] = [(solarNoon - 4 * ha) / 60, (solarNoon + 4 * ha) / 60];
  sunMemo = { key, v };
  return v;
}

/** Sunrise and sunset for the scene and the almanac: the day's own, or the
    season's typical ones when the season is forced. */
export function sunFor(d: Date, forced?: Season): [number, number] {
  return forced ? SUN[forced] : sunTimes(d);
}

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

    const [rise, set] = sunFor(now, o.season);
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
