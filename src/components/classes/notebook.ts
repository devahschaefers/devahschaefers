// The notebook out of the backpack: a spiral-bound one, card covers, its pages
// a shade lighter than the night, as every paper on this site. Shut, it is one
// drawing (its cover); open, its two pages are ordinary parts of the page with
// this paper drawn behind the words, so that they can be as tall as the words.
//
// Units: CSS px at the page's own zoom, unless said otherwise.

import { mulberry32 } from '../forest/world/math';
import { Pen } from '../ink/pen';

/** The cover is drawn this large and stretched to the page it lies on. */
export const COVER = { width: 476, height: 620 };
/** The wire goes through the paper once every this many px, a loop of it reaching this far over each page. */
export const COIL_GAP = 19;
export const COIL_REACH = 15;
/** The drawing of the coil is this wide. */
export const COIL_WIDE = 44;

const tenth = (n: number) => Math.round(n * 10) / 10;

/** The outline of a leaf of paper or card: straight edges a hair off true, round corners away from the spine. `spine` is the side the wire is on. */
export function leafOutline(width: number, height: number, spine: -1 | 1, corner: number, seed: number): string {
  const rng = mulberry32(seed), off = (by = 0.8) => (rng() - 0.5) * 2 * by, out = spine < 0 ? width : 0, inn = spine < 0 ? 0 : width, c = spine * corner;
  const p = (x: number, y: number) => `${tenth(x)} ${tenth(y)}`;
  return `M${p(inn, off())}Q${p(width / 2, off(1.3))} ${p(out + c, off())}Q${p(out, 0)} ${p(out + off(0.4), corner)}`
    + `Q${p(out + off(1.4), height / 2)} ${p(out, height - corner)}Q${p(out, height)} ${p(out + c, height + off())}Q${p(width / 2, height + off(1.3))} ${p(inn, height + off())}Z`;
}

/** Holes down the spine side, for a page `height` tall. */
export function holes(x: number, height: number): string {
  let d = '';
  for (let y = COIL_GAP; y < height - COIL_GAP * 0.6; y += COIL_GAP) d += `M${tenth(x - 1.9)} ${tenth(y)}a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0Z`;
  return d;
}

/**
 * The wire down the spine, `height` tall, its middle at x = 0. Each turn comes
 * out of a hole on one side, over the spine, and into the hole across from it.
 */
export function coil(height: number): string {
  const pen = new Pen(611), r = COIL_REACH;
  let front = '', shade = '';
  for (let y = COIL_GAP; y < height - COIL_GAP * 0.6; y += COIL_GAP) {
    const a = pen.jitter(0.5), b = pen.jitter(0.5);
    for (const lift of [0, 2.6]) front += `M${-r} ${tenth(y - lift + 1.3)}C${tenth(-r * 0.7)} ${tenth(y - 9 - lift + a)} ${tenth(r * 0.7)} ${tenth(y - 9 - lift + b)} ${r} ${tenth(y - lift + 1.3)}`;
    shade += `M${tenth(-r * 0.45)} ${tenth(y - 5.6)}l1.6 -2.4M${tenth(-r * 0.2)} ${tenth(y - 6.4)}l1.6 -2.4`;
  }
  return pen.add('ink-shape', holes(-r, height) + holes(r, height)).add('ink-line', front).add('ink-fine', shade).take();
}

/** The front cover as it comes out of the bag: card, a frame, and a label with nothing written on it yet. */
export function cover(): string {
  const pen = new Pen(613), { width: w, height: h } = COVER;
  pen.add('ink-shape', leafOutline(w, h, -1, 16, 614));
  pen.add('ink-fine', `M44 ${h - 10}Q${w / 2} ${h - 8.6} ${w - 20} ${h - 10}Q${w - 9} ${h - 11} ${w - 9} ${h - 22}L${w - 9.6} 24`);
  pen.add('ink-line', `M40 0.5Q41 ${h / 2} 40 ${h}`).add('ink-fine', `M46 0.5L46 ${h}`);
  pen.shape('ink-paper', [[150, 108], [366, 106], [367, 232], [149, 233]], 1).shape('ink-fine', [[157, 115], [359, 113], [360, 225], [156, 226]], 0.8);
  pen.add('ink-line', 'M180 158Q250 156 336 157M180 190Q250 189 302 190');
  // A sprig, pressed into the card.
  pen.add('ink-line', 'M222 520Q246 456 292 398M242 474Q214 468 206 440Q240 440 246 464M258 442Q236 430 236 402Q266 410 264 432M276 416Q262 398 270 374Q292 390 282 408M250 460Q276 466 296 448Q276 432 256 446M266 432Q296 434 312 412Q290 400 272 420M292 398Q290 372 314 358Q326 384 292 398');
  pen.add('ink-fine', 'M244 472Q226 458 210 443M262 438Q250 420 240 406M280 410Q276 392 272 380M254 454Q274 452 290 448M270 426Q290 420 306 413M294 396Q302 378 312 362');
  pen.hatch('ink-fine', [w - 3, 330], [w - 3, h - 30], 26, -15, 12);
  pen.add('ink-fine', holes(20, h));
  return pen.take();
}

/** The inside of the cover, seen as it swings round behind the notebook: bare card, the wire's holes at its right. */
export function coverInside(): string {
  const pen = new Pen(619), { width: w, height: h } = COVER;
  pen.add('ink-shape', leafOutline(w, h, 1, 16, 620));
  pen.add('ink-line', `M${w - 40} 0.5Q${w - 41} ${h / 2} ${w - 40} ${h}`).add('ink-fine', `M${w - 46} 0.5L${w - 46} ${h}`);
  pen.add('ink-fine', `M12 24L11 ${h - 24}M24 ${h - 11}Q${w / 2} ${h - 9.6} ${w - 52} ${h - 11}`);
  pen.add('ink-fine', holes(w - 20, h));
  return pen.take();
}

/** The wire where the notebook is folded right round: out of the hole, over the edge and away behind. */
export function coilRound(height: number): string {
  const pen = new Pen(617), r = COIL_REACH;
  let front = '';
  for (let y = COIL_GAP; y < height - COIL_GAP * 0.6; y += COIL_GAP) {
    const a = pen.jitter(0.5);
    for (const lift of [0, 2.6]) front += `M${r} ${tenth(y - lift + 1.3)}C${tenth(r * 0.6)} ${tenth(y - 8 - lift + a)} -7 ${tenth(y - 9 - lift)} -9 ${tenth(y - lift - 2)}`;
  }
  return pen.add('ink-shape', holes(r, height)).add('ink-line', front).take();
}
