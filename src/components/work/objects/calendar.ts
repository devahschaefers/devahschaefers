// A desk calendar on a wire binding, one day ringed: the Raycast extension.

import { box, flowing, oval, roundedBox, type Point } from './curves';
import { LINE, STUFF, type Easel } from './easel';

const CARD = { half: 6.3, foot: 1, high: 11.4, narrower: 0.35 };
const HEAD = 2.7;
const GRID = { across: 7, down: 5 };
/** The day ringed, and the ones with something on them, as [across, down]. */
const RINGED = [4, 2] as const, BUSY = [[1, 0], [2, 1], [5, 1], [0, 2], [2, 3], [3, 3], [6, 3], [1, 4]];
const RINGS = 9;

export function calendar(easel: Easel) {
  const { half, foot, high, narrower } = CARD, top = foot + high, up = half - narrower;
  // The back leg of the tent, and the board under it.
  easel.shape([[-half - 0.1, 0.5], [half + 1.5, 0.5], [up + 0.5, top], [-up, top]], 0, { ...LINE.part, ...STUFF.dark });
  easel.shape(roundedBox(-half - 0.7, 0, half * 2 + 2.4, 1, 0.3), 0.5, { ...LINE.edge, ...STUFF.wood });
  // Months still to come show under this one.
  for (let i = 2; i > 0; i--) easel.shape([[-half + 0.1, foot - i * 0.02 - 0.05], [half + i * 0.24, foot - 0.05], [up + i * 0.2, top], [-up, top]], 1.4 - i * 0.4, { ...LINE.part, ...STUFF.card });
  const curl = 1.9;
  easel.shape([[-half, foot], [half - curl, foot], [half - 0.05, foot + curl], [up, top], [-up, top]], 1.8, { ...LINE.edge, pen: 1.4, ...STUFF.paper });
  easel.shape(flowing([[half - curl, foot], [half - curl + 0.35, foot + 1.3], [half - 0.05, foot + curl], [half - 0.9, foot + 0.75]], true), 2.2, { ...LINE.edge, pen: 1.1, ...STUFF.lilac });
  // The month's band.
  easel.shape([[-up - 0.05, top - HEAD], [up + 0.05, top - HEAD], [up, top], [-up, top]], 2.2, { ...LINE.edge, pen: 1.1, ...STUFF.violet });
  easel.line([[-2.3, top - HEAD * 0.62], [2.3, top - HEAD * 0.62]], 2.6, { ...LINE.edge, pen: 3 }, true);
  for (const s of [-1, 1]) easel.line([[s * 4.1, top - HEAD * 0.42], [s * 4.6, top - HEAD * 0.62], [s * 4.1, top - HEAD * 0.82]], 2.6, LINE.edge, true);
  // The days.
  const left = -half + 0.95, wide = (half * 2 - 1.9) / GRID.across, tall = (high - HEAD - 1.5) / GRID.down, start = top - HEAD - 0.55;
  const cell = (i: number, k: number): Point => [left + wide * (i + 0.5), start - tall * (k + 0.5)];
  for (let k = 0; k < GRID.down; k++) for (let i = 0; i < GRID.across; i++) {
    if (k === 0 && i < 1 || k === GRID.down - 1 && i > 3) continue;
    const [x, y] = cell(i, k), busy = BUSY.some(([a, b]) => a === i && b === k);
    easel.shape(box(x - wide * 0.36, y - tall * 0.33, wide * 0.72, tall * 0.66), 2.2, { ...LINE.mark, ...(busy ? STUFF.lilac : STUFF.paper) });
    easel.line([[x - wide * 0.2, y + tall * 0.12], [x + wide * 0.02, y + tall * 0.12]], 2.6, LINE.fine, true);
  }
  const [rx, ry] = cell(...RINGED);
  easel.shape(box(rx - wide * 0.36, ry - tall * 0.33, wide * 0.72, tall * 0.66), 2.6, { ...LINE.edge, pen: 1, ...STUFF.violet, paper: 1 });
  easel.line(flowing([[rx + 0.95, ry + 0.75], [rx - 0.2, ry + 1.15], [rx - 1.15, ry + 0.2], [rx - 0.6, ry - 0.95], [rx + 0.8, ry - 0.9], [rx + 1.2, ry + 0.2], [rx + 0.3, ry + 1.2]]), 3, { ...LINE.edge, violet: 1, pen: 1.5 });
  // The binding.
  for (let i = 0; i < RINGS; i++) {
    const x = (i / (RINGS - 1) - 0.5) * (up * 2 - 1.6);
    easel.shape(oval(x, top - 0.45, 0.2, 0.2), 2.7, { ...LINE.mark, ...STUFF.dark });
    easel.line(flowing([[x, top - 0.45], [x - 0.36, top + 0.25], [x, top + 0.85], [x + 0.32, top + 0.3], [x + 0.14, top - 0.1]]), 3.1, { ...LINE.edge, pen: 1.15 }, true);
  }
  easel.hatch([[half - 0.05, foot + curl + 0.1], [up + 0.03, top - HEAD - 0.1]], 2.2, [-0.5, -0.4], 0.45);
}
