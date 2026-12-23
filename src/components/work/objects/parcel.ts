// A parcel tied with string, for a piece of work that has no drawing of its
// own yet.

import { box, flowing, oval, type Point } from './curves';
import { LINE, STUFF, type Easel } from './easel';

const PARCEL = { half: 5.6, high: 8.4 };

export function parcel(easel: Easel) {
  const { half, high } = PARCEL, knot: Point = [0.8, high * 0.55];
  easel.shape(box(-half, 0, half * 2, high), 0, { ...LINE.edge, pen: 1.4, ...STUFF.card });
  for (const s of [-1, 1]) easel.line([[s * half, high], [s * (half - 2), high - 1.5], [s * (half - 2), 0.2]], 0.4, LINE.mark);
  for (const off of [-0.16, 0.16]) {
    easel.line([[knot[0] + off, 0], [knot[0] + off, high]], 0.8, LINE.edge, true);
    easel.line([[-half, knot[1] + off], [half, knot[1] + off]], 0.8, LINE.edge, true);
  }
  for (const s of [-1, 1]) {
    easel.shape(flowing([knot, [knot[0] + s, knot[1] + 1.4], [knot[0] + s * 2.4, knot[1] + 1.5], [knot[0] + s * 2.4, knot[1] + 0.5], [knot[0] + s, knot[1] + 0.1]], true), 1.4, { ...LINE.edge, pen: 1.1, ...STUFF.violet });
    easel.line(flowing([knot, [knot[0] + s * 0.9, knot[1] - 1], [knot[0] + s * 1.6, knot[1] - 2.2]]), 1.4, { ...LINE.edge, violet: 0.8 });
  }
  easel.shape(oval(...knot, 0.5, 0.45), 1.9, { ...LINE.edge, ...STUFF.violet });
  easel.hatch([[half, 0.1], [half, high - 0.2]], 0.4, [-0.8, -0.55]);
}
