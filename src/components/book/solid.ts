// The book as a solid thing that can be held any way up and opened any amount:
// what is seen while it is picked up, turned to the reader and opened, or put
// down again. Drawn on a canvas, in the pen of the still drawings, so that a
// frame of it can stand in for either end: the small book in the clearing,
// and the open one of the Blogs page (open-book.ts, whose measures it has).
//
// The book's own axes: x across the open book, y up from the foot of the pages,
// z out of the pages towards the reader; shut, its boards stand along z. In the
// eye's axes x goes right, y up and z towards the eye. Units: the book's.

import { BOARD_PROUD, BOARD_THICK, EYE_AWAY, LEANS_BACK, LEAVES_DEEP, PAGE_HEIGHT, PAGE_WIDTH, PRESSED, RIBBON, RIBBON_HALF, SHEETS, SPINE_DEEP, SPINE_HALF, surface } from './open-book';

type V2 = [number, number];
export type V3 = readonly [number, number, number];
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
export interface BookPose {
  left: Half;
  right: Half;
  /** from the book's axes to the eye's */
  turn: Turn;
  /** where the middle of the spine is, and how large one unit is, px */
  at: V2;
  size: number;
  /** 0 as if from infinitely far, 1 as the open page is seen */
  nearness: number;
}

const SHUT: Half = { raised: Math.PI / 2, hinge: LEAVES_DEEP, deep: LEAVES_DEEP, dip: 0 };
const FLAT: Half = { raised: 0, hinge: 0, deep: LEAVES_DEEP, dip: 1 };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const mixHalf = (a: Half, b: Half, t: number): Half => ({ raised: mix(a.raised, b.raised, t), hinge: mix(a.hinge, b.hinge, t), deep: mix(a.deep, b.deep, t), dip: mix(a.dip, b.dip, t) });
/** A half opened by `open`, 0 shut to 1 flat. */
export const opened = (open: number) => mixHalf(SHUT, FLAT, open);
/** The left half as it lies on the page: flat, or folded up by this angle (FOLD in open-book.ts). */
export const foldedBy = (angle: number, most: number): Half => ({ raised: angle, hinge: 0, deep: LEAVES_DEEP * (1 - (1 - PRESSED) * (angle / most)), dip: 1 });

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
/** As the open book of the page is held: leaning back a little. */
export const HELD: Turn = [-Math.sin(LEANS_BACK / 2), 0, 0, Math.cos(LEANS_BACK / 2)];

// ── Drawing ────────────────────────────────────────────────────────────────

export interface BookInks { ink: string; night: string; paper: string; board: string; ribbon: string; violet: string }
/** The widths of the pens, in pens. */
const EDGE = 1, FINE = 0.7, FINE_SHOWS = 0.62;
/** Points along a curve. */
const STEPS = 12;
/** On the boards' outside: the hinge's line, the tooled border and the leaf, as on the book in the clearing. */
const HINGE_LINE = 4;
const BORDER = { from: 8, side: 4, in: 4.5 } as const;
const LEAF_MIDDLE: V2 = [24, PAGE_HEIGHT * 0.52];
/** Where along the spine its two pairs of bands are. */
const BANDS = [0.16, 0.8];
const BAND_WIDE = 2.3;
/** The spine shut: half as wide as the book is thick, and round. */
const SPINE_ROUND = 2.6;
const SHUT_HALF = LEAVES_DEEP + BOARD_THICK;
const FOOT = -BOARD_PROUD, HEAD = PAGE_HEIGHT + BOARD_PROUD, FORE = PAGE_WIDTH + BOARD_PROUD;

/** Where on the drawing the book reaches: left, top, right, bottom, px. */
export type Reach = [number, number, number, number];

/** Draws the book, `pen` px wide. With `ctx` null it only says how far it reaches. */
export function drawBook(ctx: CanvasRenderingContext2D | null, pose: BookPose, pen: number, inks: BookInks): Reach {
  const m = matrixOf(pose.turn), halves = { [-1]: pose.left, 1: pose.right } as Record<Side, Half>, reach: Reach = [Infinity, Infinity, -Infinity, -Infinity];
  const seen = (x: number, y: number, z: number): V2 => {
    const up = y - PAGE_HEIGHT / 2, k = pose.size / (1 - (pose.nearness * (m[2][0] * x + m[2][1] * up + m[2][2] * z)) / EYE_AWAY);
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
  const face = (points: readonly V2[], fill: string) => {
    if (!ctx) return;
    path(points, true);
    ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = inks.ink; ctx.lineWidth = pen * EDGE; ctx.stroke();
  };
  const line = (points: readonly V2[], fine = true, closed = false) => {
    if (!ctx) return;
    path(points, closed);
    ctx.strokeStyle = inks.ink; ctx.lineWidth = pen * (fine ? FINE : EDGE); ctx.globalAlpha = fine ? FINE_SHOWS : 1; ctx.stroke(); ctx.globalAlpha = 1;
  };
  const run = (from: number, to: number, point: (at: number) => V2) => Array.from({ length: STEPS + 1 }, (_, i) => point(from + ((to - from) * i) / STEPS));
  /** Whether the side of something at `point` that looks along `normal` is turned to the eye (both in the book's axes). */
  const isSeen = ([nx, ny, nz]: V3, [x, y, z]: V3) => {
    const up = y - PAGE_HEIGHT / 2, look = m.map((row) => row[0] * nx + row[1] * ny + row[2] * nz), at = m.map((row) => row[0] * x + row[1] * up + row[2] * z);
    return look[2] * EYE_AWAY > pose.nearness * (look[0] * at[0] + look[1] * at[1] + look[2] * at[2]);
  };
  /** A face of one half: which way it looks (along its board, up, off its inside), its middle, and its outline, in that half's own measures. */
  const side3 = (side: Side, [along, up, off]: V3, isPoint: boolean): V3 => {
    const { raised, hinge } = halves[side], cos = Math.cos(raised), sin = Math.sin(raised);
    return [side * ((isPoint ? hinge : 0) + along * cos - off * sin), up, along * sin + off * cos];
  };
  const outside = (side: Side, looks: V3, middle: V3, outline: () => V2[], fill: string, then?: () => void) => {
    if (!ctx || !isSeen(side3(side, looks, false), side3(side, middle, true))) return;
    face(outline(), fill);
    then?.();
  };
  const ALONG: V3 = [1, 0, 0], UP: V3 = [0, 1, 0], DOWN: V3 = [0, -1, 0], IN: V3 = [0, 0, 1], OUT: V3 = [0, 0, -1];

  const board = (side: Side) => {
    const from = mix(0, SPINE_HALF, halves[side].dip), back = -BOARD_THICK, middle = PAGE_WIDTH / 2, half = PAGE_HEIGHT / 2;
    const slab = (...corners: V3[]) => () => corners.map(([along, up, off]) => on(side, along, up, off));
    // How far it reaches, whatever of it is seen.
    slab([from, HEAD, back], [FORE, HEAD, back], [FORE, FOOT, back], [from, FOOT, back], [FORE, HEAD, 0], [FORE, FOOT, 0])();
    outside(side, UP, [middle, HEAD, 0], slab([from, HEAD, back], [from, HEAD, 0], [FORE, HEAD, 0], [FORE, HEAD, back]), inks.board);
    outside(side, DOWN, [middle, FOOT, 0], slab([from, FOOT, 0], [from, FOOT, back], [FORE, FOOT, back], [FORE, FOOT, 0]), inks.board);
    outside(side, ALONG, [FORE, half, 0], slab([FORE, FOOT, back], [FORE, HEAD, back], [FORE, HEAD, 0], [FORE, FOOT, 0]), inks.board);
    outside(side, IN, [middle, half, 0], slab([from, HEAD, 0], [from, FOOT, 0], [FORE, FOOT, 0], [FORE, HEAD, 0]), inks.board, () => {
      const inset = 0.62;
      line(slab([from, FOOT + inset, 0], [FORE - inset, FOOT + inset, 0], [FORE - inset, HEAD - inset, 0], [from, HEAD - inset, 0])());
    });
    outside(side, OUT, [middle, half, back], slab([from, FOOT, back], [from, HEAD, back], [FORE, HEAD, back], [FORE, FOOT, back]), inks.paper, () => cover(side));
  };

  /** What is tooled into the outside of a board. */
  const cover = (side: Side) => {
    const at = ([along, up]: readonly [number, number]) => on(side, along, up, -BOARD_THICK), [cx, cy] = LEAF_MIDDLE;
    line([at([HINGE_LINE, FOOT + 0.4]), at([HINGE_LINE, HEAD - 0.4])], false);
    const left = BORDER.from, right = PAGE_WIDTH - BORDER.side, low = BORDER.in, high = PAGE_HEIGHT - BORDER.in;
    line([at([left, low]), at([right, low]), at([right, high]), at([left, high])], true, true);
    // The leaf: two bows from its stalk to its tip.
    const bow = (way: number) => run(0, 1, (t) => at([cx + way * 5.2 * Math.sin(Math.PI * t ** 0.85), cy + mix(-9, 12, t)]));
    line([...bow(-1), ...bow(1).reverse()], false, true);
    for (const vein of [[[0, -14], [0, 9]], [[-4, 1.5], [0, -3], [4, 1.5]], [[-3, 6], [0, 2.5], [3, 6]]] as V2[][]) line(vein.map(([x, y]) => at([cx + x, cy + y])));
  };

  const leaves = (side: Side) => {
    const { deep, dip } = halves[side], wide = PAGE_WIDTH, middle = wide / 2, half = PAGE_HEIGHT / 2, high = surface(wide, deep, dip);
    const along = (up: number, share: number) => run(0, wide, (a) => on(side, a, up, surface(a, deep, dip) * share));
    for (const [up, looks] of [[PAGE_HEIGHT, UP], [0, DOWN]] as const) {
      outside(side, looks, [middle, up, deep / 2], () => [...along(up, 1), on(side, wide, up, 0), on(side, 0, up, 0)], inks.paper, () => { for (let i = 1; i < SHEETS; i++) line(along(up, i / SHEETS).slice(1)); });
    }
    outside(side, ALONG, [wide, half, high / 2], () => [on(side, wide, 0, 0), on(side, wide, PAGE_HEIGHT, 0), on(side, wide, PAGE_HEIGHT, high), on(side, wide, 0, high)], inks.paper, () => {
      // The edges of the leaves, no two as long as the other.
      for (let i = 1; i < SHEETS; i++) line([on(side, wide, 0.4 + ((i * 7) % 5), (high * i) / SHEETS), on(side, wide, PAGE_HEIGHT - 0.4 - ((i * 3) % 4), (high * i) / SHEETS)]);
    });
    outside(side, IN, [middle, half, high], () => [...along(0, 1), ...along(PAGE_HEIGHT, 1).reverse()], inks.paper);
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
    const isHollow = isSeen([0, 0, 1], [0, PAGE_HEIGHT / 2, 0]), turned = isHollow ? [-1, 1] : Array.from({ length: STEPS * 2 + 1 }, (_, i) => i / STEPS - 1).filter((t) => { const [x, z] = section(t); return isSeen([t / half, 0, -Math.sqrt(1 - t * t) / deep], [x, PAGE_HEIGHT / 2, z]); });
    if (turned.length < 2) return;
    const round = (up: number) => run(turned[0], turned.at(-1)!, (t) => spineAt(t, up));
    face([...round(FOOT), ...round(HEAD).reverse()], isHollow ? inks.board : inks.night);
    if (!isHollow) for (const band of BANDS) for (const wide of [0, BAND_WIDE]) line(round(PAGE_HEIGHT * band + wide), false);
  };

  const ribbon = () => {
    const isOpenToEye = ([-1, 1] as const).every((side) => isSeen(side3(side, IN, false), side3(side, [PAGE_WIDTH / 2, PAGE_HEIGHT / 2, 0], true)));
    if (!ctx || open < 0.5 || !isOpenToEye) return;
    const { deep, dip } = halves[1];
    const edge = (off: number) => RIBBON.map(([across, up]) => on(1, Math.max(0.05, across + off), up, up > 0 ? surface(across, deep, dip) + 0.12 : 2.2 + up * 0.4));
    path([...edge(-RIBBON_HALF), ...edge(RIBBON_HALF).reverse()], true);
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

/** The book of the clearing leaning shut against its trunk, as the eye there sees it: a little from above, the leaf on its board turned to the clearing. */
const degrees = (n: number) => (n * Math.PI) / 180;
/** `[right, up, near]` directions in the wood, for an eye looking down by `pitch` and a thing leaning over to the right by `lean`. */
function asSeen(axes: readonly V3[], pitch: number, lean: number): Turn {
  const cos = Math.cos(lean), sin = Math.sin(lean), down = Math.sin(pitch), level = Math.cos(pitch);
  const [x, y, z] = axes.map(([a, b, c]): V3 => { const over = a * cos + b * sin, up = -a * sin + b * cos; return [over, up * level - c * down, up * down + c * level]; });
  return turnTo(x, y, z);
}
const LEANING_BY = degrees(38), LYING_BY = degrees(27);
export const LEANING: Pick<BookPose, 'left' | 'right' | 'turn'> = {
  left: SHUT, right: SHUT,
  turn: asSeen([[-Math.cos(LEANING_BY), 0, Math.sin(LEANING_BY)], [0, 1, 0], [-Math.sin(LEANING_BY), 0, -Math.cos(LEANING_BY)]], degrees(17), degrees(15)),
};
/** Put down open on its face, its spine for a ridge. */
export const FACE_DOWN: Pick<BookPose, 'left' | 'right' | 'turn'> = {
  left: opened(0.43), right: opened(0.43),
  turn: asSeen([[Math.sin(LYING_BY), 0, -Math.cos(LYING_BY)], [Math.cos(LYING_BY), 0, Math.sin(LYING_BY)], [0, -1, 0]], degrees(20), 0),
};
