// The deep wood as SVG (world/wood.ts): still, so the browser rasterises each
// layer once. Three layers, one per depth: the far ring, the nearer ring, and
// the Work tree as it looks from the clearing. A trip moves them apart
// (components/trip/camera.ts).

import type { Layout } from '../../world/layout';
import type { StillTree, Undergrowth, Wood } from '../../world/wood';
import { masters } from '../masters';
import type { Palette } from '../palette';
import * as style from '../style';
import { boughData, leafData } from './marks';
import { svgPart, trunkMatrix, trunkSilhouette, type SvgInk } from './trunks';

/** The layers, back to front. */
export type WoodLayer = 'far' | 'mid' | 'work';
export type WoodSvg = Record<WoodLayer, string>;

/** Below the words the middle trees come up out of the dark over this share of the page's height. */
const MIDDLE_FADE = 0.17;

const inkOf = (palette: Palette): SvgInk => ({ ink: palette.ink, paper: palette.bg, violet: palette.violet });

interface Pens { bough: number; leaf: number; veins: boolean; trunk: string }

/** Boughs, then the leaves on them; leaves of one colour go in one path. */
function foliage(tree: StillTree, c: SvgInk, pens: Pens): string {
  let out = '';
  for (const bough of tree.boughs) {
    const { outline, grain } = boughData(bough);
    out += `<path d="${outline}" fill="${c.paper}" stroke="${c.ink}" stroke-width="${pens.bough}"/>`;
    if (pens.veins) out += `<path d="${grain}" fill="none" stroke="${c.ink}" stroke-width="${style.BARK_GRAIN_WIDTH}" opacity="${style.BARK_GRAIN_STRENGTH}"/>`;
  }
  for (const violet of [false, true]) {
    let leaves = '', veins = '';
    for (const leaf of tree.leaves) if (leaf.violet === violet) { const data = leafData(leaf); leaves += data.outline; veins += data.veins; }
    if (!leaves) continue;
    const ink = violet ? c.violet : c.ink;
    out += `<path d="${leaves}" fill="${c.paper}" stroke="${ink}" stroke-width="${pens.leaf}"/>`;
    if (pens.veins) out += `<path d="${veins}" fill="none" stroke="${ink}" stroke-width="${pens.leaf * style.WOOD_VEIN_SHARE}"/>`;
  }
  return out;
}

function trees(list: readonly StillTree[], c: SvgInk, pens: Pens): string {
  let out = '';
  list.forEach((tree, i) => {
    if (tree.trunk) out += `<g transform="${trunkMatrix(tree.trunk)}">${svgPart(masters.trunks[i % masters.trunks.length].part('trunk'), c, '1', pens.trunk)}</g>`;
    out += foliage(tree, c, pens);
  });
  return out;
}

function ground(plants: readonly Undergrowth[], c: SvgInk): string {
  const grass = svgPart(masters.plants.part('grass'), c, '1'), fern = svgPart(masters.plants.part('fern'), c, '1');
  return plants.map((p) => `<g transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${p.scale.toFixed(3)})">${p.fern ? fern : grass}</g>`).join('');
}

function silhouettes(list: readonly StillTree[], paper: string): string {
  return list.map(({ trunk }, i) => trunk
    ? `<g transform="${trunkMatrix(trunk)}">${trunkSilhouette(i, paper)}</g>`
    : '').join('');
}

const group = (opacity: number, inner: string, extra = '') => `<g class="night-ink" style="opacity:calc(${opacity} * var(--forest-lm, 1))"${extra}>${inner}</g>`;

export function woodSvg(wood: Wood, layout: Layout, palette: Palette): WoodSvg {
  const c = inkOf(palette), { W, H } = layout;
  const from = wood.words.bottom, to = from + H * MIDDLE_FADE;
  const fade = `<defs><linearGradient id="wood-middle" gradientUnits="userSpaceOnUse" x1="0" y1="${from}" x2="0" y2="${to}"><stop stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient>`
    + `<mask id="wood-middle-mask" maskUnits="userSpaceOnUse" x="0" y="${from}" width="${W}" height="${H - from}"><rect y="${from}" width="${W}" height="${H - from}" fill="url(#wood-middle)"/></mask></defs>`;
  const { bark, crown, ground: atFoot, stand } = wood.workTree;
  // Where it stands, for the trip that walks up to it (components/trip/planes.ts).
  const told = JSON.stringify({ x: stand.x, footY: stand.footY, scale: stand.scale, kind: stand.plan.kind }).replace(/"/g, '&quot;');
  return {
    far: fade + silhouettes(wood.far, c.paper)
      + `<g mask="url(#wood-middle-mask)">${silhouettes(wood.farMiddle, c.paper)}</g>`
      + group(style.WOOD_FAR_ALPHA, trees(wood.farMiddle, c, style.WOOD_FAR_PENS), ' mask="url(#wood-middle-mask)"')
      + group(style.WOOD_FAR_ALPHA, trees(wood.far, c, style.WOOD_FAR_PENS) + ground(wood.farGround, c))
      + group(style.FRINGE_FAR_ALPHA, trees(wood.fringeFar, c, style.FRINGE_PENS)),
    mid: silhouettes(wood.mid, c.paper) + group(style.WOOD_MID_ALPHA, trees(wood.mid, c, style.WOOD_MID_PENS) + ground(wood.midGround, c))
      + group(style.FRINGE_NEAR_ALPHA, trees(wood.fringeNear, c, style.FRINGE_PENS)),
    work: `<path d="${bark.outline}" fill="${c.paper}"/>` + group(style.WORK_TREE_ALPHA, `<path d="${bark.outline}" fill="${c.paper}" stroke="${c.ink}" stroke-width="${style.WORK_TREE_OUTLINE}"/>`
      + `<path d="${bark.hatch}${bark.grain}" fill="none" stroke="${c.ink}" stroke-width="${style.WORK_TREE_GRAIN}"/>`
      + foliage(crown, c, style.WORK_TREE_PENS) + ground(atFoot, c), ` data-stand="${told}"`),
  };
}
