// SKETCH. What goes on along the trail while the page is read. The trail shows
// how far that is, and is the only thing that goes with the scroll: the pencil
// draws it down to there; the EEG post has an indicator of its own (indicator.ts).
// A drawing among the words draws itself in when it comes into view, in its own
// time, and goes on moving for as long as any of it can be seen. Out of sight it
// is taken away, so that it draws itself in again for a reader who comes back.
import { DRAWS_IN, DRAWS_OUT } from './clock';
import { drawIndicator, type Indicator } from './indicator';
import { layTrail, lineOf, type Trail } from './trail';

/** A drawing comes when its top is this far down the window, in shares of its height, and goes when all of it is this far outside: a little scrolling to and fro does not start it again. */
const COMES = 0.92, GOES = 0.1;
/** Where in the window the trail has got to while the post is read, in shares of its height. At the foot of the page it has got to its end. */
const READING = 0.68;
/** It follows the scroll softly, so that the clicks of a wheel do not show, s; but goes no faster than this, px a second. */
const FOLLOWS = 0.13, FASTEST = 9000;
/** Closer than this it is there, px. */
const THERE = 0.2;
/** Slower than this, px a second, the pencil begins to hover. */
const WRITES = 40;
/** The trail is drawn in pieces this high, so that only the one being walked is painted again. */
const PIECE = 480;
/** After a pause (another tab) the clock goes on from where it was: a frame counts for no more than this, s; nor for less than nothing, as a first one can that was due just before it was asked for. */
const LONGEST_FRAME = 0.25;
const SVG = 'http://www.w3.org/2000/svg';
const clamp = (n: number, low = 0, high = 1) => Math.min(high, Math.max(low, n));

/** `here`: it is in view. `drawn`: how much of it is there, 0 to 1. `alive`: seconds since it came. */
interface Stop { art: SVGSVGElement; top: number; high: number; here: boolean; drawn: number; alive: number }
interface Piece { from: number; to: number; behind: SVGPathElement; whole: string; state: 'before' | 'on' | 'after' | '' }

function start(margin: HTMLElement) {
  const book = margin.closest<HTMLElement>('.place')!, marker = margin.querySelector<SVGSVGElement>('.marker'), needle = book.querySelector<SVGGElement>('[data-needle]');
  const arts = [...book.querySelectorAll<SVGSVGElement>('[data-stop]')];
  let trail: Trail | undefined, indicator: Indicator | undefined, stops: Stop[] = [], pieces: Piece[] = [];
  let zoom = 1, head = 0, last = 0, frame = 0, clock = 0;
  /** How far down the trail it has got, and how fast that goes. */
  let at = NaN, speed = 0;
  /** For who wants no motion all is drawn from the start, and nothing goes down the trail. */
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  margin.toggleAttribute('data-still', still);
  if (!still) for (const art of arts) { art.style.setProperty('--p', '0'); art.style.setProperty('--alive', '1'); }

  /** From a rect's px to the page's own, which `html { zoom }` makes larger. */
  function measure() {
    zoom = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--zoom')) || 1;
    const from = book.querySelector('.plate, .twig'), base = margin.parentElement!.getBoundingClientRect(), wide = margin.offsetWidth > 0, before = new Map(stops.map((stop) => [stop.art, stop]));
    head = from ? (from.getBoundingClientRect().bottom - base.top) / zoom + 14 : 300;
    margin.style.top = `${head}px`;
    stops = arts.filter((art) => art.getBoundingClientRect().height > 0).map((art) => { const box = art.getBoundingClientRect(); return { here: false, drawn: 0, alive: 0, ...before.get(art), art, top: (box.top - base.top) / zoom - head, high: box.height / zoom }; });
    if (wide) lay(); else trail = indicator = undefined;
  }

  function lay() {
    trail = layTrail(margin.offsetWidth, margin.offsetHeight);
    const indicated = margin.querySelector<HTMLElement>('[data-indicator]');
    if (indicated) {
      const marginBox = margin.getBoundingClientRect();
      const plateBox = book.querySelector('.plate, .twig')?.getBoundingClientRect();
      const portrait = plateBox
        ? { x: (plateBox.left + plateBox.width / 2 - marginBox.left) / zoom, y: (plateBox.bottom - marginBox.top) / zoom }
        : { x: margin.offsetWidth / 2, y: -13 };
      indicator = drawIndicator(indicated, { wide: margin.offsetWidth, high: trail.long, portrait, drawings: [] }, still);
      return;
    }
    const art = margin.querySelector<SVGSVGElement>('.trail')!;
    art.setAttribute('height', String(trail.long)); art.replaceChildren();
    const path = (cls: string, d: string) => { const line = document.createElementNS(SVG, 'path'); line.setAttribute('class', cls); line.setAttribute('d', d); art.append(line); return line; };
    pieces = [];
    for (let from = 0; from < trail.long; from += PIECE) { const to = Math.min(trail.long, from + PIECE), whole = lineOf(trail, from, to); pieces.push({ from, to, whole, behind: path('drawn', ''), state: '' }); }
  }

  /** The window's upper edge on the trail, its height, and how far down the trail the reader is. */
  function reader() {
    const over = Math.max(1, document.documentElement.getBoundingClientRect().height - innerHeight), scrolled = clamp(scrollY / over), top = -margin.parentElement!.getBoundingClientRect().top / zoom - head, high = innerHeight / zoom;
    if (!trail) return { top, high, line: 0 };
    // The share of the window it is at moves over to where the trail's end will be.
    const atFoot = clamp((trail.long - (top + (over * (1 - scrolled)) / zoom)) / high);
    return { top, high, line: Math.min(trail.long, top + high * (READING + (atFoot - READING) * scrolled)) };
  }

  /** Who comes, who goes and how far they are with it. Whether anything still moves. */
  function draw(dt: number, top: number, high: number): boolean {
    let moving = false;
    for (const stop of stops) {
      const above = (stop.top - top) / high, foot = above + stop.high / high;
      stop.here = stop.here ? above < 1 + GOES && foot > -GOES : above < COMES && foot > 0;
      const drawn = clamp(stop.drawn + (stop.here ? dt / DRAWS_IN : -dt / DRAWS_OUT));
      if (drawn !== stop.drawn) stop.art.style.setProperty('--p', (stop.drawn = drawn).toFixed(4));
      if (drawn > 0) { stop.alive += dt; stop.art.style.setProperty('--go', stop.alive.toFixed(3)); } else stop.alive = 0;
      moving ||= stop.here || drawn > 0;
    }
    return moving;
  }

  function walk(dt: number, line: number, top: number) {
    if (!trail) return;
    if (Number.isNaN(at)) at = still ? line : 0;
    const left = line - at, moved = still || Math.abs(left) < THERE ? left : clamp(left * (1 - Math.exp(-dt / FOLLOWS)), -FASTEST * dt, FASTEST * dt);
    at = clamp(at + moved, 0, trail.long); speed = dt > 0 ? moved / dt : 0;
    indicator?.step(dt, at, top);
    if (!marker) return;
    const y = at, x = trail.at(y), going = clamp(Math.abs(speed) / WRITES);
    for (const piece of pieces) {
      const state = y >= piece.to ? 'after' : y <= piece.from ? 'before' : 'on';
      if (state === piece.state && (state !== 'on' || moved === 0)) continue;
      piece.state = state; piece.behind.setAttribute('d', state === 'after' ? piece.whole : state === 'before' ? '' : lineOf(trail, piece.from, y));
    }
    marker.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${(6 * Math.sin(y / 11) + 5 * (1 - going) * Math.sin(clock * 1.7)).toFixed(1)}deg)`;
  }

  function step(now: number) {
    const dt = clamp((now - last) / 1000, 0, LONGEST_FRAME), { top, high, line } = reader();
    last = now; frame = 0; clock += dt;
    const moving = !still && draw(dt, top, high);
    walk(dt, line, top);
    // It settles as they come near, and is never quite at rest.
    if (trail && needle) { const left = trail.long - (Number.isNaN(at) ? 0 : at); needle.style.setProperty('transform', `rotate(${(70 * Math.sin(left / 190) * Math.min(1, left / 260) + (still ? 0 : 4 * Math.sin(clock * 1.3))).toFixed(1)}deg)`); }
    if (!still && (moving || trail)) frame = requestAnimationFrame(step);
  }
  const wake = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(step); } };
  new ResizeObserver(() => { measure(); wake(); }).observe(book);
  addEventListener('scroll', wake, { passive: true });
}

const margin = document.querySelector<HTMLElement>('[data-trail-margin]');
if (margin) start(margin);
