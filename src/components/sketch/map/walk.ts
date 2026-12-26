// SKETCH. What goes on along the trail while the page is read. Scrolling only
// says where the reader is. A drawing they get to draws itself in, in its own
// time, goes on moving for as long as it is there, and draws itself out again
// when they leave it. The pencil goes on to the stop they are at and waits
// there; where the trail is a nerve (nerve.ts), a signal shoots down to it and
// is what sets the drawing off.
import { DRAWS_IN, DRAWS_OUT } from './clock';
import { growNerve, type Nerve } from './nerve';
import { MARGIN, layTrail, lineOf, sides, type Trail } from './trail';

/** Where in the window a drawing comes (its top) and goes (its middle, on the way out at the top), in shares of its height; and how far back it has to go to undo that. Under the text, on a phone, it leaves a gap there, so it goes later. */
const COMES = 0.8, GOES = { beside: 0.13, under: 0.02 }, BACK = 0.05;
/** Where in the window the walk is, at the head of the page and at its foot: a stop above this line is walked to. */
const READING = { first: 0.56, last: 0.8 };
/** Between two stops further apart than this it rests on the way, px. */
const REST = 190;
/** Before the first stop it waits this far down, clear of the picture at the trail's head, px. */
const SETS_OUT = 40;
/** The pencil's pace, px a second; it slows down over the last px (a second's way is this many times what is left). Further behind than `FAR` it hurries, by this much for each px. */
const WALK = 78, SLOWS = 3.2, FAR = 150, HURRY = 1.6;
/** It takes about this long to get going, s. */
const STARTS = 0.16;
/** Closer than this it is there, px. */
const THERE = 0.4;
/** The trail is drawn in pieces this high, so that only the one being walked is painted again. */
const PIECE = 480;
/** Drawings keep this far from each other, px. */
const APART = 16;
/** A nerve's branch comes to a drawing this share of the way down it. */
const BRANCH = 0.45;
/** After a pause (another tab) the clock goes on from where it was: a frame counts for no more than this, s. */
const LONGEST_FRAME = 0.25;
/** The pencil leans to the right, and left of the margin's middle, where the drawings are on its right, this much the other way, degrees; it turns within so many px of the middle. */
const LEFT = -70, TURNS = 30;
const lean = (x: number) => LEFT * clamp((MARGIN / 2 + TURNS - x) / (2 * TURNS));
/** The side of a drawing that is towards the trail, by where it lies: px from the margin's left. */
const DRAWINGS = { outside: 50, inside: 114 };
/** A drawing starts when the signal is this close to its branch's end, px: the branch leaves the nerve above it. */
const TOLD_EARLY = 11;
const SVG = 'http://www.w3.org/2000/svg';
const clamp = (n: number, low = 0, high = 1) => Math.min(high, Math.max(low, n));

/** `near`: the reader has got down to it. `here`: they are at it. `drawn`: how much of it is there, 0 to 1. `alive`: seconds since it came. */
interface Stop { art: SVGSVGElement; top: number; high: number; outside: boolean; near: boolean; here: boolean; drawn: number; alive: number }
interface Piece { from: number; to: number; behind: SVGPathElement; whole: string; state: 'before' | 'on' | 'after' | '' }

function start(margin: HTMLElement) {
  const book = margin.closest<HTMLElement>('.place')!, marker = margin.querySelector<SVGSVGElement>('.marker'), needle = book.querySelector<SVGGElement>('[data-needle]');
  const arts = [...book.querySelectorAll<SVGSVGElement>('[data-stop]')], kinds = [...margin.querySelectorAll<HTMLTemplateElement>('template')];
  let trail: Trail | undefined, nerve: Nerve | undefined, stops: Stop[] = [], rests: number[] = [], pieces: Piece[] = [], trees: { y: number; tree: Element }[] = [];
  let zoom = 1, head = 0, last = 0, frame = 0, clock = 0;
  /** The pencil: how far down the trail, and how fast (up it is below 0). */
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
    arts.forEach((art) => art.style.removeProperty('margin-top'));
    stops = arts.filter((art) => art.getBoundingClientRect().height > 0).map((art) => { const box = art.getBoundingClientRect(); return { near: false, here: false, drawn: 0, alive: 0, ...before.get(art), art, top: (box.top - base.top) / zoom - head, high: box.height / zoom, outside: true }; });
    // Where two would touch, the lower one gives way.
    if (wide) stops.forEach((stop, i) => { const above = stops[i - 1], short = above ? above.top + above.high + APART - stop.top : 0; if (short > 0) { stop.top += short; stop.art.style.marginTop = `${short}px`; } });
    sides(stops).forEach((outside, i) => { stops[i].outside = outside; stops[i].art.classList.toggle('outside', outside); });
    if (wide) lay(); else trail = nerve = undefined;
  }

  function lay() {
    trail = layTrail(stops, margin.offsetHeight);
    const art = margin.querySelector<SVGSVGElement>('.trail')!;
    art.setAttribute('height', String(trail.long)); art.replaceChildren();
    const path = (cls: string, d: string) => { const line = document.createElementNS(SVG, 'path'); line.setAttribute('class', cls); line.setAttribute('d', d); art.append(line); return line; };
    pieces = [];
    if (!marker) {
      const edge = (outside: boolean) => (outside ? DRAWINGS.outside : DRAWINGS.inside);
      nerve = growNerve(art, trail, stops.map(({ top, high, outside }) => ({ y: top + high * BRANCH, edge: edge(outside) })), [...book.querySelectorAll('[data-knob]')], still, nerve?.reached());
    } else for (let from = 0; from < trail.long; from += PIECE) { const to = Math.min(trail.long, from + PIECE), whole = lineOf(trail, from, to); pieces.push({ from, to, whole, behind: path('drawn', ''), state: '' }); }
    // Cells are wider than firs: one to a bend.
    trees = trail.trees.filter((_, i) => marker || i % 2).map(({ x, y, kind, size }) => { const tree = kinds[kind].content.firstElementChild!.cloneNode(true) as SVGElement; tree.setAttribute('style', `left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;--size:${size.toFixed(2)}`); return { y, tree }; });
    margin.querySelector('.trees')!.replaceChildren(...trees.map(({ tree }) => tree));
    // At each stop they wait by the middle of the drawing.
    rests = [SETS_OUT];
    for (const y of [...stops.map(({ top, high }) => top + high * 0.6), trail.long]) {
      const from = rests.at(-1)!, parts = Math.max(1, Math.round((y - from) / REST));
      for (let part = 1; part <= parts; part++) rests.push(from + ((y - from) * part) / parts);
    }
  }

  /** Browsers differ in whether scrollHeight is in the zoomed px that scrollY is in. */
  const pageScale = () => document.documentElement.getBoundingClientRect().height / Math.max(1, document.documentElement.offsetHeight);
  /** The window's upper edge on the trail, and where on it the pencil should be waiting. */
  function reader() {
    const over = document.documentElement.scrollHeight * pageScale() - innerHeight, scrolled = clamp(scrollY / Math.max(1, over)), top = -margin.parentElement!.getBoundingClientRect().top / zoom - head, high = innerHeight / zoom;
    const line = top + high * (READING.first + (READING.last - READING.first) * scrolled), atFoot = !!trail && trail.long < top + high * COMES;
    return { top, high, rest: trail ? (atFoot ? trail.long : rests.findLast((y) => y <= line) ?? SETS_OUT) : 0, atFoot };
  }

  /** Who comes, who goes and how far they are with it. Whether anything still moves. */
  function draw(dt: number, top: number, high: number): boolean {
    const goes = trail ? GOES.beside : GOES.under;
    let moving = false;
    for (const stop of stops) {
      const share = (stop.top - top) / high, middle = share + stop.high / 2 / high, back = stop.near ? BACK : 0;
      // A nerve's signal has to get to it first.
      const told = !nerve || nerve.reached() >= stop.top + stop.high * BRANCH - TOLD_EARLY;
      stop.near = share < COMES + back;
      stop.here = stop.near && told && middle > goes + (stop.here ? 0 : BACK);
      const drawn = clamp(stop.drawn + (stop.here ? dt / DRAWS_IN : -dt / DRAWS_OUT));
      if (drawn !== stop.drawn) stop.art.style.setProperty('--p', (stop.drawn = drawn).toFixed(4));
      if (drawn > 0) { stop.alive += dt; stop.art.style.setProperty('--go', stop.alive.toFixed(3)); moving = true; } else stop.alive = 0;
    }
    return moving;
  }

  function walk(dt: number, rest: number) {
    if (!trail || !marker) return;
    if (Number.isNaN(at) || still) at = rest;
    at = Math.min(at, trail.long);
    const left = rest - at, far = Math.abs(left), way = Math.sign(left);
    const wanted = far < THERE ? 0 : way * (clamp(far * SLOWS, 6, WALK) + Math.max(0, far - FAR) * HURRY);
    speed += (wanted - speed) * (1 - Math.exp(-dt / STARTS));
    const moved = clamp(speed * dt, -far, far) * (Math.sign(speed) === way ? 1 : 0);
    at = far < THERE ? rest : at + moved;
    const y = clamp(at, 0, trail.long), x = trail.at(y), going = clamp(Math.abs(speed) / (WALK * 0.5));
    for (const piece of pieces) {
      const state = y >= piece.to ? 'after' : y <= piece.from ? 'before' : 'on';
      if (state === piece.state && (state !== 'on' || moved === 0)) continue;
      piece.state = state; piece.behind.setAttribute('d', state === 'after' ? piece.whole : state === 'before' ? '' : lineOf(trail, piece.from, y));
    }
    marker.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${(lean(x) + 6 * Math.sin(y / 11) + 5 * (1 - going) * Math.sin(clock * 1.7)).toFixed(1)}deg)`;
  }

  function step(now: number) {
    const dt = Math.min(LONGEST_FRAME, (now - last) / 1000), { top, high, rest, atFoot } = reader();
    last = now; frame = 0; clock += dt;
    const moving = !still && draw(dt, top, high);
    walk(dt, still ? trail?.long ?? 0 : rest);
    if (trail && nerve) nerve.step(dt, atFoot ? trail.long : Math.max(0, ...stops.filter(({ near }) => near).map((stop) => stop.top + stop.high * BRANCH)), top, (i) => !stops[i].near || (stops[i].top + stops[i].high - top) / high < GOES.beside);
    const passed = (nerve ? nerve.reached() : at) + 26;
    for (const { y, tree } of trees) tree.classList.toggle('grown', y < passed);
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
