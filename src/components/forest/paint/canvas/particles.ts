// What falls, drawn with Canvas2D: leaves and petals from the botanical
// masters, snow as dots, rain as streaks, drops on the leaf tips and the rings
// they make. Each draw takes a box (x0, y0, x1, y1, screen px) and skips what
// lies outside it, so a cell draws only its own share.

import { overCopy, type Layout } from '../../world/layout';
import { TAU } from '../../world/math';
import { Drip, Falling, MAX_DRIPS, MAX_FALLING, MAX_RIPPLES, DRIP_REACH, fallingReach, type Particles } from '../../world/particles';
import type { Weather } from '../../world/weather';
import { masters } from '../masters';
import type { Palette } from '../palette';
import * as S from '../style';
import { placePart } from './ink';

/** Every OAK_EVERY-th falling leaf (by slot) is an oak leaf. */
const OAK_EVERY = 5;
/** The leaf masters are this many units long. */
const LEAF_MASTER_UNITS = 20;
/** A falling leaf is foreshortened as it tumbles: FLAT_MIN plus up to FLAT_SWING of its width shows. */
const FLAT_MIN = 0.55;
const FLAT_SWING = 0.45;
/** Streaks within this many px of a box's side count as in it (the pen). */
const RAIN_PEN = 1;
/** A gathering drop is DROP_MIN px plus DROP_GROWTH as it fills (times the zoom), DROP_BELLY and DROP_LENGTH radii down. */
const DROP_MIN = 0.6;
const DROP_GROWTH = 1.5;
const DROP_BELLY = 1.4;
const DROP_LENGTH = 2.2;
/** A falling drop is a streak from DROP_TAIL px above to DROP_HEAD below (times the zoom). */
const DROP_TAIL = 3;
const DROP_HEAD = 1.5;
/** A ring grows from RING_MIN to RING_MIN + RING_GROWTH px (times the zoom), RING_FLATTEN as tall as wide; past INNER_RING_AFTER of its life a second ring shows, INNER_RING by INNER_RING_FLATTEN of it. */
const RING_MIN = 2;
const RING_GROWTH = 15;
const RING_FLATTEN = 0.26;
const INNER_RING_AFTER = 0.3;
const INNER_RING = 0.55;
const INNER_RING_FLATTEN = 0.14;

export class ParticlePainter {
  constructor(private particles: Particles, private L: Layout, private palette: Palette) {}

  /** What falls (leaves, petals, snow), within x0..x1, y0..y1. */
  drawFalling(ctx: CanvasRenderingContext2D, ink: string, alpha: number,
    x0 = -Infinity, y0 = -Infinity, x1 = Infinity, y1 = Infinity) {
    const { particles: P, palette, L } = this;
    ctx.fillStyle = palette.text;
    const band = S.COPY_FADE_BAND * L.u;
    for (let i = 0; i < MAX_FALLING; i++) {
      if (!P.fallingAlive[i]) continue;
      const x = P.fallingX[i], y = P.fallingY[i], size = P.fallingSize[i], r = fallingReach(size);
      if (x + r < x0 || x - r > x1 || y + r < y0 || y - r > y1) continue;
      // Still falling across the sheet, but only a shadow of itself over the words.
      const a = alpha * (1 - S.FALLING_OVER_COPY_FADE * overCopy(L, x, y, band));
      if (P.fallingKind[i] === Falling.Snow) {
        ctx.globalAlpha = a * S.SNOW_ALPHA;
        ctx.beginPath(); ctx.arc(x, y, size, 0, TAU); ctx.fill();
      } else {
        ctx.globalAlpha = a * S.FALLING_LEAF_ALPHA;
        placePart(ctx, masters.plants.part(i % OAK_EVERY === 0 ? 'oak' : 'leaf'), palette,
          P.fallingViolet[i] || P.fallingKind[i] === Falling.Petal ? palette.violet : ink,
          x, y, P.fallingSpin[i], size / LEAF_MASTER_UNITS, size / LEAF_MASTER_UNITS * (FLAT_MIN + FLAT_SWING * Math.abs(Math.sin(P.fallingPhase[i]))));
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Rain streaks, within x0..x1, y0..y1. */
  drawRain(ctx: CanvasRenderingContext2D, w: Weather,
    x0 = -Infinity, y0 = -Infinity, x1 = Infinity, y1 = Infinity) {
    const P = this.particles;
    if (P.rainCount === 0) return;
    const lean = P.rainLean;
    ctx.strokeStyle = this.palette.inkSoft;
    ctx.lineWidth = S.RAIN_WIDTH;
    ctx.globalAlpha = S.RAIN_MIN_ALPHA + S.RAIN_ALPHA_PER_RAIN * w.rain;
    ctx.beginPath();
    for (let i = 0; i < P.rainCount; i++) {
      const x = P.rainX[i], y = P.rainY[i], length = P.rainLength[i];
      if (y > y1 || y + length < y0 || Math.max(x, x + lean * length) < x0 - RAIN_PEN || Math.min(x, x + lean * length) > x1 + RAIN_PEN) continue;
      ctx.moveTo(x, y);
      ctx.lineTo(x + lean * length, y + length);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /** Drops gathering on leaves and falling, within x0..x1, y0..y1. */
  drawDrips(ctx: CanvasRenderingContext2D,
    x0 = -Infinity, y0 = -Infinity, x1 = Infinity, y1 = Infinity) {
    const { particles: P, palette } = this, u = this.L.u;
    ctx.strokeStyle = palette.inkSoft;
    ctx.fillStyle = palette.inkSoft;
    ctx.lineWidth = S.DRIP_WIDTH;
    ctx.globalAlpha = S.DRIP_ALPHA;
    ctx.beginPath();
    for (let i = 0; i < MAX_DRIPS; i++) {
      const state = P.dripState[i];
      if (state === Drip.Idle) continue;
      const x = P.dripX[i], y = P.dripY[i];
      if (x + DRIP_REACH * u < x0 || x - DRIP_REACH * u > x1 || y + DRIP_REACH * u < y0 || y - DRIP_REACH * u > y1) continue;
      if (state === Drip.Gathering) {
        const r = DROP_MIN + P.dripProgress[i] * DROP_GROWTH * u;
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x - r, y + r * DROP_BELLY, x, y + r * DROP_LENGTH);
        ctx.quadraticCurveTo(x + r, y + r * DROP_BELLY, x, y);
      } else {
        ctx.moveTo(x, y - DROP_TAIL * u);
        ctx.lineTo(x, y + DROP_HEAD * u);
      }
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /** Rings where drops land. */
  drawRipples(ctx: CanvasRenderingContext2D) {
    const P = this.particles, u = this.L.u;
    ctx.strokeStyle = this.palette.inkSoft;
    ctx.lineWidth = S.RIPPLE_WIDTH;
    for (let i = 0; i < MAX_RIPPLES; i++) {
      const age = P.rippleAge[i];
      if (age >= 1) continue;
      const r = (RING_MIN + age * RING_GROWTH) * u;
      ctx.globalAlpha = (1 - age) * S.RIPPLE_ALPHA;
      ctx.beginPath();
      ctx.ellipse(P.rippleX[i], P.rippleY[i], r, r * RING_FLATTEN, 0, 0, TAU);
      if (age > INNER_RING_AFTER) ctx.ellipse(P.rippleX[i], P.rippleY[i], r * INNER_RING, r * INNER_RING_FLATTEN, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
