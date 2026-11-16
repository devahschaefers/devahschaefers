// Build-time pen work for the far sheets: torn paper slips and the little
// boards nailed above them. Everything is generated once from a seed (the
// sheet's key), so each one is cut a little differently and stays the same
// across builds. Paths live in stretchable boxes with non-scaling strokes.

export function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);
const f = (n: number) => Math.round(n * 100) / 100;

/**
 * A torn slip in a 100 x 100 box: ragged top and bottom, sides that wander a
 * pen-width off true. Returns the closed outline and the two pin marks.
 */
export function slip(key: string, opts: { runs?: number; tear?: number } = {}) {
  const r = mulberry(hash(key));
  const n = opts.runs ?? 16;
  const amp = opts.tear ?? 3.2;
  const top: [number, number][] = [], bot: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const inner = i > 0 && i < n;
    const x = inner ? 2 + (i / n) * 96 + (r() - 0.5) * (96 / n) * 0.6 : i === 0 ? 2 : 98;
    let y = 4 + (r() - 0.5) * amp;
    if (inner && r() < 0.16) y += (r() < 0.5 ? 1 : -1) * amp * 0.8;
    top.push([f(x), f(y)]);
    let yb = 96 + (r() - 0.5) * amp;
    if (inner && r() < 0.16) yb += (r() < 0.5 ? 1 : -1) * amp * 0.8;
    bot.push([f(x), f(yb)]);
  }
  const side = (x: number, from: number, to: number) => {
    const pts: string[] = [];
    for (let i = 1; i < 4; i++) {
      const y = from + ((to - from) * i) / 4;
      pts.push(`L${f(x + (r() - 0.5) * 1.3)} ${f(y)}`);
    }
    return pts.join(' ');
  };
  const d = `M${top.map((p) => p.join(' ')).join(' L')} ${side(98, top[n][1], bot[n][1])} L${[...bot].reverse().map((p) => p.join(' ')).join(' L')} ${side(2, bot[0][1], top[0][1])}Z`;
  return { d };
}

/** A hand-cut plank in a 100 x 20 box with two broken grain lines and two nails. */
export function plank(key: string) {
  const r = mulberry(hash('plank' + key));
  const j = (a = 1) => (r() - 0.5) * a;
  const d = `M1 ${f(1.6 + j())} Q50 ${f(0.6 + j(0.8))} 99 ${f(1.4 + j())} L${f(99.4 + j(0.5))} ${f(18.4 + j())} Q50 ${f(19.5 + j(0.8))} ${f(0.8 + j(0.5))} ${f(18.6 + j())}Z`;
  const g1 = 6.2 + j(1.5), g2 = 13.6 + j(1.5);
  const grain = `M9 ${f(g1)} Q30 ${f(g1 + j(1.6))} 46 ${f(g1 + 0.4)} M54 ${f(g1 + 0.3)} L90 ${f(g1 - 0.3)} M14 ${f(g2)} L38 ${f(g2 + 0.4)} M45 ${f(g2 + 0.2)} Q70 ${f(g2 + j(1.6))} 88 ${f(g2 - 0.2)}`;
  return { d, grain };
}

/** A few pen scratches standing in for writing too far off to read (the 404). */
export function scribble(key: string) {
  const r = mulberry(hash('scribble' + key));
  let d = `M8 ${f(11 + (r() - 0.5) * 2)}`;
  for (let x = 14; x <= 92; x += 6) d += ` Q${f(x - 3)} ${f(10 + (r() - 0.5) * 9)} ${x} ${f(10.5 + (r() - 0.5) * 3)}`;
  return d;
}
