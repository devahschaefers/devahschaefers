// Reading in the book. In a large window the place stands still and only the
// words move, inside the right-hand page: that page is a scroller of its own.
// This makes it behave as a page does: the wheel and the keys move it wherever
// the pointer is, "back to top" goes to its top, and Back, Forward and Reload
// find it where it was left. On a phone the whole page scrolls, and none of
// this has anything to do.

import type { TransitionBeforePreparationEvent } from 'astro:transitions/client';
import { endTurn, painted } from './turn';

const KEPT_AS = 'book-read-to:';
/** One press of an arrow key, and how much of the page stays in sight when leafing by the space bar, CSS px. */
const LINE_STEP = 40;
const KEPT_IN_SIGHT = 56;
/** What a wheel that counts in lines means by one, CSS px. */
const WHEEL_LINE = 24;

const page = () => {
  const el = document.querySelector<HTMLElement>('body > main [data-reading]');
  return el && getComputedStyle(el).overflowY === 'auto' ? el : null;
};

const keyNow = () => {
  const entry = (history.state as { index?: number } | null)?.index;
  return entry === undefined ? null : `${KEPT_AS}${entry}:${location.pathname}`;
};
/** What this page's place is kept as. On Back and Forward the address changes before the page does: so from when the page came. */
let key = keyNow();
function remember() {
  const el = page();
  if (!el || !key) return;
  try { sessionStorage.setItem(key, String(Math.round(el.scrollTop))); } catch { /* starts at the top next time */ }
}
function recall() {
  const el = page();
  if (!el || !key) return;
  try { el.scrollTop = Number(sessionStorage.getItem(key)) || 0; } catch { /* at the top */ }
}
function forget() {
  if (key) try { sessionStorage.removeItem(key); } catch { /* nothing to forget */ }
}

/** The wheel over the wood or the other page turns this one. */
function onWheel(event: WheelEvent) {
  const el = page();
  if (!el || event.ctrlKey || event.defaultPrevented || el.contains(event.target as Node)) return;
  const zoom = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--zoom')) || 1;
  // The wheel counts screen px, the page is zoomed: as fast as with the pointer on the page itself.
  const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? WHEEL_LINE : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? el.clientHeight : 1 / zoom;
  el.scrollTop += event.deltaY * unit;
}

/** With nothing else in focus, the keys that scroll a page scroll this one, and from then on the browser does it itself. */
function onKey(event: KeyboardEvent) {
  const el = page(), on = document.activeElement;
  if (!el || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || (on && on !== document.body && on.id !== 'main')) return;
  const leaf = el.clientHeight - KEPT_IN_SIGHT;
  const by = { ArrowDown: LINE_STEP, ArrowUp: -LINE_STEP, PageDown: leaf, PageUp: -leaf, ' ': event.shiftKey ? -leaf : leaf, End: el.scrollHeight, Home: -el.scrollHeight }[event.key];
  if (by === undefined) return;
  event.preventDefault();
  const readOn = () => { el.focus({ preventScroll: true }); el.scrollBy({ top: by, behavior: calm() ? 'instant' : 'smooth' }); };
  // Who reads on while the page still turns has it lie flat, and the words move once it does: a smooth scroll begun in the midst of that is lost.
  if (endTurn()) void painted().then(readOn); else readOn();
}
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function onClick(event: MouseEvent) {
  const el = page();
  if (!el || !(event.target as Element).closest?.('[data-back-to-top]')) return;
  event.preventDefault();
  el.scrollTo({ top: 0, behavior: calm() ? 'instant' : 'smooth' });
}

// A page held in the picture after the router has changed it (trip/aside.ts) is taken out of the document on the way, and forgets how far down it was.
let leftAt = 0;
document.addEventListener('astro:before-swap', () => { leftAt = page()?.scrollTop ?? 0; });
document.addEventListener('astro:after-swap', () => { const left = document.querySelector('.left-behind [data-reading]'); if (left && leftAt) left.scrollTop = leftAt; });

let returning = false;
document.addEventListener('astro:before-preparation', (event) => {
  remember();
  returning = (event as TransitionBeforePreparationEvent).navigationType === 'traverse';
});
document.addEventListener('astro:after-swap', () => { key = keyNow(); if (returning) recall(); else forget(); });
document.addEventListener('scrollend', remember, { capture: true, passive: true });
window.addEventListener('pagehide', remember);
document.addEventListener('wheel', onWheel, { passive: true });
document.addEventListener('keydown', onKey);
// Before the router, which would take the link for a new address.
document.addEventListener('click', onClick, { capture: true });
recall();
