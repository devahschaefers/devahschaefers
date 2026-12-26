// SKETCH. Beside the EEG post: a drawing at a heading, by its id, or at a
// passage, by some words that stand in it.
import type { Point } from '../../ink/pen';
import { angle, arrow, capped, cross, heel, phases, pressed, trace } from './pieces';
import { along, beat, circle, during, smooth, straight, sway, type Drawing, type Plate, type PostDrawings } from './plate';

const TAU = Math.PI * 2;

// ── What it is about ───────────────────────────────────────────────────────

/** A thought goes from the head to a knee that swings. */
const intent: Drawing = { high: 104, draw(plate) {
  capped(plate, 22, 18, 0, true);
  const thought = smooth(along(18, (t): Point => [36 + 34 * t, 14 + 30 * t * t + 4 * Math.sin(t * TAU * 2.5)]));
  plate.line(thought, [0.25, 0.55], 'violet').gleam(thought, 0.9, 2, 'light');
  plate.shape('M62 44L82 46L79 70H64Z', [0.45, 0.65]);
  plate.moving(`rotate(calc(-22deg + 24deg * ${sway(4)}))`, [71, 70], () => plate.shape('M65 70L67 92Q66 97 70 98H86Q87 93 78 91L78 70Z', [0.6, 0.85]).shape(circle(71.5, 70, 4.5), [0.75, 0.9], 'violet'));
} };

/** One electrode goes in through the skull; the other only rests on it. */
const outside: Drawing = { high: 86, draw(plate) {
  plate.line('M4 70Q50 16 96 70', [0, 0.3], 'strong').line('M10 78Q50 30 90 78', [0.1, 0.35], 'fine');
  plate.line('M20 84Q24 72 32 76Q34 62 44 68Q50 56 58 67Q68 62 70 75Q78 73 80 84', [0.25, 0.55]);
  plate.shape('M29 14H33V68L31 74L29 68Z', [0.45, 0.65], 'dark').line('M31 14Q30 4 20 4', [0.6, 0.7]).word('in', 38, 22, 0.65);
  plate.shape('M59 44L75 53L73 57L57 48Z', [0.65, 0.8], 'violet').line('M67 48Q72 30 90 28', [0.75, 0.88], 'violet').word('on', 78, 22, 0.85, 'violet');
  plate.gleam('M31 68V14Q30 4 20 4', 0.88, 2.4).gleam('M67 48Q72 30 90 28', 0.88, 3.4, 'light');
} };

// ── EEG Data Is Not Fun ────────────────────────────────────────────────────

/** An eye blinks, and every channel under it jumps. */
const noise: Drawing = { high: 122, draw(plate) {
  plate.moving(`scaleY(clamp(0.08, 1.9 + 2 * ${sway(5)}, 1))`, [50, 20], () => {
    plate.shape('M26 20Q50 -2 74 20Q50 42 26 20Z', [0, 0.25]).shape(circle(50, 20, 8), [0.15, 0.3], 'dark').dot(52, 18, 2, 0.3, 'lit');
  });
  for (const [x, y, dx, dy] of [[30, 8, -4, -6], [42, 2, -2, -6], [58, 2, 2, -6], [70, 8, 4, -6]]) plate.line(`M${x} ${y}l${dx} ${dy}`, [0.2, 0.3], 'fine');
  const CHANNELS = 5, BLINK = 0.6;
  for (let i = 0; i < CHANNELS; i++) {
    const y = 56 + i * 15, turn: [number, number] = [0.25 + i * 0.08, 0.68 + i * 0.08];
    const wave = along(46, (t): Point => [4 + 92 * t, y + plate.about(3.6) - 15 * Math.exp(-(((t - BLINK) / 0.035) ** 2)) + 7 * Math.exp(-(((t - BLINK - 0.09) / 0.03) ** 2))]);
    plate.line(straight(wave), turn, i === 2 ? 'violet' : '').gleam(straight(wave), 1, 5, i === 2 ? 'light' : '');
  }
} };

// ── Cleaning Up The Signal ─────────────────────────────────────────────────

/** The noise goes into a sieve and comes out as a wave. */
const cleaning: Drawing = { high: 146, draw(plate) {
  const noisy = straight(along(34, (t): Point => [50 + plate.about(17) * (0.4 + 0.6 * t), 2 + 48 * t])), clean = smooth(along(22, (t): Point => [50 + 13 * Math.sin(t * TAU * 1.75) * Math.min(1, t * 5), 92 + 52 * t]));
  plate.line(noisy, [0, 0.35]).gleam(noisy, 0.4, 3);
  plate.shape('M14 50H86L60 80V92H40V80Z', [0.25, 0.5]);
  for (let i = 0; i < 6; i++) plate.line(`M${22 + i * 10} 50L${40 + i * 4} 78`, [0.4, 0.55], 'fine').line(`M${19 + i * 4.4} ${55 + i * 4.6}H${81 - i * 4.4}`, [0.4, 0.55], 'fine');
  plate.line(clean, [0.55, 1], 'violet').gleam(clean, 1, 3, 'light');
} };

/** The heel comes down at every peak, and a stride is cut into its phases. */
const peaks: Drawing = { high: 76, draw(plate) {
  const PEAKS = [20, 50, 80], curve = (x: number) => 46 - PEAKS.reduce((sum, at) => sum + 28 * Math.exp(-(((x - at) / 7.5) ** 2)), 0);
  const EVERY = 3.6, ankle = smooth(along(48, (t): Point => [3 + 94 * t, curve(3 + 94 * t)]));
  plate.line(ankle, [0, 0.45]).gleam(ankle, 0.75, EVERY);
  PEAKS.forEach((x, i) => plate.moving(`scale(calc(1 + 0.4 * ${beat(EVERY, i * 0.27)}))`, [x, 18], () => plate.dot(x, 18, 3.2, 0.42 + i * 0.1, 'lit')).line(`M${x} 24V62`, [0.45 + i * 0.1, 0.55 + i * 0.1], 'violet dotted'));
  for (let i = 0; i < 8; i++) plate.line(`M${20 + i * 7.5} 58h7.5v10h-7.5z`, [0.6 + i * 0.03, 0.72 + i * 0.03], i % 4 === 0 ? 'violet' : 'fine');
} };

// ── Getting A Baseline ─────────────────────────────────────────────────────

/** The whole idea: a second of EEG goes in, an angle comes out. */
const regression: Drawing = { high: 64, draw(plate) {
  plate.shape('M3 14H41V50H3Z', [0, 0.25]);
  for (const y of [22, 32, 42]) { const channel = trace(plate, 7, y, 30, 3, 14); plate.line(channel, [0.15, 0.4], y === 32 ? 'violet' : '').gleam(channel, 0.9, 2.5, y === 32 ? 'light' : ''); }
  arrow(plate, [46, 32], [63, 32], [0.4, 0.55]); angle(plate, 82, 32, [0.5, 0.9]);
} };

/** A net slides over the electrodes; a chain of cells remembers what it saw. */
const cnnLstm: Drawing = { high: 108, draw(plate) {
  for (let row = 0; row < 5; row++) for (let col = 0; col < 9; col++) plate.dot(10 + col * 10, 7 + row * 9, 1.3, 0.02 + (row + col) * 0.02, 'inked');
  plate.moving(`translateX(calc(30px + 30px * ${sway(6)}))`, [0, 0], () => plate.line('M5 2H35V30H5Z', [0.25, 0.4], 'violet strong'));
  plate.line('M50 48V62M46 58L50 63L54 58', [0.4, 0.5]);
  for (let i = 0; i < 4; i++) { const x = 4 + i * 25, at = 0.48 + i * 0.1; plate.shape(`M${x} 68H${x + 17}V84H${x}Z`, [at, at + 0.12], i === 3 ? 'violet' : ''); if (i < 3) plate.line(`M${x + 17} 76h8`, [at + 0.08, at + 0.14]); }
  plate.gleam('M4 68H96', 0.95, 3, 'light');
  plate.word('CNN', 78, 60, 0.35).word('LSTM', 38, 102, 0.85);
} };

/** The leg's angle swings; what the model says of it does not. */
const mean: Drawing = { high: 104, draw(plate) {
  plate.line('M10 4V88H97', [0, 0.2]).line('M7 9L10 4L13 9M92 85L97 88L92 91', [0.15, 0.22], 'fine');
  const stride = (t: number) => 46 - 24 * Math.sin(t * TAU * 2.5) - 11 * Math.sin(t * TAU * 5 + 0.9);
  const truth = smooth(along(40, (t): Point => [14 + 80 * t, stride(t)])), guess = smooth(along(12, (t): Point => [14 + 80 * t, 46 - 2 * Math.sin(t * TAU * 2.5)]));
  plate.line(truth, [0.2, 0.65]).gleam(truth, 0.95, 3.5).line(guess, [0.6, 0.9], 'violet').gleam(guess, 0.95, 3.5, 'light').word('mean', 73, 101, 0.88, 'violet').word('angle', 12, 101, 0.5);
} };

// ── The Dataset Problem ────────────────────────────────────────────────────

/** Two people to learn from, and room for more. */
const two: Drawing = { high: 40, draw(plate) {
  capped(plate, 24, 20, 0, true); capped(plate, 58, 20, 0.25, true);
  plate.moving(`translateY(calc(-3px * ${sway(3)})) rotate(calc(12deg * ${sway(6)}))`, [87, 23], () => plate.word('?', 84, 26, 0.75));
} };

/** Then eight, walking on a treadmill. */
const eight: Drawing = { high: 136, draw(plate) {
  for (let i = 0; i < 8; i++) capped(plate, 13 + (i % 4) * 25, 15 + Math.floor(i / 4) * 31, i < 2 ? 0 : 0.08 + i * 0.06, i < 2);
  plate.shape('M12 124H80Q86 124 86 129Q86 134 80 134H12Q6 134 6 129Q6 124 12 124Z', [0.55, 0.72], 'dark').line('M80 124L88 88H78', [0.65, 0.78]);
  for (const [way, cls] of [[-1, 'fine'], [1, '']] as const) plate.moving(`rotate(calc(${way * 24}deg * ${sway(1.7)}))`, [46, 104], () => plate.line('M46 104V123h5', [0.7, 0.82], cls).line('M46 90L50 100', [0.72, 0.82], cls));
  plate.shape('M43 88H49L49.5 105H42.5Z', [0.68, 0.8]).shape(circle(47, 81, 5), [0.75, 0.88]).line('M42 80Q42 75 47 75.5Q52 76 52 80', [0.82, 0.92], 'violet strong');
} };

// ── What We Tried ──────────────────────────────────────────────────────────

/** Each team's way has its board on a post. `turned`: how crooked it hangs, degrees. */
function board(plate: Plate, name: string, way: 1 | -1, violet: boolean, turned = 0) {
  plate.moving(`rotate(calc(${turned}deg * ${during([0.3, 0.5])}))`, [50, 11], () => {
    plate.shape(straight(([[-34, -8.5], [32, -9], [41, 0], [32, 8.5], [-34, 9]] as Point[]).map(([x, y]): Point => [50 + way * x, 11 + y]), true), [0, 0.25], violet ? 'violet' : '');
    plate.word(name, 50, 14.2, 0.22, `middle${violet ? ' violet' : ''}`);
  });
}
/** Squeezed through a narrow waist, only what matters is left. */
const autoencoder: Drawing = { high: 80, draw(plate) {
  board(plate, 'autoencoder', 1, true);
  plate.shape('M8 29L42 45V59L8 75Z', [0.25, 0.5]).shape('M92 29L58 45V59L92 75Z', [0.5, 0.75]).shape('M45 43H55V61H45Z', [0.4, 0.6], 'violet');
  const given = trace(plate, 12, 52, 22, 8, 14), kept = smooth(along(12, (t): Point => [66 + 22 * t, 52 - 6 * Math.sin(t * TAU * 1.5)]));
  plate.line(given, [0.45, 0.6]).gleam(given, 0.92, 2.8).line(kept, [0.7, 0.92], 'violet').gleam(kept, 1, 2.8, 'light');
} };
/** What it was shown it learns by heart; on anything else it gets worse. */
const overfit: Drawing = { high: 80, draw(plate) {
  board(plate, '1D ResNet', -1, false, -7);
  plate.line('M10 28V76H96', [0.25, 0.4]);
  const train = 'M12 34C26 60 46 68 92 71', val = 'M12 36C28 54 44 56 58 49S80 37 92 34';
  plate.line(train, [0.4, 0.75]).gleam(train, 0.92, 3).line(val, [0.5, 0.88], 'violet').gleam(val, 0.92, 3, 'light').word('train', 64, 65, 0.7).word('val', 72, 33, 0.85, 'violet');
} };
/** An older recipe out of a paper: one filter along time, one across the channels. */
const paperCnn: Drawing = { high: 80, draw(plate) {
  board(plate, 'CNN', 1, false);
  plate.shape('M4 28H36V78H4Z', [0.2, 0.4]).line('M9 35h16', [0.35, 0.42], 'strong').line('M9 43h22M9 48h20M9 53h22M9 58h17M9 67h22M9 72h14', [0.38, 0.55], 'fine');
  arrow(plate, [40, 53], [50, 53], [0.5, 0.6]);
  for (let i = 0; i < 5; i++) plate.line(`M56 ${33 + i * 10}H98`, [0.5 + i * 0.03, 0.65 + i * 0.03], 'fine');
  plate.moving(`translateX(calc(13px + 13px * ${sway(5)}))`, [0, 0], () => plate.line('M56 29H70V37H56Z', [0.65, 0.78], 'violet').line('M60 42H66V78H60Z', [0.72, 0.88], 'violet'));
} };

// ── A few realizations ─────────────────────────────────────────────────────

/** A seat on one leg falls over. */
const oneLeg: Drawing = { high: 74, draw(plate) {
  plate.moving(`rotate(calc(9deg * ${sway(3)}))`, [50, 58], () => plate.shape('M46 24H54L52 58H48Z', [0.2, 0.45]).shape('M20 14H80V24H20Z', [0, 0.25], 'dark'));
  plate.line('M14 58H86', [0.4, 0.6], 'fine').word('angle', 50, 71, 0.55, 'middle').line('M12 16Q6 22 9 30M88 16Q94 22 91 30', [0.7, 0.9], 'violet');
} };
/** On three it stands. */
const threeLegs: Drawing = { high: 74, draw(plate) {
  [[22, 14, 'phase'], [50, 50, 'angle'], [78, 86, 'heel']].forEach(([top, foot, name], i) => { const x = top as number, y = foot as number, cls = i === 1 ? '' : 'violet'; plate.shape(`M${x - 4} 24H${x + 4}L${y + 2} 58H${y - 2}Z`, [0.2 + i * 0.12, 0.45 + i * 0.12], cls).word(name as string, y, 71, 0.45 + i * 0.12, `middle ${cls}`); });
  for (const [foot, top] of [[14, 22], [50, 50], [86, 78]]) plate.gleam(`M${foot} 58L${top} 24`, 0.9, 2.6, 'light');
  plate.shape('M12 14H88V24H12Z', [0, 0.25], 'dark').line('M2 58H98', [0.6, 0.85], 'fine');
} };

/** The end of a stride is the start of the next: round a circle, and the wave that makes. */
const phase: Drawing = { high: 122, draw(plate) {
  const X = 50, Y = 36, R = 29;
  plate.shape(circle(X, Y, R), [0, 0.35]);
  for (let i = 0; i < 4; i++) { const a = (i * TAU) / 4, out = (r: number) => `${X + Math.cos(a) * r} ${Y + Math.sin(a) * r}`; plate.line(`M${out(R - 5)}L${out(R + 4)}`, [0.3, 0.42], 'fine'); }
  plate.moving('rotate(calc(var(--go) * 90deg))', [X, Y], () => plate.line(`M${X} ${Y}V${Y - R}`, [0.35, 0.5], 'violet').dot(X, Y - R, 3.6, 0.48, 'lit')).dot(X, Y, 1.5, 0.35, 'inked');
  const wave = (start: number) => smooth(along(26, (t): Point => [6 + 88 * t, 96 - 14 * Math.sin(t * TAU * 1.5 + start)]));
  plate.line('M4 96H97', [0.45, 0.55], 'fine').line(wave(0), [0.5, 0.9], 'violet').line(wave(TAU / 4), [0.55, 0.95]).gleam(wave(0), 1, 4, 'light').gleam(wave(TAU / 4), 1, 4).word('sin', 6, 121, 0.85, 'violet').word('cos', 78, 121, 0.9);
} };

// ── The Final Model ────────────────────────────────────────────────────────

/** One tree: the channels are its roots, and it bears a heel, a phase and an angle. */
const tree: Drawing = { high: 156, draw(plate) {
  for (let i = 0; i < 9; i++) { const x = 10 + i * 10; plate.line(`M${x} 154Q${x + (50 - x) * 0.25} 134 ${50 + (x - 50) * 0.09} 118`, [i * 0.02, 0.25 + i * 0.02], 'fine'); }
  plate.shape('M44 120Q47 104 45.5 88Q40 70 20 52L23 49.5Q42 62 48.5 76L48.5 38H51.5L51.5 76Q58 62 77 49.5L80 52Q60 70 54.5 88Q53 104 56 120Z', [0.2, 0.6], 'dark');
  plate.word('TCN', 60, 104, 0.45);
  for (const way of ['M50 120V76Q42 60 22 50', 'M50 120V38', 'M50 120V76Q58 60 78 50']) plate.gleam(way, 0.95, 3);
  heel(plate, 16, 38, [0.5, 0.78]); phases(plate, 50, 22, [0.56, 0.84]); angle(plate, 84, 38, [0.62, 0.88]);
  // Phase is told to the angle.
  plate.line('M65 20Q76 16 81 22M77.5 21.5L81 22L81.5 18', [0.88, 0.97], 'violet');
} };

/** Every layer looks twice as far back as the one under it. */
const dilated: Drawing = { high: 84, draw(plate) {
  const COLS = 8, LAYERS = [8, 30, 52, 74], at = (col: number) => 7 + col * 12.3;
  for (let layer = 1; layer < LAYERS.length; layer++) {
    const reach = 2 ** (LAYERS.length - 1 - layer), seen = layer === 1 ? [7] : layer === 2 ? [7, 3] : [7, 5, 3, 1];
    for (const col of seen) for (const from of [col, col - reach]) plate.line(`M${at(from)} ${LAYERS[layer]}L${at(col)} ${LAYERS[layer - 1]}`, [0.7 - layer * 0.15, 0.95 - layer * 0.15], 'violet');
  }
  // What was heard long ago gets to the last cell, by two ways.
  const climb = (cols: number[]) => straight(cols.map((col, i): Point => [at(col), LAYERS[3 - i]]));
  plate.gleam(climb([0, 1, 3, 7]), 1, 3, 'light').gleam(climb([7, 7, 7, 7]), 1, 3, 'light');
  LAYERS.forEach((y, layer) => { for (let col = 0; col < COLS; col++) { const top = layer === 0 && col === COLS - 1; plate.shape(circle(at(col), y, top ? 4.5 : 2.8), [0.45 - layer * 0.12, 0.6 - layer * 0.12], top ? 'violet' : ''); } });
} };

/** The heel is not told to the angle: they only grow from the same root. */
const notFed: Drawing = { high: 84, draw(plate) {
  heel(plate, 18, 18, [0, 0.3]); angle(plate, 82, 18, [0.1, 0.4]);
  plate.line('M36 18H64', [0.4, 0.5], 'dotted'); pressed(plate, [50, 18], 2.6, 0, () => cross(plate, 50, 18, [0.5, 0.6]));
  for (const way of ['M50 74C50 54 22 58 18 34', 'M50 74C50 54 78 58 82 34']) plate.line(way, [0.55, 0.85]).gleam(way, 0.92, 2.6);
  plate.shape(circle(50, 74, 7), [0.7, 0.88], 'violet').word('TCN', 62, 78, 0.85, 'violet');
} };

/** The stages of training are stones, each laid on the ones before. `count` of them lie here; the last has just come down. */
const STONES = [{ x: 50, half: 38, deep: 12 }, { x: 53, half: 27, deep: 11 }, { x: 48, half: 17, deep: 10 }];
const STONE_HIGH = 23;
function stones(plate: Plate, high: number, count: number, violet: (i: number) => boolean) {
  plate.line(`M4 ${high - 1}Q50 ${high - 6} 97 ${high - 1}`, [0, 0.2]);
  STONES.slice(0, count).forEach(({ x, half, deep }, i) => {
    const y = high - 15 - i * STONE_HIGH, at = 0.08 + i * 0.12, last = i === count - 1, start = last ? 0.4 : at, cls = violet(i) ? 'violet' : '';
    plate.moving(last ? `translateY(calc(-14px * (1 - ${during([0.62, 0.82])}))) rotate(calc(2.2deg * ${sway(3.4)}))` : 'none', [x, y + (last ? deep : 0)], () => {
      plate.shape(`M${x - half} ${y + 3}Q${x - half + 2} ${y - deep} ${x - half * 0.3} ${y - deep}Q${x + half * 0.9} ${y - deep - 2} ${x + half} ${y}Q${x + half - 2} ${y + deep} ${x} ${y + deep - 0.5}Q${x - half + 1} ${y + deep} ${x - half} ${y + 3}Z`, [start, start + 0.22], cls).word(String(i + 1), x, y + 3.5, start + 0.2, `middle ${cls}`);
    });
  });
}
const first: Drawing = { high: 32, draw: (plate) => stones(plate, 32, 1, () => true) };
/** The first is frozen while the second is laid. */
const second: Drawing = { high: 58, draw(plate) {
  stones(plate, 58, 2, (i) => i === 1);
  plate.moving('rotate(calc(var(--go) * 24deg))', [76, 43], () => { for (let i = 0; i < 3; i++) plate.raw(`<g transform="rotate(${i * 60} 76 43)">`).line('M76 36.5V49.5M74 38.5L76 40.5L78 38.5M74 47.5L76 45.5L78 47.5', [0.7, 0.88], 'violet').raw('</g>'); });
} };
const third: Drawing = { high: 84, draw: (plate) => stones(plate, 84, 3, () => true) };

// ── Where It Landed ────────────────────────────────────────────────────────

/** Eight people walked; for six the heel was heard. */
const landed: Drawing = { high: 122, draw(plate) {
  const LOST = [3, 6];
  for (let i = 0; i < 8; i++) {
    const left = i % 2 === 0, x = left ? 36 : 66, y = 11 + i * 13.6, lost = LOST.includes(i), at = i * 0.11;
    plate.raw(`<g transform="translate(${x} ${y}) rotate(${left ? 8 : -8}) scale(0.8)">`);
    // The steps are taken again, one after another.
    plate.moving(lost ? 'none' : `scale(calc(1 + 0.2 * ${beat(5, i / 10)}))`, [0, 2], () => {
    plate.shape('M-6 -7Q0 -9 6 -7Q5 -13 0 -13Q-5 -13 -6 -7Z', [at, at + 0.08], lost ? 'faint' : 'violet').shape('M-5.5 -4Q0 -6 5.5 -4C4.5 1 9 4 7.5 10C6 16.5 -6 16.5 -7 10C-8 4 -4.5 1 -5.5 -4Z', [at + 0.04, at + 0.15], lost ? 'faint' : '');
    if (!lost) for (const dy of [3, 7, 11]) plate.line(`M-4.5 ${dy}h9`, [at + 0.1, at + 0.16], 'fine');
    });
    plate.raw('</g>');
  }
  plate.word('6 of 8', 0, 121, 0.9, 'violet');
} };

/** How often it names the right quarter of a stride, and how often a guess would. */
const accuracy: Drawing = { high: 86, draw(plate) {
  const X = 50, Y = 40, R = 32, HIT = 0.728, CHANCE = 0.25, on = (share: number, r = R) => { const a = share * TAU - TAU / 4; return `${(X + Math.cos(a) * r).toFixed(1)} ${(Y + Math.sin(a) * r).toFixed(1)}`; };
  plate.shape(circle(X, Y, R), [0, 0.3]).shape(circle(X, Y, R - 9), [0.1, 0.35]);
  const share = `M${on(0, R - 4.5)}A${R - 4.5} ${R - 4.5} 0 1 1 ${on(HIT, R - 4.5)}`;
  plate.line(share, [0.3, 0.8], 'violet thick').gleam(share, 0.9, 3.2, 'light').line(`M${on(CHANCE, R - 11)}L${on(CHANCE, R + 5)}`, [0.7, 0.8], 'strong');
  plate.word('72.8%', X, Y + 3.2, 0.78, 'middle violet').word('25%', 88, Y + 16, 0.8);
} };

/** Eight trees in the same ground: most do well, two lag, one never came up. */
const people: Drawing = { high: 68, draw(plate) {
  const HIGH = [46, 50, 26, 48, 4, 52, 30, 47];
  HIGH.forEach((high, i) => {
    const x = 9 + i * 11.8, foot = 60 - (i % 2) * 3, at = i * 0.09, half = Math.min(6, high * 0.16), stub = high < 10;
    if (stub) { plate.line(`M${x - 3} ${foot}v-5l6 -1v6`, [at, at + 0.2], 'violet').line(`M${x - 4} ${foot - 12}l8 -4`, [at + 0.15, at + 0.25], 'violet dotted'); return; }
    plate.moving(`skewX(calc(3deg * ${sway(4.5, i * 0.07)}))`, [x, foot], () => plate.line(`M${x} ${foot}v${-high * 0.2}`, [at, at + 0.1]).shape(`M${x - half} ${foot - high * 0.18}L${x} ${foot - high * 0.62}L${x + half} ${foot - high * 0.18}Z`, [at + 0.05, at + 0.2]).shape(`M${x - half * 0.75} ${foot - high * 0.48}L${x} ${foot - high}L${x + half * 0.75} ${foot - high * 0.48}Z`, [at + 0.12, at + 0.28]));
  });
  plate.line('M1 63Q50 56 99 63', [0, 0.4], 'fine');
} };

/** The top, for now, and higher ground behind it. */
const summit: Drawing = { high: 92, draw(plate) {
  plate.line('M44 62L66 34L74 42L84 28L99 50', [0.1, 0.4], 'fine').shape('M1 90L24 60L31 66L46 40L58 58L64 54L88 90Z', [0, 0.45]).line('M46 40L43 54L49 60L45 70M24 60L23 69L28 74', [0.35, 0.55], 'fine');
  plate.line('M46 40V10', [0.5, 0.65], 'strong').moving(`skewY(calc(7deg * ${sway(2.4)}))`, [46, 17], () => plate.shape('M46 10L70 17L46 25Z', [0.62, 0.85], 'violet'));
} };

export const NEUROTECH: PostDrawings = {
  headings: { 'eeg-data-is-not-fun': noise, 'cleaning-up-the-signal': cleaning, 'getting-a-baseline': regression, 'the-dataset-problem': two, 'the-final-model': tree, 'where-it-landed': landed },
  passages: [
    { says: 'infer how their leg is moving', drawing: intent }, { says: 'relies on invasive, intracranial electrodes', drawing: outside },
    { says: 'peaks in the smoothed ankle trajectory', drawing: peaks },
    { says: 'a simple CNN-LSTM', drawing: cnnLstm }, { says: 'almost exclusively predicting the', drawing: mean },
    { says: 'multiple treadmill-walking trials', drawing: eight },
    { says: 'self-supervised autoencoder', drawing: autoencoder }, { says: 'Another team tried', drawing: overfit }, { says: 'a very specific CNN architecture', drawing: paperCnn },
    { says: 'could not be the only supervision signal', drawing: oneLeg }, { says: 'The better framing was multi-task', drawing: threeLegs }, { says: 'Phase is circular', drawing: phase },
    { says: 'The core model is a', drawing: dilated }, { says: 'Heel-strike plays a quieter role', drawing: notFed },
    { says: 'Train the TCN on heel-strike detection', drawing: first }, { says: 'Freeze the TCN', drawing: second }, { says: 'Unfreeze everything', drawing: third },
    { says: '72.8% mean accuracy', drawing: accuracy }, { says: 'collapsed to near zero', drawing: people }, { says: 'The main lesson was', drawing: summit },
  ],
};
