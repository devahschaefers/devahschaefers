// SKETCH. The drawings in the resume agent's post. There is one to a section at
// most, but for the marks of the list, and it lies where the text uses it.
import { arrow, bullet, circleTick, sheet } from './pieces';
import { beat, during, sway, type Drawing, type PostDrawings } from './plate';

// ── Beside the title ───────────────────────────────────────────────────────

/** Edit, print, check, and round again. */
const loop: Drawing = { wide: 240, high: 44, draw(plate) {
  const LEFT = 16, RIGHT = 224, OUT = 15, BACK = 41, R = (BACK - OUT) / 2, SHEET = 120, CHECK = 206, PENCIL = 34;
  const track = `M${LEFT + R} ${OUT}H${RIGHT - R}A${R} ${R} 0 0 1 ${RIGHT - R} ${BACK}H${LEFT + R}A${R} ${R} 0 0 1 ${LEFT + R} ${OUT}Z`;
  const barb = (x: number, y: number, way: number) => `M${x - 4 * way} ${y - 4}L${x} ${y}L${x - 4 * way} ${y + 4}`;
  plate.line(track, [0.1, 0.75]).gleam(track, 0.95, 4.5);
  plate.line(barb((PENCIL + SHEET) / 2 + 3, OUT, 1), [0.25, 0.32]).line(barb((SHEET + CHECK) / 2, OUT, 1), [0.42, 0.49]).line(barb(SHEET - 2, BACK, -1), [0.65, 0.72]);
  // The pencil stands with its point on the track.
  plate.moving(`rotate(calc(6deg * ${sway(2)}))`, [PENCIL - 8, OUT + 8], () => plate.shape(`M${PENCIL - 8} ${OUT + 8}l1.5 -7l14 -15l5 5l-14 15Z`, [0, 0.2], 'violet').line(`M${PENCIL - 6.5} ${OUT + 1}l5 5`, [0.16, 0.22], 'violet'));
  sheet(plate, SHEET - 10, 2, 20, 26, [0.3, 0.45]).line(`M${SHEET - 6} 12h10M${SHEET - 6} 17h12M${SHEET - 6} 22h8`, [0.4, 0.5], 'fine');
  circleTick(plate, CHECK, OUT, 11, [0.5, 0.7]);
} };

// ── In the text ────────────────────────────────────────────────────────────

/** Three resumes that say much the same are pushed together into one. */
const problem: Drawing = { wide: 112, high: 98, draw(plate) {
  const SHEETS = [{ name: 'Data', x: -26, turned: -13 }, { name: 'ML', x: 26, turned: 13 }, { name: 'SWE', x: 0, turned: 0 }];
  const MIDDLE = 56;
  SHEETS.forEach(({ name, x, turned }, i) => {
    const at = i * 0.14, away = `(1 - ${during([0.55, 0.95])} * (0.55 + 0.3 * ${sway(5)}))`;
    plate.moving(`translateX(calc(${x}px * ${away})) rotate(calc(${turned}deg * ${away}))`, [MIDDLE, 90], () => {
      sheet(plate, MIDDLE - 22, 8 + (i === 2 ? 4 : 0), 44, 62, [at, at + 0.25]).word(name, MIDDLE - 17, 22 + (i === 2 ? 4 : 0), at + 0.2);
      for (let row = 0; row < 5; row++) plate.line(`M${MIDDLE - 17} ${31 + row * 8 + (i === 2 ? 4 : 0)}h${[32, 27, 33, 24, 30][row]}`, [at + 0.2, at + 0.32], row === 1 || row === 3 ? 'violet' : 'fine');
    });
  });
} };

/** To get it onto one page the letters are made smaller, and smaller. */
const shrunk: Drawing = { wide: 62, high: 16, draw(plate) {
  const SIZES = [17, 13, 9.5, 7, 5, 3.5], FOOT = 13;
  let x = 1;
  SIZES.forEach((size, i) => {
    plate.raw(`<text class="comes sized${i === SIZES.length - 1 ? ' violet' : ''}" style="--from:${(0.1 + i * 0.12).toFixed(2)};--size:${size}px" x="${x.toFixed(1)}" y="${FOOT}">A</text>`);
    x += size * 0.6 + 4;
  });
} };

/** The source is printed, and what was printed is looked at: every line is boxed where it really came out. */
const printedAndMeasured: Drawing = { wide: 330, high: 88, draw(plate) {
  const TOP = 5, WIDE = 58, HIGH = 78, SOURCE = 4, PRINT = 136, MEASURED = 268, MIDDLE = TOP + HIGH / 2, LINES = [40, 44, 34, 42];
  const row = (i: number) => TOP + 30 + i * 13;
  const written = LINES.map((long, i) => `M${SOURCE + 7 + (i % 3 ? 5 : 0)} ${row(i)}h${long - 6}`).join('');
  sheet(plate, SOURCE, TOP, WIDE, HIGH, [0, 0.18]).word('.tex', SOURCE + 7, TOP + 17, 0.15).line(written, [0.12, 0.3], 'fine').gleam(written, 0.9, 3.6);
  sheet(plate, PRINT, TOP, WIDE, HIGH, [0.32, 0.48], 'violet').word('PDF', PRINT + 7, TOP + 17, 0.45, 'violet');
  sheet(plate, MEASURED, TOP, WIDE, HIGH, [0.6, 0.72]);
  LINES.forEach((long, i) => {
    plate.line(`M${PRINT + 7} ${row(i)}h${long}`, [0.42 + i * 0.03, 0.54 + i * 0.03], 'fine').line(`M${MEASURED + 7} ${row(i)}h${long}`, [0.66, 0.76], 'fine');
    plate.line(`M${MEASURED + 4} ${row(i) - 4.5}h${long + 6}v9h${-long - 6}Z`, [0.76 + i * 0.05, 0.86 + i * 0.05], 'violet');
  });
  for (const [from, start] of [[SOURCE + WIDE, 0.24], [PRINT + WIDE, 0.54]]) plate.moving(`translateX(calc(3px * ${sway(2.4)}))`, [0, 0], () => arrow(plate, [from + 18, MIDDLE], [from + 54, MIDDLE], [start, start + 0.12]));
  // It is gone over from top to bottom and back.
  const REACH = HIGH / 2 - 14;
  plate.moving(`translateY(calc(${REACH}px + ${REACH}px * ${sway(6)}))`, [0, 0], () => plate.line(`M${MEASURED - 7} ${TOP + 22}h${WIDE + 14}`, [0.7, 0.8], 'violet strong'));
} };

/** What is wrong is found again in the source, and the best places to cut are ranked. */
const ranked: Drawing = { wide: 100, high: 104, draw(plate) {
  plate.shape('M14 3H98V101H14Z', [0, 0.25], 'dark');
  const LINES = [[0, 46], [6, 62], [6, 54], [6, 66], [0, 40], [6, 58], [6, 64], [6, 48]], WORST = [3, 6, 1];
  LINES.forEach(([inwards, long], i) => { const rank = WORST.indexOf(i), y = 13 + i * 11.2; plate.line(`M${22 + inwards} ${y}h${long}`, [0.15 + i * 0.04, 0.3 + i * 0.04], rank < 0 ? 'fine' : rank ? 'violet' : 'violet thick'); if (rank >= 0) plate.gleam(`M${22 + inwards} ${y}h${long}`, 1, 3.6, 'light').moving(`scale(calc(1 + 0.4 * ${beat(3.6, rank * 0.2)}))`, [5.7, y], () => plate.word(String(rank + 1), 3, y + 3.2, 0.6 + rank * 0.12, 'violet')); });
} };

/** Resumes grow off their base as twigs do, and one borrows from another. */
const workspace: Drawing = { wide: 100, high: 150, draw(plate) {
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

// ── As the marks of a list: the rules ──────────────────────────────────────

const MARK = 46;
/** One page; the second is struck out. */
const onePage: Drawing = { wide: MARK, high: 28, draw(plate) {
  sheet(plate, 1, 1, 20, 26, [0, 0.3], 'violet').word('1', 11, 18, 0.3, 'middle violet');
  sheet(plate, 26, 1, 20, 26, [0.35, 0.6], 'faint');
  plate.moving(`scale(calc(1 + 0.25 * ${beat(3)}))`, [36, 15], () => plate.line('M31.5 10.5l9 9M40.5 10.5l-9 9', [0.65, 0.85]));
} };
/** A bullet stays on its line; the word that falls off it is pulled back up. */
const oneLine: Drawing = { wide: MARK, high: 26, draw(plate) {
  bullet(plate, 3, 9, 37, [0, 0.4], 'violet');
  plate.line('M8 21h11', [0.45, 0.6]).moving(`translateY(calc(-1.5px + 1.5px * ${sway(2.4)}))`, [0, 0], () => arrow(plate, [27, 22], [27, 14], [0.65, 0.85], 'fine'));
} };
/** A line fills three quarters of its width, or more. */
const wideEnough: Drawing = { wide: MARK, high: 26, draw(plate) {
  const LEFT = 1, RIGHT = 45, LEAST = LEFT + (RIGHT - LEFT) * 0.75;
  plate.line(`M${LEFT} 4V22M${RIGHT} 4V22`, [0, 0.25], 'fine').line(`M${LEAST} 2V24`, [0.2, 0.4], 'violet dotted');
  // It grows from too short to long enough.
  plate.moving(`scaleX(calc(0.88 + 0.12 * ${sway(4)}))`, [LEFT, 13], () => plate.line(`M${LEFT + 2} 13H${RIGHT - 3}`, [0.35, 0.8], 'thick violet'));
} };

export const RESUME: PostDrawings = {
  headings: { 'closing-the-loop': loop },
  passages: [
    { says: 'those base resumes overlap', place: 'wrapped', beside: 'Each posting wants', drawing: problem },
    { says: 'shrink the font until', place: { after: 'unreadable.' }, drawing: shrunk },
    { says: 'to recover the bounding box', place: 'below', drawing: printedAndMeasured },
    { says: 'the resume must be exactly one page', place: 'mark', drawing: onePage }, { says: 'each bullet must render as', place: 'mark', drawing: oneLine }, { says: 'must fill at least 75%', place: 'mark', drawing: wideEnough },
    { says: 'the exact source line that', place: 'wrapped', beside: 'And when the resume', drawing: ranked },
    { says: 'From any base you can', place: 'wrapped', drawing: workspace },
  ],
};
