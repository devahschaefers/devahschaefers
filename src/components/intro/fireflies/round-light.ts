// A round light that fades to nothing. On a dark ground there are only a few
// tones from its middle to its edge, and drawn plainly each shows as a ring.
// So every point is a little off by chance, and the rings are gone.

import { mulberry32 } from '../../forest/world/math';
import type { Colour } from './dark';

/** Fills a square canvas with it. `strength`: 0 to 1, from the middle (0) to the edge (1); `grain`: how far a point may be off, of 255. */
export function paintRoundLight(canvas: HTMLCanvasElement, size: number, [r, g, b]: Colour, grain: number, strength: (far: number) => number) {
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!, picture = ctx.createImageData(size, size), points = new Uint32Array(picture.data.buffer);
  const random = mulberry32(11), colour = r | (g << 8) | (b << 16), middle = (size - 1) / 2;
  for (let j = 0, i = 0; j < size; j++) for (let k = 0; k < size; k++, i++) {
    const far = Math.hypot(k - middle, j - middle) / middle;
    if (far >= 1) continue;
    const alpha = 255 * strength(far) + (random() * 2 - 1) * grain;
    points[i] = (colour | (Math.max(0, Math.min(255, Math.round(alpha))) << 24)) >>> 0;
  }
  ctx.putImageData(picture, 0, 0);
}
