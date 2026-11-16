// The herbarium's plants. Every specimen on the site is drawn here, at build
// time, from a seed (the entry's slug): a fern frond, an oak sprig, a maple
// sprig or a grass tuft, in the same pen as the forest's botanical plate
// (public/worlds/forest/botanical.svg). Paper-filled outlines with thin veins;
// nothing is ruled, every control point is nudged by the seed so no two
// plants are cut the same.
//
// Output is plain path data grouped by pen: the page styles the classes
// (leaf, vein, stem, hair, tape) and nothing here knows about colour.

export type Family = 'fern' | 'oak' | 'maple' | 'grass' | 'crozier';
export type Pen = 'leaf' | 'vein' | 'stem' | 'hair' | 'tape';

export interface Stroke {
  d: string;
  c: Pen;
}

export interface Specimen {
  viewBox: string;
  parts: Stroke[];
}

/** One node of a margin vine: where along the stem it sits (0..1) and its ink. */
export interface VineNode {
  at: number;
  parts: Stroke[];
}

export interface Vine {
  viewBox: string;
  width: number;
  length: number;
  stem: string;
  nodes: VineNode[];
}

// ── seeded numbers ─────────────────────────────────────────────────────────

function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

type Rng = () => number;
type Mat = [number, number, number, number, number, number];
type Pt = [number, number];

const f = (n: number) => Math.round(n * 10) / 10;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** local → sheet: scale (sy may mirror), rotate, move */
function mat(x: number, y: number, rot: number, sx = 1, sy = sx): Mat {
  const c = Math.cos(rot), s = Math.sin(rot);
  return [c * sx, s * sx, -s * sy, c * sy, x, y];
}

const ID: Mat = [1, 0, 0, 1, 0, 0];

class Path {
  s = '';
  constructor(private m: Mat = ID) {}
  private p(x: number, y: number) {
    const m = this.m;
    return `${f(m[0] * x + m[2] * y + m[4])} ${f(m[1] * x + m[3] * y + m[5])}`;
  }
  M(x: number, y: number) { this.s += `M${this.p(x, y)}`; return this; }
  L(x: number, y: number) { this.s += `L${this.p(x, y)}`; return this; }
  Q(cx: number, cy: number, x: number, y: number) { this.s += `Q${this.p(cx, cy)} ${this.p(x, y)}`; return this; }
  C(ax: number, ay: number, bx: number, by: number, x: number, y: number) {
    this.s += `C${this.p(ax, ay)} ${this.p(bx, by)} ${this.p(x, y)}`; return this;
  }
  Z() { this.s += 'Z'; return this; }
}

class Out {
  parts: Stroke[] = [];
  add(c: Pen, p: Path | string) {
    const d = typeof p === 'string' ? p : p.s;
    if (d) this.parts.push({ c, d });
  }
}

/** point and tangent on a cubic */
function bez(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): [number, number, number, number] {
  const u = 1 - t;
  const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
  const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
  const dx = 3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]);
  const dy = 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]);
  return [x, y, dx, dy];
}

type Spine = (t: number) => [number, number, number, number];

function spine(x0: number, y0: number, h: number, lean: number, r: Rng): { at: Spine; d: string } {
  const p0: Pt = [x0, y0];
  const p1: Pt = [x0 - lean * h * 0.3 + (r() - 0.5) * h * 0.08, y0 - h * 0.4];
  const p2: Pt = [x0 + lean * h * 0.3 + (r() - 0.5) * h * 0.1, y0 - h * 0.78];
  const p3: Pt = [x0 + lean * h, y0 - h];
  return {
    at: (t) => bez(p0, p1, p2, p3, t),
    d: `M${f(p0[0])} ${f(p0[1])}C${f(p1[0])} ${f(p1[1])} ${f(p2[0])} ${f(p2[1])} ${f(p3[0])} ${f(p3[1])}`,
  };
}

// ── leaves ─────────────────────────────────────────────────────────────────
// All leaves are drawn base at the origin, tip along +x, then placed.

function simpleLeaf(o: Out, m: Mat, L: number, W: number, r: Rng, veins = 3) {
  const j = (a: number) => (r() - 0.5) * 2 * a;
  o.add('leaf', new Path(m).M(0, 0)
    .C(L * 0.2, -W * 1.3 + j(W * 0.2), L * 0.65, -W * 1.05 + j(W * 0.2), L, j(W * 0.15))
    .C(L * 0.7, W * 1.0 + j(W * 0.2), L * 0.25, W * 1.25 + j(W * 0.2), 0, 0).Z());
  if (L < 5) return;
  const v = new Path(m).M(0, 0).Q(L * 0.5, j(W * 0.12), L * 0.9, 0);
  for (let i = 0; i < veins; i++) {
    const t = 0.2 + (i / veins) * 0.6;
    v.M(L * t, 0).L(L * (t + 0.13), -W * 0.62 * Math.sin(Math.PI * (0.25 + t * 0.6)));
    v.M(L * (t + 0.05), 0).L(L * (t + 0.18), W * 0.6 * Math.sin(Math.PI * (0.25 + t * 0.6)));
  }
  o.add('vein', v);
}

/** a fern pinna: a lance with a scalloped edge */
function pinna(o: Out, m: Mat, L: number, W: number, r: Rng) {
  if (L < 7) { simpleLeaf(o, m, L, W * 0.75, r, 0); return; }
  const n = clamp(Math.round(L / 3.1), 3, 12);
  const env = (x: number) => W * (1 - 0.78 * Math.pow(x / L, 1.25));
  const j = (a: number) => (r() - 0.5) * 2 * a;
  const p = new Path(m).M(0, 0);
  const step = L / n;
  for (let i = 1; i <= n; i++) {
    const xm = step * (i - 0.5), x1 = step * i;
    const e = env(xm) * (0.9 + r() * 0.2);
    if (i < n) p.Q(xm + step * 0.22, -e * 1.5, x1 + j(step * 0.08), -env(x1) * 0.42);
    else p.Q(xm + step * 0.1, -e * 1.1, L, j(0.3));
  }
  for (let i = n; i >= 1; i--) {
    const xm = step * (i - 0.5), x0 = step * (i - 1);
    const e = env(xm) * (0.9 + r() * 0.2);
    if (i > 1) p.Q(xm + step * 0.22, e * 1.5, x0 + j(step * 0.08), env(x0) * 0.42);
    else p.Q(xm, e * 1.5, 0, 0);
  }
  o.add('leaf', p.Z());
  o.add('vein', new Path(m).M(0, 0).Q(L * 0.5, j(W * 0.1), L * 0.88, 0));
}

function oakLeaf(o: Out, m: Mat, L: number, W: number, r: Rng, k = 3) {
  const j = (a: number) => (r() - 0.5) * 2 * a;
  const env = (s: number) => W * (0.3 + 0.7 * Math.sin(Math.PI * Math.min(1, Math.pow(s, 1.3) * 0.95)));
  const step = 1 / (k + 0.75);
  const tips: Pt[] = [], sins: Pt[] = [];
  const build = (sign: number) => {
    const T: Pt[] = [], S: Pt[] = [];
    for (let i = 1; i <= k; i++) {
      const s = (i - 0.3) * step + j(step * 0.07);
      T.push([s * L + L * 0.05, sign * env(s) * (1 + j(0.12))]);
      const ss = (i + 0.22) * step;
      S.push([ss * L + j(L * 0.012), sign * env(ss) * (0.34 + j(0.07))]);
    }
    return [T, S] as const;
  };
  const [uT, uS] = build(-1);
  const [lT, lS] = build(1);
  const p = new Path(m).M(0, 0);
  let a: Pt = [0, 0];
  for (let i = 0; i < k; i++) {
    const b = uS[i], t = uT[i];
    p.Q(2 * t[0] - 0.5 * (a[0] + b[0]), 2 * t[1] - 0.5 * (a[1] + b[1]), b[0], b[1]);
    a = b;
  }
  // the end lobe
  const e = lS[k - 1];
  p.Q(2 * L - 0.5 * (a[0] + e[0]) + L * 0.04, j(W * 0.2), e[0], e[1]);
  a = e;
  for (let i = k - 1; i >= 0; i--) {
    const b: Pt = i > 0 ? lS[i - 1] : [0, 0], t = lT[i];
    p.Q(2 * t[0] - 0.5 * (a[0] + b[0]), 2 * t[1] - 0.5 * (a[1] + b[1]), b[0], b[1]);
    a = b;
  }
  o.add('leaf', p.Z());
  tips.push(...uT, ...lT); sins.push(...uS);
  const v = new Path(m).M(0, 0).Q(L * 0.5, j(W * 0.08), L * 0.95, 0);
  for (const t of tips) v.M(t[0] - L * 0.13, 0).L(t[0] - L * 0.02, t[1] * 0.74);
  o.add('vein', v);
}

function mapleLeaf(o: Out, m: Mat, R: number, r: Rng) {
  const j = (a: number) => (r() - 0.5) * 2 * a;
  const pt = (rad: number, deg: number): Pt => {
    const a = (deg * Math.PI) / 180;
    return [rad * Math.cos(a), rad * Math.sin(a)];
  };
  const lobes = [
    { a: -120 + j(5), r: R * (0.52 + j(0.05)), w: 13, small: true },
    { a: -61 + j(4), r: R * (0.86 + j(0.05)), w: 15, small: false },
    { a: j(3), r: R * (1 + j(0.03)), w: 16, small: false },
    { a: 61 + j(4), r: R * (0.86 + j(0.05)), w: 15, small: false },
    { a: 120 + j(5), r: R * (0.52 + j(0.05)), w: 13, small: true },
  ];
  const p = new Path(m).M(0, 0);
  const line = (to: Pt) => p.L(to[0], to[1]);
  // a slightly hollow side, as maple teeth are
  const hollow = (from: Pt, to: Pt, k = 0.07) => {
    const mx = (from[0] + to[0]) / 2, my = (from[1] + to[1]) / 2;
    p.Q(mx * (1 - k), my * (1 - k), to[0], to[1]);
  };
  let prev: Pt = [0, 0];
  lobes.forEach((l, i) => {
    const seq: Pt[] = l.small
      ? [pt(l.r * 0.55, l.a - l.w), pt(l.r, l.a), pt(l.r * 0.6, l.a + l.w)]
      : [
          pt(l.r * 0.5, l.a - l.w * 1.3), pt(l.r * (0.72 + j(0.03)), l.a - l.w * 1.0), pt(l.r * 0.66, l.a - l.w * 0.5),
          pt(l.r, l.a),
          pt(l.r * 0.66, l.a + l.w * 0.5), pt(l.r * (0.72 + j(0.03)), l.a + l.w * 1.0), pt(l.r * 0.5, l.a + l.w * 1.3),
        ];
    for (const q of seq) { hollow(prev, q); prev = q; }
    if (i < lobes.length - 1) {
      const n = lobes[i + 1];
      const s = pt(R * (0.27 + j(0.03)), (l.a + n.a) / 2);
      line(s); prev = s;
    }
  });
  o.add('leaf', p.Z());
  const v = new Path(m);
  for (const l of lobes) {
    const t = pt(l.r * 0.9, l.a), c = pt(l.r * 0.5, l.a + j(4));
    v.M(0, 0).Q(c[0], c[1], t[0], t[1]);
  }
  o.add('vein', v);
}

function acorn(o: Out, m: Mat, r: Rng) {
  const k = 0.9 + r() * 0.3;
  o.add('leaf', new Path(m).M(3 * k, -2.8 * k).Q(9.5 * k, -3.4 * k, 11 * k, 0).Q(9.5 * k, 3.4 * k, 3 * k, 2.8 * k).Z());
  o.add('leaf', new Path(m).M(0, -2.6 * k).Q(2.2 * k, -4 * k, 4 * k, -3.2 * k).L(4 * k, 3.2 * k).Q(2.2 * k, 4 * k, 0, 2.6 * k).Q(-1.6 * k, 0, 0, -2.6 * k).Z());
  o.add('vein', new Path(m).M(1.2 * k, -2.6 * k).L(1.5 * k, 2.6 * k).M(2.7 * k, -3 * k).L(2.9 * k, 3 * k).M(11 * k, 0).L(12 * k, 0));
}

function samara(o: Out, m: Mat, r: Rng) {
  for (const s of [-1, 1]) {
    const a = s * (0.5 + r() * 0.25);
    const c = Math.cos(a), sn = Math.sin(a);
    const mm: Mat = [m[0] * c + m[2] * sn, m[1] * c + m[3] * sn, (-m[0] * sn + m[2] * c) * s, (-m[1] * sn + m[3] * c) * s, m[4], m[5]];
    o.add('leaf', new Path(mm).M(0, 0).Q(6, -5.2, 15, -3.6).Q(11.5, 0.8, 2.4, 1.9).Q(0.6, 1.6, 0, 0).Z());
    o.add('vein', new Path(mm).M(3, 0.2).L(12, -3).M(4.5, 0.6).L(11, -1.2).M(2.5, -0.6).L(8, -3.6));
  }
}

/** a strip of gummed linen across a stem, as specimens are mounted */
function tape(o: Out, x: number, y: number, ang: number, r: Rng, len = 9) {
  const m = mat(x, y, ang + Math.PI / 2 + (r() - 0.5) * 0.5);
  const h = 1.5, j = () => (r() - 0.5) * 0.5;
  o.add('tape', new Path(m).M(-len / 2, -h + j()).L(len / 2, -h + j()).L(len / 2 + j(), h).L(-len / 2 + j(), h + j()).Z());
}

function roots(o: Out, x: number, y: number, r: Rng, n = 6, len = 9) {
  const p = new Path();
  for (let i = 0; i < n; i++) {
    const a = Math.PI / 2 + (i / (n - 1) - 0.5) * 2.1 + (r() - 0.5) * 0.3;
    const l = len * (0.6 + r() * 0.7);
    const ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l * 0.7;
    p.M(x + (r() - 0.5) * 2, y).Q(x + Math.cos(a) * l * 0.5 + (r() - 0.5) * 3, y + Math.sin(a) * l * 0.25, ex, ey);
    if (r() < 0.5) p.M((x + ex) / 2, (y + ey) / 2).L((x + ex) / 2 + (r() - 0.5) * 5, ey + 1);
  }
  o.add('hair', p);
}

// ── whole plants ───────────────────────────────────────────────────────────

interface Place { x: number; y: number; s: number; lean: number }

function frond(o: Out, r: Rng, x0: number, y0: number, h: number, lean: number, pairs: number, maxL: number, wid: number) {
  const sp = spine(x0, y0, h, lean, r);
  const stipe = 0.15 + r() * 0.05;
  const prof = (u: number) => (0.5 + 0.5 * Math.sin(Math.min(1, u / 0.28) * Math.PI / 2)) * Math.pow(1 - u, 0.8) + 0.05;
  // tip first, so the lower pinnae lie over the upper ones as they do pressed
  const [tx, ty, tdx, tdy] = sp.at(1);
  simpleLeaf(o, mat(tx, ty, Math.atan2(tdy, tdx)), maxL * 0.13, wid * 0.16, r, 0);
  for (let i = pairs - 1; i >= 0; i--) {
    const u = i / (pairs - 1);
    for (const side of [-1, 1]) {
      const t = stipe + (1 - stipe - 0.02) * Math.pow((i + (side > 0 ? 0.42 : 0)) / pairs, 0.94);
      const [x, y, dx, dy] = sp.at(t);
      const th = Math.atan2(dy, dx);
      const len = maxL * prof(u) * (0.9 + r() * 0.2);
      const ang = th + side * (1.28 - 0.5 * u + (r() - 0.5) * 0.16);
      pinna(o, mat(x, y, ang, 1, side), len, wid * (0.55 + 0.45 * prof(u)), r);
    }
  }
  o.add('stem', sp.d);
  return sp;
}

function crozier(o: Out, r: Rng, x0: number, y0: number, h: number, lean: number, R = h * 0.16) {
  const cx = x0 + lean * h, cy = y0 - h + R;
  const dir = lean < 0 ? -1 : 1;
  const sx = cx - dir * R;
  let d = `M${f(x0)} ${f(y0)}Q${f(x0 + (sx - x0) * 0.15)} ${f(y0 - h * 0.55)} ${f(sx)} ${f(cy)}`;
  const A = Math.PI * (2.5 + r() * 0.5), N = 26;
  const hairs = new Path();
  for (let i = 1; i <= N; i++) {
    const a = (A * i) / N;
    const rad = R * (1 - a / (A * 1.12));
    const ang = (dir > 0 ? Math.PI : 0) + dir * a;
    const px = cx + rad * Math.cos(ang), py = cy + rad * Math.sin(ang);
    d += `L${f(px)} ${f(py)}`;
    if (i % 3 === 1 && i < N - 6) {
      hairs.M(px, py).L(cx + (rad + R * 0.22) * Math.cos(ang + dir * 0.2), cy + (rad + R * 0.22) * Math.sin(ang + dir * 0.2));
    }
  }
  // young pinnae still folded along the stalk
  for (let i = 0; i < 4; i++) {
    const t = 0.45 + i * 0.13;
    const px = x0 + (sx - x0) * t * t, py = y0 - (y0 - cy) * t;
    hairs.M(px, py).L(px - dir * R * 0.3, py - R * 0.22).M(px, py).L(px + dir * R * 0.3, py - R * 0.25);
  }
  o.add('stem', d);
  o.add('hair', hairs);
}

function fern(o: Out, r: Rng, p: Place, rich = false) {
  const s = p.s;
  const h = (rich ? 122 : 100 + r() * 16) * s;
  const lean = p.lean + (r() - 0.5) * 0.2;
  const second = rich || r() < 0.62;
  if (second) {
    const l2 = lean > 0 ? -0.3 - r() * 0.2 : 0.3 + r() * 0.2;
    frond(o, r, p.x + (l2 > 0 ? 2 : -2) * s, p.y, h * (0.5 + r() * 0.15), l2, 7 + Math.floor(r() * 3), 15 * s, 3.4 * s);
  }
  if (rich || r() < 0.5) crozier(o, r, p.x + (lean > 0 ? -1.5 : 1.5) * s, p.y, h * (0.28 + r() * 0.12), lean > 0 ? -0.25 : 0.25);
  const pairs = (rich ? 15 : 10 + Math.floor(r() * 5));
  const sp = frond(o, r, p.x, p.y, h, lean, pairs, (24 + r() * 7) * s, (4.4 + r() * 1.6) * s);
  const [ax, ay, adx, ady] = sp.at(0.09);
  tape(o, ax, ay, Math.atan2(ady, adx), r, 8 * s);
  roots(o, p.x, p.y, r, 5, 7 * s);
}

/** a tapering woody twig as a closed sliver; returns its spine */
function twig(o: Out, r: Rng, x0: number, y0: number, h: number, lean: number, w0: number) {
  const sp = spine(x0, y0, h, lean, r);
  const N = 9, L: Pt[] = [], Rr: Pt[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const [x, y, dx, dy] = sp.at(t);
    const n = Math.hypot(dx, dy) || 1;
    const w = w0 * (1 - t * 0.85) * (0.9 + r() * 0.2);
    L.push([x - (dy / n) * w, y + (dx / n) * w]);
    Rr.push([x + (dy / n) * w, y - (dx / n) * w]);
  }
  const p = new Path().M(L[0][0], L[0][1]);
  for (let i = 1; i <= N; i++) p.L(L[i][0], L[i][1]);
  for (let i = N; i >= 0; i--) p.L(Rr[i][0], Rr[i][1]);
  o.add('leaf', p.Z());
  return sp;
}

function oak(o: Out, r: Rng, p: Place) {
  const s = p.s;
  const h = (88 + r() * 14) * s;
  const lean = p.lean + (r() - 0.5) * 0.24;
  const sp = twig(o, r, p.x, p.y, h, lean, 1.1 * s);
  const n = 4 + Math.floor(r() * 2);
  const start = r() < 0.5 ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const t = 0.24 + (i / n) * 0.7;
    const [x, y, dx, dy] = sp.at(t);
    const side = i % 2 ? start : -start;
    const th = Math.atan2(dy, dx) + side * (0.75 + r() * 0.4);
    const L = (30 + r() * 9) * s * (1 - i * 0.04);
    const stalk = 3.5 * s;
    const bx = x + Math.cos(th) * stalk, by = y + Math.sin(th) * stalk;
    o.add('stem', new Path().M(x, y).L(bx, by));
    oakLeaf(o, mat(bx, by, th + (r() - 0.5) * 0.2, 1, side), L, L * (0.3 + r() * 0.05), r, r() < 0.45 ? 4 : 3);
    if (i === 1 && r() < 0.7) {
      const a = Math.atan2(dy, dx) - side * (1 + r() * 0.3);
      o.add('stem', new Path().M(x, y).L(x + Math.cos(a) * 4 * s, y + Math.sin(a) * 4 * s));
      acorn(o, mat(x + Math.cos(a) * 4 * s, y + Math.sin(a) * 4 * s, a, s), r);
      if (r() < 0.5) acorn(o, mat(x + Math.cos(a) * 3 * s, y + Math.sin(a) * 3 * s, a + 0.8 * side, s * 0.85), r);
    }
  }
  const [tx, ty, tdx, tdy] = sp.at(1);
  const L = (33 + r() * 8) * s;
  oakLeaf(o, mat(tx, ty, Math.atan2(tdy, tdx) + (r() - 0.5) * 0.3), L, L * 0.31, r, 3);
  const [ax, ay, adx, ady] = sp.at(0.1);
  tape(o, ax, ay, Math.atan2(ady, adx), r, 8.5 * s);
}

function maple(o: Out, r: Rng, p: Place) {
  const s = p.s;
  const h = (70 + r() * 14) * s;
  const lean = p.lean + (r() - 0.5) * 0.3;
  const sp = twig(o, r, p.x, p.y, h, lean, 0.9 * s);
  const n = 2 + Math.floor(r() * 2);
  const start = r() < 0.5 ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const t = 0.34 + (i / n) * 0.52;
    const [x, y, dx, dy] = sp.at(t);
    const side = i % 2 ? start : -start;
    const th = Math.atan2(dy, dx) + side * (0.95 + r() * 0.35);
    const stalk = (13 + r() * 7) * s;
    const bx = x + Math.cos(th) * stalk, by = y + Math.sin(th) * stalk + 1.5 * s;
    o.add('stem', new Path().M(x, y).Q(x + Math.cos(th) * stalk * 0.5, y + Math.sin(th) * stalk * 0.5 - 1.5 * s, bx, by));
    mapleLeaf(o, mat(bx, by, th + side * 0.15 + (r() - 0.5) * 0.3, 1, side), (19 + r() * 6) * s, r);
    if (i === 0 && r() < 0.65) {
      const a = Math.atan2(dy, dx) - side * 1.9;
      const ex = x + Math.cos(a) * 9 * s, ey = y + Math.sin(a) * 9 * s;
      o.add('stem', new Path().M(x, y).Q(x + Math.cos(a) * 4 * s, y + Math.sin(a) * 6 * s, ex, ey));
      samara(o, mat(ex, ey, Math.PI / 2 + (r() - 0.5) * 0.4, s * 0.85), r);
    }
  }
  const [tx, ty, tdx, tdy] = sp.at(1);
  const th = Math.atan2(tdy, tdx);
  const stalk = 9 * s;
  o.add('stem', new Path().M(tx, ty).L(tx + Math.cos(th) * stalk, ty + Math.sin(th) * stalk));
  mapleLeaf(o, mat(tx + Math.cos(th) * stalk, ty + Math.sin(th) * stalk, th + (r() - 0.5) * 0.25), (26 + r() * 5) * s, r);
  const [ax, ay, adx, ady] = sp.at(0.14);
  tape(o, ax, ay, Math.atan2(ady, adx), r, 8.5 * s);
}

function blade(o: Out, r: Rng, x: number, y: number, h: number, sway: number, w: number) {
  // sway: where the tip ends up sideways, as a share of the height; the far
  // ones arch over and hang
  const tipX = x + sway * h, tipY = y - h * (1 - Math.abs(sway) * 0.55);
  const cx = x + sway * h * 0.25, cy = y - h * (1.02 + Math.abs(sway) * 0.2);
  o.add('leaf', new Path().M(x - w, y).Q(cx - w * 0.9, cy, tipX, tipY).Q(cx + w * 1.1, cy + w, x + w, y).Z());
  o.add('vein', new Path().M(x, y - 2).Q(cx, cy + w * 0.5, tipX - sway * h * 0.08, tipY + (cy - tipY) * 0.12));
}

function culm(o: Out, r: Rng, x: number, y: number, h: number, lean: number) {
  const sp = spine(x, y, h, lean, r);
  o.add('stem', sp.d);
  const n = 7 + Math.floor(r() * 5);
  const hairs = new Path();
  for (let i = 0; i < n; i++) {
    const t = 0.62 + (i / n) * 0.38;
    const [px, py, dx, dy] = sp.at(t);
    const side = i % 2 ? 1 : -1;
    const th = Math.atan2(dy, dx) + side * (0.5 + r() * 0.25);
    const l = (5.5 - i * 0.25) * (h / 110) * (0.8 + r() * 0.4);
    const ex = px + Math.cos(th) * l, ey = py + Math.sin(th) * l;
    hairs.M(px, py).L(ex, ey);
    const a2 = th - side * 0.25;
    simpleLeaf(o, mat(ex, ey, a2), 4.6 * (h / 110), 1.25 * (h / 110), r, 0);
    hairs.M(ex + Math.cos(a2) * 4.4 * (h / 110), ey + Math.sin(a2) * 4.4 * (h / 110))
      .L(ex + Math.cos(a2 - side * 0.1) * 8.5 * (h / 110), ey + Math.sin(a2 - side * 0.1) * 8.5 * (h / 110));
  }
  // a node on the stalk
  const [nx, ny] = sp.at(0.36);
  hairs.M(nx - 1.1, ny + 0.3).L(nx + 1.1, ny - 0.3);
  o.add('hair', hairs);
  return sp;
}

function grass(o: Out, r: Rng, p: Place) {
  const s = p.s;
  const nb = 5 + Math.floor(r() * 3);
  const order = Array.from({ length: nb }, (_, i) => i).sort(() => r() - 0.5);
  for (const i of order) {
    const spread = (i / (nb - 1) - 0.5) * 2;
    const sway = spread * (0.28 + r() * 0.2) + p.lean * 0.4;
    blade(o, r, p.x + spread * 3.4 * s, p.y, (58 + r() * 40) * s * (1 - Math.abs(spread) * 0.2), sway, (1.5 + r() * 0.7) * s);
  }
  const nc = 1 + Math.floor(r() * 2.4);
  let first: ReturnType<typeof culm> | null = null;
  for (let i = 0; i < nc; i++) {
    const sp = culm(o, r, p.x + (i - (nc - 1) / 2) * 2.6 * s, p.y, (102 + r() * 16) * s * (1 - i * 0.12), p.lean + (i - (nc - 1) / 2) * 0.2 + (r() - 0.5) * 0.14);
    first ??= sp;
  }
  if (first) { const [ax, ay, adx, ady] = first.at(0.3); tape(o, ax, ay, Math.atan2(ady, adx), r, 8 * s); }
  roots(o, p.x, p.y, r, 8, 12 * s);
}

function young(o: Out, r: Rng, p: Place) {
  // not yet unfurled: the entry that is still growing
  const s = p.s;
  crozier(o, r, p.x - 3 * s, p.y, 86 * s, -0.12, 11 * s);
  crozier(o, r, p.x + 3 * s, p.y, 58 * s, 0.24, 8 * s);
  crozier(o, r, p.x, p.y, 30 * s, -0.4, 4.5 * s);
  frond(o, r, p.x + 1 * s, p.y, 44 * s, 0.62, 6, 11 * s, 2.8 * s);
  roots(o, p.x, p.y, r, 7, 10 * s);
  tape(o, p.x - 2.4 * s, p.y - 22 * s, -Math.PI / 2, r, 9 * s);
}

const DRAW: Record<Family, (o: Out, r: Rng, p: Place) => void> = { fern, oak, maple, grass, crozier: young };

/** A mounted specimen in a 120×150 box (the plant may run over it). */
export function specimen(key: string, families: Family[]): Specimen {
  const r = mulberry(hash(key) ^ 0x51ed);
  const o = new Out();
  const fams = families.length ? families.slice(0, 2) : (['crozier'] as Family[]);
  if (fams.length === 1) {
    DRAW[fams[0]](o, r, { x: 60 + (r() - 0.5) * 10, y: 141, s: 1, lean: (r() - 0.5) * 0.3 });
  } else {
    // two plants, gathered one of three ways so entries filed under the
    // same pair of collections still press differently
    const flip = r() < 0.5;
    const [a, b] = flip ? [fams[1], fams[0]] : fams;
    const way = r();
    if (way < 0.34) {
      // side by side, leaning apart
      DRAW[a](o, r, { x: 41 + (r() - 0.5) * 8, y: 141, s: 0.72 + r() * 0.16, lean: -0.08 - r() * 0.2 });
      DRAW[b](o, r, { x: 79 + (r() - 0.5) * 8, y: 141, s: 0.72 + r() * 0.16, lean: 0.08 + r() * 0.2 });
    } else if (way < 0.67) {
      // a bunch from one root: one tall, one short, fanned out
      const x = 58 + (r() - 0.5) * 12, side = r() < 0.5 ? -1 : 1;
      DRAW[a](o, r, { x: x - 3 * side, y: 141, s: 0.86 + r() * 0.1, lean: side * (-0.24 - r() * 0.12) });
      DRAW[b](o, r, { x: x + 4 * side, y: 141, s: 0.56 + r() * 0.1, lean: side * (0.4 + r() * 0.16) });
    } else {
      // one laid over the other at a slant
      const side = r() < 0.5 ? -1 : 1;
      DRAW[a](o, r, { x: 60 - 8 * side + (r() - 0.5) * 6, y: 141, s: 0.9, lean: (r() - 0.5) * 0.12 });
      DRAW[b](o, r, { x: 60 + 12 * side + (r() - 0.5) * 6, y: 141, s: 0.6 + r() * 0.1, lean: side * (0.55 + r() * 0.2) });
    }
  }
  return { viewBox: '0 0 120 150', parts: o.parts };
}

/** The big sheet on the home page: a whole fern, rhizome and all. */
export function heroSpecimen(): Specimen {
  const r = mulberry(1907);
  const o = new Out();
  const x = 118, y = 470;
  frond(o, r, x + 16, y - 2, 250, 0.42, 13, 44, 7.5);
  frond(o, r, x - 14, y - 2, 190, -0.4, 10, 34, 6.5);
  crozier(o, r, x + 30, y - 1, 132, 0.34, 17);
  crozier(o, r, x - 26, y, 78, -0.3, 10);
  const sp = frond(o, r, x, y, 440, 0.1, 25, 74, 10.5);
  // rhizome
  o.add('leaf', new Path().M(x - 34, y - 2).Q(x - 20, y - 9, x, y - 6).Q(x + 24, y - 9, x + 40, y - 1).Q(x + 22, y + 7, x, y + 5).Q(x - 22, y + 8, x - 34, y - 2).Z());
  o.add('hair', new Path().M(x - 22, y - 1).L(x - 12, y + 1).M(x - 4, y - 2).L(x + 8, y).M(x + 16, y - 3).L(x + 28, y));
  roots(o, x - 18, y + 4, r, 7, 22);
  roots(o, x + 14, y + 4, r, 8, 26);
  for (const t of [0.07, 0.3]) { const [ax, ay, adx, ady] = sp.at(t); tape(o, ax, ay, Math.atan2(ady, adx), r, 20); }
  return { viewBox: '0 0 300 500', parts: o.parts };
}

/** What a 404 leaves behind: the mounting strips and a few crumbs. */
export function missingSpecimen(): Specimen {
  const r = mulberry(404);
  const o = new Out();
  tape(o, 58, 118, -1.5, r, 12);
  tape(o, 63, 74, -1.4, r, 11);
  tape(o, 70, 38, -1.3, r, 9);
  simpleLeaf(o, mat(84, 128, 0.5), 6, 1.8, r, 0);
  simpleLeaf(o, mat(40, 133, 2.6), 4.5, 1.5, r, 0);
  simpleLeaf(o, mat(92, 96, -0.6), 3.5, 1.2, r, 0);
  return { viewBox: '0 0 120 150', parts: o.parts };
}

/**
 * The margin vine of a long read: a stem running down the page with a leaf
 * of the entry's family at every node. 64 wide, as long as asked; the page
 * clips it to the article and draws it in as the reader scrolls.
 */
export function vine(key: string, family: Family, length: number): Vine {
  const r = mulberry(hash(key) ^ 0x7a11);
  const W = 64, cx = 25;
  const ph = r() * 6;
  const X = (y: number) => cx + Math.sin(y / 88 + ph) * 9 + Math.sin(y / 33 + ph * 2) * 2.6;
  let stem = `M${f(X(0))} 0`;
  for (let y = 14; y <= length; y += 14) stem += `L${f(X(y))} ${y}`;
  const nodes: VineNode[] = [];
  let y = 26 + r() * 20, side = r() < 0.5 ? 1 : -1, i = 0;
  const fam = family === 'crozier' ? 'fern' : family;
  while (y < length - 30) {
    const o = new Out();
    const x = X(y);
    const dirDown = Math.PI / 2;
    const out = dirDown - side * (0.95 + r() * 0.35); // outwards and a little down
    // leaves on the copy's side stay short; the outer ones run over the sheet's edge
    const k = side > 0 ? 0.6 : 1;
    if (fam === 'fern') {
      const h = (56 + r() * 18) * k;
      // a small frond: build it upright at the origin, then lay it along `out`
      const tmp = new Out();
      frond(tmp, r, 0, 0, h, (r() - 0.5) * 0.4, 8 + Math.floor(r() * 3), 15 * (k < 1 ? 0.8 : 1), 3.5);
      const m = mat(x, y, out + Math.PI / 2);
      for (const part of tmp.parts) o.add(part.c, retarget(part.d, m));
    } else if (fam === 'oak') {
      const st = 4;
      const bx = x + Math.cos(out) * st, by = y + Math.sin(out) * st;
      o.add('stem', new Path().M(x, y).L(bx, by));
      const L = (36 + r() * 10) * (k < 1 ? 0.8 : 1);
      oakLeaf(o, mat(bx, by, out + (r() - 0.5) * 0.3, 1, side), L, L * 0.31, r, r() < 0.4 ? 4 : 3);
      if (i % 3 === 1) acorn(o, mat(x, y, out + side * 1.5, 0.9), r);
    } else if (fam === 'maple') {
      const st = (11 + r() * 5) * k;
      const bx = x + Math.cos(out) * st, by = y + Math.sin(out) * st;
      o.add('stem', new Path().M(x, y).Q(x + Math.cos(out) * st * 0.5, y + Math.sin(out) * st * 0.5 - 2, bx, by));
      mapleLeaf(o, mat(bx, by, out + (r() - 0.5) * 0.3, 1, side), 21 + r() * 6, r);
      if (i % 3 === 2) samara(o, mat(x, y + 3, Math.PI / 2 + side * 0.9, 0.75), r);
    } else {
      // grass: a long blade off the node, hanging
      const h = (52 + r() * 18) * (k < 1 ? 0.75 : 1);
      const tx = x - side * h * 0.62, ty = y + h * 0.62;
      const qx = x - side * h * 0.5, qy = y - h * 0.08;
      o.add('leaf', new Path().M(x, y - 2.2).Q(qx, qy - 2, tx, ty).Q(qx + side * 2, qy + 3.5, x, y + 2.2).Z());
      o.add('vein', new Path().M(x, y).Q(qx + side, qy + 1, tx + side * 3, ty - 4));
      const h2 = new Path().M(x - 1.4, y + 0.4).L(x + 1.4, y - 0.4);
      o.add('hair', h2);
      if (i % 3 === 1) {
        const tmp = new Out();
        culm(tmp, r, 0, 0, 46, (r() - 0.5) * 0.3);
        const m = mat(x, y, Math.PI / 2 + side * 2.1 + Math.PI / 2);
        for (const part of tmp.parts) o.add(part.c, retarget(part.d, m));
      }
    }
    if (i % 4 === 3) tape(o, X(y + 22), y + 22, Math.PI / 2, r, 10);
    nodes.push({ at: y / length, parts: o.parts });
    y += 62 + r() * 34;
    side = -side;
    i++;
  }
  return { viewBox: `0 0 ${W} ${length}`, width: W, length, stem, nodes };
}

/** re-place absolute path data through a matrix (M, L, Q, C and Z only) */
function retarget(d: string, m: Mat): string {
  return d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, a: string, b: string) => {
    const x = Number(a), y = Number(b);
    return `${f(m[0] * x + m[2] * y + m[4])} ${f(m[1] * x + m[3] * y + m[5])}`;
  });
}

/** A small mark of each family, for the collection ribbons and ledgers (24×24). */
export function glyph(family: Family): Specimen {
  const r = mulberry(hash(family) ^ 0x91f);
  const o = new Out();
  if (family === 'fern' || family === 'crozier') frond(o, r, 9, 23, 22, 0.3, 6, 7.5, 2.2);
  else if (family === 'oak') { o.add('stem', new Path().M(4, 22).L(6, 19.5)); oakLeaf(o, mat(6, 19.5, -0.95), 20, 6.2, r, 3); }
  else if (family === 'maple') { o.add('stem', new Path().M(12, 23.5).L(12, 15)); mapleLeaf(o, mat(12, 15, -Math.PI / 2), 12.5, r); }
  else { for (const [sw, h] of [[-0.45, 15], [0.5, 17], [-0.12, 21], [0.2, 19]]) blade(o, r, 12 + sw * 3, 23, h, sw, 1.1); }
  return { viewBox: '0 0 24 24', parts: o.parts };
}

export const FAMILY_OF = { ml: 'fern', swe: 'oak', agents: 'maple', data: 'grass' } as const;
export const FAMILY_NAME: Record<Family, string> = {
  fern: 'ferns', oak: 'oaks', maple: 'maples', grass: 'grasses', crozier: 'unfurling',
};
