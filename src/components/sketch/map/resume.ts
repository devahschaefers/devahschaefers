// SKETCH. Beside the resume agent's post: a drawing at a heading, by its id, or
// at a passage, by some words that stand in it.
import { arrow, bullet, cross, pressed, sheet, tick } from './pieces';
import { beat, circle, during, sway, type Drawing, type PostDrawings } from './plate';

/** Hours go by. */
const time: Drawing = { high: 76, draw(plate) {
  const X = 50, Y = 38;
  plate.shape(circle(X, Y, 34), [0, 0.35]);
  for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, out = (r: number) => `${(X + Math.sin(a) * r).toFixed(1)} ${(Y - Math.cos(a) * r).toFixed(1)}`; plate.line(`M${out(i % 3 ? 29 : 26)}L${out(31)}`, [0.25 + i * 0.02, 0.35 + i * 0.02], i % 3 ? 'fine' : ''); }
  plate.moving('rotate(calc(60deg + var(--go) * 6deg))', [X, Y], () => plate.line(`M${X} ${Y}V${Y - 16}`, [0.5, 0.65], 'strong')).moving('rotate(calc(var(--go) * 72deg))', [X, Y], () => plate.line(`M${X} ${Y + 5}V${Y - 25}`, [0.6, 0.8], 'violet strong')).dot(X, Y, 2.2, 0.6, 'lit');
} };

/** Three resumes that say much the same are pushed together into one. */
const problem: Drawing = { high: 112, draw(plate) {
  const SHEETS = [{ name: 'Data', x: -26, turned: -13 }, { name: 'ML', x: 26, turned: 13 }, { name: 'SWE', x: 0, turned: 0 }];
  SHEETS.forEach(({ name, x, turned }, i) => {
    const at = i * 0.14, away = `(1 - ${during([0.55, 0.95])} * (0.55 + 0.3 * ${sway(5)}))`;
    plate.moving(`translateX(calc(${x}px * ${away})) rotate(calc(${turned}deg * ${away}))`, [50, 100], () => {
      sheet(plate, 28, 18 + (i === 2 ? 4 : 0), 44, 62, [at, at + 0.25]).word(name, 33, 32 + (i === 2 ? 4 : 0), at + 0.2);
      for (let row = 0; row < 5; row++) plate.line(`M33 ${41 + row * 8 + (i === 2 ? 4 : 0)}h${[32, 27, 33, 24, 30][row]}`, [at + 0.2, at + 0.32], row === 1 || row === 3 ? 'violet' : 'fine');
    });
  });
} };

/** To get it onto one page the letters are made smaller, and smaller. */
const shrunk: Drawing = { high: 92, draw(plate) {
  [[4, 34, 30], [46, 34, 20], [74, 34, 12], [92, 34, 6]].forEach(([x, y, size], i) => plate.moving(`scale(calc(1 - 0.22 * ${beat(3.5, i * 0.12)}))`, [x + size * 0.3, y], () => plate.raw(`<text class="comes sized${i === 3 ? ' violet' : ''}" style="--from:${0.05 + i * 0.12};--size:${size}px" x="${x}" y="${y}">A</text>`)));
  arrow(plate, [4, 44], [97, 44], [0.35, 0.6], 'fine');
  plate.line('M8 56h50', [0.5, 0.62]).line('M8 67h44', [0.56, 0.68]).line('M8 78h48', [0.62, 0.74]);
  plate.line('M4 71L60 63', [0.74, 0.84], 'violet strong').line('M4 82L62 74', [0.8, 0.9], 'violet strong');
} };

/** One word too many, and a whole line is spent on it. */
const formatting: Drawing = { high: 124, draw(plate) {
  sheet(plate, 22, 4, 74, 100, [0, 0.3]);
  plate.line('M29 16h30', [0.25, 0.35], 'strong');
  [28, 38, 48, 72, 82, 92].forEach((y, i) => bullet(plate, 31, y, [52, 49, 54, 50, 53, 46][i], [0.3 + i * 0.05, 0.42 + i * 0.05]));
  // The word that fell off, and the emptiness after it.
  plate.line('M36 59h11', [0.62, 0.72], 'violet strong').line('M51 55H90V63H51Z', [0.72, 0.9], 'violet dotted');
  plate.shape('M4 4H14V104H4Z', [0.1, 0.35]);
  plate.line(Array.from({ length: 19 }, (_, i) => `M4 ${9 + i * 5}h${i % 4 === 3 ? 7 : 4}`).join(''), [0.3, 0.7], 'fine');
  plate.moving(`translateY(calc(${during([0.55, 0.9])} * (47px - 30px * ${sway(6)})))`, [9, 12], () => plate.shape('M1 12L-4 9V15Z', [0.5, 0.56], 'violet').line('M1 12H16', [0.52, 0.58], 'violet'));
  plate.word('1 page', 59, 119, 0.92, 'middle');
} };

/** The source is printed, and only then looked at. */
const compiled: Drawing = { high: 66, draw(plate) {
  sheet(plate, 2, 6, 38, 50, [0, 0.25]).word('.tex', 7, 24, 0.2).line('M7 33h18M11 39h20M11 45h14', [0.2, 0.4], 'fine');
  plate.moving(`translateX(calc(2.5px * ${sway(2.4)}))`, [0, 0], () => arrow(plate, [43, 31], [56, 31], [0.4, 0.55]));
  sheet(plate, 61, 6, 38, 50, [0.5, 0.72], 'violet').word('PDF', 67, 24, 0.7, 'violet').line('M66 33h26M66 39h22M66 45h25', [0.7, 0.9], 'fine').gleam('M7 33h18M11 39h20M11 45h14', 0.9, 2.4).gleam('M66 33h26M66 39h22M66 45h25', 1, 2.4);
} };

/** Every line is boxed where it was really printed. */
const boxes: Drawing = { high: 80, draw(plate) {
  sheet(plate, 14, 3, 72, 74, [0, 0.22]);
  [48, 52, 45].forEach((long, i) => { const y = 20 + i * 19, at = 0.25 + i * 0.15; bullet(plate, 24, y, long, [0.1 + i * 0.03, 0.24 + i * 0.03]); plate.line(`M19 ${y - 6}H${31 + long}V${y + 6}H19Z`, [at, at + 0.14], 'violet'); });
  plate.moving(`translateY(calc(31px + 31px * ${sway(6)}))`, [50, 7], () => plate.line('M6 7H94', [0.16, 0.24], 'violet strong'));
} };

/** Rule one: one page, not two. */
const onePage: Drawing = { high: 56, draw(plate) {
  sheet(plate, 4, 4, 34, 46, [0, 0.25]).line('M9 17h20M9 23h22M9 29h18M9 35h21M9 41h16', [0.2, 0.4], 'fine'); pressed(plate, [20, 54], 3, 0, () => tick(plate, 16, 54, [0.4, 0.5]));
  sheet(plate, 62, 4, 34, 46, [0.45, 0.65], 'faint').line('M67 17h12', [0.6, 0.7], 'fine'); pressed(plate, [79, 32], 3, 0.5, () => cross(plate, 79, 32, [0.72, 0.88]));
  plate.word('1', 46, 31, 0.5, 'violet');
} };
/** Rule two: a bullet stays on its line. */
const oneLine: Drawing = { high: 46, draw(plate) {
  bullet(plate, 5, 9, 66, [0, 0.3]); pressed(plate, [88, 10], 3, 0, () => tick(plate, 84, 10, [0.3, 0.42]));
  bullet(plate, 5, 29, 70, [0.35, 0.6]).moving(`translateX(calc(2.5px + 2.5px * ${sway(3)}))`, [0, 0], () => plate.line('M10 41h13', [0.6, 0.72], 'violet strong')); pressed(plate, [89, 35], 3, 0.5, () => cross(plate, 89, 35, [0.74, 0.9]));
} };
/** Rule three: and fills three quarters of it. */
const wideEnough: Drawing = { high: 58, draw(plate) {
  plate.line('M4 4V46M96 4V46', [0, 0.2], 'fine').line('M73 0V46', [0.15, 0.35], 'violet dotted');
  plate.line('M4 12H88', [0.25, 0.5], 'thick'); plate.line('M4 32H36', [0.45, 0.65], 'thick violet');
  plate.moving(`translateX(calc(4px + 4px * ${sway(3)}))`, [0, 0], () => arrow(plate, [42, 32], [60, 32], [0.65, 0.8], 'violet'));
  plate.word('75%', 73, 57, 0.8, 'middle violet');
} };
/** What is wrong is found again in the source, and the best places to cut are ranked. */
const ranked: Drawing = { high: 104, draw(plate) {
  plate.shape('M14 3H98V101H14Z', [0, 0.25], 'dark');
  const LINES = [[0, 46], [6, 62], [6, 54], [6, 66], [0, 40], [6, 58], [6, 64], [6, 48]], WORST = [3, 6, 1];
  LINES.forEach(([inwards, long], i) => { const rank = WORST.indexOf(i), y = 13 + i * 11.2; plate.line(`M${22 + inwards} ${y}h${long}`, [0.15 + i * 0.04, 0.3 + i * 0.04], rank < 0 ? 'fine' : rank ? 'violet' : 'violet thick'); if (rank >= 0) plate.gleam(`M${22 + inwards} ${y}h${long}`, 1, 3.6, 'light').moving(`scale(calc(1 + 0.4 * ${beat(3.6, rank * 0.2)}))`, [5.7, y], () => plate.word(String(rank + 1), 3, y + 3.2, 0.6 + rank * 0.12, 'violet')); });
} };

/** Edit, print, check, and round again. */
const loop: Drawing = { high: 116, draw(plate) {
  const X = 50, Y = 58, R = 38, on = (degrees: number, r = R): string => { const a = (degrees * Math.PI) / 180; return `${(X + Math.cos(a) * r).toFixed(1)} ${(Y + Math.sin(a) * r).toFixed(1)}`; };
  const HALF_GAP = 26, STOPS = [-90, 30, 150];
  STOPS.forEach((at, i) => {
    const from = at + HALF_GAP, to = at + 120 - HALF_GAP, start = 0.18 + i * 0.22;
    plate.line(`M${on(from)}A${R} ${R} 0 0 1 ${on(to)}`, [start, start + 0.18]).line(`M${on(to - 9, R - 5)}L${on(to)}L${on(to - 9, R + 5)}`, [start + 0.16, start + 0.22]);
  });
  // The pencil.
  plate.moving(`rotate(calc(5deg * ${sway(2)}))`, [43, 30], () => plate.shape('M43 30L45 22L62 4L68 10L51 28Z', [0, 0.18], 'violet').line('M45 22L51 28M58 8L64 14', [0.14, 0.2], 'violet'));
  sheet(plate, 73, 63, 21, 28, [0.36, 0.5]).line('M77 73h11M77 78h13M77 83h9', [0.46, 0.54], 'fine');
  plate.shape(circle(16, 77, 12), [0.58, 0.74]); tick(plate, 11.5, 78, [0.74, 0.82]);
  // The document goes round and round.
  plate.moving('rotate(calc(var(--go) * 45deg))', [X, Y], () => plate.dot(X, Y - R + 18, 2.6, 0.85, 'lit'));
  plate.line(circle(X, Y, R - 18), [0.78, 0.95], 'dotted fine');
} };

/** Resumes grow off their base as twigs do, and one borrows from another. */
const workspace: Drawing = { high: 150, draw(plate) {
  plate.shape('M12 148Q16 100 13 60Q12 30 15 4L18 4Q17 32 19 60Q22 100 24 148Z', [0, 0.3], 'dark');
  const TWIGS = [{ y: 112, sheetY: 82, name: 'ML' }, { y: 74, sheetY: 40, name: 'SWE' }, { y: 38, sheetY: 0, name: 'Data' }];
  TWIGS.forEach(({ y, sheetY, name }, i) => {
    const at = 0.2 + i * 0.18, foot = sheetY + 34;
    plate.moving(`rotate(calc(2deg * ${sway(5, i * 0.18)}))`, [18, y], () => { plate.line(`M19 ${y}C34 ${y - 2} 38 ${foot - 10} 52 ${foot - 11}`, [at, at + 0.16]).dot(18, y, 2.2, at, 'inked');
    sheet(plate, 52, sheetY + 2, 28, 34, [at + 0.12, at + 0.28], i === 0 ? 'violet' : '').word(name, 56, sheetY + 15, at + 0.26, i === 0 ? 'violet' : '').line(`M56 ${sheetY + 21}h19M56 ${sheetY + 26}h15M56 ${sheetY + 31}h18`, [at + 0.24, at + 0.34], 'fine'); });
  });
  plate.line('M82 58Q97 72 84 98M89 94L84 98L83.5 91.5', [0.86, 1], 'violet dotted marches');
  plate.line('M34 146l-3 -9M37 146l3 -11M4 146l-2 -8', [0.25, 0.35], 'fine');
} };

/** What can be set. */
const next: Drawing = { high: 104, draw(plate) {
  [{ name: 'lines', y: 22, turn: 6 }, { name: 'pages', y: 56, turn: 9 }, { name: 'prompt', y: 90, turn: 7 }].forEach(({ name, y, turn }, i) => {
    const at = i * 0.2;
    plate.word(name, 6, y - 11, at + 0.1).line(`M6 ${y}H94`, [at, at + 0.25]).line([6, 28, 50, 72, 94].map((x) => `M${x} ${y - 3}v6`).join(''), [at + 0.15, at + 0.3], 'fine');
    plate.moving(`translateX(calc(${during([at + 0.25, at + 0.55])} * (44px + 36px * ${sway(turn, i * 0.3)})))`, [6, y], () => plate.shape(circle(6, y, 5.5), [at + 0.2, at + 0.32], 'violet'));
  });
} };

/** A letter to go with it. */
const letter: Drawing = { high: 74, draw(plate) {
  plate.shape('M12 28L50 6L88 28V72H12Z', [0, 0.25], 'dark');
  plate.moving(`translateY(calc(${during([0.35, 0.7])} * (-9px - 4px * ${sway(4)})))`, [50, 40], () => { plate.shape('M22 24H78V64H22Z', [0.2, 0.4], 'violet').line('M29 32h20', [0.35, 0.45], 'violet strong').line('M29 39h40M29 45h36', [0.38, 0.55], 'violet'); });
  plate.shape('M12 28L50 54L88 28V72H12Z', [0.3, 0.5]).line('M12 72L42 49M88 72L58 49', [0.45, 0.6], 'fine');
} };

/** In the time that one took, ten. */
const tenfold: Drawing = { high: 78, draw(plate) {
  sheet(plate, 2, 24, 20, 27, [0, 0.15]).line('M6 34h11M6 39h12M6 44h9', [0.1, 0.2], 'fine'); arrow(plate, [27, 38], [37, 38], [0.18, 0.28]);
  for (let i = 0; i < 10; i++) { const at = 0.26 + i * 0.05; plate.moving(`translateY(calc(-4px * ${beat(4, i * 0.06)}))`, [0, 0], () => sheet(plate, 42 + (i % 5) * 8.5, 10 + Math.floor(i / 5) * 30 + (i % 5) * 1.5, 18, 24, [at, at + 0.12], i === 9 ? 'violet' : '')); }
  plate.word('10x', 4, 70, 0.8, 'violet');
} };

export const RESUME: PostDrawings = {
  headings: { 'the-problem': time, 'formatting-is-the-hard-part': formatting, 'a-deterministic-verifier': compiled, 'closing-the-loop': loop, 'the-workspace': workspace, 'whats-next': next },
  passages: [
    { says: 'those base resumes overlap', down: 0.42, drawing: problem }, { says: 'shrink the font until', drawing: shrunk },
    { says: 'to recover the bounding box', down: 0.3, drawing: boxes },
    { says: 'it enforces a few hard rules', drawing: onePage }, { says: 'each bullet must render as', drawing: oneLine }, { says: 'must fill at least 75%', drawing: wideEnough },
    { says: 'the exact source line that', down: 0.2, drawing: ranked }, { says: 'It can also draft', down: 0.7, drawing: letter }, { says: 'roughly 10x', drawing: tenfold },
  ],
};
