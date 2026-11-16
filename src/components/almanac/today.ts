// The almanac's "today": the same clock, season, weather and moon the forest
// scene runs on (forest/world.ts), worked out on the page so the copy can
// print them. The masthead's today line, the sky figure and the dial's
// shadow are all filled from here; `?forest=hour:13,season:winter,weather:rain`
// overrides it the way it overrides the scene.
import { moonPhase, seasonOf, sunFor, weatherAt, type Season, type WeatherKind } from '../forest/world';

export interface Today {
  now: Date;
  hour: number;
  season: Season;
  weather: WeatherKind;
  /** 0 new, 0.5 full */
  phase: number;
  rise: number;
  set: number;
  night: boolean;
  /** 0..1 along the sun's arc by day, the moon's by night */
  sky: number;
}

function overrides(): { hour?: number; season?: Season; weather?: WeatherKind } {
  const o: { hour?: number; season?: Season; weather?: WeatherKind } = {};
  const q = new URLSearchParams(location.search).get('forest');
  if (!q) return o;
  for (const part of q.split(',')) {
    const [k, v] = part.split(':');
    if (k === 'hour' && Number.isFinite(Number(v))) o.hour = Number(v);
    else if (k === 'season') o.season = v as Season;
    else if (k === 'weather') o.weather = v as WeatherKind;
  }
  return o;
}

export function today(): Today {
  const now = new Date();
  const o = overrides();
  const season = o.season ?? seasonOf(now.getMonth());
  const hour = o.hour ?? now.getHours() + now.getMinutes() / 60;
  const [rise, set] = sunFor(now, o.season);
  const night = hour < rise || hour >= set;
  const nightLen = 24 - (set - rise);
  const sinceSet = hour >= set ? hour - set : hour + 24 - set;
  return {
    now, hour, season, rise, set, night,
    weather: o.weather ?? weatherAt(now.getTime(), season),
    phase: moonPhase(now.getTime()),
    sky: night ? Math.min(1, sinceSet / nightLen) : (hour - rise) / (set - rise),
  };
}

export const clock = (h: number) => {
  const m = Math.round(h * 60);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
};

export function moonName(p: number): string {
  if (p < 0.03 || p > 0.97) return 'New moon';
  if (p < 0.22) return 'Waxing crescent';
  if (p < 0.28) return 'First quarter';
  if (p < 0.47) return 'Waxing gibbous';
  if (p < 0.53) return 'Full moon';
  if (p < 0.72) return 'Waning gibbous';
  if (p < 0.78) return 'Last quarter';
  return 'Waning crescent';
}

/** The lit part of a moon of radius r about 0,0 (northern-hemisphere view:
    waxing lights the right limb). */
export function moonLit(p: number, r: number): string {
  const c = Math.cos(p * 2 * Math.PI);
  const rx = Math.max(0.01, Math.abs(c) * r).toFixed(2);
  const waxing = p < 0.5;
  const outer = waxing ? 1 : 0;
  // the terminator bows toward the lit limb for a crescent, away for a gibbous
  const term = c > 0 ? (waxing ? 0 : 1) : (waxing ? 1 : 0);
  return `M0 ${-r} A${r} ${r} 0 0 ${outer} 0 ${r} A${rx} ${r} 0 0 ${term} 0 ${-r}Z`;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEATHER: Record<WeatherKind, string> = { clear: 'Clear', breezy: 'Breezy', rain: 'Rain' };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Annular sector of the dial's hour ring (noon at the top, 24 hours round). */
function hourArc(from: number, to: number, r0: number, r1: number): string {
  const pt = (h: number, r: number) => {
    const a = ((h - 12) / 24) * 2 * Math.PI;
    return `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
  };
  const big = to - from > 12 ? 1 : 0;
  return `M${pt(from, r1)} A${r1} ${r1} 0 ${big} 1 ${pt(to, r1)} L${pt(to, r0)} A${r0} ${r0} 0 ${big} 0 ${pt(from, r0)}Z`;
}

/** Write today into every element that prints it. Safe to call often. */
export function printToday() {
  const t = today();
  const root = document.documentElement;
  root.classList.toggle('is-night', t.night);
  root.style.setProperty('--dial-hand', `${(((t.hour - 12) / 24) * 360).toFixed(1)}deg`);
  root.style.setProperty('--dial-arc', `${((t.hour / 24 - 0.5) * 68).toFixed(1)}deg`);
  root.style.setProperty('--sky', `${((t.sky - 0.5) * 180).toFixed(1)}deg`);

  const text: Record<string, string> = {
    weekday: WEEKDAYS[t.now.getDay()],
    date: `${t.now.getDate()} ${MONTHS[t.now.getMonth()]} ${t.now.getFullYear()}`,
    short: `${WEEKDAYS[t.now.getDay()].slice(0, 3)} ${t.now.getDate()} ${MONTHS[t.now.getMonth()].slice(0, 3)} ${t.now.getFullYear()}`,
    season: cap(t.season),
    weather: WEATHER[t.weather],
    moon: moonName(t.phase),
    rise: clock(t.rise),
    set: clock(t.set),
    // the sky figure runs sunrise to sunset by day, sunset to sunrise by night
    from: clock(t.night ? t.set : t.rise),
    to: clock(t.night ? t.rise : t.set),
    span: t.night ? 'tonight' : 'today',
    fromLabel: t.night ? 'sunset' : 'sunrise',
    toLabel: t.night ? 'sunrise' : 'sunset',
  };
  for (const el of document.querySelectorAll<HTMLElement>('[data-today]')) {
    const v = text[el.dataset.today ?? ''];
    if (v !== undefined && el.textContent !== v) el.textContent = v;
  }
  const lit = moonLit(t.phase, 6);
  for (const el of document.querySelectorAll('[data-moon-lit]')) el.setAttribute('d', lit);
  for (const el of document.querySelectorAll('[data-dial-night]')) el.setAttribute('d', hourArc(t.set, t.rise + 24, 88, 100));
  for (const el of document.querySelectorAll('[data-today-root]')) el.classList.add('is-set');
}
