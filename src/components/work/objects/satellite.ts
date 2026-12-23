// A small satellite on a wire stand, its panels out: CubeSat.

import { arc, oval, type Point } from './curves';
import { LINE, STUFF, type Easel } from './easel';

/** The cube's front, and how far its side and top go back, to the right and up. */
const CUBE = { size: 6, back: [2, 1.5] as Point };
const PANEL = { long: 6.4, high: 4.3, cells: 4, slant: 0.9 };
const MIDDLE: Point = [0, 9.4];
const TILT = 11;

export function satellite(easel: Easel) {
  // A turned foot and a bent wire.
  easel.shape(arc(0, 0, 3.4, 1, 0, 0.5), 0, { ...LINE.edge, ...STUFF.wood });
  easel.line([[-3.1, 0.12], [3.1, 0.12]], 0.4, LINE.mark, true);
  easel.line([[0, 0.9], [0.1, 3], [0.3, MIDDLE[1] - 2]], 0.4, { ...LINE.edge, pen: 1.8 }, true);
  easel.turned(TILT, MIDDLE, () => {
    const [cx, cy] = MIDDLE, half = CUBE.size / 2, [bx, by] = CUBE.back, left = cx - half - bx / 2, foot = cy - half - by / 2, right = left + CUBE.size, top = foot + CUBE.size;
    // Whips of the antenna, sprung out of the top corners.
    for (const [x, y, dx, dy] of [[left + 0.6, top + 0.4, -3, 3.4], [right + 1.1, top + 1.2, 2.8, 3.1]]) easel.line([[x, y], [x + dx * 0.5, y + dy * 0.56], [x + dx, y + dy]], 1, { ...LINE.edge, pen: 1.2 }, true);
    panel(easel, [left - 0.7, cy], -1);
    panel(easel, [right + bx + 0.1, cy + 0.4], 1);
    for (const [x, y] of [[left - 0.7, cy], [right + bx - 0.5, cy + 0.4]]) easel.shape([[x, y - 0.35], [x + 0.9, y - 0.35], [x + 0.9, y + 0.35], [x, y + 0.35]], 1.8, { ...LINE.part, ...STUFF.dark });
    // Top, side, front.
    easel.shape([[left, top], [right, top], [right + bx, top + by], [left + bx, top + by]], 2, { ...LINE.edge, ...STUFF.wood });
    easel.shape([[right, foot], [right + bx, foot + by], [right + bx, top + by], [right, top]], 2, { ...LINE.edge, ...STUFF.dark });
    easel.shape([[left, foot], [right, foot], [right, top], [left, top]], 2.4, { ...LINE.edge, pen: 1.45, ...STUFF.card });
    for (let k = 1; k < 4; k++) easel.line([[right + 0.2, foot + k * 1.5 + 0.1], [right + bx - 0.2, foot + k * 1.5 + by - 0.2]], 2.4, LINE.shade);
    easel.ring([[left + 0.45, foot + 0.45], [right - 0.45, foot + 0.45], [right - 0.45, top - 0.45], [left + 0.45, top - 0.45]], 2.8, LINE.mark);
    for (const [x, y] of [[left + 0.9, foot + 0.9], [right - 0.9, foot + 0.9], [left + 0.9, top - 0.9], [right - 0.9, top - 0.9]]) easel.ring(oval(x, y, 0.14, 0.14), 2.8, LINE.mark);
    // The camera it looks down with.
    const eye: Point = [(left + right) / 2, (foot + top) / 2];
    easel.shape(oval(...eye, 1.95, 1.95), 3.2, { ...LINE.edge, ...STUFF.wood });
    easel.shape(oval(...eye, 1.4, 1.4), 3.6, { ...LINE.edge, pen: 1.1, ...STUFF.dark });
    easel.shape(oval(...eye, 0.75, 0.75), 4, { ...LINE.part, ...STUFF.violet });
    easel.line(arc(...eye, 1.08, 1.08, 0.28, 0.45), 4, { ...LINE.edge, pen: 1 });
    easel.hatch([[right, foot + 0.1], [right, top - 0.2]], 2.7, [-0.5, -0.4], 0.4);
  });
}

/** A wing of solar cells out to one side (-1 left, 1 right) from its hinge. */
function panel(easel: Easel, [x, y]: Point, side: -1 | 1) {
  const { long, high, cells, slant } = PANEL;
  const at = (out: number, up: number): Point => [x + side * long * out, y + (up - 0.5) * high + slant * out * side * 0.35];
  easel.shape([at(0, 0), at(1, 0), at(1, 1), at(0, 1)], 1.2, { ...LINE.edge, ...STUFF.violet });
  for (let i = 1; i < cells; i++) easel.line([at(i / cells, 0), at(i / cells, 1)], 1.6, { ...LINE.part, pen: 1.1 }, true);
  easel.line([at(0, 0.5), at(1, 0.5)], 1.6, { ...LINE.part, pen: 1.1 }, true);
  for (let i = 0; i < cells; i++) for (const row of [0, 0.5]) {
    easel.line([at((i + 0.25) / cells, row + 0.1), at((i + 0.7) / cells, row + 0.4)], 1.6, LINE.shade);
    easel.line([at((i + 0.55) / cells, row + 0.1), at((i + 0.8) / cells, row + 0.26)], 1.6, LINE.fine);
  }
}
