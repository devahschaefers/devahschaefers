// The campfire: a ring of stones, crossed firewood, and a kettle hung from a
// tripod. Drawn on forest/site-campsite, with the firelight added: warm edges
// on whatever faces the flames.
//
// It comes in separate pieces so that the page can animate whole elements
// (opacity and transform, which a browser composites) and never repaints the
// drawing: animating shapes inside one SVG cost Firefox most of its frames.
//
// Units: the ground is y = 0, up is negative; about 1.35 screen px each.

import { Pen } from '../ink/pen';

export interface FireDrawing {
  viewBox: string;
  /** behind the flames: the far leg, the back stones, the wood */
  back: string;
  /** drawn frames of flame, shown in turn */
  flames: string[];
  /** in front of the flames: the near legs; then the kettle on its chain, its lid by itself; then the near stones and a little grass */
  legs: string;
  kettle: string;
  lid: string;
  stones: string;
  steam: string;
}

/** Each frame: the outer flame, the inner one, and the lick at its heart. */
const FLAMES: readonly (readonly [string, string, string])[] = [
  ['M-21 -13C-33 -31 -17 -42 -15 -59C-6 -51 -2 -67 2 -86C11 -68 23 -59 16 -43C25 -47 27 -31 20 -13Q0 -5 -21 -13Z',
    'M-11 -14C-18 -28 -7 -36 -3 -55C6 -42 15 -31 10 -14Q0 -9 -11 -14Z', 'M-5 -13C-8 -21 -2 -26 0 -35C4 -27 7 -21 5 -13Q0 -11 -5 -13Z'],
  ['M-20 -13C-30 -29 -22 -46 -9 -57C-10 -68 -1 -74 -4 -91C10 -76 13 -61 12 -50C21 -53 29 -34 19 -13Q0 -5 -20 -13Z',
    'M-10 -14C-16 -26 -10 -39 -3 -58C4 -44 14 -31 10 -14Q0 -9 -10 -14Z', 'M-5 -13C-7 -22 -4 -28 -1 -38C2 -29 7 -22 5 -13Q0 -11 -5 -13Z'],
  ['M-21 -13C-28 -27 -25 -40 -16 -51C-15 -41 -9 -62 5 -80C4 -65 18 -62 14 -46C22 -44 28 -30 20 -13Q0 -5 -21 -13Z',
    'M-11 -14C-16 -29 -4 -38 2 -52C5 -41 15 -29 10 -14Q0 -9 -11 -14Z', 'M-5 -13C-8 -20 0 -26 2 -34C4 -27 7 -20 5 -13Q0 -11 -5 -13Z'],
];

/** A river stone sitting on y; `warm` is the side the fire lights (-1 left, 1 right, 0 all along the top). */
function stone(pen: Pen, x: number, y: number, rx: number, ry: number, warm: number) {
  const a = pen.jitter(rx * 0.12), b = pen.jitter(ry * 0.15);
  pen.add('ink-shape', `M${x - rx} ${y}C${x - rx - 1 + a} ${y - ry * 0.9} ${x - rx * 0.45} ${y - ry * 1.9 + b} ${x + a} ${y - ry * 1.85}C${x + rx * 0.6} ${y - ry * 1.8 - b} ${x + rx + 1} ${y - ry * 0.8} ${x + rx} ${y}Q${x} ${y + ry * 0.35} ${x - rx} ${y}Z`);
  const from = x + rx * (warm < 0 ? -0.86 : warm > 0 ? 0.1 : -0.55), to = x + rx * (warm < 0 ? -0.1 : warm > 0 ? 0.86 : 0.55);
  pen.add('ink-lit', `M${from.toFixed(1)} ${(y - ry * (warm < 0 ? 0.95 : 1.62)).toFixed(1)}Q${((from + to) / 2).toFixed(1)} ${(y - ry * 1.72).toFixed(1)} ${to.toFixed(1)} ${(y - ry * (warm > 0 ? 0.95 : 1.62)).toFixed(1)}`);
  pen.hatch('ink-fine', [x - rx * 0.6, y - 1.4], [x + rx * 0.5, y - 1], 5, 2.6, -2.2);
}

export function drawFire(): FireDrawing {
  const pen = new Pen(202);
  // The far leg, the stones behind, and the firewood, crossed.
  pen.add('ink-shape', 'M-2 -206L10 -24L17 -24L4 -206Z');
  stone(pen, -30, -16, 15, 7, 1); stone(pen, 2, -19, 16, 7, 0); stone(pen, 34, -15, 14, 7, -1);
  pen.add('ink-shape', 'M-36 -6L22 -31L26 -24L-32 1Z').add('ink-fine', 'M-26 -6L14 -23M-22 -4L2 -14').add('ink-lit', 'M-20 -13L18 -29');
  pen.add('ink-shape', 'M36 -5L-20 -33L-24 -26L32 3Z').add('ink-fine', 'M26 -6L-12 -25M20 -6L4 -14').add('ink-lit', 'M20 -13L-14 -30');
  pen.add('ink-shape', 'M-5 -2L-2 -46L5 -46L7 -2Z');
  const back = pen.take();
  const flames = FLAMES.map(([outer, inner, heart]) => `<path class="ink-flame" d="${outer}"/><path class="ink-flame-inner" d="${inner}"/><path class="ink-flame-heart" d="${heart}"/>`);

  // The near legs and the lashing that holds the three together.
  pen.add('ink-shape', 'M-5 -206L-86 0L-79 1L2 -204Z').add('ink-shape', 'M5 -206L86 0L79 1L-2 -204Z');
  pen.grain('ink-fine', [-8, -190], [-78, -8], 3).grain('ink-fine', [8, -190], [78, -8], 3);
  pen.add('ink-lit', 'M-30 -122L-68 -26M30 -122L68 -26');
  pen.add('ink-line', 'M-7 -196q7 4 14 0M-7 -191q7 4 15 0M-8 -186q8 4 16 0M-2 -208l-3 -10M3 -208l4 -9M0 -208l0 -12');
  const legs = pen.take();
  // The chain, the kettle, and the fire's light on its belly.
  pen.add('ink-line', 'M0 -184L0 -180M0 -177.5L0 -173.5M0 -171L0 -167M0 -164.5L0 -160.5M0 -158L0 -154M0 -151.5L0 -147.5M0 -145L0 -141M0 -138.5L0 -131');
  pen.add('ink-line', 'M-17 -104Q-20 -132 0 -131Q20 -132 17 -104');
  pen.add('ink-shape', 'M21 -96Q35 -99 39 -113L44 -111Q40 -92 22 -88Z');
  pen.add('ink-shape', 'M-24 -84Q-28 -108 -8 -111L8 -111Q28 -108 24 -84Q22 -73 0 -73Q-22 -73 -24 -84Z');
  pen.add('ink-fine', 'M-18 -96Q-19 -84 -12 -78M-13 -100Q-14 -88 -8 -80M12 -104q5 3 6 9');
  pen.add('ink-lit', 'M-20 -79Q-14 -74.5 0 -74.5Q14 -74.5 20 -79');
  const kettle = pen.take(), lid = pen.add('ink-shape', 'M-9 -110.8Q0 -116.5 9 -110.8Z').add('ink-shape', 'M-2 -114q2 -4 4 0Z').take();
  // The stones in front, seen from their dark side but for the rim.
  stone(pen, -52, -4, 15, 8, 1); stone(pen, -19, 1, 17, 8, 0); stone(pen, 18, 2, 18, 8, 0); stone(pen, 52, -3, 15, 8, -1);
  // The ground they sit on, and a tuft at each foot.
  pen.grain('ink-fine', [-106, 2], [-70, 3], 1).grain('ink-fine', [72, 3], [108, 2], 1);
  for (const x of [-92, 91]) pen.add('ink-line', `M${x - 4} 1Q${x - 5} -5 ${x - 9} -9M${x} 1Q${x - 0.5} -7 ${x + 1} -13M${x + 4} 1Q${x + 5} -5 ${x + 9} -10`);
  return {
    viewBox: '-110 -226 220 240', back, flames, legs, kettle, lid, stones: pen.take(),
    steam: '<path class="ink-fine" d="M43 -117q6 -8 -1 -15q-6 -8 2 -16M49 -116q5 -6 1 -11"/>',
  };
}

/** Wisps of smoke, each drawn from the ground of its own box up. */
export const SMOKE = [
  'M0 0q-9 -14 0 -30q9 -15 -1 -31q-8 -13 1 -27', 'M3 0q8 -12 0 -26q-9 -14 1 -30q7 -11 -2 -24', 'M-2 0q-7 -15 2 -29q8 -13 -1 -27',
];

/** Steam that puffs out, a curl or two of it at a time, each round the middle of its own box; the one gives way to the next. */
export const CURLS = [
  'M-9 13Q-3 9 -5 3Q-8 -5 0 -8Q8 -10 9 -3Q9 3 3 3Q-1 2 1 -2',
  'M7 13Q1 8 4 2Q8 -6 0 -9Q-8 -10 -8 -3Q-7 3 -2 1M12 6Q9 1 12 -4',
  'M-4 14Q-9 7 -3 2Q4 -3 0 -8Q-4 -12 -8 -8M4 12Q0 7 6 3Q13 -2 9 -8Q5 -12 2 -8',
] as const;
/** A drop of what boils over. */
export const DROP = 'M0 -5Q3.6 0.4 3 2.4Q2.2 4.6 0 4.6Q-2.2 4.6 -3 2.4Q-3.6 0.4 0 -5Z';
