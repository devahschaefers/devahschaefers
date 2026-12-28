// What a reading indicator is: something drawn down the free margin of a post
// that shows how far it has been read. It is the only thing on the page that
// goes with the scroll. There are two: pencil-line.ts and neurons.ts.
//
// Units: CSS px from the indicator's upper left corner, y down, before it is
// enlarged with the page (reading.ts); seconds.

export interface Space {
  /** Its width, and the height it runs over: 0 is the head of the post, `high` is where it is read to the end. */
  wide: number;
  high: number;
  /** The middle of the foot of the portrait at the head of the post, just above it. */
  portrait: { x: number; y: number };
}
export interface Indicator {
  /** Called every frame. `read`: how far down the post is read, 0 to `high`; it follows the scroll, softened a little. */
  step: (dt: number, read: number) => void;
}
/** Draws one into an empty element. `still`: for who wants no motion, nothing goes down it, it is only filled so far. */
export type DrawIndicator = (into: HTMLElement, space: Space, still: boolean) => Indicator;
