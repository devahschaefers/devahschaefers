// bun run test:trip [window]
//
// The camera's way (src/components/trip/route.ts), checked in numbers: between
// the places there are, and to and from made-up ones at any depth and spot, in
// several windows, in either manner (manner.ts), also when it is given a new
// goal on the way. A place added
// later is one more of the made-up ones, so nothing has to be added here.

import { DEPTH, eyeOf, poseAt, wayTo } from '../../src/components/trip/camera.ts';
import { CALM, MANNERS } from '../../src/components/trip/manner.ts';
import { along, motionAt, planRoute, RESTS, viewAt } from '../../src/components/trip/route.ts';

const WINDOWS = { '2560x1540': { W: 2560, H: 1540 }, '1440x900': { W: 1440, H: 900 }, phone: { W: 390, H: 844 } };
/** Where the camera stands at each real place, in windows (read off the pages, Dec 2026). */
const REAL = {
  '2560x1540': { work: ['tree', 4, 0.806, -0.98], blogs: ['clearing', 8, 0.4, 0.442], classes: ['clearing', 11.448, 0.657, -0.554] },
  '1440x900': { work: ['tree', 4, 1.224, -2.594], blogs: ['clearing', 8, 0.645, 0.449], classes: ['clearing', 5.754, 0.84, -0.455] },
  phone: { work: ['tree', 4, 2.086, -2.21], blogs: ['clearing', 8, 0.881, 0.443], classes: ['clearing', 6.38, 0.899, -0.456] },
};
const MADE_UP = 24;
const STEP = 1 / 500;
let failed = 0, checked = 0;
function check(what, isRight, got = '') { checked++; if (!isRight) { failed++; if (failed <= 40) console.log('FAIL', what, got); } }

let seed = 7;
const random = (from, to) => { seed = (seed * 48271) % 2147483647; return from + (to - from) * (seed / 2147483647); };

/** A place whose camera ends up `x` and `y` windows from the clearing's. */
function placeAt([depth, zoom, x, y], size) {
  const eye = eyeOf(size), left = DEPTH[depth] / zoom, off = [x * size.W, y * size.H];
  const aim = { from: eye.map((e, axis) => e + off[axis] / left / zoom), to: eye };
  return { target: { depth, zoom }, aim, before: aim };
}
const madeUp = (size) => {
  const depth = ['tree', 'camp', 'clearing', 'mid'][Math.floor(random(0, 4))], zoom = random(2.5, 12), walked = DEPTH[depth] * (1 - 1 / zoom);
  // As far to the side as the drawings reach.
  return placeAt([depth, zoom, random(-0.5, 0.5) * walked, random(-1.2, 0.25) * walked], size);
};
const whole = (place, size) => wayTo(place.target, place.aim, 1, size);
const go = (from, to, size, manner) => planRoute(
  [...(from ? [{ ...from, u: 1, speed: 0, isGoal: false }] : []), ...(to ? [{ ...to, u: 0, speed: 0, isGoal: true }] : [])],
  from ? { ...RESTS, spot: whole(from, size) } : RESTS, true, size, manner,
);
const AXES = ['x', 'y', 'z'];
/** A spot in windows and depths, so that every way counts alike. */
const inWindows = (spot, { W, H }) => [spot.x / W, spot.y / H, spot.z];

/** The largest step of the velocity from one sample to the next. It shrinks with the step if the velocity is continuous, and does not if it jumps. */
function largestTurn(at, seconds, size, step) {
  let most = 0, before = null, last = inWindows(at(0), size);
  for (let t = step; t <= seconds; t += step) {
    const here = inWindows(at(t), size), speed = here.map((v, i) => (v - last[i]) / step);
    if (before) most = Math.max(most, Math.hypot(...speed.map((v, i) => v - before[i])));
    before = speed; last = here;
  }
  return most;
}
const isSmooth = (at, seconds, size) => {
  const coarse = largestTurn(at, seconds, size, STEP), fine = largestTurn(at, seconds, size, STEP / 4);
  return [fine < coarse * 0.45 || coarse < 1e-3, `${coarse.toFixed(4)} -> ${fine.toFixed(4)}`];
};

function checkBetween(name, from, to, size, manner) {
  const route = go(from, to, size, manner), at = (t) => viewAt(route, t), { seconds } = route, ends = [whole(from, size), whole(to, size)];
  check(`${name}: smooth`, ...isSmooth(at, seconds, size));
  for (const [t, end] of [[0, ends[0]], [seconds, ends[1]]]) check(`${name}: begins and ends where it should`, AXES.every((axis) => Math.abs(at(t)[axis] - end[axis]) < 1e-6 * size.W));
  const speedAt = (t) => Math.hypot(...inWindows(at(t + 1e-4), size).map((v, i) => (v - inWindows(at(t), size)[i]) / 1e-4));
  check(`${name}: soft start and stop`, speedAt(0) < 0.02 && speedAt(seconds - 1e-4) < 0.02, [speedAt(0), speedAt(seconds - 1e-4)]);
  check(`${name}: 1.7 to 2.4 s`, seconds > 1.7 && seconds < 2.4, seconds);
  const views = Array.from({ length: 401 }, (_, i) => at((seconds * i) / 400)), walked = views.map(({ z }) => z), slack = 1e-9;
  // Unless it eases back it goes from the one to the other and nowhere else, all the time nearer to the new one.
  if (!route.line.back) for (const axis of AXES) { const way = ends[1][axis] - ends[0][axis]; check(`${name}: ${axis} straight there`, views.every((view, i) => !i || (view[axis] - views[i - 1][axis]) * Math.sign(way) >= -slack * size.W)); }
  // It eases back once at the most, and not past the clearing.
  const least = Math.min(...walked), turn = walked.indexOf(least), nearer = Math.min(ends[0].z, ends[1].z);
  if (least < nearer - slack) check(`${name}: back once`, walked.every((z, i) => !i || (i <= turn ? z <= walked[i - 1] + slack : z >= walked[i - 1] - slack)));
  check(`${name}: not out of the wood`, least >= -slack, least);
  if (manner === MANNERS.straight) {
    const depth = Math.max(DEPTH[from.target.depth], DEPTH[to.target.depth]), windows = Math.hypot((ends[1].x - ends[0].x) / size.W, (ends[1].y - ends[0].y) / size.H);
    const straight = (1.875 * windows) / (seconds * (depth - (ends[0].z + ends[1].z) / 2));
    if (straight <= CALM) check(`${name}: calm, so no step back`, least >= nearer - 1e-6 && walked.every((z, i) => !i || (z - walked[i - 1]) * Math.sign(ends[1].z - ends[0].z) >= -slack), least);
    // No further than it takes.
    else check(`${name}: back only until it is calm`, least >= Math.min(nearer, Math.max(0, depth - (1.875 * windows) / (seconds * CALM))) - 0.02, [least, depth - (1.875 * windows) / (seconds * CALM)]);
  } else check(`${name}: back until both are seen together`, least < nearer * 0.85, [least, nearer]);
  // Leaving goes only down, arriving only up.
  const near = (stop, i) => along(stop.leg, (seconds * i) / 400).u, [leaves, comes] = route.stops;
  check(`${name}: leaves, and arrives`, walked.every((_, i) => !i || (near(leaves, i) <= near(leaves, i - 1) + slack && near(comes, i) >= near(comes, i - 1) - slack)));
  // No drawing shows its edge that did not on the way from home.
  const isWithin = (place) => { const { x, z } = whole(place, size); return Math.abs(x) <= (size.W / 2) * z; };
  if (isWithin(from) && isWithin(to)) check(`${name}: the wood reaches the edge`, views.every((view) => { const { scale, shift } = poseAt(view, 'far'); return shift[0] <= 0.5 && size.W * scale + shift[0] >= size.W - 0.5; }));
}

/** Told on the way to go elsewhere (`next`), or home (null): it goes on from where it is, as fast as it was going. */
function checkNewGoal(name, from, to, next, size, share, manner) {
  const route = go(from, to, size, manner), t = route.seconds * share, places = [from, to].filter(Boolean);
  const bounds = route.stops.map((stop, i) => ({ ...places[i], ...along(stop.leg, t), isGoal: places[i] === next }));
  if (next && !places.includes(next)) bounds.push({ ...next, u: 0, speed: 0, isGoal: true });
  const after = planRoute(bounds, motionAt(route, t), !route.line, size, manner), at = (s) => (s < t ? viewAt(route, s) : viewAt(after, s - t)), told = `${name}, told at ${share.toFixed(2)}`;
  check(`${told}: smooth`, ...isSmooth(at, t + after.seconds, size));
  const end = next ? whole(next, size) : { x: 0, y: 0, z: 0 };
  check(`${told}: arrives`, AXES.every((axis) => Math.abs(viewAt(after, after.seconds)[axis] - end[axis]) < 1e-6 * size.W));
  check(`${told}: not out of the wood`, Array.from({ length: 101 }, (_, i) => viewAt(after, (after.seconds * i) / 100).z).every((z) => z >= -0.02));
}

const only = process.argv[2];
for (const [window, size] of Object.entries(WINDOWS)) {
  if (only && only !== window) continue;
  const real = Object.entries(REAL[window]).map(([name, numbers]) => [name, placeAt(numbers, size)]);
  const invented = Array.from({ length: MADE_UP }, (_, i) => [`made up ${i}`, madeUp(size)]);
  const anyMadeUp = () => invented[Math.floor(random(0, MADE_UP))][1];
  for (const [how, manner] of Object.entries(MANNERS)) {
    for (const [a, from] of [...real, ...invented]) for (const [b, to] of a.startsWith('made') ? real : [...real, ...invented]) {
      if (a === b) continue;
      const name = `${how} ${window} ${a} -> ${b}`;
      checkBetween(name, from, to, size, manner);
      for (const next of [anyMadeUp(), null, from]) checkNewGoal(name, from, to, next, size, random(0.02, 0.98), manner);
    }
    for (const [name, place] of [...real, ...invented]) for (const next of [anyMadeUp(), null]) checkNewGoal(`${how} ${window} home -> ${name}`, null, place, next, size, random(0.02, 0.98), manner);
  }
  // Home is the place's own way and nothing else.
  for (const [name, place] of [...real, ...invented]) for (const [route, isOut] of [[go(null, place, size, MANNERS.straight), true], [go(place, null, size, MANNERS.straight), false]]) {
    check(`${window} home and ${name}: smooth`, ...isSmooth((t) => viewAt(route, t), route.seconds, size));
    check(`${window} home and ${name}: as long as ever`, route.seconds === (isOut ? 2.05 : 1.65), route.seconds);
    for (let i = 0; i <= 20; i++) {
      const r = i / 20, u = r ** 3 * (10 - 15 * r + 6 * r * r), way = wayTo(place.target, place.aim, isOut ? u : 1 - u, size), view = viewAt(route, route.seconds * r);
      check(`${window} home and ${name}: straight there`, AXES.every((axis) => Math.abs(view[axis] - way[axis]) < 1e-6 * size.W));
    }
  }
}
console.log(`${checked - failed} of ${checked} right`);
process.exit(failed ? 1 : 0);
