// SKETCH. A sheet of paper drawn at the size it has on the page, round
// whatever is written on it: torn sides show the paper's lighter inside,
// folds leave a ridge that catches the light, a corner has turned up.
import { mulberry32 } from '../forest/world/math';

type Point = readonly [number, number];
/** A torn edge is drawn through points this far apart, px. */
const TEAR_STEP = 6.5;
/** It wanders slowly by this much, jitters by this much, and now and then takes a bite this deep. */
const WANDER = 5;
const JITTER = 1.7;
const BITE = 7;
/** How far the printed surface stops short of the torn edge. */
const INSIDE = { least: 1.2, more: 4.2 };
/** How far the shade above a fold reaches, px. */
const FOLD_SHADE = 46;
const SHADOW: Point = [6, 9];

const d = (points: readonly Point[], close = true) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('') + (close ? 'Z' : '');

/** Where a fold can fall near `y` without creasing words: the middle of the nearest gap between two blocks. */
function betweenLines(sheet: HTMLElement, y: number) {
  const blocks = [...sheet.querySelectorAll<HTMLElement>(':scope > .on > *')];
  const gaps = blocks.slice(1).map((block, i) => (blocks[i].offsetTop + blocks[i].offsetHeight + block.offsetTop) / 2);
  return gaps.length ? gaps.reduce((best, gap) => (Math.abs(gap - y) < Math.abs(best - y) ? gap : best)) : y;
}

export function drawPaper(sheet: HTMLElement) {
  const svg = sheet.querySelector<SVGSVGElement>(':scope > svg.sheet')!, W = sheet.offsetWidth, H = sheet.offsetHeight, { seed = '1', torn = 'tb', folds = '', curl = '0' } = sheet.dataset;
  const rng = mulberry32(Number(seed)), corner = Number(curl), id = `paper-${seed}`;
  const outer: Point[] = [], inner: Point[] = [];
  // Round the sheet: along each side from its first corner to its next, `ix, iy` pointing inwards.
  const sides = [['t', 0, 0, W, 0, 0, 1], ['r', W, 0, W, H - corner, -1, 0], ['b', W - corner, H, 0, H, 0, -1], ['l', 0, H, 0, 0, 1, 0]] as const;
  for (const [side, ax, ay, bx, by, ix, iy] of sides) {
    const isTorn = torn.includes(side), long = Math.hypot(bx - ax, by - ay), steps = isTorn ? Math.ceil(long / TEAR_STEP) : Math.max(3, Math.round(long / 130));
    let slow = 0, aim = 0;
    for (let i = 0; i < steps; i++) {
      if (i % 6 === 0) aim = (rng() - 0.5) * 2 * WANDER;
      slow += (aim - slow) * 0.28;
      const t = i / steps, bite = isTorn && rng() < 0.05 ? BITE * rng() : 0, ends = Math.min(1, i / 2);
      const off = isTorn ? (slow + (rng() - 0.5) * 2 * JITTER + bite + 2) * ends : (rng() - 0.5) * 1.6 * ends, x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
      const more = isTorn ? off + INSIDE.least + rng() ** 2 * INSIDE.more : off;
      outer.push([x + ix * off, y + iy * off]); inner.push([x + ix * more, y + iy * more]);
    }
  }
  const creases = folds.split(' ').filter(Boolean).map(Number).map((share) => {
    const y = betweenLines(sheet, share * H), way = Array.from({ length: 9 }, (_, i): Point => [(W * i) / 8, y + (rng() - 0.5) * 2.2]);
    return `<rect class="above" x="0" y="${(y - FOLD_SHADE).toFixed(1)}" width="${W}" height="${FOLD_SHADE}" fill="url(#${id}-above)"/><rect x="0" y="${y.toFixed(1)}" width="${W}" height="70" fill="url(#${id}-below)"/><path class="crease" d="${d(way, false)}"/>`;
  }).join('');
  const fade = (name: string, from: string, to: string) => `<linearGradient id="${id}-${name}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" style="stop-color:${from}"/><stop offset="1" style="stop-color:${to}"/></linearGradient>`;
  const none = 'oklch(17% 0.006 285.6 / 0)', dark = 'oklch(17% 0.006 285.6 / 0.4)', light = 'oklch(42% 0.012 285.6 / 0.34)', clear = 'oklch(42% 0.012 285.6 / 0)';
  const c = corner, flap = c ? `<path class="flap" d="M${W} ${H - c}Q${W - c * 0.55} ${H - c * 0.98} ${W - c * 0.86} ${H - c * 0.8}Q${W - c * 0.92} ${H - c * 0.42} ${W - c} ${H}Q${W - c * 0.52} ${H - c * 0.52} ${W} ${H - c}Z"/><path class="fine" d="M${W - c * 0.7} ${H - c * 0.7}L${W - c * 0.86} ${H - c * 0.34}M${W - c * 0.6} ${H - c * 0.74}L${W - c * 0.74} ${H - c * 0.36}M${W - c * 0.48} ${H - c * 0.8}L${W - c * 0.62} ${H - c * 0.46}"/>` : '';
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `<defs>${fade('above', none, dark)}${fade('below', light, clear)}
    <linearGradient id="${id}-light" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:oklch(31% 0.0115 285.6)"/><stop offset="0.5" style="stop-color:oklch(28% 0.0108 285.6)"/><stop offset="1" style="stop-color:oklch(24.6% 0.0095 285.6)"/></linearGradient>
    <clipPath id="${id}-clip"><path d="${d(inner)}"/></clipPath></defs>
    <path class="shadow" d="${d(outer)}" transform="translate(${SHADOW[0]} ${SHADOW[1]})"/>
    <path class="core" d="${d(outer)}"/><path class="surface" d="${d(inner)}" style="fill:url(#${id}-light)"/>
    <g clip-path="url(#${id}-clip)"><rect class="fibres" width="${W}" height="${H}" fill="url(#paper-fibres)"/>${creases}</g>${flap}`;
}

export function drawPapers() {
  const watch = new ResizeObserver((entries) => entries.forEach(({ target }) => drawPaper(target as HTMLElement)));
  document.querySelectorAll<HTMLElement>('[data-paper]:not([data-drawn-paper])').forEach((sheet) => { sheet.dataset.drawnPaper = ''; watch.observe(sheet); });
}
