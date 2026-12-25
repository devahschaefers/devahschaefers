// SKETCH. Makes the two repeating pictures the book's paper is laid with:
//   bun src/components/sketch/make-paper.ts
// `tooth`: the surface close up, lit from the upper left, with fibres pressed
// into it. `clouds`: how the sheet is thicker and thinner, older and newer.
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { mulberry32 } from '../forest/world/math';

const OUT = 'public/paper';
/** The paper's middle tone, sRGB: the page's grey. */
const PAPER = [57, 55, 57];
const TOOTH = 1024, CLOUDS = 384;
const rng = mulberry32(4127);
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Noise that repeats: `cells` random values each way, blended between. About -1 to 1. */
function noise(size: number, cellsX: number, cellsY = cellsX) {
  const at = Float32Array.from({ length: cellsX * cellsY }, () => rng() * 2 - 1), field = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x / size) * cellsX, v = (y / size) * cellsY, i = Math.floor(u), j = Math.floor(v), s = smooth(u - i), t = smooth(v - j);
    const value = (a: number, b: number) => at[((j + b) % cellsY) * cellsX + ((i + a) % cellsX)];
    field[y * size + x] = (value(0, 0) * (1 - s) + value(1, 0) * s) * (1 - t) + (value(0, 1) * (1 - s) + value(1, 1) * s) * t;
  }
  return field;
}
const mix = (size: number, layers: readonly (readonly [Float32Array, number])[]) => Float32Array.from({ length: size * size }, (_, i) => layers.reduce((sum, [field, much]) => sum + field[i] * much, 0));

/** Draws a curling fibre into a field that repeats. */
function fibre(field: Float32Array, size: number, long: number, wide: number, much: number) {
  let x = rng() * size, y = rng() * size, way = rng() * Math.PI * 2, turn = (rng() - 0.5) * 0.05;
  for (let step = 0; step < long; step++) {
    x += Math.cos(way); y += Math.sin(way); way += turn; turn += (rng() - 0.5) * 0.012;
    const thin = much * Math.min(1, step / 8, (long - step) / 8);
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
      const px = Math.round(x) + a, py = Math.round(y) + b, away = Math.hypot(px - x, py - y), i = ((py + size) % size) * size + ((px + size) % size);
      const here = thin * Math.max(0, 1 - away / wide);
      if (Math.abs(here) > Math.abs(field[i])) field[i] = here;
    }
  }
}

mkdirSync(OUT, { recursive: true });
{
  const size = TOOTH, height = mix(size, [[noise(size, 90), 0.5], [noise(size, 205), 0.75], [noise(size, 410), 1], [noise(size, 1024), 0.8]]);
  const pressed = new Float32Array(size * size), flecks = new Float32Array(size * size);
  for (let i = 0; i < 900; i++) fibre(pressed, size, 24 + rng() * 90, 1.3, 1.5 + rng() * 1.3);
  for (let i = 0; i < 150; i++) fibre(flecks, size, 6 + rng() * 26, 1.25, rng() < 0.55 ? 14 + rng() * 14 : -12 - rng() * 12);
  for (let i = 0; i < height.length; i++) height[i] += pressed[i];
  const pixels = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, next = ((y + 1) % size) * size + ((x + 1) % size), before = ((y + size - 1) % size) * size + ((x + size - 1) % size);
    // A slope that faces the light is lit, one that turns away is not.
    const tone = (height[next] - height[before]) * 2.3 + height[i] * 1.5 + flecks[i];
    PAPER.forEach((base, c) => { pixels[i * 3 + c] = Math.max(0, Math.min(255, Math.round(base + tone))); });
  }
  console.log('tooth', (await sharp(pixels, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: 84, effort: 6 }).toFile(`${OUT}/tooth.webp`)).size);
}
{
  const size = CLOUDS, field = mix(size, [[noise(size, 3), 0.8], [noise(size, 7), 0.65], [noise(size, 15), 0.42], [noise(size, 33), 0.22], [noise(size, 70), 0.12]]);
  const pixels = Buffer.alloc(size * size * 4);
  for (let i = 0; i < field.length; i++) {
    const light = field[i] > 0;
    pixels.set(light ? [166, 158, 158] : [14, 13, 15], i * 4);
    pixels[i * 4 + 3] = Math.min(255, Math.round(Math.abs(field[i]) * (light ? 13 : 34)));
  }
  console.log('clouds', (await sharp(pixels, { raw: { width: size, height: size, channels: 4 } }).webp({ quality: 80, alphaQuality: 90, effort: 6 }).toFile(`${OUT}/clouds.webp`)).size);
}
