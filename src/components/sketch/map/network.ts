// SKETCH. Plans a fanning neural network down the EEG post's right-hand margin.
// Neurons occupy open gaps (fanning out two-wide where room allows) and free
// corridors beside margin drawings; smooth S-curved axons weave around every
// drawing box and end in synaptic terminal arbors facing downstream dendrites.
//
// Units: CSS px from the margin's upper-left corner, y down.

import { clamp, lerp, mulberry32 } from '../../forest/world/math';
import type { Point } from '../../ink/pen';
import { curveThrough } from '../../work/trunk';
import type { Margin } from './indicator';
import {
  buildNeuronGeometry,
  buildTerminalArbor,
  type Box,
  type DendriteTarget,
  type NeuronGeometry,
  type TerminalArbor,
} from './neuron';

/** Deterministic layout seed so resizes keep a stable, harmonious network. */
const NETWORK_SEED = 137;
/** Horizontal padding kept inside the margin's left (text) and right (page edge) boundaries, px. */
const EDGE_LEFT = 14;
const EDGE_RIGHT = 10;
/** Clearance kept between neuron/axon routing corridors and every margin drawing box, px. */
const DRAWING_PAD_X = 12;
const DRAWING_PAD_Y = 14;
/** Minimum free corridor width needed to place a neuron soma comfortably, px. */
const MIN_NEURON_CORRIDOR = 64;
/** Minimum free corridor width to fan out into two staggered side-by-side neurons, px. */
const FAN_OUT_CORRIDOR = 124;
/** Typical vertical spacing between neuron tiers, px. */
const TIER_STEP_MIN = 148;
const TIER_STEP_MAX = 184;
/** Vertical clearance probed above and below a neuron soma (above is taller for receiver dendrites + terminal arbor), px. */
const SOMA_PROBE_TOP = 38;
const SOMA_PROBE_FOOT = 28;
/** Half-window scanned around each target tier height to seek open fanning gaps between drawings, px. */
const GAP_SEEK_RANGE = 38;
/** Width of the synaptic cleft between a presynaptic bouton and postsynaptic dendrite tip, px. */
const SYNAPTIC_CLEFT = 4.6;
/** Distance above a neuron soma where its receiving dendrite tips wait for incoming synapses, px. */
const RECEIVER_REACH = 24;
/** Length of the terminal arbor forks above each synaptic bouton, px. */
const ARBOR_SPAN = 15;
/** Vertical sample step when routing an axon around drawings, px. */
const ROUTE_STEP_Y = 16;

/** One precomputed point along an axon curve for fast lookup without DOM geometry calls. */
export interface PathSample {
  x: number;
  y: number;
  /** Normalized cumulative arc length in [0, 1]. */
  s: number;
}

/** A continuous axon trunk or collateral branch with precomputed arc-length samples. */
export interface AxonSegment {
  id: number;
  d: string;
  yStart: number;
  yEnd: number;
  samples: PathSample[];
  /** Optional terminal arbor + synaptic cleft at the bottom end of this segment. */
  arbor?: TerminalArbor;
  /** Vertical coordinate where the synaptic cleft sparks fire, if paired with a downstream neuron. */
  synapseY?: number;
}

/** One vertical render band (its own small <svg>) so scrolling only repaints the active slice. */
export interface NetworkBand {
  yMin: number;
  yMax: number;
  /** Soft activation bounds including spark decay and dendrites. */
  activeStart: number;
  activeEnd: number;
  neurons: NeuronGeometry[];
  axons: AxonSegment[];
}

export interface PlannedNetwork {
  wide: number;
  high: number;
  /** Subtle dormant lead-in connecting visually from the EEG portrait's base down to y = 0. */
  portraitStub: string;
  bands: NetworkBand[];
  neurons: NeuronGeometry[];
  axons: AxonSegment[];
}

interface Interval {
  left: number;
  right: number;
}

interface PlannedNode {
  id: number;
  tier: number;
  x: number;
  y: number;
  scale: number;
  axonAngle: number;
  seed: number;
  receivers: DendriteTarget[];
  children: number[];
}

const fmt = (n: number) => `${Math.round(n * 10) / 10}`;

/** Compute all free horizontal intervals across [EDGE_LEFT, wide - EDGE_RIGHT] avoiding drawings in [y0, y1]. */
function freeIntervals(
  wide: number,
  drawings: readonly Box[],
  y0: number,
  y1: number,
  padX = DRAWING_PAD_X,
  padY = DRAWING_PAD_Y,
): Interval[] {
  let intervals: Interval[] = [{ left: EDGE_LEFT, right: Math.max(EDGE_LEFT + 10, wide - EDGE_RIGHT) }];
  for (const box of drawings) {
    if (box.foot + padY < y0 || box.top - padY > y1) continue;
    const cutLeft = box.left - padX;
    const cutRight = box.right + padX;
    const next: Interval[] = [];
    for (const iv of intervals) {
      if (cutRight <= iv.left || cutLeft >= iv.right) {
        next.push(iv);
      } else {
        if (cutLeft > iv.left + 2) next.push({ left: iv.left, right: cutLeft });
        if (cutRight < iv.right - 2) next.push({ left: cutRight, right: iv.right });
      }
    }
    intervals = next;
  }
  return intervals;
}

/** Pick the safest horizontal interval across [y0, y1], preferring one close to `preferX`. */
function bestInterval(
  wide: number,
  drawings: readonly Box[],
  y0: number,
  y1: number,
  preferX: number,
  minWidth = 14,
  padX = DRAWING_PAD_X,
  padY = DRAWING_PAD_Y,
): Interval {
  const intervals = freeIntervals(wide, drawings, y0, y1, padX, padY);
  const viable = intervals.filter((iv) => iv.right - iv.left >= minWidth);
  const pool = viable.length > 0 ? viable : intervals;
  if (pool.length === 0) {
    const cx = clamp(preferX, EDGE_LEFT, wide - EDGE_RIGHT);
    return { left: Math.max(EDGE_LEFT, cx - 8), right: Math.min(wide - EDGE_RIGHT, cx + 8) };
  }
  let best = pool[0];
  let bestScore = Infinity;
  for (const iv of pool) {
    const clamped = clamp(preferX, iv.left, iv.right);
    const dist = Math.abs(clamped - preferX);
    const widthBonus = (iv.right - iv.left) * 0.1;
    const score = dist - widthBonus;
    if (score < bestScore) {
      bestScore = score;
      best = iv;
    }
  }
  return best;
}

/** Sample a smooth quadratic spline (`curveThrough` convention) into dense {x, y, s} arc-length samples. */
function sampleCurveThrough(controlPoints: readonly Point[]): PathSample[] {
  const raw: Point[] = [];
  if (controlPoints.length < 2) {
    const p = controlPoints[0] ?? [0, 0];
    return [{ x: p[0], y: p[1], s: 0 }];
  }
  if (controlPoints.length === 2) {
    const [a, b] = controlPoints;
    const steps = 10;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      raw.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]);
    }
  } else {
    let curr: Point = controlPoints[0];
    raw.push(curr);
    for (let i = 1; i < controlPoints.length - 1; i++) {
      const ctrl = controlPoints[i];
      const next = controlPoints[i + 1];
      const end: Point = i === controlPoints.length - 2 ? next : [(ctrl[0] + next[0]) / 2, (ctrl[1] + next[1]) / 2];
      const segSteps = 6;
      for (let k = 1; k <= segSteps; k++) {
        const t = k / segSteps;
        const u = 1 - t;
        raw.push([
          u * u * curr[0] + 2 * u * t * ctrl[0] + t * t * end[0],
          u * u * curr[1] + 2 * u * t * ctrl[1] + t * t * end[1],
        ]);
      }
      curr = end;
    }
  }

  let total = 0;
  const dists = [0];
  for (let i = 1; i < raw.length; i++) {
    total += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]);
    dists.push(total);
  }
  const denom = total || 1;
  return raw.map(([x, y], i) => ({ x, y, s: dists[i] / denom }));
}

/**
 * Route an organic S-curved axon from `start` to `end` that leaves smoothly along
 * `startDir` (like the sweeping axons in the reference) and strictly clears every drawing box.
 */
function routeAxonPoints(
  start: Point,
  end: Point,
  startDir: Point,
  swing: number,
  wide: number,
  drawings: readonly Box[],
): Point[] {
  const dy = Math.max(8, end[1] - start[1]);
  const count = Math.max(4, Math.min(20, Math.round(dy / ROUTE_STEP_Y)));
  const pts: Point[] = [];
  const limits: Interval[] = [];
  let clampedAny = false;

  // Tangent strength scales with vertical run so short collaterals stay supple and long runs sweep gracefully.
  const leadStrength = Math.min(54, dy * 0.52);

  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const y = lerp(start[1], end[1], t);
    if (i === 0) {
      pts.push(start);
      limits.push({ left: start[0], right: start[0] });
      continue;
    }
    if (i === count) {
      pts.push(end);
      limits.push({ left: end[0], right: end[0] });
      continue;
    }
    // Cubic Hermite S-curve: leaves with exact C1 tangency along startDir and arrives smoothly at the arbor.
    const h00 = 2 * t * t * t - 3 * t * t + 1;
    const h10 = t * t * t - 2 * t * t + t;
    const h01 = -2 * t * t * t + 3 * t * t;
    const startSlopeX = (startDir[0] / Math.max(0.35, startDir[1])) * leadStrength;
    // Envelope sin(pi*t) keeps sWave's derivative strictly 0 at t=0 and t=1, preserving silky C1 tangency.
    const sWave = Math.sin(t * Math.PI * 2) * Math.sin(t * Math.PI) * swing;
    const idealX = h00 * start[0] + h10 * startSlopeX + h01 * end[0] + sWave;

    // Look ahead & behind by ROUTE_STEP_Y so diagonals never cut across a drawing corner.
    const iv = bestInterval(wide, drawings, y - ROUTE_STEP_Y, y + ROUTE_STEP_Y, idealX, 12, DRAWING_PAD_X, 6);
    const pad = Math.min(5, (iv.right - iv.left) * 0.14);
    const safeIv = { left: iv.left + pad, right: iv.right - pad };
    limits.push(safeIv);
    const clampedX = clamp(idealX, safeIv.left, safeIv.right);
    if (Math.abs(clampedX - idealX) > 0.5) clampedAny = true;
    pts.push([clampedX, y]);
  }

  // Push any waypoint whose neighborhood grazes a drawing corner strictly outside, then smooth gently inside safe corridors.
  const clampPointOutOfDrawings = (px: number, py: number, lim: Interval): number => {
    let x = clamp(px, lim.left, lim.right);
    for (const box of drawings) {
      if (py >= box.top - 12 && py <= box.foot + 12 && x >= box.left - DRAWING_PAD_X && x <= box.right + DRAWING_PAD_X) {
        const goLeft = x - box.left < box.right - x;
        x = goLeft
          ? Math.max(EDGE_LEFT, box.left - DRAWING_PAD_X)
          : Math.min(wide - EDGE_RIGHT, box.right + DRAWING_PAD_X);
        clampedAny = true;
      }
    }
    return x;
  };

  for (let i = 1; i < pts.length - 1; i++) {
    pts[i] = [clampPointOutOfDrawings(pts[i][0], pts[i][1], limits[i]), pts[i][1]];
  }

  // Only relax waypoints gently when clamping occurred (so open-space S-curves keep their full lush sweep,
  // while drawing-hugging detours round their corners smoothly over several stations!).
  if (clampedAny) {
    for (let pass = 0; pass < 12; pass++) {
      for (let i = 1; i < pts.length - 1; i++) {
        const avgX = pts[i - 1][0] * 0.3 + pts[i][0] * 0.4 + pts[i + 1][0] * 0.3;
        pts[i] = [clampPointOutOfDrawings(avgX, pts[i][1], limits[i]), pts[i][1]];
      }
    }
  }

  return pts;
}

/** Look up the normalized arc-length fraction and (x, y) point on an axon at vertical coordinate `y`. */
export function sampleAxonAtY(samples: readonly PathSample[], y: number): { s: number; x: number; y: number } {
  const first = samples[0];
  const last = samples[samples.length - 1];
  if (y <= first.y) return { s: 0, x: first.x, y: first.y };
  if (y >= last.y) return { s: 1, x: last.x, y: last.y };
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i];
    if (b.y >= y) {
      const span = b.y - a.y;
      const t = span > 0.0001 ? clamp((y - a.y) / span, 0, 1) : 1;
      return {
        s: lerp(a.s, b.s, t),
        x: lerp(a.x, b.x, t),
        y: lerp(a.y, b.y, t),
      };
    }
  }
  return { s: 1, x: last.x, y: last.y };
}

/** Plan the full fanning neural network for the given margin geometry. */
export function planNetwork(margin: Margin): PlannedNetwork {
  const rng = mulberry32(NETWORK_SEED);
  const { wide, high, portrait, drawings } = margin;
  const bounds = { left: EDGE_LEFT, right: wide - EDGE_RIGHT, top: 2, foot: high - 2 };

  const nodes: PlannedNode[] = [];
  const tiers: PlannedNode[][] = [];
  let nextNodeId = 0;

  // ── 1. Place Root Neuron below the EEG head portrait ──────────────────────
  const rootY = clamp(54, 34, Math.max(36, high * 0.25));
  const rootIv = bestInterval(wide, drawings, rootY - 26, rootY + 26, portrait.x, MIN_NEURON_CORRIDOR);
  const rootX = clamp(portrait.x, rootIv.left + 26, rootIv.right - 26);
  const rootNode: PlannedNode = {
    id: nextNodeId++,
    tier: 0,
    x: rootX,
    y: rootY,
    scale: 1.0,
    axonAngle: Math.PI / 2 - 0.5,
    seed: Math.floor(rng() * 1e6) + 17,
    receivers: [],
    children: [],
  };
  nodes.push(rootNode);
  tiers.push([rootNode]);

  // ── 2. Place Fanning Tiers down the rest of the margin ────────────────────
  let cursorY = rootY + TIER_STEP_MIN + rng() * 16;
  const lastTierLimit = high - 92;
  let lastFanTwo = false;
  let staggerSign = 1;

  while (cursorY < lastTierLimit) {
    // Scan a small vertical window around cursorY to prefer open pockets where the network can fan out 2-wide.
    let bestY = cursorY;
    let widest: Interval | null = null;
    let bestScore = -1;
    const minProbe = Math.max(rootY + 108, cursorY - GAP_SEEK_RANGE);
    const maxProbe = Math.min(lastTierLimit, cursorY + GAP_SEEK_RANGE);
    for (let probeY = minProbe; probeY <= maxProbe; probeY += 12) {
      const open = freeIntervals(wide, drawings, probeY - SOMA_PROBE_TOP, probeY + SOMA_PROBE_FOOT);
      const localWidest = open.reduce<Interval | null>(
        (best, iv) => (!best || iv.right - iv.left > best.right - best.left ? iv : best),
        null,
      );
      if (!localWidest) continue;
      const span = localWidest.right - localWidest.left;
      // Favor wide open spaces strongly while staying near the natural vertical rhythm.
      const score = span - Math.abs(probeY - cursorY) * 0.45;
      if (score > bestScore) {
        bestScore = score;
        widest = localWidest;
        bestY = probeY;
      }
    }

    if (!widest || widest.right - widest.left < MIN_NEURON_CORRIDOR) {
      cursorY += 42;
      continue;
    }

    const span = widest.right - widest.left;
    const tierIndex = tiers.length;
    const tierNodes: PlannedNode[] = [];
    const shouldFanTwo = span >= FAN_OUT_CORRIDOR && (!lastFanTwo || rng() < 0.78);

    if (shouldFanTwo) {
      const leftX = widest.left + span * (0.24 + (rng() - 0.5) * 0.05);
      const rightX = widest.left + span * (0.76 + (rng() - 0.5) * 0.05);
      // Keep staggered heights strictly clear of adjacent drawings (including upper receiver dendrites + terminal arbor).
      const stagger = 12 + rng() * 8;
      const tryLeftY = clamp(bestY - staggerSign * stagger, rootY + 95, lastTierLimit);
      const tryRightY = clamp(bestY + staggerSign * stagger, rootY + 95, lastTierLimit);
      const leftOpen = freeIntervals(wide, drawings, tryLeftY - SOMA_PROBE_TOP, tryLeftY + SOMA_PROBE_FOOT).some(
        (iv) => leftX >= iv.left + 22 && leftX <= iv.right - 22,
      );
      const rightOpen = freeIntervals(wide, drawings, tryRightY - SOMA_PROBE_TOP, tryRightY + SOMA_PROBE_FOOT).some(
        (iv) => rightX >= iv.left + 22 && rightX <= iv.right - 22,
      );
      const yLeft = leftOpen ? tryLeftY : bestY;
      const yRight = rightOpen ? tryRightY : bestY;
      staggerSign *= -1;

      tierNodes.push(
        {
          id: nextNodeId++,
          tier: tierIndex,
          x: leftX,
          y: yLeft,
          scale: 0.86 + rng() * 0.14,
          axonAngle: Math.PI / 2 - 0.48,
          seed: Math.floor(rng() * 1e6) + tierIndex * 97 + 1,
          receivers: [],
          children: [],
        },
        {
          id: nextNodeId++,
          tier: tierIndex,
          x: rightX,
          y: yRight,
          scale: 0.85 + rng() * 0.14,
          axonAngle: Math.PI / 2 + 0.48,
          seed: Math.floor(rng() * 1e6) + tierIndex * 97 + 2,
          receivers: [],
          children: [],
        },
      );
      lastFanTwo = true;
    } else {
      const pad = Math.min(34, span * 0.36);
      const prevCenter = tiers[tierIndex - 1].reduce((s, n) => s + n.x, 0) / tiers[tierIndex - 1].length;
      const offsetBias = span > 125 ? (prevCenter > wide / 2 ? -0.18 : 0.18) * span : 0;
      const midX = (widest.left + widest.right) / 2 + offsetBias + (rng() - 0.5) * Math.min(18, span * 0.14);
      const x = clamp(midX, widest.left + pad, widest.right - pad);
      const scale = clamp((span - 16) / 84, 0.8, 1.02);
      tierNodes.push({
        id: nextNodeId++,
        tier: tierIndex,
        x,
        y: bestY,
        scale,
        axonAngle: Math.PI / 2 + (x < wide * 0.5 ? -0.45 : 0.45),
        seed: Math.floor(rng() * 1e6) + tierIndex * 97 + 3,
        receivers: [],
        children: [],
      });
      lastFanTwo = false;
    }

    nodes.push(...tierNodes);
    tiers.push(tierNodes);
    cursorY = bestY + lerp(TIER_STEP_MIN, TIER_STEP_MAX, rng());
  }

  // ── 2b. Add Occasional Interneuron Side-Branches in Long 1->1 Stretches ───
  // If two consecutive 1-neuron tiers span a generous open pocket with room on the opposite side,
  // place a compact sister neuron there (strictly clear of all drawings including its upper arbor).
  for (let t = 0; t < tiers.length - 1; t++) {
    if (tiers[t].length !== 1 || tiers[t + 1].length !== 1) continue;
    const upper = tiers[t][0];
    const lower = tiers[t + 1][0];
    const gapY = lower.y - upper.y;
    if (gapY < 162) continue;
    const midY = (upper.y + lower.y) * 0.52;
    const open = freeIntervals(wide, drawings, midY - SOMA_PROBE_TOP, midY + SOMA_PROBE_FOOT);
    const lineX = (upper.x + lower.x) / 2;
    for (const iv of open) {
      if (iv.right - iv.left < 126) continue;
      const candidateX = lineX < wide / 2 ? iv.right - 34 : iv.left + 34;
      if (Math.abs(candidateX - lineX) < 56) continue;
      // Ensure the full horizontal envelope around candidateX stays clear of every drawing box.
      if (candidateX - 28 < iv.left || candidateX + 28 > iv.right) continue;
      const sister: PlannedNode = {
        id: nextNodeId++,
        tier: t,
        x: candidateX,
        y: midY,
        scale: 0.78 + rng() * 0.1,
        axonAngle: Math.PI / 2 + (candidateX > lower.x ? 0.38 : -0.38),
        seed: Math.floor(rng() * 1e6) + t * 131 + 9,
        receivers: [],
        children: [lower.id],
      };
      upper.children.push(sister.id);
      nodes.push(sister);
      break;
    }
  }

  // ── 3. Wire Fanning Topology Between Consecutive Tiers ────────────────────
  for (let t = 0; t < tiers.length - 1; t++) {
    const parents = tiers[t];
    const children = tiers[t + 1];
    if (parents.length === 1 && children.length === 2) {
      parents[0].children.push(children[0].id, children[1].id);
    } else if (parents.length === 2 && children.length === 1) {
      parents[0].children.push(children[0].id);
      parents[1].children.push(children[0].id);
    } else if (parents.length === 2 && children.length === 2) {
      parents[0].children.push(children[0].id);
      parents[1].children.push(children[1].id);
      if (rng() < 0.45) {
        if (rng() < 0.5) parents[0].children.push(children[1].id);
        else parents[1].children.push(children[0].id);
      }
    } else {
      parents[0].children.push(children[0].id);
    }
  }

  // Aim each neuron's axon hillock outward into a lush S-curve sweep (like the reference neurons!).
  let curveFlip = 1;
  for (const node of nodes) {
    curveFlip *= -1;
    if (node.children.length === 0) {
      const towardOpen = wide / 2 - node.x;
      node.axonAngle = Math.PI / 2 - clamp(towardOpen / 110, -0.52, 0.52);
      continue;
    }
    const targetX = node.children.reduce((sum, id) => sum + nodes[id].x, 0) / node.children.length;
    const targetY = node.children.reduce((sum, id) => sum + nodes[id].y, 0) / node.children.length;
    const direct = Math.atan2(targetY - node.y, targetX - node.x);
    // Bow outward first (away from the right/left page edge if close to one, otherwise alternating smoothly).
    const roomRight = wide - EDGE_RIGHT - node.x;
    const roomLeft = node.x - EDGE_LEFT;
    const bowSide = roomRight < 46 ? 1 : roomLeft < 46 ? -1 : curveFlip;
    // Note: decreasing angle from PI/2 tilts right (+x); increasing tilts left (-x).
    node.axonAngle = clamp(direct + bowSide * 0.48, Math.PI * 0.16, Math.PI * 0.84);
  }

  // ── 4. Place Synaptic Landing Sites Above Each Receiving Neuron ───────────
  const synapseMap = new Map<string, { mainBouton: Point; receiverTip: Point; arborOrigin: Point }>();

  const rootReceiverTip: Point = [rootNode.x + (rng() - 0.5) * 4, rootNode.y - RECEIVER_REACH * 0.9];
  const rootBouton: Point = [rootReceiverTip[0], rootReceiverTip[1] - SYNAPTIC_CLEFT];
  rootNode.receivers.push({ tip: rootReceiverTip, fromBouton: rootBouton });

  const incomingParents = new Map<number, number[]>();
  for (const node of nodes) {
    for (const childId of node.children) {
      const list = incomingParents.get(childId) ?? [];
      list.push(node.id);
      incomingParents.set(childId, list);
    }
  }

  for (const child of nodes) {
    const parents = incomingParents.get(child.id);
    if (!parents || parents.length === 0) continue;
    const sortedParents = [...parents].sort((a, b) => nodes[a].x - nodes[b].x);
    const reach = RECEIVER_REACH * child.scale;

    sortedParents.forEach((parentId, idx) => {
      const parent = nodes[parentId];
      let angle: number;
      if (sortedParents.length === 1) {
        const approach = Math.atan2(parent.y - child.y, parent.x - child.x);
        angle = clamp(approach, -Math.PI * 0.78, -Math.PI * 0.22);
      } else {
        angle = idx === 0 ? -Math.PI * 0.68 : -Math.PI * 0.32;
      }

      const ux = Math.cos(angle);
      const uy = Math.sin(angle);
      const rawTip: Point = [child.x + ux * reach, child.y + uy * reach];
      const iv = bestInterval(wide, drawings, rawTip[1] - 8, rawTip[1] + 8, rawTip[0], 14);
      const receiverTip: Point = [clamp(rawTip[0], iv.left + 4, iv.right - 4), rawTip[1]];

      const dirX = receiverTip[0] - child.x;
      const dirY = receiverTip[1] - child.y;
      const dLen = Math.hypot(dirX, dirY) || 1;
      const nx = dirX / dLen;
      const ny = dirY / dLen;
      const mainBouton: Point = [
        receiverTip[0] + nx * SYNAPTIC_CLEFT,
        receiverTip[1] + ny * SYNAPTIC_CLEFT,
      ];
      const arborOrigin: Point = [
        clamp(mainBouton[0] + nx * ARBOR_SPAN * 0.65, iv.left + 4, iv.right - 4),
        mainBouton[1] - ARBOR_SPAN,
      ];

      child.receivers.push({ tip: receiverTip, fromBouton: mainBouton });
      synapseMap.set(`${parentId}->${child.id}`, { mainBouton, receiverTip, arborOrigin });
    });
  }

  // ── 5. Build All Neuron Geometries ────────────────────────────────────────
  const neuronGeoms: NeuronGeometry[] = nodes.map((node) =>
    buildNeuronGeometry({
      id: node.id,
      x: node.x,
      y: node.y,
      scale: node.scale,
      axonAngle: node.axonAngle,
      seed: node.seed,
      receivers: node.receivers,
      bounds,
      avoid: drawings,
    }),
  );

  // ── 6. Build All Axons, Smooth Tangential Fan-Outs & Terminal Arbors ──────
  const axons: AxonSegment[] = [];
  let nextAxonId = 0;

  const entryX = clamp(portrait.x, EDGE_LEFT + 12, wide - EDGE_RIGHT - 12);
  const portraitStub = `M${fmt(entryX)} ${fmt(portrait.y)}L${fmt(entryX)} 0`;

  // Entry axon from y = 0 right down to the root neuron's top synaptic bouton.
  const entryOrigin: Point = [entryX, 0];
  const entryArborBase: Point = [lerp(entryX, rootBouton[0], 0.65), Math.max(4, rootBouton[1] - 11)];
  const entryPts = routeAxonPoints(entryOrigin, entryArborBase, [0, 1], 0, wide, drawings);
  const entryArbor = buildTerminalArbor(entryArborBase, rootBouton, rootReceiverTip, 0.82, 901, bounds, drawings);
  axons.push({
    id: nextAxonId++,
    d: curveThrough(entryPts),
    yStart: 0,
    yEnd: rootBouton[1],
    samples: sampleCurveThrough(entryPts),
    arbor: entryArbor,
    synapseY: (rootBouton[1] + rootReceiverTip[1]) / 2,
  });

  // Connect every neuron to its child(ren): lush S-curves for 1->1, smooth tangential branch peel-off for 1->2!
  for (const node of nodes) {
    const geom = neuronGeoms[node.id];
    if (node.children.length === 1) {
      const childId = node.children[0];
      const syn = synapseMap.get(`${node.id}->${childId}`)!;
      // Swing follows the hillock departure side for a single cohesive sweeping S-curve.
      const swingDir = geom.hillockDir[0] >= 0 ? 1 : -1;
      const swing = (14 + rng() * 10) * swingDir;
      const pts = routeAxonPoints(geom.hillockTip, syn.arborOrigin, geom.hillockDir, swing, wide, drawings);
      const arbor = buildTerminalArbor(
        syn.arborOrigin,
        syn.mainBouton,
        syn.receiverTip,
        nodes[childId].scale,
        node.seed + 313,
        bounds,
        drawings,
      );
      axons.push({
        id: nextAxonId++,
        d: curveThrough(pts),
        yStart: geom.hillockTip[1],
        yEnd: syn.mainBouton[1],
        samples: sampleCurveThrough(pts),
        arbor,
        synapseY: (syn.mainBouton[1] + syn.receiverTip[1]) / 2,
      });
    } else if (node.children.length >= 2) {
      // Pick the child horizontally closer to this neuron as the primary sweeping axon (avoids sibling crossings),
      // and peel the collateral smoothly off toward the further child!
      const childSyns = node.children.map((cid) => ({ cid, syn: synapseMap.get(`${node.id}->${cid}`)! }));
      const dist0 = Math.abs(childSyns[0].syn.arborOrigin[0] - node.x);
      const dist1 = Math.abs(childSyns[1].syn.arborOrigin[0] - node.x);
      const primaryIdx = dist0 <= dist1 ? 0 : 1;
      const primary = childSyns[primaryIdx];
      const secondary = childSyns[1 - primaryIdx];

      const swingDir = geom.hillockDir[0] >= 0 ? 1 : -1;
      const primaryPts = routeAxonPoints(
        geom.hillockTip,
        primary.syn.arborOrigin,
        geom.hillockDir,
        swingDir * (16 + rng() * 8),
        wide,
        drawings,
      );
      const primarySamples = sampleCurveThrough(primaryPts);
      const primaryArbor = buildTerminalArbor(
        primary.syn.arborOrigin,
        primary.syn.mainBouton,
        primary.syn.receiverTip,
        nodes[primary.cid].scale,
        node.seed + primary.cid * 71,
        bounds,
        drawings,
      );
      axons.push({
        id: nextAxonId++,
        d: curveThrough(primaryPts),
        yStart: geom.hillockTip[1],
        yEnd: primary.syn.mainBouton[1],
        samples: primarySamples,
        arbor: primaryArbor,
        synapseY: (primary.syn.mainBouton[1] + primary.syn.receiverTip[1]) / 2,
      });

      // Peel the collateral branch off smoothly from an exact sample on the primary axon where open space starts!
      const earliestTargetY = secondary.syn.arborOrigin[1] - 32;
      const rawForkY = Math.min(earliestTargetY, lerp(geom.hillockTip[1], primary.syn.arborOrigin[1], 0.34));
      // If a drawing blocks crossing at rawForkY, wait until the first clear height below it (when possible).
      let forkY = rawForkY;
      for (let probeY = rawForkY; probeY <= earliestTargetY; probeY += 16) {
        const ivs = freeIntervals(wide, drawings, probeY - 6, probeY + 6);
        const wideEnough = ivs.some((iv) => iv.right - iv.left >= 120);
        if (wideEnough) {
          forkY = probeY;
          break;
        }
      }
      const forkSample = sampleAxonAtY(primarySamples, forkY);
      const forkAhead = sampleAxonAtY(primarySamples, forkY + 10);
      const fdx = forkAhead.x - forkSample.x;
      const fdy = Math.max(2, forkAhead.y - forkSample.y);
      const flen = Math.hypot(fdx, fdy) || 1;
      const collateralDir: Point = [fdx / flen, fdy / flen];
      const collateralSide = secondary.syn.arborOrigin[0] >= forkSample.x ? 1 : -1;
      const secPts = routeAxonPoints(
        [forkSample.x, forkSample.y],
        secondary.syn.arborOrigin,
        collateralDir,
        collateralSide * (14 + rng() * 8),
        wide,
        drawings,
      );
      const secArbor = buildTerminalArbor(
        secondary.syn.arborOrigin,
        secondary.syn.mainBouton,
        secondary.syn.receiverTip,
        nodes[secondary.cid].scale,
        node.seed + secondary.cid * 71,
        bounds,
        drawings,
      );
      axons.push({
        id: nextAxonId++,
        d: curveThrough(secPts),
        yStart: forkSample.y,
        yEnd: secondary.syn.mainBouton[1],
        samples: sampleCurveThrough(secPts),
        arbor: secArbor,
        synapseY: (secondary.syn.mainBouton[1] + secondary.syn.receiverTip[1]) / 2,
      });
    }
  }

  // ── 7. Final Terminal Arbors Reaching the Foot of the Post (`y = high`) ───
  const bottomTier = tiers[tiers.length - 1];
  const footBoutonY = high - 3;
  const footArborBaseY = Math.max(bottomTier[0].y + 28, footBoutonY - ARBOR_SPAN);
  const footIv = bestInterval(wide, drawings, footArborBaseY - 12, high, wide / 2, 24);

  bottomTier.forEach((node, idx) => {
    const geom = neuronGeoms[node.id];
    const targetFrac = bottomTier.length === 1 ? 0.5 : idx === 0 ? 0.3 : 0.7;
    const endX = clamp(lerp(footIv.left + 16, footIv.right - 16, targetFrac), footIv.left + 10, footIv.right - 10);
    const arborOrigin: Point = [endX, footArborBaseY];
    const mainBouton: Point = [endX, footBoutonY];
    const swingDir = geom.hillockDir[0] >= 0 ? 1 : -1;
    const pts = routeAxonPoints(geom.hillockTip, arborOrigin, geom.hillockDir, swingDir * 16, wide, drawings);
    const arbor = buildTerminalArbor(arborOrigin, mainBouton, null, 0.96, 777 + idx * 31, bounds, drawings);
    axons.push({
      id: nextAxonId++,
      d: curveThrough(pts),
      yStart: geom.hillockTip[1],
      yEnd: footBoutonY,
      samples: sampleCurveThrough(pts),
      arbor,
    });
  });

  // ── 8. Partition Into Compact Vertical SVG Bands for Fast Firefox Repaints ─
  const BAND_SIZE = 360;
  const bandCount = Math.max(1, Math.ceil(high / BAND_SIZE));
  const bands: NetworkBand[] = Array.from({ length: bandCount }, (_, i) => ({
    yMin: i === 0 ? Math.min(-20, portrait.y - 4) : i * BAND_SIZE,
    yMax: Math.min(high + 16, (i + 1) * BAND_SIZE),
    activeStart: high,
    activeEnd: 0,
    neurons: [],
    axons: [],
  }));

  const bandFor = (y: number) => bands[clamp(Math.floor(Math.max(0, y) / BAND_SIZE), 0, bandCount - 1)];

  for (const neuron of neuronGeoms) {
    const band = bandFor(neuron.y);
    band.neurons.push(neuron);
    band.yMin = Math.min(band.yMin, neuron.yTop - 10);
    band.yMax = Math.max(band.yMax, neuron.yFoot + 10);
    band.activeStart = Math.min(band.activeStart, neuron.yTop - 10);
    band.activeEnd = Math.max(band.activeEnd, neuron.yFoot + 14);
  }
  for (const axon of axons) {
    const midY = (axon.yStart + axon.yEnd) / 2;
    const band = bandFor(midY);
    band.axons.push(axon);
    band.yMin = Math.min(band.yMin, axon.yStart - 10);
    band.yMax = Math.max(band.yMax, axon.yEnd + 24);
    band.activeStart = Math.min(band.activeStart, axon.yStart - 8);
    band.activeEnd = Math.max(band.activeEnd, axon.yEnd + 28);
  }

  return {
    wide,
    high,
    portraitStub,
    bands: bands.filter((b) => b.neurons.length > 0 || b.axons.length > 0),
    neurons: neuronGeoms,
    axons,
  };
}
