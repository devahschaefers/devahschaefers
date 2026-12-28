// A line that a pencil draws down the margin as the post is read. It wanders
// from side to side, and at its end there is a compass (compass.ts).
//
// Units: those of indicator.ts.
import { clamp, mulberry32 } from '../../forest/world/math';
import type { DrawIndicator } from './indicator';

/** The line swings about this far from the middle, once every so many px. */
const SWING = 26, BEND = 150;
/** No line is dead straight: it is off by up to this much, in waves this long (px to a radian). */
const WOBBLE = 2.6, WOBBLES = 21;
/** From one point of the line to the next. */
const STEP = 7;
/** It is drawn in pieces this high, so that only the one the pencil is on is painted again. */
const PIECE = 480;
/** Slower than this, px a second, the pencil begins to hover. */
const WRITES = 40;

const SVG = 'http://www.w3.org/2000/svg';
/** The pencil, its point at 0, 0. */
const PENCIL = '<path class="violet" d="M0 0L2.6 -8.4L18 -30L24 -25.7L8.6 -4.1Z"/><path class="violet" d="M2.6 -8.4L8.6 -4.1M18 -30L24 -25.7M20.2 -33L26.2 -28.7L24 -25.7L18 -30Z"/><path class="tip" d="M0 0L1 -3.3L3.3 -1.6Z"/>';

/** How far across the line is at a height. */
function layLine(wide: number, high: number): (y: number) => number {
  const rng = mulberry32(63), middle = wide / 2, count = Math.max(0, Math.round(high / BEND) - 1);
  const swings = Array.from({ length: count }, (_, i) => ({ y: (high * (i + 1)) / (count + 1), x: middle + (i % 2 ? -1 : 1) * SWING * (0.7 + rng() * 0.6) }));
  const bends = [{ y: 0, x: middle }, ...swings, { y: high, x: middle }];
  return (y) => {
    const next = Math.max(1, bends.findIndex((bend) => bend.y >= y)), a = bends[next - 1], b = bends[next], t = clamp((y - a.y) / (b.y - a.y), 0, 1);
    return a.x + (b.x - a.x) * t * t * (3 - 2 * t) + WOBBLE * Math.sin(y / WOBBLES);
  };
}

function svg(cls: string, wide: number, high: number) {
  const picture = document.createElementNS(SVG, 'svg');
  picture.setAttribute('class', `margin-ink ${cls}`);
  picture.setAttribute('width', String(wide)); picture.setAttribute('height', String(high));
  return picture;
}

export const drawPencilLine: DrawIndicator = (into, { wide, high }, still) => {
  if (!wide || high < STEP) return { step() {} };
  const across = layLine(wide, high), line = svg('pencil-line', wide, high), pencil = svg('pencil', 1, 1);
  pencil.innerHTML = PENCIL;
  into.append(line);
  if (!still) into.append(pencil);
  /** The line from one height to another. */
  const between = (from: number, to: number) => {
    let d = `M${across(from).toFixed(1)} ${from.toFixed(1)}`;
    for (let y = from + STEP; y < to; y += STEP) d += `L${across(y).toFixed(1)} ${y.toFixed(1)}`;
    return `${d}L${across(to).toFixed(1)} ${to.toFixed(1)}`;
  };
  const pieces = Array.from({ length: Math.ceil(high / PIECE) }, (_, i) => {
    const from = i * PIECE, to = Math.min(high, from + PIECE), path = document.createElementNS(SVG, 'path');
    line.append(path);
    return { from, to, path, whole: between(from, to), state: '' as 'before' | 'on' | 'after' | '' };
  });
  let before = NaN, clock = 0;
  return {
    step(dt, read) {
      const moved = read - before, going = dt > 0 && !Number.isNaN(moved) ? clamp(Math.abs(moved / dt) / WRITES, 0, 1) : 0;
      before = read; clock += dt;
      for (const piece of pieces) {
        const state = read >= piece.to ? 'after' : read <= piece.from ? 'before' : 'on';
        if (state === piece.state && (state !== 'on' || moved === 0)) continue;
        piece.state = state;
        piece.path.setAttribute('d', state === 'after' ? piece.whole : state === 'before' ? '' : between(piece.from, read));
      }
      const tilt = 6 * Math.sin(read / 11) + 5 * (1 - going) * Math.sin(clock * 1.7);
      if (!still) pencil.style.transform = `translate(${across(read).toFixed(2)}px, ${read.toFixed(2)}px) rotate(${tilt.toFixed(1)}deg)`;
    },
  };
};
