// The canopy's frame description: a draw list of marks, one per bough and
// one per leaf that shows, saying what each mark is and where it lies this
// frame. Both canopy painters (paint/canvas/canopy.ts, paint/webgl/canopy.ts)
// draw from it and from nothing else, so what the canopy holds (which leaves
// are oak, which turn violet, which winter keeps) is decided once, here.
//
// The list is struct-of-arrays, allocated per layout and refilled in place
// every frame: nothing is allocated per frame.
//
// Order is paint order: the boughs first, by depth (each depth one batch,
// which Canvas2D inks as one compound path), then the leaves, each laid over
// what is there.

import type { Flora } from './flora';
import type { Season } from './weather';

/** What a mark is drawn from. */
export const Shape = {
  /** the bough master stretched to the mark's length, bowed by its bend, scaled to its width */
  Bough: 0,
  /** the leaf master, scaled by the mark's scale */
  Leaf: 1,
  /** the oak leaf master, scaled by the mark's scale */
  Oak: 2,
} as const;
export type Shape = (typeof Shape)[keyof typeof Shape];

/** How a mark is inked (paint/style.ts says what each looks like). */
export const InkStyle = {
  /** a bough growing from a trunk or the top edge */
  RootBough: 0,
  /** a limb or a twig */
  Bough: 1,
  /** a leaf in the day (or night) ink */
  Leaf: 2,
  /** a leaf in the violet accent */
  AccentLeaf: 3,
} as const;
export type InkStyle = (typeof InkStyle)[keyof typeof InkStyle];

/** Every OAK_EVERY-th leaf (by index) is drawn from the oak master. */
const OAK_EVERY = 5;
/** Leaves that can turn violet do in autumn and spring; in summer and winter only every VIOLET_ALL_YEAR_EVERY-th of them does. */
const VIOLET_ALL_YEAR_EVERY = 9;
/** Winter keeps this share of the leaves (chosen by phase). */
const WINTER_LEAVES_KEPT = 0.16;
/** A leaf's phase picks whether winter keeps it: (phase × this) mod 1, under the share kept. */
const KEEP_PICK = 0.1;
/** The leaf masters are this many units long: a leaf `size` px long is drawn at size / this. */
const LEAF_MASTER_UNITS = 20;
/** A leaf master stays within this many units of its stem in every direction (it is ~24 long): past that it cannot touch the view. */
const LEAF_REACH = 26;
/** Both leaf masters lie within -2..31 units along the leaf and 15 either side of it: a box centred LEAF_BOX_MID along, LEAF_BOX_HALF_LENGTH by LEAF_BOX_HALF_WIDTH. */
const LEAF_BOX_MID = 14.5;
const LEAF_BOX_HALF_LENGTH = 16.5;
const LEAF_BOX_HALF_WIDTH = 15;
/** A bough's outline lies up to 4/3 of its width either side of its centreline... */
const outlineReach = (width: number) => width * 4 / 3;
/** ...and the pen and antialiasing reach this many screen px further. */
const PEN_MARGIN = 2;

/** Does winter keep leaf j (and every other season keeps them all)? */
export function leafShows(flora: Flora, j: number, season: Season): boolean {
  return !((flora.leafPhase[j] * KEEP_PICK) % 1 > (season === 'winter' ? WINTER_LEAVES_KEPT : 1));
}

export class CanopyDrawList {
  /** marks this frame; the first `boughCount` are boughs */
  count = 0;
  boughCount = 0;
  /** changes when the boughs' shapes do (a new layout), so a painter can keep what it built from them */
  generation = 0;
  shape = new Uint8Array(0);
  style = new Uint8Array(0);
  /** marks with the same batch, one after another, are inked together (a bough's depth; leaves are 255, each on its own) */
  batch = new Uint8Array(0);
  /** where the mark's origin is (a bough's foot, a leaf's stem), screen px */
  x = new Float64Array(0);
  y = new Float64Array(0);
  /** how it is turned, radians */
  angle = new Float64Array(0);
  /** leaves: screen px per master unit */
  scale = new Float64Array(0);
  /** boughs: length, sideways bow (a share of the length) and thickness (screen px), see Shape.Bough */
  length = new Float64Array(0);
  bend = new Float64Array(0);
  width = new Float64Array(0);
  /** a box round each mark (x0, y0, x1, y1, screen px), for a painter to skip what misses its tile */
  bounds = new Float64Array(0);

  private flora: Flora | null = null;

  /** Room for every bough and leaf of this flora. */
  private fit(flora: Flora) {
    this.flora = flora;
    this.generation++;
    const n = flora.boughCount + flora.leafCount;
    this.shape = new Uint8Array(n); this.style = new Uint8Array(n); this.batch = new Uint8Array(n);
    this.x = new Float64Array(n); this.y = new Float64Array(n); this.angle = new Float64Array(n); this.scale = new Float64Array(n);
    this.length = new Float64Array(n); this.bend = new Float64Array(n); this.width = new Float64Array(n);
    this.bounds = new Float64Array(n * 4);
  }

  /** Fill the list with this frame's pose: every bough, and every leaf that shows in this season within the W x H view. */
  describe(flora: Flora, season: Season, W: number, H: number) {
    if (flora !== this.flora) this.fit(flora);
    const { baseX, baseY, controlX, controlY, tipX, tipY, byDepth } = flora;
    const bounds = this.bounds;
    let n = 0;
    for (let k = 0; k < byDepth.length; k++, n++) {
      const i = byDepth[k], d = flora.depth[i];
      this.shape[n] = Shape.Bough;
      this.style[n] = d === 0 ? InkStyle.RootBough : InkStyle.Bough;
      this.batch[n] = d;
      this.x[n] = baseX[i]; this.y[n] = baseY[i]; this.angle[n] = flora.angle[i]; this.scale[n] = 1;
      this.length[n] = flora.length[i]; this.bend[n] = flora.bend[i]; this.width[n] = flora.width[i];
      const reach = outlineReach(flora.width[i]) + PEN_MARGIN, b = n * 4;
      bounds[b] = Math.min(baseX[i], controlX[i], tipX[i]) - reach; bounds[b + 1] = Math.min(baseY[i], controlY[i], tipY[i]) - reach;
      bounds[b + 2] = Math.max(baseX[i], controlX[i], tipX[i]) + reach; bounds[b + 3] = Math.max(baseY[i], controlY[i], tipY[i]) + reach;
    }
    this.boughCount = n;
    const colored = season === 'autumn' || season === 'spring';
    for (let j = 0; j < flora.leafCount; j++) {
      if (!leafShows(flora, j, season)) continue;
      const x = flora.leafX[j], y = flora.leafY[j], scale = flora.leafSize[j] / LEAF_MASTER_UNITS, reach = LEAF_REACH * scale;
      if (x < -reach || x > W + reach || y < -reach || y > H + reach) continue;
      this.shape[n] = j % OAK_EVERY === 0 ? Shape.Oak : Shape.Leaf;
      this.style[n] = flora.leafCanBeViolet[j] && (colored || j % VIOLET_ALL_YEAR_EVERY === 0) ? InkStyle.AccentLeaf : InkStyle.Leaf;
      this.batch[n] = 255;
      this.x[n] = x; this.y[n] = y; this.angle[n] = flora.leafAngle[j]; this.scale[n] = scale;
      const b = n * 4;
      bounds[b] = x - reach; bounds[b + 1] = y - reach; bounds[b + 2] = x + reach; bounds[b + 3] = y + reach;
      n++;
    }
    this.count = n;
  }
}

/**
 * Tell `want` where the canopy's ink lands this frame (screen px boxes), so
 * the presenter puts canvases only there: along each bough's centreline, and
 * round each leaf as it lies, rather than every box a diagonal limb spans.
 * With `sway` (radians) each mark is grown by how far a turn that big about
 * its root bough's foot would carry it, to lay out the canvases before the
 * wind has moved it there.
 */
export function canopyReach(flora: Flora, season: Season, want: (x0: number, y0: number, x1: number, y1: number) => void, sway = 0) {
  const { boughCount, baseX, baseY, controlX, controlY, tipX, tipY, rootOf, rootX, rootY } = flora;
  for (let i = 0; i < boughCount; i++) {
    // Marks along the curve, no further apart than they are wide.
    const r = outlineReach(flora.width[i]) + PEN_MARGIN + PEN_MARGIN, footX = rootX[rootOf[i]], footY = rootY[rootOf[i]];
    const steps = Math.ceil(flora.length[i] / (2 * r));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, rest = 1 - t, a = rest * rest, b = 2 * rest * t, c = t * t;
      const x = a * baseX[i] + b * controlX[i] + c * tipX[i], y = a * baseY[i] + b * controlY[i] + c * tipY[i];
      const rr = r + (sway ? sway * Math.hypot(x - footX, y - footY) : 0);
      want(x - rr, y - rr, x + rr, y + rr);
    }
  }
  for (let j = 0; j < flora.leafCount; j++) {
    if (!leafShows(flora, j, season)) continue;
    const x = flora.leafX[j], y = flora.leafY[j], scale = flora.leafSize[j] / LEAF_MASTER_UNITS;
    // The box of the masters, turned as the leaf lies, plus the pen.
    const cos = Math.cos(flora.leafAngle[j]), sin = Math.sin(flora.leafAngle[j]);
    const midX = x + cos * LEAF_BOX_MID * scale, midY = y + sin * LEAF_BOX_MID * scale;
    const halfX = (Math.abs(cos) * LEAF_BOX_HALF_LENGTH + Math.abs(sin) * LEAF_BOX_HALF_WIDTH) * scale + PEN_MARGIN;
    const halfY = (Math.abs(sin) * LEAF_BOX_HALF_LENGTH + Math.abs(cos) * LEAF_BOX_HALF_WIDTH) * scale + PEN_MARGIN;
    const root = rootOf[flora.leafBough[j]];
    const grow = sway ? sway * Math.hypot(midX - rootX[root], midY - rootY[root]) : 0;
    want(midX - halfX - grow, midY - halfY - grow, midX + halfX + grow, midY + halfY + grow);
  }
}
