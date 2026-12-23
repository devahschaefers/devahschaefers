// Where the book is read: down at the foot of the trunk it leaned against,
// with the grass and ferns of the clearing's edge grown large around it.
// Built once, as SVG markup. Three drawings, each held to its own part of the
// window: the ground along the whole foot of it, the trunk at the right, and
// the young tree at the left that the way signs hang on.
//
// Units: CSS px; x from the drawing's own anchor, y down from the foot of the
// window.

import { mulberry32 } from '../forest/world/math';
import type { Depth } from '../trip/camera';
import { trunkWood } from '../work/trunk';
import { knot } from '../work/trunk';
import type { WorkPlan } from '../work/plan';
import { fern, growthSvg, tuft, type FrondSpec, type Growth } from './undergrowth';

/** How far the trunks go on above the foot of the window: past the top of the tallest, and what the way in shows above that. */
export const TRUNK_UP = 1900;
/** How far below the foot of the window the drawings go on. */
export const BELOW = 60;
/** Half the width of the ground, from the middle of the window, and of a trunk's drawing. */
export const GROUND_HALF = 1300;
export const TRUNK_HALF = 330;

const path = (cls: string, d: string) => (d ? `<path class="${cls}" d="${d}"/>` : '');
const group = (cls: string, inner: string) => `<g class="${cls}">${inner}</g>`;

/** A bare trunk in the hand of the Work tree: `foot` is where it goes into the ground, half its width there and at the top. */
function trunk({ foot, footHalf, topHalf, grain }: { foot: number; footHalf: number; topHalf: number; grain: number }): string {
  const plan: WorkPlan = { kind: 'wide', years: [], pieces: [], footY: TRUNK_UP, height: TRUNK_UP, footHalf, topHalf };
  const bark = trunkWood(plan, { scale: 1, originX: 0, originY: foot - TRUNK_UP, grain, above: 0 });
  return path('wood', bark.outline) + path('shade', bark.hatch) + path('grain', bark.grain);
}

const NEAREST = { foot: -34, footHalf: 78, topHalf: 62, grain: 7 };
const YOUNG = { foot: -150, footHalf: 15, topHalf: 11, grain: 8 };

/** The trunk the book leaned against, with the fern that grows beside it. */
export function nearestTrunk(): string {
  const fernBehind: FrondSpec[] = [{ lean: 0.95, long: 190 }, { lean: 0.4, long: 225 }];
  return group('dim', growthSvg(fern(31, 100, -40, fernBehind)))
    + trunk(NEAREST) + path('knot', knot(-14, -610, 19))
    + growthSvg(tufts(37, [[-150, -26, 60], [-112, -22, 76], [-70, -14, 58], [40, -12, 50], [84, -18, 70], [128, -20, 84]]));
}

export const youngTree = () => trunk(YOUNG) + growthSvg(tufts(41, [[-22, -142, 40], [16, -140, 48]]));

function tufts(seed: number, places: readonly (readonly [x: number, y: number, high: number])[]): Growth[] {
  const rng = mulberry32(seed);
  return places.flatMap(([x, y, high]) => tuft(rng, x, y, high));
}

/** Tufts all along the ground: one every `gap`, this high, their feet about `y`. */
function meadow(seed: number, y: number, gap: number, high: number, wander: number): string {
  const rng = mulberry32(seed), out: Growth[] = [];
  for (let x = -GROUND_HALF; x < GROUND_HALF; x += gap * (0.55 + rng() * 0.9)) out.push(...tuft(rng, x, y + (rng() - 0.5) * wander, high * (0.6 + rng() * 0.7)));
  return growthSvg(out);
}

/** The ground behind the book: far tufts, then nearer ones. */
export function groundBehind(): string {
  return group('far', meadow(51, -150, 96, 34, 16)) + group('dim', meadow(52, -88, 126, 58, 26));
}

/** The grass at the reader's feet, in front of all else. */
export const groundInFront = () => meadow(53, 34, 132, 104, 16);

/** The large fern at the left, one frond of it still rolled up. */
export function leftFern(): string {
  const fronds: FrondSpec[] = [
    { lean: 0.98, long: 196 }, { lean: -0.62, long: 270 }, { lean: 0.36, long: 292, young: true },
  ];
  return growthSvg(fern(61, 0, -30, fronds));
}

/** The drawings, back to front: how deep in the wood each stands (trip/camera.ts), and the part of its page's box that is inked. Its anchor on the page is in BookPlace.astro. */
export interface Stand { name: string; depth: Depth; half: number; up: number; draw: () => string }
export const BEHIND: readonly Stand[] = [
  { name: 'young', depth: 'camp', half: 70, up: TRUNK_UP, draw: youngTree },
  { name: 'ground', depth: 'clearing', half: GROUND_HALF, up: 230, draw: groundBehind },
  { name: 'trunk', depth: 'clearing', half: TRUNK_HALF, up: TRUNK_UP, draw: nearestTrunk },
  { name: 'fern', depth: 'grass', half: TRUNK_HALF, up: 400, draw: leftFern },
];
export const BEFORE: readonly Stand[] = [{ name: 'grassHere', depth: 'grass', half: GROUND_HALF, up: 160, draw: groundInFront }];
