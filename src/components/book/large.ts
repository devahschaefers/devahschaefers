// The book from close by, held any way up and opened any amount: what is seen
// while it is picked up, turned to the reader and opened, or put down again.
// It is the book of shape.ts and draw.ts, which are for its size in the
// clearing; grown to fill the window it needs its single leaves, the fold and
// some perspective. Drawn on a canvas, in the pen of the still drawings, so
// that a frame of it can stand in for either end: the small book in the
// clearing (heldAs() takes any pose of poses.ts), and the open one of the
// Blogs page (open-book.ts, whose measures it has).
//
// The book's own axes: x across the open book, y up from the foot of the pages,
// z out of the pages towards the reader; shut, its boards stand along z. In the
// eye's axes x goes right, y up and z towards the eye. Units: the book's.

import { TO_EYE, type Vec } from './space';
import { sideOf, type Pose } from './poses';
import { BOARD_PROUD, BOARD_THICK, EYE_AWAY, LEAVES_DEEP, PAGE_WIDTH, RIBBON, SHEETS, SPINE_DEEP, SPINE_HALF, SPREAD, surface } from './open-book';
import { WORN } from './wear';

type V2 = [number, number];
export type V3 = Vec;
/** A turn in space, as a unit quaternion. */
export type Turn = readonly [x: number, y: number, z: number, w: number];
type Side = -1 | 1;

/** How one half of the book lies. */
export interface Half {
  /** how far its board is raised from lying flat, radians: a right angle when shut */
  raised: number;
  /** how far its board's inside is from the middle of the spine */
  hinge: number;
  /** how deep its leaves are */
  deep: number;
  /** how much they dip into the fold, 0 shut to 1 open */
  dip: number;
}
export interface LargeBook {
  left: Half;
  right: Half;
  /** from the book's axes to the eye's */
  turn: Turn;
  /** where the middle of the spine is, and how large one unit is, px */
  at: V2;
  size: number;
  /** how high its pages are: PAGE_HEIGHT, or as much as is seen of a longer one */
  high: number;
  /** how much its pages look as they do on the Blogs page, lighter and worn at their edges: 0 as in the clearing, 1 as there */
  asRead: number;
  /** 0 as if from infinitely far, as the open page is seen; 1 from EYE_AWAY */
  nearness: number;
}

const SHUT: Half = { raised: Math.PI / 2, hinge: LEAVES_DEEP, deep: LEAVES_DEEP, dip: 0 };
const FLAT: Half = { raised: 0, hinge: 0, deep: LEAVES_DEEP, dip: 1 };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const mixHalf = (a: Half, b: Half, t: number): Half => ({ raised: mix(a.raised, b.raised, t), hinge: mix(a.hinge, b.hinge, t), deep: mix(a.deep, b.deep, t), dip: mix(a.dip, b.dip, t) });
/** A half opened by `open`, 0 shut to 1 flat. */
export const opened = (open: number) => mixHalf(SHUT, FLAT, open);

// ── Turning ────────────────────────────────────────────────────────────────

/** The turn that takes the book's axes to these three directions as the eye sees them. */
export function turnTo([a, b, c]: V3, [d, e, f]: V3, [g, h, i]: V3): Turn {
  // The usual way from a rotation matrix (its columns are given) to a quaternion.
  const w = Math.sqrt(Math.max(0, 1 + a + e + i)) / 2, x = Math.sqrt(Math.max(0, 1 + a - e - i)) / 2, y = Math.sqrt(Math.max(0, 1 - a + e - i)) / 2, z = Math.sqrt(Math.max(0, 1 - a - e + i)) / 2;
  return [Math.sign(f - h) * x, Math.sign(g - c) * y, Math.sign(b - d) * z, w];
}
/** Part of the way from one turn to another, the short way round. */
export function between(p: Turn, q: Turn, t: number): Turn {
  let dot = p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3];
  const way = dot < 0 ? -1 : 1;
  dot = Math.min(1, dot * way);
  const angle = Math.acos(dot), sin = Math.sin(angle), a = sin < 1e-4 ? 1 - t : Math.sin((1 - t) * angle) / sin, b = (sin < 1e-4 ? t : Math.sin(t * angle) / sin) * way;
  return [p[0] * a + q[0] * b, p[1] * a + q[1] * b, p[2] * a + q[2] * b, p[3] * a + q[3] * b];
}
function matrixOf([x, y, z, w]: Turn) {
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
  ];
}
/** As the open book of the page lies: flat before the eye. */
export const FLAT_ON: Turn = [0, 0, 0, 1];

/** What a pose of the clearing's book is, held here: which way it is turned and how far it is open. */
export function heldAs(pose: Pose): Pick<LargeBook, 'left' | 'right' | 'turn'> {
  const [, down, level] = TO_EYE, seen = ([x, y, z]: Vec): V3 => [x, y * level - z * down, y * down + z * level], half = opened(pose.open / (Math.PI / 2));
  return { left: half, right: half, turn: turnTo(seen(sideOf(pose)), seen(pose.up), seen(pose.out)) };
}

// ── Drawing ────────────────────────────────────────────────────────────────

export interface BookInks { ink: string; night: string; paper: string; under: string; pageRead: string; board: string; ribbon: string; violet: string }
/** The widths of the pens, in pens. */
const EDGE = 1, FINE = 0.7, FINE_SHOWS = 0.62;
/** Points along a curve. */
const STEPS = 12;
/** On the boards' outside: the hinge's line, the tooled border and the leaf, as on the book in the clearing. */
const HINGE_LINE = 4;
const BORDER = { from: 8, side: 4, in: 4.5 } as const;
const LEAF_MIDDLE = { along: 24, up: 0.52 } as const;
/** Where along the spine its two pairs of bands are. */
const BANDS = [0.16, 0.8];
const BAND_WIDE = 2.3;
/** The spine shut: half as wide as the book is thick, and round. */
const SPINE_ROUND = 2.6;
const SHUT_HALF = LEAVES_DEEP + BOARD_THICK;

/** Where on the drawing the book reaches: left, top, right, bottom, px. */
export type Reach = [number, number, number, number];

/** Draws the book, `pen` px wide. With `ctx` null it only says how far it reaches. */
export function drawLarge(ctx: CanvasRenderingContext2D | null, pose: LargeBook, pen: number, inks: BookInks): Reach {
  const m = matrixOf(pose.turn), { high } = pose, halves = { [-1]: pose.left, 1: pose.right } as Record<Side, Half>, reach: Reach = [Infinity, Infinity, -Infinity, -Infinity];
  /** Open, the lower leaves come out from under the top one at its side and foot, and the boards are as much larger: of its foot, and of its free side. */
  const spreadOf = (side: Side) => SPREAD * halves[side].dip, FOOT = -BOARD_PROUD - SPREAD * Math.min(pose.left.dip, pose.right.dip), HEAD = high + BOARD_PROUD;
  const seen = (x: number, y: number, z: number): V2 => {
    const up = y - high / 2, k = pose.size / (1 - (pose.nearness * (m[2][0] * x + m[2][1] * up + m[2][2] * z)) / EYE_AWAY);
    const p: V2 = [pose.at[0] + (m[0][0] * x + m[0][1] * up + m[0][2] * z) * k, pose.at[1] - (m[1][0] * x + m[1][1] * up + m[1][2] * z) * k];
    reach[0] = Math.min(reach[0], p[0]); reach[1] = Math.min(reach[1], p[1]); reach[2] = Math.max(reach[2], p[0]); reach[3] = Math.max(reach[3], p[1]);
    return p;
  };
  /** A point of one half: along its board from the spine, up, and off its inside. */
  const on = (side: Side, along: number, up: number, off: number): V2 => {
    const { raised, hinge } = halves[side], cos = Math.cos(raised), sin = Math.sin(raised);
    return seen(side * (hinge + along * cos - off * sin), up, along * sin + off * cos);
  };
  const path = (points: readonly V2[], closed: boolean) => {
    ctx!.beginPath();
    points.forEach(([x, y], i) => (i ? ctx!.lineTo(x, y) : ctx!.moveTo(x, y)));
    if (closed) ctx!.closePath();
  };
  /** `edges`: how much its outline shows. */
  const face = (points: readonly V2[], fill: string, edges = 1) => {
    if (!ctx) return;
    path(points, true);
    ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = inks.ink; ctx.lineWidth = pen * EDGE; ctx.globalAlpha = edges; ctx.stroke(); ctx.globalAlpha = 1;
  };
  const line = (points: readonly V2[], { fine = true, closed = false, shows = 1 } = {}) => {
    if (!ctx) return;
    path(points, closed);
    ctx.strokeStyle = inks.ink; ctx.lineWidth = pen * (fine ? FINE : EDGE); ctx.globalAlpha = shows * (fine ? FINE_SHOWS : 1); ctx.stroke(); ctx.globalAlpha = 1;
  };
  const run = (from: number, to: number, point: (at: number) => V2) => Array.from({ length: STEPS + 1 }, (_, i) => point(from + ((to - from) * i) / STEPS));
  /** Whether the side of something at `point` that looks along `normal` is turned to the eye (both in the book's axes). */
  const isSeen = ([nx, ny, nz]: V3, [x, y, z]: V3) => {
    const up = y - high / 2, look = m.map((row) => row[0] * nx + row[1] * ny + row[2] * nz), at = m.map((row) => row[0] * x + row[1] * up + row[2] * z);
    return look[2] * EYE_AWAY > pose.nearness * (look[0] * at[0] + look[1] * at[1] + look[2] * at[2]);
  };
  /** A face of one half: which way it looks (along its board, up, off its inside), its middle, and its outline, in that half's own measures. */
  const side3 = (side: Side, [along, up, off]: V3, isPoint: boolean): V3 => {
    const { raised, hinge } = halves[side], cos = Math.cos(raised), sin = Math.sin(raised);
    return [side * ((isPoint ? hinge : 0) + along * cos - off * sin), up, along * sin + off * cos];
  };
  const outside = (side: Side, looks: V3, middle: V3, outline: () => V2[], fill: string, then?: () => void, edges = 1) => {
    if (!ctx || !isSeen(side3(side, looks, false), side3(side, middle, true))) return;
    face(outline(), fill, edges);
    then?.();
  };
  const ALONG: V3 = [1, 0, 0], UP: V3 = [0, 1, 0], DOWN: V3 = [0, -1, 0], IN: V3 = [0, 0, 1], OUT: V3 = [0, 0, -1];

  const board = (side: Side) => {
    const from = mix(0, SPINE_HALF, halves[side].dip), FORE = PAGE_WIDTH + BOARD_PROUD + spreadOf(side), back = -BOARD_THICK, middle = PAGE_WIDTH / 2, half = high / 2;
    const slab = (...corners: V3[]) => () => corners.map(([along, up, off]) => on(side, along, up, off));
    // How far it reaches, whatever of it is seen.
    slab([from, HEAD, back], [FORE, HEAD, back], [FORE, FOOT, back], [from, FOOT, back], [FORE, HEAD, 0], [FORE, FOOT, 0])();
    outside(side, UP, [middle, HEAD, 0], slab([from, HEAD, back], [from, HEAD, 0], [FORE, HEAD, 0], [FORE, HEAD, back]), inks.board);
    outside(side, DOWN, [middle, FOOT, 0], slab([from, FOOT, 0], [from, FOOT, back], [FORE, FOOT, back], [FORE, FOOT, 0]), inks.board);
    outside(side, ALONG, [FORE, half, 0], slab([FORE, FOOT, back], [FORE, HEAD, back], [FORE, HEAD, 0], [FORE, FOOT, 0]), inks.board);
    outside(side, IN, [middle, half, 0], slab([from, HEAD, 0], [from, FOOT, 0], [FORE, FOOT, 0], [FORE, HEAD, 0]), inks.board, () => {
      const inset = 0.62;
      line(slab([from, FOOT + inset, 0], [FORE - inset, FOOT + inset, 0], [FORE - inset, HEAD - inset, 0], [from, HEAD - inset, 0])(), { shows: 1 - pose.asRead });
    });
    outside(side, OUT, [middle, half, back], slab([from, FOOT, back], [from, HEAD, back], [FORE, HEAD, back], [FORE, FOOT, back]), inks.paper, () => cover(side));
  };

  /** What is tooled into the outside of a board. */
  const cover = (side: Side) => {
    const at = ([along, up]: readonly [number, number]) => on(side, along, up, -BOARD_THICK), cx = LEAF_MIDDLE.along, cy = LEAF_MIDDLE.up * high;
    line([at([HINGE_LINE, FOOT + 0.4]), at([HINGE_LINE, HEAD - 0.4])], { fine: false });
    const left = BORDER.from, right = PAGE_WIDTH - BORDER.side, low = BORDER.in, top = high - BORDER.in;
    line([at([left, low]), at([right, low]), at([right, top]), at([left, top])], { closed: true });
    if (side < 0) return;
    // Only one of the two has the leaf (the right one, open towards the reader): two bows from its stalk to its tip.
    const bow = (way: number) => run(0, 1, (t) => at([cx + way * 5.2 * Math.sin(Math.PI * t ** 0.85), cy + mix(-9, 12, t)]));
    line([...bow(-1), ...bow(1).reverse()], { fine: false, closed: true });
    for (const vein of [[[0, -14], [0, 9]], [[-4, 1.5], [0, -3], [4, 1.5]], [[-3, 6], [0, 2.5], [3, 6]]] as V2[][]) line(vein.map(([x, y]) => at([cx + x, cy + y])));
  };

  const leaves = (side: Side) => {
    const { deep, dip } = halves[side], wide = PAGE_WIDTH, middle = wide / 2, half = high / 2, top = surface(wide, deep, dip), spread = spreadOf(side);
    /** Open flat, one sheet's edge runs on round the corner: no line across the lot of them there. */
    const corners = 1 - pose.asRead;
    /** The edge of the leaf that lies at this share of the depth, at the head (1) or the foot (0). */
    const along = (end: 0 | 1, share: number) => { const out = spread * (1 - share), up = end ? high : -out; return run(0, wide + out, (a) => on(side, a, up, surface(a, deep, dip) * share)); };
    for (const [end, looks] of [[1, UP], [0, [0, -top, spread]]] as const) {
      outside(side, looks, [middle, end * high, deep / 2], () => [...along(end, 1), ...along(end, 0).reverse()], inks.under, () => {
        for (let i = 1; i < SHEETS; i++) line(along(end, i / SHEETS).slice(pose.asRead ? 0 : 1));
        line(along(end, 0), { fine: false });
      }, corners);
    }
    const fore = (up: number, share: number) => on(side, wide + spread * (1 - share), up - (up ? 0 : spread * (1 - share)), top * share);
    outside(side, [top, 0, spread], [wide, half, top / 2], () => [fore(0, 0), fore(high, 0), fore(high, 1), fore(0, 1)], inks.under, () => {
      for (let i = 1; i < SHEETS; i++) line([fore(0, i / SHEETS), fore(high, i / SHEETS)]);
      line([fore(0, 0), fore(high, 0)], { fine: false });
    }, corners);
    outside(side, IN, [middle, half, top], () => [...along(0, 1), ...along(1, 1).reverse()], inks.paper, () => lookAsRead(side));
  };

  /** The page that lies open, as it is on the Blogs page (wear.ts). */
  const lookAsRead = (side: Side) => {
    if (!pose.asRead) return;
    const { deep, dip } = halves[side], at = (across: number, up: number) => on(side, across, up, surface(across, deep, dip));
    const frame = (fold: number, edge: number) => [...run(fold, PAGE_WIDTH - edge, (across) => at(across, edge)), ...run(PAGE_WIDTH - edge, fold, (across) => at(across, high - edge))];
    const page = frame(0, 0);
    ctx!.globalAlpha = pose.asRead;
    path(page, true);
    ctx!.fillStyle = inks.pageRead; ctx!.fill();
    for (const { tone, fold, edge } of WORN) {
      path(page, true);
      // All of the page but what is within: the way round of the inner outline does not matter to an even-odd fill.
      frame(fold, Math.max(0, edge)).forEach(([x, y], i) => (i ? ctx!.lineTo(x, y) : ctx!.moveTo(x, y)));
      ctx!.closePath();
      ctx!.fillStyle = tone; ctx!.fill('evenodd');
    }
    ctx!.globalAlpha = 1;
    line(page, { fine: false, closed: true });
  };

  const open = Math.min(halves[1].dip, halves[-1].dip);
  /** The spine from its left edge (`t` -1) to its right: its cross-section, and a point of it. */
  const half = mix(SHUT_HALF, SPINE_HALF * 1.15, open), deep = mix(SPINE_ROUND, SPINE_DEEP, open);
  const section = (t: number): V2 => [half * t, -mix(0, BOARD_THICK, open) - deep * mix(Math.sqrt(Math.max(0, 1 - t * t)), 1 - t * t, open)];
  const spineAt = (t: number, up: number) => { const [x, z] = section(t); return seen(x, up, z); };
  const spine = () => {
    if (!ctx) return;
    for (const [up, looks] of [[HEAD, UP], [FOOT, DOWN]] as const) if (isSeen(looks, [0, up, 0])) face(run(-1, 1, (t) => spineAt(t, up)), inks.night);
    // Of the round only the part that is turned to the eye, from edge to edge of it; or, open towards the eye, its hollow.
    const isHollow = isSeen([0, 0, 1], [0, high / 2, 0]), turned = isHollow ? [-1, 1] : Array.from({ length: STEPS * 2 + 1 }, (_, i) => i / STEPS - 1).filter((t) => { const [x, z] = section(t); return isSeen([t / half, 0, -Math.sqrt(1 - t * t) / deep], [x, high / 2, z]); });
    if (turned.length < 2) return;
    const round = (up: number) => run(turned[0], turned.at(-1)!, (t) => spineAt(t, up));
    face([...round(FOOT), ...round(HEAD).reverse()], isHollow ? inks.board : inks.night);
    if (!isHollow) for (const band of BANDS) for (const wide of [0, BAND_WIDE]) line(round(high * band + wide), { fine: false });
  };

  const ribbon = () => {
    const isOpenToEye = ([-1, 1] as const).every((side) => isSeen(side3(side, IN, false), side3(side, [PAGE_WIDTH / 2, high / 2, 0], true)));
    if (!ctx || open < 0.5 || !isOpenToEye) return;
    const { deep, dip } = halves[1], { across, wide, out, notch } = RIBBON;
    /** One of its edges, from the head of the book to its end below the foot. */
    const edge = (at: number, end: number) => [on(1, at, high, surface(at, deep, dip)), on(1, at, 0, surface(at, deep, dip)), on(1, at, -end, 0)];
    const ends = [...edge(across, out + notch), on(1, across + wide / 2, -out, 0), ...edge(across + wide, out + notch).reverse()];
    path(ends, true);
    ctx.globalAlpha = (open - 0.5) * 2;
    ctx.fillStyle = inks.ribbon; ctx.fill(); ctx.strokeStyle = inks.violet; ctx.lineWidth = pen; ctx.stroke();
    ctx.globalAlpha = 1;
  };

  // Back to front. The spine lies behind both halves, the halves on either
  // side of the middle, and in a half the board on one side of its leaves.
  const eye: V3 = [m[2][0], m[2][1], m[2][2]], order: Side[] = eye[0] > 0 ? [-1, 1] : [1, -1];
  if (eye[2] > 0) spine();
  if (ctx) { ctx.lineJoin = 'round'; ctx.lineCap = 'round'; }
  for (const side of order) {
    const { raised } = halves[side], inwards = -side * Math.sin(raised) * eye[0] + Math.cos(raised) * eye[2];
    if (inwards > 0) { board(side); leaves(side); } else { leaves(side); board(side); }
  }
  if (eye[2] <= 0) spine();
  if (eye[2] > 0) ribbon();
  return reach;
}
