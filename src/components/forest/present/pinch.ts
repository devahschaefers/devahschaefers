// Pinch zoom. It magnifies the page without changing devicePixelRatio; the
// page sends the visual viewport (its scale and the part in view) as it
// moves. While the page is magnified, what is in view is drawn at the
// screen's density times the pinch, with PAN_SPARE of the view's size to
// spare on each side for panning; a pan that brings an edge of the view
// within half of that draws it again around the view. Only a pinch past
// PINCHED counts.
//
// Two views are kept: the layers' (drawn again once a pinch settles, the
// browser stretching the canvases meanwhile) and the GPU canopy's sheets'
// (they follow the pinch on every update, in place: present/sheet-layer.ts).

import type { Clip } from './tile';

export const PAN_SPARE = 0.12;
export const PINCHED = 1.02;
/** A pinch is read to this many decimals, and is a new one past RESCALED of the last. */
const SCALE_STEPS = 1000;
const RESCALED = 0.01;

/** The visual viewport (the part of the page a pinch shows), from the page. */
export interface Viewport { scale: number; x: number; y: number; w: number; h: number; settled: boolean }

/** How the layers are drawn: at `magnification` times the screen's density, inside `clip` (all of the page when null). */
export interface View { magnification: number; clip: Clip | null }
export const WHOLE: View = { magnification: 1, clip: null };

/** A clip held inside a W x H page. */
export function within(clip: Clip | null, W: number, H: number): Clip | null {
  if (clip && (clip.x1 > W || clip.y1 > H)) return { x0: Math.min(clip.x0, W), y0: Math.min(clip.y0, H), x1: Math.min(clip.x1, W), y1: Math.min(clip.y1, H) };
  return clip;
}

export class Pinch {
  /** how the layers are drawn now */
  view: View = WHOLE;
  /** how the GPU canopy's sheets are drawn now, and whether their density must land on whole device px */
  gridView: View = WHOLE;
  gridExact = true;
  /** the last visual viewport */
  last: Viewport | null = null;

  /** A viewport update, for the GPU canopy's sheets: they follow the pinch as it goes, at the scale it is at now. */
  updateGrid(v: Viewport, W: number, H: number) {
    this.last = v;
    this.gridView = v.scale > PINCHED ? around(v, v.scale, W, H) : WHOLE;
    this.gridExact = v.settled || v.scale <= PINCHED;
  }

  /**
   * A viewport update, for the layers; true when their view changed. They
   * keep their view while a pinch is under way; once it settles, what is in
   * view is drawn again at the new magnification. A pan near the edge of
   * what was drawn draws around the view again at once, and a pinch out of a
   * magnified view goes back to the whole page straight away, so nothing in
   * view is ever blank.
   */
  updateLayers(v: Viewport, W: number, H: number): boolean {
    this.last = v;
    const current = this.view, scale = Math.round(v.scale * SCALE_STEPS) / SCALE_STEPS;
    const zoomed = current.magnification > 1, rescaled = Math.abs(scale / current.magnification - 1) > RESCALED;
    let next: View | null = null;
    if (zoomed && rescaled) next = WHOLE;
    else if (zoomed && nearEdge(v, current.clip!, W, H)) next = around(v, scale, W, H);
    if (v.settled) {
      if (scale <= PINCHED) next = WHOLE;
      else if (!zoomed || rescaled || nearEdge(v, current.clip!, W, H)) next = around(v, scale, W, H);
    }
    if (!next || (next === WHOLE && current === WHOLE)) return false;
    this.view = next;
    return true;
  }
}

/** What to draw for a view of the page at pinch `magnification`: the view and some to spare, clipped to the page. */
function around(v: Viewport, magnification: number, W: number, H: number): View {
  const spareX = v.w * PAN_SPARE, spareY = v.h * PAN_SPARE;
  return { magnification, clip: {
    x0: Math.max(0, Math.floor(v.x - spareX)), y0: Math.max(0, Math.floor(v.y - spareY)),
    x1: Math.min(W, Math.ceil(v.x + v.w + spareX)), y1: Math.min(H, Math.ceil(v.y + v.h + spareY)),
  } };
}

/** The view has come within half the spare of an edge of what is drawn (not one at the page's edge). */
function nearEdge(v: Viewport, c: Clip, W: number, H: number) {
  const marginX = v.w * PAN_SPARE / 2, marginY = v.h * PAN_SPARE / 2;
  return (c.x0 > 0 && v.x < c.x0 + marginX) || (c.y0 > 0 && v.y < c.y0 + marginY)
    || (c.x1 < W && v.x + v.w > c.x1 - marginX) || (c.y1 < H && v.y + v.h > c.y1 - marginY);
}
