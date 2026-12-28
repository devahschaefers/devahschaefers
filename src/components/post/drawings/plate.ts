// What the drawings in a post are drawn on. Every mark has its
// turn, a share of the drawing's time: `--p` goes from 0 to 1 when the reader
// gets to it (../reading.ts), and the marks draw themselves in one after another
// (post-drawing.css); it goes back to 0 when they leave. `--go` counts the seconds it has
// been there, for what keeps moving: every drawing has something that does.
// Without the script all is there, and still.
//
// Units: CSS px, y down.
import { mulberry32 } from '../../forest/world/math';
import type { Point } from '../../ink/pen';
import { curveThrough } from '../../work/trunk';
import { DRAWS_IN } from './clock';

/** When a mark starts and ends, in shares of the drawing's time. */
export type Turn = readonly [from: number, to: number];
/** `high`: 'passage' for as high as the passage it is in; then a percentage in it is one of that. */
export interface Drawing { wide: number; high: number | 'passage'; draw: (plate: Plate) => void }
/**
 * Where a drawing lies: beside the title of a section; in a corner of a paragraph, with the words running round
 * it; below a paragraph; in place of the mark of a point in a list; or in the line itself, after these words.
 */
export type Place = 'title' | 'wrapped' | 'below' | 'mark' | { after: string };
/** A drawing at a passage: one of the paragraphs or points of a list, the one that has the words `says`. `beside`: a wrapped one starts at the line with these words, and not at the first. */
export interface AtPassage { says: string; beside?: string; place: Exclude<Place, 'title'>; drawing: Drawing }
/**
 * `headings`: the ones beside a title, by its id. Such a drawing must make sense to a reader who has only got as
 * far as that title; what needs more goes to the passage that tells it.
 */
export interface PostDrawings { headings: Record<string, Drawing>; passages: AtPassage[] }

const num = (n: number) => `${Math.round(n * 10) / 10}`;
export const straight = (points: readonly Point[], closed = false) => `M${points.map(([x, y]) => `${num(x)} ${num(y)}`).join('L')}${closed ? 'Z' : ''}`;
export const smooth = (points: readonly Point[]) => curveThrough(points);
export const circle = (x: number, y: number, r: number) => `M${num(x)} ${num(y - r)}a${r} ${r} 0 1 1 -0.01 0Z`;
/** `count` + 1 points from t = 0 to 1. */
export const along = (count: number, at: (t: number) => Point): Point[] => Array.from({ length: count + 1 }, (_, i) => at(i / count));

export class Plate {
  private out = '';
  private readonly rng: () => number;
  constructor(seed: number) { this.rng = mulberry32(seed); }

  /** A number within `amount` of 0. */
  about(amount: number) { return (this.rng() - 0.5) * 2 * amount; }
  raw(svg: string) { this.out += svg; return this; }
  /** A line that is drawn from its start to its end. */
  line(d: string, [from, to]: Turn, cls = '') { return this.raw(`<path class="draws ${cls}" pathLength="1" style="--from:${from};--long:${num((to - from) * 100)}" d="${d}"/>`); }
  /** The same round a flat piece, which is filled as its outline closes. */
  shape(d: string, turn: Turn, cls = '') { return this.line(d, turn, `filled ${cls}`); }
  /** A gleam that runs along a line over and over, from share `after` of the drawing's time on. `every`: seconds from one to the next. */
  gleam(d: string, after: number, every = 3, cls = '') { return this.raw(`<path class="gleam ${cls}" pathLength="1" style="--from:${after};--start:${num(after * DRAWS_IN)};--every:${every}" d="${d}"/>`); }
  /** Something small that is there all at once. */
  dot(x: number, y: number, r: number, at: number, cls = '') { return this.raw(`<circle class="comes ${cls}" style="--from:${at}" cx="${num(x)}" cy="${num(y)}" r="${r}"/>`); }
  word(text: string, x: number, y: number, at: number, cls = '') { return this.raw(`<text class="comes ${cls}" style="--from:${at}" x="${num(x)}" y="${num(y)}">${text}</text>`); }
  /** What is drawn in `draw` moves together: `transform` is CSS and may use --p and --go. */
  moving(transform: string, [x, y]: Point, draw: () => void) { this.raw(`<g style="transform-origin:${num(x)}px ${num(y)}px;transform:${transform}">`); draw(); return this.raw('</g>'); }
  svg() { return this.out; }
}
/** To and fro between -1 and 1 for a `moving` transform, starting at 0. `every`: seconds to get back; `late`: how far behind, in shares of that. */
export const sway = (every: number, late = 0) => `sin(var(--go) * ${num((360 / every))}deg - ${num(late * 360)}deg)`;
/** 0, and for a moment 1, once `every` so many seconds. */
export const beat = (every: number, late = 0) => `clamp(0, ${sway(every, late)} * 4 - 3, 1)`;
/** --p's way through a turn, 0 to 1, for a `moving` transform. */
export const during = ([from, to]: Turn) => `clamp(0, (var(--p) - ${from}) / ${num((to - from) * 100)} * 100, 1)`;
