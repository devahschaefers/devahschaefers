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
  /** the nav: fixed in place (post: the bough; postX only if a `[data-post]` stands in the gutter), plank at the top (plank), or none */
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
  /** the top of the bough (Nav.astro's `data-ledge`) in screen px, x0 y0 x1 y1 ...; null without one */
  ledge: number[] | null;
}

export function scrollMax(): number {
  const d = document.documentElement;
  return d.scrollHeight < d.clientHeight * 1.4 ? 0 : Math.max(0, d.scrollHeight - d.clientHeight);
}

export function measurePage(canvas: HTMLCanvasElement): PageInfo {
  const rect = canvas.getBoundingClientRect();
  const W = Math.round(rect.width), H = Math.round(rect.height);
  const u = clamp(canvas.offsetWidth ? rect.width / canvas.offsetWidth : 1, 1, 2);

  let colL = W * 0.1, colR = W * 0.9;
  // Under the bough the page is not one centred column: the layout names the
  // band the scenery keeps out of (`[data-clear]`, the same on every page so
  // the trees never depend on where the visitor came in). Without one, it is
  // <main>.
  const clear = document.querySelector<HTMLElement>('[data-clear]');
  const main = document.querySelector('main');
  if (clear && clear.getClientRects().length) {
    const r = clear.getBoundingClientRect();
    colL = r.left; colR = r.right;
  } else if (main) {
    const r = main.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(main).paddingLeft || '0') * u;
    colL = r.left + pad * 0.45;
    colR = r.right - pad * 0.45;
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

  // The sheet's padding is its margin; inside it are the words. Without a
  // sheet, the clearing's content box.
  // Under the bough the words also sit on the tags hung beside the sheet
  // (the now tag, the Work lenses, a post's contents), so the box takes them
  // in too.
  let read: PageInfo['read'] = null;
  const body = document.querySelector('[data-sheet] .sheet-body') ?? main;
  const boxes = body ? [body, ...document.querySelectorAll('[data-hang] .hang-side .htag-in')] : [];
  for (const el of boxes) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el);
    const pad = (k: string) => (parseFloat(cs.getPropertyValue(k)) || 0) * u;
    const b: [number, number, number, number] = [r.left + pad('padding-left'), r.top + pad('padding-top'), r.right - pad('padding-right'), r.bottom - pad('padding-bottom')];
    read = read ? [Math.min(read[0], b[0]), Math.min(read[1], b[1]), Math.max(read[2], b[2]), Math.max(read[3], b[3])] : b;
  }

  // The limb's top edge, in the drawing's own units (a 1200 x 140 viewBox
  // drawn at that many CSS px), mapped to the screen.
  let ledge: PageInfo['ledge'] = null;
  const lg = document.querySelector<SVGSVGElement>('svg[data-ledge]');
  if (lg && lg.getClientRects().length) {
    const r = lg.getBoundingClientRect(), vb = lg.viewBox.baseVal;
    const sx = vb && vb.width ? r.width / vb.width : 1, sy = vb && vb.height ? r.height / vb.height : 1;
    const v = (lg.dataset.ledge ?? '').trim().split(/\s+/).map(Number);
    if (v.length >= 4 && v.every(Number.isFinite)) ledge = v.map((n, i) => (i % 2 ? r.top + n * sy : r.left + n * sx));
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
    ledge,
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
