// A magnifying glass over a newspaper: the detector of disinformation.

import { arc, box, flowing, oval } from './curves';
import { LINE, STUFF, type Easel } from './easel';

const NEWS = { left: -7.4, foot: 0.1, width: 11, height: 14.2 };
const GLASS = { x: 2.5, y: 7.2, r: 4.2, rim: 0.62 };

export function magnifier(easel: Easel) {
  easel.turned(5, [NEWS.left, NEWS.foot], () => newspaper(easel));
  const { x, y, r, rim } = GLASS;
  // The handle, down to the shelf.
  easel.turned(41, [x, y], () => {
    easel.shape(box(x - 0.45, y - r - rim - 1, 0.9, 1.3), 4, { ...LINE.edge, ...STUFF.card });
    easel.shape(flowing([[x - 0.62, y - r - 1.4], [x + 0.62, y - r - 1.4], [x + 0.88, y - r - 3.2], [x + 0.72, y - r - 4.6], [x, y - r - 5], [x - 0.72, y - r - 4.6], [x - 0.88, y - r - 3.2]], true), 4.4, { ...LINE.edge, pen: 1.4, ...STUFF.violet });
    easel.line(flowing([[x - 0.3, y - r - 1.8], [x - 0.45, y - r - 3.2], [x - 0.3, y - r - 4.4]]), 4.8, LINE.mark);
  });
  easel.shape(oval(x, y, r + rim, r + rim), 4.4, { ...LINE.edge, pen: 1.45, ...STUFF.wood });
  easel.shape(oval(x, y, r, r), 5, { ...LINE.edge, pen: 1.1, paper: 1, violet: 0.12 });
  // What it shows, far larger than on the page: lines, one of them marked.
  const chord = (dy: number) => Math.sqrt(Math.max(0, (r - 0.45) ** 2 - dy * dy));
  for (const [dy, from, to] of [[2.6, -1, 0.7], [1.35, -0.96, 0.96], [-1.55, -0.96, 0.4], [-2.75, -0.9, 0.85]]) easel.line([[x + chord(dy) * from, y + dy], [x + chord(dy) * to, y + dy]], 5.4, { ...LINE.part, pen: 2.3 }, true);
  easel.shape([[x - 2.9, y - 0.72], [x + 2.3, y - 0.72], [x + 2.3, y + 0.62], [x - 2.9, y + 0.62]], 5.3, { ...LINE.shade, violet: 1, paper: 0.85 }, false);
  easel.line([[x - 2.7, y - 0.05], [x + 2.1, y - 0.05]], 5.7, { ...LINE.edge, pen: 2.4 }, true);
  easel.line(flowing([[x - 2.9, y - 0.95], [x - 2.2, y - 0.6], [x - 1.5, y - 0.95], [x - 0.8, y - 0.6], [x - 0.1, y - 0.95], [x + 0.6, y - 0.6], [x + 1.3, y - 0.95], [x + 2.1, y - 0.65]]), 5.8, { ...LINE.edge, violet: 1, pen: 1.2 });
  // The shine on the glass.
  easel.line(arc(x, y, r - 0.55, r - 0.55, 0.3, 0.43), 6, { ...LINE.edge, pen: 1 });
  easel.line(arc(x, y, r - 0.55, r - 0.55, 0.45, 0.475), 6, { ...LINE.edge, pen: 1 });
  easel.hatch(arc(x, y, r + rim, r + rim, 0.86, 1.06), 4.8, [-0.5, 0.05], 0.3);
}

function newspaper(easel: Easel) {
  const { left, foot, width: w, height: h } = NEWS, right = left + w, top = foot + h;
  easel.shape([[left + 0.5, foot], [right + 0.45, foot], [right + 0.45, top - 0.4], [left + 0.5, top - 0.4]], 0, { ...LINE.part, ...STUFF.card });
  easel.shape([[left, foot], [right, foot], [right, top], [left, top]], 0.5, { ...LINE.edge, ...STUFF.paper });
  // Its name, between rules; a headline; a picture; columns.
  const a = left + 0.8, b = right - 0.8, at = (down: number) => top - h * down;
  easel.line([[a + 1.3, at(0.085)], [b - 1.3, at(0.085)]], 0.9, { ...LINE.edge, pen: 3.6 }, true);
  for (const down of [0.15, 0.17]) easel.line([[a, at(down)], [b, at(down)]], 0.9, LINE.mark, true);
  for (const [down, to] of [[0.225, 1], [0.275, 0.72]]) easel.line([[a, at(down)], [a + (b - a) * to, at(down)]], 0.9, { ...LINE.edge, pen: 2.1 }, true);
  const middle = (a + b) / 2;
  easel.shape(box(a, at(0.56), middle - a - 0.3, h * 0.22), 0.9, { ...LINE.part, ...STUFF.lilac });
  easel.line(flowing([[a + 0.1, at(0.52)], [a + 1.2, at(0.44)], [a + 2, at(0.49)], [a + 3, at(0.41)], [middle - 0.4, at(0.5)]]), 1.2, LINE.part);
  easel.ring(oval(a + 3.2, at(0.385), 0.42, 0.42), 1.2, LINE.mark);
  for (const [x0, x1, from] of [[a, middle - 0.3, 0.61], [middle + 0.2, b, 0.34]]) for (let down = from; down < 0.95; down += 0.042) easel.line([[x0, at(down)], [x1 - (easel.roll.chance(0.25) ? easel.roll.between(0.4, 1.8) : 0), at(down)]], 0.9, LINE.mark, true);
}
