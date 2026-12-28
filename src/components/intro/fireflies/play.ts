// The Fireflies intro (scenes/fireflies.ts), put together.
//
// Bottom to top: the page; the lit wood over all of it, near the fire in the
// fire's colour; the flames; the dark, with the pools of light in it; the
// fireflies.

import { smoothstep } from '../../forest/world/math';
import { along, type Mark } from './marks';
import type { Stage } from '../stage';
import { hangDark } from './dark';
import { makeGlow } from './glow';
import { cutOutFront, drawLitWood, layFirelight, layFlames } from './lit-wood';
import { makeSwarm, type Moments, type Point } from './swarm';

/** The words, one after the other; the last thing. `before` the end, s. */
const WORDS = { before: 1.04, apart: 0.2, for: 0.62 };
/** The night lifts off the page from the moment the fire takes, slowly, from and to, s before the end. */
const NIGHT_LIFTS = [1.58, 0.08] as const;

/** The more of them are awake, the more of the wood shows everywhere, by a little; when they are in the wood of the fire it is dark again. */
const AWAKE = 0.3, STILL_AWAKE = 0.05;

/** The flames, s after they show: how wide and how high against the fire at rest. A tongue in the wood; then they grow, in gulps, to what they are on the page and never past it. */
const TONGUE = 0.16;
const FLAMES: readonly (readonly [after: number, wide: number, high: number])[] = [
  [0, 0.16, 0.12], [0.1, 0.3, 0.34], [TONGUE, 0.42, 0.44], [0.3, 0.78, 0.86], [0.44, 0.84, 0.78], [0.62, 0.92, 0.96], [0.8, 0.95, 0.9], [1.05, 1, 1],
];
/** One drawn flame gives way to the next so often, s. */
const FLAME_EVERY = 0.13;
/** Where the flames stand on the wood, down the campfire's drawing. */
const FLAMES_FOOT = '50% 89%';

/** What covers the waiting page (Intro.astro), the same night, is not needed once the scene's first picture is there. */
const UNCOVERED = 'html[data-intro]::after { display: none !important; }';
/** All that is shown first at these moments is put on the canvases once, unseen, s after the burst. */
const BUSY = [-0.7, 0.2], FRAMES_TO_SHOW = 2;

export interface Telling { seconds: number; moments: Moments; coming: number; staying: number }

/** The page's own fire and its copy: nothing until it shows, then the same flame in both, so that the copy can fade. */
function light(stage: Stage, shows: number, seconds: number, copies: readonly SVGElement[]) {
  const wide = FLAMES.map(([at, w]) => [at, w] as const), high = FLAMES.map(([at, , h]) => [at, h] as const), easing = 'step-end', share = (t: number) => t / seconds;
  const beats = Array.from({ length: Math.ceil((seconds - shows) / FLAME_EVERY) }, (_, n) => n * FLAME_EVERY);
  for (const set of [[...document.querySelectorAll<SVGElement>('.campfire .flame')], copies]) set.forEach((flame, i) => {
    const shown = beats.map((after, n) => ({ offset: share(shows + after), easing, opacity: n % set.length === i ? 1 : 0 }));
    stage.animate(flame, [{ offset: 0, easing, opacity: 0 }, ...shown, { offset: 1, opacity: shown[shown.length - 1].opacity }], { for: seconds });
    const sized = beats.map((after) => ({ offset: share(shows + after), easing, transformOrigin: FLAMES_FOOT, transform: `scale(${along(wide, after).toFixed(3)}, ${along(high, after).toFixed(3)})` }));
    stage.animate(flame, [{ ...sized[0], offset: 0 }, ...sized, { offset: 1, transformOrigin: FLAMES_FOOT, transform: 'none' }], { for: seconds });
  });
}

/** Where the first ones are seen: by things worth a glimpse, as far as this window has them. */
function haunts(stage: Stage, unit: number): Point[] {
  const { boards, backpack, book, log } = stage.places(), { W, H } = stage, sign = boards[1]?.box, isPhone = stage.isPhone;
  return [
    sign && !isPhone ? { x: sign.x + sign.w * 0.9, y: sign.y + sign.h + unit * 0.22 } : { x: W * 0.16, y: H * 0.3 },
    backpack ? { x: Math.min(W * 0.94, backpack.cx) - unit * 0.25, y: backpack.cy + unit * 0.15 } : { x: W * 0.86, y: H * 0.44 },
    book ? { x: book.x - unit * 0.1, y: book.y - unit * 0.12 } : { x: W * 0.8, y: H * 0.93 },
    { x: W * 0.06, y: H * 0.9 },
    { x: log.x + log.w * 0.7, y: log.y - unit * 0.3 },
  ];
}

/**
 * The large pictures, and the page under them, go to the GPU the first time
 * they are shown, which takes longer than a frame: that time is now, while the
 * page waits. The page waits in the night, and the scene's first picture is
 * the same night, so nobody sees it take the cover's place.
 */
async function shownOnce(stage: Stage) {
  stage.add('style').textContent = UNCOVERED;
  for (let i = 0; i < FRAMES_TO_SHOW; i++) await new Promise((resolve) => { requestAnimationFrame(resolve); });
}

export async function playFireflies(stage: Stage, { seconds, moments, coming, staying }: Telling) {
  const { fire, flames } = stage.places(), unit = fire.h, { sunk, burst } = moments, shows = burst - TONGUE;
  const swarm = makeSwarm({ W: stage.W, H: stage.H, unit, fire: flames, haunts: haunts(stage, unit), moments, coming, staying });
  const [{ wood, warm }, front] = await Promise.all([drawLitWood(stage, flames, unit), cutOutFront(fire)]), before = layFlames(stage, fire);
  const dark = hangDark(stage, swarm, flames, unit), firelight = layFirelight(stage, fire), drawGlow = await makeGlow(stage, flames, fire, front);

  light(stage, shows, seconds, before.flames);
  const [liftsFrom, liftsTo] = NIGHT_LIFTS.map((back) => seconds - back);
  const fade = (el: Element, marks: readonly Mark[]) => stage.animate(el, marks.map(([t, opacity]) => ({ offset: t / seconds, opacity, easing: 'ease-in-out' })), { for: seconds });
  for (const el of [wood, dark.canvas]) fade(el, [[0, 1], [liftsFrom, 1], [liftsTo, 0], [seconds, 0]]);
  fade(before.el, [[0, 0], [shows - 0.05, 0], [shows + 0.1, 1], [liftsTo, 1], [seconds, 0]]);
  fade(before.lit, [[0, 1], [liftsFrom, 1], [liftsTo, 0], [seconds, 0]]);
  fade(warm, [[0, 0], [shows, 0], [liftsFrom, 1], [liftsTo, 0], [seconds, 0]]);
  fade(firelight, [[0, 0], [shows + 0.08, 0], [liftsFrom + 0.5, 0.7], [liftsTo, 0], [seconds, 0]]);

  const heading = stage.find('[data-words] h1')!, later = (el: Element, at: number, opacity = 1) => stage.animate(el, { opacity: [0, opacity] }, { at, for: WORDS.for, easing: 'ease-out' });
  [...heading.parentElement!.children].filter((el) => el.tagName !== 'SCRIPT').forEach((el, i) => later(el, seconds - WORDS.before + i * WORDS.apart));
  const owl = stage.find('[data-plane="owl"]');
  if (owl) later(owl, seconds - WORDS.before);
  const links = stage.find('.perch-log > div');
  if (links) later(links, seconds - WORDS.before, Number(getComputedStyle(links).opacity));

  const drawAt = (t: number) => {
    const flies = Array.from({ length: swarm.count }, (_, i) => swarm.at(i, t));
    // Their light in the wood swells once the last is in; then it is gold, then fire.
    const swells = smoothstep(sunk - 0.05, shows + 0.06, t), taken = smoothstep(shows, burst + 0.12, t);
    const green = swarm.inWood(t) * (0.3 + 0.7 * swells) * (1 - taken);
    const awake = along([[moments.wave, 0], [moments.gathered - 0.4, AWAKE], [moments.sink, AWAKE], [sunk, STILL_AWAKE], [burst, STILL_AWAKE]], t);
    dark.draw(t, flies, awake, { reach: 0.45 + 0.35 * swells + 1.5 * taken, strength: Math.max(green * 0.9, taken) });
    drawGlow(flies, { green, gold: smoothstep(shows - 0.08, shows + 0.12, t) * (1 - smoothstep(burst, burst + 0.35, t)) });
  };
  stage.onFrame(drawAt);
  for (const after of BUSY) drawAt(burst + after);
  drawAt(0);
  await shownOnce(stage);
}
