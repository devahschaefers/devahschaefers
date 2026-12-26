// SKETCH. How a page of the book has aged: darker towards its edges, in flat
// steps with a worn outline, and darker still where it goes into the fold,
// with a few lines beside it.
//
// One picture, cut into its corners and the runs between them; the runs at the
// sides repeat down a page of any length. (Not a CSS border image: Firefox puts
// its right side in the wrong place on a zoomed page.) So each outline has
// to leave a run where it came in, which is why it is made of whole waves.
import sharp from 'sharp';
import { Pen, type Point } from '../ink/pen';

/** The picture, and the corners that do not repeat, CSS px. */
export const WEAR = { wide: 840, high: 1000, corner: 120 };
/** Picture px to a CSS px: sharp at the page's zoom on a screen of double density. */
const SHARP = 3;
const { wide: WIDE, high: HIGH, corner: CORNER } = WEAR;
/** Whole waves along one run. The short ones are what makes the edge look worn. */
const WAVES = [1, 2, 3, 5, 8, 13, 19];
/** Each step: its tone (hex: sharp does not read oklch), how far in from the free edges it reaches and how much that wavers, and how far in from the fold, px. The last two lie in the fold only. */
const STEPS = [
  { tone: '#2b2b31', edge: 25, waver: 3.2, fold: 72 },
  { tone: '#27272c', edge: 10, waver: 2, fold: 42 },
  { tone: '#202025', edge: -40, waver: 0, fold: 22 },
  { tone: '#19191d', edge: -40, waver: 0, fold: 8 },
];
/** Lines beside the fold: how far from it, px, and how dark. */
const FOLD_LINES = [[8, 0.36], [20, 0.26], [37, 0.17]];
const INK = '#a5a098', PEN = 0.6;
/** Points along one side of an outline, and how far before a corner it starts to turn, px. */
const POINTS = 70, TURN = 16;

/** How far in an outline lies, `t` runs along. */
function waver(pen: Pen, middle: number, much: number): (t: number) => number {
  const waves = WAVES.map((count) => ({ count, high: much / count ** 0.55, start: pen.random() * Math.PI * 2 }));
  return (t) => waves.reduce((sum, { count, high, start }) => sum + high * Math.sin(count * t * Math.PI * 2 + start), middle);
}

/** A step's inner outline, once around the page. */
function outline({ edge, waver: much, fold }: (typeof STEPS)[number], pen: Pen): string {
  const [right, top, foot] = [edge, edge * 0.9, edge].map((middle) => waver(pen, middle, much)), left = waver(pen, fold, fold * 0.04);
  const across = (x: number) => (x - CORNER) / (WIDE - 2 * CORNER), down = (y: number) => (y - CORNER) / (HIGH - 2 * CORNER);
  const near = edge + TURN, far = fold + TURN;
  const side = (from: number, to: number, at: (along: number) => Point) => Array.from({ length: POINTS + 1 }, (_, i) => at(from + ((to - from) * i) / POINTS));
  const sides = [
    side(far, WIDE - near, (x) => [x, top(across(x))]), side(near, HIGH - near, (y) => [WIDE - right(down(y)), y]),
    side(WIDE - near, far, (x) => [x, HIGH - foot(across(x))]), side(HIGH - near, near, (y) => [left(down(y)), y]),
  ];
  const text = ([x, y]: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  // Each side turns into the next around the point where the two would meet.
  const turns = sides.map((points, i) => { const end = points.at(-1)!, next = sides[(i + 1) % sides.length][0], meet: Point = i % 2 ? [end[0], next[1]] : [next[0], end[1]]; return `Q${text(meet)} ${text(next)}`; });
  return `M${sides.map((points, i) => points.map(text).join('L') + turns[i]).join('L')}Z`;
}

/** The pieces, by the side or corner of the page they lie on: x, y, width and height in the picture, px. */
const PIECES = {
  topLeft: [0, 0, CORNER, CORNER], top: [CORNER, 0, WIDE - 2 * CORNER, CORNER], topRight: [WIDE - CORNER, 0, CORNER, CORNER],
  left: [0, CORNER, CORNER, HIGH - 2 * CORNER], right: [WIDE - CORNER, CORNER, CORNER, HIGH - 2 * CORNER],
  footLeft: [0, HIGH - CORNER, CORNER, CORNER], foot: [CORNER, HIGH - CORNER, WIDE - 2 * CORNER, CORNER], footRight: [WIDE - CORNER, HIGH - CORNER, CORNER, CORNER],
} as const;
type Piece = keyof typeof PIECES;

/** PNGs made at build time: Firefox would draw an SVG again at every scroll. */
let worn: Promise<Record<Piece, string>> | undefined;
export const wear = () => (worn ??= draw());
async function draw(): Promise<Record<Piece, string>> {
  const pen = new Pen(41);
  const steps = STEPS.map((step) => `<path fill-rule="evenodd" fill="${step.tone}" d="M0 0H${WIDE}V${HIGH}H0Z${outline(step, pen)}"/>`).join('');
  const lines = FOLD_LINES.map(([x, dark]) => `<path d="M${x} 0V${HIGH}" stroke="${INK}" stroke-width="${PEN}" opacity="${dark}"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDE * SHARP}" height="${HIGH * SHARP}" viewBox="0 0 ${WIDE} ${HIGH}">${steps}${lines}</svg>`;
  const whole = await sharp(Buffer.from(svg)).png().toBuffer();
  const cut = async ([left, top, width, height]: readonly number[]) => sharp(whole).extract({ left: left * SHARP, top: top * SHARP, width: width * SHARP, height: height * SHARP }).png({ palette: true, compressionLevel: 9 }).toBuffer();
  const pieces = await Promise.all(Object.entries(PIECES).map(async ([name, box]) => [name, `url(data:image/png;base64,${(await cut(box)).toString('base64')})`]));
  return Object.fromEntries(pieces);
}
