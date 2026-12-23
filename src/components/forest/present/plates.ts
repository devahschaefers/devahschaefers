// The deep wood as bitmaps, for while the camera moves. At rest it is SVG,
// sharp at any density and never redrawn; but a browser redraws an SVG every
// time its size on screen changes, and a trip (components/trip) changes it
// every frame. So once the page has settled each drawing is painted once onto
// a canvas laid exactly over it, which only shows during a trip
// (Forest.astro), where the compositor scales it for nothing.

/** The wood above the page that a trip brings into view, in page heights. */
const ABOVE = 0.45;
/** Canvas px to a screen px, at most: in motion, and mostly faint, a plate needs no more. */
const DENSITY = 1.5;
/** The longest side of a canvas a browser is sure to keep on the GPU. */
const MAX_SIDE = 4096;
/** Without requestIdleCallback, the page has settled after this long, ms. */
const SETTLED_MS = 600;
const IDLE_WITHIN_MS = 2500;

/** Which drawing the plates are of: a newer one makes the ones on their way stale. */
let edition = 0;

export function makePlates() {
  const mine = ++edition;
  for (const plane of document.querySelectorAll('.has-plate')) plane.classList.remove('has-plate');
  const svgs = [...document.querySelectorAll<SVGSVGElement>('[data-wood]')];
  // One at a time, each when there is nothing else to do.
  const next = () => {
    const svg = svgs.shift();
    if (!svg || mine !== edition) return;
    paint(svg, () => mine === edition).then(() => idle(next), () => idle(next));
  };
  idle(next);
}

function idle(run: () => void) {
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: IDLE_WITHIN_MS });
  else setTimeout(run, SETTLED_MS);
}

async function paint(svg: SVGSVGElement, wanted: () => boolean) {
  const { width: W, height: H } = svg.viewBox.baseVal;
  if (!W || !svg.childElementCount) return;
  // Only as wide as what is on it (the Work tree is one trunk in a wide page).
  const inked = svg.getBBox(), left = Math.max(0, Math.floor(inked.x)), right = Math.min(W, Math.ceil(inked.x + inked.width));
  const top = Math.max(-H * ABOVE, Math.floor(inked.y)), width = right - left, height = H - top;
  const density = Math.min(DENSITY, window.devicePixelRatio || 1, MAX_SIDE / width, MAX_SIDE / height);
  const markup = `<svg xmlns="http://www.w3.org/2000/svg" width="${width * density}" height="${height * density}" viewBox="${left} ${top} ${width} ${height}" stroke-linecap="round" stroke-linejoin="round">${svg.innerHTML}</svg>`;
  const image = new Image(), url = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' }));
  image.src = url;
  try { await image.decode(); } finally { URL.revokeObjectURL(url); }
  if (!wanted()) return;
  const plane = svg.parentElement!, canvas = plane.querySelector('canvas') ?? plane.appendChild(document.createElement('canvas'));
  canvas.className = 'plate';
  canvas.width = Math.round(width * density); canvas.height = Math.round(height * density);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  // Laid out in shares of the page, whatever its zoom.
  const share = (part: number, whole: number) => `${(part / whole) * 100}%`;
  Object.assign(canvas.style, { left: share(left, W), top: share(top, H), width: share(width, W), height: share(height, H) });
  plane.classList.add('has-plate');
}
