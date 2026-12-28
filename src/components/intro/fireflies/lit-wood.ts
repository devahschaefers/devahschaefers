// The clearing once more, as the fireflies light it: every line of it in
// green-gold on the ground of the night. One opaque picture over the whole
// page, laid under the dark, so that it is seen only where a firefly glows.
// At the end it fades, and the page, the same line for line, is there.
//
// It is the page's own drawing in the page's own colours, turned into light on
// night by blending alone: no pixel is read, which would take longer than all
// the rest.
//
// Beside it a smaller one for the fire: the same lines close to the pit, in
// its colour.
//
// Units: screen px.

import { MAX_SIDE } from '../../forest/present/bitmap';
import { along, type Mark } from './marks';
import { NIGHT } from '../config';
import { addCanvases, asDrawn } from './page-drawing';
import type { Box, Stage } from '../stage';
import type { Colour } from './dark';
import { paintRoundLight } from './round-light';
import type { Point } from './swarm';

/** Canvas px to a screen px, at most. */
const DENSITY = 1.25;
/** Back to front. The owl is not among them: it sits on the name, and comes with it. */
const DRAWINGS = '[data-wood], [data-forest-trunks], [data-forest-belongings], [data-trail] svg, .perch-log .log svg, .campfire .part:not(.flame):not(.steam)';
const CANVASES = ['canopy', 'canopygl', 'pecker', 'ground', 'grass'].map((slot) => `[data-slot="${slot}"] canvas`).join();
/** The night's ground is darker than the page's, and green-gold darker than white: screened with itself this much a line, faint or strong, is just as bright as on the page, and only its colour is another. */
const AS_BRIGHT = 0.7;
/** Firefly light on bark, and firelight. */
const GREEN_GOLD: Colour = [208, 221, 136], WARM: Colour = [246, 190, 126];
/** How far the fire's colour goes, heights of the campfire. */
const WARM_REACH = 2.6;
/** How strong it is from the pit to there; its grain (of 255: as much as the night's ground takes for one tone), one grain so many canvas px wide. */
const WARM_FALLS: readonly Mark[] = [[0, 1], [0.24, 1], [0.62, 0.47], [1, 0]], WARM_GRAIN = 11, WARM_COARSE = 2;

const rgb = (colour: Colour) => `rgb(${colour})`;
const paint = (ctx: CanvasRenderingContext2D, how: GlobalCompositeOperation, colour: string) => {
  ctx.globalCompositeOperation = how;
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
};

/** The words on the signpost, which are the page's text and in no drawing. */
function writeSigns(ctx: CanvasRenderingContext2D, zoom: number, scale: number) {
  const texts = document.createTreeWalker(document.querySelector('[data-trail]') ?? document.createElement('i'), NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let text = texts.nextNode(); text; text = texts.nextNode()) {
    range.selectNodeContents(text);
    const word = text.textContent!.trim(), { x, y, width } = range.getBoundingClientRect(), look = getComputedStyle(text.parentElement!);
    if (!word || !width) continue;
    ctx.font = `${look.fontWeight} ${parseFloat(look.fontSize) * zoom * scale}px ${look.fontFamily}`;
    ctx.fillStyle = look.color;
    ctx.fillText(word, x * scale, y * scale + ctx.measureText(word).fontBoundingBoxAscent);
  }
}

export interface LitWood { wood: HTMLCanvasElement; warm: HTMLCanvasElement }

export async function drawLitWood(stage: Stage, fire: Point, unit: number): Promise<LitWood> {
  const { W, H, zoom } = stage, scale = Math.min(DENSITY, devicePixelRatio || 1, MAX_SIDE / W, MAX_SIDE / H);
  const wood = stage.add('canvas', 'inset:0;width:100%;height:100%;'), w = wood.width = Math.round(W * scale), h = wood.height = Math.round(H * scale), ctx = wood.getContext('2d')!;
  const markup = [...document.querySelectorAll<SVGSVGElement>(DRAWINGS)].map((svg) => asDrawn(svg, zoom, scale)).join('');
  const image = new Image(), url = URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${W} ${H}">${markup}</svg>`], { type: 'image/svg+xml' }));
  image.src = url;
  const drawing = image.decode();
  // Front to back, each under the last: taking the leaves off the page is slow, and can be done while the drawing is being read.
  writeSigns(ctx, zoom, scale);
  addCanvases(ctx, CANVASES, scale);
  try { await drawing; } finally { URL.revokeObjectURL(url); }
  ctx.globalCompositeOperation = 'destination-over';
  ctx.drawImage(image, 0, 0, w, h);
  const ground = getComputedStyle(document.body).backgroundColor;
  paint(ctx, 'destination-over', ground);
  // What differs from the ground is ink: that is how brightly it is lit.
  paint(ctx, 'difference', ground);
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = AS_BRIGHT;
  ctx.drawImage(wood, 0, 0);
  ctx.globalAlpha = 1;

  const reach = unit * WARM_REACH, side = Math.round(2 * reach * scale), left = Math.round((fire.x - reach) * scale), top = Math.round((fire.y - reach) * scale);
  const warm = stage.add('canvas', `left:${left / scale / zoom}px;top:${top / scale / zoom}px;width:${side / scale / zoom}px;height:${side / scale / zoom}px;`), near = warm.getContext('2d')!;
  warm.width = warm.height = side;
  near.drawImage(wood, -left, -top);
  for (const [onto, colour] of [[ctx, GREEN_GOLD], [near, WARM]] as const) { paint(onto, 'multiply', rgb(colour)); paint(onto, 'lighter', rgb(NIGHT)); }
  const round = document.createElement('canvas');
  paintRoundLight(round, Math.ceil(side / WARM_COARSE), NIGHT, WARM_GRAIN, (far) => along(WARM_FALLS, far));
  near.globalCompositeOperation = 'destination-in';
  near.imageSmoothingEnabled = false;
  near.drawImage(round, 0, 0, side, side);
  return { wood, warm };
}

const over = ({ zoom }: Stage, { x, y, w, h }: Box) => `left:${x / zoom}px;top:${y / zoom}px;width:${w / zoom}px;height:${h / zoom}px;`;
/** What stands before the flames: the near legs, the kettle, the near stones. */
const FRONT = '.campfire .before-fire';

/**
 * The flames once more, the page's own, over the lit wood, and before them
 * what stands there. That is there twice: as the page has it, and on top `lit`,
 * in the fire's light. So when the wood fades only `lit` has to, and the
 * flames stay whole: half faded, the firewood would show through them.
 */
export function layFlames(stage: Stage, box: Box) {
  const el = stage.add('div', over(stage, box)), lit = document.createElement('div');
  const copies = <T extends SVGElement>(selector: string) => [...document.querySelectorAll<T>(selector)].map((part) => { const copy = part.cloneNode(true) as T; copy.style.cssText = ''; return copy; });
  const flames = copies('.campfire .flame');
  lit.style.cssText = `position:absolute;inset:0;color:${rgb(WARM)};--color-bg:${rgb(NIGHT)};`;
  const inLight = copies(FRONT);
  for (const copy of inLight) copy.style.color = 'inherit';
  lit.append(...inLight);
  el.append(...flames, ...copies(FRONT), lit);
  return { el, lit, flames };
}

/** The light of the page's own fire (Campfire.astro) once more, over the dark. */
export function layFirelight(stage: Stage, box: Box) {
  const floor = getComputedStyle(document.querySelector('.campfire')!).getPropertyValue('--floor'), el = stage.add('div', `${over(stage, box)}--floor:${floor};`);
  for (const glow of document.querySelectorAll('.campfire .glow')) el.append(glow.cloneNode(true));
  return el;
}

/** The shape of what stands before the flames, to hide what goes behind it. */
export async function cutOutFront(box: Box): Promise<HTMLCanvasElement> {
  const parts = [...document.querySelectorAll<SVGSVGElement>(FRONT)], canvas = document.createElement('canvas'), image = new Image();
  canvas.width = Math.round(box.w); canvas.height = Math.round(box.h);
  const shapes = parts.flatMap((part) => [...part.querySelectorAll('.ink-shape')]).map((shape) => `<path d="${shape.getAttribute('d')}"/>`).join('');
  image.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" viewBox="${parts[0].getAttribute('viewBox')}">${shapes}</svg>`)}`;
  await image.decode();
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}
