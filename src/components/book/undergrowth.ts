// Grass and ferns seen from close by, as SVG path data. From across the
// clearing they are the masters of the forest (paint/canvas/ground.ts); down
// here on the ground a tuft is blades with a fold along the middle, and a
// fern is fronds with every leaflet lobed.
//
// Units: CSS px of the page. Angles are from straight up, to the right.

import { mulberry32 } from '../forest/world/math';
import type { Point } from '../ink/pen';

/** Outlines are filled with the night and hide what is behind; veins lie on them; the violet is the forest's accent. Back to front, one entry per plant part. */
export interface Growth { cls: string; d: string }

type Rng = () => number;
const tenth = (n: number) => String(Math.round(n * 10) / 10);
const xy = ([x, y]: Point) => `${tenth(x)} ${tenth(y)}`;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const spread = (rng: Rng, amount: number) => (rng() - 0.5) * 2 * amount;

/** A point `t` along the curve from a over the control point b to c, and which way it goes there. */
function onCurve(a: Point, b: Point, c: Point, t: number): { at: Point; angle: number } {
  const p = (i: 0 | 1) => mix(mix(a[i], b[i], t), mix(b[i], c[i], t), t), slope = (i: 0 | 1) => mix(b[i] - a[i], c[i] - b[i], t);
  return { at: [p(0), p(1)], angle: Math.atan2(slope(1), slope(0)) };
}

// ── Grass ──────────────────────────────────────────────────────────────────

const BLADES = { least: 5, more: 4 };
/** Blades stand across this share of the tuft's height, lean out by up to this, and are this share of their length wide at the foot. */
const TUFT_FOOT = 0.17;
const BLADE_LEAN = 0.62;
const BLADE_WIDTH = 0.042;
/** This many blades have bent over under their own weight. */
const BENT_SHARE = 0.18;

function blade(rng: Rng, x: number, y: number, long: number, lean: number): Growth[] {
  const half = long * BLADE_WIDTH * (0.8 + rng() * 0.45), bent = rng() < BENT_SHARE ? 1 : 0, way = Math.sign(lean) || 1;
  const tip: Point = [x + Math.sin(lean) * long + bent * way * long * 0.24, y - Math.cos(lean) * long * (bent ? 0.72 : 1)];
  const over: Point = [x + Math.sin(lean) * long * (bent ? 0.45 : 0.26), y - long * (bent ? 0.98 : 0.6)];
  const outline = `M${xy([x - half, y])}Q${xy([over[0] - half * 0.85, over[1]])} ${xy(tip)}Q${xy([over[0] + half * 0.95, over[1] + half * 0.5])} ${xy([x + half, y])}`;
  const from = onCurve([x, y], over, tip, 0.12 + rng() * 0.1).at, to = onCurve([x, y], over, tip, 0.62 + rng() * 0.2).at, mid = onCurve([x, y], over, tip, 0.4).at;
  return [{ cls: 'blade', d: outline }, { cls: 'vein', d: `M${xy(from)}Q${xy(mid)} ${xy(to)}` }];
}

export function tuft(rng: Rng, x: number, y: number, high: number): Growth[] {
  const count = BLADES.least + Math.floor(rng() * BLADES.more), out: { far: number; marks: Growth[] }[] = [];
  for (let i = 0; i < count; i++) {
    const place = count > 1 ? (i / (count - 1)) * 2 - 1 : 0, lean = place * BLADE_LEAN + spread(rng, 0.13);
    const long = high * (1 - Math.abs(place) * 0.42) * (0.72 + rng() * 0.36);
    out.push({ far: rng(), marks: blade(rng, x + place * high * TUFT_FOOT + spread(rng, high * 0.02), y, long, lean) });
  }
  return out.sort((a, b) => a.far - b.far).flatMap(({ marks }) => marks);
}

// ── Ferns ──────────────────────────────────────────────────────────────────

/** Leaflets up either side of a frond; the longest is this share of the frond; they point this far forward along it (radians from square). */
const LEAFLETS = 13;
const LEAFLET_LONG = 0.25;
const LEAFLET_FORWARD = 0.42;
const LEAFLET_WIDE = 0.19;
const LOBES = 5;

/** A lobed leaflet from `foot`, pointing along `angle`. */
function leaflet(foot: Point, angle: number, long: number, side: number): Growth[] {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const put = (along: number, off: number): Point => {
    // It droops a little towards its tip.
    const drop = side * 0.1 * along * along * long;
    return [foot[0] + (along * long) * cos - (off * long + drop) * sin, foot[1] + (along * long) * sin + (off * long + drop) * cos];
  };
  const wide = (along: number) => LEAFLET_WIDE / 2 * Math.sin(Math.PI * Math.min(1, along * 0.86 + 0.2)) ** 0.8;
  const edge = (way: number) => {
    let d = '';
    for (let i = 0; i < LOBES; i++) {
      const from = way > 0 ? i / LOBES : 1 - i / LOBES, to = way > 0 ? (i + 1) / LOBES : 1 - (i + 1) / LOBES, middle = (from + to) / 2;
      const notch = to >= 0.999 || to <= 0.001 ? 0 : wide(to) * 0.62;
      d += `Q${xy(put(middle + 0.07, way * wide(middle) * 1.5))} ${xy(put(to, way * notch))}`;
    }
    return d;
  };
  return [{ cls: 'frond', d: `M${xy(put(0, 0))}${edge(1)}${edge(-1)}Z` }, { cls: 'vein', d: `M${xy(put(0.04, 0))}L${xy(put(0.86, 0))}` }];
}

/** The young tip of a frond, still rolled up, going on from `at` along `angle` and rolling to `side`. */
function coil(at: Point, angle: number, size: number, side: number): string {
  let d = `M${xy(at)}`, [x, y] = at, heading = angle, step = size * 0.42;
  for (let i = 0; i < 15; i++) {
    x += Math.cos(heading) * step; y += Math.sin(heading) * step;
    d += `L${xy([x, y])}`;
    heading += side * 0.52; step *= 0.885;
  }
  return d;
}

/** One frond: it rises from the foot and arches over to `lean`. */
export function frond(rng: Rng, foot: Point, long: number, lean: number, young = false): Growth[] {
  const side = Math.sign(lean) || 1;
  const tip: Point = [foot[0] + Math.sin(lean) * long, foot[1] - Math.cos(lean) * long], over: Point = [foot[0] + Math.sin(lean) * long * 0.22, foot[1] - long * 0.72];
  const out: Growth[] = [], end = young ? 0.86 : 1;
  // From the tip down, so that each leaflet lies over the one above it.
  for (let i = LEAFLETS - 1; i >= 0; i--) {
    const t = 0.16 + (0.82 * i) / LEAFLETS, { at, angle } = onCurve(foot, over, tip, t * end), share = Math.sin(Math.PI * (0.16 + 0.84 * (i / LEAFLETS)) ** 0.75) ** 0.8;
    for (const way of [-1, 1]) {
      const reach = long * LEAFLET_LONG * Math.max(0.14, share) * (0.9 + rng() * 0.2);
      out.push(...leaflet(at, angle + way * (Math.PI / 2 - LEAFLET_FORWARD - t * 0.35 + spread(rng, 0.07)), reach, way));
    }
  }
  const last = onCurve(foot, over, tip, end);
  out.push({ cls: 'stem', d: `M${xy(foot)}Q${xy([mix(foot[0], over[0], end), mix(foot[1], over[1], end)])} ${xy(last.at)}` });
  if (young) out.push({ cls: 'violet', d: coil(last.at, last.angle, long * 0.055, side) });
  return out;
}

export interface FrondSpec { lean: number; long: number; young?: boolean }
/** A fern: its fronds, back to front, out of one crown. */
export function fern(seed: number, x: number, y: number, fronds: readonly FrondSpec[]): Growth[] {
  const rng = mulberry32(seed);
  return fronds.flatMap(({ lean, long, young }) => frond(rng, [x + spread(rng, 7), y], long, lean, young));
}

/** Marks as SVG, neighbours of one kind in one path where nothing lies between them. */
export function growthSvg(growth: readonly Growth[]): string {
  return growth.map(({ cls, d }) => `<path class="${cls}" d="${d}"/>`).join('');
}
