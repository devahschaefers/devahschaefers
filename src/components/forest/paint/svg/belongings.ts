// The backpack, and the place of the book (world/belongings.ts), drawn in the
// clearing's pen as SVG. Their marks are styled by styles/ink.css, which is where the
// night's ink reaches them.

import { bookPlace } from '../../../book/ground';
import { backpackFar } from '../../../classes/backpack';
import type { Belonging, Belongings } from '../../world/belongings';

/** The backpack is drawn once for here and for the Classes page, in tenths of a px; its origin is the peg it hangs from. */
const BACKPACK_UNIT = 0.1;
const backpack = () => `<g transform="scale(${BACKPACK_UNIT})">${backpackFar()}</g>`;

const drawn = { backpack: backpack() };

/** Where its peg is and how large a unit of its drawing, for the trip to it (trip/places/classes.ts). */
const standOf = (x: number, y: number, scale: number) => ` data-stand='${JSON.stringify({ x, y, unit: scale * BACKPACK_UNIT })}'`;

const place = (name: keyof typeof drawn, { x, y, scale, tilt }: Belonging) =>
  `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(tilt * 180 / Math.PI).toFixed(1)}) scale(${scale.toFixed(3)})"><g class="belonging" data-belonging="${name}"${standOf(x, y, scale)}>${drawn[name]}</g></g>`;

export const belongingsSvg = (things: Belongings | null): string => things ? (things.book ? bookPlace(things.book) : '') + place('backpack', things.backpack) : '';
