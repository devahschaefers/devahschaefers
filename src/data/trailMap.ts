// The trail map's geography. Everything here is placement, not copy: where
// each piece of work stands on the sheet, which landmark is drawn for it, and
// the line each lens walks between them. Two layouts are hand-placed: `wide`
// for the sheet at tablet and desktop widths, and `tall`, a strip for phones
// with the same trails braided downward.
//
// Both layouts work the same way. Waypoints stand on two rails near the left
// and right edges with their labels turned inward, a trail runs down a rail
// and crosses to the other side through the gap between two rows of labels,
// and a trail that passes a waypoint it does not stop at swings round the
// outside of it.
import type { LensId } from './work';

export type Pt = [number, number];
export type LabelSide = 'left' | 'right' | 'below';
/** A slug stops at that waypoint; a point just steers the line. */
export type Stop = string | Pt;

export interface Waypoint {
  x: number;
  y: number;
  side: LabelSide;
}

export interface MapLayout {
  w: number;
  h: number;
  /** the "you are here" flag every trail starts from */
  head: Waypoint;
  compass: Pt;
  waypoints: Record<string, Waypoint>;
  trails: Record<LensId, Stop[]>;
  /** pencil trees: [x, y, kind] */
  trees: [number, number, 0 | 1][];
  /** lane offsets for this layout: per lens, or per lens per stop */
  lanes?: Partial<Record<LensId, number | Record<string, number>>>;
}

/** Which landmark is drawn for which piece of work. */
export const landmarkOf: Record<string, string> = {
  abundant: 'flag',
  'neurotech-eeg': 'lookout',
  'chip-power-gnn': 'footbridge',
  'disaster-nlp': 'fire',
  'disinfo-detection': 'cairn',
  'open-project-platform': 'cabin',
  'chess-rag': 'stump',
  'classroom-scraper': 'well',
  cubesat: 'peak',
  'ai-file-organizer': 'woodpile',
  'raycast-calendar': 'sundial',
  'resume-editing-agent': 'tent',
};

/** How each trail is dashed: the map key, and the only thing besides colour
    that tells four pencil lines apart. Units are CSS px at the map's own size. */
export const dashOf: Record<LensId, { dash: string; cap: 'butt' | 'round'; w: number }> = {
  // long dashes, dots, dash-dot, short dashes: kept far apart in rhythm so
  // the four read apart in pencil, not only once one is inked
  ml: { dash: '10 4', cap: 'butt', w: 1.1 },
  swe: { dash: '0.1 4.4', cap: 'round', w: 1.8 },
  agents: { dash: '8 3 0.1 3', cap: 'round', w: 1.2 },
  data: { dash: '2.2 3.4', cap: 'butt', w: 1.1 },
};

/** Shared runs are drawn side by side, each lens a hair off the centre line. */
const lane: Record<LensId, number> = { ml: -2.2, data: 2.2, swe: -2.2, agents: 2.2 };

const wide: MapLayout = {
  w: 504,
  h: 430,
  head: { x: 252, y: 60, side: 'right' },
  compass: [300, 408],
  waypoints: {
    'open-project-platform': { x: 30, y: 112, side: 'right' },
    'chess-rag': { x: 30, y: 180, side: 'right' },
    'resume-editing-agent': { x: 30, y: 248, side: 'right' },
    'ai-file-organizer': { x: 30, y: 316, side: 'right' },
    'raycast-calendar': { x: 30, y: 384, side: 'right' },
    'classroom-scraper': { x: 250, y: 198, side: 'right' },
    cubesat: { x: 262, y: 310, side: 'below' },
    'neurotech-eeg': { x: 474, y: 124, side: 'left' },
    'chip-power-gnn': { x: 474, y: 242, side: 'left' },
    'disaster-nlp': { x: 474, y: 310, side: 'left' },
    'disinfo-detection': { x: 474, y: 378, side: 'left' },
  },
  trails: {
    swe: [
      'abundant', [150, 78], [56, 82],
      'open-project-platform', 'chess-rag',
      [40, 210], [150, 214],
      'classroom-scraper', 'cubesat',
      [150, 290], [48, 292],
      'ai-file-organizer', 'raycast-calendar',
    ],
    agents: [
      'abundant', [216, 106], [190, 144], [80, 150],
      'chess-rag', 'resume-editing-agent', 'ai-file-organizer',
    ],
    ml: [
      'abundant', [302, 100], [440, 99],
      'neurotech-eeg', 'chip-power-gnn', 'disaster-nlp', 'disinfo-detection',
    ],
    // down to the scraper and back up the far side of its sign
    data: [
      'abundant', [238, 132],
      'classroom-scraper',
      [266, 164], [440, 164],
      'chip-power-gnn', 'disaster-nlp', 'disinfo-detection',
    ],
  },
  trees: [
    [112, 52, 0], [92, 60, 1], [132, 58, 1], [378, 270, 0], [394, 274, 1],
    [196, 404, 1], [352, 414, 0], [368, 418, 1], [386, 342, 0], [400, 346, 1],
  ],
};

// On the strip, shared runs keep to fixed lanes so trails never cross to
// change sides: SWE on the inside of both rails, Agents and ML on the
// outside, Data between ML and SWE. A trail passing a stop it skips keeps to
// a straight outer lane beside it rather than swinging round it.
const tall: MapLayout = {
  w: 326,
  h: 840,
  head: { x: 40, y: 104, side: 'right' },
  compass: [286, 797],
  waypoints: {
    'open-project-platform': { x: 44, y: 206, side: 'right' },
    'neurotech-eeg': { x: 282, y: 266, side: 'left' },
    'chess-rag': { x: 44, y: 326, side: 'right' },
    'classroom-scraper': { x: 282, y: 386, side: 'left' },
    'resume-editing-agent': { x: 44, y: 446, side: 'right' },
    'chip-power-gnn': { x: 282, y: 506, side: 'left' },
    cubesat: { x: 44, y: 566, side: 'right' },
    'disaster-nlp': { x: 282, y: 626, side: 'left' },
    'ai-file-organizer': { x: 44, y: 686, side: 'right' },
    'disinfo-detection': { x: 282, y: 746, side: 'left' },
    'raycast-calendar': { x: 44, y: 806, side: 'right' },
  },
  trails: {
    swe: [
      'abundant', 'open-project-platform', 'chess-rag',
      [60, 351], [180, 357], [262, 362],
      'classroom-scraper',
      // back across between the tent and the bridge, not round the bridge
      [280, 435], [250, 471], [120, 476], [64, 484],
      'cubesat', 'ai-file-organizer', 'raycast-calendar',
    ],
    agents: [
      'abundant', [20, 160], [15, 210], [20, 257],
      'chess-rag', 'resume-editing-agent',
      [20, 515], [15, 566], [20, 617],
      'ai-file-organizer',
    ],
    ml: [
      'abundant', [64, 158], [130, 170], [228, 176], [278, 219],
      'neurotech-eeg',
      [292, 326], [312, 366], [312, 410], [292, 453],
      'chip-power-gnn', 'disaster-nlp', 'disinfo-detection',
    ],
    data: [
      'abundant', [66, 146], [130, 154], [236, 156], [298, 190], [314, 235], [314, 299], [298, 342],
      'classroom-scraper', 'chip-power-gnn', 'disaster-nlp', 'disinfo-detection',
    ],
  },
  lanes: {
    swe: { abundant: 2.2, 'classroom-scraper': -2.2, default: 2.2 },
    agents: -2.2,
    ml: 2.2,
    data: { abundant: 2.2, 'classroom-scraper': 2.2, default: -2.2 },
  },
  trees: [
    [92, 266, 1], [76, 271, 0], [170, 419, 0],
    [128, 601, 0], [150, 610, 1], [190, 779, 0], [160, 719, 1], [120, 491, 1],
  ],
};

export const layouts = { wide, tall };
export type LayoutId = keyof typeof layouts;

const f = (n: number) => Math.round(n * 10) / 10;

/** The points a lens walks, with stops nudged into that lens's lane. */
function points(layout: MapLayout, lens: LensId): Pt[] {
  return layout.trails[lens].map((stop) => {
    if (typeof stop !== 'string') return stop;
    const wp = stop === 'abundant' ? layout.head : layout.waypoints[stop];
    // every trail leaves from the foot of the flag
    const dy = stop === 'abundant' ? 12 : 0;
    const own = layout.lanes?.[lens];
    const dx = typeof own === 'number' ? own : own ? (own[stop] ?? own.default ?? lane[lens]) : lane[lens];
    return [wp.x + dx, wp.y + dy] as Pt;
  });
}

/** A smooth pen line through the points (Catmull-Rom, as cubic Béziers). */
export function trailPath(layout: MapLayout, lens: LensId): string {
  const p = points(layout, lens);
  const k = 0.18;
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[Math.max(0, i - 1)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(p.length - 1, i + 2)];
    d += ` C${f(p1[0] + (p2[0] - p0[0]) * k)} ${f(p1[1] + (p2[1] - p0[1]) * k)} ${f(p2[0] - (p3[0] - p1[0]) * k)} ${f(p2[1] - (p3[1] - p1[1]) * k)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
}

/** Landmarks, drawn in a 28-unit box with the ground at about y = 22.
    `fill` paths are closed and take the paper colour, so a trail running into
    a waypoint stops at the drawing instead of crossing it; `ink` is pen only. */
const ring = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

export const landmarks: Record<string, { fill: string; ink: string }> = {
  flag: {
    fill: 'M10 4.5 Q13.5 2.6 17 4.6 T23.5 4.8 L23 11.6 Q20 13.2 17 11.6 T10 11.6Z',
    ink: 'M10 23 L10 3.4 M5 23.2 Q10 20.4 15.4 23.2 M3.4 23 l-1.2 -2.2 M17 23 l1.4 -2',
  },
  lookout: {
    fill: 'M9.5 11 L9.5 6.6 L18.5 6.6 L18.5 11Z M7.6 6.8 L14 2.8 L20.4 6.8Z',
    ink: 'M9 23 L11 11 M19 23 L17 11 M9.7 19 L17.8 14 M18.3 19 L10.2 14 M7.5 11 L20.5 11 M12.6 11 L12.6 8.6 L15.4 8.6 L15.4 11',
  },
  footbridge: {
    fill: 'M3 18.2 Q14 10 25 18.2 L25 20.6 Q14 12.6 3 20.6Z',
    ink: 'M7 15.4 L7 11.4 M14 13.6 L14 9.4 M21 15.4 L21 11.4 M3.6 13.6 Q14 6.4 24.4 13.6 M7 23.4 q2 -1.3 4 0 t4 0 t4 0 M10 25.6 q2 -1.2 4 0 t4 0',
  },
  fire: {
    fill: 'M14 18.4 Q9.2 14.4 12.8 10 Q13 12.6 14.8 12 Q14 8 16.6 5.4 Q16.6 9 18.6 11.6 Q20.6 15.2 14 18.4Z',
    ink: 'M6.6 22.4 L21.4 19 M6.6 19 L21.4 22.4 M14 16.6 Q12.6 15 13.8 13.6 M10.4 6.4 q1.4 -1.6 0 -3.2 M19 3.6 q1.2 -1.4 0 -2.6',
  },
  cairn: {
    fill: 'M5 22.4 Q4 18 9 17.6 L19 17.6 Q24 18.2 23 22.4Z M8 17.6 Q7.4 13.6 11 13.2 L17.6 13.2 Q21 13.8 20 17.6Z M11 13.2 Q10.8 9.6 14 9.4 Q17.6 9.6 17 13.2Z M12.6 9.4 Q12.8 6.8 14.5 6.8 Q16.2 7 15.8 9.4Z',
    ink: 'M2.6 23 l1.6 -1.6 M25 23 l-1.2 -1.8 M9.6 20.4 l2.4 0.2 M17 15.6 l1.6 0.2',
  },
  cabin: {
    fill: 'M6 22.4 L6 13 L22 13 L22 22.4Z M3.8 13.6 L14 5.8 L24.2 13.6Z M18.4 9.2 L18.4 6 L20.6 6 L20.6 10.8Z',
    ink: 'M12.4 22.4 L12.4 16.6 L15.6 16.6 L15.6 22.4 M6 16 L12.4 16 M15.6 16 L22 16 M6 19.2 L12.4 19.2 M15.6 19.2 L22 19.2 M19.6 4.4 q1.2 -1.4 0 -2.8',
  },
  stump: {
    fill: `M7.4 22.4 L8.2 14.6 Q14 12.4 19.8 14.6 L20.6 22.4Z M12.2 13.6 Q13.7 11.4 13.3 9.4 L14.7 9.4 Q14.3 11.4 15.8 13.6Z ${ring(14, 7.6, 1.8)}`,
    ink: 'M8.2 14.6 Q14 17 19.8 14.6 M7.4 22.4 L4.8 23.4 M20.6 22.4 L23.2 23.4 M11 18.4 L11.2 21 M16.6 17.8 L16.8 20.6 M11.6 13.6 L16.4 13.6',
  },
  well: {
    fill: 'M8 22.4 L8 16 L20 16 L20 22.4Z M6.6 8.8 L14 4.4 L21.4 8.8Z M12.8 12 L15.2 12 L14.8 14.6 L13.2 14.6Z',
    ink: 'M9.2 16 L9.2 8.8 M18.8 16 L18.8 8.8 M14 8.8 L14 12 M8 19.2 L20 19.2 M12 16 L12 19.2 M16 19.2 L16 22.4 M11 19.2 L11 22.4',
  },
  peak: {
    fill: 'M3 22.4 L11 8.4 L15 14.2 L18 10.4 L25 22.4Z M21 1.6 L21.7 3.6 L23.7 4.3 L21.7 5 L21 7 L20.3 5 L18.3 4.3 L20.3 3.6Z',
    ink: 'M9.2 11.6 L11 12.8 L12.6 10.8 M16.8 12 L18 13 L19 12 M14.6 4.6 l0.1 0 M25 8 l0.1 0 M8 20 l2 -3 M19 20 l-1.4 -2.6',
  },
  woodpile: {
    fill: `${ring(8.4, 19.8, 2.7)} ${ring(14, 19.8, 2.7)} ${ring(19.6, 19.8, 2.7)} ${ring(11.2, 15, 2.7)} ${ring(16.8, 15, 2.7)} ${ring(14, 10.2, 2.7)}`,
    ink: `${ring(8.4, 19.8, 0.9)} ${ring(14, 19.8, 0.9)} ${ring(19.6, 19.8, 0.9)} ${ring(11.2, 15, 0.9)} ${ring(16.8, 15, 0.9)} ${ring(14, 10.2, 0.9)} M4 23 L24 23`,
  },
  sundial: {
    fill: 'M11 22.4 L12 15.6 L16 15.6 L17 22.4Z M5.6 13.8 Q14 9.6 22.4 13.8 Q14 18 5.6 13.8Z M14 13.8 L14 7.4 L18.4 13Z',
    ink: 'M8 22.6 L20 22.6 M4.6 6 l1.6 1.6 M8.8 3.4 l0.7 2.1 M2.8 10.2 l2.1 0.6 M9.6 13.4 l0.1 0 M11.4 15.4 l0.1 0',
  },
  tent: {
    fill: 'M4 22.4 L14 6.4 L24 22.4Z',
    ink: 'M14 11.4 L10.6 22.4 M14 11.4 L17.4 22.4 M12.8 4.8 L15.1 8 M15.2 4.8 L12.9 8 M1.6 22.6 L26.4 22.6 M24 22.4 l2 -2.4 M4 22.4 l-2 -2.4',
  },
};
