// Drawing a master's parts with Canvas2D: each mark filled and stroked in its
// palette role, at the layer's alpha times the mark's own opacity, its pen
// thickened as the part is drawn smaller (style.strokeWeight).
//
// Canvas state is only touched when it changes between marks: a fern is fifty
// marks in one ink, and the setters were a third of the frame.

import type { Part } from '../masters';
import type { Palette } from '../palette';
import { strokeWeight } from '../style';

/** Draw one part in the current transform and alpha; `weight` multiplies its pen widths. */
export function inkPart(ctx: CanvasRenderingContext2D, part: Part, palette: Palette, ink = palette.ink, weight = 1) {
  const alpha = ctx.globalAlpha;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  let currentAlpha = alpha, fill = '', stroke = '', width = -1;
  for (let i = 0; i < part.length; i++) {
    const mark = part[i];
    const markAlpha = alpha * mark.alpha;
    if (markAlpha !== currentAlpha) { ctx.globalAlpha = markAlpha; currentAlpha = markAlpha; }
    if (mark.fill !== 'none') {
      const f = mark.fill === 'paper' ? palette.bg : mark.fill === 'violet' ? palette.violet : ink;
      if (f !== fill) { ctx.fillStyle = f; fill = f; }
      ctx.fill(mark.path);
    }
    if (mark.stroke !== 'none') {
      const s = mark.stroke === 'violet' ? palette.violet : ink;
      if (s !== stroke) { ctx.strokeStyle = s; stroke = s; }
      const w = mark.width * weight;
      if (w !== width) { ctx.lineWidth = w; width = w; }
      ctx.stroke(mark.path);
    }
  }
  if (currentAlpha !== alpha) ctx.globalAlpha = alpha;
}

/** Draw one part at (x, y), turned by `angle` (radians) and scaled by (scaleX, scaleY), its pen weighted by scaleX. */
export function placePart(ctx: CanvasRenderingContext2D, part: Part, palette: Palette, ink: string,
  x: number, y: number, angle = 0, scaleX = 1, scaleY = scaleX) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(scaleX, scaleY);
  inkPart(ctx, part, palette, ink, strokeWeight(Math.abs(scaleX))); ctx.restore();
}

/**
 * Many small copies of one or two parts (the canopy's leaves): one
 * setTransform per copy instead of save/translate/rotate/scale/restore, and
 * the same change-only state as `inkPart`, carried across the whole run.
 * Call `begin` once, `put` per copy, `end` to restore the transform.
 */
export class Stamper {
  /** the transform at `begin` (a, b, c, d, e, f), which every copy is placed in */
  private baseA = 1; private baseB = 0; private baseC = 0; private baseD = 1; private baseE = 0; private baseF = 0;
  private alpha = -1; private fill = ''; private stroke = ''; private width = -1;
  private ctx!: CanvasRenderingContext2D;
  private palette!: Palette;

  begin(ctx: CanvasRenderingContext2D, palette: Palette) {
    const m = ctx.getTransform();
    this.baseA = m.a; this.baseB = m.b; this.baseC = m.c; this.baseD = m.d; this.baseE = m.e; this.baseF = m.f;
    this.ctx = ctx; this.palette = palette;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    this.alpha = -1; this.fill = ''; this.stroke = ''; this.width = -1;
  }

  put(part: Part, ink: string, alpha: number, x: number, y: number, angle: number, scale: number) {
    const { ctx, palette, baseA: A, baseB: B, baseC: C, baseD: D } = this;
    const cos = Math.cos(angle) * scale, sin = Math.sin(angle) * scale;
    ctx.setTransform(A * cos + C * sin, B * cos + D * sin, C * cos - A * sin, D * cos - B * sin, A * x + C * y + this.baseE, B * x + D * y + this.baseF);
    const weight = strokeWeight(scale);
    for (let i = 0; i < part.length; i++) {
      const mark = part[i];
      const markAlpha = alpha * mark.alpha;
      if (markAlpha !== this.alpha) { ctx.globalAlpha = markAlpha; this.alpha = markAlpha; }
      if (mark.fill !== 'none') {
        const f = mark.fill === 'paper' ? palette.bg : mark.fill === 'violet' ? palette.violet : ink;
        if (f !== this.fill) { ctx.fillStyle = f; this.fill = f; }
        ctx.fill(mark.path);
      }
      if (mark.stroke !== 'none') {
        const s = mark.stroke === 'violet' ? palette.violet : ink;
        if (s !== this.stroke) { ctx.strokeStyle = s; this.stroke = s; }
        const w = mark.width * weight;
        if (w !== this.width) { ctx.lineWidth = w; this.width = w; }
        ctx.stroke(mark.path);
      }
    }
  }

  end() {
    this.ctx.setTransform(this.baseA, this.baseB, this.baseC, this.baseD, this.baseE, this.baseF);
    this.ctx.globalAlpha = 1;
  }
}
