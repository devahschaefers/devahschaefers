// SKETCH. Beside the sections of the EEG post, by their headings' ids.
import type { Point } from '../../ink/pen';
import { along, circle, during, smooth, straight, type Drawing, type Plate } from './plate';

const TAU = Math.PI * 2;

/** An eye blinks, and every channel under it jumps. */
const noise: Drawing = { high: 122, draw(plate) {
  plate.moving('scaleY(clamp(0.08, 1.7 + 2 * sin(var(--go) * 1rad), 1))', [50, 20], () => {
    plate.shape('M26 20Q50 -2 74 20Q50 42 26 20Z', [0, 0.25]).shape(circle(50, 20, 8), [0.15, 0.3], 'dark').dot(52, 18, 2, 0.3, 'lit');
  });
  for (const [x, y, dx, dy] of [[30, 8, -4, -6], [42, 2, -2, -6], [58, 2, 2, -6], [70, 8, 4, -6]]) plate.line(`M${x} ${y}l${dx} ${dy}`, [0.2, 0.3], 'fine');
  const CHANNELS = 5, BLINK = 0.6;
  for (let i = 0; i < CHANNELS; i++) {
    const y = 56 + i * 15, turn: [number, number] = [0.25 + i * 0.08, 0.68 + i * 0.08];
    const wave = along(46, (t): Point => [4 + 92 * t, y + plate.about(3.6) - 15 * Math.exp(-(((t - BLINK) / 0.035) ** 2)) + 7 * Math.exp(-(((t - BLINK - 0.09) / 0.03) ** 2))]);
    plate.line(straight(wave), turn, i === 2 ? 'violet' : '');
  }
} };

/** The noise goes into a sieve and comes out as a wave. */
const cleaning: Drawing = { high: 146, draw(plate) {
  plate.line(straight(along(34, (t): Point => [50 + plate.about(17) * (0.4 + 0.6 * t), 2 + 48 * t])), [0, 0.35]);
  plate.shape('M14 50H86L60 80V92H40V80Z', [0.25, 0.5]);
  for (let i = 0; i < 6; i++) plate.line(`M${22 + i * 10} 50L${40 + i * 4} 78`, [0.4, 0.55], 'fine').line(`M${19 + i * 4.4} ${55 + i * 4.6}H${81 - i * 4.4}`, [0.4, 0.55], 'fine');
  plate.line(smooth(along(22, (t): Point => [50 + 13 * Math.sin(t * TAU * 1.75) * Math.min(1, t * 5), 92 + 52 * t])), [0.55, 1], 'violet');
} };

/** The leg's angle swings; what the model says of it does not. */
const baseline: Drawing = { high: 104, draw(plate) {
  plate.line('M10 4V88H97', [0, 0.2]).line('M7 9L10 4L13 9M92 85L97 88L92 91', [0.15, 0.22], 'fine');
  const stride = (t: number) => 46 - 24 * Math.sin(t * TAU * 2.5) - 11 * Math.sin(t * TAU * 5 + 0.9);
  plate.line(smooth(along(40, (t): Point => [14 + 80 * t, stride(t)])), [0.2, 0.65]);
  plate.line(smooth(along(12, (t): Point => [14 + 80 * t, 46 - 2 * Math.sin(t * TAU * 2.5)])), [0.6, 0.95], 'violet').word('mean', 73, 101, 0.95, 'violet').word('angle', 12, 101, 0.5);
} };

const HEAD = (x: number, y: number) => `M${x - 5} ${y + 13}L${x - 4.5} ${y + 7}C${x - 13} ${y + 1} ${x - 10} ${y - 13} ${x} ${y - 13}C${x + 8} ${y - 13} ${x + 9} ${y - 5} ${x + 8.5} ${y - 2}L${x + 11} ${y + 3}L${x + 8.5} ${y + 4}L${x + 8} ${y + 8.5}L${x + 3} ${y + 8}L${x + 3.5} ${y + 13}Z`;
/** Two people to learn from, then eight. */
const dataset: Drawing = { high: 124, draw(plate) {
  for (let i = 0; i < 8; i++) {
    const x = 27 + (i % 2) * 46 + (Math.floor(i / 2) % 2 ? -8 : 8), y = 16 + Math.floor(i / 2) * 31, few = i < 2, start = few ? i * 0.1 : 0.32 + (i - 2) * 0.09, cls = few ? 'violet' : '';
    plate.shape(HEAD(x, y), [start, start + 0.2], cls).line(`M${x - 9.5} ${y - 1}Q${x} ${y - 7} ${x + 8.5} ${y - 5}`, [start + 0.1, start + 0.22], cls);
    for (const [dx, dy] of [[-6, -6], [-1, -10], [4, -9]]) plate.dot(x + dx, y + dy, 1.1, start + 0.2, few ? 'lit' : 'inked');
  }
} };

/** Three teams, three ways to go. The best of them is violet; the one that learned its lessons by heart hangs crooked. */
const tried: Drawing = { high: 138, draw(plate) {
  plate.shape('M47 136V6L50 2L53 6V136Z', [0, 0.25]).line('M28 137Q50 131 74 137', [0.15, 0.3]);
  const ARMS = [{ text: 'autoenc', y: 24, way: 1, turned: 0 }, { text: 'ResNet', y: 55, way: -1, turned: -11 }, { text: 'CNN', y: 86, way: 1, turned: 0 }];
  ARMS.forEach(({ text, y, way, turned }, i) => {
    const at = 0.25 + i * 0.22, near = 50 - way * 19, far = 50 + way * 36, turn = [at + 0.15, at + 0.3] as const;
    plate.moving(`rotate(calc(${turned}deg * ${during(turn)}))`, [50, y], () => {
      plate.shape(straight([[near, y - 9], [far, y - 9.5], [far + way * 9, y], [far, y + 9], [near, y + 9.5]], true), [at, at + 0.18], i === 0 ? 'violet' : '');
      plate.word(text, 50 + way * 10, y + 3.2, at + 0.16, `middle${i === 0 ? ' violet' : ''}`).dot(50, y - 6, 1, at + 0.16, 'inked');
    });
  });
} };

/** The end of a stride is the start of the next: round a circle, and the wave that makes. */
const phase: Drawing = { high: 122, draw(plate) {
  const X = 50, Y = 36, R = 29;
  plate.shape(circle(X, Y, R), [0, 0.35]);
  for (let i = 0; i < 4; i++) { const a = (i * TAU) / 4, out = (r: number) => `${X + Math.cos(a) * r} ${Y + Math.sin(a) * r}`; plate.line(`M${out(R - 5)}L${out(R + 4)}`, [0.3, 0.42], 'fine'); }
  plate.moving('rotate(calc(var(--go) * 0.8rad))', [X, Y], () => plate.line(`M${X} ${Y}V${Y - R}`, [0.35, 0.5], 'violet').dot(X, Y - R, 3.6, 0.48, 'lit')).dot(X, Y, 1.5, 0.35, 'inked');
  const wave = (start: number) => smooth(along(26, (t): Point => [6 + 88 * t, 96 - 14 * Math.sin(t * TAU * 1.5 + start)]));
  plate.line('M4 96H97', [0.45, 0.55], 'fine').line(wave(0), [0.5, 0.95], 'violet').line(wave(TAU / 4), [0.55, 1]).word('sin', 6, 121, 0.9, 'violet').word('cos', 78, 121, 0.95);
} };

/** One tree: the channels are its roots, and it bears a heel, a phase and an angle. */
const finalModel: Drawing = { high: 156, draw(plate) {
  for (let i = 0; i < 9; i++) { const x = 10 + i * 10; plate.line(`M${x} 154Q${x + (50 - x) * 0.25} 134 ${50 + (x - 50) * 0.09} 118`, [i * 0.02, 0.25 + i * 0.02], 'fine'); }
  plate.shape('M44 120Q47 104 45.5 88Q40 70 20 52L23 49.500Q42 62 48.5 76L48.5 38H51.500L51.5 76Q58 62 77 49.500L80 52Q60 70 54.5 88Q53 104 56 120Z', [0.2, 0.6], 'dark');
  plate.word('TCN', 60, 104, 0.45);
  // Heel.
  plate.shape(circle(16, 38, 14), [0.5, 0.68]).line('M12 28L13 38Q8 42 9 45H22Q25 41 19 40L18 28', [0.62, 0.8]).dot(10.5, 45, 1.7, 0.8, 'lit');
  // Phase, in its four parts.
  plate.shape(circle(50, 22, 14), [0.56, 0.74]).line('M50 8V36M36 22H64', [0.68, 0.82], 'fine').line('M50 22L50 8A14 14 0 0 1 64 22Z', [0.7, 0.85], 'violet');
  // Angle.
  plate.shape(circle(84, 38, 14), [0.62, 0.8]).line('M77 46H93M77 46L88 31', [0.74, 0.88]).line('M85 46A8 8 0 0 0 81.7 39.5', [0.84, 0.92], 'violet');
  // Phase is told to the angle.
  plate.line('M65 20Q76 16 81 22M77.5 21.500L81 22L81.5 18', [0.88, 1], 'violet');
} };

/** Three stages, each laid on the one before. */
const stages: Drawing = { high: 96, draw(plate) {
  const STONES = [{ y: 78, half: 38, deep: 12 }, { y: 54, half: 27, deep: 11 }, { y: 32, half: 17, deep: 10 }];
  plate.line('M4 91Q50 86 97 91', [0, 0.15]);
  STONES.forEach(({ y, half, deep }, i) => {
    const at = 0.1 + i * 0.28, x = 50 + [0, 3, -2][i];
    plate.moving(`translateY(calc(-16px * (1 - ${during([at + 0.12, at + 0.3])})))`, [50, y], () => {
      plate.shape(`M${x - half} ${y + 3}Q${x - half + 2} ${y - deep} ${x - half * 0.3} ${y - deep}Q${x + half * 0.9} ${y - deep - 2} ${x + half} ${y}Q${x + half - 2} ${y + deep} ${x} ${y + deep - 0.5}Q${x - half + 1} ${y + deep} ${x - half} ${y + 3}Z`, [at, at + 0.2], i === 2 ? 'violet' : '');
      plate.word(String(i + 1), x, y + 3.5, at + 0.2, `middle${i === 2 ? ' violet' : ''}`);
    });
  });
  plate.line('M24 90l-3 -9M27 90l2 -11M82 90l4 -8M79 90l-1 -10', [0.9, 1], 'fine');
} };

/** Eight people walked; for six the heel was heard. */
const landed: Drawing = { high: 160, draw(plate) {
  const LOST = [3, 6];
  for (let i = 0; i < 8; i++) {
    const left = i % 2 === 0, x = left ? 36 : 64, y = 14 + i * 17.5, lost = LOST.includes(i), at = i * 0.115;
    plate.raw(`<g transform="rotate(${left ? 8 : -8} ${x} ${y})">`);
    plate.shape(`M${x - 6} ${y - 7}Q${x} ${y - 9} ${x + 6} ${y - 7}Q${x + 5} ${y - 13} ${x} ${y - 13}Q${x - 5} ${y - 13} ${x - 6} ${y - 7}Z`, [at, at + 0.08], lost ? 'faint' : 'violet').shape(`M${x - 5.5} ${y - 4}Q${x} ${y - 6} ${x + 5.5} ${y - 4}C${x + 4.5} ${y + 1} ${x + 9} ${y + 4} ${x + 7.5} ${y + 10}C${x + 6} ${y + 16.5} ${x - 6} ${y + 16.5} ${x - 7} ${y + 10}C${x - 8} ${y + 4} ${x - 4.5} ${y + 1} ${x - 5.5} ${y - 4}Z`, [at + 0.04, at + 0.15], lost ? 'faint' : '');
    if (!lost) for (const dy of [3, 7, 11]) plate.line(`M${x - 4.5} ${y + dy}h9`, [at + 0.1, at + 0.16], 'fine');
    plate.raw('</g>');
  }
  plate.word('6 of 8', 4, 157, 0.93, 'violet');
} };

export const NEUROTECH: Record<string, Drawing> = {
  'eeg-data-is-not-fun': noise, 'cleaning-up-the-signal': cleaning, 'getting-a-baseline': baseline, 'the-dataset-problem': dataset, 'what-we-tried': tried,
  'a-few-realizations': phase, 'the-final-model': finalModel, 'training-it-in-stages': stages, 'where-it-landed': landed,
};
export type { Plate };
