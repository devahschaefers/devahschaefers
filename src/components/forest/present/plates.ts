// The trees as bitmaps, for while the camera moves: the rings of the deep
// wood and the clearing's own trunks. At rest they are SVG, sharp at any
// density and never redrawn; but a browser redraws an SVG every time its size
// on screen changes, and a trip (components/trip) changes it every frame. So
// once the page has settled each drawing is painted once onto a canvas laid
// exactly over it, which only shows during a trip (Forest.astro), where the
// compositor scales it for nothing.

import { bitmapOf, MAX_SIDE, whenIdle } from './bitmap';

/** The wood above the page that a trip brings into view, in page heights. */
const ABOVE = 0.45;
/** Canvas px to a screen px, at most: in motion, and mostly faint, a plate needs no more. */
const DENSITY = 1.5;
const DRAWINGS = '[data-wood], [data-forest-trunks]';

/** Which drawing the plates are of: a newer one makes the ones on their way stale. */
let edition = 0;

export function makePlates() {
  const mine = ++edition, svgs = [...document.querySelectorAll<SVGSVGElement>(DRAWINGS)];
  for (const svg of svgs) svg.classList.remove('has-plate');
  // One at a time, each when there is nothing else to do.
  const next = () => {
    const svg = svgs.shift();
    if (!svg || mine !== edition) return;
    paint(svg, () => mine === edition).then(() => whenIdle(next), () => whenIdle(next));
  };
  whenIdle(next);
}

async function paint(svg: SVGSVGElement, wanted: () => boolean) {
  const { width: W, height: H } = svg.viewBox.baseVal;
  if (!W || !svg.childElementCount) return;
  // Only as wide as what is on it (the Work tree is one trunk in a wide page).
  const inked = svg.getBBox(), left = Math.max(0, Math.floor(inked.x)), right = Math.min(W, Math.ceil(inked.x + inked.width));
  const above = 'wood' in svg.dataset ? H * ABOVE : 0, top = Math.max(-above, Math.floor(inked.y)), width = right - left, height = H - top;
  const density = Math.min(DENSITY, window.devicePixelRatio || 1, MAX_SIDE / width, MAX_SIDE / height);
  const { color } = getComputedStyle(svg);
  const canvas = await bitmapOf(`<svg xmlns="http://www.w3.org/2000/svg" width="${width * density}" height="${height * density}" viewBox="${left} ${top} ${width} ${height}" style="color:${color}" stroke-linecap="round" stroke-linejoin="round">${svg.innerHTML}</svg>`, width * density, height * density);
  if (!wanted()) return;
  // Laid out in shares of the page, whatever its zoom.
  const share = (part: number, whole: number) => `${(part / whole) * 100}%`;
  Object.assign(canvas.style, { left: share(left, W), top: share(top, H), width: share(width, W), height: share(height, H) });
  if (svg.nextElementSibling?.classList.contains('plate')) svg.nextElementSibling.remove();
  svg.after(canvas);
  svg.classList.add('has-plate');
}
