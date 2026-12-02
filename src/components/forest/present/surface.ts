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

/**
 * A surface's WebGL2 context, asked for once and remembered. Every later call
 * returns the same context without calling getContext again: Firefox re-runs
 * its context hand-over on each getContext of a canvas transferred to a
 * worker, which flickers (bugzilla 2004797) and, in some versions, throws
 * "Cannot update created context to different thread" and stopped the forest.
 */
const webgl2Contexts = new WeakMap<Surface, WebGL2RenderingContext>();
export function webgl2Context(s: Surface, attributes?: WebGLContextAttributes): WebGL2RenderingContext | null {
  const known = webgl2Contexts.get(s);
  if (known) return known;
  const gl = s.getContext('webgl2', attributes) as WebGL2RenderingContext | null;
  if (gl) webgl2Contexts.set(s, gl);
  return gl;
}
/** The WebGL2 context made on `s` before, if any (never makes one). */
export const existingWebgl2Context = (s: Surface) => webgl2Contexts.get(s) ?? null;
