// SKETCH. What several of the drawings beside the sections have in them.
import type { Point } from '../../ink/pen';
import { along, beat, circle, straight, sway, type Plate, type Turn } from './plate';

/** A head in profile about x, y: 24 px high, facing right. */
const outline = (x: number, y: number) => `M${x - 5} ${y + 13}L${x - 4.5} ${y + 7}C${x - 13} ${y + 1} ${x - 10} ${y - 13} ${x} ${y - 13}C${x + 8} ${y - 13} ${x + 9} ${y - 5} ${x + 8.5} ${y - 2}L${x + 11} ${y + 3}L${x + 8.5} ${y + 4}L${x + 8} ${y + 8.5}L${x + 3} ${y + 8}L${x + 3.5} ${y + 13}Z`;
/** Somebody in an electrode cap. */
export function capped(plate: Plate, x: number, y: number, start: number, violet = false) {
  const cls = violet ? 'violet' : '';
  plate.shape(outline(x, y), [start, start + 0.2], cls).line(`M${x - 9.5} ${y - 1}Q${x} ${y - 7} ${x + 8.5} ${y - 5}`, [start + 0.1, start + 0.22], cls);
  for (const [dx, dy] of [[-6, -6], [-1, -10], [4, -9]]) plate.dot(x + dx, y + dy, 1.1, start + 0.2, violet ? 'lit' : 'inked');
}
/** A noisy line from x to x + wide about y. */
export const trace = (plate: Plate, x: number, y: number, wide: number, high: number, count = 24) => straight(along(count, (t): Point => [x + wide * t, y + plate.about(high)]));
/** The three things the EEG model says, as signs in a round. */
export function heel(plate: Plate, x: number, y: number, [from, to]: Turn) { const half = (from + to) / 2; return plate.shape(circle(x, y, 14), [from, half]).line(`M${x - 4} ${y - 10}L${x - 3} ${y}Q${x - 8} ${y + 4} ${x - 7} ${y + 7}H${x + 6}Q${x + 9} ${y + 3} ${x + 3} ${y + 2}L${x + 2} ${y - 10}`, [half, to]).dot(x - 5.5, y + 7, 1.7, to, 'lit'); }
export function angle(plate: Plate, x: number, y: number, [from, to]: Turn) { const half = (from + to) / 2; return plate.shape(circle(x, y, 14), [from, half]).line(`M${x - 7} ${y + 8}H${x + 9}`, [half, to]).moving(`rotate(calc(9deg * ${sway(4)}))`, [x - 7, y + 8], () => plate.line(`M${x - 7} ${y + 8}L${x + 4} ${y - 7}`, [half, to])).line(`M${x + 1} ${y + 8}A8 8 0 0 0 ${x - 2.3} ${y + 1.5}`, [to - 0.04, to + 0.04], 'violet'); }
export function phases(plate: Plate, x: number, y: number, [from, to]: Turn) { const half = (from + to) / 2; return plate.shape(circle(x, y, 14), [from, half]).line(`M${x} ${y - 14}V${y + 14}M${x - 14} ${y}H${x + 14}`, [half, to], 'fine').line(`M${x} ${y}V${y - 14}A14 14 0 0 1 ${x + 14} ${y}Z`, [half, to], 'violet'); }
/** A cross or a tick that is made again a little harder now and then. */
export const pressed = (plate: Plate, at: Point, every: number, late: number, draw: () => void) => plate.moving(`scale(calc(1 + 0.3 * ${beat(every, late)}))`, at, draw);
/** An arrow with its point at the end of a straight line. */
export function arrow(plate: Plate, [ax, ay]: Point, [bx, by]: Point, [from, to]: Turn, cls = '') {
  const a = Math.atan2(by - ay, bx - ax), barb = (off: number): Point => [bx - Math.cos(a + off) * 5, by - Math.sin(a + off) * 5];
  return plate.line(straight([[ax, ay], [bx, by]]), [from, to], cls).line(straight([barb(0.6), [bx, by], barb(-0.6)]), [to - 0.02, to + 0.05], cls);
}

/** A sheet of paper with a turned corner, and lines of writing from `top` down. */
export function sheet(plate: Plate, x: number, y: number, wide: number, high: number, turn: Turn, cls = '') {
  const FOLD = Math.min(9, wide * 0.22);
  return plate.shape(straight([[x, y], [x + wide - FOLD, y], [x + wide, y + FOLD], [x + wide, y + high], [x, y + high]], true), turn, cls).line(`M${x + wide - FOLD} ${y}V${y + FOLD}H${x + wide}`, [turn[1] - 0.03, turn[1] + 0.03], `fine ${cls}`);
}
export const bullet = (plate: Plate, x: number, y: number, long: number, turn: Turn, cls = '') => plate.dot(x, y, 1.2, turn[0], cls.includes('violet') ? 'lit' : 'inked').line(`M${x + 5} ${y}h${long}`, turn, cls);
export const tick = (plate: Plate, x: number, y: number, turn: Turn) => plate.line(`M${x} ${y}l3 4l6 -9`, turn, 'violet strong');
export const cross = (plate: Plate, x: number, y: number, turn: Turn, cls = 'violet strong') => plate.line(`M${x - 4} ${y - 4}l8 8M${x + 4} ${y - 4}l-8 8`, turn, cls);
