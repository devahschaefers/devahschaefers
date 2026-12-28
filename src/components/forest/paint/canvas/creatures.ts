// The owl, the woodpecker, the fireflies and the butterflies, drawn with
// Canvas2D from their SVG masters. Each is a small rig of parts (a body, a
// head on a pivot, eyes, wings) placed in the creature's own units; where
// each one is and how it is posed comes from world/.
//
// The owl and the woodpecker sit still most of the time, so each also gives
// a pose signature: the pose rounded to what would show, so an unchanged one
// need not be drawn again.

import type { Creatures } from '../../world/creatures';
import { BUTTERFLY_SCALE, FIREFLY_COUNT, FIREFLY_REACH, OUT, butterflyDay, fireflyNight } from '../../world/insects';
import { overCopy, type Layout } from '../../world/layout';
import { clamp } from '../../world/math';
import { NO_POINTER, YAW_REACH } from '../../world/owl';
import { MAX_CHIPS } from '../../world/pecker';
import type { Weather } from '../../world/weather';
import { masters } from '../masters';
import type { Palette } from '../palette';
import * as style from '../style';
import { inkPart, placePart } from './ink';

// The owl's rig, in master units.
/** Its pupils follow the cursor across YAW_REACH of the page: up to PUPIL_X units across and PUPIL_Y down. */
const PUPIL_X = 1.3;
const PUPIL_Y = 1.2;
/** A squash narrows it SQUASH_WIDENS as much as it shortens it. */
const SQUASH_WIDENS = 0.6;
/** The head sits HEAD_UP above its feet, shifting HEAD_SHIFT per unit of yaw, turning HEAD_TILT radians and narrowing HEAD_NARROW. */
const HEAD_UP = -48;
const HEAD_SHIFT = 3;
const HEAD_TILT = 0.065;
const HEAD_NARROW = 0.12;
/** The eyes are EYE_APART either side of the middle, EYE_Y up, sliding EYE_SHIFT per unit of yaw; they never shut past EYE_MIN_OPEN, and the pupils hide under PUPIL_SHOWS. */
const EYE_APART = 9;
const EYE_Y = -1;
const EYE_SHIFT = 2;
const EYE_MIN_OPEN = 0.055;
const PUPIL_SHOWS = 0.18;
/** A hoot: the body puffs PUFF for PUFF_SECONDS; the note drifts from HOOT_X, HOOT_Y, HOOT_DRIFT units a second, over HOOT_SECONDS. */
const PUFF = 0.1;
const PUFF_SECONDS = 0.6;
const HOOT_SECONDS = 1.1;
const HOOT_X = 27;
const HOOT_Y = 6;
const HOOT_DRIFT = 12;
/** A wing's shoulder, WING_X either side and WING_Y up; it turns by WING_TURN radians from level to straight up, and unfolds from WING_FOLDED of its length. In flight it leans about its middle, LEAN_Y up. */
const WING_X = 13;
const WING_Y = -40;
const WING_TURN = 1.35;
const WING_FOLDED = 0.3;
const WING_SHOWS = 0.02;
const LEAN_Y = -34;
/** Pose rounding: the yaw at YAW_DETAIL units per radian of the owl, a blink at BLINK_DETAIL, a squash at SQUASH_DETAIL. */
const YAW_DETAIL = 50;
const BLINK_DETAIL = 10;
const SQUASH_DETAIL = 60;

// The woodpecker's rig, in master units (times PECKER_SCALE per unit of zoom).
const PECKER_SCALE = 0.7;
/** Its head pivots at (PECKER_HEAD_X, PECKER_HEAD_Y); the head's tip is HEAD_LENGTH from the pivot. */
const PECKER_HEAD_X = 3;
const PECKER_HEAD_Y = -10;
const HEAD_LENGTH = 12;
/** A chip is a stroke CHIP_X by CHIP_Y px (times the zoom). */
const CHIP_X = 1.5;
const CHIP_Y = 1;

// Fireflies.
/** Each pulses at PULSE_RATE plus PULSE_RATE_STEP times (i mod PULSE_KINDS), phase times PULSE_PHASE. */
const PULSE_RATE = 1.1;
const PULSE_RATE_STEP = 0.25;
const PULSE_KINDS = 5;
const PULSE_PHASE = 3;
/** Under this alpha it is not drawn. */
const FIREFLY_DARK = 0.02;
/** Its glow is GLOW_RADIUS plus GLOW_PULSE px across as it pulses (times the zoom); its body FIREFLY_SCALE of its master, rocking FIREFLY_ROCK radians. */
const GLOW_RADIUS = 7;
const GLOW_PULSE = 5;
const FIREFLY_SCALE = 0.42;
const FIREFLY_ROCK = 0.3;

// Butterflies.
/** The wings beat at WINGBEAT_RATE (phase times WINGBEAT_PHASE), never closing past WING_MIN; the body rocks ROCK radians at ROCK_RATE. */
const WINGBEAT_RATE = 16;
const WINGBEAT_PHASE = 4;
const WING_MIN = 0.15;
const WING_SWING = 0.85;
const ROCK = 0.3;
const ROCK_RATE = 2;

export class CreaturePainter {
  constructor(private creatures: Creatures, private layout: Layout, private palette: Palette, private fireflyGlow: CanvasImageSource) {}

  /** Where the owl's pupils look: (dx, dy) master units, toward the cursor or with its head. */
  private gaze(pointerX: number, pointerY: number): [number, number] {
    const { layout } = this, owl = this.creatures.owl;
    const dx = pointerX > NO_POINTER ? clamp((pointerX - owl.x) / (layout.W * YAW_REACH), -1, 1) * PUPIL_X : owl.yaw;
    const dy = pointerY > NO_POINTER ? clamp((pointerY - owl.y) / (layout.H * YAW_REACH), -1, 1) * PUPIL_Y : 0;
    return [dx, dy];
  }

  /**
   * The owl's pose, rounded to what would show: positions to `q` screen px
   * (a fraction of a device pixel), angles and squashes to the same at the
   * owl's size.
   */
  owlPose(pointerX: number, pointerY: number, t: number, q: number): string {
    const owl = this.creatures.owl, o = owl.place();
    if (!o) return '';
    const s = o[2], r = (v: number, unit: number) => Math.round(v * unit / q);
    const age = t - owl.hootAt;
    const [dx, dy] = this.gaze(pointerX, pointerY);
    return `${r(owl.x, 1)} ${r(owl.y, 1)} ${r(owl.yaw, YAW_DETAIL * s)} ${r(owl.blink, BLINK_DETAIL * s)} ${r(owl.squash, SQUASH_DETAIL * s)} ${r(dx, s)} ${r(dy, s)} ${(age >= 0 && age < HOOT_SECONDS) || owl.inFlight ? t : ''}`;
  }

  drawOwl(ctx: CanvasRenderingContext2D, ink: string, alpha: number, pointerX: number, pointerY: number, t: number) {
    const { palette } = this, owl = this.creatures.owl, o = owl.place();
    if (o) {
      const scale = o[2], yaw = owl.yaw;
      const age = t - owl.hootAt;
      const puff = age >= 0 && age < PUFF_SECONDS ? 1 + PUFF * Math.sin(age / PUFF_SECONDS * Math.PI) : 1;
      const squash = owl.squash;
      ctx.save(); ctx.translate(owl.x, owl.y); ctx.scale(scale * (1 + (1 - squash) * SQUASH_WIDENS), scale * squash);
      ctx.globalAlpha = alpha * style.OWL_ALPHA;
      if (owl.inFlight) {
        const { lean, spread, lift } = owl.inFlight;
        ctx.translate(0, LEAN_Y); ctx.rotate(lean); ctx.translate(0, -LEAN_Y);
        for (const side of [-1, 1]) {
          if (spread < WING_SHOWS) continue;
          ctx.save();
          ctx.translate(side * WING_X, WING_Y); ctx.scale(side, 1); ctx.rotate(-lift * WING_TURN);
          ctx.scale(WING_FOLDED + (1 - WING_FOLDED) * spread, 1);
          inkPart(ctx, masters.owl.part('wing'), palette, ink);
          ctx.restore();
        }
      }
      placePart(ctx, masters.owl.part('body'), palette, ink, 0, 0, 0, puff, 1);
      ctx.translate(yaw * HEAD_SHIFT, HEAD_UP); ctx.rotate(yaw * HEAD_TILT);
      ctx.scale(1 - Math.abs(yaw) * HEAD_NARROW, 1);
      inkPart(ctx, masters.owl.part('head'), palette, ink);
      const open = Math.max(EYE_MIN_OPEN, 1 - owl.blink);
      const [dx, dy] = this.gaze(pointerX, pointerY);
      for (let side = -1; side <= 1; side += 2) {
        placePart(ctx, masters.owl.part('eye'), palette, ink, side * EYE_APART + yaw * EYE_SHIFT, EYE_Y, 0, 1, open);
        if (open > PUPIL_SHOWS) placePart(ctx, masters.owl.part('pupil'), palette, ink,
          side * EYE_APART + yaw * EYE_SHIFT + dx, EYE_Y + dy * open, 0, 1, open);
      }
      if (age >= 0 && age < HOOT_SECONDS) {
        ctx.globalAlpha = alpha * (1 - age / HOOT_SECONDS);
        placePart(ctx, masters.owl.part('hoot'), palette, ink, HOOT_X + age * HOOT_DRIFT, HOOT_Y, 0, 1 + age);
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** The woodpecker's pose, rounded the same way (any chip in flight: every frame). */
  peckerPose(t: number, q: number): string {
    const pecker = this.creatures.pecker, zoom = this.layout.zoom;
    if (pecker.chipping) return String(t);
    return `${Math.round(pecker.footX / q)} ${Math.round(pecker.y / q)} ${Math.round(pecker.headAngle(t) * HEAD_LENGTH * PECKER_SCALE * zoom / q)}`;
  }

  /** The woodpecker's box: a point to follow (screen px) and how far it reaches either way. */
  peckerBox(): [number, number, number, number] {
    const pecker = this.creatures.pecker, zoom = this.layout.zoom;
    return [pecker.footX, pecker.y + PECKER_BOX_DOWN * zoom, PECKER_BOX_X * zoom, PECKER_BOX_Y * zoom];
  }

  drawPecker(ctx: CanvasRenderingContext2D, ink: string, alpha: number, t: number) {
    const { palette } = this, pecker = this.creatures.pecker, zoom = this.layout.zoom;
    const side = pecker.facing;
    ctx.save(); ctx.translate(pecker.footX, pecker.y); ctx.scale(side * PECKER_SCALE * zoom, PECKER_SCALE * zoom);
    ctx.globalAlpha = alpha * style.PECKER_ALPHA;
    inkPart(ctx, masters.pecker.part('body'), palette, ink);
    placePart(ctx, masters.pecker.part('head'), palette, ink, PECKER_HEAD_X, PECKER_HEAD_Y, pecker.headAngle(t));
    ctx.restore();
    ctx.strokeStyle = ink; ctx.lineWidth = style.CHIP_WIDTH;
    for (let i = 0; i < MAX_CHIPS; i++) {
      if (pecker.chipAge[i] >= 1) continue;
      ctx.globalAlpha = alpha * (1 - pecker.chipAge[i]) * style.CHIP_ALPHA;
      ctx.beginPath(); ctx.moveTo(pecker.chipX[i], pecker.chipY[i]);
      ctx.lineTo(pecker.chipX[i] + CHIP_X * zoom, pecker.chipY[i] + CHIP_Y * zoom); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** Fireflies by night, within x0..x1, y0..y1. */
  drawFireflies(ctx: CanvasRenderingContext2D, ink: string, weather: Weather, t: number,
    x0 = -Infinity, y0 = -Infinity, x1 = Infinity, y1 = Infinity) {
    const { layout, palette } = this, zoom = layout.zoom, band = style.COPY_FADE_BAND * zoom, flies = this.creatures.fireflies;
    const night = fireflyNight(weather);
    for (let i = 0; i < FIREFLY_COUNT && night > OUT; i++) {
      const pulse = 0.5 + 0.5 * Math.sin(t * (PULSE_RATE + (i % PULSE_KINDS) * PULSE_RATE_STEP) + flies.phase[i] * PULSE_PHASE);
      const x = flies.x[i], y = flies.y[i], reach = FIREFLY_REACH * zoom;
      if (x + reach < x0 || x - reach > x1 || y + reach < y0 || y - reach > y1) continue;
      // A firefly drifting in over the words goes dark; it lights again
      // once it is back over the margin or the forest.
      const a = pulse * pulse * pulse * night * (1 - overCopy(layout, x, y, band));
      if (a < FIREFLY_DARK) continue;
      const r = (GLOW_RADIUS + GLOW_PULSE * pulse) * zoom;
      ctx.globalAlpha = a * style.FIREFLY_GLOW_ALPHA;
      ctx.drawImage(this.fireflyGlow, x - r, y - r, r * 2, r * 2);
      ctx.globalAlpha = a * style.FIREFLY_ALPHA;
      placePart(ctx, masters.firefly.part('body'), palette, ink, x, y, Math.sin(t + i) * FIREFLY_ROCK, FIREFLY_SCALE * zoom);
    }
    ctx.globalAlpha = 1;
  }

  /** Butterfly i, in front of the page. */
  drawButterfly(ctx: CanvasRenderingContext2D, i: number, ink: string, alpha: number, weather: Weather, t: number) {
    const { layout, palette } = this, zoom = layout.zoom, band = style.COPY_FADE_BAND * zoom, flies = this.creatures.butterflies;
    const day = butterflyDay(weather);
    const x = flies.x[i], y = flies.y[i], phase = flies.phase[i];
    const wings = WING_MIN + WING_SWING * Math.abs(Math.cos(t * WINGBEAT_RATE + phase * WINGBEAT_PHASE));
    ctx.save(); ctx.translate(x, y);
    ctx.rotate(Math.sin(t * ROCK_RATE + phase) * ROCK); ctx.scale(BUTTERFLY_SCALE * zoom, BUTTERFLY_SCALE * zoom);
    // Over the words a butterfly is only a faint pass, never a blot on a line.
    ctx.globalAlpha = alpha * day * style.BUTTERFLY_ALPHA * (1 - style.BUTTERFLY_OVER_COPY_FADE * overCopy(layout, x, y, band));
    placePart(ctx, masters.butterfly.part('wing-left'), palette, ink, 0, 0, 0, -wings, 1);
    placePart(ctx, masters.butterfly.part('wing-right'), palette, ink, 0, 0, 0, wings, 1);
    inkPart(ctx, masters.butterfly.part('body'), palette, ink);
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}

/** The owl's box round its feet, in master units: OWL_BOX_UP above them, OWL_BOX_X and OWL_BOX_Y either way, plus BOX_PAD px (times the zoom). */
export const OWL_BOX_UP = 35;
export const OWL_BOX_X = 105;
export const OWL_BOX_Y = 100;
/** The woodpecker's box: PECKER_BOX_DOWN px below its feet, PECKER_BOX_X and PECKER_BOX_Y either way (times the zoom). */
const PECKER_BOX_DOWN = 10;
const PECKER_BOX_X = 75;
const PECKER_BOX_Y = 60;
/** Room round a box for the pen, px (times the zoom). */
export const BOX_PAD = 20;
export const PECKER_BOX_PAD = 16;
