// The book in the clearing remembers whether it has been read. On a fresh
// visit it leans closed against its trunk. While the visitor is on a page
// that is read in it, it is not there: it is in their hands. Back in the
// clearing it is put down open on its face, and so it stays for the visit.

import type { TransitionBeforePreparationEvent, TransitionBeforeSwapEvent } from 'astro:transitions/client';
import type { Point } from '../ink/pen';
import { drawBook, outline } from './draw';
import type { BookOnGround } from './ground';
import { faceDown, leaning } from './poses';
import { drawLying, drawSettling, SETTLING_SECONDS } from './settling';

/** The one place that says what reading the book is: being on one of these pages. */
const isRead = (path: string) => /^\/blogs(\/|$)/.test(path);

const still = window.matchMedia('(prefers-reduced-motion: reduce)');

// ── What it remembers, for as long as the visit ────────────────────────────

const MEMORY = 'book-read';
let wasRead = false;
try { wasRead = sessionStorage.getItem(MEMORY) !== null; } catch { /* it leans, then, on every new page */ }
function remember() {
  wasRead = true;
  try { sessionStorage.setItem(MEMORY, '1'); } catch { /* until the page is loaded anew */ }
}

// ── Showing it ─────────────────────────────────────────────────────────────

/** How far it has settled, 0 to 1, while it is being put down. */
let settled: number | null = null;
/** On a trip the book is carried there and back (flight.ts), which says how far it has been put down: null while it is in the air, undefined when it has nothing to say. */
let brought: number | null | undefined;
export function bring(down: number | null | undefined) {
  if (down === brought) return;
  brought = down;
  show();
}

/** How it was last seen in the clearing. */
let last: 'leaning' | 'faceDown' = wasRead || isRead(location.pathname) ? 'faceDown' : 'leaning';
const isTravelling = () => 'trip' in document.documentElement.dataset;

const place = () => document.querySelector<SVGGElement>('[data-book]');
const onGround = (el: SVGGElement) => JSON.parse(el.dataset.book!) as BookOnGround;

function show() {
  const el = place(), book = el?.querySelector<SVGGElement>('[data-belonging="book"]');
  if (!el || !book) return;
  // On the way to where it is read it stays as it was: the camera is walking up to it.
  const isAway = brought === null || (isRead(location.pathname) && !isTravelling()), down = brought ?? settled;
  if (!isRead(location.pathname)) last = wasRead ? 'faceDown' : 'leaning';
  if (down !== null) last = 'faceDown';
  const { scale, [last]: spot } = onGround(el);
  el.setAttribute('transform', `translate(${spot.x} ${spot.y}) scale(${scale})`);
  book.dataset.pose = isAway ? 'away' : last === 'leaning' ? 'leaning' : 'face-down';
  book.innerHTML = isAway ? '' : down !== null ? drawSettling(down) : last === 'leaning' ? drawBook(leaning) : drawLying();
}

/** Where the middle of it is in the window, seen from the clearing, screen px; while it is away, where it was. For a camera that goes to it. */
export function bookInClearing(): Point | null {
  const el = place();
  if (!el) return null;
  const { scale, [last]: spot } = onGround(el), corners = outline(last === 'leaning' ? leaning : faceDown);
  const middle = (axis: 0 | 1) => { const all = corners.map((corner) => corner[axis]); return (Math.min(...all) + Math.max(...all)) / 2; };
  return [spot.x + middle(0) * scale, spot.y + middle(1) * scale];
}

// ── Putting it down ────────────────────────────────────────────────────────

const frame = () => new Promise((done) => requestAnimationFrame(done));

/** Once `visible`, the clearing is in the picture with nothing over it. */
async function putDown(visible: Promise<unknown>) {
  settled = 0;
  show();
  await visible.catch(() => {});
  // The first picture of a page can take a while: the movement begins after it.
  await frame();
  let last = Number(await frame());
  while (settled !== null && settled < 1) {
    const now = Number(await frame());
    // Gone on to another page of the book, it is picked up again.
    if (isRead(location.pathname)) break;
    // A frame that comes late holds it up; it does not jump.
    settled += Math.min(now - last, 34) / 1000 / SETTLING_SECONDS;
    last = now;
    if (settled < 1) show();
  }
  settled = null;
  show();
}

let cameFrom = location.pathname;
/** When the picture of the old page is gone. */
let changed: Promise<unknown> = Promise.resolve();

document.addEventListener('astro:before-preparation', (event) => { cameFrom = (event as TransitionBeforePreparationEvent).from.pathname; });
document.addEventListener('astro:before-swap', (event) => { changed = (event as TransitionBeforeSwapEvent).viewTransition.finished; });
document.addEventListener('astro:after-swap', () => {
  if (isRead(location.pathname)) remember();
  const isHome = location.pathname === '/';
  // On a trip it is put down on the way, in one movement with it.
  if (!isRead(cameFrom) || !isHome || still.matches || isTravelling()) { if (settled === null) show(); return; }
  void putDown(changed);
});
document.addEventListener('forest:drawn', show);
document.addEventListener('forest:arrive', () => { if (isRead(location.pathname)) show(); });

if (isRead(location.pathname)) remember();
show();
