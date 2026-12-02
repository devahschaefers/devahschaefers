// The GPU canopy's canvases: a few large sheets over the part of the view the
// canopy reaches, each a page canvas with a WebGL2 context of its own that
// draws on it in place (paint/webgl/canopy.ts). Nothing is copied on its way
// to the screen: handing a drawn frame to another canvas
// (transferToImageBitmap) is free in Chromium but a read back to the CPU in
// Firefox, about 9 ms for each 1024 px square.
//
// Where the canopy reaches is kept on a grid of equal squares over the
// viewport, as the other layers keep their cells: a square is marked once
// something is drawn in it, so the sheets change only when the canopy sways
// into a new square, not every frame. The sheets cover the marked squares'
// bounding box, held to the part in view, on whole device px, and cut into as
// few pieces as MAX_SIDE allows.
//
// Every sheet holds a WebGL context, and a browser keeps only a few alive at
// once, so the layer never has more than GL_CONTEXT_BUDGET canvases: those in
// use, those going and the spares a swap is drawn on. A pinch under way
// changes the sheets' density in place, without moving one; a pinch that
// settles, a pan, or a sway into a new square lays the sheets out again, on
// spare canvases the page shows in place of the old ones (tile.ts).

import { Layer, type Ask } from './layer';
import { MAX_SIDE, PIXEL_SLOP, Show, Tile, type Clip, type Rects, type SlotName, type Sync } from './tile';
import type { Surface } from './surface';

/** Draw the screen px from (x0, y0) on canvas `s` (as big as it is) at `density`, in place; false when it could not. */
export type RenderSheet = (s: Surface, x0: number, y0: number, density: number, flush: boolean) => boolean;

/**
 * WebGL contexts the canopy may hold at once, one per sheet canvas. Chromium
 * keeps at most 4 alive in a worker (16 on a page) and loses the oldest past
 * that; Firefox allows hundreds. Four is two sheets in use and two spare for a
 * swap: a view up to 8192 x 4096 device px, or 4096 x 8192.
 */
export const GL_CONTEXT_BUDGET = 4;

/** A pinch's density lands on the grid when it gives a whole number of device px to within this. */
const ON_GRID = 1e-3;

/** Is `v` a whole number (of device px), to within floating error? */
const whole = (v: number) => Math.abs(v - Math.round(v)) < ON_GRID;

/** A page canvas the GPU canopy draws on with WebGL, in place. */
export class SheetTile extends Tile {
  /** Nothing on it. (A canvas holds one kind of context: this one's is WebGL.) */
  wipe() {
    if (!this.inked) return;
    const gl = this.s.getContext('webgl2') as WebGL2RenderingContext | null;
    if (gl && !gl.isContextLost()) gl.clear(gl.COLOR_BUFFER_BIT);
    this.inked = false;
  }
}

/**
 * The canopy's sheets. The grid's squares are `square` screen px, and
 * `preferredSide` device px when laid out (`side` now, under a pinch in
 * place); the sheets are drawn at `scale` (the screen's density times the
 * pinch).
 */
export class SheetLayer extends Layer {
  readonly show = Show.Top;
  scale = 1;
  /** device px on a side of a grid square, and screen px */
  side = 0;
  square = 0;
  /** more sheets were needed than GL_CONTEXT_BUDGET allows (a view past 2 x 2 MAX_SIDE): the canopy must be drawn another way */
  overBudget = false;
  private W = 0;
  private H = 0;
  private nx = 0;
  private ny = 0;
  private span = [0, 0, 0, 0];
  private on = new Uint8Array(0);
  private dirty = false;
  private clip: Clip | null = null;
  private exact = true;
  /** each sheet's box in screen px as it was laid out, by key (so a density changed in place does not drift it) */
  private boxes = new Map<string, [number, number, number, number]>();

  constructor(name: SlotName, ask: Ask, sync: Sync, readonly preferredSide: number) {
    super(name, ask, sync);
  }

  /**
   * The viewport (screen px), the density, the part in view (all without a
   * clip), and whether the density must land exactly on whole device px (no
   * pinch, or a settled one). True when the grid or the part is new, so the
   * canopy's squares are marked again.
   */
  size(W: number, H: number, density: number, clip: Clip | null, exact: boolean): boolean {
    let side = Math.round(this.square * density);
    const fits = this.square > 0 && W === this.W && H === this.H && side >= this.preferredSide / 2 && side <= Math.min(MAX_SIDE, this.preferredSide * 2)
      && (!exact || Math.abs(this.square * density - side) < ON_GRID);
    let changed = false;
    if (!fits) {
      side = this.preferredSide;
      this.square = side / density; this.W = W; this.H = H;
      this.nx = Math.ceil(W / this.square - PIXEL_SLOP); this.ny = Math.ceil(H / this.square - PIXEL_SLOP);
      this.on = new Uint8Array(this.nx * this.ny);
      this.span = [-1, -1, -1, -1];
      this.dirty = changed = true;
    }
    this.side = side; this.scale = density; this.clip = clip; this.exact = exact;
    const { square, nx, ny } = this;
    const span = clip
      ? [Math.max(0, Math.floor(clip.x0 / square)), Math.max(0, Math.floor(clip.y0 / square)), Math.min(nx, Math.ceil(clip.x1 / square)), Math.min(ny, Math.ceil(clip.y1 / square))]
      : [0, 0, nx, ny];
    if (span.some((v, i) => v !== this.span[i])) {
      this.span = span;
      const [i0, j0, i1, j1] = span, on = this.on;
      for (let k = 0; k < on.length; k++) {
        const i = k % nx, j = (k / nx) | 0;
        if (on[k] && (i < i0 || i >= i1 || j < j0 || j >= j1)) on[k] = 0;
      }
      this.dirty = changed = true;
    }
    return changed;
  }

  /** Something will be drawn in (x0, y0)-(x1, y1), screen px. */
  want = (x0: number, y0: number, x1: number, y1: number) => {
    const square = this.square, nx = this.nx, [si0, sj0, si1, sj1] = this.span;
    const i0 = Math.max(si0, Math.floor(x0 / square)), i1 = Math.min(si1 - 1, Math.floor(x1 / square));
    const j0 = Math.max(sj0, Math.floor(y0 / square)), j1 = Math.min(sj1 - 1, Math.floor(y1 / square));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const k = j * nx + i;
        if (!this.on[k]) { this.on[k] = 1; this.dirty = true; }
      }
    }
  };

  /** Forget every square (a new layout). */
  clear() { this.on.fill(0); this.dirty = true; }

  get cells(): [number, number] { let n = 0; for (const v of this.on) n += v; return [n, this.on.length]; }
  get ready() { return !this.dirty; }
  protected arrived() { this.dirty = true; }

  /** Ask for spare canvases, never past the budget of contexts (in use, going, spare and asked for). */
  protected stock(n: number) { super.stock(Math.min(n, GL_CONTEXT_BUDGET - this.tiles.length - this.going.length)); }

  /** The sheets over the marked squares at this density, by key: their place (screen px) and size (device px). */
  private layOut(): Rects {
    const { on, nx, square, scale: density, clip } = this, rects: Rects = new Map();
    let i0 = Infinity, j0 = Infinity, i1 = -1, j1 = -1;
    for (let k = 0; k < on.length; k++) {
      if (!on[k]) continue;
      const i = k % nx, j = (k / nx) | 0;
      i0 = Math.min(i0, i); i1 = Math.max(i1, i);
      j0 = Math.min(j0, j); j1 = Math.max(j1, j);
    }
    this.boxes.clear();
    if (i1 < 0) return rects;
    // The squares' box, held to the viewport and the part in view, out to whole device px.
    const x0 = Math.max(i0 * square, clip?.x0 ?? 0), y0 = Math.max(j0 * square, clip?.y0 ?? 0);
    const x1 = Math.min((i1 + 1) * square, clip?.x1 ?? this.W, this.W), y1 = Math.min((j1 + 1) * square, clip?.y1 ?? this.H, this.H);
    const X0 = Math.floor(x0 * density + PIXEL_SLOP), Y0 = Math.floor(y0 * density + PIXEL_SLOP);
    const X1 = Math.ceil(x1 * density - PIXEL_SLOP), Y1 = Math.ceil(y1 * density - PIXEL_SLOP);
    // As few sheets as MAX_SIDE allows, of even size, meeting on whole device px.
    const cols = Math.ceil((X1 - X0) / MAX_SIDE), rows = Math.ceil((Y1 - Y0) / MAX_SIDE);
    for (let r = 0; r < rows; r++) {
      const b0 = Y0 + Math.floor(r * (Y1 - Y0) / rows), b1 = Y0 + Math.floor((r + 1) * (Y1 - Y0) / rows);
      for (let c = 0; c < cols; c++) {
        const a0 = X0 + Math.floor(c * (X1 - X0) / cols), a1 = X0 + Math.floor((c + 1) * (X1 - X0) / cols);
        const key = `${density}|${a0} ${b0} ${a1} ${b1}`;
        rects.set(key, [a0 / density, b0 / density, a1 - a0, b1 - b0]);
        this.boxes.set(key, [a0 / density, b0 / density, (a1 - a0) / density, (b1 - b0) / density]);
      }
    }
    return rects;
  }

  /** Put canvases on the sheets (all at once, or none: see Layer.fit). */
  private assign() {
    const rects = this.layOut();
    this.overBudget = rects.size > GL_CONTEXT_BUDGET;
    if (this.overBudget) return;
    if (!this.fit(rects, this.scale)) {
      // Short of spare canvases, with none on their way (the sheets in use
      // leave too few of the budget to swap): they give their canvases up,
      // and the canopy is back once the page has hidden them.
      if (!this.going.length && !this.asked && this.tiles.length) {
        for (const t of this.tiles) this.retire(t);
        this.tiles = [];
      }
      return;
    }
    this.dirty = false;
    this.stock(GL_CONTEXT_BUDGET - this.tiles.length);
  }

  /**
   * A pinch under way: each sheet at the new density on the same box, so
   * long as it still fits MAX_SIDE and, when the density must be exact, its
   * edges land on whole device px. False when the sheets must be laid out
   * again instead.
   */
  private rescale(): boolean {
    const density = this.scale;
    for (const t of this.tiles) {
      const box = this.boxes.get(t.key);
      if (!box) return false;
      const [, , w, h] = box;
      if (Math.ceil(w * density - PIXEL_SLOP) > MAX_SIDE || Math.ceil(h * density - PIXEL_SLOP) > MAX_SIDE) return false;
      if (this.exact && !box.every((v) => whole(v * density))) return false;
    }
    for (const t of this.tiles) {
      const [x, y, w, h] = this.boxes.get(t.key)!;
      t.set(x, y, Math.round(w * density), Math.round(h * density), density);
    }
    return true;
  }

  /** Draw every sheet in use with `render` (on the old ones until new ones can all be had). */
  draw(render: RenderSheet, flush = false) {
    if (!this.dirty && this.tiles.some((t) => t.scale !== this.scale) && !this.rescale()) this.dirty = true;
    if (this.dirty) this.assign();
    for (const t of this.tiles) {
      if (render(t.s, t.x, t.y, t.scale, flush)) t.inked = true;
      t.show(true);
    }
  }

  hide() {
    for (const t of this.tiles) { t.wipe(); t.show(false); }
    this.sig = '';
  }
}
