// Trees, canopy, grass and ferns: the standing scenery of the clearing.
//
// Structure is generated once per layout (seeded, so a resize puts the same
// tree back in the same spot) into flat typed arrays. Every frame `simulate`
// walks the branch list parent-first, applies the wind as a rotation at each
// hinge, and writes world-space endpoints into the frame arrays. Drawing
// then batches by stroke width so a whole forest is a handful of stroke()
// calls, drawn afresh every frame at the screen's density. The trunks, which
// never sway, are handed to the page as SVG (`trunksSvg`).

import { art, place, bough, appendBough, svgPart, Stamper, type BranchInk, type SvgInk } from './art';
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

  // ── The canopy, drawn a canvas at a time ──────────────────────────────
  // Every frame the boughs, twigs and leaves are drawn afresh from their
  // vector outlines in the pose the wind has put them in (as they always
  // were), only now onto the canopy's cells rather than one screen-sized
  // canvas: each cell gets what crosses it, in the same order.

  /** this frame's box (x0, y0, x1, y1, screen px) of each branch and each leaf */
  private bb = new Float32Array(0);
  private lb = new Float32Array(0);

  /**
   * Find where each branch and leaf is this frame (a box round each, for
   * culling), and tell `want` where ink will land: along each branch's
   * centreline, and round each leaf as it lies, so the canopy's cells hug
   * what is drawn rather than every box a diagonal limb spans. With `sway`
   * (radians) each mark is grown by how far a turn that big about its bough's
   * foot would carry it, to lay out the cells before the wind has moved it.
   */
  canopyBoxes(season: Season, want: (x0: number, y0: number, x1: number, y1: number) => void, sway = 0) {
    const { n, ln, bx, by, cx, cy, ex, ey, depth, rootOf, rootX, rootY } = this;
    if (this.bb.length !== n * 4) this.bb = new Float32Array(n * 4);
    if (this.lb.length !== ln * 4) this.lb = new Float32Array(ln * 4);
    const bb = this.bb, lb = this.lb;
    for (let i = 0; i < n; i++) {
      // the outline is up to 4/3 of its width either side of the centreline, plus the pen
      const p = WIDTHS[depth[i]] * .9 * 4 / 3 + 2, k = i * 4;
      bb[k] = Math.min(bx[i], cx[i], ex[i]) - p; bb[k + 1] = Math.min(by[i], cy[i], ey[i]) - p;
      bb[k + 2] = Math.max(bx[i], cx[i], ex[i]) + p; bb[k + 3] = Math.max(by[i], cy[i], ey[i]) + p;
      // Marks along the curve, no further apart than they are wide.
      const r = p + 2, ox = rootX[rootOf[i]], oy = rootY[rootOf[i]];
      const steps = Math.ceil(this.len[i] / (2 * r));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps, mt = 1 - t, a = mt * mt, b = 2 * mt * t, c = t * t;
        const x = a * bx[i] + b * cx[i] + c * ex[i], y = a * by[i] + b * cy[i] + c * ey[i];
        const rr = r + (sway ? sway * Math.hypot(x - ox, y - oy) : 0);
        want(x - rr, y - rr, x + rr, y + rr);
      }
    }
    const keep = season === 'winter' ? .16 : 1;
    for (let j = 0; j < ln; j++) {
      const k = j * 4;
      if ((this.lPhase[j] * .1) % 1 > keep) { lb[k] = lb[k + 1] = 1; lb[k + 2] = lb[k + 3] = 0; continue; }
      const x = this.lX[j], y = this.lY[j], sc = this.lSize[j] / 20, m = 26 * sc;
      lb[k] = x - m; lb[k + 1] = y - m; lb[k + 2] = x + m; lb[k + 3] = y + m;
      // Both masters lie within -2..31 along the leaf and 15 either side of
      // it, from the stem: the box of that, turned as the leaf lies, plus the pen.
      const ca = Math.cos(this.lA[j]), sa = Math.sin(this.lA[j]);
      const mx = x + ca * 14.5 * sc, my = y + sa * 14.5 * sc;
      const hx = (Math.abs(ca) * 16.5 + Math.abs(sa) * 15) * sc + 2, hy = (Math.abs(sa) * 16.5 + Math.abs(ca) * 15) * sc + 2;
      const g = sway ? sway * Math.hypot(mx - rootX[rootOf[this.lBranch[j]]], my - rootY[rootOf[this.lBranch[j]]]) : 0;
      want(mx - hx - g, my - hy - g, mx + hx + g, my + hy + g);
    }
  }

  /** The boughs: each depth as one compound contour (on the part of the screen x0..x1, y0..y1). */
  drawBranches(ctx: CanvasRenderingContext2D, color: string, alpha: number,
    x0 = -Infinity, y0 = -Infinity, x1 = Infinity, y1 = Infinity) {
    const bb = this.bb;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = color; ctx.fillStyle = this.barkPalette.bg;
    // Draw each depth as one compound SVG contour. The wind still moves every
    // hinge independently, but Canvas receives six strokes, not 918.
    for (let d = 0; d <= MAX_DEPTH; d++) {
      let any = false;
      ctx.beginPath();
      for (let i = 0; i < this.n; i++) {
        const k = i * 4;
        if (this.depth[i] !== d || bb[k] > x1 || bb[k + 2] < x0 || bb[k + 1] > y1 || bb[k + 3] < y0) continue;
        appendBough(ctx, this.branchArt[i][0], this.bx[i], this.by[i], this.ang[i]);
        any = true;
      }
      if (!any) continue;
      ctx.globalAlpha = alpha; ctx.fill(); ctx.lineWidth = d === 0 ? .95 : .65; ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < this.n; i++) {
        const k = i * 4;
        if (this.depth[i] !== d || bb[k] > x1 || bb[k + 2] < x0 || bb[k + 1] > y1 || bb[k + 3] < y0) continue;
        appendBough(ctx, this.branchArt[i][1], this.bx[i], this.by[i], this.ang[i]);
      }
      ctx.globalAlpha = alpha * .65; ctx.lineWidth = .5; ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private stamper = new Stamper();

  /** The leaves, each placed on its twig and turned by its own flutter. */
  drawLeaves(ctx: CanvasRenderingContext2D, ink: string, violet: string, alpha: number, season: Season,
    x0 = -Infinity, y0 = -Infinity, x1 = Infinity, y1 = Infinity) {
    const keep = season === 'winter' ? .16 : 1;
    const colored = season === 'autumn' || season === 'spring';
    const leaf = art.plants.part('leaf'), oak = art.plants.part('oak');
    // A leaf is at most ~24 units long before scaling; anything further than
    // that outside the viewport cannot leave a mark on it.
    const { W, H } = this.L;
    const st = this.stamper;
    st.begin(ctx, this.barkPalette);
    for (let j = 0; j < this.ln; j++) {
      if ((this.lPhase[j] * .1) % 1 > keep) continue;
      const x = this.lX[j], y = this.lY[j], sc = this.lSize[j] / 20, m = 26 * sc;
      if (x < -m || x > W + m || y < -m || y > H + m) continue;
      if (x + m < x0 || x - m > x1 || y + m < y0 || y - m > y1) continue;
      const accent = this.lViolet[j] && (colored || j % 9 === 0);
      st.put(j % 5 === 0 ? oak : leaf, accent ? violet : ink, alpha * (accent ? .9 : .82), x, y, this.lA[j], sc);
    }
    st.end();
  }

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
    ctx.globalAlpha = alpha * .92;
    for (let i = 0; i < this.fn; i++) {
      place(ctx, art.plants.part('fern'), this.barkPalette, ink,
        this.fX[i], H + 1, this.fLean[i], this.fDir[i] * this.fH[i] / 54, this.fH[i] / 54);
    }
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
