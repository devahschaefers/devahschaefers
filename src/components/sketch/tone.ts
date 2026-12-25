// SKETCH. The paper's tone: where the sheet is thinner the dark shows through,
// where it is thicker it takes the light. One small picture that repeats, made
// at build time, because Firefox paints stacked gradients of this size too
// slowly to scroll.
import sharp from 'sharp';

/** The tile on the page, CSS px, and how many of those one pixel of the picture covers: there is nothing sharp in it. */
export const TONE = { wide: 940, high: 1130 };
const COARSE = 5;
const PAPER = '#29282d', LIGHT = '#57565f', DARK = '#0f0f11';
/** Middle, reach across and down (CSS px), colour and strength of each patch. */
const PATCHES = [
  [560, 70, 420, 300, LIGHT, 0.27], [150, 640, 380, 310, LIGHT, 0.22], [760, 760, 330, 270, LIGHT, 0.24],
  [330, 330, 330, 230, DARK, 0.27], [820, 430, 270, 220, DARK, 0.24], [480, 940, 360, 200, DARK, 0.28],
] as const;

export async function toneTile(): Promise<string> {
  const { wide, high } = TONE;
  // Each patch is laid down again a tile further on every side, so that the edges meet.
  const patches = PATCHES.flatMap(([x, y, across, down], i) => [-wide, 0, wide].flatMap((dx) => [-high, 0, high].map((dy) => `<ellipse cx="${x + dx}" cy="${y + dy}" rx="${across}" ry="${down}" fill="url(#p${i})"/>`))).join('');
  const fades = PATCHES.map(([, , , , colour, much], i) => `<radialGradient id="p${i}"><stop offset="0" stop-color="${colour}" stop-opacity="${much}"/><stop offset="0.5" stop-color="${colour}" stop-opacity="${much * 0.5}"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${wide / COARSE}" height="${high / COARSE}" viewBox="0 0 ${wide} ${high}"><defs>${fades}</defs><rect width="${wide}" height="${high}" fill="${PAPER}"/>${patches}</svg>`;
  return `url(data:image/png;base64,${(await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer()).toString('base64')})`;
}
