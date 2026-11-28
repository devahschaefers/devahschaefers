// The forest's bitmaps. Most of the forest is shown by the page as vectors
// (trunks and boughs are SVG, see flora.ts); what is still drawn frame by
// frame goes on small canvases, each as big as what moves on it:
//
//   full    the whole viewport: soft light behind the trees (stars, beams;
//           nothing in it has an edge), and in front of the page what falls
//           and flies everywhere at once (leaves, rain, drips, fireflies)
//   bottom  a strip along the ground: grass, ferns and the animals that walk
//   free    a box that follows one creature: the owl, the woodpecker, the
//           moon, each butterfly
//
// Every bitmap is sized from the box in screen px times its scale (device
// pixels per screen px, i.e. devicePixelRatio, which already includes the
// browser's zoom), so nothing is ever stretched up on screen.

import { context, type Surface } from './surface';

export const LAYERS = ['soft', 'moon', 'owl', 'pecker', 'ground', 'fox', 'deer', 'grass', 'bear', 'air', 'bf0', 'bf1', 'bf2'] as const;
export type LayerName = (typeof LAYERS)[number];
export type Mode = 'full' | 'bottom' | 'free';
export const MODE: Record<LayerName, Mode> = {
  soft: 'full', moon: 'free', owl: 'free', pecker: 'free', ground: 'bottom', fox: 'bottom', deer: 'bottom',
  grass: 'bottom', bear: 'bottom', air: 'full', bf0: 'free', bf1: 'free', bf2: 'free',
};
/** floats per layer in a frame message: x, y, w, h (screen px), shown, scale */
export const BOX = 6;

export class Layer {
  readonly ctx: CanvasRenderingContext2D;
  x = 0;
  y = 0;
  w = 0;
  h = 0;
  /** bitmap px per screen px */
  scale = 1;
  /** the element is showing */
  shown = false;
  /** the bitmap has marks on it */
  inked = false;
  /** box or visibility changed since the page last heard */
  moved = true;
  /** what a redraw-on-change layer last drew */
  sig = '';
  /**
   * Spots (x, y, reach; screen px) inked since the last clear, for a layer
   * whose marks are few and small; null when the next clear must be whole.
   */
  private spots: number[] | null = null;

  constructor(readonly name: LayerName, readonly s: Surface) {
    this.ctx = context(s, { alpha: true });
  }

  get bytes() { return this.s.width * this.s.height * 4; }

  /** Size the bitmap for a w x h screen-px box at `scale` bitmap px per screen px. */
  size(w: number, h: number, scale: number) {
    const bw = Math.max(1, Math.ceil(w * scale - 1e-6)), bh = Math.max(1, Math.ceil(h * scale - 1e-6));
    if (bw !== this.s.width || bh !== this.s.height) {
      this.s.width = bw; this.s.height = bh;
      this.inked = false; this.sig = '';
    }
    const nw = bw / scale, nh = bh / scale;
    if (nw !== this.w || nh !== this.h || scale !== this.scale) {
      this.w = nw; this.h = nh; this.scale = scale;
      this.moved = true; this.sig = '';
    }
  }

  /** Put the box's top-left at (x, y), snapped to the device pixel grid. */
  at(x: number, y: number) {
    x = Math.round(x * this.scale) / this.scale;
    y = Math.round(y * this.scale) / this.scale;
    if (x !== this.x || y !== this.y) { this.x = x; this.y = y; this.moved = true; this.sig = ''; }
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

  /**
   * Clear and hand over the context, set up to draw in screen px. With
   * `spotty`, only the spots marked last frame are cleared (see `mark`):
   * wiping a whole screen-sized bitmap at device density costs more than
   * drawing a few dozen fireflies on it.
   */
  begin(spotty = false): CanvasRenderingContext2D {
    const { ctx, scale } = this;
    ctx.setTransform(scale, 0, 0, scale, -this.x * scale, -this.y * scale);
    if (this.inked) {
      const sp = this.spots;
      if (sp && sp.length < 400) {
        for (let i = 0; i < sp.length; i += 3) {
          const r = sp[i + 2] + 2 / scale;
          ctx.clearRect(sp[i] - r, sp[i + 1] - r, 2 * r, 2 * r);
        }
      } else {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, this.s.width, this.s.height);
        ctx.setTransform(scale, 0, 0, scale, -this.x * scale, -this.y * scale);
      }
    }
    this.spots = spotty ? [] : null;
    ctx.globalAlpha = 1;
    this.inked = true;
    if (!this.shown) { this.shown = true; this.moved = true; }
    return ctx;
  }

  /** Note a spot inked this frame, so a spotty `begin` clears it next time. */
  mark = (x: number, y: number, r: number) => { this.spots?.push(x, y, r); };
  /** Something was drawn all over: the next clear is whole. */
  smear() { this.spots = null; }

  /** Nothing on this layer now: hide it (and wipe it, so it never shows stale). */
  hide() {
    if (this.shown) { this.shown = false; this.moved = true; }
    if (this.inked) {
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.clearRect(0, 0, this.s.width, this.s.height);
      this.inked = false;
    }
    this.sig = '';
    this.spots = null;
  }
}
