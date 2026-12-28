// What goes on in a post while it is read. The indicator in its free margin
// (margin/) shows how far that is, and is the only thing that goes with the
// scroll. A drawing among the words (drawings/) draws itself in when it comes
// into view, in its own time, and goes on moving for as long as any of it can
// be seen. Out of sight it is taken away, so that it draws itself in again for
// a reader who comes back. Nothing begins before the page lies still.
import { clamp } from '../forest/world/math';
import { DRAWS_IN, DRAWS_OUT } from './drawings/clock';
import { needleAt } from './margin/compass';
import type { DrawIndicator, Indicator } from './margin/indicator';
import { drawNeurons } from './margin/neurons';
import { drawPencilLine } from './margin/pencil-line';

const INDICATORS: Record<string, DrawIndicator> = { neurons: drawNeurons, pencil: drawPencilLine };

/** A drawing comes when its top is this far down the window, in shares of its height, and goes when all of it is this far outside: a little scrolling to and fro does not start it again. */
const COMES = 0.92, GOES = 0.1;
/** Where in the window the indicator has got to while the post is read, in shares of its height. At the foot of the page it has got to its end. */
const READING = 0.68;
/** It follows the scroll softly, so that the clicks of a wheel do not show, s; but goes no faster than this, px a second. */
const FOLLOWS = 0.13, FASTEST = 9000;
/** Closer than this it is there, px. */
const THERE = 0.2;
/** From the foot of the portrait to where the indicator begins, px. */
const BELOW_PORTRAIT = 14;
/** After a pause (another tab) the clock goes on from where it was: a frame counts for no more than this, s; nor for less than nothing, as a first one can that was due just before it was asked for. */
const LONGEST_FRAME = 0.25;

const root = document.documentElement;
const number = (el: Element, name: string, otherwise = 1) => parseFloat(getComputedStyle(el).getPropertyValue(name)) || otherwise;
/** The camera is on its way (trip/trip.ts), or a page is turning (book/turn.ts). */
const isMoving = () => 'trip' in root.dataset || 'turning' in root.dataset;

/** `here`: it is in view. `drawn`: how much of it is there, 0 to 1. `alive`: seconds since it came. */
interface Watched { drawing: SVGSVGElement; top: number; high: number; here: boolean; drawn: number; alive: number }

/** Begins with the page `page`; what it returns ends it, with everything left as it is. */
function read(page: HTMLElement): () => void {
  const margin = page.querySelector<HTMLElement>('[data-reading-margin]'), slot = margin?.querySelector<HTMLElement>('[data-indicator]') ?? null;
  const portrait = page.querySelector('[data-portrait]'), needle = page.querySelector<SVGGElement>('[data-needle]');
  const drawings = [...page.querySelectorAll<SVGSVGElement>('[data-post-drawing]')];
  /** For who wants no motion all is drawn from the start, and nothing goes down the margin. */
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let indicator: Indicator | null = null, watched: Watched[] = [];
  /** Where the indicator begins, down the page, and how long it is; how many times larger than its own units it is drawn. CSS px. */
  let head = 0, long = 0, larger = 1;
  let zoom = 1, last = 0, frame = 0, clock = 0;
  /** How far down it has got. One who comes back to the middle of a post finds it there. */
  let at = NaN;
  if (!still) for (const drawing of drawings) { drawing.style.setProperty('--p', '0'); drawing.style.setProperty('--alive', '1'); }

  /** From a rect's px to the page's own, which `html { zoom }` makes larger. */
  function measure() {
    zoom = number(root, '--zoom');
    const base = page.getBoundingClientRect(), before = new Map(watched.map((one) => [one.drawing, one]));
    watched = drawings.map((drawing) => { const box = drawing.getBoundingClientRect(); return { here: false, drawn: 0, alive: 0, ...before.get(drawing), drawing, top: (box.top - base.top) / zoom, high: box.height / zoom }; });
    indicator = null; long = 0;
    if (!margin || !slot || !portrait || !margin.offsetWidth) return;
    const box = portrait.getBoundingClientRect();
    head = (box.bottom - base.top) / zoom + BELOW_PORTRAIT;
    margin.style.top = `${head}px`;
    larger = number(margin, '--drawings');
    long = margin.offsetHeight;
    const wide = margin.offsetWidth, left = margin.getBoundingClientRect().left;
    Object.assign(slot.style, { width: `${wide / larger}px`, height: `${long / larger}px`, transform: larger === 1 ? '' : `scale(${larger})` });
    slot.style.setProperty('--line', `${1 / zoom / larger}px`);
    slot.replaceChildren();
    indicator = INDICATORS[slot.dataset.indicator!](slot, { wide: wide / larger, high: long / larger, portrait: { x: (box.left + box.width / 2 - left) / zoom / larger, y: -BELOW_PORTRAIT / larger } }, still);
  }

  /** The window's upper edge on the page, its height, and how far down the indicator the reader is. */
  function reader() {
    const over = Math.max(1, root.getBoundingClientRect().height - innerHeight), scrolled = clamp(scrollY / over, 0, 1), top = -page.getBoundingClientRect().top / zoom, high = innerHeight / zoom;
    // The share of the window it is at moves over to where its end will be.
    const end = head + long, atFoot = clamp((end - (top + (over * (1 - scrolled)) / zoom)) / high, 0, 1);
    return { top, high, line: Math.min(long, top - head + high * (READING + (atFoot - READING) * scrolled)) };
  }

  /** Which drawings come, which go and how far they are with it. Whether any still moves. */
  function draw(dt: number, top: number, high: number): boolean {
    let moving = false;
    for (const one of watched) {
      const above = (one.top - top) / high, foot = above + one.high / high;
      one.here = one.here ? above < 1 + GOES && foot > -GOES : above < COMES && foot > 0;
      const drawn = clamp(one.drawn + (one.here ? dt / DRAWS_IN : -dt / DRAWS_OUT), 0, 1);
      if (drawn !== one.drawn) one.drawing.style.setProperty('--p', (one.drawn = drawn).toFixed(4));
      if (drawn > 0) { one.alive += dt; one.drawing.style.setProperty('--go', one.alive.toFixed(3)); } else one.alive = 0;
      moving ||= one.here || drawn > 0;
    }
    return moving;
  }

  function follow(dt: number, line: number) {
    if (!indicator) return;
    if (Number.isNaN(at)) at = still || scrollY > 0 ? line : 0;
    const left = line - at;
    at = clamp(at + (still || Math.abs(left) < THERE ? left : clamp(left * (1 - Math.exp(-dt / FOLLOWS)), -FASTEST * dt, FASTEST * dt)), 0, long);
    indicator.step(dt, at / larger);
    needle?.style.setProperty('transform', `rotate(${needleAt((long - at) / larger, clock, still).toFixed(1)}deg)`);
  }

  function step(now: number) {
    const dt = clamp((now - last) / 1000, 0, LONGEST_FRAME);
    last = now; frame = 0;
    if (isMoving()) { frame = requestAnimationFrame(step); return; }
    clock += dt;
    const { top, high, line } = reader(), moving = !still && draw(dt, top, high);
    follow(dt, line);
    if (!still && (moving || indicator)) frame = requestAnimationFrame(step);
  }
  const wake = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(step); } };
  const resized = new ResizeObserver(() => { measure(); wake(); });
  resized.observe(page);
  addEventListener('scroll', wake, { passive: true });
  return () => { cancelAnimationFrame(frame); resized.disconnect(); removeEventListener('scroll', wake); };
}

let end: (() => void) | null = null;
function begin() {
  end?.();
  const page = document.querySelector<HTMLElement>('body > main [data-right-page]');
  end = page?.querySelector('[data-reading-margin], [data-post-drawing]') ? read(page) : null;
}
document.addEventListener('astro:before-swap', () => { end?.(); end = null; });
document.addEventListener('astro:after-swap', begin);
begin();
