// The quality governor. Everything is drawn at the screen's own density on
// every tier; what gives way on a slow machine is how often a frame is drawn
// (and how often the soft light behind the trees, which changes slowly, is
// redrawn). Frames are timed, the forest steps down while a frame costs more
// than it can spare, it remembers where it settled, and after a few good
// seconds it tries the tier above once.

import { clamp } from '../world/math';

/** Quality tiers, best first: frames a second, and soft-light redraws a second. */
export const TIERS = [
  { fps: 60, soft: 6 },
  { fps: 30, soft: 6 },
  { fps: 20, soft: 4 },
  { fps: 15, soft: 3 },
  { fps: 12, soft: 2 },
] as const;

/**
 * Ms a drawn frame may take. On the main thread, about 40% of the interval,
 * so the page keeps the rest; in a worker the page is not waiting, but the
 * forest still shouldn't keep a laptop's core busy: about half of it, and on
 * the slowest tiers (where all that is left to give is frames) up to 70%.
 */
export const budget = (fps: number, offThread: boolean) =>
  fps >= 60 ? (offThread ? 10 : 8) : fps >= 30 ? (offThread ? 17 : 13) : (offThread ? Math.round(700 / fps) : Math.round(400 / fps));

/** The best tier where the browser composites on the CPU. */
export const FLOOR_CPU = 1;
/** Frames judged together, by their medians. */
const WINDOW = 12;
/** Frames not judged after a tier change or a pause (they carry the resize and warm-up). */
const WARM_UP = 3;
/** Ms after the first frame that are not judged (the page is still loading). */
export const SETTLE_MS = 3000;
/** A window is slow when frames arrive more than this many intervals apart (a GPU process falling behind)... */
const LATE = 2.4;
/** ...or cost more than the budget, twice running. */
const SLOW_WINDOWS = 2;
/** The tier above is tried after this many windows at under FAST_SHARE of its budget. */
const FAST_WINDOWS = 8;
const FAST_SHARE = 0.6;
/** A frame comes at most this many ms early for its tier (rAF jitter). */
const EARLY_MS = 4;

export class Governor {
  /** index into TIERS */
  tier = 0;
  /** the best tier allowed here (FLOOR_CPU without a GPU compositor) */
  floor = 0;
  /** a try at the tier above failed: stay */
  locked = false;
  /** pinned by quality(): the governor stands down */
  pinned = false;
  private probing = false;
  private warm = WARM_UP;
  private count = 0;
  private work = new Float32Array(WINDOW);
  private gaps = new Float32Array(WINDOW);
  private fastWindows = 0;
  private slowWindows = 0;
  /** frames before this time (the page still loading) are not judged */
  settleAt = 0;
  /** the last window's median ms of work and between frames, for inspect() */
  lastWork = 0;
  lastGap = 0;

  /** `saved`: the tier remembered here and whether it is locked; `onTier` hears each change the governor makes. */
  constructor(saved: [number, boolean], cpuComposited: boolean, reduce: boolean, private onTier: (tier: number, locked: boolean) => void) {
    if (!reduce && saved[0] >= 0 && saved[0] < TIERS.length) [this.tier, this.locked] = saved;
    if (cpuComposited && !reduce) this.floor = FLOOR_CPU;
    this.tier = Math.max(this.tier, this.floor);
  }

  get fps() { return TIERS[this.tier].fps; }
  get soft() { return TIERS[this.tier].soft; }

  /** Is a frame due, `gap` ms after the last drawn one? Never faster than ~60 (a 120 Hz panel would double the cost for nothing). */
  due(gap: number) { return gap >= 1000 / this.fps - EARLY_MS; }

  /** The loop starts again (or after a pause): the next frames are warm-up. */
  restart() { this.warm = WARM_UP; this.count = 0; }

  /**
   * Judge a window of a dozen drawn frames. Too slow means the frame took more
   * than its budget, or frames arrived under ~15 fps (a GPU process falling
   * behind shows up there; a browser capped at 30 for energy saving does not
   * trip it). Then the forest steps down a tier.
   */
  judge(work: number, gap: number, offThread: boolean) {
    if (this.pinned) return;
    if (this.warm > 0) { this.warm--; return; }
    if (performance.now() < this.settleAt) return;
    this.work[this.count] = work;
    this.gaps[this.count] = gap;
    if (++this.count < WINDOW) return;
    this.count = 0;
    // Medians: one long frame (a page swap, a GC) says nothing about the tier.
    const w = median(this.work), g = median(this.gaps);
    this.lastWork = w; this.lastGap = g;
    const current = TIERS[this.tier];
    const heavy = w > budget(current.fps, offThread);
    if (heavy || g > 1000 / current.fps * LATE) {
      this.fastWindows = 0;
      // Two slow windows in a row: one can be the page doing something else.
      if (++this.slowWindows < SLOW_WINDOWS && !this.probing) return;
      this.slowWindows = 0;
      if (this.probing) this.locked = true;
      this.probing = false;
      this.set(Math.min(this.tier + 1, TIERS.length - 1));
      return;
    }
    this.probing = false;
    this.slowWindows = 0;
    if (this.tier <= this.floor || this.locked) return;
    // The tier above: frames as costly, more often.
    const up = TIERS[this.tier - 1];
    if (w < budget(up.fps, offThread) * FAST_SHARE) {
      if (++this.fastWindows >= FAST_WINDOWS) {
        this.fastWindows = 0;
        this.probing = true;
        this.set(this.tier - 1);
      }
    } else this.fastWindows = 0;
  }

  /** Dev: pin a tier (the governor stands down). */
  pin(tier: number) { this.pinned = true; this.set(clamp(Math.round(tier), 0, TIERS.length - 1)); }

  private set(tier: number) {
    if (tier === this.tier) return;
    this.tier = tier;
    this.restart();
    if (!this.pinned) this.onTier(tier, this.locked);
  }
}

function median(a: Float32Array) {
  const s = Float32Array.from(a).sort();
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
}
