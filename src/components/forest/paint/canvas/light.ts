// Light and air with Canvas2D: sunbeams through the canopy, the moon and
// stars, dappled light on the ground and dawn mist. Soft shapes are drawn
// from small sprites built once per palette, so a frame never allocates a
// gradient. Where things are comes from world/sky.ts; how strongly they are
// laid down, from paint/style.ts.

import type { Layout } from '../../world/layout';
import { TAU, signedNoise, valueNoise } from '../../world/math';
import { MOON_GLOW_RADII, NIGHT_SKY, type Sky } from '../../world/sky';
import type { Weather } from '../../world/weather';
import { rgba, type Palette, type RGB } from '../palette';
import { context, surface, type Surface } from '../../present/surface';
import * as style from '../style';

/** Radial sprites: the inner alpha holds to INNER_STOP of the radius at INNER_HOLD of itself, fading to 0 at the edge. */
const INNER_STOP = 0.35;
const INNER_HOLD = 0.45;
/** Sprite sizes, px: the warm and violet glows, and the mist pad (at MIST_SPRITE_ALPHA). */
const GLOW_SPRITE = 64;
const MIST_SPRITE = 128;
const MIST_SPRITE_ALPHA = 0.9;
/** The beam sprite, px, fading along its length by this power and feathered across by sin². */
const BEAM_SPRITE_W = 96;
const BEAM_SPRITE_H = 512;
const BEAM_FADE_POWER = 1.6;

/** Stars twinkle at this rate (per s of their noise). */
const TWINKLE_RATE = 1.6;
/** Every BRIGHT_STAR_EVERY-th star is a bright one. */
const BRIGHT_STAR_EVERY = 3;
/** The hatching on the moon's dark limb: MIN_HATCH lines, up to HATCH_PER_SHADE more as it wanes, each HATCH_TILT px off level... */
const MIN_HATCH = 2;
const HATCH_PER_SHADE = 7;
const HATCH_TILT = 0.3;
/** ...reaching HATCH_REACH_MIN of the way across, up to all of it as it wanes. */
const HATCH_REACH_MIN = 0.15;
const HATCH_REACH_PER_SHADE = 0.85;

/** Beams are this many heights long and start BEAM_TOP px above the page; one per BEAM_SPACING px plus BEAMS_MIN. */
const BEAM_LENGTH = 1.15;
const BEAM_TOP = -30;
const BEAM_SPACING = 520;
const BEAMS_MIN = 2;
/** The key beam lands KEY_BEAM_BELOW px below the hero's focus; KEY_BEAM_WIDTH px plus up to KEY_BEAM_SWELL wide, flickering at KEY_FLICKER_RATE between KEY_FLICKER_MIN and that plus KEY_FLICKER_DEPTH (1). */
const KEY_BEAM_BELOW = 30;
const KEY_BEAM_WIDTH = 110;
const KEY_BEAM_SWELL = 40;
const KEY_BEAM_SWELL_RATE = 0.05;
const KEY_FLICKER_MIN = 0.7;
const KEY_FLICKER_DEPTH = 0.3;
const KEY_FLICKER_RATE = 0.2;
const KEY_FLICKER_SEED = 11;
/** Beam widths scale by BEAM_ZOOM_BASE plus BEAM_ZOOM_SCALE per unit of zoom. */
const BEAM_ZOOM_BASE = 0.8;
const BEAM_ZOOM_SCALE = 0.3;
/** The other beams: spread evenly, each jittered up to BEAM_JITTER px and shifted BEAM_LEAN_SHIFT px per radian of lean... */
const BEAM_JITTER = 60;
const BEAM_JITTER_SEED = 3.7;
const BEAM_LEAN_SHIFT = 80;
/** ...BEAM_WIDTH px plus up to BEAM_SWELL wide, flickering at BEAM_FLICKER_RATE between BEAM_FLICKER_MIN and 1... */
const BEAM_WIDTH = 34;
const BEAM_SWELL = 40;
const BEAM_SWELL_SEED = 9.1;
const BEAM_FLICKER_MIN = 0.55;
const BEAM_FLICKER_DEPTH = 0.45;
const BEAM_FLICKER_RATE = 0.25;
const BEAM_FLICKER_SEED = 4.3;
/** ...and dimmer at dawn: BEAM_DAWN_BASE plus BEAM_DAWN_GAIN times (1 - dawn × BEAM_DAWN_DIP). */
const BEAM_DAWN_BASE = 0.7;
const BEAM_DAWN_GAIN = 0.6;
const BEAM_DAWN_DIP = 0.5;
/** The moonbeam: from the middle of the moon's gutter, MOONBEAM_INSET px further in, tilted MOONBEAM_TILT, MOONBEAM_WIDTH px wide (times the zoom), from MOONBEAM_TOP. */
const MOONBEAM_INSET = 40;
const MOONBEAM_TILT = 0.25;
const MOONBEAM_WIDTH = 140;
const MOONBEAM_TOP = -10;
const MOONBEAM_FLICKER_MIN = 0.6;
const MOONBEAM_FLICKER_DEPTH = 0.4;
const MOONBEAM_FLICKER_RATE = 0.2;
/** Beams and dapples are drawn only past this much day (or night). */
const MIN_LIGHT = 0.02;

/** Dapples swim SWIM px with the noise (at SWIM_RATE) and DAPPLE_GUST px per unit of gust... */
const SWIM = 18;
const SWIM_RATE = 0.35;
const DAPPLE_GUST = 9;
/** ...breathe between DAPPLE_SIZE_MIN and 1 of their size (at BREATHE_RATE), are DAPPLE_FLATTEN as tall as wide... */
const DAPPLE_SIZE_MIN = 0.8;
const DAPPLE_SIZE_DEPTH = 0.2;
const BREATHE_RATE = 0.5;
const DAPPLE_FLATTEN = 0.28;
/** ...and glimmer between half and all of their alpha at GLIMMER_RATE. */
const GLIMMER_RATE = 0.4;

/** Mist: MIST_PADS pads plus one per MIST_SPACING px, drifting MIST_DRIFT px/s (plus MIST_DRIFT_STEP per pad), wrapping over a span MIST_WRAP px wider than the page. */
const MIST_PADS = 3;
const MIST_SPACING = 400;
const MIST_DRIFT = 6;
const MIST_DRIFT_STEP = 1.5;
const MIST_OFFSET = 331;
const MIST_WRAP = 400;
/** Pads lie MIST_LOW px above the bottom, in rows MIST_ROW px apart (times the zoom), bobbing MIST_BOB px; MIST_PAD_W px plus up to MIST_PAD_SWELL wide, MIST_PAD_H tall. */
const MIST_LOW = 10;
const MIST_ROW = 14;
const MIST_BOB = 10;
const MIST_PAD_W = 160;
const MIST_PAD_SWELL = 90;
const MIST_PAD_H = 44;
/** Pads thicken and thin between MIST_THIN_MIN and 1 at MIST_THIN_RATE. */
const MIST_THIN_MIN = 0.6;
const MIST_THIN_DEPTH = 0.4;
const MIST_THIN_RATE = 0.2;
/** Under this much mist there are no pads. */
const MIN_MIST = 0.02;

function radialSprite(size: number, c: RGB, inner: number): Surface {
  const s = surface(size, size);
  const g = context(s);
  const r = size / 2;
  const gradient = g.createRadialGradient(r, r, 0, r, r, r);
  gradient.addColorStop(0, rgba(c, inner));
  gradient.addColorStop(INNER_STOP, rgba(c, inner * INNER_HOLD));
  gradient.addColorStop(1, rgba(c, 0));
  g.fillStyle = gradient;
  g.fillRect(0, 0, size, size);
  return s;
}

/** A tall soft-edged shaft: fades along its length and feathers at the sides. */
function beamSprite(c: RGB): Surface {
  const weather = BEAM_SPRITE_W, h = BEAM_SPRITE_H;
  const s = surface(weather, h);
  const g = context(s);
  const img = g.createImageData(weather, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    const along = Math.pow(1 - y / h, BEAM_FADE_POWER);
    for (let x = 0; x < weather; x++) {
      const across = Math.sin((x / weather) * Math.PI);
      const i = (y * weather + x) * 4;
      d[i] = c.r; d[i + 1] = c.g; d[i + 2] = c.b;
      d[i + 3] = Math.round(255 * across * across * along);
    }
  }
  g.putImageData(img, 0, 0);
  return s;
}

export class LightPainter {
  private beamWarm: Surface;
  private beamCool: Surface;
  private glowWarm: Surface;
  private glowViolet: Surface;
  private mist: Surface;

  constructor(private layout: Layout, private palette: Palette, private sky: Sky) {
    this.beamWarm = beamSprite(palette.textRGB);
    this.beamCool = beamSprite(palette.violetRGB);
    this.glowWarm = radialSprite(GLOW_SPRITE, palette.textRGB, 1);
    this.glowViolet = radialSprite(GLOW_SPRITE, palette.violetRGB, 1);
    this.mist = radialSprite(MIST_SPRITE, palette.inkSoftRGB, MIST_SPRITE_ALPHA);
  }

  /** The violet glow the fireflies share. */
  get fireflyGlow(): CanvasImageSource { return this.glowViolet; }

  /** Stars and the occasional shooting star, within x0..x1, y0..y1. */
  drawStars(ctx: CanvasRenderingContext2D, weather: Weather, t: number,
    x0 = -Infinity, y0 = -Infinity, x1 = Infinity, y1 = Infinity) {
    const night = 1 - weather.daylight;
    if (night < NIGHT_SKY) return;
    const { palette, sky } = this;
    const clear = 1 - weather.rain * style.RAIN_HIDES_SKY;

    ctx.fillStyle = palette.text;
    for (let i = 0; i < sky.starX.length; i++) {
      const x = sky.starX[i], y = sky.starY[i];
      const size = i % BRIGHT_STAR_EVERY === 0 ? style.BRIGHT_STAR_SIZE : style.STAR_SIZE;
      if (x > x1 || x + size < x0 || y > y1 || y + size < y0) continue;
      const twinkle = valueNoise(t * TWINKLE_RATE + sky.starPhase[i]);
      ctx.globalAlpha = night * clear * (style.STAR_MIN_ALPHA + style.STAR_TWINKLE_ALPHA * twinkle * twinkle);
      ctx.fillRect(x, y, size, size);
    }

    // The shooting star through a gap in the canopy
    const line = sky.shootingStar(t);
    if (line) {
      const progress = sky.shootProgress(t);
      ctx.strokeStyle = palette.text;
      ctx.lineWidth = style.SHOOTING_STAR_WIDTH;
      ctx.globalAlpha = night * clear * Math.sin(progress * Math.PI) * style.SHOOTING_STAR_ALPHA;
      ctx.beginPath();
      ctx.moveTo(line[0], line[1]);
      ctx.lineTo(line[2], line[3]);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** The moon (see Sky.moon), its glow, ring and the hatching on its dark limb. */
  drawMoon(ctx: CanvasRenderingContext2D, weather: Weather) {
    const m = this.sky.moon(weather);
    if (!m) return;
    const { palette, sky } = this;
    const [x, y, , clear] = m;
    const left = weather.moonArc < 0.5;
    const r = sky.moonRadius;
    ctx.globalAlpha = clear * style.MOON_GLOW_ALPHA;
    ctx.drawImage(this.glowViolet, x - r * MOON_GLOW_RADII, y - r * MOON_GLOW_RADII, r * MOON_GLOW_RADII * 2, r * MOON_GLOW_RADII * 2);
    ctx.strokeStyle = palette.inkSoft;
    ctx.lineWidth = style.MOON_RING_WIDTH;
    ctx.globalAlpha = clear * style.MOON_RING_ALPHA;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
    const shade = sky.moonShade();
    const dir = left ? -1 : 1;
    ctx.globalAlpha = clear * style.MOON_HATCH_ALPHA;
    ctx.beginPath();
    const lines = Math.round(MIN_HATCH + shade * HATCH_PER_SHADE);
    for (let i = 0; i < lines; i++) {
      const f = (i + 0.5) / lines;
      const yy = y - r + 2 * r * f;
      const half = Math.sqrt(Math.max(0, r * r - (yy - y) * (yy - y)));
      const span = half * (HATCH_REACH_MIN + HATCH_REACH_PER_SHADE * shade);
      ctx.moveTo(x + dir * half, yy + HATCH_TILT);
      ctx.lineTo(x + dir * (half - span), yy - HATCH_TILT);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /** Sunbeams by day (their angle follows the hour), a cool moonbeam by night. */
  drawBeams(ctx: CanvasRenderingContext2D, weather: Weather, t: number) {
    const { layout, sky } = this;
    const clear = 1 - weather.rain * style.RAIN_HIDES_BEAMS;
    const day = weather.daylight * clear;
    const len = layout.H * BEAM_LENGTH;
    if (day > MIN_LIGHT) {
      const n = BEAMS_MIN + Math.floor(layout.W / BEAM_SPACING);
      const lean = weather.sunLean;
      // The key beam: one wider, brighter shaft that falls on the hero copy,
      // so the words sit in the light instead of beside it.
      if (!Number.isNaN(sky.focusX)) {
        const depth = sky.focusY + KEY_BEAM_BELOW;
        const x = sky.focusX + depth * Math.sin(lean);
        const width = (KEY_BEAM_WIDTH + KEY_BEAM_SWELL * valueNoise(t * KEY_BEAM_SWELL_RATE)) * (BEAM_ZOOM_BASE + BEAM_ZOOM_SCALE * layout.zoom);
        const flicker = KEY_FLICKER_MIN + KEY_FLICKER_DEPTH * valueNoise(t * KEY_FLICKER_RATE + KEY_FLICKER_SEED);
        ctx.globalAlpha = day * flicker * style.KEY_BEAM_ALPHA;
        ctx.save();
        ctx.translate(x, BEAM_TOP);
        ctx.rotate(lean);
        ctx.drawImage(this.beamWarm, -width / 2, 0, width, len);
        ctx.restore();
      }
      for (let i = 0; i < n; i++) {
        const f = (i + 0.5) / n;
        const x = layout.W * f + signedNoise(i * BEAM_JITTER_SEED) * BEAM_JITTER - lean * BEAM_LEAN_SHIFT;
        const width = (BEAM_WIDTH + BEAM_SWELL * valueNoise(i * BEAM_SWELL_SEED)) * (BEAM_ZOOM_BASE + BEAM_ZOOM_SCALE * layout.zoom);
        const flicker = BEAM_FLICKER_MIN + BEAM_FLICKER_DEPTH * valueNoise(t * BEAM_FLICKER_RATE + i * BEAM_FLICKER_SEED);
        ctx.globalAlpha = day * flicker * style.BEAM_ALPHA * (BEAM_DAWN_BASE + BEAM_DAWN_GAIN * (1 - weather.dawn * BEAM_DAWN_DIP));
        ctx.save();
        ctx.translate(x, BEAM_TOP);
        ctx.rotate(lean);
        ctx.drawImage(this.beamWarm, -width / 2, 0, width, len);
        ctx.restore();
      }
    }
    const night = (1 - weather.daylight) * clear;
    if (night > MIN_LIGHT) {
      const left = weather.moonArc < 0.5;
      const x = left ? layout.colL * 0.5 + MOONBEAM_INSET : layout.W - (layout.W - layout.colR) * 0.5 - MOONBEAM_INSET;
      ctx.globalAlpha = night * style.MOONBEAM_ALPHA * (MOONBEAM_FLICKER_MIN + MOONBEAM_FLICKER_DEPTH * valueNoise(t * MOONBEAM_FLICKER_RATE));
      ctx.save();
      ctx.translate(x, MOONBEAM_TOP);
      ctx.rotate(left ? MOONBEAM_TILT : -MOONBEAM_TILT);
      ctx.drawImage(this.beamCool, -MOONBEAM_WIDTH / 2 * layout.zoom, 0, MOONBEAM_WIDTH * layout.zoom, len);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** Spots of light on the ground that swim as the canopy moves. */
  drawDapples(ctx: CanvasRenderingContext2D, weather: Weather, t: number) {
    const clear = 1 - weather.rain * style.RAIN_HIDES_SKY;
    const day = weather.daylight * clear, night = (1 - weather.daylight) * clear;
    if (day < MIN_LIGHT && night < MIN_LIGHT) return;
    const sky = this.sky;
    const sprite = day > night ? this.glowWarm : this.glowViolet;
    const alpha = Math.max(day * style.SUN_DAPPLE_ALPHA, night * style.MOON_DAPPLE_ALPHA);
    for (let i = 0; i < sky.dappleX.length; i++) {
      const phase = sky.dapplePhase[i];
      const gust = weather.wind.gust(t);
      const x = sky.dappleX[i] + signedNoise(t * SWIM_RATE + phase) * SWIM + gust * DAPPLE_GUST;
      const rx = sky.dappleRadius[i] * (DAPPLE_SIZE_MIN + DAPPLE_SIZE_DEPTH * valueNoise(t * BREATHE_RATE + phase));
      const ry = rx * DAPPLE_FLATTEN;
      ctx.globalAlpha = alpha * (0.5 + 0.5 * valueNoise(t * GLIMMER_RATE + phase * 2));
      ctx.drawImage(sprite, x - rx, sky.dappleY[i] - ry, rx * 2, ry * 2);
    }
    ctx.globalAlpha = 1;
  }

  /** Low mist at dawn and after rain: drifting pads (the haze below them is a CSS gradient on the page). */
  drawMist(ctx: CanvasRenderingContext2D, weather: Weather, t: number) {
    if (weather.mist < MIN_MIST) return;
    const { layout } = this;
    const n = MIST_PADS + Math.floor(layout.W / MIST_SPACING);
    const span = layout.W + MIST_WRAP;
    for (let i = 0; i < n; i++) {
      const x = ((t * (MIST_DRIFT + i * MIST_DRIFT_STEP) + i * MIST_OFFSET) % span) - MIST_WRAP / 2;
      const y = layout.H - MIST_LOW - (i % 3) * MIST_ROW * layout.zoom - valueNoise(t * 0.1 + i) * MIST_BOB;
      const width = (MIST_PAD_W + MIST_PAD_SWELL * valueNoise(i * 7.7)) * layout.zoom;
      ctx.globalAlpha = weather.mist * style.MIST_ALPHA * (MIST_THIN_MIN + MIST_THIN_DEPTH * valueNoise(t * MIST_THIN_RATE + i * 3));
      ctx.drawImage(this.mist, x - width / 2, y - MIST_PAD_H / 2, width, MIST_PAD_H);
    }
    ctx.globalAlpha = 1;
  }
}
