// SKETCH. The EEG post's trail is a nerve: an axon in its sheath, with a branch
// to every drawing. A signal shoots down it to the drawing the reader has got
// to, jumps the gap at the end of each branch on its way, and sets that drawing
// off. After that a small one comes by every so often, for as long as they read.
//
// Units: CSS px in the margin, y down.
import { lineOf, type Trail } from './trail';

/** How fast the signal shoots, px a second, and by how much more for each px it still has to go. It draws back this fast. */
const SHOOTS = 520, FURTHER = 4.5, DRAWS_BACK = 900;
/** The small ones: how fast, px a second, and how long from one to the next, s. */
const PASSES = 430, EVERY = 2.4;
/** The light of a signal: its bright head and the glow it trails, px long. */
const HEAD = 13, TRAILS = 64;
/** The sheath is in sleeves this long with bare axon in between, px, and stands this far off the axon. */
const SLEEVE = 34, BARE = 9, SHEATH = 3.3;
/** A branch leaves the axon this far above the knob at its end, and the knob this far short of the drawing's edge. */
const DROP = 11, CLEFT = 9;
const KNOB = 2.7;
/** It comes out of the picture at the trail's head, this far above it, px. */
const ROOT = 13;
/** What jumps the gap: so many specks, how long it takes them, ms. */
const SPECKS = [-5, -1.5, 2, 5.5], JUMP = 520;
const SVG = 'http://www.w3.org/2000/svg';

/** The end of a branch, by a drawing. `edge`: the side of the drawing that is towards the nerve. */
export interface Ending { y: number; edge: number }
interface Synapse extends Ending { knob: SVGElement; specks: SVGElement[]; way: number }

const add = (to: Element, name: string, cls: string, attributes: Record<string, string | number> = {}) => { const mark = document.createElementNS(SVG, name); mark.setAttribute('class', cls); for (const [key, value] of Object.entries(attributes)) mark.setAttribute(key, String(value)); to.append(mark); return mark; };
const at1 = (n: number) => n.toFixed(1);

/** One sleeve of the sheath round the axon from y to y. */
function sleeve({ at }: Trail, from: number, to: number): string {
  // Its ends are round: narrow, and full a little further on.
  const ROUND = 3, STEPS = 5, left: string[] = [], right: string[] = [];
  const heights = [from, ...Array.from({ length: STEPS + 1 }, (_, i) => from + ROUND + ((to - from - 2 * ROUND) * i) / STEPS), to];
  for (const y of heights) {
    const x = at(y), slope = (at(y + 1) - at(y - 1)) / 2, long = Math.hypot(1, slope), wide = y === from || y === to ? SHEATH * 0.45 : SHEATH;
    left.push(`${at1(x - wide / long)} ${at1(y + (wide * slope) / long)}`); right.unshift(`${at1(x + wide / long)} ${at1(y - (wide * slope) / long)}`);
  }
  return `M${left.join('L')}L${right.join('L')}Z`;
}

export interface Nerve {
  /** How far down the signal has got. */
  reached: () => number;
  /** `goal`: how far it should be; `top`: the window's upper edge; both px down the nerve. `quiet`: whether nobody is at the drawing of this ending. */
  step: (dt: number, goal: number, top: number, quiet: (ending: number) => boolean) => void;
}

/** Draws the nerve into `art`. `foot`: the knobs at its lower end. `still`: all is lit, and nothing runs. `lit`: how far it was before the page was laid out anew. */
export function growNerve(art: SVGSVGElement, trail: Trail, endings: readonly Ending[], foot: readonly Element[], still: boolean, lit = 0): Nerve {
  const branch = ({ y, edge }: Ending) => { const top = y - DROP, x = trail.at(top), way = Math.sign(edge - x), end = edge - way * (CLEFT + KNOB); return { way, end, d: `M${at1(x)} ${at1(top)}C${at1(x)} ${at1(y - 3)} ${at1(end - way * 7)} ${at1(y)} ${at1(end - way * KNOB)} ${at1(y)}` }; };
  add(art, 'path', 'axon', { d: lineOf(trail, 0, trail.long) });
  add(art, 'path', 'lit-axon', { d: `M${at1(trail.at(0))} ${-ROOT}V0` });
  // The sleeves end short of every branch.
  const stops = [0, ...endings.map(({ y }) => y - DROP), trail.long];
  let sheath = '';
  stops.slice(1).forEach((to, i) => { const from = stops[i], count = Math.max(1, Math.round((to - from) / (SLEEVE + BARE))), each = (to - from) / count; for (let n = 0; n < count; n++) sheath += sleeve(trail, from + each * n + BARE / 2, from + each * (n + 1) - BARE / 2); });
  add(art, 'path', 'sheath', { d: sheath });
  // The lit part is one line, shown as far as the signal has got.
  const PIECE = 480, pieces: { from: number; to: number; line: SVGElement; shown: number }[] = [];
  for (let from = 0; from < trail.long; from += PIECE) pieces.push({ from, to: Math.min(trail.long, from + PIECE), line: add(art, 'path', 'lit-axon'), shown: from });
  const synapses = endings.map((ending): Synapse => {
    const { way, end, d } = branch(ending); add(art, 'path', 'axon branch', { d });
    return { ...ending, way, knob: add(art, 'circle', 'knob', { cx: at1(end), cy: at1(ending.y), r: KNOB }), specks: SPECKS.map((dy) => add(art, 'circle', 'speck', { cx: at1(end + way * KNOB), cy: at1(ending.y + dy * 0.4), r: 0.9 })) };
  });
  const glow = add(art, 'path', 'glow'), head = add(art, 'path', 'head'), halo = add(art, 'circle', 'halo', { r: 6 });

  let reached = still ? trail.long : Math.min(lit, trail.long), small = NaN, wait = EVERY;

  function light() {
    for (const piece of pieces) { const shown = Math.min(piece.to, Math.max(piece.from, reached)); if (shown === piece.shown) continue; piece.shown = shown; piece.line.setAttribute('d', shown > piece.from ? lineOf(trail, piece.from, shown) : ''); }
  }
  function flash(marks: readonly Element[]) { for (const mark of marks) mark.animate([{ transform: 'scale(1)' }, { transform: 'scale(2)', offset: 0.2 }, { transform: 'scale(1)' }], { duration: JUMP }); }
  /** The signal gets to the end of a branch and across. */
  function fire({ knob, specks, way }: Synapse) {
    flash([knob]);
    specks.forEach((speck, i) => speck.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${way * (CLEFT + 3)}px, ${SPECKS[i] * 0.7}px)`, opacity: 1, offset: 0.75 }, { transform: `translate(${way * (CLEFT + 5)}px, ${SPECKS[i] * 0.8}px)`, opacity: 0 }], { duration: JUMP, delay: i * 35, easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)' }));
  }
  function passed(from: number, to: number, quiet: (ending: number) => boolean) {
    synapses.forEach((synapse, i) => { const y = synapse.y - DROP; if (from < y && y <= to && !quiet(i)) fire(synapse); });
    if (from < trail.long && to >= trail.long) flash(foot);
  }
  /** The light with its head at y; none if there is no y. It dies away over its own length at the end. */
  function shine(y: number, end: number) {
    const from = Math.max(0, Math.min(end, y - TRAILS)), to = Math.min(end, y), bright = Math.max(0, Math.min(end, y - HEAD));
    const on = to > from;
    glow.setAttribute('d', on ? lineOf(trail, from, to) : ''); head.setAttribute('d', on && to > bright ? lineOf(trail, bright, to) : '');
    halo.setAttribute('visibility', on && y <= end ? 'visible' : 'hidden'); if (on) { halo.setAttribute('cx', at1(trail.at(to))); halo.setAttribute('cy', at1(to)); }
  }

  light(); shine(NaN, 0);
  return {
    reached: () => reached,
    step(dt, goal, top, quiet) {
      if (still) return;
      if (goal > reached) {
        const before = reached;
        reached = Math.min(goal, reached + (SHOOTS + (goal - reached) * FURTHER) * dt);
        // It runs on past the end by its own length, so that its light goes out there.
        small = reached; wait = EVERY;
        light(); passed(before, reached, quiet); shine(small, reached);
        return;
      }
      if (goal < reached) { reached = Math.max(goal, reached - (DRAWS_BACK + (reached - goal) * FURTHER) * dt); small = NaN; light(); shine(NaN, 0); return; }
      if (Number.isNaN(small)) { wait -= dt; if (wait > 0) return; small = Math.max(0, top - TRAILS); wait = EVERY; }
      const before = small;
      small += PASSES * dt;
      passed(before, Math.min(small, reached), quiet); shine(small, reached);
      if (small > reached + TRAILS) small = NaN;
    },
  };
}
