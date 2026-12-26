// SKETCH. What goes on along the trail while the page is read. Scrolling only
// says where the reader is. A drawing they get to draws itself in, in its own
// time, goes on moving for as long as it is there, and draws itself out again
// when they leave it. Whoever goes down the trail walks on to the stop they are
// at, and waits there.
import { DRAWS_IN, DRAWS_OUT } from './clock';
import { limbs } from './marker';
import { MARGIN, layTrail, lineOf, sides, type Trail } from './trail';

/** Where in the window a drawing comes (its top) and goes (its middle, on the way out at the top), in shares of its height; and how far back it has to go to undo that. Under the text, on a phone, it leaves a gap there, so it goes later. */
const COMES = 0.8, GOES = { beside: 0.13, under: 0.02 }, BACK = 0.05;
/** Where in the window the walk is, at the head of the page and at its foot: a stop above this line is walked to. */
const READING = { first: 0.56, last: 0.8 };
/** Between two stops further apart than this somebody rests on the way, px. */
const REST = 190;
/** Before the first stop they wait this far down, clear of the picture at the trail's head, px. */
const SETS_OUT = 40;
/** An easy walk, px a second; it slows down over the last px (a second's walk is this many times what is left). Further behind than `FAR` they hurry, by this much for each px. */
const WALK = 78, SLOWS = 3.2, FAR = 150, HURRY = 1.6;
/** It takes about this long to get into a walk, s. Legs go no faster than this, radians a second. */
const STARTS = 0.16, LEGS = 15;
/** Closer than this they are there, px. */
const THERE = 0.4;
/** The trail is drawn in pieces this high, so that only the one being walked is painted again. */
const PIECE = 480;
/** Drawings keep this far from each other, px. */
const APART = 16;
/** Px of trail to a radian of the walk: feet that do not slide. */
const STRIDE = 5.6;
/** After a pause (another tab) the clock goes on from where it was: a frame counts for no more than this, s. */
const LONGEST_FRAME = 0.25;
/** The pencil leans to the right, and left of the margin's middle, where the drawings are on its right, this much the other way, degrees; it turns within so many px of the middle. */
const LEFT = -70, TURNS = 30;
const lean = (x: number) => LEFT * clamp((MARGIN / 2 + TURNS - x) / (2 * TURNS));
const SVG = 'http://www.w3.org/2000/svg';
const clamp = (n: number, low = 0, high = 1) => Math.min(high, Math.max(low, n));

/** `here`: the reader is at it. `drawn`: how much of it is there, 0 to 1. `alive`: seconds since it came. */
interface Stop { art: SVGSVGElement; top: number; high: number; outside: boolean; here: boolean; drawn: number; alive: number }
interface Piece { from: number; to: number; behind: SVGPathElement; whole: string; state: 'before' | 'on' | 'after' | '' }

function start(margin: HTMLElement) {
  const book = margin.closest<HTMLElement>('.place')!, marker = margin.querySelector<SVGSVGElement>('.marker')!, hiker = marker.querySelector<SVGGElement>('[data-hiker]'), needle = book.querySelector<SVGGElement>('[data-needle]');
  const arts = [...book.querySelectorAll<SVGSVGElement>('[data-stop]')], kinds = [...margin.querySelectorAll<HTMLTemplateElement>('template')];
  const [nearSide, farSide] = ['near', 'far'].map((name) => marker.querySelector(`[data-${name}]`));
  let trail: Trail | undefined, stops: Stop[] = [], rests: number[] = [], pieces: Piece[] = [], trees: { y: number; tree: Element }[] = [];
  let zoom = 1, head = 0, last = 0, frame = 0, clock = 0;
  /** The walk: how far down the trail, how fast (up it is below 0), how far through a stride, and which way they look. */
  let at = NaN, speed = 0, stride = 0, facing = 1;
  /** For who wants no motion all is drawn from the start, and nobody walks. */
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
    stops = arts.filter((art) => art.getBoundingClientRect().height > 0).map((art) => { const box = art.getBoundingClientRect(); return { here: false, drawn: 0, alive: 0, ...before.get(art), art, top: (box.top - base.top) / zoom - head, high: box.height / zoom, outside: true }; });
    // Where two would touch, the lower one gives way.
    if (wide) stops.forEach((stop, i) => { const above = stops[i - 1], short = above ? above.top + above.high + APART - stop.top : 0; if (short > 0) { stop.top += short; stop.art.style.marginTop = `${short}px`; } });
    sides(stops).forEach((outside, i) => { stops[i].outside = outside; stops[i].art.classList.toggle('outside', outside); });
    if (wide) lay(); else trail = undefined;
  }

  function lay() {
    trail = layTrail(stops, margin.offsetHeight);
    const art = margin.querySelector<SVGSVGElement>('.trail')!;
    art.setAttribute('height', String(trail.long)); art.replaceChildren();
    const path = (cls: string, d: string) => { const line = document.createElementNS(SVG, 'path'); line.setAttribute('class', cls); line.setAttribute('d', d); art.append(line); return line; };
    pieces = [];
    for (let from = 0; from < trail.long; from += PIECE) { const to = Math.min(trail.long, from + PIECE), whole = lineOf(trail, from, to); if (hiker) path('ahead', whole); pieces.push({ from, to, whole, behind: path(hiker ? 'behind' : 'drawn', ''), state: '' }); }
    trees = trail.trees.map(({ x, y, kind, size }) => { const tree = kinds[kind].content.firstElementChild!.cloneNode(true) as SVGElement; tree.setAttribute('style', `left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;--size:${size.toFixed(2)}`); return { y, tree }; });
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
  /** The window's upper edge on the trail, and where on it they should be waiting. */
  function reader() {
    const over = document.documentElement.scrollHeight * pageScale() - innerHeight, scrolled = clamp(scrollY / Math.max(1, over)), top = -margin.parentElement!.getBoundingClientRect().top / zoom - head, high = innerHeight / zoom;
    const line = top + high * (READING.first + (READING.last - READING.first) * scrolled), AT_FOOT = 3;
    return { top, high, rest: trail ? (over - scrollY < AT_FOOT ? trail.long : rests.findLast((y) => y <= line) ?? SETS_OUT) : 0 };
  }

  /** Who comes, who goes and how far they are with it. Whether anything still moves. */
  function draw(dt: number, top: number, high: number): boolean {
    const goes = trail ? GOES.beside : GOES.under;
    let moving = false;
    for (const stop of stops) {
      const share = (stop.top - top) / high, middle = share + stop.high / 2 / high, back = stop.here ? BACK : 0;
      stop.here = share < COMES + back && middle > goes + (stop.here ? 0 : BACK);
      const drawn = clamp(stop.drawn + (stop.here ? dt / DRAWS_IN : -dt / DRAWS_OUT));
      if (drawn !== stop.drawn) stop.art.style.setProperty('--p', (stop.drawn = drawn).toFixed(4));
      if (drawn > 0) { stop.alive += dt; stop.art.style.setProperty('--go', stop.alive.toFixed(3)); moving = true; } else stop.alive = 0;
    }
    return moving;
  }

  function walk(dt: number, rest: number) {
    if (!trail) return;
    if (Number.isNaN(at) || still) at = rest;
    at = Math.min(at, trail.long);
    const left = rest - at, far = Math.abs(left), way = Math.sign(left);
    const wanted = far < THERE ? 0 : way * (clamp(far * SLOWS, 6, WALK) + Math.max(0, far - FAR) * HURRY);
    speed += (wanted - speed) * (1 - Math.exp(-dt / STARTS));
    const moved = clamp(speed * dt, -far, far) * (Math.sign(speed) === way ? 1 : 0);
    at = far < THERE ? rest : at + moved;
    stride += Math.sign(speed) * Math.min(Math.abs(speed) / STRIDE, LEGS) * dt;
    const y = clamp(at, 0, trail.long), x = trail.at(y), going = clamp(Math.abs(speed) / (WALK * 0.5));
    for (const piece of pieces) {
      const state = y >= piece.to ? 'after' : y <= piece.from ? 'before' : 'on';
      if (state === piece.state && (state !== 'on' || moved === 0)) continue;
      piece.state = state; piece.behind.setAttribute('d', state === 'after' ? piece.whole : state === 'before' ? '' : lineOf(trail, piece.from, y));
    }
    for (const { y: foot, tree } of trees) tree.classList.toggle('grown', foot < y + 26);
    const slope = (trail.at(Math.min(trail.long, y + 6)) - x) * (speed < 0 ? -1 : 1);
    if (Math.abs(slope) > 0.4 && going > 0.2) facing = Math.sign(slope);
    marker.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)${hiker ? ` scaleX(${facing})` : ` rotate(${(lean(x) + 6 * Math.sin(y / 11) + 5 * (1 - going) * Math.sin(clock * 1.7)).toFixed(1)}deg)`}`;
    if (hiker) { const pose = limbs(stride, going, clock); nearSide?.setAttribute('d', pose.near); farSide?.setAttribute('d', pose.far); }
  }

  function step(now: number) {
    const dt = Math.min(LONGEST_FRAME, (now - last) / 1000), { top, high, rest } = reader();
    last = now; frame = 0; clock += dt;
    const moving = !still && draw(dt, top, high);
    walk(dt, still ? trail?.long ?? 0 : rest);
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
