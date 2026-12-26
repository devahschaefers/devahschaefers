// SKETCH. Going down the trail as the page is read. The reader is at a line in
// the window, a little lower the further they have come, so that the last stop is
// reached too. What this line passes is drawn (map.css), and whoever goes down
// the trail follows it with a little give.
import { limbs } from './marker';
import { layTrail, lineOf, sides, type Trail } from './trail';

/** Where in the window the reader is, at the head of the page and at its foot. */
const READING = { first: 0.52, last: 0.74 };
/** The follower covers all but a third of what is left in this time, ms, and stops this close, px. */
const GIVE = 110, CLOSE = 0.3;
/** The trail is drawn in pieces this high, so that only the one being walked is painted again. */
const PIECE = 480;
/** A drawing starts this far before the reader is level with its top, and has come when they have passed this share of it. */
const EARLY = 30, DRAWN_AT = 0.85;
/** Drawings keep this far from each other, px. */
const APART = 16;
/** `--go` counts one for this many px read. */
const GO = 60;
const SVG = 'http://www.w3.org/2000/svg';
const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** `moves`: something in the drawing goes on moving, by `--go`. */
interface Stop { art: SVGSVGElement; top: number; high: number; outside: boolean; moves: boolean; drawn: string; gone: string }
interface Piece { from: number; to: number; behind: SVGPathElement; whole: string; state: 'before' | 'on' | 'after' | '' }

function start(margin: HTMLElement) {
  const book = margin.closest<HTMLElement>('.place')!, marker = margin.querySelector<SVGSVGElement>('.marker')!, hiker = marker.querySelector<SVGGElement>('[data-hiker]'), needle = book.querySelector<SVGGElement>('[data-needle]');
  const arts = [...book.querySelectorAll<SVGSVGElement>('[data-stop]')], kinds = [...margin.querySelectorAll<HTMLTemplateElement>('template')];
  const [near, far] = ['near', 'far'].map((name) => marker.querySelector(`[data-${name}]`));
  let trail: Trail | undefined, stops: Stop[] = [], pieces: Piece[] = [], trees: { y: number; tree: Element }[] = [];
  let zoom = 1, head = 0, at = NaN, last = 0, frame = 0, facing = 1;
  /** For who wants no motion all is drawn from the start, and nobody walks. */
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  margin.toggleAttribute('data-still', still);

  /** From a rect's px to the page's own, which `html { zoom }` makes larger. */
  function measure() {
    zoom = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--zoom')) || 1;
    const from = book.querySelector('.plate, .twig'), base = margin.parentElement!.getBoundingClientRect(), wide = margin.offsetWidth > 0;
    head = from ? (from.getBoundingClientRect().bottom - base.top) / zoom + 14 : 300;
    margin.style.top = `${head}px`;
    arts.forEach((art) => art.style.removeProperty('margin-top'));
    stops = arts.filter((art) => art.getBoundingClientRect().height > 0).map((art) => { const box = art.getBoundingClientRect(); return { art, top: (box.top - base.top) / zoom - head, high: box.height / zoom, outside: true, moves: art.innerHTML.includes('--go'), drawn: '', gone: '' }; });
    // Where two would touch, the lower one gives way.
    if (wide) stops.forEach((stop, i) => { const before = stops[i - 1], short = before ? before.top + before.high + APART - stop.top : 0; if (short > 0) { stop.top += short; stop.art.style.marginTop = `${short}px`; } });
    sides(stops).forEach((outside, i) => { stops[i].outside = outside; stops[i].art.classList.toggle('outside', outside); });
    if (wide) lay(); else trail = undefined;
    at = NaN;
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
  }

  /** Where the reader is, px from the trail's start. */
  function reader() {
    const scrolled = clamp(scrollY / Math.max(1, document.documentElement.scrollHeight * pageScale() - innerHeight)), line = innerHeight * (READING.first + (READING.last - READING.first) * scrolled);
    return (line - margin.parentElement!.getBoundingClientRect().top) / zoom - head;
  }
  /** Browsers differ in whether scrollHeight is in the zoomed px that scrollY is in. */
  const pageScale = () => document.documentElement.getBoundingClientRect().height / Math.max(1, document.documentElement.offsetHeight);

  function show() {
    // Only what is new is written, and only on drawings in the window: each write paints one again.
    if (!still) for (const stop of stops) {
      const past = at - stop.top, inWindow = past > -innerHeight / zoom && past < innerHeight / zoom + stop.high;
      const drawn = clamp((past + EARLY) / (stop.high * DRAWN_AT + EARLY)).toFixed(3), gone = (past / GO).toFixed(2);
      if (drawn !== stop.drawn) stop.art.style.setProperty('--p', stop.drawn = drawn);
      if (stop.moves && inWindow && +drawn > 0 && gone !== stop.gone) stop.art.style.setProperty('--go', stop.gone = gone);
    }
    if (!trail) return;
    const y = Math.min(trail.long, Math.max(0, at)), x = trail.at(y);
    for (const piece of pieces) {
      const state = y >= piece.to ? 'after' : y <= piece.from ? 'before' : 'on';
      if (state === piece.state && state !== 'on') continue;
      piece.state = state; piece.behind.setAttribute('d', state === 'after' ? piece.whole : state === 'before' ? '' : lineOf(trail, piece.from, y));
    }
    for (const { y: foot, tree } of trees) tree.classList.toggle('grown', foot < y + 26);
    const slope = trail.at(Math.min(trail.long, y + 6)) - x;
    if (Math.abs(slope) > 0.4) facing = Math.sign(slope);
    marker.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)${hiker ? ` scaleX(${facing})` : ` rotate(${(6 * Math.sin(y / 11)).toFixed(1)}deg)`}`;
    if (hiker) { const pose = limbs(y); near?.setAttribute('d', pose.near); far?.setAttribute('d', pose.far); }
    needle?.style.setProperty('transform', `rotate(${(70 * Math.sin((trail.long - y) / 190) * Math.min(1, (trail.long - y) / 260)).toFixed(1)}deg)`);
  }

  function step(now: number) {
    const to = still ? trail?.long ?? 0 : reader(), dt = Math.min(50, now - last);
    last = now; frame = 0;
    at = Number.isNaN(at) || Math.abs(to - at) < CLOSE ? to : at + (to - at) * (1 - Math.exp(-dt / GIVE));
    show();
    if (at !== to) frame = requestAnimationFrame(step);
  }
  const wake = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(step); } };
  new ResizeObserver(() => { measure(); wake(); }).observe(book);
  addEventListener('scroll', wake, { passive: true });
}

const margin = document.querySelector<HTMLElement>('[data-trail-margin]');
if (margin) start(margin);
