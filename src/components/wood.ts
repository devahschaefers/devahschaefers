// Shared geometry for the wood: every surface on the site is cut from a tree
// (stump faces, log ends, planks, split logs), drawn at build time from a
// fixed seed so the same cut comes out of the saw on every build.

export function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);
export const f = (n: number) => Math.round(n * 100) / 100;

/**
 * How far a tree's outline strays from a true circle at each angle: a few
 * low harmonics. Every ring of one tree shares the same wobble (rings never
 * cross), scaled by how far out it is.
 */
export function wobble(seed: number, amp = 0.035) {
  const r = mulberry(seed);
  const terms = [2, 3, 5, 7].map((k) => ({ k, a: (amp * (0.5 + r() * 0.8)) / Math.sqrt(k - 1), p: r() * Math.PI * 2 }));
  return (theta: number) => terms.reduce((s, t) => s + t.a * Math.sin(t.k * theta + t.p), 0);
}

/** A point on a ring: theta 0 at twelve o'clock, clockwise. */
export function ringPoint(cx: number, cy: number, rx: number, ry: number, theta: number, w: (t: number) => number, k = 1): [number, number] {
  const m = 1 + w(theta) * k;
  return [cx + Math.sin(theta) * rx * m, cy - Math.cos(theta) * ry * m];
}

/** Smooth closed (or open, a..b) ring through midpoint quadratics. */
export function ringPath(
  cx: number, cy: number, rx: number, ry: number, w: (t: number) => number,
  opts: { k?: number; n?: number; from?: number; to?: number; jitter?: () => number } = {},
): string {
  const { k = 1, n = 40, from = 0, to = Math.PI * 2, jitter } = opts;
  const closed = to - from >= Math.PI * 2 - 1e-6;
  const pts: [number, number][] = [];
  const steps = Math.max(3, Math.round((n * (to - from)) / (Math.PI * 2)));
  for (let i = 0; i < (closed ? steps : steps + 1); i++) {
    const th = from + ((to - from) * i) / steps;
    const p = ringPoint(cx, cy, rx, ry, th, w, k);
    if (jitter) { p[0] += jitter(); p[1] += jitter(); }
    pts.push(p);
  }
  if (!closed) {
    let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
      d += ` Q${f(pts[i][0])} ${f(pts[i][1])} ${f(mx)} ${f(my)}`;
    }
    const l = pts[pts.length - 1];
    return `${d} L${f(l[0])} ${f(l[1])}`;
  }
  const mid = (a: [number, number], b: [number, number]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const m0 = mid(pts[pts.length - 1], pts[0]);
  let d = `M${f(m0[0])} ${f(m0[1])}`;
  for (let i = 0; i < pts.length; i++) {
    const m = mid(pts[i], pts[(i + 1) % pts.length]);
    d += ` Q${f(pts[i][0])} ${f(pts[i][1])} ${f(m[0])} ${f(m[1])}`;
  }
  return `${d}Z`;
}

/** The ellipse a block of copy may fill, as two shape-outside polygons (left and right floats, each half the box wide). */
export function ellipseShapes(fx = 0.9, fy = 0.94, n = 22): { left: string; right: string } {
  const l: string[] = ['0 0', '100% 0'], r: string[] = ['100% 0', '0 0'];
  for (let i = 0; i <= n; i++) {
    const t = (Math.PI * i) / n;
    const y = 50 - 50 * fy * Math.cos(t);
    const x = 100 * fx * Math.sin(t);
    l.push(`${f(100 - x)}% ${f(y)}%`);
    r.push(`${f(x)}% ${f(y)}%`);
  }
  l.push('100% 100%', '0 100%');
  r.push('0 100%', '100% 100%');
  return { left: `polygon(${l.join(',')})`, right: `polygon(${r.join(',')})` };
}

/** A wavering near-vertical or near-horizontal pen line through n points. */
export function wander(x0: number, y0: number, x1: number, y1: number, r: () => number, amp: number, n = 4): string {
  let d = `M${f(x0)} ${f(y0)}`;
  const nx = -(y1 - y0), ny = x1 - x0;
  const len = Math.hypot(nx, ny) || 1;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const o = i === n ? 0 : (r() - 0.5) * 2 * amp;
    const tc = (i - 0.5) / n;
    const oc = (r() - 0.5) * 2 * amp;
    d += ` Q${f(x0 + (x1 - x0) * tc + (nx / len) * oc)} ${f(y0 + (y1 - y0) * tc + (ny / len) * oc)} ${f(x0 + (x1 - x0) * t + (nx / len) * o)} ${f(y0 + (y1 - y0) * t + (ny / len) * o)}`;
  }
  return d;
}
