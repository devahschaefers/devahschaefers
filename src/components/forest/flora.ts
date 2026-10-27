// Trees, canopy, grass and ferns: the standing scenery of the clearing.
//
// Structure is generated once per layout (seeded, so a resize puts the same
// tree back in the same spot) into flat typed arrays. Every frame `simulate`
// walks the branch list parent-first, applies the wind as a rotation at each
// hinge, and writes world-space endpoints into the frame arrays. Drawing
// then batches by stroke width so a whole forest is a handful of stroke()
// calls. Trunks don't sway, so their cross-hatching is painted once into a
// static layer by `drawStatic`.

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

const MAX_DEPTH = 3;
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
  /** trunk the woodpecker clings to */
  peckTrunk = 0;
  peckY = 0;

  constructor(L: Layout, seed: number) {
    this.L = L;
    const rng = mulberry32(seed);
    const { W, H, u, mobile } = L;

    const parent: number[] = [], at: number[] = [], len: number[] = [], local: number[] = [];
    const depth: number[] = [], phase: number[] = [], amp: number[] = [], curve: number[] = [];
    const tree: number[] = [], rootX: number[] = [], rootY: number[] = [];
    const lBranch: number[] = [], lT: number[] = [], lAng: number[] = [], lSize: number[] = [];
    const lPhase: number[] = [], lViolet: number[] = [];
    const leafScale = 0.85 + 0.35 * u;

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
        const count = 3 + Math.floor(rng() * 3);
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
      const count = mobile ? 1 : clamp(Math.floor(gutter / 85), 1, 3);
      for (let i = 0; i < count; i++) {
        const frac = count === 1 ? 0.42 : 0.18 + (i / (count - 1)) * 0.62;
        const inset = mobile ? 9 : Math.max(20, gutter * frac);
        const x = side < 0 ? inset : W - inset;
        const w0 = (mobile ? 14 : 18 + 8 * u) * (0.85 + rng() * 0.3) * (i === 0 ? 1 : 0.8);
        const lean = (rng() - 0.5) * 26;
        const bow = (rng() - 0.5) * 30;
        const tr = trunks.length;
        const trunk: Trunk = { x0: x, y0: H + 12, xc: x + lean * 0.5 + bow, x1: x + lean, y1: -50, w0, w1: w0 * 0.6, side, tree: tr };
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
      const y = -8 - rng() * 22;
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
    // ── Woodpecker on a trunk on the side away from the owl
    const peckSide = this.perchSide;
    let pt = trunks.findIndex((t) => t.side === peckSide);
    if (pt < 0) pt = 0;
    this.peckTrunk = pt;
    this.peckY = H * (0.52 + rng() * 0.1);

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
    const spacing = mobile ? 16 : 14;
    const gX: number[] = [], gH: number[] = [], gN: number[] = [], gPhase: number[] = [];
    const hScale = 0.8 + 0.4 * u;
    for (let x = 4; x < W; x += spacing) {
      const inCol = x > L.colL && x < L.colR;
      if (inCol && rng() < 0.22) continue;
      gX.push(x + rng() * spacing * 0.8);
      gH.push((11 + rng() * 15) * hScale * (inCol ? 0.8 : 1));
      gN.push(4 + Math.floor(rng() * 4));
      gPhase.push(rng() * 10);
    }
    this.gn = gX.length;
    this.gX = Float32Array.from(gX); this.gH = Float32Array.from(gH); this.gN = Uint8Array.from(gN);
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
      else x = rng() * W;
      fX.push(x); fH.push((20 + rng() * 20) * hScale); fDir.push(rng() < 0.5 ? -1 : 1); fPhase.push(rng() * 10);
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

  // ── Drawing ─────────────────────────────────────────────────────────────

  /** Trunks with their cross-hatching: painted once into the static layer. */
  drawStatic(ctx: CanvasRenderingContext2D, pal: Palette) {
    const rng = mulberry32(991);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const tr of this.trunks) {
      const Ltr = tr.y0 - tr.y1;
      const segs = Math.ceil(Ltr / 10);
      // centreline samples with tangent/normal
      const cxs = new Float32Array(segs + 1), cys = new Float32Array(segs + 1);
      const nxs = new Float32Array(segs + 1), nys = new Float32Array(segs + 1);
      for (let s = 0; s <= segs; s++) {
        const y = tr.y0 - (s / segs) * Ltr;
        cxs[s] = this.trunkXAt(tr, y); cys[s] = y;
      }
      for (let s = 0; s <= segs; s++) {
        const a = Math.max(0, s - 1), b = Math.min(segs, s + 1);
        const dx = cxs[b] - cxs[a], dy = cys[b] - cys[a];
        const l = Math.hypot(dx, dy) || 1;
        nxs[s] = -dy / l; nys[s] = dx / l; // normal pointing roughly +x
      }
      // Half-width along the trunk: taper plus slow bulges plus pen wobble,
      // so the two edges are never parallel rulers.
      const halfW = (f: number, side: number) =>
        lerp(tr.w0, tr.w1, f) * 0.5 +
        snoise1(f * 5 + tr.tree * 17 + side * 3) * tr.w0 * 0.11 +
        snoise1(f * 23 + tr.tree * 31 + side * 7) * 1.5;
      const edge = (s: number, side: number) => {
        const w = halfW(s / segs, side);
        return [cxs[s] + nxs[s] * w * side, cys[s] + nys[s] * w * side];
      };

      // Fill the trunk with the page colour so branches behind read as behind
      ctx.fillStyle = pal.bg;
      ctx.globalAlpha = 1;
      ctx.beginPath();
      for (let s = 0; s <= segs; s++) { const [x, y] = edge(s, -1); s === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
      for (let s = segs; s >= 0; s--) { const [x, y] = edge(s, 1); ctx.lineTo(x, y); }
      ctx.closePath();
      ctx.fill();

      // Two wobbly edges in the brighter ink
      ctx.strokeStyle = pal.inkSoft;
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 1.3;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        for (let s = 0; s <= segs; s++) {
          const [x, y] = edge(s, side);
          s === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // Roots flaring at the base
      ctx.strokeStyle = pal.ink;
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let r = 0; r < 4; r++) {
        const side = r % 2 === 0 ? -1 : 1;
        const y0 = tr.y0 - 30 - rng() * 30;
        const x0 = this.trunkXAt(tr, y0) + side * this.trunkWAt(tr, y0) * 0.5;
        const spread = side * (tr.w0 * (0.7 + rng() * 1.1));
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(x0 + spread * 0.2, tr.y0 - 12, x0 + spread, tr.y0 - 12);
      }
      ctx.stroke();

      // Cross-hatching: dense on the shaded outer side, sparse on the lit side
      const outer = tr.side;
      // Hatching comes in clusters of strokes with drifting length and slant,
      // the way a pen shades: denser where the bark turns away from the light.
      const hatch = (sideSign: number, cover: number, step: number, alpha: number, slant: number, seed: number) => {
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        for (let d = 6; d < Ltr; d += step * (0.7 + rng() * 0.7)) {
          const f = d / Ltr;
          const cluster = noise1(f * 9 + seed);
          if (cluster < 0.3) continue; // gaps between clusters
          const s = Math.min(segs, Math.round(f * segs));
          const w = halfW(f, sideSign) * 2;
          const ex = cxs[s] + nxs[s] * w * 0.5 * sideSign;
          const ey = cys[s] + nys[s] * w * 0.5 * sideSign;
          const span = w * (cover * (0.6 + cluster * 0.7) + 0.08 * snoise1(f * 31 + seed));
          const sl = slant * (0.6 + rng() * 0.8);
          const tx = -nys[s] * sl, ty = nxs[s] * sl; // along the trunk
          ctx.moveTo(ex + (rng() - 0.5) * 1.2, ey + (rng() - 0.5) * 1.2);
          ctx.lineTo(ex - nxs[s] * span * sideSign + tx, ey - nys[s] * span * sideSign + ty);
        }
        ctx.stroke();
      };
      ctx.lineWidth = 0.9;
      hatch(outer, 0.5, 3.2, 0.62, 4.5, tr.tree * 3 + 1);
      hatch(outer, 0.3, 5.5, 0.42, -4, tr.tree * 3 + 2);
      hatch(-outer, 0.16, 6, 0.3, 3.5, tr.tree * 3 + 3);

      // Bark: long broken lines following the grain, plus a knot or two
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      const grains = 6 + Math.floor(rng() * 4);
      for (let k = 0; k < grains; k++) {
        const off = (rng() - 0.5) * 0.7;
        const s0 = Math.floor(rng() * segs * 0.8), s1 = Math.min(segs, s0 + 3 + Math.floor(rng() * 8));
        for (let s = s0; s <= s1; s++) {
          const w = lerp(tr.w0, tr.w1, s / segs);
          const x = cxs[s] + nxs[s] * w * off + snoise1(s * 0.8 + k * 9) * 0.8;
          const y = cys[s] + nys[s] * w * off;
          s === s0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
      ctx.globalAlpha = 0.6;
      const knots = 1 + Math.floor(rng() * 2);
      for (let k = 0; k < knots; k++) {
        const s = Math.floor((0.2 + rng() * 0.6) * segs);
        const w = lerp(tr.w0, tr.w1, s / segs);
        const x = cxs[s] + nxs[s] * (rng() - 0.5) * w * 0.4;
        const y = cys[s] + nys[s] * (rng() - 0.5) * w * 0.4;
        const rx = w * 0.13, ry = rx * (1.6 + rng());
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0.2, 0, TAU);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(x, y, rx * 2.1, ry * 1.7, 0.2, -0.7, 2.5);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  drawBranches(ctx: CanvasRenderingContext2D, color: string, alpha: number) {
    const { n, depth, bx, by, cx, cy, ex, ey } = this;
    const wScale = 0.85 + 0.15 * this.L.u;
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    for (let d = 0; d <= MAX_DEPTH; d++) {
      ctx.lineWidth = WIDTHS[d] * wScale;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        if (depth[i] !== d) continue;
        ctx.moveTo(bx[i], by[i]);
        ctx.quadraticCurveTo(cx[i], cy[i], ex[i], ey[i]);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Leaves: little closed pen shapes. Two passes — plain ink and the ones
   * that turn violet in the season (blossom in spring, colour in autumn).
   * In winter most of the canopy is bare.
   */
  drawLeaves(ctx: CanvasRenderingContext2D, ink: string, violet: string, alpha: number, season: Season) {
    const { ln, lX, lY, lA, lSize, lPhase, lViolet } = this;
    const violetShare = season === 'spring' ? 0.9 : season === 'autumn' ? 1 : season === 'summer' ? 0.25 : 0;
    const keep = season === 'winter' ? 0.2 : 1;
    ctx.lineWidth = 0.95;
    for (let pass = 0; pass < 2; pass++) {
      ctx.beginPath();
      for (let j = 0; j < ln; j++) {
        const h = (lPhase[j] * 0.1) % 1;
        if (h > keep) continue;
        const isV = lViolet[j] === 1 && h < violetShare;
        if ((pass === 1) !== isV) continue;
        const x = lX[j], y = lY[j], a = lA[j], s = lSize[j];
        const ca = Math.cos(a), sa = Math.sin(a);
        const tx = x + ca * s, ty = y + sa * s;
        const mx = (x + tx) * 0.5, my = (y + ty) * 0.5;
        const px = -sa * s * 0.34, py = ca * s * 0.34;
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(mx + px, my + py, tx, ty);
        ctx.quadraticCurveTo(mx - px, my - py, x, y);
      }
      const c = pass === 0 ? ink : violet;
      ctx.fillStyle = c;
      ctx.strokeStyle = c;
      ctx.globalAlpha = alpha * (pass === 0 ? 0.1 : 0.16);
      ctx.fill();
      ctx.globalAlpha = alpha * (pass === 0 ? 0.75 : 0.85);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  drawGround(ctx: CanvasRenderingContext2D, ink: string, alpha: number) {
    const H = this.L.H;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.05;
    ctx.globalAlpha = alpha * 0.85;
    ctx.beginPath();
    for (let i = 0; i < this.gn; i++) {
      const x = this.gX[i], h = this.gH[i], nb = this.gN[i], lean = this.gLean[i];
      for (let b = 0; b < nb; b++) {
        const f = (b + 0.5) / nb - 0.5;
        const bh = h * (0.65 + 0.35 * Math.abs(Math.sin(i * 3.1 + b * 1.7)));
        const bl = lean + f * 0.9;
        const x0 = x + f * 5;
        ctx.moveTo(x0, H + 1);
        ctx.quadraticCurveTo(x0 + bl * bh * 0.25, H - bh * 0.55, x0 + bl * bh * 0.95, H - bh);
      }
    }
    ctx.stroke();

    // Ferns: a stem with paired pinnae that shorten toward the tip
    ctx.globalAlpha = alpha * 0.8;
    ctx.beginPath();
    for (let i = 0; i < this.fn; i++) {
      const x = this.fX[i], h = this.fH[i], dir = this.fDir[i], lean = this.fLean[i] + dir * 0.5;
      const steps = 7;
      let prevX = x, prevY = H + 1;
      ctx.moveTo(x, H + 1);
      for (let s = 1; s <= steps; s++) {
        const f = s / steps;
        const sx = x + lean * h * f * f * 1.1;
        const sy = H - h * f;
        ctx.lineTo(sx, sy);
        if (s < steps) {
          const pl = h * 0.32 * (1 - f * 0.8);
          const tx = sx - prevX, ty = sy - prevY;
          const tl = Math.hypot(tx, ty) || 1;
          const ux = tx / tl, uy = ty / tl;
          // pinnae angled 55° off the stem, both sides
          for (const side of [-1, 1]) {
            const c = Math.cos(0.95 * side), sn = Math.sin(0.95 * side);
            const px = ux * c - uy * sn, py = ux * sn + uy * c;
            ctx.moveTo(sx, sy);
            ctx.lineTo(sx + px * pl, sy + py * pl);
          }
          ctx.moveTo(sx, sy);
        }
        prevX = sx; prevY = sy;
      }
    }
    ctx.stroke();

    // Pebbles
    ctx.globalAlpha = alpha * 0.45;
    ctx.beginPath();
    for (let i = 0; i < this.pebbles.length; i += 3) {
      const x = this.pebbles[i], y = this.pebbles[i + 1], r = this.pebbles[i + 2];
      ctx.moveTo(x - r, y);
      ctx.quadraticCurveTo(x, y - r * 1.3, x + r, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  drawPuddles(ctx: CanvasRenderingContext2D, ink: string, alpha: number) {
    if (alpha <= 0.01) return;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 0.8;
    ctx.globalAlpha = alpha * 0.55;
    ctx.beginPath();
    for (const p of this.puddles) {
      ctx.moveTo(p.x + p.rx, p.y);
      ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, TAU);
      // a couple of reflection ticks
      ctx.moveTo(p.x - p.rx * 0.5, p.y - 0.5);
      ctx.lineTo(p.x - p.rx * 0.15, p.y - 0.5);
      ctx.moveTo(p.x + p.rx * 0.2, p.y + 0.8);
      ctx.lineTo(p.x + p.rx * 0.55, p.y + 0.8);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}
