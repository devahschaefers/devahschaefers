// A wooden head wearing an electrode cap, its wires gathered at the back: the
// EEG gait decoder. The plinth it stands on has the trace it gives.

import { arc, flowing, oval, roundedBox, strip, type Point } from './curves';
import { LINE, STUFF, type Easel } from './easel';

const PLINTH = { half: 5.2, high: 2.7 };
/** Round the head from the nape, over the skull and down the face to the throat. */
const PROFILE: Point[] = [
  [-2.3, 2.7], [-2.2, 4.3], [-2.9, 5.8], [-4.8, 7.9], [-5.7, 10.4], [-5.2, 13.2], [-3.4, 15.3], [-0.6, 16.2], [2.2, 15.6], [3.9, 13.8], [4.45, 11.9], [4.3, 10.9],
  [4.25, 10.4], [4.8, 9.4], [5.4, 8.6], [5.2, 8.25], [4.5, 8.1], [4.75, 7.55], [4.35, 7.2], [4.6, 6.75], [4.1, 6.2], [4.15, 5.5], [3.6, 4.85], [2.5, 4.75], [1.6, 4.5], [1.35, 3.6], [1.7, 2.7],
];
/** The rim of the cap, from the brow round over the ear to the nape. */
const RIM: Point[] = [[4.62, 12.1], [3, 11.3], [1.2, 10.9], [-0.6, 10.3], [-2.2, 9.1], [-3.4, 7.6], [-4.9, 7.4]];
const CROWN: Point[] = [[-4.9, 7.4], [-6, 10.4], [-5.5, 13.5], [-3.6, 15.7], [-0.6, 16.65], [2.4, 16], [4.15, 14.1], [4.62, 12.1]];
const ELECTRODES: Point[] = [[3, 13.4], [1.5, 15], [-1.2, 15.4], [-3.6, 13.9], [0.7, 12.6], [-1.8, 12.6], [-4.4, 11.3], [-3.2, 9.8]];
/** Where the wires come together. */
const GATHER: Point = [-6.6, 13.6];
/** One beat after another, up and down in shares of the plinth's height. */
const TRACE = [0, 0.1, -0.12, 0.5, -0.62, 0.3, -0.08, 0.06, 0, 0.12, -0.3, 0.72, -0.5, 0.22, -0.1, 0.05, 0.02, -0.06, 0.34, -0.4, 0.16, 0];

export function electrodeHead(easel: Easel) {
  // The wires go down behind it to the plinth.
  const cable = flowing([GATHER, [-7.7, 11.4], [-7.4, 7.2], [-6.6, 4], [-5, 1.5]]);
  easel.shape(strip(cable, 0.26), 0, { ...LINE.part, ...STUFF.dark });

  const { half, high } = PLINTH;
  easel.shape(roundedBox(-half, 0, half * 2, high, 0.35), 1, { ...LINE.edge, ...STUFF.wood });
  easel.shape(roundedBox(-half + 0.7, 0.55, half * 2 - 1.4, high - 1.1, 0.2), 2, { ...LINE.part, ...STUFF.dark });
  easel.line(TRACE.map((up, i): Point => [-half + 1 + ((half * 2 - 2) * i) / (TRACE.length - 1), high / 2 + up * (high - 1.6)]), 2.4, { ...LINE.edge, violet: 1, pen: 1.1 }, true);

  const head = flowing(PROFILE);
  easel.shape(head, 3, { ...LINE.edge, ...STUFF.wood });
  // Turned wood: its grain runs down the cheek and round the jaw.
  for (const grain of [[[2.9, 10.3], [3.1, 8.6], [2.6, 6.8], [1.2, 5.6]], [[1.8, 10.2], [1.9, 8.4], [1.2, 6.6], [-0.2, 5.4]], [[-0.6, 6.4], [-1.2, 5], [-1.1, 3]], [[0.5, 5.2], [0.2, 4.2], [0.4, 3]]] as Point[][]) easel.line(flowing(grain), 3.2, LINE.fine);
  easel.line(flowing([[3.95, 9.9], [3.4, 10.05], [2.9, 9.8]]), 3.3, LINE.part);
  easel.line(flowing([[4.3, 7.2], [3.8, 7.25], [3.4, 7.05]]), 3.3, LINE.mark);
  // Ear.
  easel.shape(flowing([[-0.3, 9.4], [0.3, 8.9], [0.2, 8], [-0.4, 7.2], [-0.9, 7.1], [-1.1, 8.2], [-1, 9.1]], true), 4, { ...LINE.part, ...STUFF.wood });
  easel.line(arc(-0.35, 8.4, 0.35, 0.65, -0.1, 0.45), 4.3, LINE.mark);

  const rim = flowing(RIM);
  easel.shape([...rim, ...flowing(CROWN)], 5, { ...LINE.edge, ...STUFF.lilac });
  easel.line(rim.map(([x, y]): Point => [x - 0.06, y + 0.55]).slice(1, -2), 5.3, LINE.mark);
  easel.line(flowing([[-0.1, 10.5], [1, 8], [2.7, 4.9]]), 4.2, { ...LINE.part, violet: 0.6 });
  // The net the electrodes are held in.
  for (const [a, b] of [[0, 4], [1, 4], [2, 5], [3, 5], [4, 5], [5, 6], [5, 7], [3, 6], [0, 1], [1, 2], [2, 3], [6, 7]]) easel.line([ELECTRODES[a], ELECTRODES[b]], 5.2, { ...LINE.shade, violet: 0.6 });
  ELECTRODES.forEach(([x, y], i) => {
    const pull = 0.35 + 0.05 * i;
    easel.line(flowing([[x, y], [x + (GATHER[0] - x) * pull, y + (GATHER[1] - y) * pull + 1.5 - i * 0.16], [GATHER[0] + 0.3, GATHER[1] + 0.2]]), 6, { ...LINE.mark, pen: 0.85 });
  });
  for (const [x, y] of ELECTRODES) {
    easel.shape(oval(x, y, 0.72, 0.72), 7, { ...LINE.edge, pen: 1.05, ...STUFF.paper });
    easel.shape(oval(x, y, 0.28, 0.28), 7.6, { ...LINE.mark, ...STUFF.dark });
  }
  easel.shape(oval(GATHER[0], GATHER[1], 0.5, 0.42), 7, { ...LINE.part, ...STUFF.dark });
  easel.hatch([[1.6, 2.9], [1.35, 3.6], [1.6, 4.5], [2.5, 4.75], [3.6, 4.85]], 3.2, [-0.9, -0.5]);
  easel.hatch([[half - 0.1, 0.1], [half - 0.1, high - 0.2]], 1.3, [-0.45, -0.4]);
}
