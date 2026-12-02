// Numbers for the world: easing, seeded randomness and smooth noise.
//
// The scene is regenerated on every resize, so everything structural (where
// the trees stand, how the branches fork) comes from a seeded generator and
// lands in the same place each time. Motion uses the smooth noise below rather
// than Math.random, so it never pops.

export const TAU = Math.PI * 2;

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 0 below e0, 1 above e1, an S-curve between. */
export function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** mulberry32: a tiny, fast seeded generator of numbers in [0, 1); good enough for scenery. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An integer hashed to [0, 1). */
export function hashToUnit(n: number): number {
  let x = Math.imul(n | 0, 374761393);
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/** Smooth 1-D value noise in [0, 1): a hashed value at each integer, eased between. */
export function valueNoise(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const eased = f * f * (3 - 2 * f);
  return hashToUnit(i) * (1 - eased) + hashToUnit(i + 1) * eased;
}

/** The same noise recentred on 0, roughly -1..1. */
export const signedNoise = (x: number) => valueNoise(x) * 2 - 1;
