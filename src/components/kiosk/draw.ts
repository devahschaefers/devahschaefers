// Build-time pen work for the trailhead kiosk: the shingled roof, the lintel,
// the posts, the plank backing of each bay and the pinned papers. Every piece
// is a path in a small box that the page stretches (preserveAspectRatio none,
// non-scaling strokes), the same trick as Sheet.astro, so one drawing serves
// a note and a whole board. Seeds are fixed: the kiosk is cut the same way on
// every build.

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

// ── Roof ────────────────────────────────────────────────────────────────────
// A low hipped roof seen from the front: ridge cap, five courses of split
// shakes with staggered joints, a fascia board along the eave.
export const ROOF = { W: 1240, H: 92, ridgeY: 8, eaveY: 79, ridgeL: 104, ridgeR: 1136 };

export function roof(W = ROOF.W) {
  const { H, ridgeY, eaveY, ridgeL } = ROOF;
  const ridgeR = W - ridgeL;
  const r = mulberry(4544 + W);
  const j = (a = 1) => (r() - 0.5) * a;
  const xl = (y: number) => ridgeL * (1 - (y - ridgeY) / (eaveY - ridgeY));
  const xr = (y: number) => ridgeR + (W - ridgeR) * ((y - ridgeY) / (eaveY - ridgeY));

  const fill = `M${ridgeL} ${ridgeY} L${ridgeR} ${ridgeY} L${W} ${eaveY} L${W - 5} ${H - 1} L5 ${H - 1} L0 ${eaveY}Z`;
  const outline = `M${ridgeL} ${ridgeY} L0 ${eaveY} L5 ${H - 1} Q${W / 2} ${H - 0.2} ${W - 5} ${H - 1} L${W} ${eaveY} L${ridgeR} ${ridgeY}`;
  const cap = `M${ridgeL - 7} ${ridgeY - 3.5} Q${W / 2} ${ridgeY - 4.6} ${ridgeR + 7} ${ridgeY - 3.5} L${ridgeR + 8} ${ridgeY + 2.5} Q${W / 2} ${ridgeY + 1.6} ${ridgeL - 8} ${ridgeY + 2.5}Z`;

  const rows = 6;
  const ys = Array.from({ length: rows + 1 }, (_, k) => ridgeY + 2.5 + ((eaveY - ridgeY - 2.5) * k) / rows);
  let courses = '', ticks = '', hatch = '';
  for (let k = 1; k <= rows; k++) {
    const y = ys[k], a = xl(y) + 1.5, b = xr(y) - 1.5, n = Math.max(5, Math.round(W / 90));
    courses += `M${f(a)} ${f(y + j(0.8))}`;
    for (let i = 1; i <= n; i++) courses += ` L${f(a + ((b - a) * i) / n)} ${f(y + j(1.1))}`;
  }
  for (let k = 0; k < rows; k++) {
    const y0 = ys[k] + 0.6, y1 = ys[k + 1] - 0.4;
    const step = 25 + k * 1.5;
    for (let x = xl(y1) + 8 + (k % 2 ? step / 2 : 0) + r() * 6; x < xr(y1) - 8; x += step * (0.72 + r() * 0.56)) {
      if (x < xl(y0) + 3 || x > xr(y0) - 3) continue;
      const lean = j(1.6);
      ticks += `M${f(x + lean)} ${f(y0)} L${f(x)} ${f(y1 + j(0.8))}`;
      // The odd shake is weathered: three short strokes of shade.
      if (r() < 0.13) {
        for (let h = 0; h < 3; h++) {
          const hx = x + 4 + h * 3.2;
          hatch += `M${f(hx)} ${f(y1 - 1.5)} L${f(hx + 2.4)} ${f(y1 - 6.5 - r() * 2)}`;
        }
      }
    }
  }
  const fascia = `M1 ${eaveY + 0.4} Q${W * 0.3} ${eaveY + 1.3} ${W * 0.55} ${eaveY + 0.3} T${W - 1} ${eaveY + 0.5}`;
  return { fill, outline, cap, courses, ticks, hatch, fascia, W, H };
}

// ── Lintel ──────────────────────────────────────────────────────────────────
// The beam the headers are carved into. `W` is the box width in units.
export function lintel(W = 1140, H = 34) {
  const r = mulberry(1701);
  const j = (a = 1) => (r() - 0.5) * a;
  const d = `M0 ${f(0.8 + j(0.6))} Q${W / 2} ${f(0.2 + j(0.5))} ${W} ${f(0.8 + j(0.6))} L${W} ${f(H - 0.8 + j(0.6))} Q${W / 2} ${f(H - 0.2 + j(0.5))} 0 ${f(H - 0.8 + j(0.6))}Z`;
  let grain = '';
  for (const y of [5.5, 29.5]) {
    let x = 14 + r() * 30;
    while (x < W - 40) {
      const len = 60 + r() * 150;
      grain += `M${f(x)} ${f(y + j(1.4))} Q${f(x + len / 2)} ${f(y + j(2.2))} ${f(Math.min(W - 12, x + len))} ${f(y + j(1.4))}`;
      x += len + 18 + r() * 70;
    }
  }
  // Shade under the eave: a run of short diagonal strokes along the top.
  let shade = '';
  for (let x = 6; x < W - 6; x += 7 + r() * 5) shade += `M${f(x)} 1.4 L${f(x - 2.6)} ${f(5 + r() * 3.2)}`;
  return { d, grain, shade, W, H };
}

// ── Post ────────────────────────────────────────────────────────────────────
// A squared timber, stretched to its height. `runs` keeps the edge hand-cut
// however tall the page is (a ruled side is what gives a stretch away).
export function post(seed: number, runs: number) {
  const r = mulberry(seed);
  const side = (x: number) => {
    let d = `M${x} 0`, drift = 0;
    for (let i = 1; i < runs; i++) {
      drift = drift * 0.5 + (r() - 0.5) * 0.9;
      d += ` L${f(x + drift)} ${f(((i + (r() - 0.5) * 0.6) / runs) * 100)}`;
    }
    return `${d} L${x} 100`;
  };
  const L = side(1.4), R = side(20.6);
  let grain = '';
  for (const x of [7.2, 14.6]) {
    let y = r() * 4;
    while (y < 99) {
      const len = (2.5 + r() * 6) * (12 / runs) * 2.2;
      grain += `M${f(x + (r() - 0.5) * 1.6)} ${f(y)} L${f(x + (r() - 0.5) * 1.6)} ${f(Math.min(100, y + len))}`;
      y += len + (1 + r() * 3.5) * (12 / runs) * 2.2;
    }
  }
  return { fill: `M1.4 0 L20.6 0 L20.6 100 L1.4 100Z`, ink: `${L} ${R}`, grain };
}

// ── Bay backing ─────────────────────────────────────────────────────────────
// Upright planks behind the notes, sawn to slightly different lengths so the
// board's lower edge is never one straight line.
export function backing(seed: number, planks: number) {
  const r = mulberry(seed);
  const W = 400, w = W / planks;
  const ends = Array.from({ length: planks }, () => 96.4 + r() * 3.4);
  let fill = 'M0 0 L400 0', seams = '', ink = '';
  for (let i = planks - 1; i >= 0; i--) fill += ` L${f((i + 1) * w)} ${f(ends[i])} L${f(i * w)} ${f(ends[i])}`;
  fill += 'Z';
  ink = `M0 0 L0 ${f(ends[0])}`;
  for (let i = 0; i < planks; i++) {
    ink += ` L${f((i + 1) * w)} ${f(ends[i])}`;
    if (i < planks - 1) ink += ` L${f((i + 1) * w)} ${f(ends[i + 1])}`;
  }
  ink += ' L400 0';
  for (let i = 1; i < planks; i++) {
    const x = i * w, stop = Math.min(ends[i - 1], ends[i]);
    const gap = 18 + r() * 60;
    seams += `M${f(x + (r() - 0.5))} 0 L${f(x + (r() - 0.5))} ${f(gap - 1.5)} M${f(x + (r() - 0.5))} ${f(gap + 1.5)} L${f(x)} ${f(stop)}`;
  }
  return { fill, ink, seams };
}

// ── Paper ───────────────────────────────────────────────────────────────────
// A cut scrap in a 100-box: corners a little off square, edges that waver,
// now and then a dog-eared corner.
export function paper(seed: number, ear = false) {
  const r = mulberry(seed);
  const j = (a = 1) => (r() - 0.5) * a;
  const c = [[0.6 + r() * 0.9, 0.8 + r()], [99.4 - r() * 0.9, 0.8 + r()], [99.4 - r() * 0.9, 99.2 - r()], [0.6 + r() * 0.9, 99.2 - r()]];
  const mid = (a: number[], b: number[], t: number, out: number, vertical: boolean) => {
    const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
    return vertical ? [x + j(out), y] : [x, y + j(out)];
  };
  const pts: number[][] = [];
  for (let s = 0; s < 4; s++) {
    const a = c[s], b = c[(s + 1) % 4], vertical = s % 2 === 1;
    pts.push(a, mid(a, b, 0.3 + r() * 0.1, 1.1, vertical), mid(a, b, 0.66 + r() * 0.1, 1.1, vertical));
  }
  let fold = '';
  if (ear) {
    // bottom-right corner turned up: cut the corner, draw the flap
    const i = pts.indexOf(c[2]);
    const ex = 8 + r() * 3, ey = 9 + r() * 4;
    const a = [c[2][0], c[2][1] - ey], b = [c[2][0] - ex, c[2][1]];
    pts.splice(i, 1, a, b);
    fold = `M${f(a[0])} ${f(a[1])} L${f(b[0] + 0.6)} ${f(a[1] + 0.8)} L${f(b[0])} ${f(b[1])}`;
  }
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f(x)} ${f(y)}`).join(' ') + 'Z';
  return { d, fold };
}

/** A small, stable tilt for a pinned thing, in degrees. */
export function tilt(key: string, max = 1.6) {
  const r = mulberry(hash(key) ^ 0x51f);
  const t = (r() - 0.5) * 2 * max;
  return Math.round((Math.abs(t) < 0.35 ? Math.sign(t || 1) * 0.5 : t) * 100) / 100;
}
