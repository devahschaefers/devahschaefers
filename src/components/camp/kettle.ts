// A click on the kettle: it swings on its chain and comes to the boil. The lid
// rattles, steam whistles out of the spout, and then it boils over: drops fall
// into the fire, which ducks, hisses and flares up again.
//
// Whole elements move, by transform and opacity, and only while it boils
// (see flicker.ts for what a lasting animation costs).
//
// Units: seconds; places in the campfire's own drawing (fire.ts), which is
// WIDE by HIGH and has its origin at (LEFT, TOP) of that.

const WIDE = 220, HIGH = 240, LEFT = 110, TOP = 226;
const SECOND = 1000;

interface Puff {
  at: number;
  for: number;
  from: readonly [x: number, y: number];
  to: readonly [x: number, y: number];
  /** how large it gets, of its drawing */
  grows: number;
}
/** Out of the spout, in the order they come; the last three are the fire's, hissing. */
export const PUFFS: readonly Puff[] = [
  { at: 0.45, for: 1.1, from: [47, -122], to: [66, -160], grows: 0.8 },
  { at: 0.7, for: 1.1, from: [47, -122], to: [84, -164], grows: 0.95 },
  { at: 0.95, for: 1.2, from: [47, -122], to: [64, -188], grows: 1.15 },
  { at: 1.2, for: 1.2, from: [47, -122], to: [94, -186], grows: 1.3 },
  { at: 1.45, for: 1.3, from: [47, -122], to: [72, -204], grows: 1.35 },
  { at: 1.7, for: 1.3, from: [47, -122], to: [100, -200], grows: 1.2 },
  { at: 2, for: 1.2, from: [47, -122], to: [76, -180], grows: 0.95 },
  { at: 2.1, for: 1.1, from: [-16, -44], to: [-50, -86], grows: 1.2 },
  { at: 2.15, for: 1.2, from: [16, -44], to: [46, -80], grows: 1.1 },
  { at: 2.3, for: 1.1, from: [-8, -50], to: [-36, -116], grows: 0.9 },
];
/** What boils over: from under the lid, down the kettle's side, into the flames. */
export const DROPS: readonly { at: number; side: -1 | 1 }[] = [{ at: 1.6, side: -1 }, { at: 1.72, side: 1 }, { at: 1.9, side: -1 }];
const DROP_FALLS = 0.5;
/** Where a drop is on its way, from the middle of the kettle outwards. */
const DROP_WAY: readonly (readonly [share: number, x: number, y: number])[] = [[0, 9, -110], [0.3, 22, -104], [0.55, 27, -84], [1, 16, -30]];

/** The swing, degrees, one side and the other, dying away. */
const SWING = { for: 2.8, turns: [0, 7, -5.5, 4, -2.8, 1.8, -1, 0.4, 0] };
/** The lid: how high it hops, and how far it tips, by turns. */
const RATTLE = { at: 0.45, for: 2.1, hop: 7.5, tip: 11, hops: 10 };
/** The flames' height against what they are, as the drops fall in, by shares of the time. */
const FLAMES = { at: 2.05, for: 1.2, high: [[0, 1], [0.14, 0.58], [0.32, 0.7], [0.58, 1.13], [0.78, 0.97], [1, 1]] } as const;
/** Where the flames stand on the wood, down the drawing. */
const FLAMES_FOOT = '50% 89%';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** One boil. Resolves when it hangs quietly again. */
async function boil(fire: HTMLElement) {
  const unit = fire.offsetWidth / WIDE, playing: Animation[] = [];
  const play = (el: Element | null, keyframes: Keyframe[], at: number, seconds: number, easing = 'linear') => {
    if (el) playing.push(el.animate(keyframes, { delay: at * SECOND, duration: seconds * SECOND, easing }));
  };
  /** The transform that puts a box's middle at a point of the drawing. */
  const put = (x: number, y: number, more: string) => `translate(${((x + LEFT) * unit).toFixed(1)}px, ${((y + TOP) * unit).toFixed(1)}px) translate(-50%, -50%) ${more}`;

  fire.querySelectorAll('.puff').forEach((puff, i) => {
    const { at, for: seconds, from: [x, y], to: [toX, toY], grows } = PUFFS[i];
    if (still()) { play(puff, [0, 0.8, 0].map((opacity) => ({ opacity, transform: put((x + toX) / 2, (y + toY) / 2, `scale(${grows * 0.8})`) })), at, seconds); return; }
    play(puff, [
      { opacity: 0, transform: put(x, y, 'scale(0.15)') },
      { offset: 0.18, opacity: 0.9, transform: put(x + (toX - x) * 0.34, y + (toY - y) * 0.24, `scale(${grows * 0.5})`) },
      { offset: 0.6, opacity: 0.6, transform: put(x + (toX - x) * 0.76, y + (toY - y) * 0.68, `scale(${grows * 0.88}) rotate(8deg)`) },
      { opacity: 0, transform: put(toX, toY, `scale(${grows}) rotate(14deg)`) },
    ], at, seconds);
  });
  if (!still()) {
    play(fire.querySelector('.kettle'), SWING.turns.map((turn) => ({ transform: `rotate(${turn}deg)`, easing: 'ease-in-out' })), 0, SWING.for);
    play(fire.querySelector('.lid'), Array.from({ length: RATTLE.hops * 2 + 1 }, (_, i) => {
      // Up on every other mark, tipped one way and then the other, the highest in the middle.
      const isUp = i % 2 === 1, strength = Math.sin((i / (RATTLE.hops * 2)) * Math.PI), way = i % 4 === 1 ? 1 : -1;
      return { transform: isUp ? `translateY(${(-RATTLE.hop * strength * unit).toFixed(1)}px) rotate(${(way * RATTLE.tip * strength).toFixed(1)}deg)` : 'none' };
    }), RATTLE.at, RATTLE.for);
    fire.querySelectorAll('.drop').forEach((drop, i) => {
      const { at, side } = DROPS[i];
      play(drop, DROP_WAY.map(([offset, x, y]) => ({ offset, opacity: offset === 0 ? 0 : 1, transform: put(side * x, y, '') })), at, DROP_FALLS, 'ease-in');
    });
    fire.querySelectorAll('.flame').forEach((flame) => play(flame, FLAMES.high.map(([offset, high]) => ({ offset, easing: 'ease-in-out', transformOrigin: FLAMES_FOOT, transform: `scale(${(1 + (1 - high) * 0.35).toFixed(3)}, ${high})` })), FLAMES.at, FLAMES.for));
  }
  await Promise.allSettled(playing.map(({ finished }) => finished));
}

const boiling = new WeakSet<Element>();
/** For every page that has a kettle, now and later. */
export function boilOnClick() {
  document.addEventListener('click', async ({ target }) => {
    const fire = (target as Element | null)?.closest('[data-boils]')?.closest<HTMLElement>('.campfire');
    if (!fire || boiling.has(fire)) return;
    boiling.add(fire);
    await boil(fire);
    boiling.delete(fire);
  });
}
