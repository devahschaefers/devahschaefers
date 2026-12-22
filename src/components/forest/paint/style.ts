// The ink look: the single place that says how heavy every line is and how
// strongly it is laid down. Every painter (Canvas2D and WebGL alike) reads its
// widths and alphas from here, so a change of look is made once.
//
// Units: widths are screen px of pen (the painters scale them to the
// screen's density); alphas are 0-1 multipliers of the layer's opacity.
// Where a master SVG already says a value (a leaf's outline width, a vein's
// opacity), it is read from the master instead and is not repeated here.
//
// What is NOT here: where marks are and which leaves are oak or violet
// (world/), and the geometry and motion of a layer's own drawing (named at
// the top of its painter).

import { masters } from './masters';

// ── Shared ─────────────────────────────────────────────────────────────────

/**
 * A part drawn smaller than its master thickens its pen by 1/scale, from 1x
 * up to this much, so small copies (leaves, distant grass) still read as
 * lines; one drawn larger keeps the master's widths.
 */
export const STROKE_WEIGHT_MIN = 1;
export const STROKE_WEIGHT_MAX = 1.65;
/** Pen width multiplier for a part drawn at `scale` (see STROKE_WEIGHT_*). */
export const strokeWeight = (scale: number) => Math.max(STROKE_WEIGHT_MIN, Math.min(STROKE_WEIGHT_MAX, 1 / scale));

/**
 * Night: the ink is the palette's nightInk step (9 steps from the day ink
 * toward violet), and every layer is dimmed down to NIGHT_DIMMING at full
 * night, so the forest sinks back without losing its lines.
 */
export const NIGHT_INK_STEPS = 8;
export const NIGHT_DIMMING = 0.72;
/** 1 - NIGHT_DIMMING, written out (so the sum is exactly 1 by day). */
const DAY_LIFT = 0.28;
/** Index into palette.nightInk for this much daylight (0-1). */
export const nightInkStep = (daylight: number) => Math.round((1 - daylight) * NIGHT_INK_STEPS);
/** Opacity multiplier for this much daylight: NIGHT_DIMMING at night, 1 by day. */
export const dimming = (daylight: number) => NIGHT_DIMMING + DAY_LIFT * daylight;

/** What passes in front of the copy fades over this many screen px (times the page zoom) up to the words. */
export const COPY_FADE_BAND = 24;

// ── The canopy (paint/canvas/canopy.ts and paint/webgl/canopy.ts) ─────────

/** Boughs are laid down at this much of the dimming. */
export const BOUGH_ALPHA = 0.9;
/** Outline of a bough growing from a trunk or the top edge (depth 0), screen px: a touch heavier than its limbs. */
export const ROOT_BOUGH_OUTLINE = 0.95;
/** Outline of every other bough and twig, screen px: the branch master's own outline width. */
export const BOUGH_OUTLINE = masters.branch.part('branch')[0].width;
/** Bark grain on a bough, screen px (finer than the master's .45 grain reads at bough scale). */
export const BARK_GRAIN_WIDTH = 0.5;
/** Bark grain is laid down at this share of the bough's alpha, so it textures without outweighing the outline. */
export const BARK_GRAIN_STRENGTH = 0.65;
/** Pen width of a bough's outline by its depth (0 = from the trunk or the top edge), screen px. */
export const boughOutline = (depth: number) => (depth === 0 ? ROOT_BOUGH_OUTLINE : BOUGH_OUTLINE);

/** Leaves in the day ink, at this much of the dimming (a little under the boughs, so the mass stays light)... */
export const LEAF_ALPHA = 0.82;
/** ...and the violet accent leaves a little stronger, so the colour holds. */
export const ACCENT_LEAF_ALPHA = 0.9;
// Leaf outline and vein widths and opacities: the leaf and oak masters (botanical.svg).

// ── The trunks (paint/svg/trunks.ts) ───────────────────────────────────────

/** The trunks' SVG is painted at this opacity of the day ink (the whole layer then dims with --forest-lm). */
export const TRUNK_ALPHA = '.88';

// ── The deep wood (paint/svg/wood.ts): still, and fainter the further back ─

/** Each ring, and each depth of the fringe overhead, is painted whole at this opacity. */
export const WOOD_FAR_ALPHA = 0.3;
export const WOOD_MID_ALPHA = 0.5;
export const FRINGE_FAR_ALPHA = 0.34;
export const FRINGE_NEAR_ALPHA = 0.56;
/** Pen widths (screen px): bough and leaf outlines, whether veins and bark grain are drawn, and what the trunk masters' pens are multiplied by. */
export const WOOD_FAR_PENS = { bough: 0.8, leaf: 0.8, veins: false, trunk: '1' };
export const WOOD_MID_PENS = { bough: 0.85, leaf: 0.75, veins: false, trunk: '1' };
export const FRINGE_PENS = { bough: 0.85, leaf: 0.75, veins: false, trunk: '1' };
/** A leaf's veins are this share of its outline's width. */
export const WOOD_VEIN_SHARE = 0.6;
/** The Work tree from the clearing: one more trunk, as strong as its neighbours and no stronger. */
export const WORK_TREE_ALPHA = 0.8;
export const WORK_TREE_OUTLINE = 0.95;
export const WORK_TREE_GRAIN = 0.5;
export const WORK_TREE_PENS = { bough: 0.9, leaf: 0.8, veins: true, trunk: '1' };

// ── The ground (paint/canvas/ground.ts) ────────────────────────────────────

/** Grass tufts. */
export const GRASS_ALPHA = 0.8;
/** A tuft in front of the words fades by up to this much (0-1)... */
export const GRASS_OVER_COPY_FADE = 0.55;
/** ...and is cropped narrower and shorter by up to these shares, to stubble. */
export const GRASS_OVER_COPY_NARROW = 0.25;
export const GRASS_OVER_COPY_SHORT = 0.72;
export const FERN_ALPHA = 0.92;
export const PEBBLE_ALPHA = 0.65;
/** Puddles, at this much of how wet the ground is; under PUDDLE_MIN_ALPHA they are not drawn. */
export const PUDDLE_ALPHA = 0.75;
export const PUDDLE_MIN_ALPHA = 0.01;

// ── Light and air (paint/canvas/light.ts) ──────────────────────────────────

/** Stars: alpha STAR_MIN plus up to STAR_TWINKLE as they twinkle (times the night). */
export const STAR_MIN_ALPHA = 0.15;
export const STAR_TWINKLE_ALPHA = 0.55;
/** Every third star is this many screen px square; the rest STAR_SIZE. */
export const BRIGHT_STAR_SIZE = 1.6;
export const STAR_SIZE = 1.1;
/** Cloud cover in rain hides this much of the stars and the moon. */
export const RAIN_HIDES_SKY = 0.9;
/** The shooting star's line: width in screen px and peak alpha. */
export const SHOOTING_STAR_WIDTH = 1;
export const SHOOTING_STAR_ALPHA = 0.8;
/** The moon: its violet glow, its ring (screen px) and the hatching on its dark limb. */
export const MOON_GLOW_ALPHA = 0.22;
export const MOON_RING_WIDTH = 1.1;
export const MOON_RING_ALPHA = 0.85;
export const MOON_HATCH_ALPHA = 0.45;
/** Sunbeams: rain hides this much of them. */
export const RAIN_HIDES_BEAMS = 0.85;
/** The key beam on the hero copy, and the others, at their brightest. */
export const KEY_BEAM_ALPHA = 0.13;
export const BEAM_ALPHA = 0.11;
/** The cool moonbeam by night. */
export const MOONBEAM_ALPHA = 0.05;
/** Dapples of light on the ground by day, and of moonlight by night. */
export const SUN_DAPPLE_ALPHA = 0.045;
export const MOON_DAPPLE_ALPHA = 0.035;
/** Drifting mist pads, at their thickest. */
export const MIST_ALPHA = 0.11;
/** The ground haze (a CSS gradient on the page): its opacity is this much of the mist, from HAZE_MIN_MIST up. */
export const HAZE_PER_MIST = 0.55;
export const HAZE_MIN_MIST = 0.02;
/** Opacity of the ground haze for this much mist. */
export const hazeOpacity = (mist: number) => (mist < HAZE_MIN_MIST ? 0 : mist * HAZE_PER_MIST);

// ── What falls (paint/canvas/particles.ts) ─────────────────────────────────

/** Falling leaves and petals, and snowflakes. */
export const FALLING_LEAF_ALPHA = 0.78;
export const SNOW_ALPHA = 0.5;
/** Over the words what falls is only this much of a shadow of itself (0-1 faded). */
export const FALLING_OVER_COPY_FADE = 0.72;
/** Rain streaks: pen width (screen px), and alpha RAIN_MIN plus RAIN_PER_RAIN times the rain. */
export const RAIN_WIDTH = 0.8;
export const RAIN_MIN_ALPHA = 0.16;
export const RAIN_ALPHA_PER_RAIN = 0.12;
/** Drops gathering on leaf tips and falling. */
export const DRIP_WIDTH = 0.8;
export const DRIP_ALPHA = 0.7;
/** Ripples where drops land, at their freshest. */
export const RIPPLE_WIDTH = 0.8;
export const RIPPLE_ALPHA = 0.55;

// ── The residents (paint/canvas/creatures.ts, bear.ts) ─────────────────────

export const OWL_ALPHA = 0.98;
export const PECKER_ALPHA = 0.95;
/** Wood chips the woodpecker throws: pen width (screen px) and alpha when fresh. */
export const CHIP_WIDTH = 0.8;
export const CHIP_ALPHA = 0.8;
export const DEER_ALPHA = 0.95;
export const FOX_ALPHA = 0.94;
export const BEAR_ALPHA = 0.94;
/** The far-side legs of the deer and fox, and of the bear, are this much fainter: depth without shading. */
export const FAR_LEG_ALPHA = 0.6;
export const BEAR_FAR_LEG_ALPHA = 0.62;
export const BEAR_NEAR_LEG_ALPHA = 0.94;
/** Paw prints the bear leaves in the grass, when fresh. */
export const PAW_PRINT_ALPHA = 0.5;
/** Butterflies, and how much of one is left over the words. */
export const BUTTERFLY_ALPHA = 0.9;
export const BUTTERFLY_OVER_COPY_FADE = 0.8;
/** Fireflies: the violet glow round one, and its body. */
export const FIREFLY_GLOW_ALPHA = 0.38;
export const FIREFLY_ALPHA = 0.9;
