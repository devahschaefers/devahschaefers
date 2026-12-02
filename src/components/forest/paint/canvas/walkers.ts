// The fox and the deer, drawn with Canvas2D from their masters: a body with
// four legs on hip pivots (the far pair fainter), a tail, and a head that
// turns (the fox's glance) or dips to graze (the deer's neck and head on
// their own pivots).

import type { Layout } from '../../world/layout';
import { DEER_LEGS, DEER_UNITS, DeerState, FOX_SCALE, FoxState, type Deer, type Fox } from '../../world/walkers';
import { masters } from '../masters';
import type { Palette } from '../palette';
import * as style from '../style';
import { inkPart, placePart } from './ink';

/** Both stand GROUND_PAD px above the bottom. */
const GROUND_PAD = 2;
/** A leg shortens LEG_SHORTENS per radian it swings forward. */
const LEG_SHORTENS = 0.24;

// The deer's rig, in master units (tenths of the deer's scale).
/** Leg pivots (x, y) and stride (radians, and how far out of step each is). */
const DEER_HIND_FAR = [-22, 3] as const;
const DEER_FORE_FAR = [20, 4] as const;
const DEER_HIND_NEAR = [-20, 4] as const;
const DEER_FORE_NEAR = [24, 4] as const;
const DEER_HIND_STRIDE = 0.19;
const DEER_FORE_STRIDE = 0.2;
const DEER_FORE_LEAD = 0.4;
/** The tail at (DEER_TAIL_X, DEER_TAIL_Y), flicking DEER_TAIL_FLICK with the ear. */
const DEER_TAIL_X = -29;
const DEER_TAIL_Y = -10;
const DEER_TAIL_FLICK = 0.4;
/** The neck pivots at (NECK_X, NECK_Y), dropping NECK_DROP and turning NECK_DIP radians as it grazes; the head at (HEAD_X, HEAD_Y) on it, turning back HEAD_DIP. */
const NECK_X = 22;
const NECK_Y = -12;
const NECK_DROP = 18;
const NECK_DIP = 2.35;
const HEAD_X = 10;
const HEAD_Y = -41;
const HEAD_DIP = -1.45;
/** Ears: far at (EAR_FAR_X, EAR_FAR_Y) tipped EAR_FAR_TILT; near at (EAR_NEAR_X, EAR_NEAR_Y) tipped EAR_NEAR_TILT, flicking EAR_FLICK. */
const EAR_FAR_X = -6;
const EAR_FAR_Y = -5;
const EAR_FAR_TILT = -0.2;
const EAR_NEAR_X = 2;
const EAR_NEAR_Y = -7;
const EAR_NEAR_TILT = 0.62;
const EAR_FLICK = 0.4;

// The fox's rig, in master units.
/** Its hip stands FOX_HIP units up; trotting it bobs FOX_BOB units, its head FOX_HEAD_BOB of that. */
const FOX_HIP = 28;
const FOX_BOB = 2.5;
const FOX_HEAD_BOB = 0.3;
/** The tail at (FOX_TAIL_X, 0), swishing FOX_SWISH radians at FOX_SWISH_RATE. */
const FOX_TAIL_X = -25;
const FOX_SWISH = 0.07;
const FOX_SWISH_RATE = 3.5;
/** Leg pivots (x, y) and the stride, radians. */
const FOX_HIND_FAR = [-17, 4] as const;
const FOX_FORE_FAR = [21, 2] as const;
const FOX_HIND_NEAR = [-15, 4] as const;
const FOX_FORE_NEAR = [23, 2] as const;
const FOX_STRIDE = 0.45;
/** The head at (FOX_HEAD_X, FOX_HEAD_Y); past half a glance it shows its face, tilting FOX_GLANCE_TILT, narrowing to FOX_TURN_MIN through the turn. */
const FOX_HEAD_X = 29;
const FOX_HEAD_Y = -13;
const FOX_GLANCE_TILT = 0.08;
const FOX_TURN_MIN = 0.6;
const FOX_TURN = 0.4;
const FOX_FACES = 0.5;

export class WalkerPainter {
  constructor(private fox: Fox, private deer: Deer, private layout: Layout, private palette: Palette) {}

  drawDeer(ctx: CanvasRenderingContext2D, ink: string, alpha: number) {
    const { layout, palette, deer } = this;
    if (deer.state !== DeerState.Away) {
      const s = deer.scale() / DEER_UNITS;
      ctx.save(); ctx.translate(deer.middleX(), layout.H - DEER_LEGS * s - GROUND_PAD); ctx.scale(deer.dir * s, s);
      ctx.globalAlpha = alpha * style.DEER_ALPHA;
      const walking = deer.state !== DeerState.Grazing;
      const phase = deer.phase;
      this.leg(ctx, 'deer', 'hind-far', DEER_HIND_FAR, walking ? Math.sin(phase + Math.PI) * DEER_HIND_STRIDE : 0, ink, style.FAR_LEG_ALPHA);
      this.leg(ctx, 'deer', 'fore-far', DEER_FORE_FAR, walking ? Math.sin(phase + DEER_FORE_LEAD) * DEER_FORE_STRIDE : 0, ink, style.FAR_LEG_ALPHA);
      placePart(ctx, masters.deer.part('tail'), palette, ink, DEER_TAIL_X, DEER_TAIL_Y, deer.ear * DEER_TAIL_FLICK);
      inkPart(ctx, masters.deer.part('body'), palette, ink);
      this.leg(ctx, 'deer', 'hind-near', DEER_HIND_NEAR, walking ? Math.sin(phase) * DEER_HIND_STRIDE : 0, ink, 1);
      this.leg(ctx, 'deer', 'fore-near', DEER_FORE_NEAR, walking ? Math.sin(phase + Math.PI + DEER_FORE_LEAD) * DEER_FORE_STRIDE : 0, ink, 1);
      ctx.save(); ctx.translate(NECK_X, NECK_Y + NECK_DROP * deer.dip); ctx.rotate(deer.dip * NECK_DIP);
      inkPart(ctx, masters.deer.part('neck'), palette, ink);
      ctx.translate(HEAD_X, HEAD_Y); ctx.rotate(deer.dip * HEAD_DIP);
      placePart(ctx, masters.deer.part('ear-far'), palette, ink, EAR_FAR_X, EAR_FAR_Y, EAR_FAR_TILT);
      inkPart(ctx, masters.deer.part('head'), palette, ink);
      placePart(ctx, masters.deer.part('ear-near'), palette, ink, EAR_NEAR_X, EAR_NEAR_Y, EAR_NEAR_TILT + deer.ear * EAR_FLICK);
      ctx.restore(); ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawFox(ctx: CanvasRenderingContext2D, ink: string, alpha: number, t: number) {
    const { layout, palette, fox } = this;
    if (fox.state !== FoxState.Away) {
      const s = layout.zoom * FOX_SCALE, trotting = fox.state === FoxState.Trotting, phase = fox.phase;
      const bob = trotting ? Math.abs(Math.sin(phase)) * FOX_BOB : 0;
      ctx.save(); ctx.translate(fox.x, layout.H - (FOX_HIP + bob) * s - GROUND_PAD); ctx.scale(fox.dir * s, s);
      ctx.globalAlpha = alpha * style.FOX_ALPHA;
      placePart(ctx, masters.fox.part('tail'), palette, ink, FOX_TAIL_X, 0, Math.sin(t * FOX_SWISH_RATE) * FOX_SWISH);
      this.leg(ctx, 'fox', 'hind-far', FOX_HIND_FAR, trotting ? Math.sin(phase + Math.PI) * FOX_STRIDE : 0, ink, style.FAR_LEG_ALPHA);
      this.leg(ctx, 'fox', 'fore-far', FOX_FORE_FAR, trotting ? Math.sin(phase) * FOX_STRIDE : 0, ink, style.FAR_LEG_ALPHA);
      inkPart(ctx, masters.fox.part('body'), palette, ink);
      this.leg(ctx, 'fox', 'hind-near', FOX_HIND_NEAR, trotting ? Math.sin(phase) * FOX_STRIDE : 0, ink, 1);
      this.leg(ctx, 'fox', 'fore-near', FOX_FORE_NEAR, trotting ? Math.sin(phase + Math.PI) * FOX_STRIDE : 0, ink, 1);
      const glance = fox.glance;
      placePart(ctx, masters.fox.part(glance < FOX_FACES ? 'head' : 'front'), palette, ink,
        FOX_HEAD_X, FOX_HEAD_Y + bob * FOX_HEAD_BOB, glance * FOX_GLANCE_TILT, FOX_TURN_MIN + FOX_TURN * Math.abs(Math.cos(glance * Math.PI)), 1);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** A leg at its hip pivot, swung by `angle` and shortened as it reaches forward. */
  private leg(ctx: CanvasRenderingContext2D, who: 'fox' | 'deer', part: string,
    [x, y]: readonly [number, number], angle: number, ink: string, alpha: number) {
    ctx.save(); ctx.globalAlpha *= alpha;
    placePart(ctx, masters[who].part(part), this.palette, ink, x, y, angle, 1, 1 - Math.max(0, angle) * LEG_SHORTENS);
    ctx.restore();
  }
}
