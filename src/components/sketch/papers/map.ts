// SKETCH. What is printed on the trail map: the hills' height lines in the
// corner, and the compass at the end of the trail.
import { Pen, type Point } from '../../ink/pen';
import { curveThrough } from '../../work/trunk';

/** Height lines round a hilltop beyond the page's corner. */
export const HILL = { wide: 330, high: 190 };
export function hill(): string {
  const pen = new Pen(21), top: Point = [HILL.wide + 6, -14], RINGS = 4, ROUND = 26;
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
