// Picking up a piece of work, and putting it back.
//
// A write-up is a page of its own, but it is read standing at the tree: the
// tree is set aside dimmed behind the sheet, exactly as it was scrolled, the
// thing goes from its limb to the head of the sheet, and the paper opens out
// from where it stood. Putting it back is the same way round. trip.ts tells
// this module when the router has the old page and when it has the new one.
//
// Only paper that is in the window is moved (`paper`, a stand-in for the
// sheet's own): a write-up can be ten windows long.

const SECONDS = { open: 0.52, close: 0.4 };
const SECOND = 1000;
/** Quick off the limb and slowly to rest, never past it; going back (played in reverse), a soft start as well. */
const EASE = { open: 'cubic-bezier(0.3, 0.7, 0.15, 1)', close: 'cubic-bezier(0.5, 0, 0.35, 1)' };
/** The words come up once the paper is most of its size; going back they are gone at once. */
const WORDS = { open: { delay: 0.42, share: 0.58 }, close: { delay: 0, share: 0.3 } };
/** Over the last of the way the sheet comes up on top of the stand-in, and only once it is solid does that go: nothing behind may show through the words. */
const SHEET_COMES_UP = 0.74;
const SHEET_SOLID = 0.9;
/** The paper begins no larger than this share of the thing it comes out of. */
const PAPER_FROM = 0.7;
/** How far below the window's foot the stand-in goes on, screen px. */
const PAPER_BELOW = 80;
/** Where a thing is put in the window when the tree was not there before, as a share of its height. */
const THING_DOWN = 0.42;

/** How strong the tree is behind an open write-up (.parked in global.css says the same). */
const BEHIND = 0.3;

const still = window.matchMedia('(prefers-reduced-motion: reduce)');
type Way = 'open' | 'close';

/** The tree on this page: the Work page itself, or the one behind an open write-up. */
export const treeHere = () => document.querySelector<HTMLElement>('body > main [data-work-tree], body > .parked [data-work-tree]');
export const openPiece = () => document.querySelector<HTMLElement>('body > main')?.dataset.openPiece;
const thingOf = (slug: string) => treeHere()?.querySelector<HTMLElement>(`.thing[data-piece="${slug}"]`);

const zoomOf = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--zoom')) || 1;

/** The tree in a box of its own, fixed behind the page, its top `top` screen px from the window's. */
export function park(tree: HTMLElement, top: number): HTMLElement {
  const parked = document.createElement('div'), held = document.createElement('div');
  parked.className = 'parked';
  parked.inert = true;
  parked.ariaHidden = 'true';
  Object.assign(held.style, { position: 'absolute', insetInline: '0', top: `${top / zoomOf()}px` });
  held.append(tree);
  parked.append(held);
  return parked;
}

/** What moves is played on elements the page can lose at any moment; the last thing to do is done regardless. */
let playing: Animation[] = [];
let finish: (() => void) | null = null;
function settle() {
  const last = finish;
  finish = null;
  for (const animation of playing) animation.cancel();
  playing = [];
  last?.();
}

/**
 * The first picture of a page just changed takes a large window a moment to
 * draw. Everything is held at its first frame until that is up, so that the
 * moment comes before the movement and not out of the middle of it.
 */
function startOnceDrawn(animations: Animation[]) {
  for (const animation of animations) animation.pause();
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (playing !== animations) return;
    const start = document.timeline.currentTime;
    // One clock for all of them.
    for (const animation of animations) animation.startTime = start;
  }));
}

const boxTo = (box: DOMRect, to: DOMRect, zoom: number, share = 1) => {
  const w = (to.width * share) / box.width, h = (to.height * share) / box.height;
  const x = to.left + (to.width * (1 - share)) / 2 - box.left, y = to.top + (to.height * (1 - share)) / 2 - box.top;
  return `translate(${x / zoom}px, ${y / zoom}px) scale(${w}, ${h})`;
};

/** A sheet of paper as large as what the window shows of the write-up's. */
function paper(sheet: HTMLElement, holder: HTMLElement) {
  const zoom = zoomOf(), box = sheet.getBoundingClientRect(), high = Math.min(box.bottom, window.innerHeight + PAPER_BELOW) - box.top;
  const copy = sheet.cloneNode(false) as HTMLElement;
  copy.removeAttribute('data-sheet');
  copy.append(sheet.querySelector('.sheet-paper')!.cloneNode(true));
  Object.assign(copy.style, { position: 'fixed', margin: '0', left: `${box.left / zoom}px`, top: `${box.top / zoom}px`, width: `${box.width / zoom}px`, height: `${high / zoom}px`, transformOrigin: '0 0', pointerEvents: 'none' });
  holder.prepend(copy);
  return copy;
}

/**
 * Plays the way between a thing on the tree and the sheet of its write-up.
 * `sheet` is on the page it belongs to or set aside from it; `holder` takes
 * the stand-in paper.
 */
function play(way: Way, thing: HTMLElement, sheet: HTMLElement, holder: HTMLElement, done: () => void) {
  const zoom = zoomOf(), duration = SECONDS[way] * SECOND, drawing = thing.querySelector('.drawing')!, picked = sheet.querySelector<HTMLElement>('[data-picked-up]')!;
  const onLimb = drawing.getBoundingClientRect(), atHead = picked.querySelector('.drawing')!.getBoundingClientRect(), leaf = paper(sheet, holder);
  const small = boxTo(leaf.getBoundingClientRect(), onLimb, zoom, PAPER_FROM);
  const direction = way === 'open' ? 'normal' : 'reverse';
  const animate = (el: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions = {}) =>
    playing.push(el.animate(keyframes, { duration, fill: 'both', easing: EASE[way], direction, ...options }));
  const words = WORDS[way], wordsTime = { duration: duration * words.share, delay: duration * words.delay, easing: 'ease' };

  // The tree behind goes dim, or comes out of the dark again.
  const tree = treeHere()!;
  animate(tree.closest('.parked') ?? tree, [{ opacity: 1 }, { opacity: BEHIND }], { easing: 'ease' });
  thing.classList.add('is-away');
  picked.style.transformOrigin = '0 0';
  picked.style.position = 'relative';
  animate(leaf, [{ transform: small }, { transform: 'none' }]);
  animate(leaf, [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: SHEET_SOLID }, { opacity: 0 }], { easing: 'linear' });
  animate(picked, [{ transform: boxTo(atHead, onLimb, zoom) }, { transform: 'none' }]);
  for (const part of sheet.querySelectorAll('.sheet-paper, .sheet-string')) animate(part, [{ opacity: 0 }, { opacity: 0, offset: SHEET_COMES_UP }, { opacity: 1, offset: SHEET_SOLID }, { opacity: 1 }], { easing: 'linear' });
  for (const part of sheet.querySelectorAll('.work-page-topline, .head > div, .leaf-rule, .work-copy:not([hidden]), .foot')) animate(part, [{ opacity: 0 }, { opacity: 1 }], wordsTime);
  finish = () => { leaf.remove(); picked.style.transformOrigin = ''; picked.style.position = ''; done(); };
  startOnceDrawn(playing);
  playing[0].finished.then(settle, () => {});
}

/** The write-up is on the page and the tree behind it: the thing goes from its limb to the sheet. */
export function pickUp() {
  settle();
  const main = document.querySelector<HTMLElement>('body > main')!, slug = openPiece()!, thing = thingOf(slug), sheet = main.querySelector<HTMLElement>('[data-sheet]')!;
  if (!thing) return;
  if (still.matches) { thing.classList.add('is-away'); return; }
  play('open', thing, sheet, main, () => {});
}

/** The tree is the page again; `aside` holds the write-up just left. */
export function putBack(slug: string, aside: HTMLElement | null) {
  settle();
  const thing = thingOf(slug), sheet = aside?.querySelector<HTMLElement>('[data-sheet]');
  const tag = treeHere()?.querySelector<HTMLElement>(`.tag[data-piece="${slug}"]`);
  // The keyboard goes on from where it was, without a ring for those who use the mouse.
  tag?.focus({ preventScroll: true });
  if (!thing || !sheet || !aside || still.matches) { aside?.remove(); return; }
  treeHere()!.classList.add('is-coming-back');
  play('close', thing, sheet, aside, () => {
    aside.remove();
    thing.classList.remove('is-away');
    treeHere()?.classList.remove('is-coming-back');
  });
}

/** How far down the tree's page to read so that a thing stands well in the window, screen px. */
export function scrollFor(slug: string): number {
  const tree = treeHere(), thing = thingOf(slug);
  if (!tree || !thing) return 0;
  const down = thing.getBoundingClientRect().bottom - tree.getBoundingClientRect().top, most = tree.getBoundingClientRect().height - window.innerHeight;
  return Math.max(0, Math.min(most, down - window.innerHeight * THING_DOWN));
}

/** Opened straight from its address, a write-up has no tree behind it yet: fetch one. */
export async function fetchBackdrop(workPage: Promise<Element | null>) {
  const slug = openPiece();
  if (!slug || treeHere()) return;
  const found = await workPage;
  if (!found || openPiece() !== slug || treeHere()) return;
  const parked = park(document.importNode(found, true) as HTMLElement, 0);
  parked.classList.add('is-late');
  document.body.prepend(parked);
  (parked.firstElementChild as HTMLElement).style.top = `${-scrollFor(slug) / zoomOf()}px`;
  thingOf(slug)?.classList.add('is-away');
}
