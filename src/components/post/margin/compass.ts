// The compass at the end of the pencil's line. Its needle settles as the
// pencil comes near.
import { Pen, type Point } from '../../ink/pen';

/** The drawing's box, about its middle. */
export const COMPASS_BOX = '-30 -30 60 60';
const LONG = 25, SHORT = 13, WAIST = 5;

export function compass(): string {
  const pen = new Pen(2);
  const turned = (a: number, far: number): Point => [Math.sin(a) * far, -Math.cos(a) * far];
  for (const [first, long] of [[Math.PI / 4, SHORT], [0, LONG]] as const) for (let i = 0; i < 4; i++) {
    const a = first + (i * Math.PI) / 2, isNorth = i === 0 && long === LONG;
    pen.shape('leafy', [[0, 0], turned(a - Math.PI / 4, WAIST), turned(a, long)], 0).shape(isNorth ? 'north' : 'dark', [[0, 0], turned(a + Math.PI / 4, WAIST), turned(a, long)], 0);
  }
  return pen.take();
}

/** How far it is turned with `left` px of the line to go, degrees; it is never quite at rest. */
export const needleAt = (left: number, clock: number, still: boolean) => 70 * Math.sin(left / 190) * Math.min(1, left / 260) + (still ? 0 : 4 * Math.sin(clock * 1.3));
