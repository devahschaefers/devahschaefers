// SKETCH. The little wood printed at the head of a storybook page, and the grass at its
// foot. Trunks in three depths, each a flat tone, the nearest with bark in ink.
import { fern, growthSvg, tuft } from '../../book/undergrowth';
import { mulberry32 } from '../../forest/world/math';
import { Pen, type Point } from '../../ink/pen';
import { bough } from './plants';

/** The scene, px: as wide as a page is at most; the ground's line lies at GROUND. */
export const SCENE = { wide: 850, high: 224 };
export const GROUND = 196;
export const FOOT_HIGH = 120;
interface Depth { cls: string; trunks: number; half: number; foot: number; seed: number }
const DEPTHS: Depth[] = [{ cls: 'far', trunks: 17, half: 5, foot: GROUND - 34, seed: 4 }, { cls: 'mid', trunks: 8, half: 11, foot: GROUND - 16, seed: 9 }];
/** The near trees: where they stand, and half their width at the foot. The middle stays open. */
const NEAR = [[60, 25], [792, 30], [204, 13]];

function trunk(pen: Pen, cls: string, x: number, half: number, foot: number) {
  const lean = pen.jitter(half * 0.7), top = half * 0.72, flare = half * 0.55;
  pen.add(cls, `M${x - half - flare} ${foot}Q${x - half} ${foot - half} ${x - half * 0.95} ${foot - half * 3}L${x + lean - top} -4L${x + lean + top} -4L${x + half * 0.95} ${foot - half * 3}Q${x + half} ${foot - half} ${x + half + flare} ${foot}Z`);
  return lean;
}
function bark(pen: Pen, x: number, half: number, foot: number, lean: number) {
  for (let i = 0; i < Math.round(half * 0.5); i++) {
    const off = pen.jitter(half * 0.75), from = pen.random() * foot * 0.7, long = 40 + pen.random() * 90, at = (y: number): Point => [x + off + lean * (1 - y / foot), y];
    pen.grain('ink-fine', at(from), at(Math.min(foot - 14, from + long)), 1);
  }
}

export function woodScene(): string {
  let out = '';
  for (const { cls, trunks, half, foot, seed } of DEPTHS) {
    const pen = new Pen(seed);
    for (let i = 0; i < trunks; i++) trunk(pen, cls, ((i + 0.5 + pen.jitter(0.34)) / trunks) * SCENE.wide, half * (0.7 + pen.random() * 0.6), foot);
    out += pen.take() + `<path class="${cls} floor" d="M0 ${foot - 5}Q220 ${foot - 15} 430 ${foot - 4}T850 ${foot - 7}V${SCENE.high}H0Z"/>`;
  }
  const pen = new Pen(27), rng = mulberry32(12);
  for (const [x, half] of NEAR) bark(pen, x, half, GROUND + 4, trunk(pen, 'near', x, half, GROUND + 4));
  out += pen.take();
  out += bough({ from: [800, -26], angle: 2.72, long: 250, bend: 0.5, thick: 4, twigs: 6, reach: 0.27, leafLong: 20, violet: 7, seed: 44 }) + bough({ from: [50, -30], angle: 0.5, long: 230, bend: -0.55, thick: 3.5, twigs: 6, reach: 0.27, leafLong: 19, seed: 52 });
  out += growthSvg(fern(8, 736, GROUND + 4, [{ lean: -0.95, long: 74 }, { lean: -0.35, long: 88 }]));
  out += growthSvg([[24, 26], [108, 30], [150, 20], [214, 24], [330, 14], [470, 13], [640, 18], [700, 24], [826, 28]].flatMap(([x, high]) => tuft(rng, x, GROUND + 7, high)));
  // The ground is the page itself: below its line there is only paper, which hides the feet of what grows on it.
  out += `<path class="ground" d="M-2 ${GROUND + 6}Q120 ${GROUND - 9} 300 ${GROUND + 1}T610 ${GROUND - 1}T852 ${GROUND + 4}V${SCENE.high + 2}H-2Z"/>`;
  return out;
}

export function grassAtFoot(): string {
  const rng = mulberry32(77);
  let out = growthSvg(fern(15, 770, FOOT_HIGH + 6, [{ lean: -0.9, long: 96 }, { lean: 0.55, long: 90 }, { lean: -0.25, long: 112, young: true }]));
  for (let x = 6; x < SCENE.wide; x += 26 + rng() * 34) out += growthSvg(tuft(rng, x, FOOT_HIGH + 4, 20 + rng() * 26));
  return out;
}
