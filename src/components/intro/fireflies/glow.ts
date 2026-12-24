// Draws the fireflies, all on one canvas over the window: a soft light, a
// bright heart, and on the ones close by the forest's own little beetle; and
// the light in the fire pit. The lights are pictures made once; a frame only
// puts them in their places. What is behind the tripod, its kettle and the
// stones is hidden by them.
//
// Units: screen px.

import { lerp } from '../../forest/world/math';
import fireflySvg from '../../../../public/worlds/forest/firefly.svg?raw';
import type { Box, Stage } from '../stage';
import type { Point, Seen } from './swarm';

const SPRITE = 128;
/** How far the light goes, from the farthest one to the nearest, heights of the fire; and how big the heart is. */
const HALO_FAR = 0.06, HALO_NEAR = 0.3, HEART_FAR = 0.01, HEART_NEAR = 0.024;
/** How strong the light round the heart is; in the swirl, where they are close together, weaker, and the hearts too. Soft: they are not to outshine the page they end on. */
const HALO_STRENGTH = 0.55, HALO_TOGETHER = 0.4, HEART_STRENGTH = 0.9, HEART_TOGETHER = 0.7;
/** Beetles are drawn from this near on, so big (heights of the fire). */
const BEETLE_FROM = 0.45, BEETLE = 0.075;
const BEETLE_INK = '#d6dca6', BEETLE_BODY = '#2a2c22';
/** r,g,b */
const GREEN_GOLD = '208,220,104', PALE = '250,250,206';
/** The forest's own fireflies (--color-pop): so they end. */
const VIOLET = '128,142,222', PALE_VIOLET = '190,198,245';
const GOLD = '246,204,104';
/** The light in the wood, before there is a fire: its reach, heights of the fire, and strength; no brighter than the page's flames. */
const EMBER_REACH = 0.4, EMBER = 0.42, EMBER_HEART = 0.3;

/** The light in the pit, each 0 to 1. */
export interface Pit {
  /** the fireflies' light in the wood */
  green: number;
  /** on its way from theirs to the fire's */
  gold: number;
}

function light(stops: readonly (readonly [at: number, colour: string, alpha: number])[]) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SPRITE;
  const ctx = canvas.getContext('2d')!, fill = ctx.createRadialGradient(SPRITE / 2, SPRITE / 2, 0, SPRITE / 2, SPRITE / 2, SPRITE / 2);
  for (const [at, colour, alpha] of stops) fill.addColorStop(at, `rgba(${colour},${alpha})`);
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, SPRITE, SPRITE);
  return canvas;
}
const halo = (colour: string) => light([[0, colour, 0.62], [0.12, colour, 0.36], [0.3, colour, 0.15], [0.6, colour, 0.04], [1, colour, 0]]);
const heart = (pale: string, colour: string) => light([[0, pale, 1], [0.45, pale, 1], [0.7, colour, 0.75], [1, colour, 0]]);

async function beetle() {
  const image = new Image(SPRITE, SPRITE);
  const markup = fireflySvg.replaceAll('#9a968e', BEETLE_INK).replaceAll('#201f24', BEETLE_BODY).replaceAll('#8e94cd', '#f4fac4').replace('<svg ', `<svg width="${SPRITE}" height="${SPRITE}" `);
  image.src = `data:image/svg+xml,${encodeURIComponent(markup)}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SPRITE;
  canvas.getContext('2d')!.drawImage(image, 0, 0, SPRITE, SPRITE);
  return canvas;
}

export async function makeGlow(stage: Stage, fire: Point, box: Box, front: HTMLCanvasElement) {
  const { W, H } = stage, unit = box.h, canvas = stage.add('canvas', 'inset:0;width:100%;height:100%;');
  // One canvas px to a screen px: light is soft.
  canvas.width = Math.round(W); canvas.height = Math.round(H);
  const ctx = canvas.getContext('2d')!, body = await beetle();
  const green = { halo: halo(GREEN_GOLD), heart: heart(PALE, GREEN_GOLD) }, violet = { halo: halo(VIOLET), heart: heart(PALE_VIOLET, VIOLET) }, gold = halo(GOLD);
  const put = (sprite: HTMLCanvasElement, x: number, y: number, r: number, alpha: number, high = r) => {
    if (alpha < 0.01) return;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(sprite, x - r, y - high, r * 2, high * 2);
  };
  const drawFly = ({ x, y, near, glow, together, settled, lean }: Seen) => {
    if (glow < 0.01) return;
    const r = unit * lerp(HALO_FAR, HALO_NEAR, near) * (0.7 + 0.3 * glow), core = unit * lerp(HEART_FAR, HEART_NEAR, near) * (0.75 + 0.25 * glow), strength = glow * HALO_STRENGTH * lerp(1, HALO_TOGETHER, together), bright = glow * HEART_STRENGTH * lerp(1, HEART_TOGETHER, together);
    put(green.halo, x, y, r, strength * (1 - settled));
    put(violet.halo, x, y, r, strength * settled);
    if (near > BEETLE_FROM) {
      const long = unit * BEETLE * near;
      ctx.globalAlpha = Math.min(1, glow * 1.2);
      ctx.save(); ctx.translate(x, y); ctx.rotate(lean); ctx.drawImage(body, -long / 2, -long * 0.72, long, long); ctx.restore();
    }
    put(green.heart, x, y, core, bright * (1 - settled));
    put(violet.heart, x, y, core, bright * settled);
  };
  const draw = (flies: readonly Seen[], pit: Pit) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const ember = unit * EMBER_REACH;
    put(green.halo, fire.x, fire.y, ember, pit.green * EMBER, ember * 0.7);
    put(green.halo, fire.x, fire.y + unit * 0.04, ember * 0.5, pit.green * EMBER_HEART, ember * 0.35);
    put(gold, fire.x, fire.y, ember, pit.gold * EMBER, ember * 0.7);
    for (const fly of flies) if (fly.isBehind) drawFly(fly);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(front, box.x, box.y, box.w, box.h);
    ctx.globalCompositeOperation = 'source-over';
    for (const fly of flies) if (!fly.isBehind) drawFly(fly);
    ctx.globalAlpha = 1;
  };
  return draw;
}
