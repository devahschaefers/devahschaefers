// What was on a page the visitor has just left, kept in the picture exactly
// where it was: while the camera passes it, or while it is put away. The
// router has already taken it off the page, and its styles with it. There can
// be more than one, if they changed their mind on the way.

import { frame, isNailedUp } from './planes';

let left: HTMLElement[] = [];
let leftStyles: Element[] = [];

/** The pages left behind that are still in the picture, the last one first. */
export const leftBehind = () => left;

export function dropLeft() {
  for (const el of left) el.remove();
  left = [];
  for (const el of leftStyles) el.remove();
  leftStyles = [];
}

/** Of those left behind, only the ones that are not `place` (as in <main data-place>): that one is on the new page again. */
export function dropLeftOf(place: string) {
  left = left.filter((el) => {
    const isStill = el.querySelector<HTMLElement>(':scope > main')?.dataset.place !== place;
    if (!isStill) el.remove();
    return isStill;
  });
}

/** Let go of the last one without taking it off the page: someone else does, when they are done with it. */
export function handOver(): HTMLElement | null {
  return left.shift() ?? null;
}

/** Take what is on the page now out of the router's hands. To be called right before the swap; what it returns, right after. */
export function setAside(newDocument: Document, inFront = false): () => void {
  const styles = keepStyles(newDocument.head), aside = holdPage();
  aside.classList.toggle('left-behind--in-front', inFront);
  return () => {
    if (inFront) document.body.append(aside);
    else document.body.prepend(...left, aside);
    left = [aside, ...left];
    leftStyles = styles();
  };
}

function holdPage(): HTMLElement {
  const aside = document.createElement('div');
  aside.className = 'left-behind';
  aside.inert = true;
  aside.ariaHidden = 'true';
  const { zoom } = frame();
  const things = ['body > .parked', 'body > main', 'body > [data-trail]'].map((which) => document.querySelector<HTMLElement>(which)).filter((el) => el !== null);
  const spots = things.map((el) => { const r = el.getBoundingClientRect(), fixed = getComputedStyle(el).position === 'fixed'; return { r, fixed, shown: el.tagName === 'MAIN' || !('trail' in el.dataset) || isNailedUp(el) }; });
  // What keeps to the window while the page scrolls does so no more once the page is held.
  const kept = [...document.querySelectorAll<HTMLElement>('body > main [data-stays-in-window]')].map((el) => ({ el, top: (el.getBoundingClientRect().top - el.parentElement!.getBoundingClientRect().top) / zoom, wide: el.getBoundingClientRect().width / zoom, high: el.getBoundingClientRect().height / zoom }));
  for (const { el, top, wide, high } of kept) Object.assign(el.style, { position: 'absolute', top: `${top}px`, width: `${wide}px`, height: `${high}px` });
  things.forEach((el, i) => {
    const { r, fixed, shown } = spots[i];
    // The phone's plank is part of every page, and stays.
    if (!shown) return;
    el.removeAttribute('id');
    if (!fixed) Object.assign(el.style, { position: 'absolute', margin: '0', left: `${r.left / zoom}px`, top: `${r.top / zoom}px`, width: `${r.width / zoom}px`, height: `${r.height / zoom}px` });
    aside.append(el);
  });
  return aside;
}

/** The page's own styles go with it when the router swaps, but what is left behind still needs them. Returns which they are, once swapped. */
function keepStyles(newHead: HTMLElement): () => Element[] {
  const has = (els: readonly Element[], el: Element) => els.some((other) => el instanceof HTMLLinkElement
    ? other instanceof HTMLLinkElement && other.href === el.href
    : !(other instanceof HTMLLinkElement) && other.textContent === el.textContent);
  const sheetsOf = (head: HTMLElement) => [...head.querySelectorAll('link[rel="stylesheet"], style')];
  const coming = sheetsOf(newHead), gone = sheetsOf(document.head).filter((el) => !has(coming, el));
  for (const el of gone) newHead.append(el.cloneNode(true));
  return () => sheetsOf(document.head).filter((el) => has(gone, el));
}
