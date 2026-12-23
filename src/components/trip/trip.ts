// The trip between the clearing and the Work tree: following the Work board
// (or Home, Back, Forward, Esc) walks there instead of changing the page.
//
// The router still changes the page underneath: this module sets off when a
// navigation begins, lets the swap happen while the camera is moving, keeps
// what was on the old page in the picture until the camera has left it
// behind, and hands over to the new page at rest. Everything on the way is a
// function of where the camera is (camera.ts), so a trip can be turned round
// at any moment: the next leg starts from the place and the speed of the last.
//
// The picture moves as transforms and opacity played by the compositor
// (planes.ts); the forest's own canvases stand still until it is over.

import { navigate } from 'astro:transitions/client';
import type { TransitionBeforePreparationEvent, TransitionBeforeSwapEvent } from 'astro:transitions/client';
import { along, planLeg, STRENGTH, type Leg } from './camera';
import { aimAt, distantStand, forestPlanes, frame, pagePlanes, stretchSeen, type Aim, type Plane } from './planes';
import { whenIdle } from '../forest/present/bitmap';
import type { Place } from '../forest/present/page';
import { fetchBackdrop, openPiece, park, pickUp, putBack, scrollFor, treeHere } from './piece';
import { covers, layPlate, paintPlate, type TreePlate } from '../work/plate';

/** The way is written out as this many keyframes a second; the compositor draws the frames between. */
const KEYFRAMES_PER_SECOND = 40;
const SECOND = 1000;

const root = document.documentElement;
const still = window.matchMedia('(prefers-reduced-motion: reduce)');
/** The page that is up (not one left behind). */
const main = () => document.querySelector<HTMLElement>('body > main');
const placeOfPage = (): Place => (['work', 'blogs'].includes(main()?.dataset.place ?? '') ? 'work' : 'clearing');
const placeOfPath = (path: string): Place => (/^\/(experience|blogs)(\/|$)/.test(path) ? 'work' : 'clearing');
/** The piece whose write-up is at this address, if one is. */
const pieceAt = (path: string) => path.match(/^\/experience\/([^/]+)\/?$/)?.[1];

interface Trip {
  leg: Leg;
  /** when the leg began, on the animations' clock, ms */
  began: number;
  aim: Aim;
  /** the aim the leg set off with: a new one is taken up on the way */
  before: Aim;
  playing: Animation[];
}
let trip: Trip | null = null;
/** Where the forest is shown from when nothing moves. */
let at: Place = placeOfPage();
/** What was on the page left behind, until the camera has passed it. */
let left: HTMLElement | null = null;
/** Its styles, which the router drops with the page. */
let leftStyles: Element[] = [];

const now = () => Number(document.timeline.currentTime ?? performance.now());
const cameraNow = () => (trip ? along(trip.leg, (now() - trip.began) / SECOND) : { u: at === 'work' ? 1 : 0, speed: 0 });

/** Part way from one aim to another. */
function between(a: Aim, b: Aim, share: number): Aim {
  const mix = (p: readonly [number, number], q: readonly [number, number]) => [p[0] + (q[0] - p[0]) * share, p[1] + (q[1] - p[1]) * share] as const;
  return { from: mix(a.from, b.from), to: mix(a.to, b.to) };
}
const aimNow = (t: Trip) => between(t.before, t.aim, Math.min(1, (now() - t.began) / SECOND / t.leg.seconds));

function planesNow(zoom: number): Plane[] {
  const stand = distantStand()!, treeIsUp = !!document.querySelector('main [data-work-tree], .parked [data-work-tree]');
  return [...forestPlanes(zoom, treeIsUp), ...pagePlanes(document.body, zoom, stand), ...(left ? pagePlanes(left, zoom, stand) : [])];
}

// ── The tree's bitmaps, painted ahead ──────────────────────────────────────

const WORK_PAGE = '/experience';
let plate: TreePlate | null = null;
let painting = false;
/** The Work page's tree, fetched ahead while the visitor is in the clearing or reading a write-up. */
let fetched: Promise<Element | null> | null = null;

const fetchTree = async () => {
  const page = await fetch(WORK_PAGE).then((answer) => (answer.ok ? answer.text() : '')).catch(() => '');
  return new DOMParser().parseFromString(page, 'text/html').querySelector('[data-work-tree]');
};

/** The tree comes out of the dark at PAINTED_FROM on the way, and by SEEN_FROM it is strong enough that a missing piece would show. */
const PAINTED_FROM = 0.24;
const SEEN_FROM = 0.33;

/** How the Work page lies in the window, and what of it a trip shows: from where it is read now, or from its top if it is not up. */
function lookAhead(tree: Element | null, from: number) {
  const size = frame(), stand = distantStand()!, ruler = document.querySelector('[data-ruler-tree]')!;
  const aim = aimAt(tree ?? ruler, tree ? tree.getBoundingClientRect().top : pageTop(0), size, stand);
  return { view: { width: size.W / size.zoom, zoom: size.zoom, windowHeight: size.H }, seen: stretchSeen(aim, size, stand, from), trunk: aim.to[0] / size.zoom };
}
const isPainted = (tree: Element | null, from: number) => { const { view, seen } = lookAhead(tree, from); return covers(plate, view, seen); };

/** Lay the bitmaps over the tree, if they are of what is seen of it now. */
function coverTree(tree: Element | null) { if (tree && distantStand() && isPainted(tree, SEEN_FROM)) layPlate(plate!, tree); }

const isSaving = () => !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

/** Have the bitmaps ready for the next trip, whichever way it goes. */
function prepare() {
  if (still.matches || trip || painting) return;
  const tree = treeHere();
  if (!distantStand() || (!tree && isSaving()) || isPainted(tree, SEEN_FROM)) return;
  painting = true;
  whenIdle(async () => {
    try {
      const drawn = tree ?? (await (fetched ??= fetchTree()));
      if (drawn && !trip && (!tree || tree.isConnected)) {
        const { view, seen, trunk } = lookAhead(tree, PAINTED_FROM);
        plate = await paintPlate(drawn, trunk, view, seen);
      }
    } catch { /* the trip goes without: the drawing itself moves */ }
    painting = false;
    if (!trip && !document.hidden && treeHere() !== tree) prepare();
  });
}

/** Play (or, after the page changed under it, play on) the rest of the leg from now. */
function play(t: Trip) {
  // Everything is measured lying still.
  for (const animation of t.playing) animation.cancel();
  const { W, H, zoom } = frame(), start = now(), done = (start - t.began) / SECOND, rest = Math.max(0, t.leg.seconds - done);
  coverTree(treeHere());
  const steps = Math.max(2, Math.round(rest * KEYFRAMES_PER_SECOND));
  const cameras = Array.from({ length: steps + 1 }, (_, i) => {
    const share = Math.min(1, (done + (rest * i) / steps) / t.leg.seconds);
    return { ...between(t.before, t.aim, share), W, H, u: along(t.leg, share * t.leg.seconds).u };
  });
  t.playing = planesNow(zoom).map(({ el, strength, transform }) => {
    const keyframes: Keyframe[] = cameras.map((camera) => ({
      ...(transform && { transform: transform(camera), transformOrigin: '0 0' }),
      ...(strength && { opacity: String(+STRENGTH[strength](camera.u).toFixed(3)) }),
    }));
    const animation = el.animate(keyframes, { duration: rest * SECOND, fill: 'both', easing: 'linear' });
    // Not when the browser gets round to it: every piece on the one clock.
    animation.startTime = start;
    return animation;
  });
  t.playing[0].finished.then(() => { if (trip === t) arrive(); }, () => {});
}

function setOff(to: Place, aim: Aim) {
  const { u, speed } = cameraNow(), before = trip ? aimNow(trip) : aim, playing = trip?.playing ?? [];
  at = to;
  trip = { leg: planLeg(u, speed, to === 'work' ? 1 : 0), began: now(), aim, before, playing };
  root.dataset.trip = to;
  document.dispatchEvent(new CustomEvent('forest:depart', { detail: to }));
  play(trip);
}

function arrive() {
  const t = trip;
  // The page it was for has not come yet (a slow line): wait there for it.
  if (!t || placeOfPage() !== at) return;
  trip = null;
  dropLeft();
  rest();
  for (const animation of t.playing) animation.cancel();
  delete root.dataset.trip;
  document.dispatchEvent(new CustomEvent('forest:arrive'));
  prepare();
}

/** Nothing moves: at the Work tree the rings behind it stay where the camera left them. */
function rest() {
  const forest = document.querySelectorAll<HTMLElement>('[data-forest], [data-forest-front]');
  for (const el of forest) el.dataset.at = at;
  const rings = [...document.querySelectorAll<HTMLElement>('[data-plane="far"], [data-plane="mid"]')];
  const stand = distantStand(), ruler = document.querySelector('[data-ruler-tree]');
  if (at === 'clearing' || !stand || !ruler) { for (const el of rings) { el.style.transform = ''; el.style.opacity = ''; } return; }
  const { W, H, zoom } = frame(), camera = { ...aimAt(ruler, pageTop(0), { H, zoom }, stand), W, H, u: 1 };
  for (const { el, strength, transform } of forestPlanes(zoom, true)) {
    if (!rings.includes(el as HTMLElement)) continue;
    Object.assign((el as HTMLElement).style, { transformOrigin: '0 0', transform: transform!(camera), opacity: String(STRENGTH[strength!](1)) });
  }
}

/** Where on screen a page read down to `scrolled` begins: at the top, or below the phone's plank. */
function pageTop(scrolled: number): number {
  const trail = document.querySelector('body > [data-trail]');
  const plank = trail && getComputedStyle(trail).position !== 'fixed' ? trail.getBoundingClientRect().bottom + window.scrollY : 0;
  return plank - scrolled;
}

/** Set what is on the page aside, exactly where it is on screen, for the camera to pass. */
function setAside() {
  const aside = document.createElement('div');
  aside.className = 'left-behind';
  aside.inert = true;
  aside.ariaHidden = 'true';
  const { zoom } = frame();
  const things = [document.querySelector<HTMLElement>('body > .parked'), main(), document.querySelector<HTMLElement>('body > [data-trail]')].filter((el) => el !== null);
  const spots = things.map((el) => { const r = el.getBoundingClientRect(); return { r, fixed: getComputedStyle(el).position === 'fixed', shown: el.tagName === 'MAIN' || getComputedStyle(el).position === 'fixed' }; });
  things.forEach((el, i) => {
    const { r, fixed, shown } = spots[i];
    if (!shown) return;
    el.removeAttribute('id');
    if (!fixed) Object.assign(el.style, { position: 'absolute', margin: '0', left: `${r.left / zoom}px`, top: `${r.top / zoom}px`, width: `${r.width / zoom}px`, height: `${r.height / zoom}px` });
    aside.append(el);
  });
  return aside;
}

function dropLeft() {
  left?.remove();
  left = null;
  for (const el of leftStyles) el.remove();
  leftStyles = [];
}

/** The page's own styles go with it when the router swaps, but what is left behind still needs them. */
function keepStyles(newHead: HTMLElement): (() => Element[]) {
  const has = (head: ParentNode, el: Element) => el instanceof HTMLLinkElement
    ? [...head.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].some((other) => other.href === el.href)
    : [...head.querySelectorAll('style')].some((other) => other.textContent === el.textContent);
  const gone = [...document.head.querySelectorAll('link[rel="stylesheet"], style')].filter((el) => !has(newHead, el));
  for (const el of gone) newHead.append(el.cloneNode(true));
  return () => [...document.head.querySelectorAll('link[rel="stylesheet"], style')].filter((el) => has({ querySelectorAll: () => gone } as unknown as ParentNode, el));
}

// ── With the router ───────────────────────────────────────────────────────

/** What a change of page is, when it is no trip: a piece picked up, or put back. */
let turning: { way: 'open' | 'close'; slug: string; scrolls: boolean } | null = null;
/** Which entry of the history (the router counts them) is the tree this write-up was opened from. */
let treeEntry: number | null = null;
const entryNow = () => (history.state as { index?: number } | null)?.index ?? null;

function onDeparture(event: TransitionBeforePreparationEvent) {
  const opens = pieceAt(event.to.pathname), closes = openPiece();
  // Picked up while the camera is still moving: it is there now.
  if (trip && opens) { at = placeOfPage(); arrive(); }
  const from = trip ? at : placeOfPage(), to = placeOfPath(event.to.pathname), stand = distantStand();
  turning = null;
  if (opens && opens !== closes) {
    // Going Forward the history is there already; following a link it is not.
    const entry = entryNow(), fromTree = event.direction === 'forward' && document.querySelector('body > main [data-work-tree]');
    treeEntry = !fromTree || entry === null ? null : event.navigationType === 'traverse' ? entry - 1 : entry;
  }
  if (from === to && !trip) {
    if (to === 'work' && (opens || closes) && opens !== closes) turning = { way: opens ? 'open' : 'close', slug: opens ?? closes!, scrolls: event.navigationType !== 'traverse' };
    return;
  }
  if (still.matches || !stand || opens || (closes && !trip && !treeHere())) return;
  const { H, zoom } = frame(), tree = treeHere() ?? left?.querySelector('[data-work-tree]');
  let aim: Aim;
  if (to === 'work' && !tree) {
    const read = event.navigationType === 'traverse' ? Number(history.state?.scrollY) || 0 : 0;
    aim = aimAt(document.querySelector('[data-ruler-tree]')!, pageTop(read), { H, zoom }, stand);
  } else if (trip || !tree) aim = trip!.aim;
  else aim = aimAt(tree, tree.getBoundingClientRect().top, { H, zoom }, stand);
  if (closes) tree?.querySelector('.is-away')?.classList.remove('is-away');
  setOff(to, aim);
}

let stylesLeft: (() => Element[]) | null = null;
/** The router puts the write-up up, or takes it down: the tree goes behind it, or the sheet is held in front. */
function turnPage(event: TransitionBeforeSwapEvent, { way }: { way: 'open' | 'close' }) {
  const swap = event.swap;
  event.swap = () => {
    const tree = treeHere();
    if (way === 'open') {
      coverTree(tree);
      const parked = tree && park(tree, tree.getBoundingClientRect().top);
      swap();
      if (parked) document.body.prepend(parked);
    } else {
      stylesLeft = keepStyles(event.newDocument.head);
      document.querySelector('body > .parked')?.remove();
      document.querySelector('body > [data-trail]')?.remove();
      left = setAside();
      left.classList.add('left-behind--in-front');
      swap();
      document.body.append(left);
      leftStyles = stylesLeft();
    }
  };
}

function onSwap(event: TransitionBeforeSwapEvent) {
  if (turning) { turnPage(event, turning); return; }
  if (!trip) return;
  const swap = event.swap;
  event.swap = () => {
    // Only the page just left goes on; what an earlier leg left behind is on the new page again.
    dropLeft();
    stylesLeft = keepStyles(event.newDocument.head);
    const aside = setAside();
    // The new page comes up as the camera nears it, not by its own entrance.
    event.newDocument.documentElement.dataset.trip = at;
    swap();
    document.body.prepend(aside);
    left = aside;
    leftStyles = stylesLeft();
  };
}

function onSwapped() {
  if (turning) {
    const { way, slug, scrolls } = turning;
    turning = null;
    if (way === 'open') pickUp();
    else {
      if (scrolls) window.scrollTo({ top: scrollFor(slug), behavior: 'instant' });
      coverTree(treeHere());
      putBack(slug, left);
      left = null;
    }
    return;
  }
  if (!trip) {
    // A page change without a trip (reduced motion, a write-up opened from its address).
    if (placeOfPage() !== at) {
      at = placeOfPage();
      document.dispatchEvent(new CustomEvent('forest:depart', { detail: at }));
      rest();
      document.dispatchEvent(new CustomEvent('forest:arrive'));
    }
    return;
  }
  if (placeOfPage() !== at) return;
  const tree = treeHere(), stand = distantStand();
  // Now that the page is here, head for exactly where its trunk is.
  if (tree && stand) {
    const { H, zoom } = frame(), aim = aimAt(tree, tree.getBoundingClientRect().top, { H, zoom }, stand);
    trip.before = aim; trip.aim = aim;
  }
  play(trip);
}

/**
 * While the camera moves, the browser's own picture-to-picture transition
 * must not run: it would hold a photograph of the old page over the trip.
 * The router's swap is then simply done at once.
 */
const photograph = document.startViewTransition?.bind(document);
if (photograph) {
  document.startViewTransition = ((update: ViewTransitionUpdateCallback) => {
    if (!trip && !turning) return photograph(update);
    const done = Promise.resolve().then(() => (typeof update === 'function' ? update() : undefined)).then(() => undefined);
    return { updateCallbackDone: done, ready: done, finished: done, skipTransition() {}, types: new Set() };
  }) as typeof document.startViewTransition;
}

function onKey(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented || event.repeat) return;
  if (openPiece()) close();
  else if (at === 'work' && placeOfPath(location.pathname) === 'work') navigate('/');
}

/** Puts the piece back: Back, if that is where it came from, so that the way home stays short. */
function close() {
  const entry = entryNow();
  if (treeEntry !== null && entry !== null && treeEntry < entry) history.go(treeEntry - entry);
  else navigate(WORK_PAGE);
}

/** With a write-up open, a link to Work puts it back, and so does a click beside the sheet. */
function onClick(event: MouseEvent) {
  if (!openPiece() || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const on = event.target as Element, link = on.closest('a');
  if (link ? link.pathname.replace(/\/$/, '') !== WORK_PAGE || link.origin !== location.origin : on.closest('[data-sheet], [data-trail], button') || !on.closest('main, body')) return;
  // Someone marking text who ends beside the sheet is not done with it.
  if (!link && !window.getSelection()?.isCollapsed) return;
  event.preventDefault();
  close();
}

/** A write-up opened from its address gets its tree once everything else is there. */
function fillBackdrop() {
  if (openPiece() && !treeHere() && !isSaving()) whenIdle(() => { void fetchBackdrop((fetched ??= fetchTree())).then(prepare); });
}

document.addEventListener('astro:before-preparation', onDeparture);
document.addEventListener('astro:before-swap', onSwap);
document.addEventListener('astro:after-swap', onSwapped);
document.addEventListener('keydown', onKey);
// Before the router, which takes every click on a link for a new page.
document.addEventListener('click', onClick, { capture: true });
document.addEventListener('astro:page-load', fillBackdrop);
document.addEventListener('forest:drawn', () => { if (!trip) rest(); prepare(); });
document.addEventListener('scrollend', prepare);
window.addEventListener('resize', () => {
  if (trip) return;
  // The bitmaps behind an open write-up were of the window as it was.
  for (const el of document.querySelectorAll('.parked .has-plate')) el.classList.remove('has-plate');
  rest();
});
rest();
