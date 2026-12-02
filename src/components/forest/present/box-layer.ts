// A layer that is one box: the whole viewport (soft light, rain), a strip
// along the ground (grass, ferns), or a box that follows one creature.

import { Layer, type Ask } from './layer';
import { MAX_SIDE, PIXEL_SLOP, type Clip, type Painter, type Rects, type Show, type SlotName, type Sync } from './tile';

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
    const bw = Math.max(1, Math.ceil(w * scale - PIXEL_SLOP)), bh = Math.max(1, Math.ceil(h * scale - PIXEL_SLOP));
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
      cx0 = Math.max(0, Math.floor((clip.x0 - x) * scale + PIXEL_SLOP)); cx1 = Math.min(bw, Math.ceil((clip.x1 - x) * scale - PIXEL_SLOP));
      cy0 = Math.max(0, Math.floor((clip.y0 - y) * scale + PIXEL_SLOP)); cy1 = Math.min(bh, Math.ceil((clip.y1 - y) * scale - PIXEL_SLOP));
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

