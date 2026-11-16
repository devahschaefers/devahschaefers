// Pen work for the tall tree, generated at build time with fixed seeds: the
// bark tile the trunk repeats, the boughs, the hung boards, the papers, the
// leaves. Everything is path data for inline SVG; strokes are set in CSS so
// the drawing takes the night's ink like the rest of the forest.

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
const TAU = Math.PI * 2;

// ── Bark ────────────────────────────────────────────────────────────────────
// One tile of trunk, `w` wide and `T` tall, that repeats up the page. The two
// edges wander on sines with whole periods in the tile, so the tile meets
// itself; nothing else crosses the seam.

export interface Bark {
  w: number;
  T: number;
  fill: string;
  edges: string;
  grain: string;
  fine: string;
  hatch: string;
  knots: string;
}

export function bark(w: number, seed: number, T = 660): Bark {
  const r = mulberry(seed);
  const amp = Math.min(4.5, w * 0.03);
  const ph = [r() * TAU, r() * TAU, r() * TAU, r() * TAU];
  const wob = (y: number, k: number) =>
    amp * (Math.sin((y / T) * TAU * 2 + ph[k]) * 0.62 + Math.sin((y / T) * TAU * 5 + ph[k + 1]) * 0.38);
  const inset = amp + 1.5;
  const L = (y: number) => inset + wob(y, 0);
  const R = (y: number) => w - inset + wob(y, 2);

  const left: string[] = [], right: string[] = [];
  for (let y = -2; y <= T + 2; y += 6) {
    left.push(`${f(L(y))} ${y}`);
    right.push(`${f(R(y))} ${y}`);
  }
  const edges = `M${left.join('L')} M${right.join('L')}`;
  const fill = `M${left.join('L')}L${[...right].reverse().join('L')}Z`;

  // Knots first, so the grain can part around them.
  const knots: string[] = [];
  const eyes: [number, number][] = [];
  const nK = w > 120 ? 2 : 1;
  for (let i = 0; i < nK; i++) {
    const kx = w * (0.3 + r() * 0.4), ky = T * ((i + 0.25 + r() * 0.5) / nK);
    const s = (0.75 + r() * 0.5) * Math.min(1, w / 130);
    eyes.push([kx, ky]);
    knots.push(
      `M${f(kx)} ${f(ky - 24 * s)}C${f(kx - 17 * s)} ${f(ky - 11 * s)} ${f(kx - 13 * s)} ${f(ky + 18 * s)} ${f(kx)} ${f(ky + 23 * s)}` +
      `C${f(kx + 15 * s)} ${f(ky + 7 * s)} ${f(kx + 11 * s)} ${f(ky - 14 * s)} ${f(kx)} ${f(ky - 24 * s)}Z` +
      `M${f(kx)} ${f(ky - 13 * s)}Q${f(kx - 8 * s)} ${f(ky - 3 * s)} ${f(kx)} ${f(ky + 9 * s)}Q${f(kx + 8 * s)} ${f(ky - 3 * s)} ${f(kx)} ${f(ky - 13 * s)}Z` +
      `M${f(kx)} ${f(ky - 6 * s)}q${f(-4 * s)} ${f(5 * s)} 0 ${f(9 * s)}` +
      `M${f(kx - 20 * s)} ${f(ky - 18 * s)}q${f(-10 * s)} ${f(23 * s)} 0 ${f(40 * s)}` +
      `M${f(kx + 19 * s)} ${f(ky - 12 * s)}q${f(8 * s)} ${f(16 * s)} ${f(-1 * s)} ${f(32 * s)}`,
    );
  }
  const nearEye = (x: number, y0: number, y1: number) =>
    eyes.some(([kx, ky]) => Math.abs(x - kx) < 26 && y1 > ky - 34 && y0 < ky + 34);

  // Furrows: broken S-curves running with the trunk.
  const grain: string[] = [], fine: string[] = [];
  const cols = Math.max(3, Math.round(w / 12));
  for (let c = 0; c < cols; c++) {
    const x0 = inset + 7 + ((w - 2 * inset - 14) * (c + 0.5)) / cols;
    let y = 8 + r() * 70;
    while (y < T - 30) {
      const len = Math.min(34 + r() * 120, T - 8 - y);
      const x = x0 + (r() - 0.5) * 7;
      if (len > 16 && !nearEye(x, y, y + len)) {
        const a = (r() - 0.5) * 9, b = (r() - 0.5) * 5;
        const d = `M${f(x)} ${f(y)}q${f(a)} ${f(len * 0.3)} ${f(b)} ${f(len * 0.52)}t${f(-b * 0.6)} ${f(len * 0.48)}`;
        (r() < 0.42 ? grain : fine).push(d);
        if (r() < 0.3) fine.push(`M${f(x + 2)} ${f(y + len * 0.2)}l${f(-2.5 - r() * 2)} ${f(9 + r() * 8)}`);
      }
      y += len + 16 + r() * 60;
    }
  }

  // Shadow down the right-hand side (the light is upper left): bands of
  // hatching, heavier in some stretches than others.
  const hatch: string[] = [];
  let y = 4;
  while (y < T - 6) {
    const band = 50 + r() * 120;
    const dense = r() < 0.6;
    for (let yy = y; yy < Math.min(y + band, T - 8); yy += dense ? 4.6 + r() * 2.2 : 9 + r() * 6) {
      const reach = (dense ? 7 + r() * 13 : 4 + r() * 6) * Math.min(1, w / 140);
      hatch.push(`M${f(R(yy) - 0.8)} ${f(yy)}l${f(-reach)} ${f(reach * (0.5 + r() * 0.25))}`);
    }
    y += band + 14 + r() * 50;
  }
  // and a few ticks along the lit side
  for (let yy = 10 + r() * 30; yy < T - 10; yy += 26 + r() * 60) {
    hatch.push(`M${f(L(yy) + 1)} ${f(yy)}l${f(3 + r() * 4)} ${f(2 + r() * 3)}`);
  }

  return { w, T, fill, edges, grain: grain.join(''), fine: fine.join(''), hatch: hatch.join(''), knots: knots.join('') };
}

// The shoulder where a trunk steps in to the narrower one above it.
// Box is `lw` wide and `h` tall; the upper trunk (`uw`) is centred.
export function collar(lw: number, uw: number, h: number, seed: number) {
  const r = mulberry(seed);
  const a = (lw - uw) / 2;
  const il = Math.min(4.5, lw * 0.03) + 1.5, iu = Math.min(4.5, uw * 0.03) + 1.5;
  const lx0 = a + iu, lx1 = il, rx0 = lw - a - iu, rx1 = lw - il;
  const left = `M${f(lx0)} -1C${f(lx0 + r())} ${f(h * 0.55)} ${f(lx1 + 2)} ${f(h * 0.45)} ${f(lx1)} ${h + 1}`;
  const right = `M${f(rx0)} -1C${f(rx0 - r())} ${f(h * 0.55)} ${f(rx1 - 2)} ${f(h * 0.45)} ${f(rx1)} ${h + 1}`;
  const fill = `${left}L${f(rx1)} ${h + 1}C${f(rx1 - 2)} ${f(h * 0.45)} ${f(rx0 - 1)} ${f(h * 0.55)} ${f(rx0)} -1Z`;
  return { fill, edges: `${left}${right}` };
}

// ── The foot of the tree ────────────────────────────────────────────────────
// The trunk flares into roots. Box: `w + 2 * spread` wide, `h` tall, trunk
// centred at the top, ground along the bottom.
export function roots(w: number, spread: number, h: number, seed: number) {
  const r = mulberry(seed);
  const W = w + spread * 2;
  const inset = Math.min(4.5, w * 0.03) + 1.5;
  const xl = spread + inset, xr = spread + w - inset;
  const left = `M${f(xl)} -1C${f(xl - 2)} ${f(h * 0.5)} ${f(xl - spread * 0.28)} ${f(h * 0.8)} ${f(xl - spread * 0.62)} ${f(h * 0.9)}Q${f(spread * 0.16)} ${f(h * 0.97)} 4 ${h}`;
  const right = `M${f(xr)} -1C${f(xr + 3)} ${f(h * 0.52)} ${f(xr + spread * 0.3)} ${f(h * 0.78)} ${f(xr + spread * 0.66)} ${f(h * 0.9)}Q${f(W - spread * 0.14)} ${f(h * 0.96)} ${W - 4} ${h}`;
  // the bottom edge dips between the roots
  const n = 9;
  const base: string[] = [];
  for (let i = 1; i < n; i++) {
    const x = 4 + ((W - 8) * i) / n + (r() - 0.5) * 10;
    base.push(`${f(x)} ${f(h - (i % 2 ? 1 + r() * 3 : 7 + r() * 9))}`);
  }
  const fill = `${left}L${base.join('L')}L${W - 4} ${h}` +
    `Q${f(W - spread * 0.14)} ${f(h * 0.96)} ${f(xr + spread * 0.66)} ${f(h * 0.9)}C${f(xr + spread * 0.3)} ${f(h * 0.78)} ${f(xr + 3)} ${f(h * 0.52)} ${f(xr)} -1Z`;
  // ridges where the roots rise out of the trunk, and hatching in their lee
  const ridges: string[] = [], hatch: string[] = [];
  for (const [fx, dx] of [[0.22, -0.34], [0.46, -0.1], [0.66, 0.2], [0.86, 0.42]] as const) {
    const x0 = spread + w * fx, x1 = x0 + spread * dx * 2.1;
    const top = h * (0.18 + r() * 0.2);
    ridges.push(`M${f(x0)} ${f(top)}C${f(x0 + (r() - 0.5) * 6)} ${f(h * 0.6)} ${f((x0 + x1) / 2)} ${f(h * 0.8)} ${f(x1)} ${f(h - 3 - r() * 4)}`);
    for (let k = 0; k < 9; k++) {
      const t = 0.3 + k * 0.07;
      const px = x0 + (x1 - x0) * t * t, py = top + (h - top) * t;
      hatch.push(`M${f(px + 2)} ${f(py)}l${f(5 + r() * 7)} ${f(3 + r() * 4)}`);
    }
  }
  for (let yy = 6; yy < h * 0.8; yy += 5 + r() * 3) {
    const t = yy / h;
    hatch.push(`M${f(xr + 3 * t + spread * 0.3 * t * t * t - 1)} ${f(yy)}l${f(-(8 + r() * 12))} ${f(5 + r() * 5)}`);
  }
  return { W, h, fill, edges: `${left}${right}`, ridges: ridges.join(''), hatch: hatch.join('') };
}

// The top of the tree: the last of the trunk thins out and forks.
// Box `w` wide and `h` tall, trunk full width at the bottom.
export function crownTip(w: number, h: number, seed: number) {
  const r = mulberry(seed);
  const inset = Math.min(4.5, w * 0.03) + 1.5;
  const cx = w / 2;
  const lean = (r() - 0.5) * 14;
  const tipX = cx + lean, tipY = 6;
  // the trunk draws in quickly, then runs on as a long thin leader
  const left = `M${f(inset)} ${h + 1}C${f(inset + 9)} ${f(h * 0.74)} ${f(cx - 7)} ${f(h * 0.8)} ${f(tipX - 1.2)} ${tipY}`;
  const right = `M${f(w - inset)} ${h + 1}C${f(w - inset - 10)} ${f(h * 0.76)} ${f(cx + 8)} ${f(h * 0.8)} ${f(tipX + 1.2)} ${tipY}`;
  const fill = `${left}L${f(tipX + 1.2)} ${tipY}C${f(cx + 8)} ${f(h * 0.8)} ${f(w - inset - 10)} ${f(h * 0.76)} ${f(w - inset)} ${h + 1}Z`;
  // side forks, drawn as single pen lines that thin out
  const forks = [
    `M${f(cx - 12)} ${f(h * 0.6)}Q${f(cx - 40)} ${f(h * 0.42)} ${f(cx - 58)} ${f(h * 0.2)}`,
    `M${f(cx + 13)} ${f(h * 0.5)}Q${f(cx + 44)} ${f(h * 0.36)} ${f(cx + 66)} ${f(h * 0.16)}`,
    `M${f(cx - 4)} ${f(h * 0.34)}Q${f(cx - 22)} ${f(h * 0.2)} ${f(cx - 26)} ${f(h * 0.04)}`,
  ].join('');
  const grain = `M${f(cx - 8)} ${f(h * 0.98)}q${f(3)} ${f(-h * 0.08)} ${f(6)} ${f(-h * 0.2)}M${f(cx + 10)} ${f(h * 0.96)}q${f(-3)} ${f(-h * 0.07)} ${f(-6)} ${f(-h * 0.17)}`;
  let hatch = '';
  for (let yy = h * 0.86; yy < h; yy += 5) {
    const t = (yy - h * 0.86) / (h * 0.14);
    hatch += `M${f(w - inset - (1 - t) * (w * 0.2) - 1)} ${f(yy)}l${f(-(4 + r() * 6) * (0.4 + t * 0.6))} ${f(3 + t)}`;
  }
  return { fill, edges: `${left}${right}`, forks, grain, hatch, tip: [tipX, tipY] as const };
}

// ── Boughs ──────────────────────────────────────────────────────────────────
// A limb in a 400 x 40 box, stretched to the width it has to span. It leaves
// the trunk at x = 0 (open, so it reads as growing out of it), runs level so
// the strings can be tied anywhere along it, and lifts at the tip.
export function bough(seed: number, thick = 26) {
  const r = mulberry(seed);
  const p1 = r() * TAU, p2 = r() * TAU;
  const c = (x: number) => 20 + Math.sin(x / 61 + p1) * 1.5 + Math.sin(x / 23 + p2) * 0.6 - 13 * Math.max(0, (x - 310) / 90) ** 2;
  const th = (x: number) => 2.6 + (thick - 2.6) * (1 - x / 400) ** 1.25;
  const top: string[] = [], bot: string[] = [];
  for (let x = 0; x <= 400; x += 8) {
    top.push(`${x} ${f(c(x) - th(x) / 2)}`);
    bot.push(`${x} ${f(c(x) + th(x) / 2)}`);
  }
  const fill = `M${top.join('L')}L${[...bot].reverse().join('L')}Z`;
  const edges = `M${top.join('L')}L${[...bot].reverse().join('L')}`;
  // the flare where it joins the trunk
  const join = `M0 ${f(c(0) - th(0) / 2)}q-7 -1 -11 -9M0 ${f(c(0) + th(0) / 2)}q-7 1 -11 8`;
  let grain = '';
  for (let x = 14 + r() * 20; x < 250; x += 40 + r() * 50) {
    const len = 22 + r() * 40;
    grain += `M${f(x)} ${f(c(x) + (r() - 0.5) * th(x) * 0.5)}q${f(len / 2)} ${f((r() - 0.5) * 2.4)} ${f(len)} ${f((r() - 0.5) * 1.6)}`;
  }
  let hatch = '';
  for (let x = 6; x < 300; x += 5 + r() * 4) {
    if (Math.sin(x / 37 + p2) < -0.2) continue;
    hatch += `M${f(x)} ${f(c(x) + th(x) / 2 - 0.5)}l${f(2.5 + r() * 2)} ${f(-(th(x) * (0.22 + r() * 0.2)))}`;
  }
  return { fill, edges, join, grain, hatch };
}

// A sprig of beech leaves for the boughs: a twig and the canopy's own leaf
// (botanical.svg), in a 60 x 60 box with the twig rooted at (8, 56).
export const LEAF = 'M0 0Q4 -9 12 -7Q18 -5 24 -7Q19 2 12 4Q4 7 0 0Z';
export const LEAF_VEIN = 'M0 0Q12 -2 22 -6M7 -1L8 -5M12 -3L13 -6M16 -4L17 -6M7 -1L10 2M12 -3L15 0';

export interface Sprig { twig: string; leaves: { x: number; y: number; a: number; s: number; violet: boolean }[] }

export function sprig(seed: number, n = 5): Sprig {
  const r = mulberry(seed);
  const ex = 34 + r() * 14, ey = 12 + r() * 10;
  const qx = 12 + r() * 10, qy = 26 + r() * 10;
  const at = (t: number) => {
    const m = 1 - t;
    return [m * m * 8 + 2 * m * t * qx + t * t * ex, m * m * 56 + 2 * m * t * qy + t * t * ey];
  };
  const leaves: Sprig['leaves'] = [];
  for (let i = 0; i < n; i++) {
    const t = i === n - 1 ? 1 : 0.3 + (i / (n - 1)) * 0.7;
    const [x, y] = at(t);
    const side = i % 2 ? 1 : -1;
    const a = i === n - 1 ? -38 + r() * 20 : -52 + side * (48 + r() * 22);
    leaves.push({ x: f(x), y: f(y), a: f(a), s: f(0.62 + r() * 0.3), violet: r() < 0.16 });
  }
  return { twig: `M8 56Q${f(qx)} ${f(qy)} ${f(ex)} ${f(ey)}`, leaves };
}

// ── Boards ──────────────────────────────────────────────────────────────────
// A hand-cut board in a 300 x 100 box, stretched to its copy. Grain is kept
// to the ends so nothing runs under the lettering.
export function board(seed: number) {
  const r = mulberry(seed);
  const j = (a = 1) => (r() - 0.5) * a;
  const d = `M${f(2 + j())} ${f(2.2 + j(1.2))}Q${f(150 + j(40))} ${f(0.6 + j(0.8))} ${f(298 + j())} ${f(1.8 + j(1.2))}` +
    `L${f(298.6 + j(0.8))} ${f(97.6 + j(1.2))}Q${f(150 + j(40))} ${f(99.4 + j(0.8))} ${f(1.6 + j())} ${f(98 + j(1.2))}Z`;
  let grain = '';
  for (const y of [14 + j(8), 38 + j(10), 63 + j(10), 86 + j(8)]) {
    const l = 9 + r() * 16, l2 = 8 + r() * 15;
    grain += `M${f(5 + r() * 3)} ${f(y)}q${f(l / 2)} ${f(j(2.4))} ${f(l)} ${f(j(1.6))}`;
    grain += `M${f(295 - r() * 3)} ${f(y + j(8))}q${f(-l2 / 2)} ${f(j(2.4))} ${f(-l2)} ${f(j(1.6))}`;
  }
  return { d, grain };
}

// An arrow board nailed to the trunk (the lens and semester names). Units
// are 0.1em of its font size; the board is 1.75em tall.
export function arrow(label: string, dir: 'l' | 'r' = 'r') {
  const r = mulberry(hash(label));
  const j = (a = 0.9) => (r() - 0.5) * a;
  const H = 17.5, TIP = 5.5;
  const R = label.length * 6 + 15;
  const W = R + TIP;
  const d = dir === 'r'
    ? `M0 ${f(0.7 + j())}Q${f(R * 0.5)} ${f(0.1 + j(0.6))} ${R} ${f(0.6 + j())}L${W} ${f(H / 2 + j())}L${R} ${f(H - 0.6 + j())}Q${f(R * 0.5)} ${f(H - 0.1 + j(0.6))} 0 ${f(H - 0.7 + j())}Z`
    : `M${W} ${f(0.7 + j())}Q${f(TIP + R * 0.5)} ${f(0.1 + j(0.6))} ${TIP} ${f(0.6 + j())}L0 ${f(H / 2 + j())}L${TIP} ${f(H - 0.6 + j())}Q${f(TIP + R * 0.5)} ${f(H - 0.1 + j(0.6))} ${W} ${f(H - 0.7 + j())}Z`;
  const nx = dir === 'r' ? 4 : W - 4;
  const nail = `M${f(nx)} ${f(H / 2 - 1.1)}a1.1 1.1 0 1 0 0.01 0Z`;
  return { d, nail, W, H, em: W / 10 };
}

// ── Paper ───────────────────────────────────────────────────────────────────
// A torn note in a 300 x 100 box (the writing clipped to the twigs).
export function paper(seed: number) {
  const r = mulberry(seed);
  const run = (y: number, amp: number, deep: number, n = 30) => {
    const pts: string[] = [];
    for (let i = 0; i <= n; i++) {
      const x = i === 0 ? 2 : i === n ? 298 : 2 + (296 * i) / n + (r() - 0.5) * 5;
      let yy = y + (r() - 0.5) * amp;
      if (i > 0 && i < n && r() < 0.13) yy += deep * (r() < 0.5 ? 1 : -1);
      pts.push(`${f(x)} ${f(yy)}`);
    }
    return pts;
  };
  const top = run(2.2, 1.2, 0.9), bot = run(97, 2.2, 1.8);
  return { d: `M${top.join('L')}L${[...bot].reverse().join('L')}Z` };
}

// ── Leaves with a name on them ──────────────────────────────────────────────
// A beech leaf lying on its side in a 132 x 50 box, stalk at the left.
export function nameLeaf(seed: number) {
  const r = mulberry(seed);
  const j = (a = 2) => (r() - 0.5) * a;
  const d = `M10 25Q${f(28 + j(4))} ${f(3 + j())} ${f(68 + j(6))} ${f(4.5 + j())}Q${f(104 + j(4))} ${f(7 + j())} 129 ${f(22 + j(3))}` +
    `Q${f(104 + j(4))} ${f(43 + j())} ${f(66 + j(6))} ${f(45.5 + j())}Q${f(28 + j(4))} ${f(47 + j())} 10 25Z`;
  // side veins kept to the margin of the blade, clear of the lettering
  let veins = 'M0 27Q5 25 10 25';
  for (let x = 24; x < 118; x += 13 + r() * 4) {
    const half = 20.5 * Math.sin((Math.PI * (x - 10)) / 119) ** 0.62;
    const lean = 3.5 + r() * 2;
    veins += `M${f(x)} ${f(25 - half * 0.62)}l${f(lean)} ${f(-half * 0.3)}M${f(x)} ${f(25 + half * 0.62)}l${f(lean)} ${f(half * 0.3)}`;
  }
  return { d, veins };
}
