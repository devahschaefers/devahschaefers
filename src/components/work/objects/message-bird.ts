// A pigeon bringing a letter: finding, in what people post, where help is
// needed.

import { box, flowing, oval, type Point } from './curves';
import { LINE, STUFF, type Easel } from './easel';

const BODY: Point[] = [
  [3.5, 11.6], [3.3, 12.6], [2.5, 13.35], [1.3, 13.4], [0.2, 12.7], [-0.5, 11.3], [-1.6, 9.6], [-3.6, 8], [-6, 6], [-8.6, 4],
  [-8.9, 3.2], [-7.6, 2.9], [-5.2, 3.6], [-3.2, 3.2], [-1, 2.55], [1.2, 2.9], [2.9, 4.2], [3.7, 6.2], [3.65, 8.2], [3.1, 9.8], [3.1, 10.7],
];
const WING: Point[] = [[1.5, 8.6], [0.4, 9.2], [-1.4, 8.8], [-3.6, 7.3], [-6, 5.3], [-7.6, 4.1], [-5.6, 4.1], [-3.4, 3.9], [-1, 3.9], [0.9, 5], [1.8, 6.8]];
/** Rows of scalloped feathers across the wing: from where to where, how many, and how long each is. */
const COVERTS = [{ from: [1.35, 7.5], to: [-1.9, 8.1], count: 4, long: 1.15 }, { from: [1.55, 6.2], to: [-3.1, 6.95], count: 5, long: 1.3 }] as { from: Point; to: Point; count: number; long: number }[];
/** The long feathers that fold along its edge, from root to tip. */
const QUILLS: Point[][] = [[[-0.2, 5], [-3, 4.9], [-6.2, 4.6]], [[-1, 5.6], [-3.6, 5.5], [-5.9, 5]], [[-2, 6.2], [-4, 5.9], [-5.4, 5.45]]];
/** The letter, hung from the beak by a corner. */
const LETTER = { width: 5.6, height: 3.9, turned: -9, from: [4.1, 7.55] as Point };

export function messageBird(easel: Easel) {
  // Legs, one a little behind the other.
  for (const [x, layer] of [[-0.6, 0], [0.9, 0.5]] as const) {
    easel.line([[x, 3.2], [x + 0.25, 0.35]], layer, { ...LINE.edge, violet: 0.7, pen: 1.7 }, true);
    for (const toe of [[1.35, 0.1], [0.95, -0.02], [-0.7, 0.08]] as Point[]) easel.line([[x + 0.25, 0.4], [x + toe[0], toe[1] + 0.05]], layer, { ...LINE.edge, violet: 0.7, pen: 1.3 }, true);
  }
  const body = flowing(BODY, true);
  easel.shape(body, 1, { ...LINE.edge, pen: 1.4, ...STUFF.card });
  // Its tail feathers, and the sheen of its neck.
  for (const [a, b] of [[[-4.6, 5.2], [-8.5, 3.75]], [[-4.4, 4.5], [-8.3, 3.3]], [[-4.6, 3.95], [-7.6, 3.05]]] as Point[][]) easel.line([a, b], 1.4, LINE.part);
  const neck = flowing([[-0.5, 11.2], [0.6, 10.5], [1.8, 10.3], [3.1, 10.6], [3.1, 9.8], [3.4, 9], [1.8, 8.9], [0.2, 9.4], [-1.3, 10]], true);
  easel.shape(neck, 1.3, { ...LINE.part, ...STUFF.violet });
  for (let i = 0; i < 6; i++) easel.line(flowing([[-0.5 + i * 0.62, 10.35 - i * 0.05], [-0.25 + i * 0.62, 9.95 - i * 0.04], [0.1 + i * 0.62, 10.2 - i * 0.03]]), 1.7, LINE.mark);
  easel.shape(flowing(WING, true), 2, { ...LINE.edge, ...STUFF.wood });
  for (const { from, to, count, long } of COVERTS) for (let i = 0; i < count; i++) {
    const wide = (to[0] - from[0]) / count, rise = (to[1] - from[1]) / count, x = from[0] + wide * i, y = from[1] + rise * i;
    easel.line(flowing([[x, y], [x + wide * 0.35 - long * 0.3, y - long * 0.85], [x + wide - long * 0.1, y + rise - long * 0.15]]), 2.4, LINE.part);
  }
  for (const quill of QUILLS) easel.line(flowing(quill), 2.4, LINE.part);
  // The head: eye, cere, beak.
  easel.shape(oval(2.1, 12.3, 0.42, 0.42), 1.6, { ...LINE.part, ...STUFF.paper });
  easel.shape(oval(2.14, 12.3, 0.2, 0.2), 2, { ...LINE.part, ...STUFF.dark });
  easel.shape(flowing([[3.3, 12.5], [4.2, 12.15], [5.15, 11.45], [4.4, 11.45], [3.35, 11.55]], true), 4.6, { ...LINE.edge, pen: 1.1, ...STUFF.lilac });
  easel.line([[3.4, 12], [4.7, 11.6]], 5, LINE.mark, true);
  letter(easel);
  easel.hatch([[-3.2, 3.2], [-1, 2.55], [1.2, 2.9], [2.9, 4.2], [3.7, 6.2]], 1.5, [-0.3, 0.85], 0.4);
}

function letter(easel: Easel) {
  const { width: w, height: h, turned, from: [x, y] } = LETTER;
  easel.turned(turned, [x + 0.5, y + h], () => {
    easel.shape(box(x, y, w, h), 3.4, { ...LINE.edge, ...STUFF.paper });
    easel.line([[x, y], [x + w * 0.42, y + h * 0.5]], 3.7, LINE.mark); easel.line([[x + w, y], [x + w * 0.58, y + h * 0.5]], 3.7, LINE.mark);
    easel.shape([[x, y + h], [x + w * 0.5, y + h * 0.36], [x + w, y + h]], 3.9, { ...LINE.part, pen: 1.15, ...STUFF.paper });
    easel.shape(oval(x + w * 0.5, y + h * 0.4, 0.62, 0.6), 4.3, { ...LINE.edge, pen: 1, ...STUFF.violet, paper: 1 });
    easel.hatch([[x + w, y + 0.1], [x + w, y + h - 0.4]], 3.8, [-0.5, -0.35], 0.4);
  });
}
