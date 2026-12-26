// SKETCH. A torn edge: the sheet's outline in ink, and a hair inside it the line
// where its printed face stops, with the paper's lighter core between them.
import { mulberry32 } from '../../forest/world/math';

/** Points along a tear lie this far apart, px. It wanders by this much, jitters by this much, and now and then takes a bite. */
const STEP = 7, WANDER = 2.6, JITTER = 1.1, BITE = 4;
/** How wide the core shows: at least, and how much more, px. */
const CORE = { least: 1.2, more: 2.6 };
/** The waves it wanders in are whole over its length, so that it can repeat. */
const WAVES = [1, 2, 3, 5, 9, 14];

export interface Tear { outer: [along: number, inwards: number][]; inner: [along: number, inwards: number][] }
export function tear(long: number, seed: number): Tear {
  const rng = mulberry32(seed), count = Math.round(long / STEP), waves = WAVES.map((n) => ({ n, high: WANDER / n ** 0.5, start: rng() * Math.PI * 2 }));
  const depth = 2 * WANDER, outer: Tear['outer'] = [], inner: Tear['inner'] = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count, ends = i % count === 0 ? 0 : 1, bite = rng() < 0.06 ? BITE * rng() : 0;
    const inwards = depth + waves.reduce((sum, { n, high, start }) => sum + high * Math.sin(n * t * Math.PI * 2 + start), 0) + ends * ((rng() - 0.5) * 2 * JITTER + bite);
    outer.push([t * long, inwards]); inner.push([t * long, inwards + CORE.least + (ends ? rng() ** 2 * CORE.more : 0)]);
  }
  return { outer, inner };
}
