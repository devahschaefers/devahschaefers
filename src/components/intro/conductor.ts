// Plays the intro that html[data-intro] names, and hands over to the page.
//
// It waits in the dark until the forest has drawn, has the scene set itself up
// (scenes/), runs it on one clock, and at the end takes everything away: every
// animation cancelled, everything added removed, the marks off <html>. A click,
// a key, a scroll or a resize ends it at once. Whatever goes wrong, the page
// is shown.

import { Stage, type Intro } from './stage';

const SECOND = 1000;
/** From when the page is looked at, the forest and the scene get this long to be ready, ms; then the page is shown without an intro. Longer for one that is asked for (?intro=). */
const READY_WITHIN = 4000, ASKED_READY_WITHIN = 20000;
/** In a window without the focus the forest does not draw (forest/present/host.ts): this long is waited for the focus, ms. */
const FOCUS_WITHIN = 600;
/** The webfont gets this long, ms; then it is the fallback's. */
const FONTS_WITHIN = 1200;
/** The first frames after the scene is set up are the slowest: this many pass in the dark before the clock starts. */
const FRAMES_IN_THE_DARK = 3;
/** Skipped, what the scene added fades out over the page this fast, ms. */
const SKIP_FADE = 220;
/** A height change up to this (a phone's address bar), CSS px, is no resize. */
const ADDRESS_BAR = 120;
const SKIP_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const;

const SCENES = import.meta.glob<{ default: Intro }>('./scenes/*.ts');
export const NAMES = Object.keys(SCENES).map((path) => path.slice('./scenes/'.length, -'.ts'.length));

const root = document.documentElement;
const query = new URLSearchParams(location.search);

export interface Player {
  name: string;
  intro: Intro;
  /** where it is, s */
  time(): number;
  /** stop at this moment */
  seek(t: number): void;
  play(from?: number, rate?: number): void;
  end(): void;
  over: Promise<void>;
}

const nextFrame = () => new Promise<void>((resolve) => { requestAnimationFrame(() => resolve()); });
const visible = () => new Promise<void>((resolve) => {
  if (!document.hidden) return resolve();
  const seen = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', seen); resolve(); } };
  document.addEventListener('visibilitychange', seen);
});
const wait = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });
/** Fails after so many ms: for a race. */
const tooLate = (ms: number, what: string) => wait(ms).then(() => { throw new Error(what); });
async function focused() {
  for (const late = performance.now() + FOCUS_WITHIN; !document.hasFocus();) {
    if (performance.now() > late) throw new Error('the window does not have the focus');
    await nextFrame();
  }
}
async function forestDrawn(late: Promise<never>) {
  const forest = document.querySelector('[data-forest]');
  let isLate = false;
  late.catch(() => { isLate = true; });
  while (!isLate && !forest?.classList.contains('is-ready')) await nextFrame();
}

/** The page's own entrances (its words rising in) are over before anything is seen. */
function finishEntrances() {
  for (const animation of document.getAnimations()) {
    if (animation instanceof CSSAnimation && (animation.effect as KeyframeEffect).target?.matches('.reveal > *, .fade-in')) animation.finish();
  }
}

/** Sets the scene up and shows its first moment. */
async function open(name: string, scene: Promise<{ default: Intro }>, late: Promise<never>): Promise<Player> {
  finishEntrances();
  const { default: intro } = await scene, stage = new Stage();
  let raf = 0, isOver = false, over!: () => void;
  const isOverThen = new Promise<void>((resolve) => { over = resolve; });
  let began = 0, rate = 1, at = 0, playing = false;
  const now = () => Number(document.timeline.currentTime ?? performance.now());
  const time = () => (playing ? Math.min(intro.seconds, ((now() - began) / SECOND) * rate) : at);
  const draw = (t: number) => { for (const frame of stage.frames) frame(t); };
  const end = () => {
    if (isOver) return;
    isOver = true;
    cancelAnimationFrame(raf);
    const isCut = time() < intro.seconds;
    // Skipped: the page is itself at once, and what was drawn over it melts away.
    const last = isCut ? (stage.el.cloneNode(false) as HTMLElement) : null;
    if (last) {
      // What was moving stays as it was when it was cut.
      for (const animation of stage.animations) {
        const target = (animation.effect as KeyframeEffect).target;
        if (target && target !== stage.el && stage.el.contains(target)) { try { animation.commitStyles(); } catch { /* not in the picture */ } }
      }
      last.append(...stage.el.childNodes);
      document.body.append(last);
      last.animate([{ opacity: 1 }, { opacity: 0 }], { duration: SKIP_FADE, fill: 'forwards' }).finished.finally(() => last.remove());
    }
    stage.strike();
    over();
  };
  const step = () => {
    if (isOver || !playing) return;
    const t = time();
    draw(t);
    if (t >= intro.seconds) end();
    else raf = requestAnimationFrame(step);
  };
  const player: Player = {
    name, intro, time, end, over: isOverThen,
    seek(t) {
      // Over is over: an animation given a time again would come back to life, and hide the page's words with it.
      if (isOver) return;
      playing = false;
      cancelAnimationFrame(raf);
      at = Math.max(0, Math.min(intro.seconds, t));
      for (const animation of stage.animations) { animation.pause(); animation.currentTime = at * SECOND; }
      draw(at);
    },
    play(from = 0, speed = 1) {
      if (isOver) return;
      player.seek(from);
      rate = speed;
      began = now() - (from * SECOND) / rate;
      playing = true;
      // Every piece on the one clock, not when the browser gets round to it.
      for (const animation of stage.animations) { animation.playbackRate = rate; animation.play(); animation.startTime = began; }
      raf = requestAnimationFrame(step);
    },
  };
  const begun = (async () => intro.begin(stage))();
  try { await Promise.race([begun, late]); } catch (error) {
    stage.strike();
    // What it still puts up after that comes down too.
    begun.catch(() => {}).then(() => stage.strike());
    throw error;
  }
  player.seek(0);
  return player;
}

function endOnAnyInput(player: Player) {
  const W = innerWidth, H = innerHeight;
  const resized = () => { if (innerWidth !== W || Math.abs(innerHeight - H) > ADDRESS_BAR) player.end(); };
  for (const type of SKIP_EVENTS) addEventListener(type, player.end, { capture: true, passive: true });
  addEventListener('resize', resized);
  document.addEventListener('astro:before-preparation', player.end);
  player.over.then(() => {
    for (const type of SKIP_EVENTS) removeEventListener(type, player.end, { capture: true });
    removeEventListener('resize', resized);
    document.removeEventListener('astro:before-preparation', player.end);
  });
}

function showPage() {
  delete root.dataset.intro;
  delete root.dataset.introOn;
  root.style.removeProperty('--intro-night');
  root.dataset.introOver = '';
}

export async function conduct() {
  clearTimeout((window as any).__introGuard);
  // The guard was quicker: the page is there already.
  if (!('intro' in root.dataset)) return;
  try {
    await visible();
    await focused();
    const late = tooLate(query.has('intro') ? ASKED_READY_WITHIN : READY_WITHIN, 'not ready in time');
    late.catch(() => {});
    const name = root.dataset.intro!, load = SCENES[`./scenes/${name}.ts`];
    if (!load) throw new Error(`no intro "${name}"`);
    // Fetched while the forest draws, not after.
    const scene = load();
    await Promise.race([late, Promise.all([scene, forestDrawn(late), Promise.race([document.fonts.ready, wait(FONTS_WITHIN)])])]);
    const player = await open(name, scene, late);
    (window as any).intro = player;
    for (let i = 0; i < FRAMES_IN_THE_DARK; i++) await nextFrame();
    root.dataset.introOn = '';
    if (query.has('hold')) return;
    if (query.has('review')) (await import('./review')).showBar(player, NAMES);
    else endOnAnyInput(player);
    if (query.has('at')) player.seek(Number(query.get('at')));
    else player.play();
    await player.over;
  } catch (error) { console.warn('no intro:', error); }
  showPage();
}
