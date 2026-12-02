// The forest's bitmaps. The trunks are shown by the page as one SVG; all the
// rest is drawn here, frame by frame, from the vector masters (art.ts), on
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
// page makes canvases in it when the scene asks for them (see protocol.ts),
// and places each one where the scene says (BOX floats per canvas).

import { context, type Surface } from './surface';

/** Most device px on a side of any one canvas. */
export const MAX_SIDE = 4096;

/** The slots, back to front. The ones in FRONT are in front of the page. */
export const SLOTS = ['sky', 'soft', 'moon', 'canopy', 'owl', 'pecker', 'ground', 'deer', 'fox',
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

type Ask = (name: SlotName, n: number) => void;

/** One canvas on the page. */
export class Tile {
  readonly ctx: CanvasRenderingContext2D;
  /** box in screen px */
  x = 0;
  y = 0;
  w = 0;
  h = 0;
  /** bitmap px per screen px */
  scale = 1;
  shown = false;
  /** the bitmap has marks on it */
  inked = false;
  /** box or visibility changed since the page last heard */
  moved = true;
  /** what this canvas stands for in a cell layer (its rectangle) */
  key = '';

  constructor(readonly id: number, readonly s: Surface) {
    this.ctx = context(s, { alpha: true });
  }

  get bytes() { return this.s.width * this.s.height * 4; }

  /** A bw x bh bitmap with its top-left at (x, y) screen px. */
  set(x: number, y: number, bw: number, bh: number, scale: number) {
    if (bw !== this.s.width || bh !== this.s.height) {
      this.s.width = bw; this.s.height = bh;
      this.inked = false;
    }
    const w = bw / scale, h = bh / scale;
    if (x !== this.x || y !== this.y || w !== this.w || h !== this.h || scale !== this.scale) {
      this.x = x; this.y = y; this.w = w; this.h = h; this.scale = scale;
      this.moved = true;
    }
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
    if (!this.shown) { this.shown = true; this.moved = true; }
    return ctx;
  }

  /** Nothing on this canvas now: hide it (and wipe it, so it never shows stale). */
  hide() {
    if (this.shown) { this.shown = false; this.moved = true; }
    if (this.inked) {
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.clearRect(0, 0, this.s.width, this.s.height);
      this.inked = false;
    }
  }

  /** Back to the pool: hidden, and its memory given back. */
  release() {
    this.hide();
    this.key = '';
    if (this.s.width !== 1 || this.s.height !== 1) { this.s.width = 1; this.s.height = 1; }
  }
}

/** Draws on one canvas; (x0, y0)-(x1, y1) is what the canvas covers (screen px), for culling. */
export type Painter = (ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) => void;

/** What layers share: the slot's canvases, in use and spare, and asking the page for more. */
export abstract class Layer {
  /** canvases in use */
  tiles: Tile[] = [];
  /** spare canvases in this slot (1 x 1) */
  protected pool: Tile[] = [];
  /** canvases asked of the page that have not come yet */
  asked = 0;
  /** what a redraw-on-change layer last drew */
  sig = '';
  abstract readonly show: Show;

  constructor(readonly name: SlotName, private readonly ask: Ask) {}

  /** A canvas came from the page. */
  add(t: Tile) {
    this.pool.push(t);
    this.asked = Math.max(0, this.asked - 1);
    this.sig = '';
    this.arrived();
  }
  protected arrived() {}

  /** A spare canvas, or null (and the page is asked for `more`). */
  protected spare(more: number): Tile | null {
    const t = this.pool.pop();
    if (t) return t;
    if (this.asked < more) { const n = more - this.asked; this.asked += n; this.ask(this.name, n); }
    return null;
  }

  /** Give a canvas back to the pool. */
  protected drop(t: Tile) { t.release(); this.pool.push(t); }

  /** Keep `n` spare canvases at hand (asking the page ahead), so a cell that comes in use never waits. */
  protected stock(n: number) {
    const have = this.pool.length + this.asked;
    if (have < n) { this.asked += n - have; this.ask(this.name, n - have); }
  }

  /** every canvas, in use or spare (for telling the page what moved) */
  all(): Tile[] { return this.pool.length ? this.tiles.concat(this.pool) : this.tiles; }

  get bytes() { let b = 0; for (const t of this.all()) b += t.bytes; return b; }
  get shown() { return this.tiles.some((t) => t.shown); }
}

/** One box, in tiles of at most MAX_SIDE device px. */
export class BoxLayer extends Layer {
  x = 0;
  y = 0;
  w = 0;
  h = 0;
  scale = 1;
  private bw = 0;
  private bh = 0;
  /** every tile the box needs is here and placed */
  private whole = false;
  /** the tiles were given back (nothing on the layer); taken again on the next draw */
  private parked = true;

  constructor(name: SlotName, ask: Ask, readonly show: Show) {
    super(name, ask);
  }

  /** Size the bitmap for a w x h screen-px box at `scale` bitmap px per screen px. */
  size(w: number, h: number, scale: number) {
    const bw = Math.max(1, Math.ceil(w * scale - 1e-6)), bh = Math.max(1, Math.ceil(h * scale - 1e-6));
    if (bw === this.bw && bh === this.bh && scale === this.scale) return;
    this.bw = bw; this.bh = bh; this.scale = scale;
    this.w = bw / scale; this.h = bh / scale;
    this.x = Math.round(this.x * scale) / scale; this.y = Math.round(this.y * scale) / scale;
    this.sig = '';
    this.lay();
  }

  protected arrived() { if (!this.parked) this.lay(); }

  /** Cut the box into tiles and place them. */
  private lay() {
    if (this.parked) return;
    const { bw, bh, scale } = this;
    const nx = Math.ceil(bw / MAX_SIDE), ny = Math.ceil(bh / MAX_SIDE), n = nx * ny;
    while (this.tiles.length > n) this.drop(this.tiles.pop()!);
    while (this.tiles.length < n) {
      const t = this.spare(n - this.tiles.length);
      if (!t) break;
      this.tiles.push(t);
    }
    this.whole = this.tiles.length === n;
    for (let i = 0; i < this.tiles.length; i++) {
      const cx = i % nx, cy = (i / nx) | 0;
      const x0 = Math.floor(cx * bw / nx), x1 = Math.floor((cx + 1) * bw / nx);
      const y0 = Math.floor(cy * bh / ny), y1 = Math.floor((cy + 1) * bh / ny);
      this.tiles[i].set(this.x + x0 / scale, this.y + y0 / scale, x1 - x0, y1 - y0, scale);
    }
  }

  /** Put the box's top-left at (x, y), snapped to the device pixel grid. */
  at(x: number, y: number) {
    x = Math.round(x * this.scale) / this.scale;
    y = Math.round(y * this.scale) / this.scale;
    if (x === this.x && y === this.y) return;
    this.x = x; this.y = y; this.sig = '';
    this.lay();
  }

  /**
   * Keep (cx, cy) +- (rx, ry) inside the box, moving it (centred on the
   * point) only when it would not be. A creature sitting still never moves
   * its box, so its canvas is redrawn in place.
   */
  follow(cx: number, cy: number, rx: number, ry: number) {
    if (cx - rx < this.x || cx + rx > this.x + this.w || cy - ry < this.y || cy + ry > this.y + this.h) {
      this.at(cx - this.w / 2, cy - this.h / 2);
    }
  }

  /** Clear and draw every tile (nothing until all of them are here). */
  draw(paint: Painter) {
    if (this.parked) { this.parked = false; this.lay(); }
    if (!this.whole) return;
    for (const t of this.tiles) paint(t.begin(), t.x, t.y, t.x + t.w, t.y + t.h);
  }

  /** Has every tile it needs (or needs none, being empty). */
  get ready() { return this.parked || this.whole; }

  /** Nothing on this layer now: its canvases go back to the pool. */
  hide() {
    this.sig = '';
    if (this.parked) return;
    this.parked = true;
    this.whole = false;
    for (const t of this.tiles) this.drop(t);
    this.tiles = [];
  }
}

/**
 * A grid over the viewport; a cell has a canvas while something is drawn in
 * it (`want`), and gives it back `keep` seconds after the last time. With
 * `merge`, the cells in use are joined into rectangles: fewer canvases, for a
 * set that seldom changes, like the canopy's.
 */
export class CellLayer extends Layer {
  readonly show = Show.Top;
  scale = 1;
  /** cell side, device px and screen px */
  private cell = 0;
  private cw = 1;
  private nx = 0;
  private ny = 0;
  private bw = 0;
  private bh = 0;
  private on = new Uint8Array(0);
  private stamp = new Float32Array(0);
  private dirty = false;
  private now = 0;
  /** rectangles in use that have no canvas yet */
  private missing = 0;

  constructor(name: SlotName, ask: Ask, private readonly merge: boolean, private readonly keep: number,
    private readonly reserve = 0) {
    super(name, ask);
  }

  /** The viewport (screen px), the density, and the cell side in screen px. True if the grid is new. */
  size(W: number, H: number, scale: number, cellPx: number): boolean {
    const cell = Math.min(MAX_SIDE, Math.max(16, Math.round(cellPx * scale)));
    const bw = Math.ceil(W * scale - 1e-6), bh = Math.ceil(H * scale - 1e-6);
    if (cell === this.cell && bw === this.bw && bh === this.bh && scale === this.scale) return false;
    this.cell = cell; this.cw = cell / scale; this.scale = scale; this.bw = bw; this.bh = bh;
    this.nx = Math.ceil(bw / cell); this.ny = Math.ceil(bh / cell);
    this.on = new Uint8Array(this.nx * this.ny);
    this.stamp = new Float32Array(this.nx * this.ny);
    for (const t of this.tiles) this.drop(t);
    this.tiles = [];
    this.dirty = true;
    return true;
  }

  /** Forget every cell (a new layout). */
  clear() { this.on.fill(0); this.dirty = true; }

  /** Something will be drawn in (x0, y0)-(x1, y1), screen px. */
  want = (x0: number, y0: number, x1: number, y1: number) => {
    const cw = this.cw, nx = this.nx;
    const i0 = Math.max(0, Math.floor(x0 / cw)), i1 = Math.min(nx - 1, Math.floor(x1 / cw));
    const j0 = Math.max(0, Math.floor(y0 / cw)), j1 = Math.min(this.ny - 1, Math.floor(y1 / cw));
    const { on, stamp, now } = this;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const k = j * nx + i;
        stamp[k] = now;
        if (!on[k]) { on[k] = 1; this.dirty = true; }
      }
    }
  };
  /** a circle of radius r about (x, y) */
  wantAt = (x: number, y: number, r: number) => this.want(x - r, y - r, x + r, y + r);

  /** Start a frame at time `now` (s): cells not wanted for `keep` seconds go. */
  tick(now: number) {
    this.now = now;
    if (this.keep === Infinity) return;
    const { on, stamp } = this;
    for (let k = 0; k < on.length; k++) {
      if (on[k] && (now - stamp[k] > this.keep || now < stamp[k])) { on[k] = 0; this.dirty = true; }
    }
  }

  /** cells in use, and cells in all */
  get cells(): [number, number] { let n = 0; for (const v of this.on) n += v; return [n, this.on.length]; }

  protected arrived() { this.dirty = true; }

  /** The cells in use as rectangles [i0, j0, i1, j1) of cells. */
  private cut(): number[] {
    const { on, nx, ny } = this;
    const out: number[] = [];
    if (!this.merge) {
      for (let k = 0; k < on.length; k++) if (on[k]) { const i = k % nx, j = (k / nx) | 0; out.push(i, j, i + 1, j + 1); }
      return out;
    }
    // Runs along each row (no longer than MAX_SIDE), joined with a run of
    // the same span on the row above into one rectangle.
    const most = Math.max(1, Math.floor(MAX_SIDE / this.cell));
    let open = new Map<number, number>();
    for (let j = 0; j < ny; j++) {
      const next = new Map<number, number>();
      let i = 0;
      while (i < nx) {
        if (!on[j * nx + i]) { i++; continue; }
        let e = i;
        while (e < nx && on[j * nx + e] && e - i < most) e++;
        const key = i * 65536 + e, r = open.get(key);
        if (r !== undefined && out[r + 3] - out[r + 1] < most) { out[r + 3] = j + 1; next.set(key, r); }
        else { next.set(key, out.length); out.push(i, j, e, j + 1); }
        i = e;
      }
      open = next;
    }
    return out;
  }

  /** Give each rectangle a canvas, keeping canvases on the rectangles they already cover. */
  private assign() {
    this.dirty = false;
    const rects = this.cut();
    const want = new Map<string, number>();
    for (let r = 0; r < rects.length; r += 4) want.set(`${rects[r]} ${rects[r + 1]} ${rects[r + 2]} ${rects[r + 3]}`, r);
    const kept: Tile[] = [], free: Tile[] = [];
    for (const t of this.tiles) {
      if (want.has(t.key)) { kept.push(t); want.delete(t.key); } else free.push(t);
    }
    this.tiles = kept;
    let need = want.size;
    const { cell, scale } = this;
    for (const [key, r] of want) {
      const t = free.pop() ?? this.spare(need);
      if (!t) break;
      need--;
      if (t.shown) t.hide();
      t.key = key;
      const x0 = rects[r] * cell, y0 = rects[r + 1] * cell;
      const x1 = Math.min(rects[r + 2] * cell, this.bw), y1 = Math.min(rects[r + 3] * cell, this.bh);
      t.set(x0 / scale, y0 / scale, x1 - x0, y1 - y0, scale);
      this.tiles.push(t);
    }
    this.missing = need;
    for (const t of free) this.drop(t);
    this.stock(this.reserve);
  }

  /** every cell in use has its canvas */
  get ready() { return !this.dirty && this.missing === 0; }

  /** Clear and draw every canvas in use. */
  draw(paint: Painter) {
    if (this.dirty) this.assign();
    for (const t of this.tiles) paint(t.begin(), t.x, t.y, t.x + t.w, t.y + t.h);
  }

  /** Nothing on this layer this frame (its cells still go after `keep`). */
  hide() {
    if (this.dirty) this.assign();
    for (const t of this.tiles) t.hide();
    this.sig = '';
  }
}
