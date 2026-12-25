// SKETCH. The trunk of the Work tree from close by, filling the window.
// Units: CSS px; x from its centre line, y down from the top of the page.
import type { WorkPlan } from '../work/plan';
import { knot, trunkWood } from '../work/trunk';

const path = (cls: string, d: string) => `<path class="${cls}" d="${d}"/>`;

export const BARK = { half: 460, up: 200, down: 5200 } as const;
/** The trunk filling the window: deep furrows close together, and less shade than a trunk seen whole. */
export function nearTrunk(): string {
  const plan: WorkPlan = { kind: 'wide', years: [], pieces: [], footY: BARK.up + BARK.down, height: BARK.up + BARK.down, footHalf: 446, topHalf: 420 };
  const view = { scale: 1, originX: 0, originY: -BARK.up, above: 0 };
  const furrows = trunkWood(plan, { ...view, grain: 8 }), shade = trunkWood(plan, { ...view, grain: 26 });
  return path('wood', furrows.outline) + path('shade', shade.hatch) + path('grain', furrows.grain) + path('knot', knot(-350, 720, 30));
}
