// SKETCH. What is drawn on the trail map: its trail down the free margin with
// what it passes, and the hills' height lines in the corner.
import { Pen, type Point } from '../../ink/pen';
import { curveThrough } from '../../work/trunk';

/** The margin's picture, px; it repeats down the page, so the trail leaves it where it came in. */
export const TRAIL = { wide: 74, high: 900 };
const WAY: Point[] = [[40, 0], [52, 90], [30, 190], [22, 300], [46, 400], [54, 500], [34, 610], [24, 720], [30, 820], [40, 900]];

function fir(pen: Pen, x: number, y: number, high: number) {
  const half = high * 0.3;
  pen.line('ink-line', [[x, y], [x, y - high * 0.2]], 0);
  for (const [from, to, wide] of [[0.16, 0.62, 1], [0.42, 0.84, 0.76], [0.66, 1.04, 0.5]]) pen.shape('leafy', [[x - half * wide, y - high * from], [x, y - high * to], [x + half * wide, y - high * from]], 0.6);
}
function tent(pen: Pen, x: number, y: number) {
  pen.shape('leafy', [[x - 13, y], [x - 2, y - 17], [x + 12, y]], 0.5).shape('dark', [[x - 6, y], [x - 2, y - 17], [x + 3, y]], 0.4).line('ink-line', [[x - 2, y - 17], [x - 1, y - 21]], 0);
}

export function trail(): string {
  const pen = new Pen(63);
  pen.add('way', curveThrough(WAY));
  for (const [x, y, high] of [[18, 96, 30], [31, 108, 22], [60, 230, 28], [10, 420, 24], [22, 436, 32], [18, 560, 22], [58, 690, 32], [66, 706, 22], [60, 850, 24], [66, 60, 26], [54, 72, 20], [12, 250, 20], [62, 520, 26], [50, 532, 18], [12, 860, 26]]) fir(pen, x, y, high);
  tent(pen, 57, 345);
  // Where the trail ends for the day.
  pen.add('violet', 'M50 640l8 8m0 -8l-8 8');
  pen.add('leafy', 'M8 782q2 -9 10 -8q8 1 9 8Z');
  return pen.take();
}

/** Height lines round a hilltop beyond the page's corner. */
export const HILL = { wide: 330, high: 190 };
export function hill(): string {
  const pen = new Pen(21), top: Point = [HILL.wide + 6, -14], RINGS = 5, ROUND = 26;
  const lobes = [2, 3, 5].map((n) => ({ n, high: 0.11 / n ** 0.4, start: pen.random() * 6 }));
  for (let ring = 1; ring <= RINGS; ring++) {
    const far = 8 + ring * 22, points = Array.from({ length: ROUND + 1 }, (_, i): Point => { const a = Math.PI * (0.42 + (0.72 * i) / ROUND), out = far * (1 + lobes.reduce((sum, { n, high, start }) => sum + high * Math.sin(n * a + start + ring * 0.13), 0)); return [top[0] + Math.cos(a) * out * 1.55, top[1] + Math.sin(a) * out]; });
    pen.add(ring % 3 ? 'ink-fine' : 'ink-line', curveThrough(points));
  }
  return pen.take();
}

/** A compass rose about 0, 0. */
export function compass(): string {
  const pen = new Pen(2), LONG = 25, SHORT = 13, WAIST = 5;
  const turned = (a: number, far: number): Point => [Math.sin(a) * far, -Math.cos(a) * far];
  for (const [first, long] of [[Math.PI / 4, SHORT], [0, LONG]] as const) for (let i = 0; i < 4; i++) {
    const a = first + (i * Math.PI) / 2;
    pen.shape('leafy', [[0, 0], turned(a - Math.PI / 4, WAIST), turned(a, long)], 0).shape(i === 0 && long === LONG ? 'north' : 'dark', [[0, 0], turned(a + Math.PI / 4, WAIST), turned(a, long)], 0);
  }
  return pen.take();
}
