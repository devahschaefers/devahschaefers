// What `bun run test:visual` renders. Each configuration is one page load of
// the home page at a 1280x800 CSS px viewport, the forest drawn on the page's
// main thread under a fake clock and a seeded Math.random (see run.mjs), and
// one or more screenshots of it compared with the goldens in ./golden.
//
//   query   the ?forest= options: time of day, season, weather, painter
//   dpr     device pixels per CSS px
//   pinch   a pinch zoom (visualViewport.scale) applied before the frames
//   shots   [name, frame, clip]: `frame` counts drawn frames after the first
//           capture (each frame is 1/60 s of forest time); `clip` is a CSS px
//           rectangle of the viewport, or null for all of it. Crops keep the
//           goldens small (under 5 MB in all).
//
// Every configuration also summons the fox, the bear and the deer, so the
// ground layers have someone on them.

const ALL = null;
/** the canopy across the top, both gutters' crowns */
const TOP = { x: 0, y: 0, width: 1280, height: 260 };
/** the left gutter's tree, the owl on the fingerpost and the canopy above it */
const LEFT = { x: 0, y: 0, width: 660, height: 400 };
/** the canopy over the left gutter */
const CORNER = { x: 0, y: 0, width: 660, height: 260 };

const GL = '';
const CANVAS = ',canopy:2d';

const day = 'hour:12,season:summer,weather:breezy';
const night = 'hour:23,season:summer,weather:clear';
const rain = 'hour:15,season:spring,weather:rain';
const winter = 'hour:10,season:winter,weather:rain';
const autumn = 'hour:17.5,season:autumn,weather:breezy';

export const CONFIGS = [
  // Every season and weather, WebGL canopy, at 1x: the whole scene.
  { name: 'day-gl-1x', query: day + GL, dpr: 1, shots: [['f0', 0, ALL], ['f3', 3, CORNER], ['f9', 9, CORNER]] },
  { name: 'night-gl-1x', query: night + GL, dpr: 1, shots: [['f0', 0, ALL]] },
  { name: 'rain-gl-1x', query: rain + GL, dpr: 1, shots: [['f0', 0, ALL]] },
  { name: 'winter-gl-1x', query: winter + GL, dpr: 1, shots: [['f0', 0, ALL]] },
  { name: 'autumn-gl-1x', query: autumn + GL, dpr: 1, shots: [['f0', 0, ALL]] },
  // The Canvas2D canopy on the same frames (only the canopy is drawn differently).
  { name: 'day-2d-1x', query: day + CANVAS, dpr: 1, shots: [['top', 0, TOP], ['f3', 3, CORNER], ['f9', 9, CORNER]] },
  { name: 'night-2d-1x', query: night + CANVAS, dpr: 1, shots: [['top', 0, TOP]] },
  { name: 'autumn-2d-1x', query: autumn + CANVAS, dpr: 1, shots: [['top', 0, TOP]] },
  { name: 'winter-2d-1x', query: winter + CANVAS, dpr: 1, shots: [['top', 0, TOP]] },
  // At 2x, both painters.
  { name: 'day-gl-2x', query: day + GL, dpr: 2, shots: [['left', 0, LEFT]] },
  { name: 'day-2d-2x', query: day + CANVAS, dpr: 2, shots: [['left', 0, LEFT]] },
  { name: 'night-gl-2x', query: night + GL, dpr: 2, shots: [['left', 0, LEFT]] },
  { name: 'rain-2d-2x', query: rain + CANVAS, dpr: 2, shots: [['left', 0, LEFT]] },
  // A settled pinch zoom of 2x on a 1x screen: what is in view is drawn at 2x.
  { name: 'pinch-gl', query: day + GL, dpr: 1, pinch: 2, shots: [['view', 0, ALL]] },
  { name: 'pinch-2d', query: day + CANVAS, dpr: 1, pinch: 2, shots: [['view', 0, ALL]] },
];
