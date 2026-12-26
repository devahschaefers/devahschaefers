// SKETCH. Beside the sections of the resume agent's post, by their headings' ids.
import { circle, during, straight, type Drawing, type Plate, type Turn } from './plate';

/** A sheet of paper with a turned corner, and lines of writing from `top` down. */
function sheet(plate: Plate, x: number, y: number, wide: number, high: number, turn: Turn, cls = '') {
  const FOLD = Math.min(9, wide * 0.22);
  return plate.shape(straight([[x, y], [x + wide - FOLD, y], [x + wide, y + FOLD], [x + wide, y + high], [x, y + high]], true), turn, cls).line(`M${x + wide - FOLD} ${y}V${y + FOLD}H${x + wide}`, [turn[1] - 0.03, turn[1] + 0.03], `fine ${cls}`);
}
const bullet = (plate: Plate, x: number, y: number, long: number, turn: Turn, cls = '') => plate.dot(x, y, 1.2, turn[0], cls.includes('violet') ? 'lit' : 'inked').line(`M${x + 5} ${y}h${long}`, turn, cls);
const tick = (plate: Plate, x: number, y: number, turn: Turn) => plate.line(`M${x} ${y}l3 4l6 -9`, turn, 'violet strong');

/** Three resumes that say much the same are pushed together into one. */
const problem: Drawing = { high: 112, draw(plate) {
  const SHEETS = [{ name: 'Data', x: -26, turned: -13 }, { name: 'ML', x: 26, turned: 13 }, { name: 'SWE', x: 0, turned: 0 }];
  SHEETS.forEach(({ name, x, turned }, i) => {
    const at = i * 0.14, away = `(1 - ${during([0.55, 0.95])} * 0.55)`;
    plate.moving(`translateX(calc(${x}px * ${away})) rotate(calc(${turned}deg * ${away}))`, [50, 100], () => {
      sheet(plate, 28, 18 + (i === 2 ? 4 : 0), 44, 62, [at, at + 0.25]).word(name, 33, 32 + (i === 2 ? 4 : 0), at + 0.2);
      for (let row = 0; row < 5; row++) plate.line(`M33 ${41 + row * 8 + (i === 2 ? 4 : 0)}h${[32, 27, 33, 24, 30][row]}`, [at + 0.2, at + 0.32], row === 1 || row === 3 ? 'violet' : 'fine');
    });
  });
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
  plate.moving(`translateY(calc(${during([0.55, 0.9])} * 47px))`, [9, 12], () => plate.shape('M1 12L-4 9V15Z', [0.5, 0.56], 'violet').line('M1 12H16', [0.52, 0.58], 'violet'));
  plate.word('1 page', 59, 119, 0.92, 'middle');
} };

/** Every line is boxed and measured where it was really printed, and passes or does not. */
const verifier: Drawing = { high: 128, draw(plate) {
  sheet(plate, 4, 4, 70, 98, [0, 0.22]);
  const LINES = [48, 52, 45, 50, 47];
  LINES.forEach((long, i) => {
    const y = 20 + i * 17, at = 0.2 + i * 0.13;
    bullet(plate, 12, y, long, [0.1 + i * 0.03, 0.24 + i * 0.03]);
    plate.line(`M8 ${y - 6}H${20 + long}V${y + 6}H8Z`, [at, at + 0.12], 'violet fine'); tick(plate, 82, y + 1, [at + 0.12, at + 0.17]);
  });
  plate.moving(`translateY(calc(${during([0.18, 0.88])} * 87px))`, [39, 12], () => plate.line('M0 12H78', [0.14, 0.18], 'violet'));
  plate.line('M12 109v8M57 109v8M12 113H57M16 110.500L12 113L16 115.500M53 110.500L57 113L53 115.5', [0.85, 0.97]).word('&#8805; 75%', 62, 117, 0.95);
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
  plate.moving('rotate(calc(sin(var(--go) * 3rad) * 5deg))', [43, 30], () => plate.shape('M43 30L45 22L62 4L68 10L51 28Z', [0, 0.18], 'violet').line('M45 22L51 28M58 8L64 14', [0.14, 0.2], 'violet'));
  sheet(plate, 73, 63, 21, 28, [0.36, 0.5]).line('M77 73h11M77 78h13M77 83h9', [0.46, 0.54], 'fine');
  plate.shape(circle(16, 77, 12), [0.58, 0.74]); tick(plate, 11.5, 78, [0.74, 0.82]);
  // The document goes round and round.
  plate.moving('rotate(calc(var(--go) * 0.7rad))', [X, Y], () => plate.dot(X, Y - R + 18, 2.6, 0.85, 'lit'));
  plate.line(circle(X, Y, R - 18), [0.78, 0.95], 'dotted fine');
} };

/** Resumes grow off their base as twigs do, and one borrows from another. */
const workspace: Drawing = { high: 150, draw(plate) {
  plate.shape('M12 148Q16 100 13 60Q12 30 15 4L18 4Q17 32 19 60Q22 100 24 148Z', [0, 0.3], 'dark');
  const TWIGS = [{ y: 112, sheetY: 82, name: 'ML' }, { y: 74, sheetY: 40, name: 'SWE' }, { y: 38, sheetY: 0, name: 'Data' }];
  TWIGS.forEach(({ y, sheetY, name }, i) => {
    const at = 0.2 + i * 0.18, foot = sheetY + 34;
    plate.line(`M19 ${y}C34 ${y - 2} 38 ${foot - 10} 52 ${foot - 11}`, [at, at + 0.16]).dot(18, y, 2.2, at, 'inked');
    sheet(plate, 52, sheetY + 2, 28, 34, [at + 0.12, at + 0.28], i === 0 ? 'violet' : '').word(name, 56, sheetY + 15, at + 0.26, i === 0 ? 'violet' : '').line(`M56 ${sheetY + 21}h19M56 ${sheetY + 26}h15M56 ${sheetY + 31}h18`, [at + 0.24, at + 0.34], 'fine');
  });
  plate.line('M82 58Q97 72 84 98M89 94L84 98L83.5 91.5', [0.86, 1], 'violet dotted');
  plate.line('M34 146l-3 -9M37 146l3 -11M4 146l-2 -8', [0.25, 0.35], 'fine');
} };

/** What can be set. */
const next: Drawing = { high: 104, draw(plate) {
  [{ name: 'lines', y: 22, turn: 1.1 }, { name: 'pages', y: 56, turn: 0.7 }, { name: 'prompt', y: 90, turn: 0.9 }].forEach(({ name, y, turn }, i) => {
    const at = i * 0.2;
    plate.word(name, 6, y - 11, at + 0.1).line(`M6 ${y}H94`, [at, at + 0.25]).line([6, 28, 50, 72, 94].map((x) => `M${x} ${y - 3}v6`).join(''), [at + 0.15, at + 0.3], 'fine');
    plate.moving(`translateX(calc(${during([at + 0.25, at + 0.55])} * (44px + 36px * sin(var(--go) * ${turn}rad + ${i}rad))))`, [6, y], () => plate.shape(circle(6, y, 5.5), [at + 0.2, at + 0.32], 'violet'));
  });
} };

export const RESUME: Record<string, Drawing> = {
  'the-problem': problem, 'formatting-is-the-hard-part': formatting, 'a-deterministic-verifier': verifier, 'closing-the-loop': loop, 'the-workspace': workspace, 'whats-next': next,
};
