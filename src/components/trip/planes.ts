// What the camera flies past, as elements of the page: for each, how strong it
// is on the way and the transform that puts it where the camera sees it.
//
//   the forest's drawings (Forest.astro): fixed, as large as the window
//   what stands on the clearing's page: [data-stands] (words, fire), or a sheet
//   the signpost, or the small boards in the corner of a place's page
//   the page of a place, which the place itself knows (places.ts)
//
// Everything is measured lying still; the trip then plays it as transforms
// and opacity alone, so the browser's compositor carries it.

import { poseAt, type Camera, type Depth, type Point } from './camera';
import { placeNamed, type TripPlace } from './places';

/** Something that moves, fades, or both. */
export interface Plane {
  el: Element;
  /** by this name in the strengths of the place the camera is on the way to (camera.ts, places.ts), or null if it only moves */
  strength: string | null;
  /** its transform for a camera, or null if it only fades */
  transform: ((camera: Camera) => string) | null;
  /** the place it is part of: seen only from the way there. Null: it is in the clearing, seen from every way. */
  place: TripPlace | null;
  /** how deep in the wood it stands, if it is not the place's own: that is where its place is */
  depth?: Depth;
  /** something else of its place covers it, in part or now and then: as long as that is faint, this is not to show through */
  isCovered?: boolean;
  /** How strong it is when nothing moves, if that is less than fully: the boards are dimmed with the trunks. */
  atRest?: number;
}

/** Whether the camera is under way. */
export const isTravelling = () => 'trip' in document.documentElement.dataset;

/** CSS px in the page's zoom to screen px, and the size of the window the forest fills. */
export interface Frame { W: number; H: number; zoom: number }
export function frame(): Frame {
  const el = document.querySelector<HTMLElement>('[data-forest]')!, rect = el.getBoundingClientRect();
  return { W: rect.width, H: rect.height, zoom: rect.width / parseFloat(getComputedStyle(el).width) };
}

export const transformOf = (scale: number, x: number, y: number) => `matrix(${scale.toFixed(5)},0,0,${scale.toFixed(5)},${x.toFixed(3)},${y.toFixed(3)})`;

/** The transform of an element whose top left corner rests at `at` (screen px), standing at `depth`. */
export function standing(depth: Depth, at: Point, zoom: number) {
  return (camera: Camera) => {
    const { scale, shift } = poseAt(camera, depth);
    return transformOf(scale, (at[0] * (scale - 1) + shift[0]) / zoom, (at[1] * (scale - 1) + shift[1]) / zoom);
  };
}

/** The signpost and the corner boards hang in the wood; the phone's plank is part of the page. */
export const isNailedUp = (trail: Element) => getComputedStyle(trail).position !== 'relative';

/** Where on screen a page read down to `scrolled` begins: at the top, or below the phone's plank. */
export function pageTop(scrolled: number): number {
  const trail = document.querySelector('body > [data-trail]');
  const plank = trail && !isNailedUp(trail) ? trail.getBoundingClientRect().bottom + window.scrollY : 0;
  return plank - scrolled;
}

const FOREST: { plane: string; depth: Depth | null; strength: string }[] = [
  { plane: 'far', depth: 'far', strength: 'far' },
  { plane: 'mid', depth: 'mid', strength: 'mid' },
  { plane: 'work', depth: 'tree', strength: 'farTree' },
  { plane: 'clearing', depth: 'clearing', strength: 'clearing' },
  { plane: 'owl', depth: 'clearing', strength: 'clearing' },
  { plane: 'grass', depth: 'grass', strength: 'grass' },
  { plane: 'air', depth: null, strength: 'air' },
];

/** The forest's own. On a phone the owl rides the plank, and stays with it. */
export function forestPlanes(zoom: number): Plane[] {
  const trail = document.querySelector('body > [data-trail]'), owlStays = !!trail && !isNailedUp(trail);
  return FOREST.flatMap(({ plane, depth, strength }) => {
    const el = plane === 'owl' && owlStays ? null : document.querySelector(`[data-plane="${plane}"]`);
    return el ? [{ el, strength, transform: depth && standing(depth, [0, 0], zoom), place: null, ...(depth && { depth }) }] : [];
  });
}

/** The page's own things: `root` is the body, or what holds the page left behind. */
export function pagePlanes(root: Element, zoom: number): Plane[] {
  const corner = (el: Element): Point => { const r = el.getBoundingClientRect(); return [r.left, r.top]; };
  const main = root.querySelector<HTMLElement>(':scope > main'), place = placeNamed(main?.dataset.place);
  const planes: Plane[] = [];
  if (place) planes.push(...place.planes(root, zoom).map((plane) => ({ ...plane, place })));
  else if (main) {
    const things = main.querySelectorAll<HTMLElement>('[data-stands]');
    for (const el of things) planes.push({ el, strength: el.dataset.stands!, transform: standing('camp', corner(el), zoom), place: null, depth: 'camp' });
    if (!things.length) planes.push({ el: main, strength: 'words', transform: standing('camp', corner(main), zoom), place: null, depth: 'camp' });
  }
  const trail = root.querySelector<HTMLElement>(':scope > [data-trail]');
  // The phone's plank is on every page, and stays.
  if (trail && isNailedUp(trail)) {
    const atRest = Number(getComputedStyle(trail).opacity);
    planes.push('corner' in trail.dataset
      ? { el: trail, strength: 'corner', transform: null, place, atRest }
      : { el: trail, strength: 'signpost', transform: standing('clearing', corner(trail), zoom), place: null, depth: 'clearing', atRest });
  }
  return planes;
}
