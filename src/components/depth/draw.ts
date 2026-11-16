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
  // Grain only toward the ends, where the lettering never reaches: a stroke
  // running behind the words makes them hard to read at a distance.
  const g1 = 6.2 + j(1.5), g2 = 13.6 + j(1.5);
  const grain = `M3 ${f(g1)} Q5.5 ${f(g1 + j(1.2))} 8 ${f(g1 + 0.3)} M92 ${f(g1 + 0.2)} L97 ${f(g1 - 0.3)} M4 ${f(g2)} L7.5 ${f(g2 + 0.3)} M91.5 ${f(g2 + 0.2)} Q94 ${f(g2 + j(1.2))} 96.5 ${f(g2 - 0.2)}`;
  return { d, grain };
}

/** A few pen scratches standing in for writing too far off to read (the 404). */
export function scribble(key: string) {
  const r = mulberry(hash('scribble' + key));
  let d = `M8 ${f(11 + (r() - 0.5) * 2)}`;
  for (let x = 14; x <= 92; x += 6) d += ` Q${f(x - 3)} ${f(10 + (r() - 0.5) * 9)} ${x} ${f(10.5 + (r() - 0.5) * 3)}`;
  return d;
}

const LEAF = 'M0 0 Q4 -9 12 -7 Q18 -5 24 -7 Q19 2 12 4 Q4 7 0 0Z';
const RIB = 'M0 0 Q12 -2 22 -6';

/**
 * A leafy twig growing right from (0, 0) in a 120 x 90 box (y from -60 to
 * 30): one bowed stem, a side shoot or two, beech leaves along them. Mirror
 * it in CSS for a left-hand branch.
 */
export function sprig(key: string) {
  const r = mulberry(hash('sprig' + key));
  const len = 78 + r() * 34, rise = 10 + r() * 30, bow = 6 + r() * 12;
  const at = (t: number): [number, number, number] => {
    const mt = 1 - t;
    const cx = len * 0.5, cy = -rise * 0.5 - bow;
    const x = 2 * mt * t * cx + t * t * len;
    const y = 2 * mt * t * cy + t * t * -rise;
    const dx = 2 * mt * cx + 2 * t * (len - cx), dy = 2 * mt * cy + 2 * t * (-rise - cy);
    return [x, y, (Math.atan2(dy, dx) * 180) / Math.PI];
  };
  let stems = `M0 0 Q${f(len * 0.5)} ${f(-rise * 0.5 - bow)} ${f(len)} ${f(-rise)}`;
  const leaves: { t: string; violet: boolean }[] = [];
  const leaf = (x: number, y: number, a: number, sc: number) =>
    leaves.push({ t: `translate(${f(x)} ${f(y)}) rotate(${f(a)}) scale(${f(sc)})`, violet: r() < 0.45 });
  const n = 5 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const t = 0.3 + (i / n) * 0.7;
    const [x, y, a] = at(t);
    const side = i % 2 ? 1 : -1;
    leaf(x, y, a + side * (38 + r() * 30), 0.5 + r() * 0.26);
  }
  const [ex, ey, ea] = at(1);
  leaf(ex, ey, ea + (r() - 0.5) * 20, 0.72);
  // a side shoot
  const [sx, sy, sa] = at(0.35 + r() * 0.2);
  const sl = 22 + r() * 16, sang = ((sa - 48 - r() * 20) * Math.PI) / 180;
  const tx = sx + Math.cos(sang) * sl, ty = sy + Math.sin(sang) * sl;
  stems += ` M${f(sx)} ${f(sy)} Q${f((sx + tx) / 2 + 3)} ${f((sy + ty) / 2 - 3)} ${f(tx)} ${f(ty)}`;
  leaf(tx, ty, (sang * 180) / Math.PI, 0.5);
  leaf((sx + tx) / 2, (sy + ty) / 2, (sang * 180) / Math.PI - 50, 0.4);
  leaf((sx + tx) / 2, (sy + ty) / 2, (sang * 180) / Math.PI + 55, 0.38);
  return { stems, leaves, LEAF, RIB };
}

/**
 * A short shoot for a twig seen up close (the edge tree): a stub of stem
 * and three broad leaves, in the same 120 x 90 box as `sprig`. At the size
 * of a margin, a full sprig's dozen leaves shrink to pen dots; three big
 * ones still read as leaves.
 */
export function shoot(key: string) {
  const r = mulberry(hash('shoot' + key));
  const len = 52 + r() * 14, rise = 14 + r() * 10;
  const mx = len * 0.55, my = -rise * 0.5 - 6;
  const stems = `M0 0 Q${f(mx)} ${f(my)} ${f(len)} ${f(-rise)} M${f(len * 0.45)} ${f(-rise * 0.42 - 2)} Q${f(len * 0.5)} ${f(-rise - 10)} ${f(len * 0.42)} ${f(-rise - 22)}`;
  const a = (Math.atan2(-rise - my, len - mx) * 180) / Math.PI;
  const leaves = [
    { t: `translate(${f(len)} ${f(-rise)}) rotate(${f(a + (r() - 0.5) * 16)}) scale(${f(1.7 + r() * 0.3)})`, violet: r() < 0.5 },
    { t: `translate(${f(len * 0.42)} ${f(-rise - 22)}) rotate(${f(-96 + (r() - 0.5) * 20)}) scale(${f(1.3 + r() * 0.25)})`, violet: r() < 0.5 },
    { t: `translate(${f(len * 0.7)} ${f(-rise * 0.75 - 4)}) rotate(${f(a + 58 + r() * 14)}) scale(${f(1.2 + r() * 0.25)})`, violet: r() < 0.5 },
  ];
  return { stems, leaves, LEAF, RIB };
}

/** A tuft of grass at the foot of a far trunk, in a 60 x 14 box, base at y = 14. */
export function tuft(key: string) {
  const r = mulberry(hash('tuft' + key));
  let d = `M2 ${f(13.4 + r() * 0.5)} Q30 ${f(12.6 + r())} 58 ${f(13.5 + r() * 0.4)}`;
  for (let i = 0; i < 9; i++) {
    const x = 8 + i * 5.4 + (r() - 0.5) * 3;
    const h = 4 + r() * 8, lean = (r() - 0.5) * 6;
    d += ` M${f(x)} 13.6 Q${f(x + lean * 0.3)} ${f(13.6 - h * 0.6)} ${f(x + lean)} ${f(13.6 - h)}`;
  }
  return d;
}

/**
 * Give a trunk drawing a little life: stretched to the height of the
 * viewport the masters' gentle bends flatten into ruler-straight sides, so
 * every absolute point is pulled in toward the top (a taper) and pushed
 * along a slow bow. Relative strokes (the hatching, knots) ride on their
 * absolute start points. `t` runs 0 at the root (y = 0) to 1 at y = -720.
 */
export interface Bend { taper: number; bow: number; wave: number; phase: number }

export const bendAt = (b: Bend, t: number) => ({
  k: 1 - b.taper * t,
  dx: b.bow * Math.sin(Math.PI * t) + b.wave * Math.sin(2 * Math.PI * t + b.phase) - b.wave * Math.sin(b.phase),
});

const PAIRS: Record<string, number> = { M: 1, L: 1, T: 1, Q: 2, S: 2, C: 3 };

export function bendPath(d: string, b: Bend): string | null {
  const tokens = d.match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g);
  if (!tokens) return null;
  let out = '', cmd = '', nums: number[] = [];
  const flush = () => {
    if (!cmd) return;
    if (PAIRS[cmd]) {
      if (nums.length % 2) throw new Error('odd');
      for (let i = 0; i < nums.length; i += 2) {
        const [x, y] = [nums[i], nums[i + 1]];
        const t = Math.min(1, Math.max(0, -y / 720));
        const { k, dx } = bendAt(b, t);
        nums[i] = x * k + dx;
      }
    } else if (/[HVAhva]/.test(cmd)) throw new Error('unsupported');
    out += cmd + nums.map((n) => f(n)).join(' ') + ' ';
  };
  try {
    for (const tok of tokens) {
      if (/[A-Za-z]/.test(tok)) { flush(); cmd = tok; nums = []; }
      else nums.push(parseFloat(tok));
    }
    flush();
  } catch { return null; }
  return out.trim();
}

/** bendPath over every d="" in a run of <path> markup; untouched if any fails. */
export function bendInner(inner: string, b: Bend): string {
  let ok = true;
  const res = inner.replace(/ d="([^"]*)"/g, (m, d) => {
    const nd = bendPath(d, b);
    if (nd === null) { ok = false; return m; }
    return ` d="${nd}"`;
  });
  return ok ? res : inner;
}
