// SKETCH. Procedural vector-ink geometry for a single neuron: a plump,
// concave-webbed soma silhouette with an axon hillock, organically tapering
// forked dendrites, a subtle nucleus, and asymmetric synaptic terminal arbors.
//
// Units: CSS px in margin coordinates, y down.

import { clamp, lerp, mulberry32, TAU } from '../../forest/world/math';
import type { Point } from '../../ink/pen';
import { curveThrough } from '../../work/trunk';

/** Axis-aligned box to stay clear of (e.g. a margin drawing). */
export interface Box {
  left: number;
  right: number;
  top: number;
  foot: number;
}

/** An incoming synaptic site that a dendrite of this neuron reaches up to meet. */
export interface DendriteTarget {
  /** Where the receiving dendrite tip ends, just across the cleft from the presynaptic bouton. */
  tip: Point;
  /** Center of the presynaptic bouton across the cleft. */
  fromBouton: Point;
}

/** Everything needed to place and orient one neuron in the margin. */
export interface NeuronSpec {
  id: number;
  x: number;
  y: number;
  /** Visual scale relative to a standard neuron (roughly 0.78 to 1.06). */
  scale: number;
  /** Direction (radians, 0 = right, PI/2 = down) in which the axon hillock leaves the soma. */
  axonAngle: number;
  /** Deterministic seed for organic asymmetry. */
  seed: number;
  /** Incoming synaptic points this neuron extends receiver dendrites toward. */
  receivers: readonly DendriteTarget[];
  /** Allowed bounds inside the margin, and drawing boxes to keep dendrites clear of. */
  bounds: { left: number; right: number; top: number; foot: number };
  avoid: readonly Box[];
}

/** Built SVG path data and key landmarks for one neuron. */
export interface NeuronGeometry {
  id: number;
  x: number;
  y: number;
  scale: number;
  /** Approximate vertical extent of the neuron body and dendrites. */
  yTop: number;
  yFoot: number;
  /** Closed SVG path for the soma, smooth concave webs, dendrite roots, and axon hillock. */
  somaPath: string;
  /** Center and radii of the nucleus (soft inner halo + solid core dot). */
  nucleus: { x: number; y: number; haloR: number; coreR: number };
  /** Primary receiver dendrite paths ordered tip -> soma so signal flows inward. */
  receiverPaths: string[];
  /** Primary/secondary dendrite branches ordered soma -> tip. */
  dendritePaths: string[];
  /** Delicate outer dendrite twigs (finer ink weight). */
  twigPaths: string[];
  /** Exact point and unit tangent where the outgoing axon joins the soma's axon hillock. */
  hillockTip: Point;
  hillockDir: Point;
}

/** Base soma radius at scale 1.0, px. Plump enough to read clearly as a cell body, not a star. */
const BASE_SOMA_R = 10.4;
/** How far a primary dendrite's webbed shoulder flares out before handing off to its curving stroke. */
const DENDRITE_FLARE_MULT = 1.44;
/** How far the funnel-shaped axon hillock extends from soma center. */
const HILLOCK_FLARE_MULT = 1.78;
/** Concave valley radius between adjacent arms — fuller than a star so the soma feels organic and soft. */
const VALLEY_MULT = 0.92;
/** Minimum angular gap between any two arms on the soma perimeter, radians. */
const MIN_ARM_GAP = 0.58;
/** Clearance kept between dendrite tips and margin drawings or edges, px. */
const DENDRITE_CLEAR = 8;

interface Arm {
  angle: number;
  kind: 'hillock' | 'receiver' | 'dendrite';
  shoulderSpread: number;
  flareLen: number;
  tipHalf: number;
  receiver?: DendriteTarget;
}

/** A quadratic Bezier curve segment with its exact control point so sub-branches attach seamlessly. */
interface QuadCurve {
  a: Point;
  c: Point;
  b: Point;
  d: string;
}

const fmt = (n: number) => `${Math.round(n * 10) / 10}`;

function normalizeAngle(a: number): number {
  let out = a % TAU;
  if (out < 0) out += TAU;
  return out;
}

function angleDiff(a: number, b: number): number {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

function pointClear(x: number, y: number, bounds: NeuronSpec['bounds'], avoid: readonly Box[]): boolean {
  if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.foot) return false;
  for (const box of avoid) {
    if (
      x >= box.left - DENDRITE_CLEAR &&
      x <= box.right + DENDRITE_CLEAR &&
      y >= box.top - DENDRITE_CLEAR &&
      y <= box.foot + DENDRITE_CLEAR
    ) {
      return false;
    }
  }
  return true;
}

/** Pull a candidate branch end back toward `origin` until it stays clear of drawings and edges. */
function fitBranchEnd(origin: Point, target: Point, bounds: NeuronSpec['bounds'], avoid: readonly Box[]): Point | null {
  const [ox, oy] = origin;
  const [tx, ty] = target;
  for (let frac = 1; frac >= 0.38; frac -= 0.15) {
    const px = ox + (tx - ox) * frac;
    const py = oy + (ty - oy) * frac;
    const mx = ox + (tx - ox) * frac * 0.55;
    const my = oy + (ty - oy) * frac * 0.55;
    if (pointClear(px, py, bounds, avoid) && pointClear(mx, my, bounds, avoid)) {
      return [px, py];
    }
  }
  return null;
}

/** Build a smoothly bowed quadratic curve from `a` to `b` and retain its control point. */
function makeQuad(a: Point, b: Point, bow: number): QuadCurve {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const c: Point = [
    (a[0] + b[0]) / 2 - (dy / len) * bow,
    (a[1] + b[1]) / 2 + (dx / len) * bow,
  ];
  return { a, c, b, d: `M${fmt(a[0])} ${fmt(a[1])}Q${fmt(c[0])} ${fmt(c[1])} ${fmt(b[0])} ${fmt(b[1])}` };
}

/** Exact point on a quadratic Bezier at parameter t in [0, 1]. */
function evalQuad({ a, c, b }: QuadCurve, t: number): Point {
  const u = 1 - t;
  return [
    u * u * a[0] + 2 * u * t * c[0] + t * t * b[0],
    u * u * a[1] + 2 * u * t * c[1] + t * t * b[1],
  ];
}

/** Tangent angle on a quadratic Bezier at parameter t in [0, 1]. */
function quadAngle({ a, c, b }: QuadCurve, t: number): number {
  const dx = 2 * (1 - t) * (c[0] - a[0]) + 2 * t * (b[0] - c[0]);
  const dy = 2 * (1 - t) * (c[1] - a[1]) + 2 * t * (b[1] - c[1]);
  return Math.atan2(dy, dx);
}

/**
 * Build the closed soma silhouette with soft concave webs between dendrite roots
 * and a smooth funnel into the axon hillock.
 */
function buildSomaContour(cx: number, cy: number, radius: number, arms: readonly Arm[], rng: () => number): string {
  const sorted = [...arms].sort((a, b) => a.angle - b.angle);
  const count = sorted.length;
  const parts: string[] = [];

  const tipPoint = (arm: Arm, side: -1 | 1): Point => {
    const ux = Math.cos(arm.angle);
    const uy = Math.sin(arm.angle);
    const px = -uy;
    const py = ux;
    return [
      cx + ux * arm.flareLen + px * side * arm.tipHalf,
      cy + uy * arm.flareLen + py * side * arm.tipHalf,
    ];
  };

  for (let i = 0; i < count; i++) {
    const curr = sorted[i];
    const next = sorted[(i + 1) % count];
    const currLeft = tipPoint(curr, -1);
    const currRight = tipPoint(curr, 1);
    const nextLeft = tipPoint(next, -1);

    if (i === 0) {
      parts.push(`M${fmt(currLeft[0])} ${fmt(currLeft[1])}`);
    }
    const capX = cx + Math.cos(curr.angle) * (curr.flareLen + curr.tipHalf * 0.75);
    const capY = cy + Math.sin(curr.angle) * (curr.flareLen + curr.tipHalf * 0.75);
    parts.push(`Q${fmt(capX)} ${fmt(capY)} ${fmt(currRight[0])} ${fmt(currRight[1])}`);

    let gap = next.angle - curr.angle;
    if (gap <= 0) gap += TAU;
    const midAngle = curr.angle + gap * 0.5;
    // Keep wide arcs gently rounded like an organic cell membrane, not pinched inward.
    const fullness = clamp(0.86 + (gap / 1.55) * 0.24, 0.88, 1.16);
    const valleyR = radius * VALLEY_MULT * fullness * (0.96 + rng() * 0.08);

    // Shoulder control points sit smoothly along the flare's concave base.
    const a1 = curr.angle + Math.min(curr.shoulderSpread, gap * 0.28);
    const a2 = next.angle - Math.min(next.shoulderSpread, gap * 0.28);
    const c1R = radius * (1.02 + (curr.kind === 'hillock' ? 0.14 : 0));
    const c2R = radius * (1.02 + (next.kind === 'hillock' ? 0.14 : 0));

    const ctrl1: Point = [cx + Math.cos(a1) * c1R, cy + Math.sin(a1) * c1R];
    const valley: Point = [cx + Math.cos(midAngle) * valleyR, cy + Math.sin(midAngle) * valleyR];
    const ctrl2: Point = [cx + Math.cos(a2) * c2R, cy + Math.sin(a2) * c2R];

    // Tangential handles at the valley keep the membrane smoothly curved across the midpoint.
    const handle = radius * clamp(gap * 0.22, 0.18, 0.34);
    const valleyIn: Point = [
      valley[0] + Math.sin(midAngle) * handle,
      valley[1] - Math.cos(midAngle) * handle,
    ];
    const valleyOut: Point = [
      valley[0] - Math.sin(midAngle) * handle,
      valley[1] + Math.cos(midAngle) * handle,
    ];
    parts.push(`C${fmt(ctrl1[0])} ${fmt(ctrl1[1])} ${fmt(valleyIn[0])} ${fmt(valleyIn[1])} ${fmt(valley[0])} ${fmt(valley[1])}`);
    parts.push(`C${fmt(valleyOut[0])} ${fmt(valleyOut[1])} ${fmt(ctrl2[0])} ${fmt(ctrl2[1])} ${fmt(nextLeft[0])} ${fmt(nextLeft[1])}`);
  }

  parts.push('Z');
  return parts.join('');
}

/** Generate complete flat-vector-ink geometry for one neuron. */
export function buildNeuronGeometry(spec: NeuronSpec): NeuronGeometry {
  const { id, x, y, scale, seed, receivers, bounds, avoid } = spec;
  const rng = mulberry32(seed);
  const radius = BASE_SOMA_R * scale;
  const axonAngle = normalizeAngle(spec.axonAngle);

  const arms: Arm[] = [
    {
      angle: axonAngle,
      kind: 'hillock',
      shoulderSpread: 0.32,
      flareLen: radius * HILLOCK_FLARE_MULT,
      tipHalf: 0.78,
    },
  ];

  const fitsAngle = (candidate: number, minGap = MIN_ARM_GAP) =>
    arms.every((arm) => Math.abs(angleDiff(arm.angle, candidate)) >= minGap);

  // Add one dedicated arm for each incoming synaptic receiver.
  for (const receiver of receivers) {
    const rawAngle = normalizeAngle(Math.atan2(receiver.tip[1] - y, receiver.tip[0] - x));
    let angle = rawAngle;
    if (!fitsAngle(angle, 0.44)) {
      const nudge = angleDiff(axonAngle, angle) >= 0 ? 0.46 : -0.46;
      angle = normalizeAngle(angle + nudge);
    }
    arms.push({
      angle,
      kind: 'receiver',
      shoulderSpread: 0.24,
      flareLen: radius * DENDRITE_FLARE_MULT,
      tipHalf: 0.58,
      receiver,
    });
  }

  // Fill the remaining arc around the soma with 5-6 total dendrites, slightly asymmetric.
  const targetDendrites = 5 + (rng() > 0.45 ? 1 : 0);
  const desiredTotal = targetDendrites + 1;
  for (let attempt = 0; attempt < 26 && arms.length < desiredTotal; attempt++) {
    const slot = (attempt + 0.5) / (targetDendrites + 0.35);
    const spread = TAU - 1.1;
    const candidate = normalizeAngle(axonAngle + 0.55 + (slot % 1) * spread + (rng() - 0.5) * 0.34);
    if (fitsAngle(candidate)) {
      arms.push({
        angle: candidate,
        kind: 'dendrite',
        shoulderSpread: 0.2 + rng() * 0.05,
        flareLen: radius * DENDRITE_FLARE_MULT * (0.92 + rng() * 0.14),
        tipHalf: 0.52,
      });
    }
  }

  const somaPath = buildSomaContour(x, y, radius, arms, rng);

  const hillockArm = arms[0];
  const hillockDir: Point = [Math.cos(hillockArm.angle), Math.sin(hillockArm.angle)];
  const hillockTip: Point = [
    x + hillockDir[0] * (hillockArm.flareLen - 0.5),
    y + hillockDir[1] * (hillockArm.flareLen - 0.5),
  ];

  const receiverPaths: string[] = [];
  const dendritePaths: string[] = [];
  const twigPaths: string[] = [];
  let yTop = y - radius;
  let yFoot = y + radius;

  const trackPoint = (p: Point) => {
    if (p[1] < yTop) yTop = p[1];
    if (p[1] > yFoot) yFoot = p[1];
  };
  trackPoint(hillockTip);

  for (const arm of arms) {
    if (arm.kind === 'hillock') continue;
    const ux = Math.cos(arm.angle);
    const uy = Math.sin(arm.angle);
    const root: Point = [x + ux * (arm.flareLen - 0.6), y + uy * (arm.flareLen - 0.6)];
    trackPoint(root);

    if (arm.kind === 'receiver' && arm.receiver) {
      const tip = arm.receiver.tip;
      trackPoint(tip);
      const bow = (rng() - 0.5) * Math.min(7, Math.hypot(root[0] - tip[0], root[1] - tip[1]) * 0.25);
      // Ordered tip -> root so signal enters at the cleft and flows into the soma.
      const recvCurve = makeQuad(tip, root, bow);
      receiverPaths.push(recvCurve.d);

      // Attach 1-2 organic side twigs directly onto exact points along the receiver curve.
      for (const [tAttach, side] of [[0.42, -1], [0.64, 1]] as const) {
        if (side === 1 && rng() < 0.32) continue;
        const base = evalQuad(recvCurve, tAttach);
        // Outward direction (toward the tip) plus a graceful fork angle.
        const outDir = quadAngle(recvCurve, tAttach) + Math.PI;
        const twigAngle = outDir + side * (0.44 + rng() * 0.34);
        const twigLen = (7 + rng() * 6.5) * scale;
        const rawEnd: Point = [
          base[0] + Math.cos(twigAngle) * twigLen,
          base[1] + Math.sin(twigAngle) * twigLen,
        ];
        const fitted = fitBranchEnd(base, rawEnd, bounds, avoid);
        if (fitted) {
          trackPoint(fitted);
          twigPaths.push(makeQuad(base, fitted, side * (0.9 + rng() * 1.4)).d);
        }
      }
      continue;
    }

    // Organic tree-like dendrite: curving primary trunk -> asymmetric primary continuation + side branch -> fine twigs.
    const swaySign = rng() > 0.5 ? 1 : -1;
    const trunkLen = (9 + rng() * 6.5) * scale;
    const trunkAngle = arm.angle + swaySign * (0.08 + rng() * 0.16);
    const rawFork: Point = [
      root[0] + Math.cos(trunkAngle) * trunkLen,
      root[1] + Math.sin(trunkAngle) * trunkLen,
    ];
    const fork = fitBranchEnd(root, rawFork, bounds, avoid);
    if (!fork) continue;
    trackPoint(fork);
    const trunkCurve = makeQuad(root, fork, swaySign * (1.2 + rng() * 1.8));
    dendritePaths.push(trunkCurve.d);

    const endHeading = quadAngle(trunkCurve, 1);

    // Dominant continuation branch (curves gently with the trunk's momentum, longer).
    const domSign = rng() > 0.5 ? swaySign : -swaySign;
    const domAngle = endHeading + domSign * (0.16 + rng() * 0.24);
    const domLen = (9.5 + rng() * 7.5) * scale;
    const domEnd = fitBranchEnd(
      fork,
      [fork[0] + Math.cos(domAngle) * domLen, fork[1] + Math.sin(domAngle) * domLen],
      bounds,
      avoid,
    );
    if (domEnd) {
      trackPoint(domEnd);
      const domCurve = makeQuad(fork, domEnd, -domSign * (1.1 + rng() * 1.8));
      dendritePaths.push(domCurve.d);

      // Fine tertiary twig peeling smoothly off an exact point along the dominant branch.
      if (rng() < 0.72) {
        const tSplit = 0.44 + rng() * 0.22;
        const splitPt = evalQuad(domCurve, tSplit);
        const splitHeading = quadAngle(domCurve, tSplit);
        const fineSign = -domSign;
        const fineAngle = splitHeading + fineSign * (0.48 + rng() * 0.34);
        const fineLen = (5.5 + rng() * 5.2) * scale;
        const fineEnd = fitBranchEnd(
          splitPt,
          [splitPt[0] + Math.cos(fineAngle) * fineLen, splitPt[1] + Math.sin(fineAngle) * fineLen],
          bounds,
          avoid,
        );
        if (fineEnd) {
          trackPoint(fineEnd);
          twigPaths.push(makeQuad(splitPt, fineEnd, fineSign * (0.7 + rng() * 1.1)).d);
        }
      }
    }

    // Secondary branch peeling off at a steeper angle (slightly shorter, asymmetric!).
    const secSign = -domSign;
    const secAngle = endHeading + secSign * (0.44 + rng() * 0.34);
    const secLen = (6.8 + rng() * 6.2) * scale;
    const secEnd = fitBranchEnd(
      fork,
      [fork[0] + Math.cos(secAngle) * secLen, fork[1] + Math.sin(secAngle) * secLen],
      bounds,
      avoid,
    );
    if (secEnd) {
      trackPoint(secEnd);
      const secCurve = makeQuad(fork, secEnd, secSign * (0.9 + rng() * 1.6));
      dendritePaths.push(secCurve.d);

      // Occasional delicate secondary twig.
      if (rng() < 0.38) {
        const tSplit = 0.48 + rng() * 0.16;
        const splitPt = evalQuad(secCurve, tSplit);
        const splitHeading = quadAngle(secCurve, tSplit);
        const twigAngle = splitHeading + -secSign * (0.46 + rng() * 0.28);
        const twigLen = (4.2 + rng() * 3.8) * scale;
        const twigEnd = fitBranchEnd(
          splitPt,
          [splitPt[0] + Math.cos(twigAngle) * twigLen, splitPt[1] + Math.sin(twigAngle) * twigLen],
          bounds,
          avoid,
        );
        if (twigEnd) {
          trackPoint(twigEnd);
          twigPaths.push(makeQuad(splitPt, twigEnd, -secSign * 0.7).d);
        }
      }
    }

    // Occasional early side-sprout off the trunk itself for that organic biological silhouette.
    if (rng() < 0.36) {
      const tEarly = 0.46 + rng() * 0.14;
      const earlyPt = evalQuad(trunkCurve, tEarly);
      const earlyHeading = quadAngle(trunkCurve, tEarly);
      const earlySide = -swaySign;
      const earlyAngle = earlyHeading + earlySide * (0.62 + rng() * 0.28);
      const earlyLen = (5.2 + rng() * 4.5) * scale;
      const earlyEnd = fitBranchEnd(
        earlyPt,
        [earlyPt[0] + Math.cos(earlyAngle) * earlyLen, earlyPt[1] + Math.sin(earlyAngle) * earlyLen],
        bounds,
        avoid,
      );
      if (earlyEnd) {
        trackPoint(earlyEnd);
        twigPaths.push(makeQuad(earlyPt, earlyEnd, earlySide * 0.8).d);
      }
    }
  }

  const nucleus = {
    x: x + (rng() - 0.5) * 1.1 * scale,
    y: y + (rng() - 0.5) * 1.1 * scale,
    haloR: radius * 0.42,
    coreR: radius * 0.2,
  };

  return {
    id,
    x,
    y,
    scale,
    yTop,
    yFoot,
    somaPath,
    nucleus,
    receiverPaths,
    dendritePaths,
    twigPaths,
    hillockTip,
    hillockDir,
  };
}

/** Terminal arbor geometry at the downstream end of an axon (organic forks + rounded synaptic boutons). */
export interface TerminalArbor {
  /** Primary branch continuing smoothly to the main synaptic bouton facing the postsynaptic dendrite. */
  primaryPath: string;
  /** Flanking terminal branches spreading asymmetrically beside the main synapse. */
  flankPaths: string[];
  /** Rounded synaptic boutons at each terminal tip. */
  boutons: Point[];
  /** Primary synaptic bouton center (faces the postsynaptic dendrite across the cleft). */
  mainBouton: Point;
  /** Three tiny cleft points bridging the hairline gap between mainBouton and receiverTip. */
  cleftDots: Point[];
}

/**
 * Build an asymmetric, organic axon terminal arbor (like the reaching terminal
 * branches at the bottom of the reference neurons) ending in delicate rounded boutons.
 */
export function buildTerminalArbor(
  branchOrigin: Point,
  mainBouton: Point,
  receiverTip: Point | null,
  scale: number,
  seed: number,
  bounds: NeuronSpec['bounds'],
  avoid: readonly Box[],
): TerminalArbor {
  const rng = mulberry32(seed);
  const dx = mainBouton[0] - branchOrigin[0];
  const dy = mainBouton[1] - branchOrigin[1];
  const dist = Math.hypot(dx, dy) || 1;
  const dirAngle = Math.atan2(dy, dx);

  const primaryCurve = makeQuad(branchOrigin, mainBouton, (rng() - 0.5) * Math.min(4.5, dist * 0.24));
  const flankPaths: string[] = [];
  const boutons: Point[] = [mainBouton];

  // Staggered branch origins along the primary stem so boutons sit at organic, varied heights (never a horizontal row).
  const branches: readonly { t: number; side: -1 | 1; angleOff: number; len: number; subFork: boolean }[] = [
    { t: 0.16, side: -1, angleOff: 0.62 + rng() * 0.26, len: (12.5 + rng() * 5.5) * scale, subFork: true },
    { t: 0.42, side: 1, angleOff: 0.48 + rng() * 0.3, len: (10.5 + rng() * 5.5) * scale, subFork: rng() > 0.35 },
  ];

  for (const br of branches) {
    const start = evalQuad(primaryCurve, br.t);
    const stemAngle = quadAngle(primaryCurve, br.t);
    const angle = stemAngle + br.side * br.angleOff;
    const rawEnd: Point = [start[0] + Math.cos(angle) * br.len, start[1] + Math.sin(angle) * br.len];
    const end = fitBranchEnd(start, rawEnd, bounds, avoid);
    if (!end) continue;
    const curve = makeQuad(start, end, br.side * (1.5 + rng() * 1.6));
    flankPaths.push(curve.d);
    boutons.push(end);

    if (br.subFork) {
      const subStart = evalQuad(curve, 0.48 + rng() * 0.14);
      const subHeading = quadAngle(curve, 0.55);
      // Peel one delicate sister finger slightly downward/inward toward the neighboring dendrite.
      const subSide = rng() > 0.5 ? br.side : -br.side;
      const subAngle = subHeading + subSide * (0.42 + rng() * 0.28);
      const subLen = (6.5 + rng() * 4.5) * scale;
      const subEnd = fitBranchEnd(
        subStart,
        [subStart[0] + Math.cos(subAngle) * subLen, subStart[1] + Math.sin(subAngle) * subLen],
        bounds,
        avoid,
      );
      if (subEnd) {
        flankPaths.push(makeQuad(subStart, subEnd, subSide * 1.0).d);
        boutons.push(subEnd);
      }
    }
  }

  // Three tiny neurotransmitter spark points bridging the hairline synaptic cleft.
  const cleftDots: Point[] = [];
  if (receiverTip) {
    const cx = receiverTip[0] - mainBouton[0];
    const cy = receiverTip[1] - mainBouton[1];
    const clen = Math.hypot(cx, cy) || 1;
    const px = -cy / clen;
    const py = cx / clen;
    for (const [along, across] of [[0.3, -1.5], [0.52, 0.2], [0.72, 1.4]] as const) {
      cleftDots.push([
        mainBouton[0] + cx * along + px * across,
        mainBouton[1] + cy * along + py * across,
      ]);
    }
  }

  // Keep curveThrough imported & available if needed for multi-segment smooth stems.
  void curveThrough;
  void lerp;

  return { primaryPath: primaryCurve.d, flankPaths, boutons, mainBouton, cleftDots };
}
