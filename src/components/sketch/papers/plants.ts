// SKETCH. Boughs and sprigs in ink, for the papers.
import { twig, type Twig } from './leaves';
import type { Point } from '../../ink/pen';

const path = (cls: string, d: string) => `<path class="${cls}" d="${d}"/>`;

export interface Bough extends Omit<Twig, 'leaves'> { twigs: number; /** share of the bough's length its first twigs have */ reach: number; /** which leaf, counted along, is violet */ violet?: number }
/** Twigs leave their bough at this angle, radians; each has this many leaves. */
const TWIG_TURN = 0.7, TWIG_LEAVES = 5;
/** The bough's shade lies this far down and to the left of it, px: the light comes from the upper right. */
const SHADE_OFF: Point = [-9, 13];

/** A bough with leaves on its twigs, lying over the page: its flat shade first. */
export function bough({ twigs, reach, violet = -1, ...own }: Bough): string {
  const main = twig({ ...own, leaves: 5 });
  const side = Array.from({ length: twigs }, (_, i) => { const t = 0.12 + (0.74 * i) / twigs, { point, angle } = main.at(t), way = i % 2 ? 1 : -1; return twig({ from: point, angle: angle + way * TWIG_TURN, long: own.long * reach * (1 - 0.45 * t), bend: -way * 0.45, leaves: TWIG_LEAVES, leafLong: own.leafLong, thick: own.thick * 0.42, seed: own.seed + i + 1 }); });
  const all = [...side, main], leaves = all.flatMap((one) => one.leaves);
  const shade = `<g class="shade" transform="translate(${SHADE_OFF.join(' ')})">${path('', all.map((one) => one.wood).join('') + leaves.map(({ outline }) => outline).join(''))}</g>`;
  const wood = all.map((one) => path('wood', one.wood)).join('');
  return shade + wood + leaves.map(({ outline, vein }, i) => { const ink = i === violet ? ' violet' : ''; return path(`leafy${ink}`, outline) + path(`ink-fine${ink}`, vein); }).join('');
}

/** A sprig without shade, as printed on the page. */
export function sprig(own: Twig): string {
  const { wood, leaves } = twig(own);
  return path('wood', wood) + leaves.map(({ outline, vein }) => path('leafy', outline) + path('ink-fine', vein)).join('');
}
