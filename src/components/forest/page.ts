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
   * The words: each station's text box (left, top, right, bottom, flat, four
   * numbers a box) as it stood at `scrollY`, so what passes in front of the
   * page can thin out over the copy while still crossing the paper's edges.
   * Null when there is no copy.
   */
  read: number[] | null;
}

export function scrollMax(): number {
  const d = document.documentElement;
  return d.scrollHeight < d.clientHeight * 1.4 ? 0 : Math.max(0, d.scrollHeight - d.clientHeight);
}

export function measurePage(canvas: HTMLCanvasElement): PageInfo {
  const rect = canvas.getBoundingClientRect();
  const W = Math.round(rect.width), H = Math.round(rect.height);
  const u = clamp(canvas.offsetWidth ? rect.width / canvas.offsetWidth : 1, 1, 2);

  // The hillside (main.hill) is what the scenery keeps clear of: stations
  // stand on both sides of it and the footpath swings across its full width.
  let colL = W * 0.1, colR = W * 0.9;
  const hill = document.querySelector('[data-hill]');
  if (hill) {
    const r = hill.getBoundingClientRect();
    colL = r.left;
    colR = r.right;
  }

  let trail: PageInfo['trail'] = 'none', postX = -1;
  const nav = document.querySelector<HTMLElement>('[data-trail]');
  if (nav) {
    if (getComputedStyle(nav).position !== 'fixed') trail = 'plank';
    else {
      trail = 'post';
      const r = nav.querySelector<HTMLElement>('[data-post]')?.getBoundingClientRect();
      if (r) postX = r.left + r.width / 2;
    }
  }

  // A station's padding is its margin; inside it are the words. Switchback
  // pages are a run of stations on both sides of the hill, so every visible
  // one reports its own box.
  let read: PageInfo['read'] = null;
  for (const body of document.querySelectorAll<HTMLElement>('[data-station] > .station-body')) {
    if (!body.offsetParent) continue;
    const r = body.getBoundingClientRect(), cs = getComputedStyle(body);
    if (!r.width || !r.height) continue;
    const pad = (k: string) => (parseFloat(cs.getPropertyValue(k)) || 0) * u;
    (read ??= []).push(r.left + pad('padding-left'), r.top + pad('padding-top'), r.right - pad('padding-right'), r.bottom - pad('padding-bottom'));
  }

  const p = document.querySelector<HTMLElement>('[data-board][aria-current="page"] [data-perch]')?.getBoundingClientRect();
  const h = document.querySelector<HTMLElement>('[data-hero]')?.getBoundingClientRect();

  return {
    W, H, u, dpr: window.devicePixelRatio || 1,
    colL, colR, trail, postX,
    perch: p ? [p.left, p.top] : null,
    hero: h ? [h.left + h.width * 0.5, h.top + h.height * 0.45] : null,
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
