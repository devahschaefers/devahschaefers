// A classroom door standing ajar with the light on: the finder of rooms no one
// is using.

import { arc, box, oval, type Point } from './curves';
import { LINE, STUFF, type Easel } from './easel';

const FRAME = { half: 5, high: 16.6, jamb: 0.95, step: 0.75 };
/** The door is hung on the left and swung toward you, so its free edge is nearer and stands taller. */
const LEAF = { hinge: -FRAME.half + FRAME.jamb, edge: 1.35, thick: 0.5, foot: [0.9, 0.12] as Point, top: [15.6, 16.35] as Point };
/** The letters on the card, as strokes in a box 1 wide and 1 high. */
const LETTERS: Point[][][] = [
  [arc(0.5, 0.5, 0.42, 0.5, 0, 1)],
  [[[0.12, 0], [0.12, 1], [0.62, 1], [0.88, 0.86], [0.88, 0.6], [0.62, 0.46], [0.12, 0.46]]],
  [[[0.86, 1], [0.14, 1], [0.14, 0], [0.86, 0]], [[0.14, 0.52], [0.7, 0.52]]],
  [[[0.12, 0], [0.12, 1], [0.88, 0], [0.88, 1]]],
];

export function openDoor(easel: Easel) {
  const { half, high, jamb, step } = FRAME, { hinge, edge, thick, foot, top } = LEAF;
  easel.shape(box(-half - 0.8, 0, half * 2 + 1.6, step), 3, { ...LINE.edge, ...STUFF.wood });
  easel.shape(box(-half, step, half * 2, high - step), 0, { ...LINE.edge, pen: 1.4, ...STUFF.wood });
  easel.shape(box(-half - 0.5, high - 0.2, half * 2 + 1, 0.95), 0.5, { ...LINE.edge, ...STUFF.wood });
  // The room behind it, lit.
  easel.shape(box(hinge, step, (half - jamb) * 2, high - step - jamb), 0.5, { ...LINE.part, paper: 1, violet: 0.35 });
  const right = half - jamb;
  easel.line([[edge, step + 2.4], [right, step + 1.7]], 0.9, LINE.part, true);
  // A corner of a desk and a chair can be seen in there.
  easel.shape([[1.6, 5.4], [right, 5.7], [right, 5.1], [1.6, 4.8]], 1.1, { ...LINE.part, ...STUFF.wood });
  easel.line([[right - 0.5, 5.2], [right - 0.5, 2.3]], 1.1, LINE.part, true);
  easel.shape(box(2.1, 6.9, 1.35, 1.5), 1, { ...LINE.mark, ...STUFF.lilac });
  easel.line([[2.3, 6.9], [2.3, 5.5]], 1, LINE.mark, true); easel.line([[3.25, 6.9], [3.25, 5.6]], 1, LINE.mark, true);
  for (const [x, y] of [[0.4, 13.6], [0.9, 12.2]]) easel.line([[edge + x, y], [edge + x + 1.2, y + 1.1]], 1, { ...LINE.shade, violet: 0.6 });

  // The leaf: `across` 0 at the hinge, 1 at its free edge; `up` 0-1.
  const on = (across: number, up: number): Point => { const low = foot[0] + (foot[1] - foot[0]) * across, tall = top[0] + (top[1] - top[0]) * across; return [hinge + (edge - hinge) * across, low + (tall - low) * up]; };
  const panel = (a: number, b: number, c: number, d: number): Point[] => [on(a, c), on(b, c), on(b, d), on(a, d)];
  easel.shape(panel(0, 1, 0, 1), 4, { ...LINE.edge, pen: 1.4, ...STUFF.card });
  const [low, tall] = [on(1, 0), on(1, 1)];
  easel.shape([low, [low[0] + thick, low[1] + 0.1], [tall[0] + thick, tall[1] - 0.1], tall], 4, { ...LINE.edge, pen: 1.1, ...STUFF.dark });
  // Its window, wired glass, with the light coming through.
  easel.shape(panel(0.2, 0.8, 0.57, 0.9), 4.4, { ...LINE.part, pen: 1.1, paper: 1, violet: 0.35 });
  for (const q of [0.35, 0.5, 0.65]) easel.line([on(q, 0.57), on(q, 0.9)], 4.7, LINE.shade, true);
  for (const q of [0.65, 0.735, 0.82]) easel.line([on(0.2, q), on(0.8, q)], 4.7, LINE.shade, true);
  easel.shape(panel(0.17, 0.83, 0.08, 0.27), 4.4, { ...LINE.part, ...STUFF.wood });
  easel.ring(panel(0.24, 0.76, 0.105, 0.245), 4.7, LINE.fine);
  easel.shape(oval(...on(0.88, 0.43), 0.36, 0.4), 5, { ...LINE.edge, pen: 1.1, ...STUFF.paper });
  for (const up of [0.15, 0.83]) easel.shape(box(hinge - 0.22, on(0, up)[1], 0.44, 1), 4.6, { ...LINE.mark, ...STUFF.dark });
  // The card on its string.
  const nail = on(0.46, 0.53);
  easel.line([[nail[0] - 1.25, nail[1] - 1.05], nail, [nail[0] + 1.25, nail[1] - 1.05]], 5.2, LINE.mark, true);
  easel.shape(box(nail[0] - 1.95, nail[1] - 2.75, 3.9, 1.75), 5.2, { ...LINE.edge, pen: 1.1, ...STUFF.dark });
  LETTERS.forEach((strokes, i) => { for (const stroke of strokes) easel.line(stroke.map(([x, y]): Point => [nail[0] - 1.65 + i * 0.86 + x * 0.68, nail[1] - 2.35 + y * 0.95]), 5.6, { ...LINE.edge, violet: 0.3 }, true); });
  easel.hatch([[half, step + 0.2], [half, high - 0.4]], 0.4, [-0.5, -0.4], 0.45);
  easel.hatch([on(0.98, 0.02), on(0.98, 0.4)], 4.6, [-0.7, -0.5], 0.42);
}
