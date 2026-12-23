// What moves in the campfire, one drawn step at a time, like a hand-drawn
// film. One slow timer sets it all: a CSS animation, even one in steps, makes
// Firefox composite the whole page sixty times a second, which cost more than
// the rest of the page put together.

/** One step of the film, ms. */
const BEAT = 230;

/** How strong the pool of light is, a step each. */
const GLOW = [0.94, 0.94, 0.86, 0.86, 1, 1, 0.9, 0.97, 0.97];

/** How far a thing is on its way, 0 to 1, when it takes `length` steps and set out `start` steps ago. */
const progress = (step: number, length: number, start: number) => ((step + start) % length) / length;
/** The value at `at`, between marks of [place, value]. */
const between = (at: number, marks: readonly (readonly [number, number])[]) => {
  const next = marks.findIndex(([place]) => place >= at);
  if (next <= 0) return marks[next < 0 ? marks.length - 1 : 0][1];
  const [from, a] = marks[next - 1], [to, b] = marks[next];
  return a + ((b - a) * (at - from)) / (to - from);
};

const SPARK = { steps: 17, apart: 5, rise: 5.6, seen: [[0, 0], [0.12, 0.9], [0.6, 0.4], [0.82, 0], [1, 0]] } as const;
const STEAM = { steps: 16, from: 2, to: -4, seen: [[0, 0], [0.3, 0.7], [1, 0]] } as const;
const WISP = { steps: 42, apart: 14, seen: [[0, 0], [0.22, 0.42], [0.6, 0.2], [1, 0]] } as const;

function show(part: HTMLElement | SVGElement, opacity: number, transform = '') {
  part.style.opacity = opacity.toFixed(2);
  if (transform) part.style.transform = transform;
}

/** Draws one step of the fire. */
function draw(fire: HTMLElement, step: number) {
  const parts = <T extends HTMLElement | SVGElement>(name: string) => [...fire.querySelectorAll<T>(name)];
  parts('.glow--near').forEach((glow) => show(glow, GLOW[step % GLOW.length]));
  parts('.flame').forEach((flame, i, all) => show(flame, step % all.length === i ? 1 : 0));
  parts('.steam').forEach((steam) => {
    const at = progress(step, STEAM.steps, 0);
    show(steam, between(at, STEAM.seen), `translateY(${(STEAM.from + (STEAM.to - STEAM.from) * at).toFixed(2)}%)`);
  });
  parts<HTMLElement>('.spark').forEach((spark, i) => {
    const at = progress(step, SPARK.steps, i * SPARK.apart), { from, drift } = spark.dataset;
    show(spark, between(at, SPARK.seen), `translate(${(Number(from) + Number(drift) * at).toFixed(2)}rem, ${(-SPARK.rise * at).toFixed(2)}rem)`);
  });
  parts('.wisp').forEach((wisp, i) => {
    const at = progress(step, WISP.steps, i * WISP.apart);
    show(wisp, between(at, WISP.seen), `translate(${(38 * at).toFixed(1)}%, ${(30 - 85 * at).toFixed(1)}%) scale(${(0.7 + 0.45 * at).toFixed(2)})`);
  });
}

/** Keeps the page's fire burning while it is there to be seen. */
export function keepBurning() {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let step = 0;
  setInterval(() => {
    if (document.hidden || still.matches) return;
    const fires = document.querySelectorAll<HTMLElement>('.campfire');
    if (fires.length) step++;
    fires.forEach((fire) => draw(fire, step));
  }, BEAT);
}
