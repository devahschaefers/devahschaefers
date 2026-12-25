// SKETCH. A hanging plank: the tree's name tag seen from close by. Drawn in a
// box that is stretched to its words.
import { mulberry32 } from '../forest/world/math';

export function plank(seed: number, width: number, height: number): string {
  const rng = mulberry32(seed), off = (n: number) => (rng() - 0.5) * 2 * n, p = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  const chip = 0.25 + rng() * 0.5;
  const d = `M${p(off(1.4), off(1.6))}Q${p(width * 0.4, off(1.5))} ${p(width, off(1.6))}L${p(width + off(3), height * chip)}l${p(-3 - rng() * 3, 2.5)}l${p(3 + rng() * 2, 3)}L${p(width + off(3), height + off(1.6))}Q${p(width * 0.6, height + off(1.5))} ${p(off(1.4), height + off(1.6))}Z`;
  let grain = '';
  for (const share of [0.12, 0.3, 0.52, 0.74, 0.9]) {
    let x = 6 + rng() * 60;
    while (x < width - 30) {
      const long = 40 + rng() * 190, y = height * share + off(2), end = Math.min(width - 6, x + long);
      grain += `M${p(x, y)}Q${p((x + end) / 2, y + off(2.2))} ${p(end, y + off(1))}`;
      x = end + 30 + rng() * 160;
    }
  }
  return `<path class="face" d="${d}"/><path class="lines" d="${grain}"/>`;
}
