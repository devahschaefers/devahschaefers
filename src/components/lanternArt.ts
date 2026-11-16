// Drawn parts for the work lanterns (Lanterns.astro): the bough they hang
// from and the paper tags under them. Generated once at build time with
// fixed seeds, so every visit gets the same hand-cut shapes.

export function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const f = (n: number) => Math.round(n * 100) / 100;

type Pt = [number, number];
const poly = (pts: Pt[]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f(x)} ${f(y)}`).join(' ');

// ── Paper tags ──────────────────────────────────────────────────────────
// Three pieces in 200-wide boxes (LanternPaper.astro): a top with the
// corners cut off like a shipping tag (200 x 20), sides a hair off true
// (200 x 100, stretched to the tag's height) and a torn bottom (200 x 20).
// Sides sit at x = 1 and 199 at every seam so the pieces meet. `slant`
// drops the top edge and the tear toward one side (in box units, right side
// lower when positive), so a tag looks turned on its tie while its words
// stay level: a rotated tag is a rotated layer, which a browser without a
// GPU composites at a cost every frame next to the rocking lanterns.

export interface TagPaper {
  topFill: string; topInk: string;
  midFill: string; midInk: string;
  botFill: string; botInk: string;
}

export function tagPaper(seed: number, { runs = 4, tears = 14, slant = 0 } = {}): TagPaper {
  const r = mulberry(seed);
  const j = (a: number) => (r() - 0.5) * a;
  const sl = (x: number) => (slant * (x - 100)) / 198;

  const top: Pt[] = [
    [1, 20],
    [1, 15 + sl(1) + j(3)],
    [15 + j(5), 3.6 + sl(15) + j(1.2)],
    [70 + j(30), 3.1 + sl(70) + j(1.2)],
    [130 + j(30), 3.5 + sl(130) + j(1.2)],
    [185 + j(5), 3.6 + sl(185) + j(1.2)],
    [199, 15 + sl(199) + j(3)],
    [199, 20],
  ];

  const side = (x: number, inward: number): Pt[] => {
    const pts: Pt[] = [[x, 0]];
    let drift = 0;
    for (let i = 1; i < runs; i++) {
      drift = drift * 0.5 + j(1.6);
      let dx = drift;
      if (r() < 0.16) dx += inward * (1.2 + r() * 1.4);
      pts.push([x + dx, ((i + j(0.6)) / runs) * 100]);
    }
    pts.push([x, 100]);
    return pts;
  };
  const left = side(1, 1), right = side(199, -1);

  const bot: Pt[] = [[1, 0], [1, 8 + sl(1) + j(3)]];
  for (let i = 1; i < tears; i++) {
    const x = (i / tears) * 198 + 1 + j((198 / tears) * 0.5);
    let y = 9 + sl(x) + j(5);
    if (r() < 0.2) y += r() < 0.5 ? 4 : -3.5;
    bot.push([x, Math.min(18.5, Math.max(2.5, y))]);
  }
  bot.push([199, 8 + sl(199) + j(3)], [199, 0]);

  return {
    topFill: `${poly(top)}Z`,
    topInk: poly(top),
    midFill: `${poly(left)} ${poly([...right].reverse()).replace('M', 'L')}Z`,
    midInk: `${poly(left)} ${poly(right)}`,
    botFill: `${poly(bot)}Z`,
    botInk: poly(bot),
  };
}

// ── The bough ───────────────────────────────────────────────────────────
// One limb in a 1000 x 64 box, 1 unit = 1px tall: it comes down out of the
// canopy at the left (where the nearest trunk stands), sags across the
// clearing with a few bends and knots, thins, and forks at the far end into
// two leafy twigs. The box is stretched sideways to the page; strings tie on
// at y = 27, which is inside the limb everywhere the lanterns hang.

type Knot = [number, number, number];

function spline(keys: Knot[], steps = 10): Knot[] {
  const out: Knot[] = [];
  for (let i = 0; i < keys.length - 1; i++) {
    const p0 = keys[Math.max(0, i - 1)], p1 = keys[i], p2 = keys[i + 1], p3 = keys[Math.min(keys.length - 1, i + 2)];
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      const c = (k: number) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
      out.push([c(0), c(1), c(2)]);
    }
  }
  out.push(keys[keys.length - 1]);
  return out;
}

/** A tapered branch: the fill, and its two edges as open ink lines. */
function limb(keys: Knot[], r: () => number, wobble = 0.35, steps = 10) {
  const c = spline(keys, steps);
  const a: Pt[] = [], b: Pt[] = [];
  for (let i = 0; i < c.length; i++) {
    const p = c[Math.max(0, i - 1)], q = c[Math.min(c.length - 1, i + 1)];
    let dx = q[0] - p[0], dy = q[1] - p[1];
    const l = Math.hypot(dx, dy) || 1;
    dx /= l; dy /= l;
    const h = c[i][2] / 2;
    const w1 = (r() - 0.5) * wobble * Math.min(1, h), w2 = (r() - 0.5) * wobble * Math.min(1, h);
    a.push([c[i][0] + dy * (h + w1), c[i][1] - dx * (h + w1)]);
    b.push([c[i][0] - dy * (h + w2), c[i][1] + dx * (h + w2)]);
  }
  return {
    fill: `${poly(a)} ${poly([...b].reverse()).replace('M', 'L')}Z`,
    ink: `${poly(a)} ${poly(b)}`,
    centre: c,
  };
}

function leaf(x: number, y: number, ang: number, len: number) {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const at = (u: number, v: number): Pt => [x + u * ca - v * sa, y + u * sa + v * ca];
  const tip = at(len, 0), s1 = at(len * 0.45, len * 0.34), s2 = at(len * 0.5, -len * 0.3);
  const pt = (p: Pt) => `${f(p[0])} ${f(p[1])}`;
  const outline = `M${pt([x, y])} Q${pt(s1)} ${pt(tip)} Q${pt(s2)} ${pt([x, y])}Z`;
  const rib = `M${pt([x, y])} L${pt(at(len * 0.82, 0))}`;
  return { outline, rib };
}

// The limb's centreline: x, y, thickness. Each bend is a few degrees, the
// way a limb kinks where it once forked.
const LIMB: Knot[] = [
  [-30, -24, 34], [30, -3, 29], [95, 14, 23.5], [165, 25, 19.5], [245, 30, 17.6], [330, 25.5, 16.2],
  [415, 21.5, 14.8], [495, 26.5, 13.6], [570, 33.5, 12.4], [650, 31.5, 11], [735, 24, 9.6], [805, 25.5, 8.4],
  [860, 29, 7], [905, 27.5, 4.4], [925, 26.8, 1],
];
const LIMB_LINE = spline(LIMB, 12);

/** Where the limb's centreline is at x (box units), for tying strings on. */
export function boughY(x: number) {
  const c = LIMB_LINE;
  for (let i = 1; i < c.length; i++) {
    if (c[i][0] >= x) {
      const a = c[i - 1], b = c[i];
      const t = (x - a[0]) / (b[0] - a[0] || 1);
      return a[1] + (b[1] - a[1]) * t;
    }
  }
  return c[c.length - 1][1];
}

export function bough() {
  const r = mulberry(91);
  const main = limb([
    ...LIMB,
  ], r, 0.5, 12);

  // twigs: drawn under the limb, so their roots disappear into it
  const twigSpecs: Knot[][] = [
    [[884, 25.6, 4.6], [920, 18, 3], [955, 10.5, 1.9], [990, 3.5, 0.6]],     // the fork, upper
    [[890, 27.6, 4.2], [930, 31, 2.8], [965, 30, 1.7], [1002, 25.5, 0.6]],   // the fork, lower
    [[322, 26.5, 4.4], [336, 16, 3], [352, 7, 1.6], [366, -1, 0.5]],         // up off the middle
    [[602, 33.5, 3.6], [618, 41, 2.4], [636, 46, 1.4], [652, 48.5, 0.5]],    // hanging down
    [[742, 24, 3.4], [762, 15, 2.2], [782, 9, 1.2], [796, 6, 0.4]],          // up near the end
  ];
  const twigs = twigSpecs.map((k) => limb(k, r, 0.25, 6));

  // a broken-off stub on the thick part, cut square
  const stub = limb([[118, 16, 8], [126, 6, 6.6], [131, -1.5, 5.6]], r, 0.2, 4);
  const stubEnd = (() => {
    const c = stub.centre[stub.centre.length - 1];
    return `M${f(c[0] - 2.9)} ${f(c[1] - 0.6)} Q${f(c[0])} ${f(c[1] - 2.2)} ${f(c[0] + 2.9)} ${f(c[1] + 0.6)} M${f(c[0] - 1.4)} ${f(c[1])} a1.2 0.7 0 1 0 2.6 0.4`;
  })();

  // knots: an eye in the bark and the ring round it
  const knot = (x: number, y: number, rx: number, ry: number) =>
    `M${f(x - rx)} ${f(y)} a${rx} ${ry} 0 1 0 ${f(rx * 2)} 0 a${rx} ${ry} 0 1 0 ${f(-rx * 2)} 0 M${f(x - rx * 0.4)} ${f(y + ry * 0.1)} q${f(rx * 0.4)} ${f(-ry * 0.8)} ${f(rx * 0.8)} 0`;
  const knots = knot(212, 27.4, 5.6, 3) + ' ' + knot(538, 31.6, 4.2, 2.3) + ' ' + knot(70, 7, 5.2, 3);

  // bark: short strokes along the limb, thinning out toward the tip
  let bark = '';
  const c = main.centre;
  for (let i = 2; i < c.length - 8; i++) {
    if (r() > 0.55) continue;
    const [x, y, th] = c[i];
    const p = c[i + 1];
    const dx = p[0] - x, dy = p[1] - y, l = Math.hypot(dx, dy) || 1;
    const off = (r() - 0.5) * th * 0.55;
    const len = 6 + r() * 12;
    const sx = x - (dy / l) * off, sy = y + (dx / l) * off;
    bark += `M${f(sx)} ${f(sy)} l${f((dx / l) * len)} ${f((dy / l) * len + (r() - 0.5) * 0.6)} `;
  }

  // leaves where the twigs end
  const leaves = [
    leaf(990, 3.5, -0.5, 13), leaf(960, 10, -1.5, 10), leaf(1002, 25.5, 0.25, 12), leaf(972, 30, 1.2, 9),
    leaf(366, -1, -1.0, 11), leaf(652, 48.5, 0.6, 10), leaf(796, 6, -0.7, 10),
  ];

  return {
    wood: main.fill,
    woodInk: main.ink,
    twigFill: twigs.map((t) => t.fill).join(' ') + ' ' + stub.fill,
    twigInk: twigs.map((t) => t.ink).join(' ') + ' ' + stub.ink + ' ' + stubEnd,
    knots,
    bark,
    leaves: leaves.map((l) => l.outline).join(' '),
    ribs: leaves.map((l) => l.rib).join(' '),
  };
}
