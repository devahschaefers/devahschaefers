// The forest floor with Canvas2D: grass tufts, ferns, pebbles and puddles,
// each placed from the botanical masters where world/flora.ts grew it and
// leaning as it has blown.

import type { Flora } from '../../world/flora';
import { overCopy } from '../../world/layout';
import { masters } from '../masters';
import type { Palette } from '../palette';
import * as style from '../style';
import { placePart } from './ink';

/** Master sizes, units: a grass tuft is GRASS_MASTER tall, a fern FERN_MASTER, a pebble PEBBLE_MASTER across; a puddle PUDDLE_MASTER_X by PUDDLE_MASTER_Y. */
const GRASS_MASTER = 32;
const FERN_MASTER = 54;
const PEBBLE_MASTER = 7;
const PUDDLE_MASTER_X = 50;
const PUDDLE_MASTER_Y = 6;
/** Plants stand ROOTS px below the bottom edge, so no foot shows. */
const ROOTS = 1;
/** A tuft leans half as far as its blades. */
const TUFT_LEAN = 0.5;
/** A tuft in front of the page is judged against the words at GRASS_LINE px above the bottom (times the zoom). */
const GRASS_LINE = 20;
/** A puddle lies PUDDLE_UP px above its place. */
const PUDDLE_UP = 2;

export class GroundPainter {
  constructor(private flora: Flora, private palette: Palette) {}

  /** Grass (the gutter tufts, or with `front` the ones under the column), ferns and pebbles. */
  drawGround(ctx: CanvasRenderingContext2D, ink: string, alpha: number, front = false) {
    const flora = this.flora, layout = flora.layout, H = layout.H, palette = this.palette;
    const want = front ? 1 : 0;
    ctx.globalAlpha = alpha * style.GRASS_ALPHA;
    // In front of the page, a tuft standing under the words is cropped to
    // stubble and fades, so the last line on screen stays clear; out at the
    // paper's edges and margins the grass stands full height across it.
    const zoom = layout.zoom, band = style.COPY_FADE_BAND * zoom, grassLine = H - GRASS_LINE * zoom;
    for (let i = 0; i < flora.tuftCount; i++) {
      if (flora.tuftInFront[i] !== want) continue;
      const s = flora.tuftHeight[i] / GRASS_MASTER, k = front ? overCopy(layout, flora.tuftX[i], grassLine, band) : 0;
      if (front) ctx.globalAlpha = alpha * style.GRASS_ALPHA * (1 - style.GRASS_OVER_COPY_FADE * k);
      placePart(ctx, masters.plants.part('grass'), palette, ink,
        flora.tuftX[i], H + ROOTS, flora.tuftLean[i] * TUFT_LEAN, s * (1 - style.GRASS_OVER_COPY_NARROW * k), s * (1 - style.GRASS_OVER_COPY_SHORT * k));
    }
    if (front) { ctx.globalAlpha = 1; return; }
    ctx.globalAlpha = alpha * style.FERN_ALPHA;
    for (let i = 0; i < flora.fernCount; i++) {
      placePart(ctx, masters.plants.part('fern'), palette, ink,
        flora.fernX[i], H + ROOTS, flora.fernLean[i], flora.fernFacing[i] * flora.fernHeight[i] / FERN_MASTER, flora.fernHeight[i] / FERN_MASTER);
    }
    ctx.globalAlpha = alpha * style.PEBBLE_ALPHA;
    const pebbles = flora.pebbles;
    for (let i = 0; i < pebbles.length; i += 3) {
      placePart(ctx, masters.plants.part('pebble'), palette, ink, pebbles[i], pebbles[i + 1], 0, pebbles[i + 2] / PEBBLE_MASTER);
    }
    ctx.globalAlpha = 1;
  }

  /** The puddles, at `alpha` (how wet the ground is, dimmed). */
  drawPuddles(ctx: CanvasRenderingContext2D, ink: string, alpha: number) {
    if (alpha < style.PUDDLE_MIN_ALPHA) return;
    ctx.globalAlpha = alpha * style.PUDDLE_ALPHA;
    for (const p of this.flora.puddles) {
      placePart(ctx, masters.plants.part('puddle'), this.palette, ink, p.x, p.y - PUDDLE_UP, 0, p.rx / PUDDLE_MASTER_X, p.ry / PUDDLE_MASTER_Y);
    }
    ctx.globalAlpha = 1;
  }
}
