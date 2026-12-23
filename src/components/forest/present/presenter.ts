// The presenter: the forest's side of the canvas handshake with the page.
// Layers ask it for canvases; it collects the asks and sends them once a
// frame; it hands the page's canvases to their layers; and after each frame
// it tells the page which canvases moved, showed or hid (BOX floats each),
// numbered, so the page can say when it has placed them (Sync), and the
// ground haze's opacity when it changed. It knows nothing of what is drawn.

import type { Layer } from './layer';
import { SheetTile } from './sheet-layer';
import { Show, Tile, type SlotName, type Sync } from './tile';
import type { Surface } from './surface';

/** What the page hears from the presenter. */
export interface PresenterOut {
  /** more canvases, please, in these slots */
  grow(want: [SlotName, number][]): void;
  /**
   * A frame's changes for the page: the canvases that moved, showed or hid
   * (BOX floats each), numbered so the page can say when it has placed
   * them, and the ground haze's opacity when it changed (else -1).
   */
  frame(boxes: Float32Array | null, seq: number, haze: number): void;
  /** the first frame is on the canvases */
  ready(): void;
}

/** The haze is sent again when it changes by more than this. */
const HAZE_STEP = 0.004;

export class Presenter {
  /** frame messages sent, and placed by the page */
  readonly sync: Sync = { seq: 0, acked: 0 };
  /** the layers, back to front (in SLOTS order) */
  layers: Layer[] = [];
  private asks = new Map<SlotName, number>();
  private lastHaze = -1;
  private readied = false;

  constructor(private out: PresenterOut) {}

  /** A layer wants `n` more canvases in its slot. */
  readonly ask = (name: SlotName, n: number) => this.asks.set(name, (this.asks.get(name) ?? 0) + n);

  /** Canvases the page made, in their slots: to the layers (`sheets` names the slot whose canvases the GPU canopy draws on). */
  canvases(got: [SlotName, number, Surface][], layerOf: (slot: SlotName) => Layer | undefined, sheets: SlotName) {
    for (const [slot, id, s] of got) layerOf(slot)?.add(slot === sheets ? new SheetTile(id, s) : new Tile(id, s));
  }

  /** The page has placed the canvases of frame message `seq`: the ones it hid can be used again. */
  placed(seq: number) { if (seq > this.sync.acked) this.sync.acked = seq; }

  /** Is every layer that is in the picture on its canvases? */
  get ready() { return this.layers.every((l) => l.idle || l.ready); }

  /** Before a frame: canvases the page has hidden go back to their pools. */
  settle() { for (const l of this.layers) l.settle(); }

  /** After a frame: tell the page what moved and what the haze is, ask for canvases, and say when the first frame is up. */
  post(haze: number, H: number) {
    let boxes: number[] | null = null;
    const seq = this.sync.seq + 1;
    for (const l of this.layers) {
      for (const tile of l.all()) {
        if (!tile.moved) continue;
        tile.moved = false;
        tile.sent = seq;
        // Anchored to the bottom: y is the height of its bottom edge above the viewport's, on a whole device px.
        const y = l.show === Show.Bottom ? Math.round((H - tile.y - tile.h) * tile.scale) / tile.scale : tile.y;
        (boxes ??= []).push(tile.id, tile.x, y, tile.w, tile.h, tile.vis ? l.show : Show.Hidden, tile.scale);
      }
    }
    if (boxes) this.sync.seq = seq;
    if (Math.abs(haze - this.lastHaze) < HAZE_STEP) haze = -1;
    else this.lastHaze = haze;
    if (boxes || haze >= 0) this.out.frame(boxes ? Float32Array.from(boxes) : null, boxes ? seq : 0, haze);
    if (this.asks.size) {
      this.out.grow([...this.asks]);
      this.asks.clear();
    }
    if (!this.readied && this.ready) { this.readied = true; this.out.ready(); }
  }
}
