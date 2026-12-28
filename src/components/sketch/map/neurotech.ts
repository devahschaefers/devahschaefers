// SKETCH. The drawings in the EEG post. There is one to a section at most, and it
// lies where the text uses it: beside the title, in a paragraph, or as the mark of
// a point in a list.
import type { Point } from '../../ink/pen';
import { angle, capped, heel, phases } from './pieces';
import { along, beat, circle, during, smooth, straight, sway, type Drawing, type Plate, type PostDrawings, type Turn } from './plate';

const TURN = Math.PI * 2;
/** A drawing beside a title, px. */
const STRIP = 240;

// ── What it is about ───────────────────────────────────────────────────────

/** One electrode goes in through the skull; the other only rests on it. */
const electrodes: Drawing = { wide: 100, high: 86, draw(plate) {
  plate.line('M4 70Q50 16 96 70', [0, 0.3], 'strong').line('M10 78Q50 30 90 78', [0.1, 0.35], 'fine');
  plate.line('M20 84Q24 72 32 76Q34 62 44 68Q50 56 58 67Q68 62 70 75Q78 73 80 84', [0.25, 0.55]);
  plate.shape('M29 14H33V68L31 74L29 68Z', [0.45, 0.65], 'dark').line('M31 14Q30 4 20 4', [0.6, 0.7]).word('in', 38, 22, 0.65);
  plate.shape('M59 44L75 53L73 57L57 48Z', [0.65, 0.8], 'violet').line('M67 48Q72 30 90 28', [0.75, 0.88], 'violet').word('on', 78, 22, 0.85, 'violet');
  plate.gleam('M31 68V14Q30 4 20 4', 0.88, 2.4).gleam('M67 48Q72 30 90 28', 0.88, 3.4, 'light');
} };

// ── Beside the titles ──────────────────────────────────────────────────────

/** An eye blinks, and the signal beside it jumps. */
const blink: Drawing = { wide: STRIP, high: 40, draw(plate) {
  const EYE: Point = [22, 20], EVERY = 5, BLINKS = [0.28, 0.72];
  plate.moving(`scaleY(clamp(0.08, 1.9 + 2 * ${sway(EVERY)}, 1))`, EYE, () => {
    plate.shape('M2 20Q22 0 42 20Q22 40 2 20Z', [0, 0.25]).shape(circle(...EYE, 6.5), [0.15, 0.3], 'dark').dot(24, 18, 1.8, 0.3, 'lit');
  });
  const jump = (t: number) => BLINKS.reduce((sum, at) => sum - 15 * Math.exp(-(((t - at) / 0.02) ** 2)) + 7 * Math.exp(-(((t - at - 0.045) / 0.018) ** 2)), 0);
  const signal = straight(along(76, (t): Point => [54 + 184 * t, 22 + plate.about(3.2) + jump(t)]));
  plate.line(signal, [0.25, 0.95]).gleam(signal, 1, EVERY);
} };

/** The noise goes into a sieve and comes out as a wave. */
const cleaning: Drawing = { wide: STRIP, high: 44, draw(plate) {
  const MIDDLE = 22, MOUTH = 92, NECK = 124, SPOUT = 136;
  const noisy = straight(along(40, (t): Point => [2 + (MOUTH - 2) * t, MIDDLE + plate.about(15) * (0.35 + 0.65 * t)]));
  const clean = smooth(along(30, (t): Point => [SPOUT + (STRIP - 2 - SPOUT) * t, MIDDLE + 10 * Math.sin(t * TURN * 2) * Math.min(1, t * 5)]));
  plate.line(noisy, [0, 0.35]).gleam(noisy, 0.4, 3);
  plate.shape(`M${MOUTH} 2V42L${NECK} 28H${SPOUT}V16H${NECK}Z`, [0.25, 0.5]);
  for (let i = 1; i < 5; i++) plate.line(`M${MOUTH} ${2 + i * 8}L${NECK} ${16 + i * 2.4}`, [0.4, 0.55], 'fine');
  for (let i = 1; i < 5; i++) { const x = MOUTH + i * 6.4, half = 20 - i * 2.8; plate.line(`M${x} ${MIDDLE - half}V${MIDDLE + half}`, [0.4, 0.55], 'fine'); }
  plate.line(clean, [0.55, 1], 'violet').gleam(clean, 1, 3, 'light');
} };

/** The leg's angle swings; what the model says of it does not. */
const flatGuess: Drawing = { wide: STRIP, high: 44, draw(plate) {
  const LONG = 200, SWINGS = 4, stride = (t: number) => 23 - 13 * Math.sin(t * TURN * SWINGS) - 6 * Math.sin(t * TURN * SWINGS * 2 + 0.9);
  const truth = smooth(along(80, (t): Point => [2 + LONG * t, stride(t)])), guess = smooth(along(24, (t): Point => [2 + LONG * t, 23 - 1.6 * Math.sin(t * TURN * SWINGS)]));
  plate.line(truth, [0, 0.55]).gleam(truth, 0.95, 4).line(guess, [0.5, 0.9], 'violet').gleam(guess, 0.95, 4, 'light').word('mean', LONG + 9, 26, 0.88, 'violet');
} };

/** Two people to learn from, then eight. */
const eightPeople: Drawing = { wide: STRIP, high: 36, draw(plate) {
  const COUNT = 8, AT_FIRST = 2;
  for (let i = 0; i < COUNT; i++) plate.moving(`translateY(calc(-2.5px * ${beat(6, i / 14)}))`, [0, 0], () => capped(plate, 14 + i * 29, 20, i < AT_FIRST ? i * 0.08 : 0.3 + i * 0.06, i < AT_FIRST));
} };

/** Eight people walked; for six the heel was heard. */
const footprints: Drawing = { wide: STRIP, high: 40, draw(plate) {
  const COUNT = 8, LOST = [3, 6];
  for (let i = 0; i < COUNT; i++) {
    const left = i % 2 === 0, lost = LOST.includes(i), at = i * 0.1;
    plate.raw(`<g transform="translate(${16 + i * 24} ${left ? 11 : 29}) rotate(${left ? -84 : -96}) scale(0.8)">`);
    // The steps are taken again, one after another.
    plate.moving(lost ? 'none' : `scale(calc(1 + 0.2 * ${beat(5, i / 10)}))`, [0, 2], () => {
      plate.shape('M-6 -7Q0 -9 6 -7Q5 -13 0 -13Q-5 -13 -6 -7Z', [at, at + 0.08], lost ? 'faint' : 'violet').shape('M-5.5 -4Q0 -6 5.5 -4C4.5 1 9 4 7.5 10C6 16.5 -6 16.5 -7 10C-8 4 -4.5 1 -5.5 -4Z', [at + 0.04, at + 0.15], lost ? 'faint' : '');
      if (!lost) for (const dy of [3, 7, 11]) plate.line(`M-4.5 ${dy}h9`, [at + 0.1, at + 0.16], 'fine');
    });
    plate.raw('</g>');
  }
  plate.word('6 of 8', 205, 23, 0.9, 'violet');
} };

// ── In the text ────────────────────────────────────────────────────────────

/** The end of a stride is the start of the next: a hand goes round, and its height and breadth run off as two waves with no jump in them. */
const roundAndRound: Drawing = { wide: 380, high: 72, draw(plate) {
  const X = 34, Y = 36, R = 27, WAVES_FROM = 84, WAVES_LONG = 260, WAVE = 92, A_ROUND = 4;
  plate.shape(circle(X, Y, R), [0, 0.3]);
  for (let i = 0; i < 4; i++) { const a = (i * TURN) / 4, out = (r: number) => `${X + Math.cos(a) * r} ${Y + Math.sin(a) * r}`; plate.line(`M${out(R - 5)}L${out(R + 4)}`, [0.25, 0.35], 'fine'); }
  plate.moving(`rotate(calc(var(--go) * ${-360 / A_ROUND}deg))`, [X, Y], () => plate.line(`M${X} ${Y}h${R}`, [0.3, 0.45], 'violet').dot(X + R, Y, 3.4, 0.42, 'lit')).dot(X, Y, 1.5, 0.3, 'inked');
  plate.line(`M${WAVES_FROM} ${Y}h${WAVES_LONG}`, [0.4, 0.6], 'fine');
  const wave = (start: number) => smooth(along(72, (t): Point => { const x = -WAVE + (WAVES_LONG + WAVE) * t; return [x, Y - R * Math.sin(start - (x / WAVE) * TURN)]; }));
  // A picture of its own, so that the waves are cut off where they start and end.
  plate.raw(`<svg x="${WAVES_FROM}" y="0" width="${WAVES_LONG}" height="72">`);
  plate.moving(`translateX(calc(mod(var(--go), ${A_ROUND}) * ${WAVE / A_ROUND}px))`, [0, 0], () => plate.line(wave(TURN / 4), [0.5, 0.95]).line(wave(0), [0.45, 0.9], 'violet'));
  plate.raw('</svg>');
  // The hand's height is where the wave sets out.
  plate.moving(`translateY(calc(${-R}px * sin(var(--go) * ${360 / A_ROUND}deg)))`, [0, 0], () => plate.dot(WAVES_FROM, Y, 2.6, 0.5, 'lit'));
  plate.word('sin', WAVES_FROM + WAVES_LONG + 10, 29, 0.85, 'violet').word('cos', WAVES_FROM + WAVES_LONG + 10, 49, 0.9);
} };

/** How often it names the right quarter of a stride. */
const accuracy: Drawing = { wide: 16, high: 16, draw(plate) {
  const MIDDLE = 8, R = 6, HIT = 0.728, a = HIT * TURN - TURN / 4;
  plate.line(circle(MIDDLE, MIDDLE, R), [0, 0.3], 'fine').line(`M${MIDDLE} ${MIDDLE - R}A${R} ${R} 0 1 1 ${(MIDDLE + Math.cos(a) * R).toFixed(1)} ${(MIDDLE + Math.sin(a) * R).toFixed(1)}`, [0.3, 1], 'violet thick');
} };

/** The top, for now, and higher ground behind it. Before it stand eight trees: most did well, two lag, one never came up. */
const summit: Drawing = { wide: 300, high: 96, draw(plate) {
  const FOOT = 90, TREES = [46, 50, 26, 48, 4, 52, 30, 47], PEAK = 188;
  plate.line(`M2 ${FOOT + 1}Q90 ${FOOT - 5} ${PEAK + 4} ${FOOT}`, [0, 0.4], 'fine');
  TREES.forEach((high, i) => {
    const x = 16 + i * 21, foot = FOOT - 1 - (i % 2) * 2, at = i * 0.07, half = Math.min(6.5, high * 0.17);
    if (high < 10) { plate.line(`M${x - 3} ${foot}v-5l6 -1v6`, [at, at + 0.2], 'violet'); return; }
    plate.moving(`skewX(calc(3deg * ${sway(4.5, i * 0.07)}))`, [x, foot], () => plate.line(`M${x} ${foot}v${-high * 0.2}`, [at, at + 0.1]).shape(`M${x - half} ${foot - high * 0.18}L${x} ${foot - high * 0.62}L${x + half} ${foot - high * 0.18}Z`, [at + 0.05, at + 0.2]).shape(`M${x - half * 0.75} ${foot - high * 0.48}L${x} ${foot - high}L${x + half * 0.75} ${foot - high * 0.48}Z`, [at + 0.12, at + 0.28]));
  });
  plate.raw(`<g transform="translate(${PEAK} 0)">`);
  plate.line('M44 62L66 34L74 42L84 28L108 60', [0.3, 0.55], 'fine').shape('M1 90L24 60L31 66L46 40L58 58L64 54L88 90Z', [0.2, 0.6]).line('M46 40L43 54L49 60L45 70M24 60L23 69L28 74', [0.5, 0.65], 'fine');
  plate.line('M46 40V10', [0.6, 0.75], 'strong').moving(`skewY(calc(7deg * ${sway(2.4)}))`, [46, 17], () => plate.shape('M46 10L70 17L46 25Z', [0.72, 0.92], 'violet'));
  plate.raw('</g>');
} };

// ── As the marks of a list ─────────────────────────────────────────────────

/** What the model says grows from one stem, a sprout to each point of the list. `STEM_ABOVE`: how far it reaches up to the point before, px. */
const STEM_X = 5, SPROUT: Point = [31, 12], SPROUT_SIZE = 0.8, STEM_ABOVE = 12;
function sprout(sign: (plate: Plate, x: number, y: number, turn: Turn) => unknown, order: number, last = false): Drawing {
  return { wide: 46, high: 'passage', draw(plate) {
    const [x, y] = SPROUT, from = order * 0.15, branch = `M${STEM_X} ${-STEM_ABOVE}C${STEM_X} ${y - 4} ${STEM_X + 3} ${y} ${x - 14 * SPROUT_SIZE} ${y}`;
    if (!last) plate.raw(`<svg y="0" overflow="visible" height="100%"><line class="draws" pathLength="1" style="--from:${from};--long:30" x1="${STEM_X}" y1="${-STEM_ABOVE}" x2="${STEM_X}" y2="100%"/></svg>`);
    plate.line(branch, [from + 0.1, from + 0.35]).gleam(branch, 0.95, 3);
    plate.raw(`<g transform="translate(${x} ${y}) scale(${SPROUT_SIZE})">`); sign(plate, 0, 0, [from + 0.3, from + 0.6]); plate.raw('</g>');
  } };
}

/** The stages of training are stones, each laid on the ones before. The first is frozen while the second is laid. */
const STONES = [{ x: 24, half: 22 }, { x: 25, half: 16 }, { x: 23, half: 11 }], STONE_HIGH = 16;
function stones(count: number, violet: (i: number) => boolean): Drawing {
  const high = count * STONE_HIGH + 4;
  return { wide: 48, high, draw(plate) {
    STONES.slice(0, count).forEach(({ x, half }, i) => {
      const foot = high - 2 - i * STONE_HIGH, top = foot - STONE_HIGH + 1, last = i === count - 1, start = last ? 0.35 : i * 0.12, cls = violet(i) ? 'violet' : '';
      plate.moving(last ? `translateY(calc(-9px * (1 - ${during([0.6, 0.8])}))) rotate(calc(2deg * ${sway(3.4)}))` : 'none', [x, foot], () => {
        plate.shape(`M${x - half} ${foot - 5}Q${x - half + 1} ${top} ${x - half * 0.3} ${top}Q${x + half * 0.9} ${top - 1} ${x + half} ${foot - 7}Q${x + half - 1} ${foot} ${x} ${foot}Q${x - half} ${foot} ${x - half} ${foot - 5}Z`, [start, start + 0.22], cls);
        if (last) plate.word(String(count), x, foot - 4, start + 0.2, `middle ${cls}`);
      });
    });
  } };
}

export const NEUROTECH: PostDrawings = {
  headings: { 'eeg-data-is-not-fun': blink, 'cleaning-up-the-signal': cleaning, 'getting-a-baseline': flatGuess, 'the-dataset-problem': eightPeople, 'where-it-landed': footprints },
  headingsPlace: 'title',
  passages: [
    { says: 'relies on invasive, intracranial electrodes', place: 'wrapped', drawing: electrodes },
    { says: 'Phase is circular', place: 'below', drawing: roundAndRound },
    { says: 'binary heel-strike output', place: 'mark', drawing: sprout(heel, 0) }, { says: '4-class gait-phase prediction', place: 'mark', drawing: sprout(phases, 1) }, { says: 'predicted joint angle', place: 'mark', drawing: sprout(angle, 2, true) },
    { says: 'Train the TCN on heel-strike detection', place: 'mark', drawing: stones(1, () => true) }, { says: 'Freeze the TCN', place: 'mark', drawing: stones(2, (i) => i === 1) }, { says: 'Unfreeze everything', place: 'mark', drawing: stones(3, () => true) },
    { says: '72.8% mean accuracy', place: { after: '72.8% mean accuracy</strong>' }, drawing: accuracy },
    { says: 'The main lesson was', place: 'below', drawing: summit },
  ],
};
