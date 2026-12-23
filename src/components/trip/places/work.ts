// The Work tree: where the camera ends up standing at the trunk that the
// clearing shows from afar. Its page is that trunk, WORK_ZOOM times nearer,
// so a trip ends on the very tree it set out for. A write-up is a page there
// too, read standing in front of the tree (piece.ts).
//
// While the camera moves, the tree's wood and the things on it are bitmaps,
// painted ahead (components/work/plate.ts).

import { navigate } from 'astro:transitions/client';
import type { TransitionBeforePreparationEvent, TransitionBeforeSwapEvent } from 'astro:transitions/client';
import { whenIdle } from '../../forest/present/bitmap';
import { smoothstep } from '../../forest/world/math';
import { WORK_ZOOM } from '../../forest/world/work-tree';
import { ABOVE_PAGE, planWork, type PlanKind } from '../../work/plan';
import { covers, layPlate, paintPlate, type Stretch, type TreePlate } from '../../work/plate';
import { handOver, setAside } from '../aside';
import { onTheWayTo, poseAt, type Aim, type Camera, type Point } from '../camera';
import { fetchBackdrop, openPiece, park, pickUp, putBack, scrollFor, treeHere } from '../piece';
import { frame, isTravelling, pageTop, transformOf, type Frame, type Plane } from '../planes';
import type { TripPlace, Turn } from '../places';

const WORK_PAGE = '/experience';
const TREE = ':scope > main [data-work-tree], :scope > .parked [data-work-tree]';
const TARGET = { depth: 'tree', zoom: WORK_ZOOM } as const;
const still = window.matchMedia('(prefers-reduced-motion: reduce)');

/** The piece whose write-up is at this address, if one is. */
const pieceAt = (path: string) => path.match(/^\/experience\/([^/]+)\/?$/)?.[1];

// ── Where the tree is ──────────────────────────────────────────────────────

/** The Work tree as the clearing shows it (the forest tells: paint/svg/wood.ts). */
interface Stand { x: number; footY: number; scale: number; kind: PlanKind }

function distantStand(): Stand | null {
  const el = document.querySelector<SVGElement>('[data-wood="work"] [data-stand]');
  return el ? JSON.parse(el.dataset.stand!) : null;
}

/** Where the trunk's centre line is on screen. */
const trunkX = (tree: Element) => tree.querySelector('[data-trunk]')!.getBoundingClientRect().left;
/** Its ruler (Layout.astro), whose trunk stands where the page's will. */
const ruler = () => document.querySelector('[data-ruler-tree]')!;

/** `top`: where on screen the page begins. The point headed for is what is in the middle of the window once there. */
function aimAt(tree: Element, top: number, { H, zoom }: Frame, stand: Stand): Aim {
  const to: Point = [trunkX(tree), H / 2], onPage = (H / 2 - top) / zoom;
  return { from: [stand.x, stand.footY - (planWork(stand.kind).footY - onPage) * stand.scale], to };
}

/** A point of the page is a point of the tree in the clearing, seen from where the camera is. */
function treeTransform(tree: HTMLElement, zoom: number, stand: Stand) {
  const rect = tree.getBoundingClientRect(), trunk = trunkX(tree);
  const home: Point = [stand.x + ((rect.left - trunk) / zoom) * stand.scale, stand.footY - planWork(stand.kind).footY * stand.scale];
  return (camera: Camera) => {
    const { scale, shift } = poseAt(camera, 'tree');
    return transformOf(scale / WORK_ZOOM, (home[0] * scale + shift[0] - rect.left) / zoom, (home[1] * scale + shift[1] - rect.top) / zoom);
  };
}

function planes(root: Element, zoom: number): Omit<Plane, 'place'>[] {
  const found: Omit<Plane, 'place'>[] = [], stand = distantStand();
  const main = root.querySelector<HTMLElement>(':scope > main'), parked = root.querySelector(':scope > .parked'), tree = root.querySelector<HTMLElement>(TREE);
  // A write-up that is open is put down as the camera sets off.
  if (main?.dataset.openPiece) found.push({ el: main, strength: 'sheet', transform: null });
  if (parked) found.push({ el: parked, strength: 'parked', transform: null });
  if (tree && stand) {
    found.push({ el: tree, strength: null, transform: treeTransform(tree, zoom, stand) });
    for (const layer of tree.querySelectorAll<HTMLElement>('[data-layer]')) found.push({ el: layer, strength: layer.dataset.layer!, transform: null });
  }
  return found;
}

// ── The tree's bitmaps, painted ahead ──────────────────────────────────────

/** Room round what is seen, in window heights, so that a short scroll needs no new bitmaps. */
const SLACK = 0.12;
/** The tree comes out of the dark at PAINTED_FROM on the way, and by SEEN_FROM it is strong enough that a missing piece would show. */
const PAINTED_FROM = 0.24;
const SEEN_FROM = 0.33;

let plate: TreePlate | null = null;
let painting = false;
/** The Work page's tree, fetched ahead while the visitor is in the clearing or reading a write-up. */
let fetched: Promise<Element | null> | null = null;

const fetchTree = async () => {
  const page = await fetch(WORK_PAGE).then((answer) => (answer.ok ? answer.text() : '')).catch(() => '');
  return new DOMParser().parseFromString(page, 'text/html').querySelector('[data-work-tree]');
};
const isSaving = () => !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

/**
 * How much of the Work page is in the window on the way, from `u` on: from
 * the height at its top edge to the one at its bottom, in the page's own px.
 */
function stretchSeen(aim: Aim, { W, H, zoom }: Frame, stand: Stand, u: number): Stretch {
  const { footY, height } = planWork(stand.kind), seen: Stretch = { top: Infinity, bottom: -Infinity };
  for (const at of [u, (u + 1) / 2, 1]) {
    const { scale, shift } = poseAt(onTheWayTo(TARGET, aim, at, { W, H }), 'tree');
    const onPage = (screenY: number) => footY - (stand.footY - (screenY - shift[1]) / scale) / stand.scale;
    seen.top = Math.min(seen.top, onPage(0)); seen.bottom = Math.max(seen.bottom, onPage(H));
  }
  const slack = (SLACK * H) / zoom;
  return { top: Math.max(-ABOVE_PAGE, seen.top - slack), bottom: Math.min(height, seen.bottom + slack) };
}

/** How the Work page lies in the window, and what of it a trip shows: from where it is read now, or from its top if it is not up. */
function lookAhead(tree: Element | null, from: number) {
  const size = frame(), stand = distantStand()!, aim = aimAt(tree ?? ruler(), tree ? tree.getBoundingClientRect().top : pageTop(0), size, stand);
  return { view: { width: size.W / size.zoom, zoom: size.zoom, windowHeight: size.H }, seen: stretchSeen(aim, size, stand, from), trunk: aim.to[0] / size.zoom };
}
const isPainted = (tree: Element | null, from: number) => { const { view, seen } = lookAhead(tree, from); return covers(plate, view, seen); };

/** Lay the bitmaps over the tree, if they are of what is seen of it now. */
function coverTree(tree = treeHere()) { if (tree && distantStand() && isPainted(tree, SEEN_FROM)) layPlate(plate!, tree); }

/** Have the bitmaps ready for the next trip, whichever way it goes. */
function prepare() {
  if (still.matches || isTravelling() || painting) return;
  const tree = treeHere();
  if (!distantStand() || (!tree && isSaving()) || isPainted(tree, SEEN_FROM)) return;
  painting = true;
  whenIdle(async () => {
    try {
      const drawn = tree ?? (await (fetched ??= fetchTree()));
      if (drawn && !isTravelling() && (!tree || tree.isConnected)) {
        const { view, seen, trunk } = lookAhead(tree, PAINTED_FROM);
        plate = await paintPlate(drawn, trunk, view, seen);
      }
    } catch { /* the trip goes without: the drawing itself moves */ }
    painting = false;
    if (!isTravelling() && !document.hidden && treeHere() !== tree) prepare();
  });
}

// ── A piece picked up, or put back ─────────────────────────────────────────

/** Which entry of the history (the router counts them) is the tree this write-up was opened from. */
let treeEntry: number | null = null;
const entryNow = () => (history.state as { index?: number } | null)?.index ?? null;

function heading(event: TransitionBeforePreparationEvent) {
  const opens = pieceAt(event.to.pathname);
  if (!opens || opens === openPiece()) return;
  // Going Forward the history is there already; following a link it is not.
  const entry = entryNow(), fromTree = event.direction === 'forward' && document.querySelector('body > main [data-work-tree]');
  treeEntry = !fromTree || entry === null ? null : event.navigationType === 'traverse' ? entry - 1 : entry;
}

/** The router puts a write-up up, or takes it down: the tree goes behind it, or the sheet is held in front. */
function turn(event: TransitionBeforePreparationEvent): Turn | null {
  const opens = pieceAt(event.to.pathname), closes = openPiece();
  if (opens === closes) return null;
  return opens ? opening : closing(closes!, event.navigationType !== 'traverse');
}

const opening: Turn = {
  swap(event: TransitionBeforeSwapEvent) {
    const swap = event.swap;
    event.swap = () => {
      const tree = treeHere();
      coverTree();
      const parked = tree && park(tree, tree.getBoundingClientRect().top);
      swap();
      if (parked) document.body.prepend(parked);
    };
  },
  swapped: pickUp,
};

/** `scrolls`: the page comes up at its top, not where the history left it. */
const closing = (slug: string, scrolls: boolean): Turn => ({
  swap(event) {
    const swap = event.swap;
    event.swap = () => {
      document.querySelector('body > .parked')?.remove();
      document.querySelector('body > [data-trail]')?.remove();
      const hold = setAside(event.newDocument, true);
      swap();
      hold();
    };
  },
  swapped() {
    if (scrolls) window.scrollTo({ top: scrollFor(slug), behavior: 'instant' });
    coverTree();
    putBack(slug, handOver());
  },
});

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

/** The bitmaps behind an open write-up were of the window as it was. */
function onResize() {
  if (!isTravelling()) for (const el of document.querySelectorAll('.parked .has-plate')) el.classList.remove('has-plate');
}

// Before the router, which takes every click on a link for a new page.
document.addEventListener('click', onClick, { capture: true });
document.addEventListener('astro:page-load', fillBackdrop);
window.addEventListener('resize', onResize);

// ── The place ──────────────────────────────────────────────────────────────

export const work: TripPlace = {
  name: 'work',
  holds: (path) => /^\/experience(\/|$)/.test(path),
  target: TARGET,
  strength: {
    far: (u) => 1 - 0.52 * smoothstep(0.25, 1, u),
    mid: (u) => 1 - 0.75 * smoothstep(0.2, 1, u),
    /** the tree seen from afar gives way to the one you can read, whose own things come out of the dark as you near them */
    farTree: (u) => 1 - smoothstep(0.4, 0.6, u),
    wood: (u) => smoothstep(0.2, 0.42, u),
    things: (u) => smoothstep(0.42, 0.8, u),
    names: (u) => smoothstep(0.62, 0.96, u),
    /** an open write-up, and the tree dimmed behind it (.parked in global.css) */
    sheet: (u) => smoothstep(0.93, 1, u),
    parked: (u) => 1 - 0.7 * smoothstep(0.93, 1, u),
  },
  seesClearing: false,
  standsFor: 'farTree',
  page: (root) => root.querySelector<HTMLElement>(TREE),
  aim(tree, scrolled) {
    const stand = distantStand();
    return stand && aimAt(tree ?? ruler(), tree ? tree.getBoundingClientRect().top : pageTop(scrolled), frame(), stand);
  },
  planes,
  isInside: (path) => !!pieceAt(path),
  prepare,
  beforeMoving: coverTree,
  leave: (tree) => { if (openPiece()) tree?.querySelector('.is-away')?.classList.remove('is-away'); },
  heading,
  turn,
  escape() {
    if (!openPiece()) return false;
    close();
    return true;
  },
};
