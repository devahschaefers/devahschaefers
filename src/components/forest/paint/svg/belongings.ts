// The book and the backpack (world/belongings.ts), drawn in the clearing's
// pen as SVG. Their marks are styled by styles/ink.css, which is where the
// night's ink reaches them.

import { backpackFar } from '../../../classes/backpack';
import { Pen } from '../../../ink/pen';
import type { Belonging, Belongings } from '../../world/belongings';

/**
 * A closed hardback standing on its foot, seen a little from the left and
 * above: spine, front cover, the pages along the top. The origin is its lower
 * right corner, on the ground; it leans to the right.
 */
function book(): string {
  const pen = new Pen(311);
  // The pages along the top, between the boards.
  pen.shape('ink-shape', [[-45, -63], [-38, -69.5], [2, -67], [-1, -61.5]], 0.5);
  pen.add('ink-fine', 'M-42 -64.300L-1 -62.800M-40.5 -65.900L0 -64.200M-39 -67.500L1 -65.7');
  // The spine, rounded, with its raised bands.
  pen.add('ink-shape', 'M-45 -63Q-51.5 -61.5 -52 -57L-52.5 -5Q-51.5 -0.5 -44.5 0.500Z');
  pen.add('ink-line', 'M-52 -50Q-49 -52.5 -45 -53M-52 -46.500Q-49 -49 -45 -49.500M-52.3 -15Q-49 -13.5 -44.6 -13M-52.4 -11.500Q-49 -10 -44.6 -9.5');
  pen.add('ink-fine', 'M-50 -42L-50.2 -20M-47.6 -44L-47.8 -18');
  // The front board, its hinge and a tooled border.
  pen.shape('ink-paper', [[-45, -63], [0.5, -61], [0, 0], [-44.5, 0.5]], 0.6);
  pen.line('ink-line', [[-40.5, -62.5], [-40.2, 0.2]], 0.5);
  pen.shape('ink-fine', [[-36, -57], [-4.5, -55.6], [-4.8, -5.4], [-35.8, -5]], 0.5);
  // On it a small leaf, as on the trees around.
  pen.add('ink-line', 'M-24.5 -24Q-28.5 -34 -20.5 -43Q-12.5 -34.5 -16.5 -24Q-20.5 -21.5 -24.5 -24Z');
  pen.add('ink-fine', 'M-20.5 -17L-20.5 -40M-20.5 -28L-25 -32.500M-20.5 -28L-16 -32.500M-20.5 -33.500L-23.5 -37M-20.5 -33.500L-17.5 -37');
  // Shade down the side that turns from the light, and a ribbon between the pages.
  pen.hatch('ink-fine', [-0.8, -55], [-0.8, -6], 13, -3.4, 3);
  pen.add('ink-accent', 'M-13 0.400Q-12 5 -14.5 8.500L-11 7.600L-9.6 10.500Q-8.5 5 -9.5 0.3');
  // The grass it stands in.
  pen.add('ink-line', 'M-58 2Q-59 -4 -63 -7M-55 2Q-55 -6 -53.5 -10M-4 2.500Q-3 -3 0.5 -6M1 2.500Q2 -2 6 -4');
  return pen.take();
}

/** The backpack is drawn once for here and for the Classes page, in tenths of a px; its origin is the peg it hangs from. */
const BACKPACK_UNIT = 0.1;
const backpack = () => `<g transform="scale(${BACKPACK_UNIT})">${backpackFar()}</g>`;

const drawn = { book: book(), backpack: backpack() };

/** Where its peg is and how large a unit of its drawing, for the trip to it (trip/places/classes.ts). */
const standOf = (x: number, y: number, scale: number) => ` data-stand='${JSON.stringify({ x, y, unit: scale * BACKPACK_UNIT })}'`;

const place = (name: keyof Belongings, { x, y, scale, tilt }: Belonging) =>
  `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(tilt * 180 / Math.PI).toFixed(1)}) scale(${scale.toFixed(3)})"><g class="belonging" data-belonging="${name}"${name === 'backpack' ? standOf(x, y, scale) : ''}>${drawn[name]}</g></g>`;

export const belongingsSvg = (things: Belongings | null): string => things ? (things.book ? place('book', things.book) : '') + place('backpack', things.backpack) : '';
