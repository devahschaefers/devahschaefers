// The page's own drawings, taken off the page as pictures of its size (used by
// fireflies/lit-wood.ts).

const SHAPES = 'path, rect, circle, ellipse, line, polyline, polygon';
/** The trees carry their look in their markup; the page's other drawings are styled by class. */
const TREES = '[data-wood], [data-forest-trunks]';

const isThere = (svg: SVGSVGElement) => {
  const { width, height } = svg.getBoundingClientRect();
  return width > 0 && height > 0 && (getComputedStyle(svg).visibility !== 'hidden' || svg.classList.contains('has-plate'));
};
function inPlace(svg: SVGSVGElement, inner: string, look = '') {
  const { x, y, width, height } = svg.getBoundingClientRect();
  return `<svg x="${x}" y="${y}" width="${width}" height="${height}" viewBox="${svg.getAttribute('viewBox')}" preserveAspectRatio="${svg.getAttribute('preserveAspectRatio') ?? 'xMidYMid'}" overflow="visible" style="${look}" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
}

/** As it looks on the page, needing none of the page's styles. `scale`: px of the picture to a screen px. */
export function asDrawn(svg: SVGSVGElement, zoom: number, scale: number): string {
  if (!isThere(svg)) return '';
  const copy = svg.cloneNode(true) as SVGSVGElement, { color, opacity: whole } = getComputedStyle(svg);
  if (!svg.matches(TREES)) {
    const shapes = copy.querySelectorAll<SVGElement>(SHAPES);
    svg.querySelectorAll<SVGElement>(SHAPES).forEach((shape, i) => {
      const { fill, stroke, strokeWidth, opacity, vectorEffect } = getComputedStyle(shape);
      const wide = vectorEffect === 'non-scaling-stroke' ? parseFloat(strokeWidth) * zoom * scale : parseFloat(strokeWidth);
      shapes[i].removeAttribute('class');
      shapes[i].style.cssText = `fill:${fill};stroke:${stroke};stroke-width:${wide}px;opacity:${opacity};vector-effect:${vectorEffect}`;
    });
  }
  return inPlace(svg, copy.innerHTML, `color:${color};opacity:${whole}`);
}

/** The forest's canvases that match, drawn where they are. A browser may not let go of a canvas a worker draws: then that one is missing. */
export function addCanvases(ctx: CanvasRenderingContext2D, selector: string, scale: number) {
  for (const drawn of document.querySelectorAll<HTMLCanvasElement>(selector)) {
    const { x, y, width, height } = drawn.getBoundingClientRect();
    if (width && getComputedStyle(drawn).visibility !== 'hidden') try { ctx.drawImage(drawn, x * scale, y * scale, width * scale, height * scale); } catch { /* not to be had */ }
  }
}
