// What the forest needs to know about the page, measured on the main thread
// (the scene itself may be running in a worker, where there is no DOM).
// Everything is in screen pixels: the site zooms <html> (1.35 at md, 1.7 at
// lg), so a fixed element's bounding rect is in screen px while its CSS size
// is viewport/zoom. The zoom (rect / offsetWidth) only scales the creatures.

import { clamp } from '../world/math';

/** Which part of the wood the page is in (Layout.astro writes it on <main>): the clearing, or one of the places in components/trip/places.ts, by name. */
export type Place = string;
export const CLEARING: Place = 'clearing';

export interface PageInfo {
  /** the forest's size in screen px, the page zoom, and the device pixel ratio */
  W: number;
  H: number;
  zoom: number;
  dpr: number;
  /** the text column, so the scenery keeps clear of it */
  colL: number;
  colR: number;
  /** the nav: fingerpost in the gutter (post), plank at the top (plank), or none */
  trail: 'post' | 'plank' | 'none';
  postX: number;
  /** where the owl sits: the active board's perch, or the name on the home page, where it waits at first (`owlOnName`) */
  perch: [number, number] | null;
  owlOnName: boolean;
  /** where the key sunbeam lands (the hero) */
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

/** A page less than this many screens tall is not read through (the woodpecker stays home). */
const SHORT_PAGE = 1.4;
/** The page zoom is held to this range. */
const MIN_ZOOM = 1;
const MAX_ZOOM = 2;
/** Without a <main>, the column is the middle of the page, from this share to 1 minus it. */
const DEFAULT_COLUMN_EDGE = 0.1;
/** The column's edges are this share of <main>'s padding in from its sides (the trees keep clear of the text, not of the padding). */
const COLUMN_PAD_SHARE = 0.45;
/** The key sunbeam lands on the hero this far across and down it. */
const HERO_ACROSS = 0.5;
const HERO_DOWN = 0.45;
/** A failed try at the tier above is remembered for a day, ms. */
const LOCK_MS = 86400000;

export function scrollMax(): number {
  const d = document.documentElement;
  return d.scrollHeight < d.clientHeight * SHORT_PAGE ? 0 : Math.max(0, d.scrollHeight - d.clientHeight);
}

/** Where the page that is up now is. */
export const placeOf = (): Place => document.querySelector<HTMLElement>('body > main')?.dataset.place ?? CLEARING;

/** `owlWaits`: the owl has not flown to the signpost yet, and sits on the name if the page has it. */
export function measurePage(stage: HTMLElement, owlWaits: boolean): PageInfo {
  const rect = stage.getBoundingClientRect();
  const W = Math.round(rect.width), H = Math.round(rect.height);
  const zoom = clamp(stage.offsetWidth ? rect.width / stage.offsetWidth : 1, MIN_ZOOM, MAX_ZOOM);

  let colL = W * DEFAULT_COLUMN_EDGE, colR = W * (1 - DEFAULT_COLUMN_EDGE);
  // A place in the wood need not have the clearing's column, but the scenery
  // is laid out by it wherever the visitor is, so its ruler (Layout.astro)
  // stands in for the page's own.
  const elsewhere = placeOf() !== CLEARING, page = document.querySelector('body > main');
  const main = elsewhere ? document.querySelector('[data-ruler-column]') : page;
  if (main) {
    const r = main.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(main).paddingLeft || '0') * zoom;
    colL = r.left + pad * COLUMN_PAD_SHARE;
    colR = r.right - pad * COLUMN_PAD_SHARE;
  }

  let trail: PageInfo['trail'] = 'none', postX = -1;
  const nav = document.querySelector<HTMLElement>('body > [data-trail]');
  if (nav) {
    if (getComputedStyle(nav).position !== 'fixed') trail = 'plank';
    else {
      trail = 'post';
      const post = elsewhere ? document.querySelector<HTMLElement>('[data-ruler-post]') : nav.querySelector<HTMLElement>('[data-post]');
      const r = post?.getBoundingClientRect();
      if (r) postX = r.left + r.width / 2;
    }
  }

  // The sheet's padding is its margin; inside it are the words. Words written
  // straight on the dark (home) are their own box; failing both, the
  // clearing's content box.
  let read: PageInfo['read'] = null;
  const body = document.querySelector('body > main [data-sheet] .sheet-body, body > main [data-words]') ?? page;
  if (body) {
    const r = body.getBoundingClientRect(), cs = getComputedStyle(body);
    const pad = (k: string) => (parseFloat(cs.getPropertyValue(k)) || 0) * zoom;
    read = [r.left + pad('padding-left'), r.top + pad('padding-top'), r.right - pad('padding-right'), r.bottom - pad('padding-bottom')];
  }

  const name = owlWaits && trail !== 'none' ? document.querySelector<HTMLElement>('body > main [data-name-perch]') : null;
  const p = (name ?? document.querySelector<HTMLElement>('body > [data-trail] [data-board][aria-current="page"] [data-perch]'))?.getBoundingClientRect();
  const h = document.querySelector<HTMLElement>('body > main [data-hero]')?.getBoundingClientRect();

  return {
    W, H, zoom, dpr: window.devicePixelRatio || 1,
    colL, colR, trail, postX,
    perch: p ? [p.left, p.top] : null,
    owlOnName: !!name,
    hero: h ? [h.left + h.width * HERO_ACROSS, h.top + h.height * HERO_DOWN] : null,
    scrollY: window.scrollY,
    scrollMax: scrollMax(),
    read,
  };
}

// The quality tier the forest settled on in this browser (TIERS in
// governor.ts), kept per screen density, and whether a try at the tier above
// failed in the last day. Versioned: the tiers changed meaning when the
// forest stopped trading resolution first, so a visitor remembered on an old
// low tier starts fresh.
const QUALITY_KEY = 'forest-quality-2';

export function savedTier(): [number, boolean] {
  try {
    localStorage.removeItem('forest-quality');
    const q = JSON.parse(localStorage.getItem(QUALITY_KEY) ?? 'null');
    if (q && q.r === (window.devicePixelRatio || 1) && Number.isInteger(q.t)) {
      return [q.t, Date.now() - (q.lock || 0) < LOCK_MS];
    }
  } catch { /* storage unavailable: start at the top */ }
  return [0, false];
}

export function saveTier(t: number, lock: boolean) {
  try {
    localStorage.setItem(QUALITY_KEY, JSON.stringify({ t, r: window.devicePixelRatio || 1, lock: lock ? Date.now() : 0 }));
  } catch { /* not remembered */ }
}

/**
 * Does this browser composite the page on the CPU? There is no direct way to
 * ask; a browser without hardware WebGL (none at all, or a software
 * rasteriser such as SwiftShader or llvmpipe) almost certainly does. Where the
 * renderer is hidden, assume a GPU.
 */
export function cpuComposited(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    if (!gl) return true;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const r = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(r);
  } catch {
    return false;
  }
}
