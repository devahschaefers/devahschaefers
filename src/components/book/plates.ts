// The wood round the book as bitmaps, for while the camera moves: a browser
// redraws an SVG whenever its size on screen changes (docs/places.md, "What a
// trip moves is a bitmap"). They are painted when the page has nothing else to
// do, in the clearing already, from the Blogs page fetched ahead.

import { bitmapOf, MAX_SIDE, whenIdle } from '../forest/present/bitmap';
import sceneryInk from './scenery.css?raw';

/** Canvas px to a screen px, at most. */
const DENSITY = 1.35;
/** The ground is painted this much wider than the window, CSS px. */
const BESIDE = 40;

/** What stands taller than the window goes over into the dark from this height up, CSS px: half way there its top is in the picture. */
const FADES_FROM = 1150;

interface Plate { canvas: HTMLCanvasElement; name: string }
let plates: Plate[] = [];
/** The window they were painted for. */
let paintedFor = '';
let painting = false;

const windowNow = (zoom: number) => [window.innerWidth, zoom, window.devicePixelRatio].join(' ');

/** What the inks refer to, as it is on this page now. */
function inkStyle(zoom: number): string {
  const style = getComputedStyle(document.documentElement), read = (name: string) => style.getPropertyValue(name).trim();
  return `color:${read('--forest-ink') || read('--color-text-muted')};--line:${1 / zoom}px;--color-bg:${read('--color-bg')};--color-pop:${read('--color-pop')}`;
}

/** Fades a drawing whose ground is at `foot` out over the topmost `over` px of it. */
function fadeOut(canvas: HTMLCanvasElement, foot: number, over: number) {
  const ctx = canvas.getContext('2d')!, shade = ctx.createLinearGradient(0, 0, 0, over);
  shade.addColorStop(0, 'transparent'); shade.addColorStop(1, 'black');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, canvas.width, Math.max(foot, canvas.height));
}

async function paint(place: Element, zoom: number): Promise<Plate[]> {
  const done: Plate[] = [], reach = window.innerWidth / zoom / 2 + BESIDE, style = inkStyle(zoom);
  for (const stand of place.querySelectorAll<HTMLElement>('[data-stand]')) {
    const svg = stand.querySelector('svg')!, [left, top, wide, high] = svg.getAttribute('viewBox')!.split(' ').map(Number);
    const x = Math.max(left, -reach), w = Math.min(left + wide, reach) - x, density = Math.min(Math.min(DENSITY, window.devicePixelRatio) * zoom, MAX_SIDE / w, MAX_SIDE / high);
    const canvas = await bitmapOf(`<svg xmlns="http://www.w3.org/2000/svg" class="book-wood" width="${w * density}" height="${high * density}" viewBox="${x} ${top} ${w} ${high}" stroke-linecap="round" stroke-linejoin="round" style="${style}"><style>${sceneryInk}</style>${svg.innerHTML}</svg>`, w * density, high * density);
    if (-top > FADES_FROM) fadeOut(canvas, -top * density, (-top - FADES_FROM) * density);
    Object.assign(canvas.style, { left: `${x}px`, top: `${top}px`, width: `${w}px`, height: `${high}px` });
    done.push({ canvas, name: stand.dataset.stand! });
  }
  return done;
}

/** Have the bitmaps ready. `find`: the place, on the page or fetched. */
export function paintAhead(zoom: number, find: () => Element | null | Promise<Element | null>, isStillWanted: () => boolean) {
  const key = windowNow(zoom);
  if (painting || paintedFor === key) return;
  painting = true;
  whenIdle(async () => {
    try {
      const place = await find();
      if (place && isStillWanted()) { plates = await paint(place, zoom); paintedFor = key; }
    } catch { /* the trip goes without: the drawings themselves move */ }
    painting = false;
  });
}

/** Lay them over the drawings they stand in for. */
export function layPlates(place: Element, zoom: number) {
  const fits = paintedFor === windowNow(zoom);
  for (const stand of place.querySelectorAll<HTMLElement>('[data-stand]')) {
    const plate = fits && plates.find(({ name }) => name === stand.dataset.stand);
    stand.classList.toggle('has-plate', !!plate);
    if (plate && plate.canvas.parentElement !== stand) stand.append(plate.canvas);
  }
}
