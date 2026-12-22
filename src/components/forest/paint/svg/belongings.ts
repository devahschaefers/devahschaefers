// The book and the backpack (world/belongings.ts), drawn in the clearing's
// pen as SVG. Their marks are styled by styles/ink.css, which is where the
// night's ink reaches them.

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

/**
 * A small backpack hung by its loop from the stub of a broken bough. The
 * origin is the stub.
 */
function backpack(): string {
  const pen = new Pen(327);
  // The stub it hangs from, and the loop over it.
  pen.add('ink-shape', 'M9 -3Q2 -6 -5 -6.500L-7 -4.500L-4.5 -2.500L-6.5 -0.500Q2 1.5 9 5Z').add('ink-fine', 'M6 -1Q1 -3 -3 -3.5');
  // The shoulder straps, one behind and one swinging free.
  pen.add('ink-line', 'M-13 24Q-24 40 -25 60Q-25 76 -20 84M-10 25Q-20 41 -21.5 60Q-21.5 74 -17 83');
  pen.add('ink-line', 'M-6 20Q-6.5 2 -1.5 -5Q3.5 -8 5 -3Q8 6 8 20M-3 20Q-3.5 5 -0.5 -2.500Q2.5 -5 3 -1Q5 7 5 20');
  // The bag: soft at the shoulders, heavier below.
  pen.add('ink-shape', 'M-20 34Q-20 19 -3 18.500Q17 18 20.5 32Q24.5 52 24 76Q24 87 13 88.500Q-4 90 -17 87.500Q-24 86 -23.5 74Q-23 50 -20 34Z');
  // A side pocket with a bottle's neck in it.
  pen.add('ink-shape', 'M24 60Q30.5 60 31 65L31 80Q30.5 86 23 85.500Z').add('ink-line', 'M26 60L26 55.500L29.5 55.500L29.7 61M25.3 55.500L30.2 55.3');
  // The front pocket, its zip and its seams.
  pen.add('ink-shape', 'M-15.5 62Q-15.5 58 -11 57.600L12 57.300Q16.5 57.6 16.6 62L16.5 78Q16 82.5 11.5 82.700L-10.5 83Q-15.5 82.6 -15.7 78Z');
  pen.add('ink-fine', 'M-12 62.500L13 62.200M-12.5 79.500Q0 81 13 79');
  // The flap over the top, held by two straps with violet tabs.
  pen.add('ink-paper', 'M-21.5 36Q-20.5 19.5 -3 18.500Q18 18 22 34Q22.5 44 20.5 50Q0 55.5 -20.5 50.500Q-22.5 44 -21.5 36Z');
  pen.add('ink-fine', 'M-18.5 47Q0 52 18.5 46.500M-15 26Q-17.5 32 -17.7 38M14 24.500Q18 29.5 18.8 36');
  pen.add('ink-line', 'M-11 40L-11.3 60M-7.5 40.300L-7.8 60M8.5 40L8.7 60M12 39.600L12.2 60');
  pen.add('ink-accent', 'M-12.2 54L-6.6 54.200L-6.8 58.600L-12.3 58.400ZM7.5 54L13.2 53.800L13.3 58.200L7.6 58.400Z');
  pen.hatch('ink-fine', [21.5, 52], [22.6, 84], 9, -3.6, 2.6);
  pen.add('ink-line', 'M13 60L14 66.500L12.3 66.7');
  return pen.take();
}

const drawn = { book: book(), backpack: backpack() };

const place = (name: keyof Belongings, { x, y, scale, tilt }: Belonging) =>
  `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(tilt * 180 / Math.PI).toFixed(1)}) scale(${scale.toFixed(3)})"><g class="belonging" data-belonging="${name}">${drawn[name]}</g></g>`;

export const belongingsSvg = (things: Belongings | null): string => things ? place('book', things.book) + place('backpack', things.backpack) : '';
