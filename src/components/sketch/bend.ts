// SKETCH. How an open page lies: it comes up steeply out of the fold, is
// highest about a third of the way across, and falls off a little towards its
// free edge. The paper's edges, the shading and every word printed on it
// follow this one curve.
//
// Across the page: 0 at the fold, 1 at the free edge. Heights in CSS px, down.

/** How far down the page lies at the fold, and over what share of the page it comes up from there. */
export const FOLD_DROP = 25;
const RISES_OVER = 0.36;
/** How far its free edge hangs below its highest part, and where that fall begins. */
const EDGE_DROP = 11;
const FALLS_FROM = 0.42;
/** At the fold the page is seen so much from the side that print is narrower by this share. */
const NARROWED = 0.2;

const nearFold = (t: number) => Math.max(0, 1 - t / RISES_OVER), nearEdge = (t: number) => Math.max(0, (t - FALLS_FROM) / (1 - FALLS_FROM));

/** How far down the paper is there, px. */
export const drop = (t: number) => FOLD_DROP * nearFold(t) ** 2.3 + EDGE_DROP * nearEdge(t) ** 2;
/** Its slope there, px down for the whole width of a page. */
export const slope = (t: number) => (-2.3 * FOLD_DROP * nearFold(t) ** 1.3) / RISES_OVER + (2 * EDGE_DROP * nearEdge(t)) / (1 - FALLS_FROM);
/** How wide print is there, and how far (in page widths) that moves it away from the fold. */
export const narrowed = (t: number) => 1 - NARROWED * nearFold(t) ** 2;
export const moved = (t: number) => (NARROWED * RISES_OVER * nearFold(t) ** 3) / 3;
