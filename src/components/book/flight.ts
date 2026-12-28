// The book on its way between the clearing and the reader: picked up from
// where it leans or lies, turned over and opened as it comes nearer; and,
// going home, closed part of the way, turned and set down on its face. One
// movement either way, and a function of where the camera is (`u`, 0 in the
// clearing and 1 at the page), so it can be turned round at any moment. The
// last of the way down is the clearing's own (settling.ts): from the moment
// the covers touch the grass, its small book is shown instead.
//
// Drawn on one canvas that is only in the picture during a trip. Its number of
// pixels never changes: a book that is far off is drawn finer, a near one
// coarser, and either costs the same.

import { clamp, smoothstep } from '../forest/world/math';
import { poseAt, type Camera } from '../trip/camera';
import { isTravelling } from '../trip/planes';
import { between, drawLarge, FLAT_ON, heldAs, mix, mixHalf, opened, type BookInks, type LargeBook, type Reach } from './large';
import { PAGE_HEIGHT, PAGE_WIDTH } from './open-book';
import { between as posedBetween, leaning, type Pose } from './poses';
import { BOOK } from './shape';
import { add, seen, times } from './space';
import { settling, TOUCHES } from './settling';
import type { BookOnGround, Spot } from './ground';
import { bring } from './life';

/** The canvas, px. */
const CANVAS = { width: 1800, height: 1400 } as const;
/** Air round the book on it, px of the screen. */
const AIR = 6;

/** The covers touch the grass here on the way, and up here the book is held as it is read. */
const TOUCHES_AT = 0.06;
const HELD_FROM = 0.9;
/** It opens over this part of being turned to the reader. */
const OPENS = [0.12, 0.96] as const;
/** Going home, from here on nothing of the page is before the book any more, and the clearing comes up behind it. */
const BEFORE_ALL_FROM = 0.5;
/** On the way it is lifted by this share of the window's height. */
const LIFT = 0.05;
/** Turned back before it was ever read, it is held to lie down instead of lean within this time, ms. */
const CHANGES_MIND_MS = 420;
/** The board of the large book is a little wider than that of the small one. */
const SMALLER = BOOK.width / PAGE_WIDTH;

const touching = settling(TOUCHES);
/** How far it has settled when the camera is at `u`, from touching the grass to lying still. The camera comes to rest as the cube of the time left. */
export const settledAt = (u: number) => (u >= TOUCHES_AT ? null : 1 - (1 - TOUCHES) * Math.cbrt(Math.max(0, u) / TOUCHES_AT));

/** Of a page longer than the window this much more than is seen of it is drawn, above and below, in the book's units: its boards are then out of sight, as they are on the page. */
const PAST_WINDOW = 4;

/** How the open book of the page lies on screen; as long as what the window shows of it. */
function heldOnPage(book: HTMLElement): LargeBook {
  const rect = book.querySelector('[data-right-page] > [data-drawn]')!.getBoundingClientRect(), size = rect.width / PAGE_WIDTH, past = PAST_WINDOW * size;
  const top = Math.max(rect.top, -past), foot = Math.min(rect.bottom, window.innerHeight + past);
  return { left: opened(1), right: opened(1), turn: FLAT_ON, at: [rect.left, (top + foot) / 2], size, high: (foot - top) / size, asRead: 1, nearness: 0 };
}

interface Flight {
  canvas: HTMLCanvasElement;
  /** where the camera is now */
  camera: () => Camera | null;
  page: LargeBook;
  ground: BookOnGround;
  inks: BookInks;
  zoom: number;
  /** 0 it leans there, 1 it lies; and since when it has been changing from the one to the other */
  lies: number;
  changed: number;
}
let flight: Flight | null = null;

/** The way the small book is held where it leaves the ground, part leaning and part lying. */
function heldSmall({ ground, lies }: Flight): Pose & { spot: Spot } {
  const spot = { x: mix(ground.leaning.x, ground.faceDown.x, lies), y: mix(ground.leaning.y, ground.faceDown.y, lies) };
  return { ...(lies <= 0 ? leaning : lies >= 1 ? touching : posedBetween(leaning, touching, lies)), spot };
}

function bookAt(f: Flight, camera: Camera): LargeBook {
  const { page, ground } = f, { u } = camera, from = heldSmall(f), small = heldAs(from), { scale, shift } = poseAt(camera, 'clearing');
  const picked = Math.sin((Math.PI / 2) * clamp((u - TOUCHES_AT) / (HELD_FROM - TOUCHES_AT), 0, 1)), opens = smoothstep(OPENS[0], OPENS[1], picked);
  const [mx, my] = seen(add(from.foot, times(from.up, BOOK.height / 2)));
  const at = [(from.spot.x + mx * ground.scale) * scale + shift[0], (from.spot.y + my * ground.scale) * scale + shift[1]] as const;
  return {
    left: mixHalf(small.left, page.left, opens), right: mixHalf(small.right, page.right, opens),
    turn: between(small.turn, page.turn, smoothstep(0, 1, picked) * 0.5 + picked * 0.5),
    at: [mix(at[0], page.at[0], picked), mix(at[1], page.at[1], picked) - LIFT * camera.H * Math.sin(Math.PI * picked)],
    size: Math.exp(mix(Math.log(ground.scale * SMALLER * scale), Math.log(page.size), picked)),
    high: mix(PAGE_HEIGHT, page.high, opens),
    asRead: opens,
    // Up close as it is held, and from straight above once it lies open.
    nearness: Math.sin(Math.PI * picked),
  };
}

function draw(f: Flight, camera: Camera) {
  const { canvas, zoom, inks } = f, ctx = canvas.getContext('2d')!, settled = f.lies >= 1 ? settledAt(camera.u) : null;
  bring(settled);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, CANVAS.width, CANVAS.height);
  if (settled !== null) return;
  const book = bookAt(f, camera), whole = drawLarge(null, book, 1, inks);
  // Only what of it is in the window.
  const [left, top, right, bottom]: Reach = [Math.max(whole[0], 0) - AIR, Math.max(whole[1], 0) - AIR, Math.min(whole[2], camera.W) + AIR, Math.min(whole[3], camera.H) + AIR];
  if (right <= left || bottom <= top) return;
  const fine = Math.min(window.devicePixelRatio || 1, CANVAS.width / (right - left), CANVAS.height / (bottom - top));
  ctx.setTransform(fine, 0, 0, fine, -left * fine, -top * fine);
  drawLarge(ctx, book, 1, inks);
  canvas.style.transform = `translate(${left / zoom}px, ${top / zoom}px) scale(${1 / (fine * zoom)})`;
}

let goesHome = false;
function frame(now: number) {
  const f = flight;
  if (!f) return;
  if (!isTravelling() || !f.canvas.isConnected) { land(); return; }
  if (goesHome && f.lies < 1) {
    f.changed ||= now;
    f.lies = smoothstep(0, 1, (now - f.changed) / CHANGES_MIND_MS);
  }
  const camera = f.camera();
  f.canvas.hidden = !camera?.u;
  if (!camera?.u) {
    // The camera has yet to come near, or has left: it leans or lies in the clearing, a part of that.
    bring(undefined);
    requestAnimationFrame(frame);
    return;
  }
  if (goesHome && camera.u < BEFORE_ALL_FROM && f.canvas.parentElement !== document.body) document.body.append(f.canvas);
  draw(f, camera);
  requestAnimationFrame(frame);
}

function inksOf(book: HTMLElement): BookInks {
  const style = getComputedStyle(book), read = (name: string) => style.getPropertyValue(name).trim();
  return { ink: read('--forest-ink') || read('--color-text-muted'), night: read('--color-bg'), paper: getComputedStyle(document.documentElement).getPropertyValue('--paper').trim(), under: read('--under'), pageRead: read('--paper'), board: read('--board'), ribbon: read('--ribbon'), violet: read('--color-pop') };
}

/**
 * The book is in the air from now on, or still is: called whenever the trip is
 * played anew, with everything lying still. `place`: the Blogs page, up or left
 * behind; `lies`: how the small book was in the clearing.
 */
export function fly(place: HTMLElement, { zoom, camera, ground, lies, home }: { zoom: number; camera: () => Camera | null; ground: BookOnGround; lies: boolean; home: boolean }) {
  const book = place.querySelector<HTMLElement>('[data-open-book]')!, isNew = !flight;
  goesHome = home;
  let canvas = flight?.canvas;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.className = 'flying';
    canvas.hidden = true;
    canvas.width = CANVAS.width; canvas.height = CANVAS.height;
  }
  if (canvas.nextElementSibling !== book) book.before(canvas);
  flight = { canvas, camera, page: heldOnPage(book), ground, inks: inksOf(book), zoom, lies: flight?.lies ?? Number(lies), changed: 0 };
  if (isNew) requestAnimationFrame(frame);
}

/** The trip is over: the page's own drawing, or the clearing's, is there. */
export function land() {
  if (!flight) return;
  flight.canvas.remove();
  flight = null;
  bring(undefined);
}
