// Classes: the backpack on its trunk, near enough to look in. In the clearing
// it hangs small on a tree at the right; on its page the same drawing is some
// ten times larger. On the last of the way there the bag is opened and the
// notebook taken out of it (components/classes/opening.ts), and put back
// first thing on leaving.
//
// While the camera moves, all of it is bitmaps (components/classes/plates.ts).

import { applied, backSeen, backTurned, bookThere, carried, contentsUp, coverTurned, flapOpen, flapShut, onHinge, outsideSeen, rimInFront, STILL, then, type Affine, type Mouth, type ShutBook } from '../../classes/opening';
import { keyOf, layBag, paintBag, type BagPlates, type Sight, type Stand } from '../../classes/plates';
import { BAG_BOX, HINGE_Y } from '../../classes/backpack';
import { whenIdle } from '../../forest/present/bitmap';
import { clamp, smoothstep } from '../../forest/world/math';
import { poseAt, type Camera } from '../camera';
import { frame, isTravelling, pageTop, type Plane } from '../planes';
import type { TripPlace } from '../places';

const PAGE = '/classes';
const MAIN = ':scope > main[data-place="classes"]';
const still = window.matchMedia('(prefers-reduced-motion: reduce)');

// ── Where the bag hangs ────────────────────────────────────────────────────

/** In the clearing (the forest tells: paint/svg/belongings.ts). */
function distantStand(): Stand | null {
  const el = document.querySelector<SVGElement>('[data-belonging="backpack"]');
  return el?.dataset.stand ? JSON.parse(el.dataset.stand) : null;
}

/** On the page, or, before that is there and read down to `scrolled`, where its ruler (Layout.astro) says it will. */
function nearStand(main: Element | null, scrolled: number): Stand {
  const bag = main?.querySelector('[data-bag]')?.getBoundingClientRect();
  if (bag) { const unit = bag.width / BAG_BOX.width; return { x: bag.left - BAG_BOX.left * unit, y: bag.top - BAG_BOX.top * unit, unit }; }
  const ruler = document.querySelector('[data-ruler-bag]')!, peg = ruler.firstElementChild!.getBoundingClientRect();
  const scrolls = getComputedStyle(ruler).getPropertyValue('--bag-scrolls').trim() === '1';
  return { x: peg.left, y: peg.top + (scrolls ? pageTop(scrolled) : 0), unit: peg.width / 100 };
}

/** The bag stands among the live trees; how many times nearer it comes depends on the window. */
const target = { depth: 'clearing' as const, zoom: 10 };

// ── What moves ─────────────────────────────────────────────────────────────

/** The trees at the side stand well behind the bag: they grow by this power of what it does. */
const SIDE_GROWS = 0.4;
/** What is in the bag stands this much deeper in it under the flap, in its units. */
const SUNK = 235;
/** The mouth of the bag (backpack.ts), in its units: how wide, and how high up the notebook is clear of it. */
const MOUTH = { width: 384, clear: 262 };
/** The part of a long page that is taken for the notebook reaches this far past the window's foot, in window heights. */
const BEYOND = 0.12;
/** ...and is at least this long, also when little of its foot is left in the window. */
const SHORTEST = 0.5;

/** The CSS transform that takes an element from where it rests, its corner at `corner` (screen px), through `map`. */
function cssOf(map: Affine, corner: readonly [number, number], zoom: number): string {
  const [x, y] = applied(map, corner), [a, b, c, d] = map;
  return `matrix(${a.toFixed(5)},${b.toFixed(5)},${c.toFixed(5)},${d.toFixed(5)},${((x - corner[0]) / zoom).toFixed(3)},${((y - corner[1]) / zoom).toFixed(3)})`;
}

function planes(root: Element, zoom: number): Omit<Plane, 'place'>[] {
  const main = root.querySelector<HTMLElement>(MAIN), far = distantStand();
  if (!main || !far) return [];
  const near = nearStand(main, 0), { H } = frame(), found: Omit<Plane, 'place'>[] = [];
  /** A point of the page is a point by the tree in the clearing, seen from where the camera is. */
  const seen = (camera: Camera): Affine => {
    const { scale, shift } = poseAt(camera, 'clearing'), size = (scale * far.unit) / near.unit;
    return [size, 0, 0, size, far.x * scale + shift[0] - near.x * size, far.y * scale + shift[1] - near.y * size];
  };
  const part = (name: string) => main.querySelector<HTMLElement>(`[data-bag-part="${name}"]`);
  const add = (el: Element | null, strength: string | null, map: ((camera: Camera) => Affine) | null) => {
    if (!el) return;
    const { left, top } = map ? el.getBoundingClientRect() : { left: 0, top: 0 };
    found.push({ el, strength, transform: map && ((camera) => cssOf(map(camera), [left, top], zoom)) });
  };
  /** The bitmaps of a part, each strongest at its own size. */
  const levels = (el: Element | null) => { for (const canvas of el?.querySelectorAll<HTMLElement>(':scope > [data-level]') ?? []) if (canvas.dataset.level) add(canvas, canvas.dataset.level, null); };

  add(part('trunk'), 'trunk', seen);
  levels(part('trunk'));
  add(part('side'), 'side', (camera) => { const size = seen(camera)[0] ** SIDE_GROWS; return [size, 0, 0, size, 0, (H / 2) * (1 - size)]; });
  add(part('limb'), 'limb', seen);

  // The bag, shut and in one piece until it is near; then in the pieces that open.
  const isPainted = part('far')!.classList.contains('has-plate'), hinge = near.y + HINGE_Y * near.unit;
  add(part('far'), null, seen);
  levels(part('far'));
  add(main.querySelector('[data-bag]'), isPainted ? 'bag' : 'bagAlone', null);
  const moves: Record<string, (u: number) => Affine> = {
    back: () => STILL, front: () => STILL,
    contents: (u) => contentsUp(u, SUNK * near.unit),
    'flap-closed': (u) => flapShut(u, hinge), 'flap-open': (u) => flapOpen(u, hinge),
  };
  for (const piece of main.querySelectorAll<HTMLElement>('[data-bag-piece]')) {
    add(piece, null, (camera) => then(moves[piece.dataset.bagPiece!](camera.u), seen(camera)));
    levels(piece);
  }

  // The notebook: what is shut is its right-hand page, or as much of its one long page as is in the window.
  const book = main.querySelector<HTMLElement>('[data-notebook]')!, whole = book.getBoundingClientRect(), right = book.querySelector('[data-leaf="right"]')!.getBoundingClientRect();
  const isSpread = right.left > whole.left + whole.width / 4;
  const from = isSpread ? 0 : clamp(-whole.top, 0, Math.max(0, whole.height - H * SHORTEST)), to = isSpread ? whole.height : Math.min(whole.height, Math.max(from + H * SHORTEST, H * (1 + BEYOND) - whole.top));
  const left = isSpread ? right.left : whole.left, width = whole.right - left;
  const shut: ShutBook = { left, middle: left + width / 2, foot: whole.top + to, width, height: to - from };
  const mouth: Mouth = { x: near.x, y: near.y + MOUTH.clear * near.unit, width: MOUTH.width * near.unit };
  book.style.setProperty('--shut-from', `${from / zoom}px`);
  book.style.setProperty('--shut-to', `${(whole.height - to) / zoom}px`);
  add(book, 'notebook', (camera) => then(carried(camera.u, shut, mouth), seen(camera)));
  found[found.length - 1].isCovered = true;
  /** The cover, or what is on its back, turning on the wire. */
  const turning = (el: Element, side: 'outside' | 'back', turned: typeof coverTurned) => {
    const corner = el.getBoundingClientRect(), hinge = { x: (left - corner.left) / zoom, y: (whole.top + (from + to) / 2 - corner.top) / zoom, width: width / zoom };
    found.push({ el, strength: side + (isSpread ? '' : 'OnePage'), transform: (camera) => onHinge(hinge, turned(camera.u, isSpread)) });
  };
  turning(book.querySelector('[data-cover]')!, 'outside', coverTurned);
  turning(book.querySelector(isSpread ? '[data-leaf="left"]' : '[data-cover-inside]')!, 'back', backTurned);
  add(part('rim'), 'rim', seen);
  levels(part('rim'));
  return found;
}

// ── The bitmaps, painted ahead ─────────────────────────────────────────────

let plates: BagPlates | null = null;
let painting = false;
/** The Classes page, fetched ahead while the visitor is elsewhere. */
let fetched: Promise<Element | null> | null = null;

const fetchPage = async () => {
  const page = await fetch(PAGE).then((answer) => (answer.ok ? answer.text() : '')).catch(() => '');
  return new DOMParser().parseFromString(page, 'text/html').querySelector('[data-bag-place]');
};
const isSaving = () => !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
/** The place that is up, or left behind and still in the picture. */
const placeHere = () => document.querySelector('body > main [data-bag-place], body > .left-behind [data-bag-place]');

function sightNow(): Sight | null {
  const far = distantStand(), { W, H, zoom } = frame();
  if (!far) return null;
  const near = nearStand(document.querySelector(`body > main[data-place="classes"]`), 0);
  return { W, H, zoom, near, nearer: near.unit / far.unit };
}

function cover() {
  const page = placeHere(), sight = plates && page && sightNow();
  if (sight && plates!.key === keyOf(sight)) layBag(plates!, page!);
}

function prepare() {
  if (still.matches || painting || isTravelling()) return;
  const sight = sightNow(), page = placeHere();
  if (!sight || plates?.key === keyOf(sight) || (!page && isSaving())) return;
  painting = true;
  whenIdle(async () => {
    let isStale = false;
    try {
      const drawn = page ?? (await (fetched ??= fetchPage())), small = document.querySelector('[data-belonging="backpack"] > g')?.innerHTML;
      if (drawn && small) {
        const painted = await paintBag(drawn, small, sight, () => !isTravelling() && keyOf(sight) === keyOf(sightNow() ?? sight));
        if (painted) plates = painted;
        else isStale = true;
      }
    } catch { /* the trip goes without: the drawings themselves move */ }
    painting = false;
    // The window changed; after a trip the trip itself asks again.
    if (isStale && !isTravelling()) prepare();
  });
}

/** Without bitmaps the bag's front is drawn a second time, to go before the notebook. */
function fillRim(page: Element) {
  const rim = page.querySelector('[data-bag-part="rim"]')!;
  if (!rim.childElementCount) rim.append(page.querySelector('[data-bag-piece="front"] > svg')!.cloneNode(true));
}

// ── The place ──────────────────────────────────────────────────────────────

/** From one bitmap to the next: the nearer one comes over the other, which goes once it is covered. */
const comes = (from: number, to: number) => (u: number) => smoothstep(from, to, u);
const between = (from: number, to: number, gone: number) => (u: number) => (u < gone ? smoothstep(from, to, u) : 0);
const until = (gone: number) => (u: number) => (u < gone ? 1 : 0);

export const classes: TripPlace = {
  name: 'classes',
  holds: (path) => /^\/classes(\/|$)/.test(path),
  target,
  // Time to see the notebook opened.
  pace: { there: 1.34, home: 1.12 },
  strength: {
    far: (u) => 1 - 0.52 * smoothstep(0.25, 1, u),
    mid: (u) => 1 - 0.75 * smoothstep(0.2, 1, u),
    farTree: (u) => 1 - smoothstep(0.2, 0.42, u),
    clearing: (u) => 1 - smoothstep(0.2, 0.4, u),
    small: between(0.03, 0.1, 0.36),
    shut: between(0.24, 0.35, 0.62),
    bag: comes(0.5, 0.6),
    bagAlone: comes(0.03, 0.14),
    opening: until(0.93),
    open: comes(0.82, 0.92),
    trunk: comes(0.18, 0.36),
    trunkFar: until(0.86),
    trunkNear: comes(0.7, 0.84),
    side: comes(0.8, 0.99),
    limb: comes(0.62, 0.92),
    notebook: bookThere,
    outside: outsideSeen(true),
    outsideOnePage: outsideSeen(false),
    back: backSeen(true),
    backOnePage: backSeen(false),
    rim: rimInFront,
  },
  // The bag hangs on its own tree from the first.
  strengthFromAnother: { trunk: comes(0.03, 0.1) },
  seesClearing: false,
  standsFor: 'clearing',
  page: (root) => root.querySelector<HTMLElement>(MAIN),
  aim(main, scrolled) {
    const far = distantStand();
    if (!far) return null;
    const near = nearStand(main, scrolled);
    target.zoom = near.unit / far.unit;
    return { from: [far.x, far.y], to: [near.x, near.y] };
  },
  planes,
  prepare,
  beforeMoving() {
    const page = placeHere();
    if (!page) return;
    cover();
    fillRim(page);
  },
};
