// The page's side of the forest (Forest.astro runs this): it measures the
// page, starts the scene (in a worker where the browser can hand it canvases,
// else here, through the same messages), makes the canvases the scene asks
// for and places them where it says, and passes on the pointer, clicks,
// scrolling, pinch zoom, the tab going away, and the dev hooks.

import { BOX, DEFAULT_GL_TILE, Show, type SlotName } from './tile';
import { cpuComposited, measurePage, placeOf, saveTier, savedTier, scrollMax, CLEARING } from './page';
import { makePlates } from './plates';
import { readPalette } from '../paint/palette';
import type { CallName, FromScene, ToScene } from './protocol';
import type { StillScenery } from '../scene';
import type { Overrides, Season, WeatherKind } from '../world/weather';

/** A pinch has settled once the visual viewport has been still this long, ms. */
const PINCH_SETTLED_MS = 200;
/** A resize is measured once the window has been still this long, ms. */
const RESIZE_SETTLED_MS = 160;

/** The owl sits on the name this long before it flies to the signpost, ms. */
const OWL_WAITS_MS = 1700;

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// The scene draws in a worker wherever the browser can hand it canvases,
// so a slow frame (Firefox often rasterises canvas on the CPU) never holds
// up scrolling, links or text. Otherwise it runs here, through the same
// messages.
interface Driver { stage: HTMLElement; worker: Worker | null; send(m: ToScene): void; end(): void }
let driver: Driver | null = null;

// ── The page's side of the drawing: the SVG trunks, and the canvases the
//    scene draws on, made when it asks and placed where it says. Everything
//    the scene sends is in screen px; inside the zoomed <html> a CSS px is
//    `zoom` screen px.
let zoom = 1, stageH = 0;
function measureZoom() {
  // The fixed layer's rect is in screen px and its computed width in CSS
  // px (unrounded, unlike offsetWidth).
  const el = document.querySelector<HTMLElement>('[data-forest]');
  const css = el ? parseFloat(getComputedStyle(el).width) : 0;
  const r = el?.getBoundingClientRect();
  zoom = r && css ? r.width / css : 1;
  stageH = r ? r.height : 0;
}

function showSvg(scenery: StillScenery) {
  measureZoom();
  if (!driver) return;
  const r = driver.stage.getBoundingClientRect(), viewBox = `0 0 ${Math.round(r.width)} ${Math.round(r.height)}`;
  const show = (selector: string, markup: string) => {
    const svg = document.querySelector<SVGSVGElement>(selector);
    svg?.setAttribute('viewBox', viewBox);
    if (svg) svg.innerHTML = markup;
  };
  show('[data-forest-trunks]', scenery.trunks);
  show('[data-forest-belongings]', scenery.belongings);
  for (const [layer, markup] of Object.entries(scenery.wood)) show(`[data-wood="${layer}"]`, markup);
  if (!reduceMotion) makePlates();
  document.dispatchEvent(new CustomEvent('forest:drawn'));
}

/** The canvases, by the id the scene knows them by, and where each was last put. */
const canvases = new Map<number, HTMLCanvasElement>();
const boxOf = new Map<number, Float32Array>();
let nextCanvas = 0;

/** The scene wants more canvases in some slots: make them and hand them over. */
function grow(want: [SlotName, number][]) {
  if (!driver) return;
  const got: [SlotName, number, HTMLCanvasElement | OffscreenCanvas][] = [];
  for (const [slot, n] of want) {
    const holder = document.querySelector<HTMLElement>(`[data-slot="${slot}"]`);
    if (!holder) continue;
    for (let i = 0; i < n; i++) {
      const c = document.createElement('canvas');
      c.className = 'forest-tile';
      c.width = c.height = 1;
      const id = nextCanvas++;
      canvases.set(id, c);
      holder.append(c);
      got.push([slot, id, driver.worker ? c.transferControlToOffscreen() : c]);
    }
  }
  if (driver.worker) driver.worker.postMessage({ type: 'canvases', got }, got.map((g) => g[2] as OffscreenCanvas));
  // On the page, not inside the frame that asked.
  else { const d = driver; setTimeout(() => d.send({ type: 'canvases', got })); }
}

// A canvas is laid out at its bitmap's size in CSS px and scaled down by a
// transform, not sized in CSS px: layout rounds lengths (to 1/64 px), and
// under a zoom like 1.35 that would stretch the bitmap a fraction of a
// pixel and blur it. Transforms are not rounded.
function place(id: number) {
  const el = canvases.get(id), b = boxOf.get(id);
  if (!el || !b) return;
  const [, x, y, w, h, show, scale] = b;
  const st = el.style, z = zoom;
  if (show === Show.Hidden) { st.visibility = 'hidden'; return; }
  st.visibility = 'visible';
  if (show === Show.Stretch) { st.cssText = 'width:100%;height:100%;visibility:visible'; return; }
  const k1 = 1 / (z * scale);
  st.width = `${Math.round(w * scale)}px`;
  st.height = `${Math.round(h * scale)}px`;
  // Anchored to the bottom: y is the bottom edge's height above the
  // stage's, which can change under the scene (a phone's address bar).
  // Placed from the top all the same, on a whole device pixel: laid out
  // with bottom:0 the canvas starts a fraction of a pixel off the grid
  // under a zoom, and is resampled a pixel soft.
  const top = show === Show.Bottom ? Math.round((stageH - y - h) * scale) / scale : y;
  st.top = '0'; st.transformOrigin = '0 0';
  st.transform = `translate(${x / z}px, ${top / z}px) scale(${k1})`;
}
function placeAll(boxes: Float32Array) {
  for (let i = 0; i < boxes.length; i += BOX) {
    const id = boxes[i];
    boxOf.set(id, boxes.slice(i, i + BOX));
    place(id);
  }
}

// The scene only reuses a canvas this page has hidden, and only draws
// somewhere new on a canvas this page has hidden: a worker's canvas shows
// what it draws at once, while a move made here shows in a later frame. So
// say when a frame message's changes are on screen: the next frame paints
// them, and by the one after it they are there.
let placedSeq = 0, placing = false;
function placed(seq: number) {
  placedSeq = seq;
  if (placing) return;
  placing = true;
  requestAnimationFrame(() => {
    const s = placedSeq;
    requestAnimationFrame(() => {
      placing = false;
      send({ type: 'placed', seq: s });
      if (placedSeq > s) placed(placedSeq);
    });
  });
}

// ── Pinch zoom magnifies the page without changing devicePixelRatio; it
//    shows as the visual viewport's scale. Tell the scene as it moves (at
//    most once a frame), and once more when it has settled, which is when
//    the scene draws what is in view at the magnification.
let viewTimer = 0, viewFrame = 0;
function sendViewport(settled: boolean) {
  const v = window.visualViewport;
  if (!v) return;
  send({ type: 'viewport', v: { scale: v.scale, x: v.offsetLeft, y: v.offsetTop, w: v.width, h: v.height, settled } });
}
function onViewport() {
  if (!viewFrame) viewFrame = requestAnimationFrame(() => { viewFrame = 0; sendViewport(false); });
  window.clearTimeout(viewTimer);
  viewTimer = window.setTimeout(() => sendViewport(true), PINCH_SETTLED_MS);
}

// ── What comes back: the night's ink for the DOM wood, the tier to keep,
//    the first frame, answers to the dev hooks.
let lastInk = '', lastDimming = '';
let lastDpr = window.devicePixelRatio;
const replies = new Map<number, (v: unknown) => void>();
let nextId = 0;
function receive(m: FromScene) {
  if (m.type === 'ink') {
    const root = document.documentElement.style;
    if (m.ink !== lastInk) root.setProperty('--forest-ink', (lastInk = m.ink));
    if (m.dimming !== lastDimming) root.setProperty('--forest-lm', (lastDimming = m.dimming));
  } else if (m.type === 'frame') {
    // A density change the media query missed (some emulators change it
    // without telling): catch it here, it costs a compare.
    if (window.devicePixelRatio !== lastDpr) { lastDpr = window.devicePixelRatio; relayout(); }
    if (m.boxes) { placeAll(m.boxes); placed(m.seq); }
    if (m.haze >= 0) {
      const el = document.querySelector<HTMLElement>('[data-forest-haze]');
      if (el) el.style.opacity = m.haze.toFixed(3);
    }
  } else if (m.type === 'svg') showSvg(m.svg);
  else if (m.type === 'grow') grow(m.want);
  else if (m.type === 'tier') saveTier(m.t, m.lock);
  else if (m.type === 'ready') {
    // The first frame is on the canvases; let them come up out of the dark
    // rather than pop in over a page that is already there.
    for (const el of document.querySelectorAll('[data-forest], [data-forest-front]')) el.classList.add('is-ready');
    hasDrawn = true;
    onAway();
    watchOwl();
  } else if (m.type === 'owl-landed') document.dispatchEvent(new CustomEvent('forest:owl-landed'));
  else if (m.type === 'reply') {
    replies.get(m.id)?.(m.v);
    replies.delete(m.id);
  }
}

function call(name: CallName, ...args: unknown[]): Promise<unknown> {
  if (!driver) return Promise.resolve(undefined);
  const id = ++nextId;
  return new Promise((resolve) => {
    replies.set(id, resolve);
    driver!.send({ type: 'call', id, name, args });
  });
}

function send(m: ToScene) { driver?.send(m); }

async function start(stage: HTMLElement) {
  measureZoom();
  canvases.clear(); boxOf.clear();
  const pal = readPalette();
  document.querySelector<HTMLElement>('[data-forest-haze]')?.style.setProperty('--haze', `${pal.inkSoftRGB.r},${pal.inkSoftRGB.g},${pal.inkSoftRGB.b}`);
  const init = {
    type: 'init' as const, reduce: reduceMotion, pal, page: measurePage(stage, owlWaits),
    saved: savedTier(), cpu: cpuComposited(), overrides: { ...overrides }, run: !away, canopy, step, clearing: placeOf() === CLEARING,
  };
  if ('transferControlToOffscreen' in HTMLCanvasElement.prototype && typeof Worker !== 'undefined') {
    try {
      const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<FromScene>) => receive(e.data);
      // The driver first: the scene's first messages (the SVG, canvases wanted) need it.
      driver = { stage, worker, send: (m) => worker.postMessage(m), end: () => worker.terminate() };
      worker.postMessage({ ...init, offThread: true });
      if (window.visualViewport && window.visualViewport.scale !== 1) sendViewport(true);
      return;
    } catch { /* no worker here: draw on the page */ }
  }
  // The driver is set before the scene's module has loaded, with what is
  // sent meanwhile queued: astro:page-load can arrive during the import, and
  // without a driver it would start a second scene over this one.
  const queued: ToScene[] = [];
  const booting: Driver = { stage, worker: null, send: (m) => queued.push(m), end: () => { queued.length = 0; } };
  driver = booting;
  const { sceneHandler } = await import('./protocol');
  if (driver !== booting) return;
  const handle = sceneHandler(receive);
  driver = { stage, worker: null, send: handle, end: () => handle({ type: 'run', on: false }) };
  handle({ ...init, offThread: false });
  for (const m of queued) handle(m);
  if (window.visualViewport && window.visualViewport.scale !== 1) sendViewport(true);
}

// Dev / screenshot hook, also reachable from the console:
//   forest.hour(21); forest.weather('rain'); forest.season('autumn'); forest.bear()
// or ?forest=hour:21,weather:rain,season:winter. profile/inspect/quality
// return promises (the scene may be in a worker).
const overrides: Overrides = {};
// ?forest=canopy:2d draws the canopy with Canvas2D (as before) instead of
// WebGL2; tile:<px> sets the side of the GPU canopy's grid squares (device px).
const canopy = { gl: true, tile: DEFAULT_GL_TILE };
// step:<fps> moves the forest's clock 1/fps s per drawn frame whatever the
// time between frames, so a test under a fake clock draws the same frames.
let step = 0;
// debug: outline the canvases and show the forest's frame rate, density, painter and memory (debug.ts).
let debug = false;
function readQuery() {
  const q = new URLSearchParams(location.search).get('forest');
  if (!q) return;
  for (const part of q.split(',')) {
    const [k, v] = part.split(':');
    if (k === 'hour') overrides.hour = Number(v);
    else if (k === 'season') overrides.season = v as Season;
    else if (k === 'weather') overrides.weather = v as WeatherKind;
    else if (k === 'canopy') canopy.gl = v !== '2d';
    else if (k === 'tile') canopy.tile = Number(v) || DEFAULT_GL_TILE;
    else if (k === 'debug') debug = true;
    else if (k === 'step') step = Number(v) > 0 ? 1 / Number(v) : 0;
  }
}

function installHooks() {
  const apply = () => send({ type: 'overrides', o: { ...overrides } });
  (window as any).forest = {
    hour: (h?: number) => { if (h === undefined) delete overrides.hour; else overrides.hour = h; apply(); },
    season: (s?: Season) => { if (s === undefined) delete overrides.season; else overrides.season = s; apply(); },
    weather: (w?: WeatherKind) => { if (w === undefined) delete overrides.weather; else overrides.weather = w; apply(); },
    bear: () => call('summonBear'),
    fox: () => call('summonFox'),
    deer: () => call('summonDeer'),
    profile: (flush?: boolean) => call('profile', flush),
    quality: (tier?: number) => call('quality', tier),
    inspect: () => call('inspect'),
    loseGl: () => call('loseGl'),
  };
}

// ── Pointer: grass parts, fireflies gather, the owl and bear look over
function onMove(e: PointerEvent) { send({ type: 'pointer', x: e.clientX, y: e.clientY }); }
function onLeave() { send({ type: 'gone' }); }

// ── Click on empty page: shake a tree, hoot the owl
function onClick(e: MouseEvent) {
  const t = e.target as HTMLElement | null;
  if (t && t.closest('a, button, input, textarea, select, label, [role="button"]')) return;
  send({ type: 'click', x: e.clientX, y: e.clientY });
}

// ── "bears": the bear ambles through. Typing into a field never triggers it.
const SECRET = 'bears';
let typed = '';
function onKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
  if (e.key.length !== 1) return;
  typed = (typed + e.key.toLowerCase()).slice(-SECRET.length);
  if (typed !== SECRET) return;
  typed = '';
  call('summonBear');
}

// ── Away: the tab is hidden, or the visitor went over to another window. The
//    loop stops (the last frame stays up) and CSS animations pause
//    (html.is-away in global.css), so a page left open costs nothing.
//    Going away is what counts, never document.hasFocus(): a page that has
//    just been opened is looked at, and a phone can say it has no focus until
//    it is tapped. On a touch screen only a hidden page is away, for the same
//    reason, and nowhere before the first picture is up.
const isTouch = window.matchMedia('(pointer: coarse)');
let wentElsewhere = false, hasDrawn = false;
const isAway = () => document.hidden || (wentElsewhere && hasDrawn && !isTouch.matches);
let away = isAway();
document.documentElement.classList.toggle('is-away', away);
function onAway() {
  if (isAway() === away) return;
  away = !away;
  document.documentElement.classList.toggle('is-away', away);
  run();
}
/** The scene's loop goes while somebody is looking and nothing else has the picture. */
const isLive = () => !away && !travelling && !held;
function run() {
  send({ type: 'run', on: isLive() });
  watchOwl();
}

// ── The owl first sits on the name, on the home page, and then flies over to
//    the signpost: a visitor's eye goes with it to the ways on from here. Once
//    a load, and only once it has been seen sitting there.
let owlWaits = !reduceMotion, owlTimer = 0;
function watchOwl() {
  window.clearTimeout(owlTimer);
  if (owlWaits && hasDrawn && isLive()) owlTimer = window.setTimeout(sendOwlOff, OWL_WAITS_MS);
}
function sendOwlOff() {
  // An intro is about to begin, or has not taken its cover off yet.
  if ('intro' in document.documentElement.dataset) { watchOwl(); return; }
  owlWaits = false;
  relayout(true);
}

// ── On the way between the clearing and the Work tree (components/trip):
//    the page carries the picture past the camera, and the scene holds its
//    last frame until it is over, so nothing is redrawn while things fly.
let travelling = false;
/** `clearing`: whether it is seen on the way, and once there. */
function onDepart({ clearing }: { clearing: boolean }) {
  // Wherever the owl is, on the way it is on its board.
  if (owlWaits) { owlWaits = false; relayout(); }
  call('settleOwl');
  travelling = true;
  watchOwl();
  send({ type: 'run', on: false });
  send({ type: 'clearing', seen: clearing });
}
function onArrive({ clearing }: { clearing: boolean }) {
  travelling = false;
  send({ type: 'clearing', seen: clearing });
  // The page changed on the way.
  relayout(true);
  run();
}

// ── The intro (components/intro) moves things over and in the clearing: the
//    scene holds its last frame for as long as it is asked to.
let held = false;
function onHold({ on }: { on: boolean }) {
  held = on;
  run();
}

// The page moved under the scene: re-measure (debounced for resizes).
let relayoutTimer = 0;
function relayout(hop = false) {
  if (!driver || travelling) return;
  const z = zoom, h = stageH;
  measureZoom();
  if (z !== zoom || h !== stageH) for (const id of boxOf.keys()) place(id);
  send({ type: 'layout', page: measurePage(driver.stage, owlWaits), hop });
}

// A new screen density without a resize (the window dragged to another
// monitor): measure again, and listen for the next change at the new one.
let dprQuery: MediaQueryList | null = null;
function watchDpr() {
  dprQuery?.removeEventListener('change', onDpr);
  dprQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
  dprQuery.addEventListener('change', onDpr);
}
function onDpr() { watchDpr(); lastDpr = window.devicePixelRatio; relayout(); }
function onResize() {
  // What stands on the ground stays on it while the scene catches up.
  const h = stageH;
  measureZoom();
  if (h !== stageH) for (const [id, b] of boxOf) if (b[5] === Show.Bottom) place(id);
  window.clearTimeout(relayoutTimer);
  relayoutTimer = window.setTimeout(relayout, RESIZE_SETTLED_MS);
}

// Scrolling is walking through the clearing (wind, the woodpecker's climb,
// the owl on the phone plank). Scroll events come at most once a frame.
function onScroll() { send({ type: 'scroll', y: window.scrollY, max: scrollMax() }); }

function bindOnce() {
  document.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerleave', onLeave);
  document.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', onAway);
  window.addEventListener('blur', () => { wentElsewhere = true; onAway(); });
  window.addEventListener('focus', () => { wentElsewhere = false; onAway(); });
  document.addEventListener('forest:bear', () => call('summonBear'));
  document.addEventListener('forest:peck', () => call('peck'));
  document.addEventListener('forest:depart', (e) => onDepart((e as CustomEvent).detail));
  document.addEventListener('forest:arrive', (e) => onArrive((e as CustomEvent).detail));
  document.addEventListener('forest:hold', (e) => onHold((e as CustomEvent).detail));
  window.addEventListener('resize', onResize);
  window.visualViewport?.addEventListener('resize', onViewport);
  window.visualViewport?.addEventListener('scroll', onViewport);
  watchDpr();
  window.addEventListener('scroll', onScroll, { passive: true });
  // The page grew or shrank without the window changing (the Full/TLDR
  // switch, a late image): measure again so the scene knows where the
  // words are now.
  if ('ResizeObserver' in window) new ResizeObserver(onResize).observe(document.documentElement);
}

let firstLoad = true;

function init() {
  const stage = document.querySelector<HTMLElement>('[data-forest]');
  if (!stage) return;
  if (driver && driver.stage === stage) {
    // Persisted across the swap: the loop never stopped, just re-measure
    // the column for the new page. The first page-load only confirms the
    // layout the scene was built on, so the owl stays put instead of hopping.
    relayout(!firstLoad);
    return;
  }
  if (!driver) {
    bindOnce(); readQuery(); installHooks();
    if (debug) import('./debug').then(({ startDebug }) => startDebug({
      boxes: () => boxOf.values(), zoom: () => zoom, stageHeight: () => stageH, inspect: () => call('inspect'),
    }));
  }
  driver?.end();
  driver = null;
  start(stage);
}

// Module scripts run once the document is parsed and its stylesheets are
// in, which is as early as the scene can measure the page. Waiting for
// astro:page-load (the window load event) left the fingerpost and the
// sheet's strings standing in an empty void until every font had arrived.
init();
document.addEventListener('astro:page-load', () => { init(); firstLoad = false; });
// A client-side navigation replaces <html>'s attributes with the new
// page's, which drops the night's ink and the away flag set here; put them
// back before the new page paints.
document.addEventListener('astro:after-swap', () => {
  const root = document.documentElement;
  if (lastInk) root.style.setProperty('--forest-ink', lastInk);
  if (lastDimming) root.style.setProperty('--forest-lm', lastDimming);
  root.classList.toggle('is-away', away);
});
// The plank's words are laid out by their glyph widths, so the owl's perch
// moves when the webfont swaps in.
document.fonts?.ready.then(() => onResize());
