// A page of the book turned: a post opened from the list, or put back. The
// leaf is the list's right-hand page with a left-hand page on its back, so it
// is the same leaf either way, over to the left or back to the right. It is cut
// into upright strips, each hinged on the one before, so that it bends as paper
// does and the words on it are the page's own.
//
// The old page is held in front of the new one (trip/aside.ts). To the left of
// the leaf's free edge is the list, to the right of it the post, however long
// either is and however far down it has been read.

import type { TransitionBeforeSwapEvent } from 'astro:transitions/client';
import { clamp, smoothstep } from '../forest/world/math';
import { dropLeft, leftBehind, setAside } from '../trip/aside';
import type { Turn } from '../trip/places';
import { frame, type Frame } from '../trip/planes';
import { EYE_AWAY, PAGE_WIDTH } from './open-book';

const STRIPS = 9;
const SECONDS = { over: 0.95, back: 0.8 } as const;
const STEPS = 30;
/** Half way over the leaf's edge is ahead of its hinge, or behind it, by up to this, radians. */
const BENDS = 1.05;
/** The strips reach under one another by this much, CSS px: no light between two of them. */
const OVERLAP = 3;
/** With this little of the way left to the right, what is beyond the page goes too. */
const BEYOND_PAGE = 0.12;

const root = document.documentElement;
const place = (within: ParentNode | null) => within?.querySelector<HTMLElement>('main [data-book-place]') ?? null;
const px = (n: number) => `${n.toFixed(3)}px`;

/** How far over the leaf is at its hinge, 0 to 1, and how far its edge is ahead, when `t` of the time has gone. */
function leafAt(t: number) {
  const over = t * t * t * (t * (t * 6 - 15) + 10);
  // The edge is lifted first, and comes down last, on the air under it.
  return { over, ahead: BENDS * Math.sin(Math.PI * over) * Math.cos(Math.PI * (over * 0.8 + 0.22)) };
}
/** The angles of the strips, each on the one before, radians: the first is the hinge's own. */
function bendAt(t: number) {
  const { over, ahead } = leafAt(t), hinge = over * Math.PI, edge = clamp(hinge + ahead, 0, Math.PI), each = (edge - hinge) / (STRIPS - 1);
  const sum = (of: (angle: number) => number) => Array.from({ length: STRIPS }, (_, i) => of(hinge + i * each)).reduce((all, one) => all + one / STRIPS, 0);
  /** How far from the fold its free edge is seen, in page widths: 1 to the right, -1 to the left. The nearer to the eye it stands, the further out. */
  const reach = sum(Math.cos) / (1 - (sum(Math.sin) * PAGE_WIDTH) / EYE_AWAY);
  return { over, hinge, each, reach };
}

/**
 * Whether the reader sees the front of each strip: the eye is right above the fold. Told here and not by
 * backface-visibility, with which Safari shows the back of the leaf through its front.
 */
function frontsSeen({ hinge, each }: { hinge: number; each: number }): boolean[] {
  const long = PAGE_WIDTH / STRIPS;
  let across = 0, up = 0;
  return Array.from({ length: STRIPS }, (_, i) => {
    const angle = hinge + i * each, isSeen = Math.sin(angle) * across + Math.cos(angle) * (EYE_AWAY - up) > 0;
    across += long * Math.cos(angle); up += long * Math.sin(angle);
    return isSeen;
  });
}

/** One side of the leaf: a page where it is in the window (`box`, CSS px), behind the slot of one strip, which begins `at` so far across it. */
function side(page: HTMLElement, box: DOMRect, isBack: boolean, at: number): HTMLElement {
  const slot = document.createElement('div'), copy = page.cloneNode(true) as HTMLElement;
  slot.className = isBack ? 'page-leaf-side page-leaf-side--back' : 'page-leaf-side';
  for (const el of copy.querySelectorAll('[id]')) el.removeAttribute('id');
  Object.assign(copy.style, { position: 'absolute', left: px(-at), right: 'auto', top: px(box.top), bottom: 'auto', width: px(box.width), height: px(box.height) });
  slot.append(copy);
  return slot;
}

/** The leaf, lying on the right-hand page of the list, with the left-hand one of the post on its back; and the ribbon over it: that is in the fold, where the leaf hardly moves. */
function cutLeaf(list: HTMLElement, post: HTMLElement, { zoom, W, H }: Frame) {
  const front = list.querySelector<HTMLElement>('[data-right-page]')!, back = post.querySelector<HTMLElement>('[data-left-page]')!;
  const boxOf = (page: HTMLElement) => { const { left, top, width, height } = page.getBoundingClientRect(); return new DOMRect(left / zoom, top / zoom, width / zoom, height / zoom); };
  const box = boxOf(front), backBox = boxOf(back), wide = box.width, high = H / zoom, strip = wide / STRIPS;
  const leaf = document.createElement('div');
  leaf.className = 'page-leaf';
  Object.assign(leaf.style, { left: px(box.left), width: px(wide), height: px(high), perspective: px((EYE_AWAY * wide) / PAGE_WIDTH) });
  const strips: HTMLElement[] = [];
  for (let i = 0, holder = leaf; i < STRIPS; i++) {
    const el = document.createElement('div'), own = strip + (i < STRIPS - 1 ? OVERLAP : 0);
    el.className = 'page-leaf-strip';
    Object.assign(el.style, { left: px(i ? strip : 0), width: px(own), height: px(high) });
    el.append(side(front, box, false, i * strip), side(back, backBox, true, wide - i * strip - own));
    holder.append(el);
    strips.push(el);
    holder = el;
  }
  const over = document.createElement('div'), ribbon = list.querySelector<HTMLElement>('[data-ribbon]')!.cloneNode(false) as HTMLElement;
  over.className = 'page-leaf';
  Object.assign(over.style, { left: px(box.left), top: px(box.top), width: px(wide), height: px(box.height) });
  over.append(ribbon);
  // The measures and inks that the copies go by are the place's.
  const inPlace = list.cloneNode(false) as HTMLElement;
  inPlace.removeAttribute('data-book-place');
  inPlace.style.display = 'contents';
  inPlace.append(leaf, over);
  return { holder: inPlace, strips, left: box.left, wide, right: W / zoom };
}

/** When what is on the page now has been painted. */
const painted = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));

let finish: (() => void) | null = null;
/** Whatever is still turning lies where it was going to. */
export const endTurn = () => finish?.();

/** What says that the reader wants to read on, not see the page turn. */
const READS_ON = ['wheel', 'touchmove', 'keydown'] as const;

async function play(way: 'over' | 'back') {
  const here = place(document), [left] = leftBehind(), there = left && place(left);
  if (!here || !left || !there) { delete root.dataset.turning; dropLeft(); return; }
  const [list, post] = way === 'over' ? [there, here] : [here, there], size = frame();
  let isOver = false, holder: Element | null = null;
  const playing: Animation[] = [];
  const readsOn = (event: Event) => { if (!(event instanceof WheelEvent) || event.deltaY) finish?.(); };
  finish = () => {
    if (isOver) return;
    isOver = true; finish = null;
    for (const animation of playing) animation.cancel();
    holder?.remove();
    for (const sign of READS_ON) removeEventListener(sign, readsOn);
    if (leftBehind()[0] === left) dropLeft(); else left.remove();
    delete root.dataset.turning;
  };
  // The new page is painted under the old one first.
  await painted();
  if (isOver) return;
  const cut = cutLeaf(list, post, size), { strips } = cut, duration = SECONDS[way] * 1000;
  holder = cut.holder;
  document.body.append(holder);
  // From here on the leaf is where the page was when it was cut.
  for (const sign of READS_ON) addEventListener(sign, readsOn, { passive: true });
  const moments = Array.from({ length: STEPS + 1 }, (_, i) => bendAt(way === 'over' ? i / STEPS : 1 - i / STEPS));
  strips.forEach((strip, i) => playing.push(strip.animate(moments.map(({ hinge, each }) => ({ transform: `rotateY(${(-(i ? each : hinge)).toFixed(5)}rad)` })), { duration, fill: 'both', easing: 'linear' })));
  const fronts = moments.map(frontsSeen);
  strips.forEach((strip, i) => [true, false].forEach((isFront, side) => playing.push(strip.children[side].animate(fronts.map((seen) => ({ opacity: Number(seen[i] === isFront), easing: 'step-end' })), { duration, fill: 'both' }))));
  // Of the list only what is to the left of the leaf's free edge, of the post only what is to the right of it.
  const beyond = cut.right - cut.left - cut.wide;
  const edges = moments.map(({ reach, over }) => cut.left + cut.wide * reach + beyond * (1 - smoothstep(0, BEYOND_PAGE, over)));
  /**
   * What `opening` shows, cut off at the leaf's edge: the opening, which clips, slides along with the edge, and all that is in it slides back as far.
   * (Its clip-path moved instead, Firefox would draw both books anew for every frame.)
   */
  const wipe = (opening: HTMLElement, keepsRight: boolean) => {
    const box = opening.getBoundingClientRect(), stays = (keepsRight ? box.left : box.right) / size.zoom;
    // It is as wide as the window: no further than to the window's side, or it would leave the other one bare.
    const slide = (el: Element, way: 1 | -1) => playing.push(el.animate(edges.map((edge) => ({ transform: `translateX(${px(way * ((keepsRight ? Math.max(edge, stays) : Math.min(edge, stays)) - stays))})` })), { duration, fill: 'both', easing: 'linear' }));
    slide(opening, 1);
    for (const shown of opening.children) slide(shown, -1);
  };
  wipe(left, way === 'back');
  wipe(here.querySelector<HTMLElement>('[data-book-opening]')!, way === 'over');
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
      const hold = setAside(event.newDocument, true);
      swap();
      root.dataset.turning = '';
      hold();
    };
  },
  swapped: () => { void play(way); },
});
