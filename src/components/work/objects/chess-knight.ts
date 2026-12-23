// A chess knight: the coach that finds positions like yours.

import { arc, flowing, mirrored, oval, type Point } from './curves';
import { LINE, STUFF, type Easel } from './easel';

/** The turned foot, its right side from the shelf up. */
const FOOT: Point[] = [[4.6, 0], [4.7, 0.5], [4.55, 1.05], [4.1, 1.3], [4.1, 1.75], [3.75, 2.3], [3, 2.75], [2.5, 3.5], [2.45, 3.9], [2.95, 4.05], [3.05, 4.4], [2.9, 4.75], [2.4, 4.9]];
/** The horse, from the front of its chest up over the ears and down its neck. */
const HORSE: Point[] = [
  [-2.35, 4.8], [-2.75, 6.1], [-2.35, 7.7], [-1.2, 9.1], [-0.75, 9.9], [-1.3, 10.25], [-2.6, 9.85], [-3.8, 9.15], [-4.55, 9.05], [-5.15, 9.5], [-5.35, 10.3], [-5.1, 11.1], [-4.4, 12],
  [-3.5, 13.3], [-2.75, 14.5], [-2.15, 15.3], [-1.95, 16.1], [-1.55, 17.2], [-0.85, 16.1], [-0.35, 15.75], [0.95, 15.3], [2.35, 14], [3.35, 12], [3.65, 9.6], [3.3, 7.2], [2.7, 5.8], [2.35, 4.8],
];
/** The last points of it run down the back of the neck. */
const DOWN_THE_NECK = 6;
/** Locks of the mane: where each leaves the crest, and how far down the neck it lies. */
const LOCKS: [Point, Point, Point][] = [
  [[0.1, 15.5], [-0.35, 14.2], [0.35, 13]], [[1.35, 14.95], [0.6, 13.4], [1.15, 11.9]], [[2.4, 13.9], [1.35, 12.3], [1.7, 10.6]],
  [[3.05, 12.7], [1.9, 11], [2, 9.2]], [[3.5, 11.2], [2.25, 9.7], [2.2, 7.9]], [[3.6, 9.7], [2.5, 8.3], [2.2, 6.6]], [[3.45, 8.2], [2.5, 7], [2, 5.6]],
];

export function chessKnight(easel: Easel) {
  easel.shape(mirrored(FOOT), 0, { ...LINE.edge, ...STUFF.wood });
  for (const [y, half] of [[1.3, 4.1], [2.3, 3.75], [3.95, 2.6], [4.75, 2.9]]) easel.line(flowing([[-half, y], [0, y - 0.22], [half, y]]), 0.4, LINE.part, true);
  easel.hatch([[4.6, 0.2], [4.55, 1.05], [4.1, 1.75], [3.75, 2.3], [2.5, 3.5], [2.45, 3.9]], 0.4, [-0.95, -0.12], 0.26);

  const horse = flowing(HORSE);
  easel.shape(horse, 1.2, { ...LINE.edge, pen: 1.45, ...STUFF.lilac });
  // The far ear shows past the near one.
  const farEar = flowing([[-1.2, 15.4], [-0.5, 17], [0.15, 16.2], [0.3, 15.2]]);
  easel.shape(farEar, 0.1, { ...LINE.edge, ...STUFF.wood }, false);
  easel.line(farEar, 0.1, { ...LINE.edge, pen: 1.1 }, true);
  easel.line(flowing([[-1.75, 15.6], [-1.5, 16.5], [-1.2, 15.7]]), 1.6, LINE.mark);
  // Its mane, lock by lock.
  LOCKS.forEach(([root, bend, tip], i) => {
    easel.line(flowing([root, bend, tip]), 1.6, LINE.part);
    easel.line(flowing([[root[0] - 0.3, root[1] + 0.05], [bend[0] + 0.35, bend[1] + 0.1], [tip[0] + 0.4, tip[1] + 0.5]]), 1.6, i % 2 ? LINE.fine : LINE.shade);
  });
  // Cheek, eye, nostril and mouth.
  easel.line(flowing([[-0.75, 9.95], [0.1, 10.7], [0.15, 11.9], [-0.55, 12.9]]), 1.6, LINE.part);
  easel.line(flowing([[-2.9, 14.1], [-2.35, 14], [-1.8, 13.5]]), 1.6, LINE.part);
  easel.shape(flowing([[-2.95, 13.25], [-2.35, 13.6], [-1.75, 13.15], [-2.35, 12.9]], true), 1.7, { ...LINE.part, ...STUFF.dark });
  easel.shape(oval(-2.35, 13.25, 0.2, 0.22), 2.1, { ...LINE.mark, paper: 1 });
  easel.shape(oval(-4.75, 10.55, 0.24, 0.34), 1.7, { ...LINE.mark, ...STUFF.dark });
  easel.line(flowing([[-5.2, 9.65], [-4.3, 9.85], [-3.4, 10.2]]), 1.6, LINE.part);
  easel.line(flowing([[-3.8, 11.9], [-3, 11.3], [-2.5, 10.6]]), 1.6, LINE.shade);
  // A bridle, for the look of it.
  easel.line(flowing([[-4.35, 12.05], [-3.75, 10.9], [-3.5, 9.35]]), 1.7, { ...LINE.part, violet: 0.9 });
  easel.line(flowing([[-3.75, 10.9], [-2.2, 11.6], [-0.35, 12.7]]), 1.7, { ...LINE.part, violet: 0.9 });
  easel.line(arc(-3.75, 10.9, 0.28, 0.28, 0, 1), 1.9, { ...LINE.edge, pen: 1 });
  easel.hatch(flowing(HORSE.slice(-DOWN_THE_NECK)), 1.5, [-0.7, -0.62], 0.36);
}
