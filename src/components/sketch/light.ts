// SKETCH. The forest's light on the page: two shafts that lean the way the
// ones between the trees do. One small picture, made at build time, because
// Firefox paints gradients of a page's size too slowly to scroll.
import sharp from 'sharp';

/** How high the picture stands on the page, CSS px (it is as wide as the page); further down a long page the light comes again. */
export const LIGHT_HIGH = 1500;
/** The picture itself, px: there is nothing sharp in it. */
const WIDE = 260, HIGH = 380;
const PAPER = '#313036', LIGHT = '#aeacb8';
/** How far a shaft moves to the right on its way down the picture, in picture widths. */
const LEAN = 0.62;
/** Where each shaft enters at the top, how wide it is and how wide its soft edge is, in picture widths; and how strong it is. */
const SHAFTS = [{ at: 0.3, wide: 0.17, soft: 0.05, strong: 0.05 }, { at: 0.56, wide: 0.07, soft: 0.04, strong: 0.038 }];

let lit: Promise<string> | undefined;
export const lightOnPaper = () => (lit ??= draw());
async function draw(): Promise<string> {
  const band = (from: number, wide: number, strong: number) => `<path d="M${from * WIDE} 0h${wide * WIDE}l${LEAN * WIDE} ${HIGH}h${-wide * WIDE}Z" fill="${LIGHT}" opacity="${strong}"/>`;
  // It comes in at the top and is gone at the foot, so that no edge shows where the picture repeats. A soft edge is a pile of narrower and narrower bands.
  const LAYERS = 6;
  const shafts = SHAFTS.flatMap(({ at, wide, soft, strong }) => Array.from({ length: LAYERS }, (_, i) => { const inwards = (soft * i) / LAYERS; return band(at + inwards, wide - 2 * inwards, strong / LAYERS); })).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDE}" height="${HIGH}"><defs><linearGradient id="fade" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="0.09" stop-color="#fff"/><stop offset="0.55" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient><mask id="down"><rect width="${WIDE}" height="${HIGH}" fill="url(#fade)"/></mask></defs><rect width="${WIDE}" height="${HIGH}" fill="${PAPER}"/><g mask="url(#down)">${shafts}</g></svg>`;
  return `url(data:image/png;base64,${(await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer()).toString('base64')})`;
}
