// Trees, canopy, grass and ferns: the standing scenery of the clearing.
//
// Structure is generated once per layout (seeded, so a resize puts the same
// tree back in the same spot) into flat typed arrays. Every frame `simulate`
// walks the branch list parent-first, applies the wind as a rotation at each
// hinge, and writes world-space endpoints into the frame arrays. Drawing
// then batches by stroke width so a whole forest is a handful of stroke()
// calls. The trunks and the canopy are handed to the page as SVG
// (`trunksSvg`, `boughsSvg`), which shows them as true vectors.

import { art, place, bough, boughD, svgMatrix, svgPart, type BranchInk, type SvgInk } from './art';
import { clamp, lerp, mulberry32, noise1, snoise1, TAU } from './rng';
import type { Palette } from './palette';
import type { Season, Wind } from './world';

export interface Layout {
  W: number;
  H: number;
  /** content column edges in screen px */
  colL: number;
  colR: number;
  /** page zoom; used to scale scenery so it keeps proportion with the type */
  u: number;
  mobile: boolean;
  /** centre line of the fingerpost in screen px, or -1 when the nav is a plank */
  postX: number;
  /**
   * The copy's text box on screen this frame, kept current by the scene as
   * the page scrolls (see overCopy); left Infinity and right -Infinity when
   * the page has none.
   */
  readL: number;
  readT: number;
  readR: number;
  readB: number;
}

/**
 * How far (x, y) lies over the words: 0 out in the forest and across most of
 * the paper's margin, easing up over the last `band` px to 1 at the text box
 * and inside it. What passes in front of the page thins out by it, so the
 * world still crosses the sheet's edges but leaves the lines readable.
 */
export function overCopy(L: Layout, x: number, y: number, band: number): number {
  const d = Math.min(x - L.readL, L.readR - x, y - L.readT, L.readB - y);
  if (d >= 0) return 1;
  if (d <= -band) return 0;
  const k = 1 + d / band;
  return k * k * (3 - 2 * k);
}

/** One root bough of the canopy as SVG, in screen px, and its pivot. */
export interface BoughSvg {
  root: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** the root, where it turns */
  ox: number;
  oy: number;
  /** furthest point from the root, to judge when a turn shows */
  reach: number;
  /** the root's angle in the drawn pose */
  a0: number;
  html: string;
}

export interface Trunk {
  x0: number;
  y0: number;
  /** control point of the trunk's centreline (its y is the midpoint, so y is linear in t) */
  xc: number;
  x1: number;
  y1: number;
  w0: number;
  w1: number;
  side: number;
  tree: number;
}

const MAX_DEPTH = 2;
const WIDTHS = [2.9, 2.0, 1.35, 0.95];

function angleTo(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}

export class Flora {
  readonly L: Layout;
  // ── branches (structure)
  n = 0;
  parent!: Int32Array;
  at!: Float32Array;
  len!: Float32Array;
  local!: Float32Array;
  depth!: Uint8Array;
  phase!: Float32Array;
  amp!: Float32Array;
  curve!: Float32Array;
  tree!: Int16Array;
  rootX!: Float32Array;
  rootY!: Float32Array;
  // ── branches (per frame)
  bx!: Float32Array;
  by!: Float32Array;
  cx!: Float32Array;
  cy!: Float32Array;
  ex!: Float32Array;
  ey!: Float32Array;
  ang!: Float32Array;
  push!: Float32Array;
  // ── leaves
  ln = 0;
  lBranch!: Int32Array;
  lT!: Float32Array;
  lAng!: Float32Array;
  lSize!: Float32Array;
  lPhase!: Float32Array;
  lViolet!: Uint8Array;
  lX!: Float32Array;
  lY!: Float32Array;
  lA!: Float32Array;
  // ── ground
  gn = 0;
  gX!: Float32Array;
  gH!: Float32Array;
  gN!: Uint8Array;
  /** 1 for tufts under the column, which the front layer paints over the sheet */
  gFront!: Uint8Array;
  gPhase!: Float32Array;
  gLean!: Float32Array;
  gLeanV!: Float32Array;
  fn = 0;
  fX!: Float32Array;
  fH!: Float32Array;
  fDir!: Float32Array;
  fPhase!: Float32Array;
  fLean!: Float32Array;
  pebbles: number[] = [];
  puddles: { x: number; y: number; rx: number; ry: number }[] = [];

  trunks: Trunk[] = [];
  shake: Float32Array;
  /** branch the owl sits on, and how far along it */
  perch = -1;
  perchT = 0.68;
  perchSide = 1;
  /** trunk the woodpecker clings to, where it started, and where it is now */
  peckTrunk = 0;
  peckY = 0;
  peckBase = 0;

  constructor(L: Layout, seed: number) {
    this.L = L;
    const rng = mulberry32(seed);
    const { W, H, u, mobile } = L;

    const parent: number[] = [], at: number[] = [], len: number[] = [], local: number[] = [];
    const depth: number[] = [], phase: number[] = [], amp: number[] = [], curve: number[] = [];
    const tree: number[] = [], rootX: number[] = [], rootY: number[] = [];
    const lBranch: number[] = [], lT: number[] = [], lAng: number[] = [], lSize: number[] = [];
    const lPhase: number[] = [], lViolet: number[] = [];
    const leafScale = 1.25 + 0.4 * u;

    const addBranch = (p: number, a: number, l: number, loc: number, d: number, tr: number, rx: number, ry: number) => {
      parent.push(p); at.push(a); len.push(l); local.push(loc); depth.push(d);
      phase.push(rng() * 10); amp.push((0.028 + d * 0.022) * (0.8 + rng() * 0.4));
      curve.push((rng() - 0.5) * 0.45); tree.push(tr); rootX.push(rx); rootY.push(ry);
      return parent.length - 1;
    };
    const addLeaf = (b: number, t: number, a: number, s: number) => {
      lBranch.push(b); lT.push(t); lAng.push(a); lSize.push(s * leafScale);
      lPhase.push(rng() * 10); lViolet.push(rng() < 0.3 ? 1 : 0);
    };

    // Recursively fork a branch. `tropism` is the direction (in radians)
    // children drift toward: up for tree limbs, down for drooping canopy.
    const grow = (idx: number, abs: number, l: number, d: number, tr: number, maxD: number, tropism: number) => {
      if (d >= 1) {
        const count = 2 + Math.floor(rng() * 2);
        for (let k = 0; k < count; k++) {
          const t = 0.2 + (k + rng()) / count * 0.8;
          const side = k % 2 === 0 ? 1 : -1;
          addLeaf(idx, Math.min(1, t), side * (0.7 + rng() * 0.6), 5.5 + rng() * 4);
        }
        addLeaf(idx, 1, (rng() - 0.5) * 0.5, 6.5 + rng() * 3.5);
      }
      if (d >= maxD) return;
      const kids = d === 0 ? 2 + (rng() < 0.6 ? 1 : 0) : rng() < 0.78 ? 2 : 1;
      for (let k = 0; k < kids; k++) {
        const attach = d === 0 ? 0.42 + rng() * 0.55 : 0.55 + rng() * 0.45;
        const sign = k % 2 === 0 ? 1 : -1;
        let loc = sign * (0.28 + rng() * 0.5);
        loc += angleTo(abs + loc, tropism) * 0.14;
        const cl = l * (0.56 + rng() * 0.2);
        const child = addBranch(idx, attach, cl, loc, d + 1, tr, 0, 0);
        grow(child, abs + loc, cl, d + 1, tr, maxD, tropism);
      }
    };

    // ── Trees in the gutters
    const trunks: Trunk[] = [];
    const inwardRoots: number[] = [];
    for (const side of [-1, 1]) {
      const gutter = side < 0 ? L.colL : W - L.colR;
      // With the fingerpost standing in the left gutter, its left-pointing
      // boards reach about 70u px past the post. Trees keep outside that band
      // when there is room; on a narrow laptop the one tree stands behind it.
      const post = side < 0 && L.postX > 0;
      const band = post ? L.postX - 70 * u : gutter;
      const count = mobile ? 1 : post && band < 60 ? 1 : clamp(Math.floor(band / 85), 1, 3);
      for (let i = 0; i < count; i++) {
        const frac = count === 1 ? 0.42 : 0.18 + (i / (count - 1)) * 0.62;
        const inset = mobile ? 9 : post ? (band < 60 ? 22 : Math.max(20, band * frac)) : Math.max(20, gutter * frac);
        const x = side < 0 ? inset : W - inset;
        const w0 = (mobile ? 16 : 25 + 10 * u) * (0.85 + rng() * 0.3) * (i === 0 ? 1 : 0.8);
        const lean = (rng() - 0.5) * 26;
        // Keep the seeded layout sequence stable.
        rng();
        const tr = trunks.length;
        const trunk: Trunk = { x0: x, y0: H + 12, xc: x + lean * 0.5, x1: x + lean, y1: -50, w0, w1: w0 * 0.6, side, tree: tr };
        trunks.push(trunk);
        const reach = (side < 0 ? L.colL - x : x - L.colR) + (mobile ? 6 : 18);
        const nB = mobile ? 4 : 5 + Math.floor(rng() * 3);
        for (let j = 0; j < nB; j++) {
          const f = 0.06 + ((j + rng() * 0.7) / nB) * 0.86;
          const y = f * H;
          const tx = this.trunkXAt(trunk, y) + side * -this.trunkWAt(trunk, y) * 0.25;
          const inward = rng() < 0.72;
          const up = 0.12 + rng() * 0.62;
          const abs = inward ? (side < 0 ? -up : Math.PI + up) : (side < 0 ? Math.PI + up : -up);
          let l: number;
          if (inward) {
            l = Math.min((reach * 0.62) / Math.cos(up), 30 + rng() * 34 + 26 * u);
            if (f < 0.25) l *= 1.45; // the upper limbs reach across and frame the clearing
          } else {
            l = 28 + rng() * 50;
          }
          const root = addBranch(-1, 0, l, abs, 0, tr, tx, y);
          if (inward) inwardRoots.push(root);
          grow(root, abs, l, 0, tr, mobile ? 2 : MAX_DEPTH, -Math.PI / 2);
        }
      }
    }
    this.trunks = trunks;
    this.shake = new Float32Array(trunks.length);

    // ── Canopy along the top edge: fronds drooping in from trees overhead.
    // Over the content column they stay short and near-horizontal so the
    // nav never has a branch across it; over the gutters they hang long.
    const nC = Math.round(W / (mobile ? 95 : 115)) + 2;
    for (let i = 0; i < nC; i++) {
      const x = ((i + 0.15 + rng() * 0.7) / nC) * W;
      const inCol = x > L.colL - 24 && x < L.colR + 24;
      const y = (mobile ? -27 : -8) - rng() * 22;
      const sign = x < W / 2 ? 1 : -1;
      const l = inCol ? 38 + rng() * 26 : 75 + rng() * 70;
      const abs = Math.PI / 2 + sign * (inCol ? 1.05 + rng() * 0.3 : 0.3 + rng() * 0.6);
      const root = addBranch(-1, 0, l, abs, 0, -1, x, y);
      grow(root, abs, l, 0, -1, inCol ? 2 : MAX_DEPTH, Math.PI / 2);
    }

    // ── Owl perch: an inward limb at a comfortable height on a left tree.
    let best = -1, bestD = 1e9;
    for (const r of inwardRoots) {
      const y = rootY[r];
      const d = Math.abs(y - H * 0.46) + (rootX[r] > W / 2 ? 80 : 0);
      if (d < bestD) { bestD = d; best = r; }
    }
    this.perch = best;
    if (best >= 0) this.perchSide = rootX[best] < W / 2 ? 1 : -1;
    // On the fingerpost the owl sits on the left, so the woodpecker takes the
    // right. It clings to the innermost trunk on its side (the last one added
    // per side is nearest the clearing), where the reader can watch it climb.
    const peckSide = L.postX > 0 ? 1 : this.perchSide;
    let pt = -1;
    for (let i = 0; i < trunks.length; i++) if (trunks[i].side === peckSide) pt = i;
    if (pt < 0) pt = 0;
    this.peckTrunk = pt;
    this.peckY = H * (0.56 + rng() * 0.1);
    this.peckBase = this.peckY;

    this.n = parent.length;
    this.parent = Int32Array.from(parent); this.at = Float32Array.from(at);
    this.len = Float32Array.from(len); this.local = Float32Array.from(local);
    this.depth = Uint8Array.from(depth); this.phase = Float32Array.from(phase);
    this.amp = Float32Array.from(amp); this.curve = Float32Array.from(curve);
    this.tree = Int16Array.from(tree); this.rootX = Float32Array.from(rootX); this.rootY = Float32Array.from(rootY);
    this.bx = new Float32Array(this.n); this.by = new Float32Array(this.n);
    this.cx = new Float32Array(this.n); this.cy = new Float32Array(this.n);
    this.ex = new Float32Array(this.n); this.ey = new Float32Array(this.n);
    this.ang = new Float32Array(this.n); this.push = new Float32Array(this.n);

    this.ln = lBranch.length;
    this.lBranch = Int32Array.from(lBranch); this.lT = Float32Array.from(lT);
    this.lAng = Float32Array.from(lAng); this.lSize = Float32Array.from(lSize);
    this.lPhase = Float32Array.from(lPhase); this.lViolet = Uint8Array.from(lViolet);
    this.lX = new Float32Array(this.ln); this.lY = new Float32Array(this.ln); this.lA = new Float32Array(this.ln);

    // ── Grass tufts along the bottom, thinner under the text column
    const spacing = mobile ? 23 : 22;
    const gX: number[] = [], gH: number[] = [], gN: number[] = [], gPhase: number[] = [], gFront: number[] = [];
    const hScale = 0.8 + 0.4 * u;
    for (let x = 4; x < W; x += spacing) {
      const inCol = x > L.colL && x < L.colR;
      if (inCol && rng() < 0.22) continue;
      gFront.push(inCol ? 1 : 0);
      gX.push(x + rng() * spacing * 0.8);
      gH.push((11 + rng() * 15) * hScale * (inCol ? 0.8 : 1));
      gN.push(4 + Math.floor(rng() * 4));
      gPhase.push(rng() * 10);
    }
    this.gn = gX.length;
    this.gX = Float32Array.from(gX); this.gH = Float32Array.from(gH); this.gN = Uint8Array.from(gN);
    this.gFront = Uint8Array.from(gFront);
    this.gPhase = Float32Array.from(gPhase); this.gLean = new Float32Array(this.gn); this.gLeanV = new Float32Array(this.gn);

    // ── Ferns, mostly in the gutters
    const fX: number[] = [], fH: number[] = [], fDir: number[] = [], fPhase: number[] = [];
    const nF = Math.floor(W / 120) + 3;
    const gL = L.colL, gR = W - L.colR;
    for (let i = 0; i < nF; i++) {
      let x: number;
      const r = rng();
      if (gL > 40 && r < 0.4) x = 10 + rng() * (gL - 10);
      else if (gR > 40 && r < 0.8) x = W - gR + rng() * (gR - 10);
      else x = i % 2 === 0 ? rng() * Math.max(10, gL - 8) : W - rng() * Math.max(10, gR - 8);
      fX.push(x); fH.push((28 + rng() * 25) * hScale); fDir.push(rng() < 0.5 ? -1 : 1); fPhase.push(rng() * 10);
    }
    this.fn = fX.length;
    this.fX = Float32Array.from(fX); this.fH = Float32Array.from(fH); this.fDir = Float32Array.from(fDir);
    this.fPhase = Float32Array.from(fPhase); this.fLean = new Float32Array(this.fn);

    // ── Pebbles (x, y, r) and puddles
    for (let i = 0; i < Math.floor(W / 120); i++) {
      this.pebbles.push(rng() * W, H - 1 - rng() * 4, 1.5 + rng() * 2.5);
    }
    if (gL > 36) this.puddles.push({ x: gL * 0.5, y: H - 3, rx: Math.min(gL * 0.42, 40 * u), ry: 3 + u });
    if (gR > 36) this.puddles.push({ x: W - gR * 0.55, y: H - 3, rx: Math.min(gR * 0.4, 36 * u), ry: 3 + u });
    this.puddles.push({ x: lerp(L.colL, L.colR, 0.3 + rng() * 0.4), y: H - 3, rx: 30 * u, ry: 2.5 + u });
  }

  /** Point on branch i at fraction t (quadratic bezier). */
  pointOn(i: number, t: number, out: Float32Array, o: number) {
    const mt = 1 - t;
    const a = mt * mt, b = 2 * mt * t, c = t * t;
    out[o] = a * this.bx[i] + b * this.cx[i] + c * this.ex[i];
    out[o + 1] = a * this.by[i] + b * this.cy[i] + c * this.ey[i];
  }

  private tmp = new Float32Array(2);

  trunkXAt(t: Trunk, y: number): number {
    const f = clamp((t.y0 - y) / (t.y0 - t.y1), 0, 1);
    const m = 1 - f;
    return m * m * t.x0 + 2 * m * f * t.xc + f * f * t.x1;
  }

  trunkWAt(t: Trunk, y: number): number {
    return lerp(t.w0, t.w1, clamp((t.y0 - y) / (t.y0 - t.y1), 0, 1));
  }

  /** Nudge a tree so its branches shiver and drop leaves. */
  shakeTree(tree: number, amount: number) {
    if (tree >= 0 && tree < this.shake.length) this.shake[tree] = Math.min(1.2, this.shake[tree] + amount);
  }

  /** Nearest trunk to x on the given side (or any side), or -1. */
  trunkNear(x: number, side = 0): number {
    let best = -1, bd = 1e9;
    for (let i = 0; i < this.trunks.length; i++) {
      const t = this.trunks[i];
      if (side && t.side !== side) continue;
      const d = Math.abs(t.x0 - x);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  simulate(t: number, dt: number, wind: Wind, px: number, py: number) {
    const { n, parent, at, len, local, phase, amp, curve, tree, rootX, rootY } = this;
    const { bx, by, cx, cy, ex, ey, ang, push, shake, tmp } = this;
    const decay = Math.max(0, 1 - dt * 2.6);
    for (let i = 0; i < shake.length; i++) shake[i] *= decay;

    for (let i = 0; i < n; i++) {
      const p = parent[i];
      let baseAng = 0;
      if (p < 0) {
        bx[i] = rootX[i]; by[i] = rootY[i];
      } else {
        this.pointOn(p, at[i], tmp, 0);
        bx[i] = tmp[0]; by[i] = tmp[1];
        baseAng = ang[p];
      }
      const tr = tree[i];
      const sh = tr >= 0 ? shake[tr] * Math.sin(t * 24 + phase[i] * 5) : 0;
      const w = wind.at(bx[i], t - phase[i] * 0.05) - 0.35;
      push[i] = w;
      const a0 = baseAng + local[i];
      const s = Math.sin(a0);
      const dirF = s < 0 ? Math.max(0.35, -s) : Math.min(-0.35, -s);
      const flutter = snoise1(t * 1.7 + phase[i] * 7) * 0.35;
      const a = a0 + amp[i] * (w * dirF + flutter * (0.3 + Math.max(0, w) * 0.5) + sh * 1.6);
      ang[i] = a;
      const ca = Math.cos(a), sa = Math.sin(a), l = len[i];
      ex[i] = bx[i] + l * ca; ey[i] = by[i] + l * sa;
      const k = curve[i] * l;
      cx[i] = (bx[i] + ex[i]) * 0.5 - sa * k;
      cy[i] = (by[i] + ey[i]) * 0.5 + ca * k;
    }

    const { ln, lBranch, lT, lAng, lPhase, lX, lY, lA } = this;
    for (let j = 0; j < ln; j++) {
      const b = lBranch[j];
      this.pointOn(b, lT[j], tmp, 0);
      lX[j] = tmp[0]; lY[j] = tmp[1];
      const w = Math.max(0, push[b]);
      lA[j] = ang[b] + lAng[j] + Math.sin(t * (2.4 + w * 2) + lPhase[j]) * (0.12 + 0.22 * w);
    }

    // Grass: wind lean plus a spring-return part where the cursor passes.
    const H = this.L.H;
    const R = 50 + 18 * this.L.u;
    const dtc = Math.min(dt, 0.05);
    const near = py > H - R * 1.2 && py < H + 10;
    for (let i = 0; i < this.gn; i++) {
      const x = this.gX[i];
      let target = 0.16 * wind.at(x, t) + 0.07 * snoise1(t * 2.2 + this.gPhase[i]);
      if (near) {
        const dx = x - px;
        if (dx > -R && dx < R) {
          const k = 1 - Math.abs(dx) / R;
          target += (dx < 0 ? -1 : 1) * k * k * 0.95;
        }
      }
      this.gLeanV[i] += (target - this.gLean[i]) * 42 * dtc;
      this.gLeanV[i] *= Math.max(0, 1 - 6.5 * dtc);
      this.gLean[i] += this.gLeanV[i] * dtc;
    }
    for (let i = 0; i < this.fn; i++) {
      const x = this.fX[i];
      let target = 0.1 * wind.at(x, t) + 0.04 * snoise1(t * 1.5 + this.fPhase[i]);
      if (near) {
        const dx = x - px;
        if (dx > -R && dx < R) target += (dx < 0 ? -1 : 1) * (1 - Math.abs(dx) / R) * 0.35;
      }
      this.fLean[i] += (target - this.fLean[i]) * Math.min(1, dtc * 5);
    }
  }

  private barkPalette!: Palette;
  private branchArt: BranchInk[] = [];
  /** the root bough each branch hangs from (parents come before children) */
  private rootOf!: Int32Array;

  /** Bough outlines for every branch; call once per layout with the palette. */
  prepare(pal: Palette) {
    this.barkPalette = pal;
    this.branchArt = Array.from({ length: this.n }, (_, i) =>
      bough(this.len[i], this.curve[i], WIDTHS[this.depth[i]] * .9));
    this.rootOf = new Int32Array(this.n);
    for (let i = 0; i < this.n; i++) this.rootOf[i] = this.parent[i] < 0 ? i : this.rootOf[this.parent[i]];
  }

  // ── Drawing ─────────────────────────────────────────────────────────────

  /**
   * The trunks as SVG markup in screen px: the Inkscape-verified masters,
   * shown by the page as vectors (crisp at any screen density). Painted in
   * the day ink at .88, like the canvas layer they replace; the whole layer
   * dims with --forest-lm.
   */
  trunksSvg(): string {
    const pal = this.barkPalette;
    const c: SvgInk = { ink: pal.ink, paper: pal.bg, violet: pal.violet };
    let out = '';
    for (let i = 0; i < this.trunks.length; i++) {
      const tr = this.trunks[i], h = tr.y0 - tr.y1;
      const m = [tr.w0 / 56, 0, -(tr.x1 - tr.x0) / 720, h / 720, tr.x0, tr.y0].map((v) => +v.toFixed(5));
      out += `<g transform="matrix(${m.join(' ')})">${svgPart(art.trunks[i % 3].part('trunk'), c, '.88')}</g>`;
    }
    return out;
  }

  /**
   * The canopy as one SVG per root bough (a limb off a trunk, or a frond
   * hanging in from overhead) with everything that grows on it, in the pose
   * the simulation has now. The page turns each one about its root by
   * `boughTurn`, so a bough sways as one piece; the limbs' own hinges and
   * the leaves' flutter hold the pose they were drawn in.
   */
  boughsSvg(season: Season): { defs: string; boughs: BoughSvg[] } {
    const pal = this.barkPalette;
    const ink = `var(--forest-ink, ${pal.nightInk[0]})`, lm = 'var(--forest-lm, 1)';
    const c: SvgInk = { ink, paper: pal.bg, violet: pal.violet };
    const { n, depth, rootOf, bx, by, cx, cy, ex, ey, ang } = this;
    const { W, H } = this.L;
    const roots: number[] = [];
    const idx = new Map<number, number>();
    for (let i = 0; i < n; i++) if (this.parent[i] < 0) { idx.set(i, roots.length); roots.push(i); }
    const box = roots.map(() => [Infinity, Infinity, -Infinity, -Infinity]);
    const grow = (k: number, x: number, y: number, r: number) => {
      const b = box[k];
      if (x - r < b[0]) b[0] = x - r; if (y - r < b[1]) b[1] = y - r;
      if (x + r > b[2]) b[2] = x + r; if (y + r > b[3]) b[3] = y + r;
    };
    // Branches, depth by depth within each bough: paper fill and pen line,
    // then the bark grain, as drawBranches did across the whole canopy.
    const body: string[][] = roots.map(() => []);
    for (let d = 0; d <= MAX_DEPTH; d++) {
      const outline = roots.map(() => ''), grain = roots.map(() => '');
      for (let i = 0; i < n; i++) {
        if (depth[i] !== d) continue;
        const k = idx.get(rootOf[i])!;
        outline[k] += boughD(this.branchArt[i][0], bx[i], by[i], ang[i]);
        grain[k] += boughD(this.branchArt[i][1], bx[i], by[i], ang[i]);
        grow(k, bx[i], by[i], 5); grow(k, cx[i], cy[i], 5); grow(k, ex[i], ey[i], 5);
      }
      for (let k = 0; k < roots.length; k++) {
        if (!outline[k]) continue;
        body[k].push(`<path d="${outline[k]}" style="fill:${pal.bg};fill-opacity:calc(${lm} * .9);stroke:${ink};stroke-opacity:calc(${lm} * .9);stroke-width:${d === 0 ? .95 : .65}"/>`,
          `<path d="${grain[k]}" style="fill:none;stroke:${ink};stroke-opacity:calc(${lm} * .585);stroke-width:.5"/>`);
      }
    }
    // Leaves, as drawLeaves stamped them: <use> of a leaf or oak master,
    // whose ink, opacity and pen weight come in as custom properties.
    const keep = season === 'winter' ? .16 : 1;
    const colored = season === 'autumn' || season === 'spring';
    for (let j = 0; j < this.ln; j++) {
      if ((this.lPhase[j] * .1) % 1 > keep) continue;
      const x = this.lX[j], y = this.lY[j], sc = this.lSize[j] / 20, m = 26 * sc;
      if (x < -m || x > W + m || y < -m || y > H + m) continue;
      const k = idx.get(rootOf[this.lBranch[j]])!;
      const accent = this.lViolet[j] && (colored || j % 9 === 0);
      const weight = Math.max(1, Math.min(1.65, 1 / sc));
      body[k].push(`<use href="#forest-${j % 5 === 0 ? 'oak' : 'leaf'}" transform="${svgMatrix(x, y, this.lA[j], sc)}" style="--c:${accent ? pal.violet : ink};--a:${accent ? .9 : .82};--w:${+weight.toFixed(3)}"/>`);
      grow(k, x, y, m);
    }
    const boughs: BoughSvg[] = [];
    for (let k = 0; k < roots.length; k++) {
      const b = box[k];
      if (!body[k].length || !(b[2] > b[0])) continue;
      const r = roots[k], ox = this.rootX[r], oy = this.rootY[r];
      const x = Math.floor(b[0]), y = Math.floor(b[1]), w = Math.ceil(b[2]) - x, h = Math.ceil(b[3]) - y;
      const reach = Math.hypot(Math.max(ox - x, x + w - ox), Math.max(oy - y, y + h - oy));
      boughs.push({ root: r, x, y, w, h, ox, oy, reach, a0: ang[r], html: body[k].join('') });
    }
    const leafStyle: SvgInk = { ink: 'var(--c)', paper: pal.bg, violet: 'var(--c)' };
    const a = `calc(${lm} * var(--a))`;
    const defs = `<symbol id="forest-leaf" overflow="visible">${svgPart(art.plants.part('leaf'), leafStyle, a, 'var(--w)')}</symbol>`
      + `<symbol id="forest-oak" overflow="visible">${svgPart(art.plants.part('oak'), leafStyle, a, 'var(--w)')}</symbol>`;
    return { defs, boughs };
  }

  /**
   * The ferns, one SVG each, standing on the ground line. Like the boughs
   * they lean as one piece (`fernTurn`), about their foot.
   */
  fernsSvg(): BoughSvg[] {
    const pal = this.barkPalette, H = this.L.H;
    const ink = `var(--forest-ink, ${pal.nightInk[0]})`, lm = 'var(--forest-lm, 1)';
    const c: SvgInk = { ink, paper: pal.bg, violet: pal.violet };
    const fern = art.plants.part('fern');
    const out: BoughSvg[] = [];
    for (let i = 0; i < this.fn; i++) {
      const h = this.fH[i], s = h / 54, x0 = this.fX[i], y0 = H + 1;
      const weight = Math.max(1, Math.min(1.65, 1 / s));
      // The master spans about +-45 x 60 units around its foot; lean adds a little.
      const r = 70 * s;
      const x = Math.floor(x0 - r), y = Math.floor(y0 - r), w = Math.ceil(2 * r), hh = Math.ceil(r + 4);
      out.push({ root: i, x, y, w, h: hh, ox: x0, oy: y0, reach: r, a0: this.fLean[i],
        html: `<g transform="${svgMatrix(x0, y0, this.fLean[i], this.fDir[i] * s, s)}">${svgPart(fern, c, `calc(${lm} * .92)`, String(+weight.toFixed(3)))}</g>` });
    }
    return out;
  }

  fernTurn(i: number, a0: number) { return this.fLean[i] - a0; }

  /** How far root bough `r` has turned since it was drawn (radians). */
  boughTurn(r: number, a0: number) { return this.ang[r] - a0; }

  /** Grass (the gutter tufts, or with `front` the ones under the column), ferns and pebbles. */
  drawGround(ctx: CanvasRenderingContext2D, ink: string, alpha: number, front = false) {
    const H = this.L.H;
    const want = front ? 1 : 0;
    ctx.globalAlpha = alpha * .8;
    // In front of the page, a tuft standing under the words is cropped to
    // stubble and fades, so the last line on screen stays clear; out at the
    // paper's edges and margins the grass stands full height across it.
    const u = this.L.u, band = 24 * u, gy = H - 20 * u;
    for (let i = 0; i < this.gn; i++) {
      if (this.gFront[i] !== want) continue;
      const s = this.gH[i] / 32, k = front ? overCopy(this.L, this.gX[i], gy, band) : 0;
      if (front) ctx.globalAlpha = alpha * .8 * (1 - .55 * k);
      place(ctx, art.plants.part('grass'), this.barkPalette, ink,
        this.gX[i], H + 1, this.gLean[i] * .5, s * (1 - .25 * k), s * (1 - .72 * k));
    }
    if (front) { ctx.globalAlpha = 1; return; }
    // (the ferns stand here: SVG the page turns, see fernsSvg)
    ctx.globalAlpha = alpha * .65;
    for (let i = 0; i < this.pebbles.length; i += 3) {
      place(ctx, art.plants.part('pebble'), this.barkPalette, ink,
        this.pebbles[i], this.pebbles[i + 1], 0, this.pebbles[i + 2] / 7);
    }
    ctx.globalAlpha = 1;
  }

  drawPuddles(ctx: CanvasRenderingContext2D, ink: string, alpha: number) {
    if (alpha < .01) return;
    ctx.globalAlpha = alpha * .75;
    for (const p of this.puddles) {
      place(ctx, art.plants.part('puddle'), this.barkPalette, ink,
        p.x, p.y - 2, 0, p.rx / 50, p.ry / 6);
    }
    ctx.globalAlpha = 1;
  }
}
