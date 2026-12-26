// SKETCH. Beech leaves and the twigs they grow on, as plain outlines: what the
// papers' shade, corner sprigs and falling leaves are made of.
import { mulberry32 } from '../../forest/world/math';
import type { Point } from '../../ink/pen';

const xy = ([x, y]: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`;
/** A leaf's widest point along it, and how wide it is there, half, in leaf lengths. */
const WIDEST = 0.42, HALF_WIDE = 0.27;

/** A leaf from its foot along `angle`. */
export function leaf(foot: Point, angle: number, long: number): { outline: string; vein: string; tip: Point } {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const put = (along: number, off: number): Point => [foot[0] + (along * cos - off * sin) * long, foot[1] + (along * sin + off * cos) * long];
  const side = (way: 1 | -1, back: boolean) => { const near = put(0.12, way * HALF_WIDE * 0.95), far = put(WIDEST + 0.22, way * HALF_WIDE * 1.15); return back ? `C${xy(far)} ${xy(near)} ${xy(put(0, 0))}` : `C${xy(near)} ${xy(far)} ${xy(put(1, 0))}`; };
  return { outline: `M${xy(foot)}${side(1, false)}${side(-1, true)}Z`, vein: `M${xy(put(-0.16, 0))}L${xy(put(0.82, 0))}`, tip: put(1, 0) };
}

export interface Twig { from: Point; angle: number; long: number; /** how much it turns on its way, radians */ bend: number; leaves: number; leafLong: number; /** half its thickness where it starts, px */ thick: number; seed: number }
/** Leaves point this far away from their twig, radians, and vary by this much. */
const LEAF_TURN = 0.85, LEAF_WANDER = 0.24;
const STEPS = 14;

/** A twig with leaves by turns on either side and one at its end. */
export function twig({ from, angle, long, bend, leaves, leafLong, thick, seed }: Twig): { wood: string; leaves: ReturnType<typeof leaf>[]; at: (t: number) => { point: Point; angle: number } } {
  const rng = mulberry32(seed), way: Point[] = [from];
  for (let i = 0; i < STEPS; i++) { const turned = angle + (bend * i) / STEPS, [x, y] = way[i]; way.push([x + (Math.cos(turned) * long) / STEPS, y + (Math.sin(turned) * long) / STEPS]); }
  const at = (t: number) => { const place = Math.min(0.999, t) * STEPS, i = Math.floor(place), [ax, ay] = way[i], [bx, by] = way[i + 1]; return { point: [ax + (bx - ax) * (place - i), ay + (by - ay) * (place - i)] as Point, angle: angle + bend * t }; };
  const edge = (side: number) => way.map(([x, y], i): Point => { const half = side * thick * (1 - (0.8 * i) / STEPS), a = angle + (bend * i) / STEPS; return [x - Math.sin(a) * half, y + Math.cos(a) * half]; });
  const wood = `M${[...edge(1), ...edge(-1).reverse()].map(xy).join('L')}Z`;
  const drawn = Array.from({ length: leaves }, (_, i) => {
    const last = i === leaves - 1, place = at(last ? 1 : 0.2 + (0.76 * i) / leaves), side = i % 2 ? 1 : -1;
    return leaf(place.point, place.angle + (last ? 0 : side * LEAF_TURN) + (rng() - 0.5) * 2 * LEAF_WANDER, leafLong * (0.78 + rng() * 0.4));
  });
  return { wood, leaves: drawn, at };
}
