// The canopy with Canvas2D, from the frame's draw list (world/canopy.ts):
// the boughs of each batch (a depth) as one compound path, filled with the
// paper and stroked in the ink, then their bark grain as a second; then each
// leaf stamped from its master. It is drawn a canvas at a time, each taking
// the marks whose box crosses it, in the list's order.

import { InkStyle, Shape, type CanopyDrawList } from '../../world/canopy';
import { masters } from '../masters';
import type { Palette } from '../palette';
import * as style from '../style';
import { appendBough, boughPaths, type BoughPaths } from './bough';
import { Stamper } from './ink';

/** A bough's paths, in BoughPaths order. */
const OUTLINE = 0, GRAIN = 1;

export class CanopyPainter {
  private paths: BoughPaths[] = [];
  private generation = -1;
  private stamper = new Stamper();

  constructor(private palette: Palette) {}

  /** The bough outlines for this list's boughs, built again only when their shapes change. */
  private fit(list: CanopyDrawList) {
    if (list.generation === this.generation) return;
    this.generation = list.generation;
    this.paths = [];
    for (let n = 0; n < list.boughCount; n++) this.paths.push(boughPaths(list.length[n], list.bend[n], list.width[n]));
  }

  /**
   * Draw the marks whose box crosses x0..x1, y0..y1 (screen px), in `ink`
   * at `alpha` (the night's dimming); accent leaves in the violet.
   */
  draw(ctx: CanvasRenderingContext2D, list: CanopyDrawList, ink: string, alpha: number,
    x0 = -Infinity, y0 = -Infinity, x1 = Infinity, y1 = Infinity) {
    this.fit(list);
    const { bounds, x, y, angle } = list;
    const crosses = (n: number) => !(bounds[n * 4] > x1 || bounds[n * 4 + 2] < x0 || bounds[n * 4 + 1] > y1 || bounds[n * 4 + 3] < y0);

    // The boughs: each batch as one compound contour. The wind still moves
    // every hinge on its own, but the canvas gets a handful of strokes, not
    // one per bough.
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = ink; ctx.fillStyle = this.palette.bg;
    const boughAlpha = style.BOUGH_ALPHA * alpha;
    for (let start = 0; start < list.boughCount;) {
      let end = start;
      while (end < list.boughCount && list.batch[end] === list.batch[start]) end++;
      let any = false;
      ctx.beginPath();
      for (let n = start; n < end; n++) {
        if (!crosses(n)) continue;
        appendBough(ctx, this.paths[n][OUTLINE], x[n], y[n], angle[n]);
        any = true;
      }
      if (any) {
        ctx.globalAlpha = boughAlpha; ctx.fill();
        ctx.lineWidth = list.style[start] === InkStyle.RootBough ? style.ROOT_BOUGH_OUTLINE : style.BOUGH_OUTLINE; ctx.stroke();
        ctx.beginPath();
        for (let n = start; n < end; n++) {
          if (!crosses(n)) continue;
          appendBough(ctx, this.paths[n][GRAIN], x[n], y[n], angle[n]);
        }
        ctx.globalAlpha = boughAlpha * style.BARK_GRAIN_STRENGTH; ctx.lineWidth = style.BARK_GRAIN_WIDTH; ctx.stroke();
      }
      start = end;
    }
    ctx.globalAlpha = 1;

    // The leaves, each on its twig, turned by its own flutter.
    const leaf = masters.plants.part('leaf'), oak = masters.plants.part('oak');
    const stamper = this.stamper;
    stamper.begin(ctx, this.palette);
    for (let n = list.boughCount; n < list.count; n++) {
      if (!crosses(n)) continue;
      const accent = list.style[n] === InkStyle.AccentLeaf;
      stamper.put(list.shape[n] === Shape.Oak ? oak : leaf, accent ? this.palette.violet : ink,
        alpha * (accent ? style.ACCENT_LEAF_ALPHA : style.LEAF_ALPHA), x[n], y[n], angle[n], list.scale[n]);
    }
    stamper.end();
  }
}
