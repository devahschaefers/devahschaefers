// The planks on the Work page: a hand-cut outline for each, drawn in a box
// that is stretched to its words. Its corners are off by a hair, a different
// hair for every plank.

import { mulberry32 } from '../forest/world/math';

/** A corner is off by up to this share of the plank's height. */
const OFF = 0.03;

const seedOf = (words: string) => [...words].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);
const tenth = (n: number) => Math.round(n * 10) / 10;

export function board(words: string, width: number, height: number): string {
  const rng = mulberry32(seedOf(words)), off = () => tenth((rng() - 0.5) * 2 * OFF * height);
  const corner = (x: number, y: number) => `${tenth(x + off())} ${tenth(y + off())}`;
  const bow = (x: number, y: number) => `${tenth(x)} ${tenth(y + off())}`;
  const d = `M${corner(0, 0.5)}Q${bow(width / 2, 0)} ${corner(width, 0.5)}L${corner(width, height - 0.5)}Q${bow(width / 2, height)} ${corner(0, height - 0.5)}Z`;
  return `<path class="plank" d="${d}"/>`;
}
