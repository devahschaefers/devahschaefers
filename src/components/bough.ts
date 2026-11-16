// The bough's geometry, shared by everything that hangs from it. Units are
// CSS px on a 1200-wide stage (the page zoom makes the stage fill the
// window; see Layout.astro). The centre line rises a little out of the left
// trunk, then sags towards its tip, and the limb tapers the whole way.
export const STAGE = 1200;
export const X0 = -60;
export const X1 = 1150;

const t = (x: number) => Math.min(1, Math.max(0, (x - X0) / (X1 - X0)));

/** centre line */
export const cy = (x: number) => 46 - 16 * Math.sin(t(x) * 2.2) + 30 * Math.pow(t(x), 2.2);
/** half thickness */
export const hh = (x: number) => 13 * Math.pow(1 - t(x), 1.1) + 3.2;
export const topY = (x: number) => cy(x) - hh(x);
export const botY = (x: number) => cy(x) + hh(x);

export function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let v = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v;
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}

export const f = (n: number) => Math.round(n * 100) / 100;

/** where <main> starts under the bough, and where the side pieces hang */
export const SHEET_X = 350;
export const SHEET_TOP = 140;
export const SIDE_TOP = 186;
export const SIDE_GAP = 34;
