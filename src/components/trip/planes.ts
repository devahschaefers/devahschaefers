// What the camera flies past, as elements of the page: for each, how deep it
// stands, how strong it is, and the transform that puts it where the camera
// sees it. Four kinds:
//
//   the forest's drawings (Forest.astro): fixed, as large as the window
//   what stands on the clearing's page: [data-stands] (words, fire), or a sheet
//   the signpost, or the small boards at the tree
//   the Work tree's page, three layers on one trunk ([data-work-tree])
//
// Everything is measured lying still; the trip then plays it as transforms
// and opacity alone, so the browser's compositor carries it.

import { ABOVE_PAGE, planWork, type PlanKind } from '../work/plan';
import type { Stretch } from '../work/plate';
import { WORK_ZOOM } from '../forest/world/work-tree';
import { poseAt, type Camera, type Depth, type Point, type Strength } from './camera';

/** Room round what is seen, in window heights, so that a short scroll needs no new bitmaps. */
const SLACK = 0.12;

/** Something that moves, fades, or both. `at`: where its own top left corner lies on screen at rest. */
export interface Plane {
  el: Element;
  strength: Strength | null;
  /** its transform for a camera, or null if it only fades */
  transform: ((camera: Camera) => string) | null;
}

/** The Work tree as the clearing shows it (the forest tells: paint/svg/wood.ts). */
export interface Stand { x: number; footY: number; scale: number; kind: PlanKind }

export function distantStand(): Stand | null {
  const el = document.querySelector<SVGElement>('[data-wood="work"] [data-stand]');
  return el ? JSON.parse(el.dataset.stand!) : null;
}

/** CSS px in the page's zoom to screen px, and the size of the window the forest fills. */
export function frame() {
  const el = document.querySelector<HTMLElement>('[data-forest]')!, rect = el.getBoundingClientRect();
  return { W: rect.width, H: rect.height, zoom: rect.width / parseFloat(getComputedStyle(el).width) };
}

const transformOf = (scale: number, x: number, y: number) => `matrix(${scale.toFixed(5)},0,0,${scale.toFixed(5)},${x.toFixed(3)},${y.toFixed(3)})`;

/** The transform of an element whose top left corner rests at `at`, standing at `depth`. */
function standing(depth: Depth, at: Point, zoom: number) {
  return (camera: Camera) => {
    const { scale, shift } = poseAt(camera, depth);
    return transformOf(scale, (at[0] * (scale - 1) + shift[0]) / zoom, (at[1] * (scale - 1) + shift[1]) / zoom);
  };
}

/** The signpost and the corner boards are fixed to the window; the phone's plank is part of the page. */
const hangsFixed = (trail: Element) => getComputedStyle(trail).position === 'fixed';

const FOREST: { plane: string; depth: Depth | null; strength: Strength }[] = [
  { plane: 'far', depth: 'far', strength: 'far' },
  { plane: 'mid', depth: 'mid', strength: 'mid' },
  { plane: 'work', depth: 'tree', strength: 'farTree' },
  { plane: 'clearing', depth: 'clearing', strength: 'clearing' },
  { plane: 'owl', depth: 'clearing', strength: 'clearing' },
  { plane: 'grass', depth: 'grass', strength: 'grass' },
  { plane: 'air', depth: null, strength: 'air' },
];

/** `treeIsUp`: the Work page is here to take over from the distant tree. */
export function forestPlanes(zoom: number, treeIsUp: boolean): Plane[] {
  const planes: Plane[] = [], trail = document.querySelector('body > [data-trail]');
  const owlStays = !!trail && !hangsFixed(trail);
  for (const { plane, depth, strength } of FOREST) {
    if (plane === 'owl' && owlStays) continue;
    const el = document.querySelector(`[data-plane="${plane}"]`);
    if (el) planes.push({ el, strength: plane === 'work' && !treeIsUp ? null : strength, transform: depth && standing(depth, [0, 0], zoom) });
  }
  return planes;
}

/** The page's own things: `root` is the body, or what holds the page left behind. */
export function pagePlanes(root: Element, zoom: number, stand: Stand): Plane[] {
  const planes: Plane[] = [];
  const corner = (el: Element): Point => { const r = el.getBoundingClientRect(); return [r.left, r.top]; };
  const main = root.querySelector<HTMLElement>(':scope > main');
  const tree = root.querySelector<HTMLElement>(':scope > main [data-work-tree], :scope > .parked [data-work-tree]');
  // A write-up that is open is put down as the camera sets off.
  if (main?.dataset.openPiece) planes.push({ el: main, strength: 'sheet', transform: null });
  const parked = root.querySelector(':scope > .parked');
  if (parked) planes.push({ el: parked, strength: 'parked', transform: null });
  if (tree) {
    planes.push({ el: tree, strength: null, transform: treeTransform(tree, zoom, stand) });
    for (const layer of tree.querySelectorAll<HTMLElement>('[data-layer]')) planes.push({ el: layer, strength: layer.dataset.layer as Strength, transform: null });
  } else if (main) {
    const things = main.querySelectorAll<HTMLElement>('[data-stands]');
    for (const el of things) planes.push({ el, strength: el.dataset.stands as Strength, transform: standing('camp', corner(el), zoom) });
    if (!things.length) planes.push({ el: main, strength: 'words', transform: standing('camp', corner(main), zoom) });
  }
  const trail = root.querySelector<HTMLElement>(':scope > [data-trail]');
  // The phone's plank is on every page, and stays.
  if (trail && hangsFixed(trail)) {
    const atTree = 'corner' in trail.dataset;
    planes.push({ el: trail, strength: atTree ? 'corner' : 'signpost', transform: atTree ? null : standing('clearing', corner(trail), zoom) });
  }
  return planes;
}

/**
 * The Work page is the distant tree, WORK_ZOOM times nearer: a point of the
 * page is a point of the tree in the clearing, seen from where the camera is.
 */
function treeTransform(tree: HTMLElement, zoom: number, stand: Stand) {
  const rect = tree.getBoundingClientRect(), trunk = trunkX(tree);
  const home: Point = [stand.x + ((rect.left - trunk) / zoom) * stand.scale, stand.footY - planWork(stand.kind).footY * stand.scale];
  return (camera: Camera) => {
    const { scale, shift } = poseAt(camera, 'tree');
    return transformOf(scale / WORK_ZOOM, (home[0] * scale + shift[0] - rect.left) / zoom, (home[1] * scale + shift[1] - rect.top) / zoom);
  };
}

/** Where the trunk's centre line is on screen. */
const trunkX = (tree: Element) => tree.querySelector('[data-trunk]')!.getBoundingClientRect().left;

/** What the camera heads for: the point of the tree that is in the middle of the window once there. */
export interface Aim { from: Point; to: Point }

/** `tree`: the Work page, or its ruler (Layout.astro), whose trunk stands where the page's will; `top`: where on screen the page begins. */
export function aimAt(tree: Element, top: number, { H, zoom }: { H: number; zoom: number }, stand: Stand): Aim {
  const to: Point = [trunkX(tree), H / 2], onPage = (H / 2 - top) / zoom;
  return { from: [stand.x, stand.footY - (planWork(stand.kind).footY - onPage) * stand.scale], to };
}

/**
 * How much of the Work page is in the window on the way, from `u` on: from
 * the height at its top edge to the one at its bottom, in the page's own px.
 */
export function stretchSeen(aim: Aim, { W, H, zoom }: { W: number; H: number; zoom: number }, stand: Stand, u: number): Stretch {
  const { footY, height } = planWork(stand.kind), seen: Stretch = { top: Infinity, bottom: -Infinity };
  for (const at of [u, (u + 1) / 2, 1]) {
    const { scale, shift } = poseAt({ ...aim, W, H, u: at }, 'tree');
    const onPage = (screenY: number) => footY - (stand.footY - (screenY - shift[1]) / scale) / stand.scale;
    seen.top = Math.min(seen.top, onPage(0)); seen.bottom = Math.max(seen.bottom, onPage(H));
  }
  const slack = (SLACK * H) / zoom;
  return { top: Math.max(-ABOVE_PAGE, seen.top - slack), bottom: Math.min(height, seen.bottom + slack) };
}
