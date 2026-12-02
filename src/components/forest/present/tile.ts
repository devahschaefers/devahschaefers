// The forest's bitmaps. The trunks are shown by the page as one SVG; all the
// rest is drawn here, frame by frame, by the painters (paint/), on
// canvases at the screen's own density (devicePixelRatio, which already
// includes the browser's zoom), however high it is. Nothing is stretched up
// on screen, and a slow machine gets fewer frames, never softer ones.
//
// So that memory goes with what is drawn rather than with the screen, a
// layer is only as big as what is on it, and no single canvas is more than
// MAX_SIDE device px on a side (past that browsers refuse or fall back):
//
//   BoxLayer   one box: the whole viewport (soft light, rain), a strip along
//              the ground (grass, ferns), or a box that follows one creature
//              (owl, woodpecker, moon, butterflies, deer, fox, bear); cut into
//              tiles where it is bigger than MAX_SIDE, and given back while
//              there is nothing on it
//   CellLayer  a grid over the viewport of which only the cells something is
//              drawn in get a canvas: the canopy (the cells its boughs sweep,
//              merged into rectangles), the stars, and what falls and flies
//
// Each layer is a slot on the page (a <div> at its place in the stack); the
// page makes canvases in it when the scene asks for them (see host.ts),
// and places each one where the scene says (BOX floats per canvas).
//
// The scene draws (in a worker, usually) and the page places, each in its own
// time: a browser shows a worker's canvas as soon as it is drawn, and the
// page's move of it a frame or more later. So a canvas the page shows never
// moves or changes size. What goes somewhere new is drawn on a canvas the page
// has hidden, and the page shows it and hides the one it replaces in the same
// style change; that one keeps its last frame until then, and goes back to
// the pool only once the page says it has hidden it (Sync). Otherwise, for a
// frame, a butterfly or a run of boughs would show where its box was, not
// where it is.
//
// Pinch zoom magnifies the page without changing devicePixelRatio. Then the
// layers are drawn at the screen's density times the pinch, on the part of
// the page in view (a Clip) only, so the magnified boughs are as sharp as the
// trunks' SVG and memory stays near one screen's worth.

import { context, type Surface } from './surface';

/** Most device px on a side of any one canvas (past that browsers refuse or fall back). */
export const MAX_SIDE = 4096;

/**
 * A bitmap side is the box's side times its scale, rounded up; a hair under a
 * whole pixel (floating error) is not another pixel.
 */
export const PIXEL_SLOP = 1e-6;

/** The slots, back to front. The ones in FRONT are in front of the page. */
export const SLOTS = ['sky', 'soft', 'moon', 'canopy', 'canopygl', 'owl', 'pecker', 'ground', 'deer', 'fox',
  'grass', 'bear', 'rain', 'air', 'bf0', 'bf1', 'bf2'] as const;
export type SlotName = (typeof SLOTS)[number];
export const FRONT: readonly SlotName[] = ['grass', 'bear', 'rain', 'air', 'bf0', 'bf1', 'bf2'];

/**
 * Floats per canvas in a frame message: id, x, y, w, h (screen px), how it
 * is shown (Show), scale (bitmap px per screen px). For a canvas anchored to
 * the bottom, y is the height of its bottom edge above the viewport's.
 */
export const BOX = 7;
export const Show = { Hidden: 0, Top: 1, Bottom: 2, Stretch: 3 } as const;
export type Show = (typeof Show)[keyof typeof Show];

/** Frame messages sent to the page, and the last the page has placed. */
export interface Sync { seq: number; acked: number }

/** A part of the viewport (screen px) a layer is drawn in, when not all of it. */
export interface Clip { x0: number; y0: number; x1: number; y1: number }

/** The GPU canopy's grid square (where it reaches is marked on it), device px, unless ?forest=tile: says otherwise. */
export const DEFAULT_GL_TILE = 1024;

/** Device px on a side of a canvas in a layer drawn for the pinch (smaller, so a pan swaps less). */
export const PINCH_SIDE = 1024;

/** One canvas on the page. */
export class Tile {
  private ctx2d: CanvasRenderingContext2D | null = null;
  /** made on first use, so a tile can take another kind of context instead (sheet-layer.ts) */
  get ctx(): CanvasRenderingContext2D { return (this.ctx2d ??= context(this.s, { alpha: true })); }
  /** box in screen px */
  x = 0;
  y = 0;
  w = 0;
  h = 0;
  /** bitmap px per screen px */
  scale = 1;
  /** the page is to show it */
  vis = false;
  /** the bitmap has marks on it */
  inked = false;
  /** box or visibility changed since the page last heard */
  moved = true;
  /** the frame message that last told the page about it */
  sent = 0;
  /** what this canvas stands for in its layer ('' while spare) */
  key = '';

  constructor(readonly id: number, readonly s: Surface) {}

  get bytes() { return this.s.width * this.s.height * 4; }

  /** A bw x bh bitmap with its top-left at (x, y) screen px. Only on a canvas the page has hidden. */
  set(x: number, y: number, bw: number, bh: number, scale: number) {
    if (bw !== this.s.width || bh !== this.s.height) {
      this.s.width = bw; this.s.height = bh;
      this.inked = false;
    }
    this.x = x; this.y = y; this.w = bw / scale; this.h = bh / scale; this.scale = scale;
    this.moved = true;
  }

  /** Clear and hand over the context, set up to draw in screen px. */
  begin(): CanvasRenderingContext2D {
    const { ctx, scale } = this;
    if (this.inked) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.s.width, this.s.height);
    }
    ctx.setTransform(scale, 0, 0, scale, -this.x * scale, -this.y * scale);
    ctx.globalAlpha = 1;
    this.inked = true;
    return ctx;
  }

  show(on: boolean) { if (on !== this.vis) { this.vis = on; this.moved = true; } }

  /** Nothing on it. */
  wipe() {
    if (!this.inked) return;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.s.width, this.s.height);
    this.inked = false;
  }

  /** Back to the pool (the page has hidden it): wiped, and its memory given back. */
  release() {
    this.wipe();
    this.key = '';
    if (this.s.width !== 1 || this.s.height !== 1) { this.s.width = 1; this.s.height = 1; }
  }
}

/** Draws on one canvas; (x0, y0)-(x1, y1) is what the canvas covers (screen px), for culling. */
export type Painter = (ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) => void;

/** Rectangles a layer wants canvases on, by key: x, y (screen px), bitmap w, h. */
export type Rects = Map<string, [number, number, number, number]>;

