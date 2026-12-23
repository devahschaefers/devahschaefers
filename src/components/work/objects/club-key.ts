// A stack of applications tied with string, and the key to the club leaning
// on it: Open Project's internal platform.

import { arc, box, flowing, oval, type Point } from './curves';
import { LINE, STUFF, type Easel } from './easel';

const STACK = { left: -3.6, width: 10.6, sheets: 12, sheet: 0.56 };
const KEY = { foot: [-6.4, 0.45] as Point, leans: -19, long: 11.4, half: 0.5 };

export function clubKey(easel: Easel) {
  const { roll } = easel, { left, width, sheets, sheet } = STACK, high = sheets * sheet;
  for (let i = 0; i < sheets; i++) {
    const shift = roll.about(0.42), out = roll.between(-0.15, 0.3), y = i * sheet, tilt = roll.about(0.08);
    const ends: Point[] = [[left + shift - out, y], [left + width + shift, y + tilt * 0.3], [left + width + shift, y + sheet + tilt], [left + shift - out, y + sheet]];
    easel.shape(ends, i * 0.12, { ...(i === 0 || i === sheets - 1 ? LINE.edge : LINE.part), paper: i % 4 === 2 ? 0.6 : 0.92, violet: i % 4 === 2 ? 0.6 : 0 });
    if (i % 2) easel.line([[left + shift + 0.5, y + sheet * 0.5], [left + width + shift - roll.between(1, 5), y + sheet * 0.5]], i * 0.12 + 0.3, LINE.fine);
  }
  // The top one curls up at its corner; there is writing on it.
  easel.shape(flowing([[left + width - 3, high], [left + width - 1, high + 0.12], [left + width + 0.5, high + 0.9], [left + width + 0.1, high + 0.1], [left + width - 0.6, high - 0.05]], true), 1.9, { ...LINE.part, ...STUFF.paper });
  // String round it, tied in a bow.
  const knot: Point = [2.4, high + 0.1];
  for (const x of [-0.16, 0.16]) easel.line(flowing([[knot[0] + x, high], [knot[0] + x + 0.06, high / 2], [knot[0] + x, 0]]), 2.6, { ...LINE.edge, pen: 1 }, true);
  for (const s of [-1, 1]) {
    easel.shape(flowing([knot, [knot[0] + s * 1, high + 1.5], [knot[0] + s * 2.3, high + 1.75], [knot[0] + s * 2.5, high + 0.85], [knot[0] + s * 1.2, high + 0.3]], true), 2.6, { ...LINE.edge, pen: 1.05, ...STUFF.violet });
    easel.line(flowing([knot, [knot[0] + s * 0.8, high - 0.7], [knot[0] + s * 1.5, high - 1.1], [knot[0] + s * 1.7, high - 1.9]]), 2.8, { ...LINE.edge, pen: 1, violet: 0.8 });
  }
  easel.shape(oval(knot[0], knot[1] + 0.1, 0.5, 0.42), 3.1, { ...LINE.edge, pen: 1.05, ...STUFF.violet });
  easel.hatch([[left + width, 0.1], [left + width + 0.1, high - 0.3]], 1.9, [-0.75, -0.3], 0.34);
  key(easel);
}

/** An old key, its bow cut like the clubs in a pack of cards. */
function key(easel: Easel) {
  const { foot: [x, y], leans, long, half } = KEY;
  easel.turned(leans, [x, y], () => {
    // The wards at the foot.
    const wards: Point[] = [[x + half * 0.8, y + 0.6], [x + 2.6, y + 0.6], [x + 2.6, y + 1.5], [x + 1.9, y + 1.5], [x + 1.9, y + 2.05], [x + 2.9, y + 2.05], [x + 2.9, y + 3.4], [x + half * 0.8, y + 3.4]];
    easel.shape(wards, 4, { ...LINE.edge, ...STUFF.card });
    easel.shape([[x - half, y], [x + half, y], [x + half * 0.85, y + long], [x - half * 0.85, y + long]], 4.4, { ...LINE.edge, ...STUFF.card });
    easel.line([[x - half * 0.2, y + 0.5], [x - half * 0.2, y + long - 1]], 4.7, LINE.fine);
    for (const h of [3.9, 4.5, long - 1.2]) easel.shape(box(x - half * 1.55, y + h, half * 3.1, 0.42), 4.9, { ...LINE.part, ...STUFF.card });
    const r = 1.55, middle = y + long + 1.3;
    const lobes: Point[] = [[x - 1.6, middle], [x + 1.6, middle], [x, middle + 2.45]];
    // One outline round the three lobes: the part of each that is outside the other two.
    easel.shape([...arc(lobes[1][0], lobes[1][1], r, r, -0.34, 0.2), ...arc(lobes[2][0], lobes[2][1], r, r, -0.09, 0.59), ...arc(lobes[0][0], lobes[0][1], r, r, 0.3, 0.84)], 5, { ...LINE.edge, ...STUFF.card });
    for (const [cx, cy] of lobes) {
      easel.shape(oval(cx, cy, r * 0.52, r * 0.52), 5.4, { ...LINE.part, ...STUFF.dark });
      easel.line(arc(cx, cy, r * 0.76, r * 0.76, 0.3, 0.52), 5.4, LINE.fine);
    }
    easel.hatch([[x + half * 0.95, y + 4.9], [x + half * 0.85, y + long - 1.4]], 4.7, [-0.42, -0.35], 0.34);
  });
}
