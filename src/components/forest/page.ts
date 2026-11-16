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

  let colL = W * 0.1, colR = W * 0.9;
  const main = document.querySelector('main');
  if (main) {
    const r = main.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(main).paddingLeft || '0') * u;
    colL = r.left + pad * 0.45;
    colR = r.right - pad * 0.45;
  }

  // The two near trunks (Blaze.astro) mark the edges of the clearing where
  // they stand: the scene's own trees keep outside them.
  let cl = Infinity, cr = -Infinity;
  for (const el of document.querySelectorAll<HTMLElement>('[data-clear]')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    cl = Math.min(cl, r.left); cr = Math.max(cr, r.right);
  }
  if (cr > cl) { colL = Math.max(24, cl - 6 * u); colR = Math.min(W - 24, cr + 6 * u); }

  // Blazes on the trunks (the owl sits on a limb stub beside the active
  // one: 'post'), or the plank in flow at the top on small screens.
  let trail: PageInfo['trail'] = 'none';
  const postX = -1;
  const nav = document.querySelector<HTMLElement>('[data-trail]');
  if (nav) trail = getComputedStyle(nav).getPropertyValue('--trail-mode').trim() === 'post' ? 'post' : 'plank';

  // The words: the wood the page marks `[data-read]` (the stump's face, the
  // plank list, the split log), less its padding. Where the copy sits inset
  // in a child (the split log's bark strips), that child carries
  // `[data-read-pad]` and its side padding counts too. Without a mark, the
  // clearing's content box.
  let read: PageInfo['read'] = null;
  const body = document.querySelector<HTMLElement>('[data-read]') ?? main;
  if (body) {
    const r = body.getBoundingClientRect(), cs = getComputedStyle(body);
    const ics = ((el) => el && getComputedStyle(el))(body.querySelector<HTMLElement>('[data-read-pad]'));
    const side = (k: string) => (ics && /left|right/.test(k) ? parseFloat(ics.getPropertyValue(k)) || 0 : 0);
    const pad = (k: string) => ((parseFloat(cs.getPropertyValue(k)) || 0) + side(k)) * u;
    read = [r.left + pad('padding-left'), r.top + pad('padding-top'), r.right - pad('padding-right'), r.bottom - pad('padding-bottom')];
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
