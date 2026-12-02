// A layer that is a grid over the viewport, a canvas only on the cells
// something is drawn in: the stars, the canopy, what falls and flies.

import { Layer, type Ask } from './layer';
import { MAX_SIDE, PIXEL_SLOP, Show, type Clip, type Painter, type Rects, type SlotName, type Sync } from './tile';

/**
 * A grid over the viewport; a cell has a canvas while something is drawn in
 * it (`want`), and gives it back `keep` seconds after the last time. With
 * `merge`, cells that come into use together are joined into rectangles:
 * fewer canvases, for a set that seldom changes, like the canopy's. A canvas
 * keeps its rectangle while any cell in it is in use, so nothing the page
 * shows is moved; only a new grid (another density) swaps them all.
 */
/** The smallest cell, device px. */
const MIN_CELL = 16;
/** A row run's start and end packed in one number, for a map key (grids are under this many cells across). */
const RUN_KEY = 65536;

export class CellLayer extends Layer {
  readonly show = Show.Top;
  scale = 1;
  /** cell side, device px and screen px */
  private cell = 0;
  private cellSide = 1;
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
    const cell = Math.min(MAX_SIDE, Math.max(MIN_CELL, Math.round(cellPx * scale)));
    const bw = Math.ceil(W * scale - PIXEL_SLOP), bh = Math.ceil(H * scale - PIXEL_SLOP);
    const grid = `${cell} ${bw} ${bh} ${scale}`;
    let changed = false;
    if (grid !== this.grid) {
      this.grid = grid;
      this.cell = cell; this.cellSide = cell / scale; this.scale = scale; this.bw = bw; this.bh = bh;
      this.nx = Math.ceil(bw / cell); this.ny = Math.ceil(bh / cell);
      this.on = new Uint8Array(this.nx * this.ny);
      this.stamp = new Float32Array(this.nx * this.ny);
      this.span = [-1, -1, -1, -1];
      this.dirty = changed = true;
    }
    const { cellSide, nx, ny } = this;
    const span = clip
      ? [Math.max(0, Math.floor(clip.x0 / cellSide)), Math.max(0, Math.floor(clip.y0 / cellSide)), Math.min(nx, Math.ceil(clip.x1 / cellSide)), Math.min(ny, Math.ceil(clip.y1 / cellSide))]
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
    const cellSide = this.cellSide, nx = this.nx, [si0, sj0, si1, sj1] = this.span;
    const i0 = Math.max(si0, Math.floor(x0 / cellSide)), i1 = Math.min(si1 - 1, Math.floor(x1 / cellSide));
    const j0 = Math.max(sj0, Math.floor(y0 / cellSide)), j1 = Math.min(sj1 - 1, Math.floor(y1 / cellSide));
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
          const key = i * RUN_KEY + e, r = open.get(key);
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
