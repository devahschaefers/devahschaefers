// Turning a still SVG drawing into a bitmap when the page has nothing else to
// do. Used for what a trip moves (plates.ts here, components/work/plate.ts):
// a browser redraws an SVG whenever its size on screen changes.

/** The longest side of a canvas a browser is sure to keep on the GPU, px. */
export const MAX_SIDE = 4096;
/** How long an idle moment is waited for at most; without requestIdleCallback, when the page has settled, ms. */
const IDLE_WITHIN_MS = 1200;

export function whenIdle(run: () => void) {
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: IDLE_WITHIN_MS });
  else setTimeout(run, IDLE_WITHIN_MS);
}

/** An `<svg>` element's markup, painted on a canvas of its size (class "plate"). */
export async function bitmapOf(markup: string, width: number, height: number): Promise<HTMLCanvasElement> {
  const image = new Image(), url = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' }));
  image.src = url;
  try { await image.decode(); } finally { URL.revokeObjectURL(url); }
  const canvas = document.createElement('canvas');
  canvas.className = 'plate';
  canvas.width = Math.round(width); canvas.height = Math.round(height);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}
