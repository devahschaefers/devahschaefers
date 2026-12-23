// The Work tree's wood as bitmaps, for the way there and back: while its size
// on screen changes a browser would redraw the SVG every frame (see
// forest/present/plates.ts, which does the same for the wood behind it). They
// are painted when the page has nothing else to do, in the clearing already,
// from the Work page fetched ahead; the trip lays them over the drawing.
//
// Only what the camera sees on the way is painted (`stretch`, from
// trip/planes.ts), in tiles, one above the other.

import woodInk from './wood.css?raw';

/** Canvas px to a screen px, at most, and the longest side a browser is sure to keep on the GPU. */
const DENSITY = 1.35;
const MAX_SIDE = 4096;

export interface TreePlate extends Stretch {
  tiles: HTMLCanvasElement[];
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

export async function paintPlate(woods: Element, trunk: number, view: PageView, { top, bottom }: Stretch): Promise<TreePlate> {
  const { width, zoom } = view, density = Math.min(DENSITY, window.devicePixelRatio, MAX_SIDE / (width * zoom)) * zoom;
  const count = Math.ceil(((bottom - top) * density) / MAX_SIDE), high = (bottom - top) / count;
  const style = getComputedStyle(document.documentElement), read = (name: string) => style.getPropertyValue(name).trim();
  const wood = drawing(woods, trunk, view);
  const tiles: HTMLCanvasElement[] = [];
  for (let i = 0; i < count; i++) {
    const canvas = document.createElement('canvas'), from = top + i * high;
    canvas.className = 'plate';
    canvas.width = Math.round(width * density); canvas.height = Math.round(high * density);
    const markup = `<svg xmlns="http://www.w3.org/2000/svg" class="woods" width="${canvas.width}" height="${canvas.height}" viewBox="0 ${from} ${width} ${high}" preserveAspectRatio="none" stroke-linecap="round" stroke-linejoin="round"`
      + ` style="color:${read('--forest-ink') || read('--color-text-muted')};--line:${1 / zoom}px;--zoom:${zoom};--color-bg:${read('--color-bg')};--color-pop:${read('--color-pop')}"><style>${woodInk}</style>${wood}</svg>`;
    const image = new Image(), url = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' }));
    image.src = url;
    try { await image.decode(); } finally { URL.revokeObjectURL(url); }
    canvas.getContext('2d')!.drawImage(image, 0, 0);
    Object.assign(canvas.style, { left: '0', top: `${from}px`, width: `${width}px`, height: `${high}px` });
    tiles.push(canvas);
  }
  return { tiles, key: keyOf(view), top, bottom };
}

/** Lay a plate over the drawing it stands in for. */
export function layPlate(plate: TreePlate, woods: Element) {
  for (const old of woods.querySelectorAll('.plate')) if (!plate.tiles.includes(old as HTMLCanvasElement)) old.remove();
  woods.append(...plate.tiles);
  woods.classList.add('has-plate');
}
