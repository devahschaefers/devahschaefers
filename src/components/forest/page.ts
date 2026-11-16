// What the forest needs to know about the page, measured on the main thread
// (the scene itself may be running in a worker, where there is no DOM).
// Everything is in screen pixels: the site zooms <html> (1.35 at md, 1.7 at
// lg), so a fixed element's bounding rect is in screen px while its CSS size
// is viewport/zoom. The zoom (rect / offsetWidth) only scales the creatures.

import { clamp } from './rng';

export interface PageInfo {
  /** canvas size in screen px, the page zoom, and the device pixel ratio */
  W: number;
  H: number;
  u: number;
  dpr: number;
  /** the text column, so the scenery keeps clear of it */
  colL: number;
  colR: number;
  /** the nav: fingerpost in the gutter (post), plank at the top (plank), or none */
  trail: 'post' | 'plank' | 'none';
  postX: number;
  /** the active board's perch, and where the key sunbeam lands (the hero) */
  perch: [number, number] | null;
  hero: [number, number] | null;
  scrollY: number;
  /** scrollable distance, or 0 when the page is too short to read through */
  scrollMax: number;
  /**
   * The words: the sheet's text box (left, top, right, bottom) as it stood
   * at `scrollY`, so what passes in front of the page can thin out over the
   * copy while still crossing the paper's edges. Null when there is no copy.
   */
  read: [number, number, number, number] | null;
}

export function scrollMax(): number {
  const d = document.documentElement;
  return d.scrollHeight < d.clientHeight * 1.4 ? 0 : Math.max(0, d.scrollHeight - d.clientHeight);
}

export function measurePage(canvas: HTMLCanvasElement): PageInfo {
  const rect = canvas.getBoundingClientRect();
  const W = Math.round(rect.width), H = Math.round(rect.height);
  const u = clamp(canvas.offsetWidth ? rect.width / canvas.offsetWidth : 1, 1, 2);

  // The canvases hang from the grass line and scroll with the page (the
  // burrow lies below them), so everything the scene is told is measured
  // from the canvas's own corner. The line is read from the page rather than
  // from the canvas, because the canvas may still be gliding to it.
  const g = document.querySelector<HTMLElement>('[data-ground]')?.getBoundingClientRect();
  const ox = rect.left, oy = g ? g.top - rect.height : rect.top;

  let colL = W * 0.1, colR = W * 0.9;
  const clear = document.querySelector<HTMLElement>('[data-clear]');
  if (clear) {
    const r = clear.getBoundingClientRect();
    colL = r.left - ox;
    colR = r.right - ox;
  }

  // There is no fingerpost: the nav is a map at the edge. The owl's perch is
  // a point the page marks above ground, which never moves against the canvas.
  const trail: PageInfo['trail'] = 'post', postX = -1;

  // The sheet's padding is its margin; inside it are the words. Measured
  // from the canvas's corner like the rest, so it holds as the page scrolls.
  let read: PageInfo['read'] = null;
  const body = document.querySelector('[data-sheet] .sheet-body');
  if (body) {
    const r = body.getBoundingClientRect(), cs = getComputedStyle(body);
    const pad = (k: string) => (parseFloat(cs.getPropertyValue(k)) || 0) * u;
    read = [r.left + pad('padding-left') - ox, r.top + pad('padding-top') - oy, r.right - pad('padding-right') - ox, r.bottom - pad('padding-bottom') - oy];
  }

  const p = document.querySelector<HTMLElement>('[data-perch]')?.getBoundingClientRect();
  const h = document.querySelector<HTMLElement>('[data-hero]')?.getBoundingClientRect();

  return {
    W, H, u, dpr: window.devicePixelRatio || 1,
    colL, colR, trail, postX,
    perch: p ? [p.left - ox, p.top - oy] : null,
    hero: h ? [h.left + h.width * 0.5 - ox, h.top + h.height * 0.45 - oy] : null,
    scrollY: window.scrollY,
    scrollMax: scrollMax(),
    read,
  };
}

// The quality tier the forest settled on in this browser (TIERS in
// scene.ts), kept per screen density, and whether a try at the tier above
// failed in the last day.
const QUALITY_KEY = 'forest-quality';

export function savedTier(): [number, boolean] {
  try {
    const q = JSON.parse(localStorage.getItem(QUALITY_KEY) ?? 'null');
    if (q && q.r === (window.devicePixelRatio || 1) && Number.isInteger(q.t)) {
      return [q.t, Date.now() - (q.lock || 0) < 86400000];
    }
  } catch { /* storage unavailable: start at the top */ }
  return [0, false];
}

export function saveTier(t: number, lock: boolean) {
  try {
    localStorage.setItem(QUALITY_KEY, JSON.stringify({ t, r: window.devicePixelRatio || 1, lock: lock ? Date.now() : 0 }));
  } catch { /* not remembered */ }
}
