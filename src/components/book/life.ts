// The book in the clearing remembers whether it has been read. On a fresh
// visit it leans closed against its trunk. While the visitor is on a page
// that is read in it, it is not there: it is in their hands. Back in the
// clearing it is put down open on its face, and so it stays for the visit.

import type { TransitionBeforePreparationEvent, TransitionBeforeSwapEvent } from 'astro:transitions/client';
import { drawBook } from './draw';
import type { BookOnGround, Spot } from './ground';
import { leaning } from './poses';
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

function show() {
  const el = document.querySelector<SVGGElement>('[data-belonging="book"]'), place = el?.parentElement;
  if (!el || !place) return;
  const { scale, ...spots } = JSON.parse(place.dataset.book!) as BookOnGround;
  const put = (pose: 'leaning' | 'face-down' | 'away', { x, y }: Spot, markup: string) => {
    place.setAttribute('transform', `translate(${x} ${y}) scale(${scale})`);
    el.dataset.pose = pose;
    el.innerHTML = markup;
  };
  if (isRead(location.pathname)) put('away', spots.faceDown, '');
  else if (settled !== null) put('face-down', spots.faceDown, drawSettling(settled));
  else if (wasRead) put('face-down', spots.faceDown, drawLying());
  else put('leaning', spots.leaning, drawBook(leaning));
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
  if (!isRead(cameFrom) || !isHome || still.matches) { if (settled === null) show(); return; }
  // On a trip the clearing is there when the camera is.
  void putDown('trip' in document.documentElement.dataset ? new Promise((done) => document.addEventListener('forest:arrive', done, { once: true })) : changed);
});
document.addEventListener('forest:drawn', show);

if (isRead(location.pathname)) remember();
show();
