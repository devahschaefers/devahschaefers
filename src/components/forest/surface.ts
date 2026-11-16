// Bitmaps that work on the page and in a worker alike. In a worker there is
// no document, so scratch canvases are OffscreenCanvas; the page's own two
// canvases arrive there already transferred. The drawing API the forest uses
// is the same on both, so contexts are typed as the page's.

export type Surface = HTMLCanvasElement | OffscreenCanvas;

export function surface(w: number, h: number): Surface {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function context(s: Surface, options?: CanvasRenderingContext2DSettings): CanvasRenderingContext2D {
  return s.getContext('2d', options) as unknown as CanvasRenderingContext2D;
}
