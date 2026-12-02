// ?forest=debug: a cheap overlay for looking under the forest. Outlines every
// canvas the forest shows (from the boxes the page placed them by) and a
// panel with the forest's own frame rate, the density it draws at, which
// painter has the canopy, and the bitmap memory in use. Page side only, read
// through inspect() twice a second, so it costs the forest nothing.

import { BOX, Show } from './tile';

/** How often the overlay reads the forest, ms. */
const REFRESH_MS = 500;
const SVG_NS = 'http://www.w3.org/2000/svg';
/** Outline colours by how a canvas is shown. */
const OUTLINE: Record<number, string> = { [Show.Top]: '#ff3b8d', [Show.Bottom]: '#3bd1ff', [Show.Stretch]: '#ffd23b' };

/** What the overlay reads from the host. */
export interface DebugSource {
  /** every canvas's last box (BOX floats: id, x, y, w, h, show, scale) */
  boxes(): Iterable<Float32Array>;
  /** screen px per CSS px inside the zoomed page, and the stage's height in screen px */
  zoom(): number;
  stageHeight(): number;
  inspect(): Promise<unknown>;
}

interface Inspect {
  drawn: number; size: [number, number, number]; view: { magnification: number };
  bitmapMB: number; canvases: number; tier: number; fps: number; offThread: boolean;
  canopy: { renderer: string };
}

export function startDebug(source: DebugSource) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('style', 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483646');
  const panel = document.createElement('pre');
  panel.setAttribute('style', 'position:fixed;left:8px;bottom:8px;margin:0;padding:6px 8px;font:11px/1.4 ui-monospace,monospace;'
    + 'color:#fff;background:rgba(0,0,0,.72);border-radius:4px;pointer-events:none;z-index:2147483647');
  document.body.append(svg, panel);
  let lastDrawn = -1, lastAt = 0;

  const refresh = async () => {
    const info = await source.inspect() as Inspect | undefined;
    if (!info) return;
    const now = performance.now();
    const fps = lastDrawn >= 0 && now > lastAt ? (info.drawn - lastDrawn) * 1000 / (now - lastAt) : 0;
    lastDrawn = info.drawn; lastAt = now;
    const density = info.size[2] * (info.view?.magnification ?? 1);
    panel.textContent = [
      `forest ${fps.toFixed(1)} fps (tier ${info.tier}, cap ${info.fps})`,
      `density ${density.toFixed(2)} device px / screen px`,
      `canopy ${info.canopy.renderer === 'webgl2' ? 'webgl' : 'canvas'}${info.offThread ? ', in a worker' : ', on the page'}`,
      `bitmaps ${info.bitmapMB} MB on ${info.canvases} canvases`,
    ].join('\n');

    const zoom = source.zoom(), stageHeight = source.stageHeight();
    let rects = '';
    for (const box of source.boxes()) {
      const [, x, y, w, h, show] = box;
      if (show === Show.Hidden || box.length < BOX) continue;
      if (show === Show.Stretch) { rects += `<rect x="1" y="1" width="calc(100% - 2px)" height="calc(100% - 2px)" fill="none" stroke="${OUTLINE[show]}" stroke-dasharray="6 4"/>`; continue; }
      const top = show === Show.Bottom ? stageHeight - y - h : y;
      rects += `<rect x="${x / zoom}" y="${top / zoom}" width="${w / zoom}" height="${h / zoom}" fill="none" stroke="${OUTLINE[show]}" stroke-width="1"/>`;
    }
    svg.innerHTML = rects;
  };
  refresh();
  window.setInterval(refresh, REFRESH_MS);
}
