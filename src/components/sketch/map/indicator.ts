// SKETCH. The reading indicator in the EEG post's margin. NOT DRAWN YET: this
// is only where it plugs in. walk.ts measures the page and calls it.
//
// Units: CSS px from the margin's upper left corner, y down; seconds.

/** What there is to know about the margin. */
export interface Margin {
  /** Its width, and the height the indicator runs over: 0 is the head of the post, `high` is where it is read to the end. */
  wide: number; high: number;
  /** The middle of the foot of the portrait at the head of the post, just above the margin. */
  portrait: { x: number; y: number };
  /** The drawings that lie in the margin, from the top down. Each covers this box. */
  drawings: readonly { left: number; right: number; top: number; foot: number }[];
}
export interface Indicator {
  /** Called every frame. `read`: how far down the post is read, 0 to `high`; it follows the scroll, softened a little. `top`: where the window's upper edge is. */
  step: (dt: number, read: number, top: number) => void;
}

/** Draws the indicator into `into`, an empty element at the margin's upper left corner. Called again, into the same element, when the page is laid out anew. `still`: the reader asked for reduced motion. */
export function drawIndicator(into: HTMLElement, margin: Margin, still: boolean): Indicator {
  into.replaceChildren(); void margin; void still;
  return { step() {} };
}
