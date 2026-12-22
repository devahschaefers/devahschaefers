// A bough's outline and bark grain from the bough master (branch.svg), with
// Canvas2D. The master is drawn along x from 0 to 100 (a share of the
// bough's length, as a percentage) and across y in thirds of its width; a
// bough of a given length, bend and width is the master stretched to that
// length, its y scaled to that width, and bowed sideways by the bend (a
// parabola, 0 at both ends). The outline is built once per layout, as
// numbers, and appended to a path in each frame's pose without allocating.

import { masterSources, scanSvg } from '../masters';

/** Path commands, as numbers in the built outlines. */
export const MOVE = 0, LINE = 1, QUAD = 2, CLOSE = 3;
/** Master x runs 0-100 along the bough. */
const MASTER_LENGTH = 100;
/** Master y is in thirds of the bough's width. */
const MASTER_WIDTH = 3;
/** A quadratic's control point is bowed twice as far as an on-curve point, so the curve itself follows the parabola. */
const CONTROL_BOW = 4;
const POINT_BOW = 2;

/** The master's paths (outline, then grain) as command letters and numbers. */
const boughCommands = scanSvg(masterSources.branch).paths.map((path) => path.d.match(/[MLQZ]|-?\d*\.?\d+/g)!);

/** One bough's paths (outline, grain): commands and points in bough-local px (x along it from its foot). */
export type BoughPaths = readonly Float32Array[];

/** Build a bough's paths for this length, bend (a share of the length) and width, px. */
export function boughPaths(length: number, bend: number, width: number): BoughPaths {
  return boughCommands.map((tokens) => {
    const points: number[] = [];
    for (let i = 0; i < tokens.length;) {
      const command = tokens[i++];
      const op = command === 'M' ? MOVE : command === 'L' ? LINE : command === 'Q' ? QUAD : CLOSE;
      points.push(op);
      const pairs = op === CLOSE ? 0 : op === QUAD ? 2 : 1;
      for (let j = 0; j < pairs; j++) {
        const along = Number(tokens[i++]) / MASTER_LENGTH, across = Number(tokens[i++]);
        const bow = (op === QUAD && j === 0 ? CONTROL_BOW : POINT_BOW) * bend * length * along * (1 - along);
        points.push(along * length, across * width / MASTER_WIDTH + bow);
      }
    }
    return Float32Array.from(points);
  });
}

/** Append one of a bough's paths to the current path, its foot at (x, y), turned by `angle`. */
export function appendBough(ctx: CanvasRenderingContext2D, path: Float32Array, x: number, y: number, angle: number) {
  const c = Math.cos(angle), s = Math.sin(angle);
  for (let i = 0; i < path.length;) {
    const op = path[i++];
    if (op === CLOSE) { ctx.closePath(); continue; }
    const px = path[i++], py = path[i++];
    if (op === MOVE) ctx.moveTo(x + px * c - py * s, y + px * s + py * c);
    else if (op === LINE) ctx.lineTo(x + px * c - py * s, y + px * s + py * c);
    else {
      const qx = path[i++], qy = path[i++];
      ctx.quadraticCurveTo(x + px * c - py * s, y + px * s + py * c,
        x + qx * c - qy * s, y + qx * s + qy * c);
    }
  }
}
