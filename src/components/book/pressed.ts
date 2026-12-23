// A twig somebody laid between the pages: a few beech leaves pressed flat.
// It lies on the left-hand page beside the list of posts.
//
// Units: the book's, INK_UNITS times larger (open-book.ts); the origin is the
// lower end of the twig, which grows upwards.

import { mulberry32 } from '../forest/world/math';
import type { Point } from '../ink/pen';
import { curveThrough } from '../work/trunk';

interface Leaf { /** where on the twig, 0 at its lower end */ at: number; /** from the twig, radians */ turn: number; long: number; violet?: boolean }

const TWIG: Point[] = [[0, 0], [6, -46], [2, -96], [12, -148], [8, -200], [20, -246], [22, -262]];
const LEAVES: Leaf[] = [
  { at: 0.27, turn: -0.95, long: 84 }, { at: 0.4, turn: 0.9, long: 98 }, { at: 0.58, turn: -0.88, long: 104 },
  { at: 0.7, turn: 0.82, long: 92, violet: true }, { at: 0.86, turn: -0.7, long: 80 }, { at: 1, turn: 0.12, long: 96 },
];
/** A beech leaf is this wide for its length, with this many side veins that each end in a wave of its edge. */
const LEAF_WIDE = 0.62;
const VEINS = 7;
const STALK = 9;

const xy = ([x, y]: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/** The twig as a function of the way along it. */
function onTwig(t: number): { at: Point; angle: number } {
  const place = Math.min(0.9999, t) * (TWIG.length - 1), i = Math.floor(place), share = place - i, [ax, ay] = TWIG[i], [bx, by] = TWIG[i + 1];
  return { at: [ax + (bx - ax) * share, ay + (by - ay) * share], angle: Math.atan2(by - ay, bx - ax) };
}

function leaf([x, y]: Point, angle: number, long: number, rng: () => number): { outline: string; veins: string; stalk: string } {
  const cos = Math.cos(angle), sin = Math.sin(angle), bow = (rng() - 0.5) * 0.16;
  const put = (along: number, off: number): Point => {
    const a = STALK + along * long, o = (off + bow * along * along) * long;
    return [x + a * cos - o * sin, y + a * sin + o * cos];
  };
  const half = (along: number) => (LEAF_WIDE / 2) * Math.sin(Math.PI * along ** 0.82) ** 0.82 * (1 - along * 0.12);
  const edge = (side: -1 | 1) => Array.from({ length: VEINS }, (_, i) => {
    const from = 0.02 + (i / VEINS) * 0.98, to = 0.02 + ((i + 1) / VEINS) * 0.98, crest = from + (to - from) * 0.62;
    return { crest: put(crest, side * half(crest) * (1.13 + rng() * 0.06)), notch: i === VEINS - 1 ? put(1.03, 0) : put(to, side * half(to) * 0.97), tooth: crest };
  });
  const right = edge(1), left = edge(-1);
  let outline = `M${xy(put(0, 0))}`;
  for (const { crest, notch } of right) outline += `Q${xy(crest)} ${xy(notch)}`;
  for (let i = left.length - 1; i >= 0; i--) outline += `Q${xy(left[i].crest)} ${xy(i ? left[i - 1].notch : put(0, 0))}`;
  let veins = `M${xy(put(0, 0))}Q${xy(put(0.5, 0.01))} ${xy(put(0.97, 0))}`;
  for (let i = 0; i < VEINS - 1; i++) for (const side of [-1, 1] as const) {
    const tooth = 0.02 + ((i + 0.72) / VEINS) * 0.98, foot = Math.max(0.03, tooth - 0.17);
    veins += `M${xy(put(foot, 0))}Q${xy(put((foot + tooth) / 2, side * half(tooth) * 0.36))} ${xy(put(tooth, side * half(tooth) * (0.82 + rng() * 0.1)))}`;
  }
  return { outline: `${outline}Z`, veins, stalk: `M${xy([x, y])}L${xy(put(0, 0))}` };
}

export function pressedTwig(seed = 17): string {
  const rng = mulberry32(seed), path = (cls: string, d: string) => `<path class="${cls}" d="${d}"/>`;
  const along = TWIG.map(([x, y], i): Point => [x + 2.6 - i * 0.3, y]);
  let out = path('ink-line', curveThrough(TWIG) + curveThrough(along));
  for (const { at, turn, long, violet } of LEAVES) {
    const twig = onTwig(at), drawn = leaf(twig.at, twig.angle + turn, long, rng), ink = violet ? ' violet' : '';
    out += path(`ink-line${ink}`, drawn.stalk) + path(`ink-paper${ink}`, drawn.outline) + path(`ink-fine${ink}`, drawn.veins);
  }
  // Two strips of paper hold it to the page.
  for (const [x, y, turn] of [[3, -30, -0.14], [9, -176, 0.1]]) {
    const cos = Math.cos(turn), sin = Math.sin(turn), corner = (a: number, b: number): Point => [x + a * cos - b * sin, y + a * sin + b * cos];
    out += path('ink-paper', `M${xy(corner(-17, -4.5))}L${xy(corner(17, -5))}L${xy(corner(16.500, 4.500))}L${xy(corner(-17.500, 5))}Z`);
  }
  return out;
}
/** What the drawing covers. */
export const TWIG_BOX = '-110 -390 230 400';
