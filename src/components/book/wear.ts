// How a page of the book has aged, in numbers: darker towards its edges, in
// flat steps, and darker still where it goes into the fold. The page has it as
// a picture (paper.ts), the book in the air draws it (large.ts).
//
// Units: px of a page that is WORN_PAGE_WIDE wide.

import { PAGE_WIDTH } from './open-book';

export const WORN_PAGE_WIDE = 840;
/** Each step: its tone (hex: what makes the picture does not read oklch), how far in from the free edges it reaches and how much that wavers, and how far in from the fold. The last two lie in the fold only. */
export const WORN_STEPS = [
  { tone: '#2b2b31', edge: 25, waver: 3.2, fold: 46 },
  { tone: '#27272c', edge: 10, waver: 2, fold: 29 },
  { tone: '#202025', edge: -40, waver: 0, fold: 15 },
  { tone: '#19191d', edge: -40, waver: 0, fold: 5 },
];

/** The same in the book's own units. */
export const WORN = WORN_STEPS.map(({ tone, edge, fold }) => ({ tone, edge: (edge / WORN_PAGE_WIDE) * PAGE_WIDTH, fold: (fold / WORN_PAGE_WIDE) * PAGE_WIDTH }));
