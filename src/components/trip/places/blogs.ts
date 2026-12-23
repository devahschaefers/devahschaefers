// The book: the camera goes down to the foot of the nearest trunk on the right,
// where the book is, and the book comes up to meet it (book/flight.ts) and lies
// open in front of it. The page is that open book, and the same trunk close by.

import { smoothstep } from '../../forest/world/math';
import { navigate } from 'astro:transitions/client';
import { fly, wayTransform } from '../../book/flight';
import type { BookOnGround } from '../../book/ground';
import { layPlates, paintAhead } from '../../book/plates';
import { endTurn, turnPage } from '../../book/turn';
import { poseAt, type Camera, type Depth, type Point } from '../camera';
import { frame, isTravelling, transformOf, type Plane } from '../planes';
import type { TripPlace } from '../places';

const BLOGS_PAGE = '/blogs';
/** So many times nearer to the trunk. */
const TARGET = { depth: 'clearing', zoom: 8 } as const;
/** The page's trunk goes into the ground this far above the foot of the window, CSS px (book/scenery.ts). */
const TRUNK_FOOT = 34;
/** A trunk of the forest is drawn this wide in its own units, foot and top aside; the page's trunk is this wide, CSS px. */
const TRUNK_WIDE = 54;
const PAGE_TRUNK_WIDE = 140;

const still = window.matchMedia('(prefers-reduced-motion: reduce)');
const placeIn = (root: Element) => root.querySelector<HTMLElement>(':scope > main [data-book-place]');
const isSaving = () => !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

// ── In the clearing ────────────────────────────────────────────────────────

/** The nearest live trunk on the right, screen px: where its middle is at the foot of the window, and how wide it is. */
function nearestTrunk(W: number, H: number) {
  const trunks = [...document.querySelectorAll<SVGGElement>('[data-forest-trunks] > g')].map((g) => g.transform.baseVal.consolidate()!.matrix).filter(({ e }) => e > W / 2);
  const { a, c, d, e, f } = trunks.sort((p, q) => p.e - q.e)[0] ?? { a: 0.5, c: 0, d: 1, e: W * 0.9, f: H };
  return { x: e + (c * (H - f)) / d, wide: a * TRUNK_WIDE };
}

const smallBook = () => document.querySelector<SVGGElement>('[data-forest-belongings] [data-book]');
/** Where the small book is. A phone's clearing has none: there it comes from the foot of the trunk. */
function bookOnGround(): BookOnGround {
  const told = smallBook()?.dataset.book;
  if (told) return JSON.parse(told) as BookOnGround;
  const { W, H } = frame(), { x, wide } = nearestTrunk(W, H), spot = { x: x - wide * 2, y: H };
  return { scale: 0.7, leaning: spot, faceDown: spot };
}
/** Whether it lay on its face when the visitor set off. */
let lay = true;

// ── The page ───────────────────────────────────────────────────────────────

const styleOf = (place: Element, name: string) => parseFloat(getComputedStyle(place).getPropertyValue(name));

/** Where the page's trunk goes into the ground, screen px. */
function trunkFoot(page: HTMLElement | null, { W, H, zoom }: ReturnType<typeof frame>): Point {
  const anchor = page?.querySelector('[data-stand="trunk"]')?.getBoundingClientRect();
  // A phone's page may be longer than the window: its trunk is then out of sight, and the camera goes where it would be.
  if (anchor && anchor.top <= H + 1) return [anchor.left, anchor.top - TRUNK_FOOT * zoom];
  const [inFromSide] = page ? [styleOf(page, '--trunk-in')] : [W >= 2128 && H >= 1286 ? 104 : W >= 1024 ? 78 : 40];
  return [W - inFromSide * zoom, H - TRUNK_FOOT * zoom];
}

/** A drawing of the page hung on a point of the window at `anchor`, standing at `depth`: at the page it lies as it is. `own`: how much larger the clearing's has it, for the trunk that is in both. */
function closeBy(depth: Depth, anchor: Point, zoom: number, own = 1) {
  return (camera: Camera) => {
    const there = poseAt({ ...camera, u: 1 }, depth), now = poseAt(camera, depth), larger = now.scale / there.scale;
    const at = (axis: 0 | 1) => larger * (anchor[axis] - there.shift[axis]) + now.shift[axis] - anchor[axis];
    return transformOf(larger * own ** (1 - camera.u), at(0) / zoom, at(1) / zoom);
  };
}

function planes(root: Element, zoom: number): Omit<Plane, 'place'>[] {
  const place = placeIn(root), found: Omit<Plane, 'place'>[] = [];
  if (!place) return found;
  const { W, H } = frame(), own = (nearestTrunk(W, H).wide * TARGET.zoom) / (PAGE_TRUNK_WIDE * zoom);
  layPlates(place, zoom);
  for (const stand of place.querySelectorAll<HTMLElement>('[data-stand]')) {
    const { left, top } = stand.getBoundingClientRect(), { stand: name, depth } = stand.dataset;
    found.push({ el: stand, strength: name!, transform: closeBy(depth as Depth, [left, top], zoom, name === 'trunk' ? own : 1) });
  }
  for (const el of place.querySelectorAll('[data-drawn]')) found.push({ el, strength: 'openBook', transform: null });
  for (const el of place.querySelectorAll('[data-words], [data-words-too]')) found.push({ el, strength: 'pageWords', transform: null });
  found.push({ el: place.querySelector('[data-way]')!, strength: null, transform: wayTransform });
  fly(place, { zoom, ground: bookOnGround(), lies: lay, home: document.documentElement.dataset.trip !== blogs.name });
  return found;
}

// ── Its pages ──────────────────────────────────────────────────────────────

const isPost = (path: string) => /^\/blogs\/[^/]+\/?$/.test(path);
const postIsOpen = () => blogs.holds(location.pathname) && isPost(location.pathname);
/** Which entry of the history (the router counts them) is the list this post was opened from. */
let listEntry: number | null = null;
const entryNow = () => (history.state as { index?: number } | null)?.index ?? null;

/** Back to the list: Back, if that is where the post came from, so that the way home stays short. */
function toList() {
  const entry = entryNow();
  if (listEntry !== null && entry !== null && listEntry < entry) history.go(listEntry - entry);
  else navigate(BLOGS_PAGE);
}
function onClick(event: MouseEvent) {
  if (!postIsOpen() || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = (event.target as Element).closest('a');
  if (!link || link.origin !== location.origin || link.pathname.replace(/\/$/, '') !== BLOGS_PAGE) return;
  event.preventDefault();
  toList();
}
// Before the router, which takes every click on a link for a new page.
document.addEventListener('click', onClick, { capture: true });

let fetched: Promise<Element | null> | null = null;
const fetchPlace = async () => {
  const page = await fetch(BLOGS_PAGE).then((answer) => (answer.ok ? answer.text() : '')).catch(() => '');
  return new DOMParser().parseFromString(page, 'text/html').querySelector('[data-book-place]');
};

export const blogs: TripPlace = {
  name: 'blogs',
  holds: (path) => /^\/blogs(\/|$)/.test(path),
  target: TARGET,
  strength: {
    far: (u) => 1 - 0.52 * smoothstep(0.25, 1, u),
    mid: (u) => 1 - 0.75 * smoothstep(0.2, 1, u),
    farTree: (u) => 1 - smoothstep(0.1, 0.4, u),
    /** the live trees stay until the one that is on the page is there in their stead */
    clearing: (u) => 1 - smoothstep(0.32, 0.56, u),
    trunk: (u) => smoothstep(0.2, 0.38, u),
    young: (u) => smoothstep(0.32, 0.66, u),
    ground: (u) => smoothstep(0.34, 0.64, u),
    fern: (u) => smoothstep(0.5, 0.85, u),
    /** the grass before the book, on the page */
    grassHere: (u) => smoothstep(0.5, 0.85, u),
    /** the page's drawing takes the place of the book that has just come up, and then there are words on it */
    openBook: (u) => smoothstep(0.93, 0.985, u),
    pageWords: (u) => smoothstep(0.93, 1, u),
  },
  seesClearing: false,
  page: placeIn,
  aim(page) {
    const size = frame(), { x } = nearestTrunk(size.W, size.H);
    return { from: [x, size.H], to: trunkFoot(page, size) };
  },
  planes,
  prepare() {
    const here = placeIn(document.body);
    if (still.matches || (!here && isSaving())) return;
    paintAhead(frame().zoom, () => here ?? (fetched ??= fetchPlace()), () => !isTravelling());
  },
  heading(event) {
    endTurn();
    if (isPost(event.to.pathname)) {
      const entry = entryNow(), fromList = event.direction === 'forward' && event.from.pathname.replace(/\/$/, '') === BLOGS_PAGE;
      listEntry = !fromList || entry === null ? null : event.navigationType === 'traverse' ? entry - 1 : entry;
    }
    if (!isTravelling() && blogs.holds(event.to.pathname)) lay = smallBook()?.querySelector<SVGGElement>('[data-belonging]')?.dataset.pose !== 'leaning';
  },
  leave() { lay = true; },
  turn(event) {
    const opens = isPost(event.to.pathname);
    return still.matches || opens === isPost(event.from.pathname) ? null : turnPage(opens ? 'over' : 'back');
  },
  escape() {
    if (!postIsOpen()) return false;
    toList();
    return true;
  },
};
