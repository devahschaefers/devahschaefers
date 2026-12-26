// SKETCH. One nerve cell in flat ink: a plump body with hollows between its arms,
// and a nucleus. It has an arm only where a strand joins it (map/network.ts).
//
// Units: CSS px in margin coordinates, y down; radians, 0 = right, PI/2 = down.

import { clamp, mulberry32, TAU } from '../../forest/world/math';
import type { Point } from '../../ink/pen';

export interface NeuronGeometry {
  x: number;
  y: number;
  /** The heights of its highest and lowest points. */
  yTop: number;
  yFoot: number;
  /** The closed outline of the body, arms included. */
  somaPath: string;
  nucleus: { x: number; y: number; haloR: number; coreR: number };
}

/** The body's radius at scale 1, px. */
const BODY_R = 11.5;
/** How far an arm reaches from the middle, in body radii. A strand takes over from there. */
const ARM_REACH = 1.75;
/** Half the width of an arm at its tip, px: about the pen's, so arm and strand read as one line. */
const ARM_TIP_HALF = 0.25;
/** How far to either side of an arm the body starts to rise into it, rad. */
const SHOULDER = 0.28;
/** How deep the hollow between two arms goes, in body radii, before the width of the gap is counted. */
const HOLLOW = 0.88;

const tenth = (n: number) => `${Math.round(n * 10) / 10}`;
const place = ([x, y]: Point) => `${tenth(x)} ${tenth(y)}`;

/** Where the arm at `angle` ends and its strand begins. */
export function armTip(x: number, y: number, scale: number, angle: number): Point {
  const reach = BODY_R * scale * ARM_REACH;
  return [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach];
}

export function buildNeuron(x: number, y: number, scale: number, armAngles: readonly number[], seed: number): NeuronGeometry {
  const rng = mulberry32(seed), radius = BODY_R * scale;
  const angles = armAngles.map((a) => (a + TAU) % TAU).sort((a, b) => a - b);
  const around = (angle: number, far: number, aside = 0): Point => [
    x + Math.cos(angle) * far - Math.sin(angle) * aside,
    y + Math.sin(angle) * far + Math.cos(angle) * aside,
  ];
  const reach = radius * ARM_REACH;
  let somaPath = `M${place(around(angles[0], reach, -ARM_TIP_HALF))}`;
  angles.forEach((angle, i) => {
    const next = angles[(i + 1) % angles.length], gap = (next - angle + TAU) % TAU || TAU;
    somaPath += `L${place(around(angle, reach, ARM_TIP_HALF))}`;
    // Down the arm into the hollow, round its floor, and up the next arm.
    const middle = angle + gap / 2, shoulder = Math.min(SHOULDER, gap * 0.28);
    const floor = radius * HOLLOW * clamp(0.86 + gap * 0.1, 0.88, 1.04) * (0.96 + rng() * 0.08);
    const along = radius * clamp(gap * 0.22, 0.18, 0.7);
    somaPath += `C${place(around(angle + shoulder, radius * 1.02))} ${place(around(middle, floor, -along))} ${place(around(middle, floor))}`;
    somaPath += `C${place(around(middle, floor, along))} ${place(around(next - shoulder, radius * 1.02))} ${place(around(next, reach, -ARM_TIP_HALF))}`;
  });
  const tips = angles.map((angle) => armTip(x, y, scale, angle)[1]);
  return {
    x, y, somaPath: `${somaPath}Z`,
    yTop: Math.min(y - radius, ...tips),
    yFoot: Math.max(y + radius, ...tips),
    nucleus: { x, y, haloR: radius * 0.42, coreR: radius * 0.2 },
  };
}
