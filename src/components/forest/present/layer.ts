// What every layer shares: the canvases of its slot on the page (in use,
// going and spare), asking the page for more, and swapping old canvases for
// new in one go so nothing the page shows ever moves (see tile.ts).

import { Show, type SlotName, type Sync, type Tile, type Painter, type Rects } from './tile';

/** Ask the page for `n` more canvases in slot `name`. */
export type Ask = (name: SlotName, n: number) => void;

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
  /** not in the picture where the visitor is now: nobody waits for it */
  idle = false;
  abstract readonly show: Show;
  /** every canvas it needs is in place (or it needs none) */
  abstract get ready(): boolean;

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

