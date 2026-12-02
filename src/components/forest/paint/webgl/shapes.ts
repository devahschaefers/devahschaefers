// The masters as the shaders take them: each path a list of segments, a
// straight line or a quadratic Bezier, with its two ends and (for a curve)
// its control point. The fragment shaders measure a pixel's distance to them.

import { masters } from '../masters';

/** A segment: start x, y; end x, y; control x, y (a line's midpoint); kind (QUAD or LINE). */
export type Segment = [number, number, number, number, number, number, number];
export const LINE = 0, QUAD = 1;

/** SVG path data (M, L, Q, Z, absolute or relative) as segments. */
export function segments(d: string): Segment[] {
  const tokens = d.match(/[MLQZmlqz]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const out: Segment[] = [];
  let i = 0, x = 0, y = 0, startX = 0, startY = 0, command = 'M';
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) command = tokens[i++];
    const relative = command === command.toLowerCase();
    const C = command.toUpperCase();
    if (C === 'Z') {
      if (x !== startX || y !== startY) out.push([x, y, startX, startY, (x + startX) / 2, (y + startY) / 2, LINE]);
      x = startX; y = startY;
      continue;
    }
    if (C === 'M') { x = num() + (relative ? x : 0); y = num() + (relative ? y : 0); startX = x; startY = y; command = relative ? 'l' : 'L'; continue; }
    if (C === 'L') {
      const nx = num() + (relative ? x : 0), ny = num() + (relative ? y : 0);
      out.push([x, y, nx, ny, (x + nx) / 2, (y + ny) / 2, LINE]); x = nx; y = ny; continue;
    }
    if (C === 'Q') {
      const cx = num() + (relative ? x : 0), cy = num() + (relative ? y : 0), nx = num() + (relative ? x : 0), ny = num() + (relative ? y : 0);
      out.push([x, y, nx, ny, cx, cy, QUAD]); x = nx; y = ny; continue;
    }
    throw new Error(`forest shader: path command ${command}`);
  }
  return out;
}

/** Segments as the uSegmentEnds and uSegmentControls uniforms take them. */
export const segmentEnds = (list: Segment[]) => list.flatMap((s) => [s[0], s[1], s[2], s[3]]);
export const segmentControls = (list: Segment[]) => list.flatMap((s) => [s[4], s[5], s[6], 0]);

/** A leaf master: a paper-filled outline and its veins, with their pen widths and alphas. */
export interface LeafMaster { outline: Segment[]; veins: Segment[]; outlineWidth: number; veinWidth: number; outlineAlpha: number; veinAlpha: number }

/** A leaf master by name: it must be an outline (paper fill, ink pen) then veins (ink pen). */
export function leafMaster(name: string): LeafMaster {
  const [outline, veins] = masters.plants.part(name);
  if (!outline || !veins || outline.fill !== 'paper' || outline.stroke !== 'ink' || veins.fill !== 'none' || veins.stroke !== 'ink') {
    throw new Error(`forest shader: ${name} is not fill+outline, veins`);
  }
  return { outline: segments(outline.d), veins: segments(veins.d), outlineWidth: outline.width, veinWidth: veins.width, outlineAlpha: outline.alpha, veinAlpha: veins.alpha };
}

/** The bough master: its outline and its bark grain. */
export function boughMaster(): { outline: Segment[]; grain: Segment[] } {
  const [outline, grain] = masters.branch.part('branch');
  return { outline: segments(outline.d), grain: segments(grain.d) };
}
