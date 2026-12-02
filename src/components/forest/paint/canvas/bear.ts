// The bear, drawn with Canvas2D from bear.svg. The rig's origin is the hind
// hip with +x facing forward; the upper body turns about the hip to rear,
// and each leg is an upper part and a shin on their own pivots.

import { BEAR_SCALE, BearState, PAW_PRINTS, PAW_PRINT_SECONDS, type Bear } from '../../world/bear';
import type { Layout } from '../../world/layout';
import { clamp } from '../../world/math';
import { NO_POINTER } from '../../world/owl';
import { masters } from '../masters';
import type { Palette } from '../palette';
import * as style from '../style';
import { inkPart, placePart } from './ink';

/** A print sits PRINT_UP px above where the paw landed (times the zoom). */
const PRINT_UP = 3;
/** The hip stands HIP_HEIGHT units above the ground, plus GROUND_PAD px. */
const HIP_HEIGHT = 26;
const GROUND_PAD = 3;
/** It bobs BOB units twice a stride walking; scratching it shimmies SHIMMY_RATE times a second, lifting SHIMMY_LIFT units. */
const BOB = 1.1;
const SHIMMY_RATE = 9;
const SHIMMY_LIFT = 2;
/** It is rubbing its back once reared past this. */
const RUBBING = 0.5;
/** Rearing turns the upper body back REAR_TILT radians about the hip. */
const REAR_TILT = -1.24;
/** Leg pivots (x, y) in master units, and how far each leg is out of step (radians). */
const HIND_FAR_X = 4;
const FORE_FAR_X = 50;
const FORE_FAR_Y = -2;
const FORE_NEAR_X = 51;
const FORE_LEAD = 0.2;
/** The head's pivot; it counter-bobs HEAD_BOB of the body's bob; nods NOD radians walking (NOD_LEAD out of step); rubbing, the chin lifts CHIN_UP and shakes CHIN_SHAKE with the shimmy. */
const HEAD_X = 69;
const HEAD_Y = -27;
const HEAD_BOB = 0.55;
const NOD = 0.045;
const NOD_LEAD = 0.7;
const CHIN_UP = -0.18;
const CHIN_SHAKE = 0.035;
/** Ears: the far one at (EAR_FAR_X, EAR_FAR_Y), the near at (EAR_NEAR_X, EAR_NEAR_Y), both tipped EAR_TILT; a twitch flicks the near one EAR_FLICK. */
const EAR_FAR_X = 1;
const EAR_FAR_Y = -21;
const EAR_NEAR_X = -10;
const EAR_NEAR_Y = -20;
const EAR_TILT = -0.1;
const EAR_FLICK = 0.25;
/** The eye looks toward the cursor: up to EYE_X units across and EYE_Y down. */
const EYE_X = 0.7;
const EYE_Y = 0.6;
/** A leg swings LEG_SWING radians walking; the shin folds up to SHIN_FOLD (SHIN_LAG behind) walking, SHIN_REAR reared; reared, the upper leg turns LEG_REAR. The shin hangs SHIN_DROP below the upper's pivot. */
const LEG_SWING = 0.32;
const SHIN_FOLD = -0.75;
const SHIN_LAG = 0.6;
const SHIN_REAR = 0.95;
const LEG_REAR = -0.9;
const REARED = 0.02;
const SHIN_DROP = 11;

export class BearPainter {
  constructor(private bear: Bear, private layout: Layout, private palette: Palette) {}

  /** Paw prints in the grass, fading. */
  drawPaws(ctx: CanvasRenderingContext2D, ink: string) {
    const bear = this.bear, zoom = this.layout.zoom;
    for (let i = 0; i < PAW_PRINTS; i++) {
      if (bear.pawAge[i] >= PAW_PRINT_SECONDS) continue;
      ctx.globalAlpha = (1 - bear.pawAge[i] / PAW_PRINT_SECONDS) * style.PAW_PRINT_ALPHA;
      placePart(ctx, masters.bear.part('paw'), this.palette, ink, bear.pawX[i], bear.pawY[i] - PRINT_UP * zoom, 0, zoom);
    }
    ctx.globalAlpha = 1;
  }

  draw(ctx: CanvasRenderingContext2D, ink: string, pointerX: number, pointerY: number, t: number) {
    const bear = this.bear;
    if (bear.state === BearState.Idle) return;
    const { layout, palette } = this, s = layout.zoom * BEAR_SCALE;
    const walking = bear.state === BearState.Walk || bear.state === BearState.WalkOut;
    const rubbing = bear.state === BearState.Scratch && bear.rear > RUBBING;
    const phase = bear.phase;
    const shimmy = rubbing ? Math.sin(t * SHIMMY_RATE) : 0;
    const flip = bear.turn ? Math.cos(bear.turn * Math.PI) : 1;
    const bob = walking ? Math.cos(phase * 2) * BOB : 0;
    ctx.save();
    ctx.translate(bear.x, layout.H - HIP_HEIGHT * s - GROUND_PAD - bob * s - (shimmy + (rubbing ? 1 : 0)) * SHIMMY_LIFT * s);
    ctx.scale(bear.dir * flip * s, s);
    ctx.globalAlpha = style.BEAR_ALPHA;

    // Same-side feet move together. Hind limbs stay beneath the hip on rearing.
    this.leg(ctx, 'hind', HIND_FAR_X, 0, phase + Math.PI, walking, 0, ink, style.BEAR_FAR_LEG_ALPHA);
    ctx.save(); ctx.rotate(REAR_TILT * bear.rear);
    this.leg(ctx, 'fore', FORE_FAR_X, FORE_FAR_Y, phase + Math.PI + FORE_LEAD, walking, bear.rear, ink, style.BEAR_FAR_LEG_ALPHA);
    inkPart(ctx, masters.bear.part('body'), palette, ink);
    this.leg(ctx, 'fore', FORE_NEAR_X, 0, phase + FORE_LEAD, walking, bear.rear, ink, style.BEAR_NEAR_LEG_ALPHA);

    // Counter-bob the head. The chin lifts and both lids squeeze during a rub.
    ctx.save(); ctx.translate(HEAD_X, HEAD_Y - bob * HEAD_BOB);
    ctx.rotate(rubbing ? CHIN_UP + shimmy * CHIN_SHAKE : walking ? Math.sin(phase * 2 + NOD_LEAD) * NOD : 0);
    placePart(ctx, masters.bear.part('ear-far'), palette, ink, EAR_FAR_X, EAR_FAR_Y, EAR_TILT);
    inkPart(ctx, masters.bear.part('head'), palette, ink);
    placePart(ctx, masters.bear.part('ear-near'), palette, ink, EAR_NEAR_X, EAR_NEAR_Y,
      EAR_TILT + Math.sin(bear.earTwitch * Math.PI) * EAR_FLICK);
    if (rubbing) inkPart(ctx, masters.bear.part('squeezed-eye'), palette, ink);
    else placePart(ctx, masters.bear.part('eye'), palette, ink,
      pointerX > NO_POINTER ? clamp((pointerX - bear.x) / layout.W, -1, 1) * bear.dir * EYE_X : 0,
      pointerY > NO_POINTER ? clamp((pointerY - layout.H) / layout.H, -1, 1) * EYE_Y : 0);
    ctx.restore(); ctx.restore();
    this.leg(ctx, 'hind', 0, 0, phase, walking, 0, ink, style.BEAR_NEAR_LEG_ALPHA);
    ctx.restore(); ctx.globalAlpha = 1;
  }

  /** One leg at (x, y): the upper part swinging (or turned up, reared) and the shin folding below it. */
  private leg(ctx: CanvasRenderingContext2D, family: 'hind' | 'fore', x: number, y: number,
    phase: number, walking: boolean, rear: number, ink: string, alpha: number) {
    const swing = walking ? Math.sin(phase) : 0;
    const fold = walking ? Math.max(0, Math.sin(phase - SHIN_LAG)) * SHIN_FOLD : rear * SHIN_REAR;
    ctx.save(); ctx.translate(x, y);
    ctx.rotate(rear > REARED ? LEG_REAR * rear : swing * LEG_SWING);
    ctx.globalAlpha = alpha;
    inkPart(ctx, masters.bear.part(`${family}-upper`), this.palette, ink);
    ctx.translate(0, SHIN_DROP); ctx.rotate(fold);
    inkPart(ctx, masters.bear.part(`${family}-shin`), this.palette, ink);
    ctx.restore();
  }
}
