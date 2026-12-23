// A page being gone over with a pencil, one line struck out and written
// again: the agent that edits resumes.

import { flowing, oval, type Point } from './curves';
import { LINE, STUFF, type Easel } from './easel';

const PAGE = { left: -5.4, foot: 0.15, width: 10.2, height: 14 };
/** The top right corner is turned down by this much. */
const FOLD = 2;
/** Lines of writing from the top: how far down the page, where they start and how long they are, in shares; a heading is heavier. */
const WRITING: { down: number; from: number; long: number; heading?: boolean; bullet?: boolean }[] = [
  { down: 0.26, from: 0, long: 0.4, heading: true },
  { down: 0.33, from: 0.08, long: 0.86, bullet: true }, { down: 0.39, from: 0.08, long: 0.78, bullet: true },
  { down: 0.48, from: 0, long: 0.32, heading: true },
  { down: 0.55, from: 0.08, long: 0.82, bullet: true }, { down: 0.67, from: 0.08, long: 0.7, bullet: true },
  { down: 0.76, from: 0, long: 0.36, heading: true },
  { down: 0.83, from: 0.08, long: 0.84, bullet: true }, { down: 0.89, from: 0.08, long: 0.62, bullet: true },
];
/** The line that is being changed. */
const EDITED = 4;
const MARGIN = 1.1;

export function resumePage(easel: Easel) {
  const { left, foot, width, height } = PAGE, right = left + width, top = foot + height, inner = width - MARGIN * 2;
  easel.turned(4, [left, foot], () => {
    // A second sheet behind it.
    easel.turned(5, [left, foot], () => easel.shape([[left, foot], [right, foot], [right, top], [left, top]], 0, { ...LINE.part, ...STUFF.card }));
    easel.shape([[left, foot], [right, foot], [right, top - FOLD], [right - FOLD, top], [left, top]], 1, { ...LINE.edge, ...STUFF.paper });
    easel.shape([[right - FOLD, top], [right - FOLD + 0.15, top - FOLD + 0.1], [right, top - FOLD]], 2, { ...LINE.part, ...STUFF.lilac });
    const at = (down: number) => top - height * down, start = left + MARGIN;
    // The name, and a line of addresses.
    easel.line([[start, at(0.105)], [start + inner * 0.56, at(0.105)]], 1.4, { ...LINE.edge, pen: 3 }, true);
    for (const [from, to] of [[0, 0.22], [0.28, 0.5], [0.56, 0.72]]) easel.line([[start + inner * from, at(0.175)], [start + inner * to, at(0.175)]], 1.4, LINE.mark, true);
    WRITING.forEach(({ down, from, long, heading, bullet }, i) => {
      const y = at(down), a = start + inner * from, b = a + inner * long * (1 - from);
      easel.line([[a, y], [b, y]], 1.4, heading ? { ...LINE.edge, pen: 1.7 } : i === EDITED ? { ...LINE.mark } : { ...LINE.mark, pen: 1 }, true);
      if (heading) easel.line([[start, y - 0.36], [start + inner, y - 0.36]], 1.4, LINE.fine, true);
      if (bullet) easel.shape(oval(start + 0.24, y, 0.13, 0.13), 1.4, { ...LINE.mark, paper: 1 });
    });
    // Struck out, and written again under it.
    const y = at(WRITING[EDITED].down), a = start + 0.8;
    easel.line(flowing([[a - 0.2, y + 0.1], [a + 2, y - 0.14], [a + 4, y + 0.16], [a + 5.6, y - 0.05]]), 1.8, { ...LINE.edge, violet: 1, pen: 1.1 });
    easel.line(flowing([[a, y - 0.75], [a + 0.5, y - 0.45], [a + 0.9, y - 0.85], [a + 1.4, y - 0.5], [a + 1.9, y - 0.85], [a + 2.5, y - 0.55], [a + 3.1, y - 0.82], [a + 3.8, y - 0.62]]), 1.8, { ...LINE.edge, violet: 1, pen: 1.5 });
    easel.hatch([[right, foot + 0.2], [right, top - FOLD]], 1.3, [-0.62, -0.42]);
    pencil(easel, [a + 3.95, y - 0.72]);
  });
}

/** A pencil with its point at `tip`. */
function pencil(easel: Easel, tip: Point) {
  const half = 0.72, long = 10.4, cone = 2;
  easel.turned(-37, tip, () => {
    const at = (dx: number, dy: number): Point => [tip[0] + dx, tip[1] + dy];
    easel.shape([at(-half, cone), at(half, cone), at(half, long), at(-half, long)], 4, { ...LINE.edge, ...STUFF.violet });
    for (const x of [-half * 0.36, half * 0.36]) easel.line([at(x, cone + 0.1), at(x, long)], 4.4, { ...LINE.part, violet: 0.5 }, true);
    easel.shape([at(0, 0), at(half, cone), at(half * 0.36, cone + 0.3), at(-half * 0.36, cone + 0.05), at(-half, cone + 0.2)], 4.5, { ...LINE.edge, ...STUFF.paper });
    easel.shape([at(0, 0), at(half * 0.34, cone * 0.36), at(-half * 0.34, cone * 0.36)], 5, { ...LINE.edge, ...STUFF.dark });
    easel.shape([at(-half, long), at(half, long), at(half, long + 1), at(-half, long + 1)], 4.5, { ...LINE.edge, ...STUFF.wood });
    for (const y of [0.3, 0.65]) easel.line([at(-half, long + y), at(half, long + y)], 5, LINE.mark, true);
    easel.shape([at(-half, long + 1), at(half, long + 1), at(half * 0.95, long + 2), at(half * 0.4, long + 2.3), at(-half * 0.4, long + 2.3), at(-half * 0.95, long + 2)], 4.5, { ...LINE.edge, ...STUFF.card });
  });
}
