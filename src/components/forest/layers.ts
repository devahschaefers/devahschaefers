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

/** Most device px on a side of any one canvas. */
export const MAX_SIDE = 4096;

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

type Ask = (name: SlotName, n: number) => void;

/** Frame messages sent to the page, and the last the page has placed. */
export interface Sync { seq: number; acked: number }

/** A part of the viewport (screen px) a layer is drawn in, when not all of it. */
export interface Clip { x0: number; y0: number; x1: number; y1: number }

/** One canvas on the page. */
export class Tile {
  private ctx2d: CanvasRenderingContext2D | null = null;
  /** made on first use, so a tile can take another kind of context instead (glcanopy.ts) */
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

/** What layers share: the slot's canvases, in use, going and spare, and asking the page for more. */
export abstract class Layer {
  /** canvases in use */
  tiles: Tile[] = [];
  /** spare canvases in this slot (hidden by the page, 1 x 1) */
  protected pool: Tile[] = [];
  /** canvases replaced, kept as they were until the page has hidden them */
  protected going: Tile[] = [];
  /** canvases asked of the page that have not come yet */
  asked = 0;
  /** what a redraw-on-change layer last drew */
  sig = '';
  abstract readonly show: Show;

  constructor(readonly name: SlotName, private readonly ask: Ask, protected readonly sync: Sync) {}

  /** A canvas came from the page. */
  add(t: Tile) {
    this.pool.push(t);
    this.asked = Math.max(0, this.asked - 1);
    this.arrived();
  }
  protected arrived() {}

  /** Canvases the page has hidden since they were replaced go back to the pool. */
  settle() {
    if (!this.going.length) return;
    const acked = this.sync.acked;
    this.going = this.going.filter((t) => {
      if (t.moved || t.sent > acked) return true;
      t.release();
      this.pool.push(t);
      return false;
    });
  }

  /** Ask the page for canvases until `n` are spare or on their way. */
  protected stock(n: number) {
    const have = this.pool.length + this.asked;
    if (have < n) { this.asked += n - have; this.ask(this.name, n - have); }
  }

  /** The page is to hide `t`; it shows its last frame until then. */
  protected retire(t: Tile) {
    t.show(false);
    t.key = '';
    this.going.push(t);
  }

  /**
   * Put canvases on `rects`: those already on one stay, the rest get spare
   * canvases (the page has them hidden), and the canvases on no rectangle
   * now go. All at once or, short of spare canvases, not at all (the page is
   * asked for more, and the old ones go on being drawn meanwhile), so the
   * page swaps old for new in one go.
   */
  protected fit(rects: Rects, scale: number): boolean {
    const keep: Tile[] = [], drop: Tile[] = [];
    for (const t of this.tiles) (rects.has(t.key) ? keep : drop).push(t);
    const need = rects.size - keep.length;
    if (need > this.pool.length) { this.stock(need); return false; }
    for (const t of drop) this.retire(t);
    if (need) this.sig = '';
    const kept = new Set(keep.map((t) => t.key));
    for (const [key, r] of rects) {
      if (kept.has(key)) continue;
      const t = this.pool.pop()!;
      t.key = key;
      t.set(r[0], r[1], r[2], r[3], scale);
      keep.push(t);
    }
    this.tiles = keep;
    return true;
  }

  /** Clear and draw every canvas in use, and show it. */
  protected paint(paint: Painter) {
    for (const t of this.tiles) { paint(t.begin(), t.x, t.y, t.x + t.w, t.y + t.h); t.show(true); }
  }

  /** every canvas, in use, going or spare (for telling the page what moved) */
  all(): Tile[] { return [...this.tiles, ...this.going, ...this.pool]; }

  get bytes() { let b = 0; for (const t of this.all()) b += t.bytes; return b; }
  get shown() { return this.tiles.some((t) => t.vis); }
}

/** Device px on a side of a canvas in a layer drawn for the pinch (smaller, so a pan swaps less). */
export const PINCH_SIDE = 1024;

/** One box, in tiles of at most `side` device px, only where it meets the clip. */
export class BoxLayer extends Layer {
  x = 0;
  y = 0;
  w = 0;
  h = 0;
  scale = 1;
  private bw = 0;
  private bh = 0;
  private clip: Clip | null = null;
  private side = MAX_SIDE;
  /** the canvases are not yet on the box as it is now */
  private dirty = true;
  /** the tiles were given back (nothing on the layer); taken again on the next draw */
  private parked = true;

  constructor(name: SlotName, ask: Ask, sync: Sync, readonly show: Show) {
    super(name, ask, sync);
  }

  /** Size the bitmap for a w x h screen-px box at `scale` bitmap px per screen px, drawn only inside `clip`. */
  size(w: number, h: number, scale: number, clip: Clip | null = null, side = MAX_SIDE) {
    const bw = Math.max(1, Math.ceil(w * scale - 1e-6)), bh = Math.max(1, Math.ceil(h * scale - 1e-6));
    const same = (a: Clip | null, b: Clip | null) => a === b || (!!a && !!b && a.x0 === b.x0 && a.y0 === b.y0 && a.x1 === b.x1 && a.y1 === b.y1);
    if (bw === this.bw && bh === this.bh && scale === this.scale && side === this.side && same(clip, this.clip)) return;
    this.bw = bw; this.bh = bh; this.scale = scale; this.side = side; this.clip = clip;
    this.w = bw / scale; this.h = bh / scale;
    this.x = Math.round(this.x * scale) / scale; this.y = Math.round(this.y * scale) / scale;
    this.dirty = true;
  }

  protected arrived() { if (!this.parked) this.dirty = true; }

  /** The box cut into tiles on a grid from its corner, where it meets the clip. */
  private rects(): Rects {
    const out: Rects = new Map();
    const { bw, bh, scale, x, y, side, clip } = this;
    let cx0 = 0, cy0 = 0, cx1 = bw, cy1 = bh;
    if (clip) {
      cx0 = Math.max(0, Math.floor((clip.x0 - x) * scale + 1e-6)); cx1 = Math.min(bw, Math.ceil((clip.x1 - x) * scale - 1e-6));
      cy0 = Math.max(0, Math.floor((clip.y0 - y) * scale + 1e-6)); cy1 = Math.min(bh, Math.ceil((clip.y1 - y) * scale - 1e-6));
    }
    if (cx1 <= cx0 || cy1 <= cy0) return out;
    const at = `${x} ${y} ${scale}|`;
    for (let j = Math.floor(cy0 / side); j * side < cy1; j++) {
      for (let i = Math.floor(cx0 / side); i * side < cx1; i++) {
        const a = Math.max(i * side, cx0), b = Math.min((i + 1) * side, cx1);
        const c = Math.max(j * side, cy0), d = Math.min((j + 1) * side, cy1);
        out.set(`${at}${a} ${c} ${b} ${d}`, [x + a / scale, y + c / scale, b - a, d - c]);
      }
    }
    return out;
  }

  /** Put the box's top-left at (x, y), snapped to the device pixel grid. */
  at(x: number, y: number) {
    x = Math.round(x * this.scale) / this.scale;
    y = Math.round(y * this.scale) / this.scale;
    if (x === this.x && y === this.y) return;
    this.x = x; this.y = y;
    this.dirty = true;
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

  /** Clear and draw every tile (on the old ones until the new ones can all be had). */
  draw(paint: Painter) {
    if (this.parked) { this.parked = false; this.dirty = true; }
    if (this.dirty && this.fit(this.rects(), this.scale)) this.dirty = false;
    this.paint(paint);
  }

  /** Has its tiles on the box as it is (or needs none, being empty). */
  get ready() { return this.parked || !this.dirty; }

  /** Nothing on this layer now: its canvases go back to the pool. */
  hide() {
    this.sig = '';
    if (this.parked) return;
    this.parked = true;
    for (const t of this.tiles) { t.wipe(); this.retire(t); }
    this.tiles = [];
  }
}

/**
 * A grid over the viewport; a cell has a canvas while something is drawn in
 * it (`want`), and gives it back `keep` seconds after the last time. With
 * `merge`, cells that come into use together are joined into rectangles:
 * fewer canvases, for a set that seldom changes, like the canopy's. A canvas
 * keeps its rectangle while any cell in it is in use, so nothing the page
 * shows is moved; only a new grid (another density) swaps them all.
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
  private grid = '';
  /** the cells the clip covers: [i0, j0, i1, j1) */
  private span = [0, 0, 0, 0];
  private on = new Uint8Array(0);
  private stamp = new Float32Array(0);
  /** the cells of each canvas's rectangle, by its key */
  private cellsOf = new Map<string, number[]>();
  private dirty = false;
  private now = 0;

  constructor(name: SlotName, ask: Ask, sync: Sync, private readonly merge: boolean, private readonly keep: number,
    private readonly reserve = 0) {
    super(name, ask, sync);
  }

  /**
   * The viewport (screen px), the density, the cell side in screen px, and
   * the part drawn (all of it without a clip). True if the grid or the part
   * is new (what stays put should mark its cells again).
   */
  size(W: number, H: number, scale: number, cellPx: number, clip: Clip | null = null): boolean {
    const cell = Math.min(MAX_SIDE, Math.max(16, Math.round(cellPx * scale)));
    const bw = Math.ceil(W * scale - 1e-6), bh = Math.ceil(H * scale - 1e-6);
    const grid = `${cell} ${bw} ${bh} ${scale}`;
    let changed = false;
    if (grid !== this.grid) {
      this.grid = grid;
      this.cell = cell; this.cw = cell / scale; this.scale = scale; this.bw = bw; this.bh = bh;
      this.nx = Math.ceil(bw / cell); this.ny = Math.ceil(bh / cell);
      this.on = new Uint8Array(this.nx * this.ny);
      this.stamp = new Float32Array(this.nx * this.ny);
      this.span = [-1, -1, -1, -1];
      this.dirty = changed = true;
    }
    const { cw, nx, ny } = this;
    const span = clip
      ? [Math.max(0, Math.floor(clip.x0 / cw)), Math.max(0, Math.floor(clip.y0 / cw)), Math.min(nx, Math.ceil(clip.x1 / cw)), Math.min(ny, Math.ceil(clip.y1 / cw))]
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

  /** Forget every cell (a new layout). */
  clear() { this.on.fill(0); this.dirty = true; }

  /** Something will be drawn in (x0, y0)-(x1, y1), screen px. */
  want = (x0: number, y0: number, x1: number, y1: number) => {
    const cw = this.cw, nx = this.nx, [si0, sj0, si1, sj1] = this.span;
    const i0 = Math.max(si0, Math.floor(x0 / cw)), i1 = Math.min(si1 - 1, Math.floor(x1 / cw));
    const j0 = Math.max(sj0, Math.floor(y0 / cw)), j1 = Math.min(sj1 - 1, Math.floor(y1 / cw));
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

  /**
   * The rectangles [i0, j0, i1, j1) of cells to have canvases: those of the
   * canvases on this grid with a cell still in use, and the cells in use
   * outside them, cut into new ones.
   */
  private rects(): Rects {
    const { on, nx, ny, cell, scale, bw, bh, grid } = this;
    const out: Rects = new Map();
    const add = (key: string, c: number[]) => {
      const x0 = c[0] * cell, y0 = c[1] * cell, x1 = Math.min(c[2] * cell, bw), y1 = Math.min(c[3] * cell, bh);
      out.set(key, [x0 / scale, y0 / scale, x1 - x0, y1 - y0]);
    };
    const free = on.slice();
    for (const t of this.tiles) {
      const c = this.cellsOf.get(t.key);
      if (!c || !t.key.startsWith(grid + '|')) continue;
      let used = false;
      for (let j = c[1]; j < c[3] && !used; j++) for (let i = c[0]; i < c[2]; i++) if (on[j * nx + i]) { used = true; break; }
      if (!used) continue;
      add(t.key, c);
      for (let j = c[1]; j < c[3]; j++) for (let i = c[0]; i < c[2]; i++) free[j * nx + i] = 0;
    }
    const fresh: number[][] = [];
    if (!this.merge) {
      for (let k = 0; k < free.length; k++) if (free[k]) { const i = k % nx, j = (k / nx) | 0; fresh.push([i, j, i + 1, j + 1]); }
    } else {
      // Runs along each row (no longer than MAX_SIDE), joined with a run of
      // the same span on the row above into one rectangle.
      const most = Math.max(1, Math.floor(MAX_SIDE / cell));
      let open = new Map<number, number[]>();
      for (let j = 0; j < ny; j++) {
        const next = new Map<number, number[]>();
        let i = 0;
        while (i < nx) {
          if (!free[j * nx + i]) { i++; continue; }
          let e = i;
          while (e < nx && free[j * nx + e] && e - i < most) e++;
          const key = i * 65536 + e, r = open.get(key);
          if (r && r[3] - r[1] < most) { r[3] = j + 1; next.set(key, r); }
          else { const n = [i, j, e, j + 1]; fresh.push(n); next.set(key, n); }
          i = e;
        }
        open = next;
      }
    }
    for (const c of fresh) {
      const key = `${grid}|${c.join(' ')}`;
      this.cellsOf.set(key, c);
      add(key, c);
    }
    return out;
  }

  private assign() {
    if (!this.fit(this.rects(), this.scale)) return;
    this.dirty = false;
    const cellsOf = new Map<string, number[]>();
    for (const t of this.tiles) cellsOf.set(t.key, this.cellsOf.get(t.key)!);
    this.cellsOf = cellsOf;
    this.stock(this.reserve);
  }

  /** every cell in use has its canvas */
  get ready() { return !this.dirty; }

  /** Clear and draw every canvas in use. */
  draw(paint: Painter) {
    if (this.dirty) this.assign();
    this.paint(paint);
  }

  /** Nothing on this layer this frame (its cells still go after `keep`). */
  hide() {
    if (this.dirty) this.assign();
    for (const t of this.tiles) { t.wipe(); t.show(false); }
    this.sig = '';
  }
}
