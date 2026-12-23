// A page of the book turned: a post opened from the list, or put back. The
// leaf is the list's right-hand page with the post's left-hand page on its
// back, so it is the same leaf either way, over to the left or back to the
// right. It is cut into upright strips, each hinged on the one before, so that
// it bends as paper does and the words on it are the page's own.
//
// The old page is held in front of the new one (trip/aside.ts), with only that
// side of it showing which the leaf has not yet covered.

import type { TransitionBeforeSwapEvent } from 'astro:transitions/client';
import { clamp } from '../forest/world/math';
import { dropLeft, leftBehind, setAside } from '../trip/aside';
import type { Turn } from '../trip/places';
import { frame } from '../trip/planes';
import { EYE_AWAY, FOLD, LEANS_BACK, PAGE_WIDTH } from './open-book';

const STRIPS = 9;
const SECONDS = { over: 0.95, back: 0.8 } as const;
const STEPS = 30;
/** Half way over the leaf's edge is ahead of its hinge, or behind it, by up to this, radians. */
const BENDS = 1.05;

/**
 * On a phone a post is longer than the list, and what is under the book is
 * further down: there the whole old page is seen around the leaf, and goes
 * while this share of the time passes. A post comes up while the list goes.
 */
const DISSOLVES = { over: [0.08, 0.5], back: [0.5, 0.92] } as const;
/** The strips reach under one another by this much, CSS px: no light between two of them. */
const OVERLAP = 3;

const place = (root: ParentNode | null) => root?.querySelector<HTMLElement>('main [data-book-place]') ?? null;
const px = (n: number) => `${n.toFixed(3)}px`;

/** How far over the leaf is at its hinge, 0 to 1, and how far its edge is ahead, when `t` of the time has gone. */
function leafAt(t: number) {
  const over = t * t * t * (t * (t * 6 - 15) + 10);
  // The edge is lifted first, and comes down last, on the air under it.
  return { over, ahead: BENDS * Math.sin(Math.PI * over) * Math.cos(Math.PI * (over * 0.8 + 0.22)) };
}

/** One side of the leaf: what is on `page`, behind the slot of one strip. */
function side(page: HTMLElement | null, isBack: boolean, at: number, wide: number, high: number, scrolled: number): HTMLElement {
  const slot = document.createElement('div');
  slot.className = isBack ? 'page-leaf-side page-leaf-side--back' : 'page-leaf-side';
  if (page) {
    const copy = page.cloneNode(true) as HTMLElement;
    for (const el of copy.querySelectorAll('[id]')) el.removeAttribute('id');
    Object.assign(copy.style, { position: 'absolute', left: px(-at), right: 'auto', top: px(-scrolled), width: px(wide), height: px(high), visibility: 'visible' });
    slot.append(copy);
  }
  return slot;
}

/** The ribbon of `book` once more, to lie on the leaf: it is in the fold, where the leaf hardly moves. */
function ribbonOf(book: HTMLElement): Element[] {
  return [...book.querySelectorAll<SVGSVGElement>('[data-drawn]')].filter((el) => getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none').map((drawn) => {
    // A phone's drawing is in pieces, each a part of one that is out of sight.
    const whole = drawn.querySelector('use') ? book.querySelector('#book-up')! : drawn;
    const over = drawn.cloneNode(false) as SVGSVGElement;
    over.classList.add('page-leaf-ribbon');
    for (const line of whole.querySelectorAll('.ink-ribbon')) over.append(line.cloneNode(true));
    return over;
  });
}

/** The leaf, lying on the right-hand page `front` (the list's), with `back` on its other side. */
function cutLeaf(front: HTMLElement, back: HTMLElement | null, zoom: number) {
  const box = front.closest('[data-open-book]')!.getBoundingClientRect(), top = Math.max(0, box.top), bottom = Math.min(window.innerHeight, box.bottom), wide = box.width / zoom, high = (bottom - top) / zoom, unit = wide / PAGE_WIDTH;
  const leaf = document.createElement('div'), hinge = document.createElement('div'), strip = wide / STRIPS;
  leaf.className = 'page-leaf';
  Object.assign(leaf.style, { left: px(box.left / zoom), top: px(top / zoom), width: px(wide), height: px(high), perspective: px(EYE_AWAY * unit) });
  // The book leans back: what stands up from it stands a little higher on the screen.
  hinge.className = 'page-leaf-hinge';
  hinge.style.transform = `matrix3d(1,0,0,0, 0,1,0,0, 0,${(-Math.tan(LEANS_BACK)).toFixed(4)},1,0, 0,0,0,1)`;
  leaf.append(hinge);
  const strips: HTMLElement[] = [], isBackSeen = !!back && getComputedStyle(back).display !== 'none', cut = (top - box.top) / zoom, whole = box.height / zoom;
  for (let i = 0, holder = hinge; i < STRIPS; i++) {
    const el = document.createElement('div');
    el.className = 'page-leaf-strip';
    Object.assign(el.style, { left: px(i ? strip : 0), width: px(strip + (i < STRIPS - 1 ? OVERLAP : 0)), height: px(high) });
    if (i === STRIPS - 1) el.classList.add('page-leaf-strip--edge');
    el.append(side(front, false, i * strip, wide, whole, cut), side(isBackSeen ? back : null, true, wide - (i + 1) * strip, wide, whole, cut));
    holder.append(el);
    strips.push(el);
    holder = el;
  }
  return { leaf, strips, angle: isBackSeen ? Math.PI : Math.PI - FOLD.up };
}

/** When what is on the page now has been painted. */
export const painted = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));

let finish: (() => void) | null = null;
/** Whatever is still turning lies where it was going to. Whether there was anything. */
export function endTurn(): boolean {
  const wasTurning = finish !== null;
  finish?.();
  return wasTurning;
}

async function play(way: 'over' | 'back') {
  const here = place(document), [left] = leftBehind(), there = left && place(left);
  if (!here || !left || !there) { dropLeft(); return; }
  const list = way === 'over' ? there : here, post = way === 'over' ? here : there, { zoom } = frame();
  const right = list.querySelector<HTMLElement>('[data-words]')!, back = post.querySelector<HTMLElement>('[data-words-too]');
  // Of the page that goes, only this side is still to be seen beside the leaf: the left going over, the right coming back.
  const staying = there.querySelector<HTMLElement>(way === 'over' ? '[data-words-too]' : '[data-words]')!, covered = here.querySelector<HTMLElement>(way === 'over' ? '[data-words-too]' : '[data-words]')!;
  let isOver = false;
  const playing: Animation[] = [];
  let laid: Element[] = [];
  finish = () => {
    if (isOver) return;
    isOver = true; finish = null;
    for (const animation of playing) animation.cancel();
    for (const el of laid) el.remove();
    covered.style.visibility = right.style.visibility = '';
    if (leftBehind()[0] === left) dropLeft(); else left.remove();
  };
  // The new page is painted under the old one first.
  await painted();
  if (isOver) return;
  const { leaf, strips, angle } = cutLeaf(right, back, zoom), book = there.querySelector<HTMLElement>('[data-open-book]')!;
  laid = [leaf, ...ribbonOf(book)];
  const hasLongPages = getComputedStyle(book).position !== 'fixed';
  if (hasLongPages) right.style.visibility = 'hidden';
  else {
    left.classList.add('is-turning');
    staying.style.visibility = 'visible';
    covered.style.visibility = 'hidden';
  }
  // In the book itself: the words on the leaf are laid out by its measures.
  book.append(...laid);
  const duration = SECONDS[way] * 1000;
  const moments = Array.from({ length: STEPS + 1 }, (_, i) => leafAt(way === 'over' ? i / STEPS : 1 - i / STEPS));
  if (hasLongPages) {
    const [from, to] = DISSOLVES[way], share = (opacity: number, offset: number) => ({ opacity, offset });
    const fade = (el: Element, now: number, then: number) => {
      const fading = el.animate([share(now, 0), share(now, from), share(then, to), share(then, 1)], { duration, fill: 'both' });
      playing.push(fading);
    };
    for (const el of there.querySelectorAll('.scene, [data-drawn]:not(.page-leaf-ribbon), .right-page:not(.page-leaf *)')) fade(el, 1, 0);
    if (way === 'over') fade(here.querySelector('[data-open-book]')!, 0, 1);
  }
  strips.forEach((strip, i) => {
    const turned = moments.map(({ over, ahead }) => {
      const hinge = over * angle, edge = clamp(hinge + ahead, 0, angle), turn = i ? (edge - hinge) / (STRIPS - 1) : hinge;
      return { transform: `rotateY(${(-turn).toFixed(5)}rad)` };
    });
    const animation = strip.animate(turned, { duration, fill: 'both', easing: 'linear' });
    playing.push(animation);
  });
  // It takes the browser a moment to paint the leaf: the time does not run until it is there.
  for (const animation of playing) animation.pause();
  await painted();
  if (isOver) return;
  const start = Number(document.timeline.currentTime ?? performance.now());
  for (const animation of playing) animation.startTime = start;
  playing[0].finished.then(() => finish?.(), () => {});
}

/** Over, from the list to a post; or back, from the post to the list. */
export const turnPage = (way: 'over' | 'back'): Turn => ({
  swap(event: TransitionBeforeSwapEvent) {
    const swap = event.swap;
    event.swap = () => {
      dropLeft();
      const trail = document.querySelector<HTMLElement>('body > [data-trail]');
      if (trail && getComputedStyle(trail).position === 'fixed') trail.remove();
      const hold = setAside(event.newDocument, true);
      swap();
      hold();
    };
  },
  swapped: () => { void play(way); },
});
