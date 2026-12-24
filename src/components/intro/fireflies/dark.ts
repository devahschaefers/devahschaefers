// The dark over the lit wood (lit-wood.ts), and what opens it: a pool round
// every firefly that glows; and, once they fly out from the fire, the wood
// coming up behind each of them, for good. The dark has the colour of the lit
// wood's own ground, so that a pool shows ink and nothing else.
//
// It is a small canvas, one point for so many px of the window, stretched
// over all of it: light is soft, so nobody sees how few points it has. When
// the dark lifts at each point is worked out once, from the ways they fly.
//
// Units: screen px, s.

import { mulberry32, valueNoise } from '../../forest/world/math';
import { NIGHT } from '../config';
import type { Stage } from '../stage';
import type { Point, Seen, Swarm } from './swarm';

/** One point of the dark for so many px of the window; when it lifts is known for every LIFT_EVERY-th point. */
const COARSE = 8, LIFT_EVERY = 5;
/** The ways out are looked at this often, s. */
const LOOK_EVERY = 0.06;
/** Away from a firefly's way the dark lifts later: the light spreads this fast, heights of the fire a second; unevenly, by so many s, over so many px. */
const SPREAD = 4.4, UNEVEN = 0.2, UNEVEN_OVER = 210;
/** How long it takes to lift at one point, s: at once at first, so that what a passing firefly has shown does not sink back, and then slowly. */
const LIFTS_IN = 0.62;
/** What is still shut at each of so many steps on the way: looked up, because it is needed for every point in every frame. */
const LIFT_STEPS = 1024, STILL_SHUT = Float32Array.from({ length: LIFT_STEPS + 1 }, (_, i) => (1 - i / LIFT_STEPS) ** 2.4);
/** A pool's reach, heights of the fire, from the farthest firefly to the nearest; and how much of the dark it takes away. */
const POOL_FAR = 0.62, POOL_NEAR = 1.75, POOL_DIM = 0.85, POOL_BRIGHT = 1;
/** In the swirl there are many: each gives this much less, so that together they fade off gently. */
const POOL_TOGETHER = 0.6;
/** Dark tones are few: where the dark is half open each point is off by up to so much (of 255), so that no rings show between one tone and the next. */
const GRAIN = 14;

export type Colour = readonly [r: number, g: number, b: number];

const soft = (x: number) => x * x * (3 - 2 * x);

export function hangDark(stage: Stage, swarm: Swarm, fire: Point, unit: number) {
  const { W, H } = stage, { burst, dark } = swarm.moments;
  const canvas = stage.add('canvas', 'inset:0;width:100%;height:100%;');
  const w = canvas.width = Math.ceil(W / COARSE), h = canvas.height = Math.ceil(H / COARSE);
  const ctx = canvas.getContext('2d')!, picture = ctx.createImageData(w, h), alphas = picture.data, left = new Float32Array(w * h);
  const random = mulberry32(7), grain = Float32Array.from({ length: w * h }, () => (random() * 2 - 1) * GRAIN * 4);
  new Uint32Array(alphas.buffer).fill(NIGHT[0] | (NIGHT[1] << 8) | (NIGHT[2] << 16));
  const lifts = whenItLifts();

  /** When the dark begins to lift at each point: the first of them that light reaches it from. */
  function whenItLifts() {
    const across = Math.ceil(w / LIFT_EVERY) + 1, down = Math.ceil(h / LIFT_EVERY) + 1, step = COARSE * LIFT_EVERY, speed = unit * SPREAD, latest = dark - LIFTS_IN;
    const lights: (Point & { t: number })[] = [{ ...fire, t: burst }];
    for (let i = 0; i < swarm.count; i++) for (let t = swarm.opensAt(i); t < latest; t += LOOK_EVERY) lights.push({ ...swarm.placeOf(i, t), t });
    lights.sort((a, b) => a.t - b.t);
    const grid = new Float32Array(across * down);
    for (let j = 0; j < down; j++) for (let k = 0; k < across; k++) {
      let first = latest;
      for (const { x, y, t } of lights) {
        if (t >= first) break;
        const dx = k * step - x, dy = j * step - y;
        first = Math.min(first, t + Math.sqrt(dx * dx + dy * dy) / speed);
      }
      const x = (k * step) / UNEVEN_OVER, y = (j * step) / UNEVEN_OVER, row = Math.floor(y), between = soft(y - row);
      const noise = valueNoise(x + row * 57.3) * (1 - between) + valueNoise(x + (row + 1) * 57.3) * between;
      grid[j * across + k] = Math.min(latest, first + UNEVEN * noise);
    }
    const all = new Float32Array(w * h);
    for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i++) {
      const x = k / LIFT_EVERY, y = j / LIFT_EVERY, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, at = y0 * across + x0;
      all[i] = (grid[at] * (1 - fx) + grid[at + 1] * fx) * (1 - fy) + (grid[at + across] * (1 - fx) + grid[at + across + 1] * fx) * fy;
    }
    return all;
  }

  /** Opens the dark round a light. */
  function pool(x: number, y: number, radius: number, strength: number) {
    if (strength < 0.01) return;
    const reach = radius / COARSE, square = reach * reach, cx = x / COARSE - 0.5, cy = y / COARSE - 0.5;
    const y0 = Math.max(0, Math.ceil(cy - reach)), y1 = Math.min(h - 1, cy + reach);
    for (let j = y0; j <= y1; j++) {
      const dy = (j - cy) * (j - cy), wide = Math.sqrt(Math.max(0, square - dy)), x0 = Math.max(0, Math.ceil(cx - wide)), x1 = Math.min(w - 1, cx + wide);
      for (let k = x0, i = j * w + x0; k <= x1; k++, i++) {
        const near = 1 - ((k - cx) * (k - cx) + dy) / square;
        left[i] *= 1 - strength * near * near;
      }
    }
  }

  /** `awake`: how much of the wood shows everywhere, 0 to 1, by the light of all of them. `fires`: the light of the pit itself, reach (heights of the fire) and strength. */
  const draw = (t: number, flies: readonly Seen[], awake: number, fires: { reach: number; strength: number }) => {
    left.fill(1 - awake);
    pool(fire.x, fire.y, unit * fires.reach, fires.strength);
    for (const { x, y, near, glow, together } of flies) {
      pool(x, y, unit * (POOL_FAR + (POOL_NEAR - POOL_FAR) * near) * (0.75 + 0.25 * glow), glow * (POOL_DIM + (POOL_BRIGHT - POOL_DIM) * near) * (1 - POOL_TOGETHER * together));
    }
    const hasBurst = t > burst, steps = LIFT_STEPS / LIFTS_IN;
    for (let i = 0, alpha = 3; i < left.length; i++, alpha += 4) {
      let shut = left[i];
      if (hasBurst) {
        const step = (t - lifts[i]) * steps;
        if (step >= LIFT_STEPS) shut = 0; else if (step > 0) shut *= STILL_SHUT[step | 0];
      }
      // The picture's own bytes round and keep within 0 to 255.
      alphas[alpha] = shut * (255 + grain[i] * (1 - shut));
    }
    ctx.putImageData(picture, 0, 0);
  };
  return { canvas, draw };
}
