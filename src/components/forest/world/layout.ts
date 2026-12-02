// The page the forest stands round, in screen px: its size, where the text
// column is (the clearing), and where the words are this frame.

export interface Layout {
  /** the forest's size, screen px */
  W: number;
  H: number;
  /** the content column's edges, screen px */
  colL: number;
  colR: number;
  /** the page zoom (1-2): scenery and creatures scale by it to keep proportion with the type */
  zoom: number;
  /** a phone-width layout: fewer, smaller trees */
  mobile: boolean;
  /** centre line of the fingerpost, screen px, or -1 when the nav is a plank */
  postX: number;
  /**
   * The copy's text box on screen this frame, kept current by the scene as
   * the page scrolls (see overCopy); left Infinity and right -Infinity when
   * the page has none.
   */
  readL: number;
  readT: number;
  readR: number;
  readB: number;
}

/**
 * How far (x, y) lies over the words: 0 out in the forest and across most of
 * the paper's margin, easing up over the last `band` px to 1 at the text box
 * and inside it. What passes in front of the page thins out by it, so the
 * world still crosses the sheet's edges but leaves the lines readable.
 */
export function overCopy(layout: Layout, x: number, y: number, band: number): number {
  const d = Math.min(x - layout.readL, layout.readR - x, y - layout.readT, layout.readB - y);
  if (d >= 0) return 1;
  if (d <= -band) return 0;
  const k = 1 + d / band;
  return k * k * (3 - 2 * k);
}
