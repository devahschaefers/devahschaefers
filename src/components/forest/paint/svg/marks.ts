// The still wood's marks as SVG path data: a bough from the bough master and
// a leaf from the leaf masters, laid where they stand, in the same pen as the
// live canopy (paint/canvas/bough.ts, canopy.ts). Coordinates are written to
// a tenth of a unit. Runs in the scene's worker and, for the Work page, at
// build time.

import { boughPaths, CLOSE, LINE, MOVE } from '../canvas/bough';
import { masters } from '../masters';
import type { StillBough, StillLeaf } from '../../world/wood';

/** The leaf masters are this many units long. */
const LEAF_MASTER_UNITS = 20;
const one = (v: number) => String(Math.round(v * 10) / 10);

/** A bough's outline and its bark grain, as absolute path data. */
export function boughData(bough: StillBough): { outline: string; grain: string } {
  const [outline, ...grain] = boughPaths(bough.length, bough.bend, bough.width).map((path) => placed(path, bough.x, bough.y, bough.angle));
  return { outline, grain: grain.join('') };
}

function placed(path: Float32Array, x: number, y: number, angle: number): string {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const point = (i: number) => `${one(x + path[i] * cos - path[i + 1] * sin)} ${one(y + path[i] * sin + path[i + 1] * cos)}`;
  let d = '';
  for (let i = 0; i < path.length;) {
    const op = path[i++];
    if (op === CLOSE) d += 'Z';
    else if (op === MOVE || op === LINE) { d += (op === MOVE ? 'M' : 'L') + point(i); i += 2; }
    else { d += `Q${point(i)} ${point(i + 2)}`; i += 4; }
  }
  return d;
}

/** Path data in absolute M, L, Q and Z, moved, turned and scaled. */
function moved(d: string, x: number, y: number, angle: number, scale: number): string {
  const cos = Math.cos(angle) * scale, sin = Math.sin(angle) * scale;
  let first = 0, half = false;
  return d.replace(/[MLQZ]|-?\d*\.?\d+/g, (token) => {
    if (/[MLQZ]/.test(token)) return token;
    if (!half) { half = true; first = Number(token); return ''; }
    half = false;
    const second = Number(token);
    return `${one(x + first * cos - second * sin)} ${one(y + first * sin + second * cos)}`;
  }).replace(/\s+/g, ' ').replace(/ ?([MLQZ]) ?/g, '$1');
}

/** A leaf's outline and its veins, as absolute path data. */
export function leafData(leaf: StillLeaf): { outline: string; veins: string } {
  const [outline, veins] = masters.plants.part(leaf.oak ? 'oak' : 'leaf'), scale = leaf.size / LEAF_MASTER_UNITS;
  return { outline: moved(outline.d, leaf.x, leaf.y, leaf.angle, scale), veins: moved(veins.d, leaf.x, leaf.y, leaf.angle, scale) };
}
