// The torn paper every station is written on, and the plank nailed across
// the top of the ones that carry a title. Plain JS so the same drawing serves
// Station.astro at build time and the rehype step that cuts a write-up into
// stations (rehype-legs.mjs).
//
// Geometry in a 600-wide box; sides at x=4 and x=596 at every seam so the
// three pieces (top tear, stretch middle, bottom tear) meet. Strokes are
// non-scaling, so stretching only moves the contours, never thickens the pen.

export function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);

const f = (n) => Math.round(n * 100) / 100;
const poly = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');

function tear(seed, base, amp, deep, n = 46) {
  const r = mulberry(seed);
  const x0 = 4, x1 = 596, step = (x1 - x0) / n;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const inner = i > 0 && i < n;
    const x = inner ? x0 + i * step + (r() - 0.5) * step * 0.6 : i === 0 ? x0 : x1;
    let y = base + (r() - 0.5) * amp;
    if (inner && r() < 0.13) y += deep * (r() < 0.5 ? 1 : -1) * (0.5 + r() * 0.5);
    pts.push([f(x), f(y)]);
  }
  return pts;
}

// The long edges: short runs that wander a pen-width or two off true, with
// the odd nick, so a tall sheet never turns back into a ruled text column.
function edge(seed, x, n) {
  const r = mulberry(seed);
  const pts = [[x, 0]];
  let drift = 0;
  for (let i = 1; i < n; i++) {
    const y = ((i + (r() - 0.5) * 0.7) / n) * 100;
    drift = drift * 0.55 + (r() - 0.5) * 3.2;
    let dx = drift;
    if (r() < 0.11) dx += (r() < 0.6 ? 1 : -1) * (x < 300 ? 1 : -1) * (2.6 + r() * 2.6);
    pts.push([f(x + dx), Math.round(y * 1000) / 1000]);
  }
  pts.push([x, 100]);
  return pts;
}

export const TOP_H = 40, BOT_H = 48;

/** One sheet's drawing. `runs` is how many cuts each long edge gets. */
export function paper(seed = 1, runs = 12) {
  const topTear = tear(seed * 13 + 11, 17, 7, 9);
  const botTear = tear(seed * 17 + 23, 27, 8, 10);
  const leftEdge = edge(seed * 7 + 37, 4, runs);
  const rightEdge = edge(seed * 5 + 53, 596, runs);
  return {
    topFill: `M4 ${TOP_H} ${poly(topTear).replace('M', 'L')} L596 ${TOP_H}Z`,
    topInk: `M4 ${TOP_H + 0.5} ${poly(topTear).replace('M', 'L')} L596 ${TOP_H + 0.5}`,
    pins: 'M14 23 a1.6 1.6 0 1 0 0.01 0Z M13 24.4 L11.6 29.2 M15.2 24.4 L16 29 M586 22.8 a1.6 1.6 0 1 0 0.01 0Z M585 24.2 L583.6 29 M587.2 24.2 L588 28.8',
    midFill: `${poly(leftEdge)} ${poly([...rightEdge].reverse()).replace('M', 'L')}Z`,
    midInk: `${poly(leftEdge)} ${poly(rightEdge)}`,
    botFill: `M4 0 L596 0 ${poly([...botTear].reverse()).replace('M', 'L')}Z`,
    botInk: `M596 -0.5 ${poly([...botTear].reverse()).replace('M', 'L')} L4 -0.5`,
  };
}

/** A hand-cut plank in a 400 x 17.5 box, stretched to its station. */
export function plank(seed = 1) {
  const r = mulberry(seed * 29 + 5);
  const j = (a = 0.9) => (r() - 0.5) * a;
  const W = 400, H = 17.5;
  return {
    d: `M0 ${f(0.8 + j())} Q${W * 0.5} ${f(0.1 + j(0.6))} ${W} ${f(0.7 + j())} L${W} ${f(H - 0.7 + j())} Q${W * 0.5} ${f(H - 0.1 + j(0.6))} 0 ${f(H - 0.8 + j())}Z`,
    // The grain keeps to the plank's edges, clear of the lettering band in
    // the middle, so no line ever runs through a name or a date.
    grain: `M16 ${f(2.3 + j(0.3))} Q90 ${f(2.6 + j(0.5))} 176 ${f(2.2)} M232 ${f(2.4)} L${W - 18} ${f(2.2 + j(0.3))} M26 ${f(15.4 + j(0.3))} L140 ${f(15.6)} M178 ${f(15.5)} Q286 ${f(15.2 + j(0.5))} ${W - 24} ${f(15.6 + j(0.3))}`,
    nail: `M7 ${f(H / 2 - 1.1)} a1.1 1.1 0 1 0 0.01 0Z M${W - 7} ${f(H / 2 - 1.1)} a1.1 1.1 0 1 0 0.01 0Z`,
  };
}

// The two stakes a sheet is pinned to: a chamfered head showing above the
// top tear and a foot in the grass below the bottom one.
export const STAKE_HEAD = 'M1.5 24 L1.5 4.2 L5 0.9 L8.5 4.2 L8.5 24';
export const STAKE_FOOT = 'M11.5 0 L11.5 25 Q15 27 18.5 25 L18.5 0';
export const STAKE_GRASS = 'M4 30 Q7 25 7.5 19 M8.5 31 Q10.5 27 10 23 M21 31 Q20 26 22.5 21 M25.5 30 Q25 26 28 22 M14 32 Q15 29 14.5 26.5';

// The four painted blazes, one per trail, in a 12 x 12 box.
export const BLAZES = {
  home: 'M6 1.6 a4.4 4.4 0 1 0 0.01 0Z',
  experience: 'M6 0.9 L11 6 L6 11.1 L1 6Z',
  blogs: 'M6 1.3 L11.2 10.4 L0.8 10.4Z',
  classes: 'M1.6 3.4 L10.4 3.4 L10.4 8.6 L1.6 8.6Z',
  none: 'M2 2 L10 10 M10 2 L2 10',
};
