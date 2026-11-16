// The pen for everything below the grass line. All of it is generated at
// build time from seeds into a few long SVG paths (never thousands of small
// elements), in the same hand as the forest above: wavering outlines, short
// hatch strokes on the shadow side, no fills except paper, wood and the dark
// of a hollow.

export function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);
export const f = (n: number) => Math.round(n * 10) / 10;

type Pt = [number, number];

/** A closed smooth curve through the points (quadratics through midpoints). */
export function smoothClosed(pts: Pt[]): string {
  const n = pts.length;
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const m0 = mid(pts[n - 1], pts[0]);
  let d = `M${f(m0[0])} ${f(m0[1])}`;
  for (let i = 0; i < n; i++) {
    const p = pts[i], m = mid(p, pts[(i + 1) % n]);
    d += `Q${f(p[0])} ${f(p[1])} ${f(m[0])} ${f(m[1])}`;
  }
  return d + 'Z';
}

/** An open smooth curve through the points. */
export function smoothOpen(pts: Pt[]): string {
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], q = pts[i + 1];
    const last = i === pts.length - 2;
    const mx = last ? q[0] : (p[0] + q[0]) / 2, my = last ? q[1] : (p[1] + q[1]) / 2;
    d += `Q${f(p[0])} ${f(p[1])} ${f(mx)} ${f(my)}`;
  }
  if (pts.length === 2) d += `L${f(pts[1][0])} ${f(pts[1][1])}`;
  return d;
}

export interface Blob {
  /** the wall: a closed path */
  d: string;
  /** shadow hatching in the earth just outside the wall */
  hatch: string;
  /** a few loose crumbs and pebbles bedded in the wall */
  crumbs: string;
}

/**
 * A dug-out chamber: a rounded box whose wall wanders. Drawn in a w x h box
 * with the wall `m` inside it, so the hatching has room outside the wall.
 */
export function blob(seed: number, w: number, h: number, o: { r?: number; wob?: number; m?: number; step?: number } = {}): Blob {
  const rnd = mulberry(seed);
  const m = o.m ?? 16;
  const r = Math.min(o.r ?? 70, (Math.min(w, h) - 2 * m) / 2);
  const wob = o.wob ?? 7;
  const step = o.step ?? 46;
  const x0 = m, y0 = m, x1 = w - m, y1 = h - m;

  // Perimeter samples of the rounded rectangle, with outward normals.
  const samples: { p: Pt; n: Pt }[] = [];
  const line = (ax: number, ay: number, bx: number, by: number, nx: number, ny: number) => {
    const len = Math.hypot(bx - ax, by - ay), k = Math.max(1, Math.round(len / step));
    for (let i = 0; i < k; i++) samples.push({ p: [ax + ((bx - ax) * i) / k, ay + ((by - ay) * i) / k], n: [nx, ny] });
  };
  const arc = (cx: number, cy: number, a0: number) => {
    const k = Math.max(2, Math.round((r * Math.PI) / 2 / step));
    for (let i = 0; i < k; i++) {
      const a = a0 + ((Math.PI / 2) * i) / k;
      samples.push({ p: [cx + Math.cos(a) * r, cy + Math.sin(a) * r], n: [Math.cos(a), Math.sin(a)] });
    }
  };
  line(x0 + r, y0, x1 - r, y0, 0, -1);
  arc(x1 - r, y0 + r, -Math.PI / 2);
  line(x1, y0 + r, x1, y1 - r, 1, 0);
  arc(x1 - r, y1 - r, 0);
  line(x1 - r, y1, x0 + r, y1, 0, 1);
  arc(x0 + r, y1 - r, Math.PI / 2);
  line(x0, y1 - r, x0, y0 + r, -1, 0);
  arc(x0 + r, y0 + r, Math.PI);

  const ph1 = rnd() * 9, ph2 = rnd() * 9, n = samples.length;
  const pts: Pt[] = samples.map((s, i) => {
    const a = (i / n) * Math.PI * 2;
    const off = (Math.sin(a * 5 + ph1) * 0.5 + Math.sin(a * 11 + ph2) * 0.3 + (rnd() - 0.5) * 0.9) * wob;
    return [s.p[0] + s.n[0] * off, s.p[1] + s.n[1] * off];
  });

  let hatch = '', crumbs = '';
  for (let i = 0; i < n; i++) {
    const s = samples[i], p = pts[i];
    // Shade below and to the right (the light comes from upper left), in
    // little runs of parallel strokes with gaps between the runs.
    const shade = s.n[1] * 0.75 + s.n[0] * 0.45;
    const run = Math.sin(i * 0.9 + ph1) > -0.25;
    if (shade > 0.1 && run) {
      for (let k = 0; k < 3; k++) {
        const t = (k + rnd() * 0.5) / 3;
        const q = pts[(i + 1) % n];
        const bx = p[0] + (q[0] - p[0]) * t, by = p[1] + (q[1] - p[1]) * t;
        const len = (3.5 + rnd() * 6) * (0.5 + shade);
        const sx = bx + s.n[0] * 2.4, sy = by + s.n[1] * 2.4;
        hatch += `M${f(sx)} ${f(sy)}l${f(s.n[0] * len + 1.6)} ${f(s.n[1] * len + 1.2)}`;
      }
    } else if (rnd() < 0.3) {
      const d = 4 + rnd() * 6, cx = p[0] + s.n[0] * d, cy = p[1] + s.n[1] * d, rr = 1 + rnd() * 1.6;
      crumbs += `M${f(cx - rr)} ${f(cy)}a${f(rr)} ${f(rr * 0.75)} 0 1 0 ${f(rr * 2)} 0a${f(rr)} ${f(rr * 0.75)} 0 1 0 ${f(-rr * 2)} 0`;
    }
  }
  return { d: smoothClosed(pts), hatch, crumbs };
}

/** One wall of a tunnel or shaft: a wandering line from (x,0) to (x,len). */
export function wall(seed: number, x: number, len: number, runs: number, wob = 3, side: 1 | -1 = 1): { pts: Pt[]; hatch: string } {
  const rnd = mulberry(seed);
  const pts: Pt[] = [[x, 0]];
  let drift = 0, hatch = '';
  for (let i = 1; i < runs; i++) {
    const y = ((i + (rnd() - 0.5) * 0.6) / runs) * len;
    drift = drift * 0.6 + (rnd() - 0.5) * wob * 1.6;
    let dx = drift;
    if (rnd() < 0.12) dx += side * (wob * 0.8 + rnd() * wob);
    pts.push([f(x + dx), Math.round(y * 100) / 100]);
    if (side > 0 ? rnd() < 0.5 : rnd() < 0.14) {
      const l = 3 + rnd() * 5;
      hatch += `M${f(x + dx + side * 2.2)} ${f(y)}l${f(side * l)} ${f(l * 0.25)}`;
    }
  }
  pts.push([x, len]);
  return { pts, hatch };
}

export const poly = (pts: Pt[]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('');

/** A root system hanging from (0,0): a taproot and side roots, in three pen widths. */
export function roots(seed: number, depth = 300, spread = 150): { thick: string; mid: string; fine: string } {
  const rnd = mulberry(seed);
  let thick = '', mid = '', fine = '';
  const strand = (x: number, y: number, ang: number, len: number, level: number) => {
    const pts: Pt[] = [[x, y]];
    const segs = Math.max(3, Math.round(len / 26));
    let a = ang, cx = x, cy = y;
    for (let i = 0; i < segs; i++) {
      a += (rnd() - 0.5) * 0.55 + (Math.PI / 2 - a) * 0.08;
      const l = len / segs;
      cx += Math.cos(a) * l; cy += Math.sin(a) * l;
      cx = Math.max(-spread, Math.min(spread, cx));
      pts.push([cx, cy]);
      if (level < 2 && i > 0 && rnd() < (level === 0 ? 0.75 : 0.4)) {
        const dir = rnd() < 0.5 ? -1 : 1;
        strand(cx, cy, a + dir * (0.5 + rnd() * 0.7), len * (0.3 + rnd() * 0.3), level + 1);
      }
    }
    const d = smoothOpen(pts);
    if (level === 0) thick += d; else if (level === 1) mid += d; else fine += d;
  };
  strand(-4, 0, Math.PI / 2 + (rnd() - 0.5) * 0.3, depth, 0);
  strand(-10, 0, Math.PI / 2 + 0.75 + rnd() * 0.3, depth * 0.55, 1);
  strand(8, 0, Math.PI / 2 - 0.75 - rnd() * 0.3, depth * 0.6, 1);
  strand(3, 0, Math.PI / 2 - 0.25, depth * 0.5, 1);
  return { thick, mid, fine };
}

/** A stone: a lumpy outline with a few shading strokes on its lower right. */
export function stone(rnd: () => number, cx: number, cy: number, rx: number, ry: number): { d: string; shade: string } {
  const n = 7, pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.3;
    const k = 0.82 + rnd() * 0.3;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  let shade = '';
  const s = Math.max(2, Math.round(rx / 5));
  for (let i = 0; i < s; i++) {
    const t = (i + 0.5) / s;
    const x = cx + rx * (0.05 + t * 0.6), y = cy + ry * (0.75 - t * 0.5);
    shade += `M${f(x)} ${f(y)}l${f(-rx * 0.22)} ${f(ry * 0.3)}`;
  }
  return { d: smoothClosed(pts), shade };
}

const INK = '#9a968e';

/**
 * The earth itself, as two tiles of different sizes laid over each other so
 * the repeat never lines up: fine grain (stipple and short strata dashes) and
 * a coarse one (stones, a snail shell, a worm, an old bone). CSS backgrounds,
 * so a page of any length costs one cached tile each.
 */
export function soilTiles(): { fine: string; coarse: string } {
  const uri = (w: number, h: number, body: string) =>
    `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" stroke="${INK}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`)}")`;

  // Fine grain. Everything keeps clear of the tile edge so nothing is cut.
  let rnd = mulberry(4101);
  const FW = 760, FH = 620;
  let dots = '', dashes = '';
  for (let i = 0; i < 210; i++) {
    const x = 6 + rnd() * (FW - 12), y = 6 + rnd() * (FH - 12);
    dots += `M${f(x)} ${f(y)}h0.01`;
  }
  for (let i = 0; i < 64; i++) {
    const x = 8 + rnd() * (FW - 40), y = 8 + rnd() * (FH - 16), l = 6 + rnd() * 16;
    dashes += `M${f(x)} ${f(y)}q${f(l / 2)} ${f((rnd() - 0.5) * 3)} ${f(l)} ${f((rnd() - 0.5) * 2)}`;
    if (rnd() < 0.4) dashes += `M${f(x + 3)} ${f(y + 3.5)}l${f(l * 0.5)} 0.4`;
  }
  const fine = uri(FW, FH,
    `<path d="${dots}" stroke-width="1.5" opacity="0.5"/><path d="${dashes}" stroke-width="0.8" opacity="0.3"/>`);

  // Coarse: stones and the odd buried thing.
  rnd = mulberry(977);
  const CW = 980, CH = 760;
  let stones = '', shades = '', small = '';
  const spots: Pt[] = [[120, 90], [520, 60], [830, 200], [300, 300], [700, 420], [90, 520], [470, 600], [880, 640], [640, 180], [240, 690]];
  for (const [sx, sy] of spots) {
    const k = 1 + Math.floor(rnd() * 3);
    for (let j = 0; j < k; j++) {
      const rx = 7 + rnd() * 15, ry = rx * (0.55 + rnd() * 0.25);
      const s = stone(rnd, sx + (rnd() - 0.5) * 70, sy + (rnd() - 0.5) * 44, rx, ry);
      stones += s.d; shades += s.shade;
    }
  }
  for (let i = 0; i < 26; i++) {
    const x = 20 + rnd() * (CW - 40), y = 20 + rnd() * (CH - 40), r = 1.6 + rnd() * 2.4;
    small += `M${f(x - r)} ${f(y)}a${f(r)} ${f(r * 0.7)} 0 1 0 ${f(r * 2)} 0a${f(r)} ${f(r * 0.7)} 0 1 0 ${f(-r * 2)} 0`;
  }
  // a snail shell, a worm, a bone, a buried acorn
  const shell = 'M400 448c6-10 22-9 25 3 3 13-12 20-21 13-8-6-5-17 4-18 8-1 12 8 7 12-4 3-9 0-8-4M404 464l-16 3';
  const worm = 'M756 86q10-12 22-2t22-2q8-8 18 0M815 80l3 4';
  const bone = 'M156 318l44 16M152 314a4 4 0 1 1 4 6a4 4 0 1 1-6-2M204 332a4 4 0 1 1-4 6a4 4 0 1 1 6-2';
  const acorn = 'M596 690c-7 1-10 9-6 16 4 6 12 6 15-1 3-7-2-15-9-15ZM588 696q8-6 17 0M597 690l2-5';
  const coarse = uri(CW, CH,
    `<path d="${stones}" stroke-width="1" opacity="0.42"/><path d="${shades}" stroke-width="0.7" opacity="0.32"/>` +
    `<path d="${small}" stroke-width="0.8" opacity="0.3"/><path d="${shell}${worm}${bone}${acorn}" stroke-width="0.9" opacity="0.38"/>`);

  return { fine, coarse };
}
