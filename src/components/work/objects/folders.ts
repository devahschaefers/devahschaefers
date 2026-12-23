// A wooden tray of folders standing in order, tabs stepping across: the
// organizer for messy directories.

import { box, roundedBox, type Point } from './curves';
import { LINE, STUFF, type Easel } from './easel';

const TRAY = { half: 7.6, high: 5.4, plank: 0.7 };
/** Back to front: how high each stands, how far over its tab is (0-1), how it leans. */
const FOLDERS = [{ high: 12.6, tab: 0.02, leans: 0 }, { high: 11.9, tab: 0.25, leans: -0.8 }, { high: 11.1, tab: 0.5, leans: 0.7 }, { high: 10.3, tab: 0.76, leans: -0.4 }, { high: 9.3, tab: 0.13, leans: 0.5 }, { high: 8.4, tab: 0.4, leans: 0 }];
const TAB = { wide: 3.3, high: 1.15, slope: 0.45 };

export function folders(easel: Easel) {
  const { half, high, plank } = TRAY, inner = half - plank;
  easel.shape(box(-half + 0.1, 0.3, half * 2 - 0.2, high + 1), 0, { ...LINE.part, ...STUFF.dark });
  FOLDERS.forEach((folder, i) => {
    const layer = 0.6 + i * 1.05, top = folder.high - TAB.high, left = -inner + 0.25, right = inner - 0.25, from = left + (right - left - TAB.wide) * folder.tab;
    easel.turned(folder.leans, [0, 0], () => {
      // One of them has a sheet standing out of it.
      if (i === 2) {
        easel.shape(box(left + 1, 1, 6.2, top + 0.6), layer - 0.5, { ...LINE.part, ...STUFF.paper });
        for (const y of [0.35, 0.75]) easel.line([[left + 1.5, top + 1.35 - y], [left + 5.9, top + 1.35 - y]], layer - 0.2, LINE.fine);
      }
      const outline: Point[] = [[left, 1], [right, 1], [right, top], [from + TAB.wide, top], [from + TAB.wide - TAB.slope, top + TAB.high], [from + TAB.slope, top + TAB.high], [from, top], [left, top]];
      easel.shape(outline, layer, { ...LINE.edge, pen: 1.1, ...(i % 3 === 1 ? STUFF.violet : i % 3 === 2 ? STUFF.lilac : STUFF.card) });
      easel.shape(box(from + 0.75, top + 0.18, TAB.wide - 1.5, 0.62), layer + 0.35, { ...LINE.shade, ...STUFF.paper });
      easel.line([[from + 1, top + 0.5], [from + TAB.wide - 1.05, top + 0.5]], layer + 0.7, LINE.mark, true);
      easel.line([[left + 0.2, top - 0.32], [right - 0.2, top - 0.32]], layer + 0.3, LINE.fine);
    });
  });
  // The tray: its front, dovetailed into the ends, with a card holder and a grip.
  const front = 7.4;
  easel.shape(box(-half, 0, half * 2, high), front, { ...LINE.edge, pen: 1.4, ...STUFF.wood });
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
    const y = 0.35 + k * 1.32;
    easel.shape([[s * half, y], [s * (half - plank), y - 0.14], [s * (half - plank), y + 0.82], [s * half, y + 0.68]], front + 0.35, { ...LINE.part, paper: 0.14 });
  }
  for (const [y, a, b] of [[4.75, -6.4, 2], [4.35, -1, 6.4], [0.5, -6.3, -1], [0.75, 1, 6.3], [2.4, -6.5, -4.2], [3.1, 4.3, 6.5], [1.5, 4.4, 6.4]]) easel.line([[a, y], [(a + b) / 2, y + 0.12], [b, y - 0.02]], front + 0.35, LINE.shade);
  easel.shape(roundedBox(-3.3, 1.5, 6.6, 2.5, 0.22), front + 0.7, { ...LINE.edge, pen: 1.1, ...STUFF.dark });
  easel.shape(box(-2.9, 1.9, 5.8, 1.7), front + 1.05, { ...LINE.part, ...STUFF.paper });
  for (const [y, long] of [[3.05, 4], [2.45, 2.6]]) easel.line([[-2.4, y], [-2.4 + long, y]], front + 1.4, { ...LINE.mark, pen: 1.1 }, true);
  easel.hatch([[half, 0.1], [half, high - 0.1]], front + 0.7, [-0.8, -0.55]);
}
