// SKETCH. What is printed on the trail map: trees and tents, the hills' height
// lines in the corner, and the compass at the end of the trail.
import { Pen, type Point } from '../../ink/pen';
import { curveThrough } from '../../work/trunk';


function fir(pen: Pen, x: number, y: number, high: number) {
  const half = high * 0.3;
  pen.line('ink-line', [[x, y], [x, y - high * 0.2]], 0);
  for (const [from, to, wide] of [[0.16, 0.62, 1], [0.42, 0.84, 0.76], [0.66, 1.04, 0.5]]) pen.shape('leafy', [[x - half * wide, y - high * from], [x, y - high * to], [x + half * wide, y - high * from]], 0.6);
}
function tent(pen: Pen, x: number, y: number) {
  pen.shape('leafy', [[x - 13, y], [x - 2, y - 17], [x + 12, y]], 0.5).shape('dark', [[x - 6, y], [x - 2, y - 17], [x + 3, y]], 0.4).line('ink-line', [[x - 2, y - 17], [x - 1, y - 21]], 0);
}

/** What grows along the trail, its foot at 0, 0. */
export const firTree = () => { const pen = new Pen(63); fir(pen, 0, 0, 30); return pen.take(); };
export const camp = () => { const pen = new Pen(12); tent(pen, 0, 0); return pen.take(); };

/** A nerve cell about 0, 0: a body with a nucleus and branches that fork. */
export function cell(seed: number): string {
  const pen = new Pen(seed), ARMS = 6, BODY = 5.5, body: Point[] = [];
  for (let arm = 0; arm < ARMS; arm++) {
    const a = ((arm + 0.2 * pen.jitter()) / ARMS) * Math.PI * 2, out = (angle: number, far: number): Point => [Math.cos(angle) * far, Math.sin(angle) * far], fork = 11 + pen.random() * 4, bent = a + pen.jitter(0.25);
    body.push(out(a, BODY * 1.9), out(a + Math.PI / ARMS, BODY * 0.75));
    pen.line('ink-line', [out(a, BODY), out(bent, fork)], 1.5);
    for (const side of [-1, 1]) pen.line('fine', [out(bent, fork), out(bent + side * 0.34, fork + 6 + pen.random() * 4)], 1);
  }
  // Round: the points only pull at the outline.
  const middle = (i: number) => { const [ax, ay] = body[i % body.length], [bx, by] = body[(i + 1) % body.length]; return `${((ax + bx) / 2).toFixed(1)} ${((ay + by) / 2).toFixed(1)}`; };
  pen.add('leafy', `M${middle(0)}${body.map((_, i) => { const [x, y] = body[(i + 1) % body.length]; return `Q${x.toFixed(1)} ${y.toFixed(1)} ${middle(i + 1)}`; }).join('')}Z`);
  return `${pen.take()}<circle class="violet" r="2"/>`;
}

/** The nerve's lower end, from 0, 0: it spreads out into knobs. */
export const FOOT = { wide: 70, high: 58 };
export function foot(): string {
  const KNOBS: Point[] = [[-29, 33], [-16, 46], [0, 52], [16, 46], [29, 33]];
  return KNOBS.map(([x, y]) => `<path class="lit-axon" d="M0 0C0 ${y * 0.45} ${x * 0.75} ${y * 0.35} ${x} ${y}"/><circle data-knob class="knob" cx="${x}" cy="${y}" r="3.2"/>`).join('');
}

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
