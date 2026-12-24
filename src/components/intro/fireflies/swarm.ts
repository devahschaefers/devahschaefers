// The fireflies: where each one is and how bright, at any moment. All of it
// follows from the time alone, so that the scene can be stopped and scrubbed.
//
// A firefly's life: it hangs about a haunt of its own among the trees and
// blinks; answers the first one, as a wave of light that runs through the
// wood; then feels the pull of the fire pit and wanders over, in its own time.
// There it circles with the others, closer and closer, and slips into the
// wood. When the fire takes, it flies out to a place among the trees, blinks
// there and fades. Some never come: they stay out in the wood and blink.
//
// Units: screen px, s. `unit` is the height of the campfire's drawing.

import { TAU, clamp, lerp, mulberry32, smoothstep } from '../../forest/world/math';
import { along, type Mark } from './marks';

export interface Point { x: number; y: number }

/** The moments they all share, s. */
export interface Moments {
  /** the first one's second blink, which the whole wood answers */
  wave: number;
  /** the pull of the pit begins */
  pull: number;
  /** the swirl is at its closest */
  gathered: number;
  /** the first one slips into the wood, and the last one has */
  sink: number;
  sunk: number;
  /** the fire takes, and they fly out */
  burst: number;
  /** the last one is dark again */
  dark: number;
}

export interface Glade {
  W: number; H: number; unit: number;
  /** where the flames burn */
  fire: Point;
  /** where the first ones are seen, in order; the others are spread over the window */
  haunts: readonly Point[];
  moments: Moments;
  /** how many come to the pit, and how many stay out */
  coming: number;
  staying: number;
}

/** A firefly at a moment. */
export interface Seen extends Point {
  /** 0 far off, 1 close by */
  near: number;
  /** how bright, 0 to 1 */
  glow: number;
  /** how much it is one of the swirl, 0 to 1 */
  together: number;
  /** on the far side of the tripod and the stones */
  isBehind: boolean;
  /** how far it is on its way to its quiet end, 0 to 1 */
  settled: number;
  /** which way it leans, radians */
  lean: number;
}

/** The first one blinks, the second answers. */
const FIRST = 0.18, ANSWER = 0.64;
/** The wave runs from the first one through the wood in so many s, from side to side of the window; each answers a little early or late. */
const WAVE_ACROSS = 0.72, WAVE_UNEVEN = 0.09;
/** How far they wander from where they mean to be, heights of the fire; far ones seem to go less far. */
const WANDER = 0.42, WANDER_FAR = 0.4;
/** They hover: their time runs up to this much slower and faster in turns. */
const HOVER = 0.75;
/** A blink: quickly on, slowly off (s); between two it is never quite gone. */
const BLINK_ON = 0.07, BLINK_OFF = 0.46, BLINK_EVERY = 0.82, BLINK_SPREAD = 0.7, BETWEEN = 0.22;
/** On their way they are brighter between two blinks, so that one can be followed. */
const BETWEEN_ON_THE_WAY = 0.45;

/** They set out in ones and twos, over so many s; the way takes so long, and longer from afar (s for a window's width). */
const SET_OUT_OVER = 0.85, WAY = 0.9, WAY_UNEVEN = 0.25, WAY_FROM_AFAR = 0.75;
/** The last few set out late, so long after the pull, s. */
const LATE = 3, LATE_AFTER = 1.05;
/** They do not come straight: their way bends by this share of its length. */
const WAY_BENDS = 0.24;
/** The second one, which answered, thinks better of it half way, turns back, and follows after all: this far at these shares of its time. */
const HESITATES = 1;
const HESITATION: readonly Mark[] = [[0, 0], [0.3, 0.36], [0.52, 0.2], [1, 1]];
const HESITATION_TAKES = 1.95;

/** The swirl: as wide as the log is long at first, then close (radius, heights of the fire), seen from a little above. */
const RING_LOOSE = 1.3, RING_CLOSE = 0.42, RING_FLAT = 0.34;
/** Every one has a way round of its own: its size, how flat, and how much it breathes. */
const RING_SMALLEST = 0.5, RING_LARGEST = 1.35, FLAT_UNEVEN = 0.1, BREATHES = 0.2;
/** It turns this fast, radians/s, and ever faster; the inner ones quicker than the outer. */
const TURNS = 1.7, TURNS_FASTER = 0.95, FASTER_BY = 2.2, INNER_QUICKER = 0.5;
/** Every so many-th one goes round the other way. */
const CONTRARY = 8;
/** Its middle is this far above the flames, heights of the fire; they fly so much higher or lower. */
const ABOVE = 0.2, HIGHER = 0.24;
/** In the swirl they glow steadier, but never quite steadily; and are closer in front than behind. */
const STEADY = 0.36, FLICKER_EVERY = 0.62, NEAR_BEHIND = 0.15, NEAR_BEFORE = 0.72;

/** One slips into the wood in this time, s; there they lie this far apart, heights of the fire. */
const SLIPS_IN = 0.3, WOOD_WIDE = 0.13, WOOD_DOWN = 0.07;
/** The one that hesitated is the last, so long after the others, s; and it is not to be missed. */
const LAST_AFTER = 0.13, LAST_GLOWS = 0.7;

/** How they fly out: the time it takes, s, and how much their way bends. */
const OUT_IN = 0.85, OUT_SPREAD = 0.5, OUT_LATE = 0.12, OUT_BEND = 0.26;
/** Those that fly to the same part of the wood go one after another, so many s apart, or they would travel as a knot. */
const OUT_APART = 0.11;
/** On the way out it begins to turn into one of the forest's own at this share of its flight, and is one at that. */
const SETTLES = 0.6, SETTLED = 1.2;
/** Those that stayed: they are the forest's own a little later, s after the burst. */
const STAYED_SETTLES = 0.75, STAYED_SETTLED = 1.3;
/** While the pit is dark they hold their breath, down to this. */
const HELD = 0.12;
/** The golden angle spreads things evenly without a pattern. */
const GOLDEN = 2.39996;

/** Where those that stay out are, shares of the window: some high up. */
const STAYS: readonly (readonly [x: number, y: number])[] = [[0.075, 0.13], [0.9, 0.09], [0.24, 0.3], [0.8, 0.4], [0.17, 0.75], [0.95, 0.7], [0.66, 0.13], [0.42, 0.07]];
/** Where they fly out to, in turns: boxes of the window. The top corners come first, they are the furthest. */
const ENDS: readonly (readonly [x0: number, x1: number, y0: number, y1: number])[] = [
  [0.03, 0.17, 0.05, 0.22], [0.84, 0.97, 0.05, 0.24], [0.02, 0.22, 0.4, 0.72], [0.74, 0.97, 0.36, 0.66], [0.24, 0.48, 0.04, 0.2], [0.54, 0.76, 0.05, 0.3], [0.16, 0.36, 0.55, 0.9], [0.66, 0.92, 0.62, 0.92],
];
const CORNERS = 2;

interface Fly {
  near: number; haunt: Point;
  waves: readonly [rate: number, phase: number, reach: number][];
  blinkAt: number; blinkEvery: number;
  stays: boolean;
  joins: number; joinsFor: number; way: readonly Mark[]; wayBends: number;
  angle: number; turns: number; ring: number; flat: number; higher: number; tilt: number; breath: number;
  sinks: number; bed: Point;
  leaves: number; leavesFor: number; end: Point; bend: number; fades: number;
}

export type Swarm = ReturnType<typeof makeSwarm>;

export function makeSwarm(glade: Glade) {
  const { W, H, unit, fire, haunts, moments, coming, staying } = glade, random = mulberry32(2024), count = coming + staying;
  const within = (from: number, to: number) => from + (to - from) * random();
  const flies: Fly[] = Array.from({ length: count }, (_, i) => {
    const isEarly = i < 2, stays = i >= coming, order = stays ? 0 : i / coming;
    // Spread over the window, more of them low down, where the ground is.
    const angle = i * GOLDEN + 0.6, far = 0.45 + 0.5 * Math.sqrt((i + 0.5) / coming), [sx, sy] = STAYS[Math.max(0, i - coming) % STAYS.length];
    const haunt = stays ? { x: sx * W, y: sy * H } : haunts[i] ?? { x: W / 2 + Math.cos(angle) * far * W * 0.49, y: H * 0.54 + Math.sin(angle) * far * H * 0.46 };
    const near = isEarly ? 0.85 : stays ? within(0.35, 0.8) : random() ** 1.6;
    const fromFirst = Math.hypot(haunt.x - haunts[0].x, haunt.y - haunts[0].y);
    const isLate = !stays && i >= coming - LATE, hesitates = i === HESITATES;
    // In ones and twos: every third sets out with the one before it.
    const joins = moments.pull + (hesitates ? 0.12 : isLate ? LATE_AFTER + 0.12 * (coming - i) : SET_OUT_OVER * ((i - (i % 3 === 2 ? 0.85 : 0)) / (coming - LATE)));
    const [x0, x1, y0, y1] = ENDS[i % ENDS.length], isCorner = i % ENDS.length < CORNERS;
    const leaves = moments.burst + (isCorner ? 0 : within(0, OUT_LATE)) + OUT_APART * Math.floor(i / ENDS.length), leavesFor = OUT_IN + within(0, OUT_SPREAD) * (isCorner ? 0.4 : 1);
    const ring = lerp(RING_SMALLEST, RING_LARGEST, random());
    return {
      near, haunt, stays,
      waves: [[within(1.3, 2), within(0, TAU), 0.62], [within(2.6, 3.8), within(0, TAU), 0.3], [within(5, 7), within(0, TAU), 0.09]],
      blinkAt: i === 0 ? FIRST : i === 1 ? ANSWER : moments.wave + (fromFirst / W) * WAVE_ACROSS + within(0, WAVE_UNEVEN), blinkEvery: isEarly ? moments.wave - FIRST : BLINK_EVERY + BLINK_SPREAD * random(),
      joins, joinsFor: hesitates ? HESITATION_TAKES : WAY + WAY_UNEVEN * random() + (WAY_FROM_AFAR * Math.hypot(haunt.x - fire.x, haunt.y - fire.y)) / W, way: hesitates ? HESITATION : [[0, 0], [1, 1]],
      wayBends: (random() < 0.5 ? -1 : 1) * within(0.3, 1) * WAY_BENDS,
      angle: i * GOLDEN, turns: (i % CONTRARY === CONTRARY - 3 ? -1 : 1) * lerp(1 + INNER_QUICKER, 1, (ring - RING_SMALLEST) / (RING_LARGEST - RING_SMALLEST)) * within(0.85, 1.1),
      ring, flat: RING_FLAT + within(-FLAT_UNEVEN, FLAT_UNEVEN), higher: within(-HIGHER, HIGHER), tilt: within(-0.22, 0.22), breath: within(0, TAU),
      sinks: hesitates ? moments.sunk - SLIPS_IN : lerp(moments.sink, moments.sunk - SLIPS_IN - LAST_AFTER, clamp(order * 0.75 + 0.25 * random() + (isLate ? 0.3 : 0), 0, 1)),
      bed: { x: fire.x + within(-WOOD_WIDE, WOOD_WIDE) * unit, y: fire.y + (WOOD_DOWN + within(-0.02, 0.03)) * unit },
      leaves, leavesFor, end: stays ? haunt : { x: W * within(x0, x1), y: H * within(y0, y1) }, bend: (random() < 0.5 ? -1 : 1) * within(0.4, 1) * OUT_BEND,
      fades: stays ? moments.dark - 0.6 : Math.min(moments.dark - 0.35, leaves + leavesFor + within(-0.25, 0.1)),
    };
  });

  /** Slow, uneven loops round where it means to be. */
  const wander = ({ waves, near }: Fly, t: number): Point => {
    const reach = unit * WANDER * lerp(WANDER_FAR, 1, near), [[slow, phase]] = waves;
    const own = t + (HOVER / slow) * Math.sin(t * slow + phase) * 0.5;
    let x = 0, y = 0;
    for (const [rate, at, share] of waves) { x += share * Math.sin(own * rate + at); y += share * 0.8 * Math.sin(own * rate * 0.83 + at * 1.7 + 1); }
    return { x: x * reach, y: y * reach };
  };
  const roaming = (fly: Fly, t: number): Point => { const off = wander(fly, t); return { x: fly.haunt.x + off.x, y: fly.haunt.y + off.y }; };
  const angleOf = (fly: Fly, t: number) => { const since = Math.max(0, t - moments.pull); return fly.angle + fly.turns * (TURNS * since + TURNS_FASTER * since ** FASTER_BY); };
  const swirling = (fly: Fly, t: number): Point => {
    const close = smoothstep(moments.pull + 0.75, moments.gathered, t), angle = angleOf(fly, t), off = wander(fly, t);
    const ring = unit * fly.ring * lerp(RING_LOOSE, RING_CLOSE, close) * (1 + BREATHES * Math.sin(t * 3.1 + fly.breath));
    const x = Math.cos(angle) * ring + off.x * lerp(0.4, 0.12, close);
    return { x: fire.x + x, y: fire.y - unit * (ABOVE + fly.higher * lerp(1.3, 0.7, close)) + Math.sin(angle) * ring * fly.flat + x * fly.tilt + off.y * lerp(0.4, 0.12, close) };
  };
  const slippedIn = (fly: Fly, t: number) => smoothstep(fly.sinks, fly.sinks + SLIPS_IN, t);
  const gathering = (fly: Fly, t: number): Point => {
    const free = roaming(fly, t);
    if (fly.stays || t <= fly.joins) return free;
    const pull = along(fly.way, clamp((t - fly.joins) / fly.joinsFor, 0, 1)), to = swirling(fly, t), sunk = slippedIn(fly, t);
    const dx = to.x - free.x, dy = to.y - free.y, bend = Math.sin(Math.PI * pull) * fly.wayBends;
    return { x: lerp(free.x + dx * pull - dy * bend, fly.bed.x, sunk ** 0.8), y: lerp(free.y + dy * pull + dx * bend, fly.bed.y, sunk ** 1.5) };
  };
  const placeOf = (fly: Fly, t: number): Point => {
    if (fly.stays || t <= fly.leaves) return gathering(fly, fly.stays ? t : Math.min(t, moments.burst));
    const from = fly.bed, gone = clamp((t - fly.leaves) / fly.leavesFor, 0, 1), far = 1 - (1 - gone) ** 2.6;
    const dx = fly.end.x - from.x, dy = fly.end.y - from.y, bend = Math.sin(Math.PI * far) * fly.bend, off = wander(fly, t);
    return { x: from.x + dx * far - dy * bend + off.x * far, y: from.y + dy * far + dx * bend + off.y * far };
  };
  /** A flash, quickly on and slowly off, every so often; dark before the first. */
  const blink = (since: number, every: number, between: number) => {
    if (since < 0) return 0;
    const age = since % every, lit = age < BLINK_ON ? age / BLINK_ON : Math.exp(-(age - BLINK_ON) / BLINK_OFF);
    return since < BLINK_ON ? lit : lerp(between, 1, lit);
  };
  const at = (i: number, t: number): Seen => {
    const fly = flies[i], { x, y } = placeOf(fly, t), hasLeft = !fly.stays && t > fly.leaves, sunk = fly.stays ? 0 : slippedIn(fly, t);
    const together = fly.stays || hasLeft ? 0 : smoothstep(fly.joins + fly.joinsFor * 0.6, fly.joins + fly.joinsFor, t);
    const facing = Math.sin(angleOf(fly, t)), fading = 1 - smoothstep(fly.fades, moments.dark, t);
    const underway = fly.stays ? 0 : smoothstep(fly.joins - 0.1, fly.joins + 0.3, t);
    let glow = blink(t - fly.blinkAt, fly.blinkEvery, lerp(BETWEEN, BETWEEN_ON_THE_WAY, underway));
    if (together) glow = lerp(glow, STEADY + (1 - STEADY) * blink(t - fly.blinkAt + 5, FLICKER_EVERY * (0.8 + 0.5 * fly.ring), 0.3), together) * (0.75 + 0.25 * (1 + facing * together) / 2);
    if (i === HESITATES && t > fly.joins) glow = Math.max(glow, LAST_GLOWS * smoothstep(fly.joins, fly.joins + 0.3, t));
    if (hasLeft) glow = Math.max(glow, 1 - smoothstep(fly.leaves, fly.leaves + fly.leavesFor * 0.8, t));
    else glow *= 1 - smoothstep(0.7, 1, sunk);
    if (fly.stays) glow *= lerp(1, HELD, smoothstep(moments.sunk - 0.25, moments.sunk, t) * (1 - smoothstep(moments.burst, moments.burst + 0.12, t)));
    return {
      x, y, glow: glow * fading, together, isBehind: (together > 0.25 && facing < 0) || (!hasLeft && sunk > 0.45),
      near: lerp(fly.near, lerp(NEAR_BEHIND, NEAR_BEFORE, (1 + facing) / 2) * lerp(0.6, 1.3, fly.near), together),
      settled: fly.stays ? smoothstep(moments.burst + STAYED_SETTLES, moments.burst + STAYED_SETTLED, t) : smoothstep(fly.leaves + fly.leavesFor * SETTLES, fly.leaves + fly.leavesFor * SETTLED, t),
      lean: 0.5 * Math.sin(t * 2.3 + i * 1.7),
    };
  };
  return {
    count, moments, at,
    placeOf: (i: number, t: number) => placeOf(flies[i], t),
    /** From when on its light opens the wood for good. */
    opensAt: (i: number) => { const { stays, haunt, leaves } = flies[i]; return stays ? moments.burst + 0.2 + (0.3 * Math.hypot(haunt.x - fire.x, haunt.y - fire.y)) / W : leaves; },
    /** How much of the swarm is in the wood, 0 to 1. */
    inWood: (t: number) => { let sum = 0; for (let i = 0; i < coming; i++) sum += smoothstep(0.6, 1, slippedIn(flies[i], t)); return sum / coming; },
  };
}
