// Cut paper, drawn by hand: the outline of a sheet as one path in a 100x100
// box that is stretched to the element (strokes are non-scaling, so only the
// contour moves). The edges are straight cuts that waver a pen-width off
// true, with a slightly clipped corner here and there. Used at build time by
// the Astro components and in the browser by the letter's pager, so every
// sheet on the site is cut by the same hand.

export function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);

const f = (n: number) => Math.round(n * 100) / 100;

export interface PaperOpts {
  /** runs along the top/bottom and along each side */
  nx?: number;
  ny?: number;
  /** waver, in box units (the box is 100 wide and 100 tall) */
  jx?: number;
  jy?: number;
  /** cut the lower right corner off along a diagonal, this far along each
      edge (box units), for a corner that is folded over */
  cut?: [number, number];
}

/** A closed outline, clockwise from the top-left corner. */
export function paperPath(seed: number, { nx = 5, ny = 7, jx = 0.22, jy = 0.22, cut }: PaperOpts = {}): string {
  const r = mulberry(seed);
  const w = (a: number) => r() * a;
  const pts: [number, number][] = [];
  for (let i = 0; i < nx; i++) pts.push([(i / nx) * 100 + (i ? (r() - 0.5) * 6 : 0), w(jy)]);
  for (let i = 0; i < ny; i++) pts.push([100 - w(jx), (i / ny) * 100 + (i ? (r() - 0.5) * 5 : 0)]);
  for (let i = 0; i < nx; i++) {
    const p: [number, number] = [100 - (i / nx) * 100 - (i ? (r() - 0.5) * 6 : 0), 100 - w(jy)];
    if (i === 0 && cut) pts.push([100, 100 - cut[1]], [100 - cut[0], 100]);
    else pts.push(p);
  }
  for (let i = 0; i < ny; i++) pts.push([w(jx), 100 - (i / ny) * 100 - (i ? (r() - 0.5) * 5 : 0)]);
  return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f(x)} ${f(y)}`).join(' ') + 'Z';
}

/** A fold crease across the sheet at `y` (0..100): a line that almost runs true. */
export function creasePath(seed: number, y: number): string {
  const r = mulberry(seed);
  const a = y + (r() - 0.5) * 0.5, b = y + (r() - 0.5) * 0.5, c = y + (r() - 0.5) * 0.5;
  return `M0.6 ${f(a)} Q30 ${f(b)} 52 ${f(a + 0.1)} T99.4 ${f(c)}`;
}
