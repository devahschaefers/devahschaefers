// SKETCH.
import { Pen } from '../ink/pen';
/** The paper itself: short fibres here and there. A tile of `size` px. */
export function fibres(size: number): string {
  const pen = new Pen(17);
  let d = '';
  for (let i = 0; i < 26; i++) {
    const x = 8 + pen.random() * (size - 26), y = 6 + pen.random() * (size - 12), a = pen.random() * Math.PI, long = 2 + pen.random() * 7;
    d += `M${x.toFixed(1)} ${y.toFixed(1)}q${(Math.cos(a) * long * 0.5 + pen.jitter(1.5)).toFixed(1)} ${(Math.sin(a) * long * 0.5 + pen.jitter(1.5)).toFixed(1)} ${(Math.cos(a) * long).toFixed(1)} ${(Math.sin(a) * long).toFixed(1)}`;
  }
  return `<path d="${d}"/>`;
}
