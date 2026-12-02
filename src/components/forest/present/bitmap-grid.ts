// A grid of equal square canvases over the viewport, each showing a bitmap
// drawn elsewhere and handed over (the GPU canopy draws them one square at a
// time on its own canvas: paint/webgl/canopy.ts). Equal squares, so the
// drawing canvas is not resized square to square; only the squares something
// reaches have a canvas. A pinch changes each square's density in place, on
// every viewport update, without moving it.

import { Layer, type Ask } from './layer';
import { MAX_SIDE, PIXEL_SLOP, Show, Tile, type Clip, type Rects, type SlotName, type Sync } from './tile';
import type { Surface } from './surface';

/** Draw the screen-px square with its top-left at (x0, y0), `side` device px at `density`, as a bitmap. */
export type RenderSquare = (x0: number, y0: number, density: number, side: number, flush: boolean) => ImageBitmap;

/** A pinch's density lands on the grid when it gives a whole number of device px to within this. */
const ON_GRID = 1e-3;
/** Spare canvases kept, so a sway into new squares need not wait for the page. */
const SPARE = 6;

/** A page canvas that shows bitmaps handed to it (bitmaprenderer), sized by what it was given. */
export class BitmapTile extends Tile {
  private br: ImageBitmapRenderingContext | null = null;
  bw = 0;
  bh = 0;
  constructor(id: number, s: Surface) { super(id, s); }
  get bytes() { return this.bw * this.bh * 4; }
  set(x: number, y: number, bw: number, bh: number, scale: number) {
    this.bw = bw; this.bh = bh;
    this.x = x; this.y = y; this.w = bw / scale; this.h = bh / scale; this.scale = scale;
    this.moved = true;
  }
  put(b: ImageBitmap) {
    this.br ??= this.s.getContext('bitmaprenderer') as ImageBitmapRenderingContext;
    this.br.transferFromImageBitmap(b);
    this.inked = true;
  }
  wipe() {
    if (!this.inked) return;
    this.br?.transferFromImageBitmap(null);
    this.inked = false;
  }
  release() { this.wipe(); this.key = ''; this.bw = this.bh = 0; }
}

/**
 * The canopy's canvases: a grid of equal squares of `side` screen px over the
 * viewport, a canvas on each square the canopy reaches (and, pinched, that is
 * in view). Drawn at `scale` (the screen's density times the pinch): a new
 * pinch redraws each square at the new density in place, so long as a square
 * stays between half and twice `preferredSide` device px; past that, or once the pinch
 * settles off the grid, the squares are laid out again (and swapped as the
 * page shows the new ones, like every other layer's).
 */
export class BitmapGridLayer extends Layer {
  readonly show = Show.Top;
  scale = 1;
  /** device px on a side of every canvas, and screen px on a side of a grid square (side / density) */
  side = 0;
  square = 0;
  private W = 0;
  private H = 0;
  private nx = 0;
  private ny = 0;
  private grid = '';
  private span = [0, 0, 0, 0];
  private on = new Uint8Array(0);
  private dirty = false;

  constructor(name: SlotName, ask: Ask, sync: Sync, readonly preferredSide: number, private readonly reserve = SPARE) {
    super(name, ask, sync);
  }

  /**
   * The viewport (screen px), the density, the part in view (all without a
   * clip), and whether the density must land exactly on the grid (no pinch,
   * or a settled one). True when the grid or the part is new, so the canopy's
   * cells are marked again.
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
      this.grid = `${this.square} ${this.nx} ${this.ny}`;
      this.on = new Uint8Array(this.nx * this.ny);
      this.span = [-1, -1, -1, -1];
      this.dirty = changed = true;
    }
    this.side = side; this.scale = density;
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

  private assign() {
    const rects: Rects = new Map();
    const { on, nx, square, side, grid } = this;
    for (let k = 0; k < on.length; k++) {
      if (!on[k]) continue;
      const i = k % nx, j = (k / nx) | 0;
      rects.set(`${grid}|${i} ${j}`, [i * square, j * square, side, side]);
    }
    if (!this.fit(rects, this.scale)) return;
    this.dirty = false;
    this.stock(this.reserve);
  }

  /** Draw every canvas in use with `render` (on the old ones until new ones can all be had). */
  draw(render: RenderSquare, flush = false) {
    if (this.dirty) this.assign();
    const pre = this.grid + '|', tiles = this.tiles as BitmapTile[];
    for (let k = 0; k < tiles.length; k++) {
      const t = tiles[k];
      // in place: same square, the new density
      if (t.key.startsWith(pre) && (t.bw !== this.side || t.scale !== this.scale)) t.set(t.x, t.y, this.side, this.side, this.scale);
      // (profile: one read back after the last tile waits for all of them)
      t.put(render(t.x, t.y, t.scale, t.bw, flush && k === tiles.length - 1));
      t.show(true);
    }
  }

  hide() {
    if (this.dirty) this.assign();
    for (const t of this.tiles) { t.wipe(); t.show(false); }
    this.sig = '';
  }
}
