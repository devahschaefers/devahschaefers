// The trunks as SVG, which the page shows as vectors: they never move, so
// the browser rasterises them once at the screen's own density and keeps the
// result. Each is one of the trunk masters, stretched onto the trunk's foot,
// lean and height.

import type { Trunk } from '../../world/flora';
import { masters, type InkRole, type Mark, type Part } from '../masters';
import type { Palette } from '../palette';
import { TRUNK_ALPHA } from '../style';

/** The trunk masters are TRUNK_MASTER_WIDTH units wide at the foot and TRUNK_MASTER_HEIGHT tall. */
const TRUNK_MASTER_WIDTH = 56;
const TRUNK_MASTER_HEIGHT = 720;
/** Matrix entries are written to this many decimals. */
const MATRIX_DECIMALS = 5;

/** Colours for SVG marks: CSS colour expressions (var() allowed). */
export interface SvgInk { ink: string; paper: string; violet: string }

function svgStyle(mark: Mark, c: SvgInk, alpha: string, weight: string): string {
  const colour = (k: InkRole) => k === 'paper' ? c.paper : k === 'violet' ? c.violet : c.ink;
  const a = mark.alpha === 1 ? alpha : `calc(${alpha} * ${mark.alpha})`;
  let style = mark.fill === 'none' ? 'fill:none' : `fill:${colour(mark.fill)};fill-opacity:${a}`;
  if (mark.stroke !== 'none') style += `;stroke:${colour(mark.stroke)};stroke-opacity:${a};stroke-width:${weight === '1' ? mark.width : `calc(${weight} * ${mark.width})`}`;
  return style;
}

/**
 * One part as SVG path markup. `alpha` and `weight` are CSS number
 * expressions; per mark they multiply in the mark's own opacity and width,
 * as inkPart does with globalAlpha and lineWidth.
 */
export function svgPart(part: Part, c: SvgInk, alpha: string, weight = '1'): string {
  let out = '';
  for (const mark of part) out += `<path d="${mark.d}" style="${svgStyle(mark, c, alpha, weight)}"/>`;
  return out;
}

/** The transform that stretches a trunk master onto a trunk's foot, lean and height. */
export function trunkMatrix(trunk: Trunk): string {
  const height = trunk.footY - trunk.topY;
  const matrix = [trunk.footWidth / TRUNK_MASTER_WIDTH, 0, -(trunk.topX - trunk.footX) / TRUNK_MASTER_HEIGHT, height / TRUNK_MASTER_HEIGHT, trunk.footX, trunk.footY];
  return `matrix(${matrix.map((v) => +v.toFixed(MATRIX_DECIMALS)).join(' ')})`;
}

/** Keep the sky out of the trunk even when its ink fades at night. */
export function trunkSilhouette(index: number, paper: string): string {
  const outline = masters.trunks[index % masters.trunks.length].part('trunk').find(mark => mark.fill === 'paper')!;
  return `<path d="${outline.d}" style="fill:${paper};stroke:none"/>`;
}

export function trunksSvg(trunks: readonly Trunk[], palette: Palette): string {
  const c: SvgInk = { ink: palette.ink, paper: palette.bg, violet: palette.violet };
  let out = '';
  for (let i = 0; i < trunks.length; i++) {
    out += `<g transform="${trunkMatrix(trunks[i])}">${trunkSilhouette(i, c.paper)}<g class="night-ink">${svgPart(masters.trunks[i % masters.trunks.length].part('trunk'), c, TRUNK_ALPHA)}</g></g>`;
  }
  return out;
}
