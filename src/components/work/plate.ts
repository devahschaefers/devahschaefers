// The Work tree's wood, and the things on it, as bitmaps, for the way there and back: while its size
// on screen changes a browser would redraw the SVG every frame (see
// forest/present/plates.ts, which does the same for the wood behind it). They
// are painted when the page has nothing else to do, in the clearing already,
// from the Work page fetched ahead; the trip lays them over the drawing.
//
// Only what the camera sees on the way is painted (`stretch`, from
// trip/planes.ts), in tiles, one above the other.

import { bitmapOf, MAX_SIDE } from '../forest/present/bitmap';
import thingInk from './thing.css?raw';
import woodInk from './wood.css?raw';

/** Canvas px to a screen px, at most. */
const DENSITY = 1.35;

export interface TreePlate extends Stretch {
  tiles: HTMLCanvasElement[];
  /** one for each thing, by its piece */
  things: Map<string, HTMLCanvasElement>;
  /** the window it was painted for */
  key: string;
}

/** From one height to another on the page, in its own px. */
export interface Stretch { top: number; bottom: number }
/** The page as it lies in the window: its width in its own px, one of those in screen px, and the window's height. */
export interface PageView { width: number; zoom: number; windowHeight: number }

const keyOf = ({ width, zoom, windowHeight }: PageView) => [width.toFixed(1), zoom, windowHeight, window.devicePixelRatio].join(' ');

export const covers = (plate: TreePlate | null, view: PageView, seen: Stretch) => !!plate && plate.key === keyOf(view) && plate.top <= seen.top && plate.bottom >= seen.bottom;

/** The wood of a Work page (the one that is up, or one fetched), as one drawing of `view`. */
function drawing(woods: Element, trunk: number, view: PageView): string {
  const wide = window.innerWidth;
  const inked = (svg: Element | null) => {
    if (!svg) return '';
    const copy = svg.cloneNode(true) as Element;
    for (const el of copy.querySelectorAll<SVGElement>('[data-from]')) if (Number(el.dataset.from) > wide) el.remove();
    return new XMLSerializer().serializeToString(copy).replace(/^<svg[^>]*>|<\/svg>$/g, '');
  };
  const tree = woods.querySelector(`.only-${trunk * 2 > view.width - 1 ? 'wide' : 'narrow'}`);
  const sides = trunk * 2 > view.width - 1 ? `<g>${inked(woods.querySelector('.side--left'))}</g><g transform="translate(${view.width} 0)">${inked(woods.querySelector('.side--right'))}</g>` : '';
  return `${sides}<g transform="translate(${trunk} 0)">${inked(tree)}</g>`;
}

/** What the inks refer to, as it is on this page now. */
function inkStyle(zoom: number): string {
  const style = getComputedStyle(document.documentElement), read = (name: string) => style.getPropertyValue(name).trim();
  return `color:${read('--forest-ink') || read('--color-text-muted')};--line:${1 / zoom}px;--zoom:${zoom};--color-bg:${read('--color-bg')};--color-pop:${read('--color-pop')}`;
}

/** `tree`: a Work page's tree, the one that is up or one fetched; `trunk`: where on the page its trunk stands. */
export async function paintPlate(tree: Element, trunk: number, view: PageView, { top, bottom }: Stretch): Promise<TreePlate> {
  const { width, zoom } = view, sharp = Math.min(DENSITY, window.devicePixelRatio) * zoom, density = Math.min(sharp, MAX_SIDE / width);
  const count = Math.ceil(((bottom - top) * density) / MAX_SIDE), high = (bottom - top) / count, style = inkStyle(zoom);
  const wood = drawing(tree.querySelector('[data-layer="wood"]')!, trunk, view);
  const tiles: HTMLCanvasElement[] = [], things = new Map<string, HTMLCanvasElement>();
  for (let i = 0; i < count; i++) {
    const from = top + i * high, w = width * density, h = high * density;
    const canvas = await bitmapOf(`<svg xmlns="http://www.w3.org/2000/svg" class="woods" width="${w}" height="${h}" viewBox="0 ${from} ${width} ${high}" preserveAspectRatio="none" stroke-linecap="round" stroke-linejoin="round" style="${style}"><style>${woodInk}</style>${wood}</svg>`, w, h);
    Object.assign(canvas.style, { left: '0', top: `${from}px`, width: `${width}px`, height: `${high}px` });
    tiles.push(canvas);
  }
  for (const thing of tree.querySelectorAll<HTMLElement>('.thing')) {
    const svg = thing.querySelector('.drawing')!, w = Number(svg.getAttribute('width')) * sharp, h = Number(svg.getAttribute('height')) * sharp;
    things.set(thing.dataset.piece!, await bitmapOf(`<svg xmlns="http://www.w3.org/2000/svg" class="drawing" width="${w}" height="${h}" viewBox="${svg.getAttribute('viewBox')}" stroke-linecap="round" stroke-linejoin="round" style="${style}"><style>${thingInk}</style>${svg.innerHTML}</svg>`, w, h));
  }
  return { tiles, things, key: keyOf(view), top, bottom };
}

/** Lay a plate over the tree it stands in for. */
export function layPlate(plate: TreePlate, tree: Element) {
  const lay = (over: Element, canvases: HTMLCanvasElement[]) => {
    for (const old of over.querySelectorAll('.plate')) if (!canvases.includes(old as HTMLCanvasElement)) old.remove();
    over.append(...canvases);
    over.classList.add('has-plate');
  };
  lay(tree.querySelector('[data-layer="wood"]')!, plate.tiles);
  for (const thing of tree.querySelectorAll<HTMLElement>('.thing')) lay(thing, [plate.things.get(thing.dataset.piece!)!]);
}
