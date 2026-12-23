// A chip stood up on its pins, with a bolt on its die: the power model for
// chip designs.

import { arc, box, oval, roundedBox, type Point } from './curves';
import { LINE, STUFF, type Easel } from './easel';

const PINS = { each: 7, wide: 0.72, long: 1.55 };
const BODY = { size: 10.2, foot: PINS.long - 0.1 };
const DIE = 4.6;
const BOLT: Point[] = [[0.75, 2], [-1.25, -0.25], [-0.1, -0.25], [-0.75, -2], [1.25, 0.35], [0.1, 0.35]];
/** Traces from the die to the pins, as steps from its edge: out, then slanting, then out again; and the pin they end at. */
const TRACES = [{ from: -1.6, to: -3 }, { from: -0.8, to: -1.5 }, { from: 0, to: 0 }, { from: 0.8, to: 1.5 }, { from: 1.6, to: 3 }];

export function chip(easel: Easel) {
  const { size, foot } = BODY, half = size / 2, middle: Point = [0, foot + half];
  const pitch = (size - 1.4) / PINS.each;
  // Pins out of all four sides, each with its bend.
  for (let side = 0; side < 4; side++) easel.turned(side * 90, middle, () => {
    for (let i = 0; i < PINS.each; i++) {
      const x = (i - (PINS.each - 1) / 2) * pitch;
      easel.shape(box(x - PINS.wide / 2, foot - PINS.long, PINS.wide, PINS.long + 0.4), 0, { ...LINE.part, pen: 1.05, ...STUFF.paper });
      easel.line([[x - PINS.wide / 2, foot - PINS.long * 0.45], [x + PINS.wide / 2, foot - PINS.long * 0.45]], 0.4, LINE.mark, true);
    }
  });
  easel.shape(roundedBox(-half, foot, size, size, 0.5), 1.4, { ...LINE.edge, pen: 1.45, ...STUFF.dark });
  easel.ring(roundedBox(-half + 0.45, foot + 0.45, size - 0.9, size - 0.9, 0.35), 1.7, LINE.shade);
  easel.shape(oval(-half + 1.35, foot + size - 1.35, 0.42, 0.42), 2, { ...LINE.part, ...STUFF.card });
  // The traces, each with a pad where it ends.
  for (let side = 0; side < 4; side++) easel.turned(side * 90, middle, () => {
    for (const { from, to } of TRACES) {
      const start = middle[1] - DIE / 2, end = foot + 0.95;
      easel.line([[from, start], [from, start - 0.55], [to * 0.9, end + 0.55], [to * 0.9, end + 0.15]], 1.9, { ...LINE.mark, violet: 0.55 }, true);
      easel.shape(oval(to * 0.9, end, 0.2, 0.2), 2.1, { ...LINE.mark, violet: 0.55, paper: 0.5 });
    }
  });
  easel.shape(box(-DIE / 2, middle[1] - DIE / 2, DIE, DIE), 2.4, { ...LINE.edge, ...STUFF.lilac });
  easel.ring(box(-DIE / 2 + 0.3, middle[1] - DIE / 2 + 0.3, DIE - 0.6, DIE - 0.6), 2.7, LINE.fine);
  easel.shape(BOLT.map(([x, y]): Point => [x, middle[1] + y]), 3.4, { ...LINE.edge, violet: 0.25, paper: 1 });
  easel.hatch([[half, foot + 0.3], [half, foot + size - 0.6]], 1.8, [-0.7, -0.5]);
  easel.line(arc(-half + 0.5, foot + 0.5, 0.5, 0.5, 0.5, 0.75), 1.8, LINE.mark);
}
