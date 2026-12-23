// How anything on a trip gets from one state to another: begun and ended
// softly, also if it is already moving when it begins. All over r, 0 to 1.

/** 0 to 1: a quintic, at its fastest (SOFT_PEAK) half way. */
export const soft = (r: number) => r * r * r * (10 - 15 * r + 6 * r * r);
export const softSlope = (r: number) => 30 * r * r * (1 - r) * (1 - r);
export const SOFT_PEAK = 1.875;

/** What a speed of 1 at the start adds to that, until it is spent. */
export const spent = (r: number) => r - 6 * r ** 3 + 8 * r ** 4 - 3 * r ** 5;
export const spentSlope = (r: number) => 1 - 18 * r ** 2 + 32 * r ** 3 - 15 * r ** 4;

/** From 0 to 1, half way, and back to 0. */
export const arc = (r: number) => 64 * (r * (1 - r)) ** 3;
