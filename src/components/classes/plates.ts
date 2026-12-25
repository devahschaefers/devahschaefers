// The bag, its trunk and what stands by it as bitmaps, for the way there and
// back (why bitmaps: forest/present/bitmap.ts). On the way the bag grows about
// ten times, and a bitmap's lines would grow with it; the pen of this wood
// does not. So the bag is painted at a few sizes, each with the same pen, and
// one gives way to the next as the camera nears it: LEVELS.

import { bitmapOf, MAX_SIDE, whenIdle } from '../forest/present/bitmap';
import inks from '../../styles/ink.css?raw';
import woodInk from '../work/wood.css?raw';
import { BAG_BOX } from './backpack';
import bagInk from './bag.css?raw';

/** Canvas px to a screen px, at most. */
const DENSITY = 2;
/** The trunk, the trees at the side and the limb are long, and quieter. */
const WOOD_DENSITY = 1.35;

/** The sizes the bag is painted at, told by where on the way (`u`) the pen of each is right. */
export const LEVELS = { small: 0.15, shut: 0.45, opening: 0.76, open: 1 } as const;
type Level = keyof typeof LEVELS;
/** Seen from far off, the finest marks would run together. */
const FAINT_FROM_AFAR = '.ink .ink-fine, .ink .stitch { opacity: 0.32; }';

/** Where the bag hangs: its peg on screen, and a unit of its drawing, in screen px. */
export interface Stand { x: number; y: number; unit: number }
/** The window the bitmaps are for, and how many times nearer than in the clearing the bag is. */
export interface Sight { W: number; H: number; zoom: number; near: Stand; nearer: number }

export interface BagPlates {
  key: string;
  /** the shut bag, in one piece */
  small: HTMLCanvasElement; shut: HTMLCanvasElement;
  /** each piece of the bag that opens, at two sizes */
  opening: Map<string, HTMLCanvasElement>; open: Map<string, HTMLCanvasElement>;
  /** the front once more, to go before the notebook */
  rim: HTMLCanvasElement[];
  trunk: HTMLCanvasElement[];
  side: HTMLCanvasElement | null;
  limb: HTMLCanvasElement | null;
  cover: HTMLCanvasElement;
  /** its inside, where the notebook has one page */
  coverInside: HTMLCanvasElement | null;
}

/** The size of the bag follows from the window (stand.css) and is not part of this: measured before its page is there and after, it differs by a hair, and good bitmaps would be thrown away. */
export const keyOf = ({ W, H, zoom }: Sight) => [W, H, zoom.toFixed(3), window.devicePixelRatio].join(' ');

/** What the inks refer to, as it is on this page now. */
function inkStyle(): string {
  const style = getComputedStyle(document.documentElement);
  return ['--forest-ink', '--color-text-muted', '--color-text-secondary', '--color-bg', '--color-pop'].map((name) => `${name}:${style.getPropertyValue(name).trim() || 'inherit'}`).join(';');
}

interface Box { left: number; top: number; width: number; height: number }
const boxOf = (svg: Element): Box => { const [left, top, width, height] = svg.getAttribute('viewBox')!.split(' ').map(Number); return { left, top, width, height }; };

/** Part of a drawing, `box` in its own units, painted `size` screen px to a unit with the pen of the page. */
function paintOne(drawing: string, inkClass: string, box: Box, size: number, most: number, css = ''): Promise<HTMLCanvasElement> {
  const density = Math.min(most, window.devicePixelRatio, MAX_SIDE / (box.width * size), MAX_SIDE / (box.height * size));
  const w = Math.max(1, Math.round(box.width * size * density)), h = Math.max(1, Math.round(box.height * size * density));
  // One screen px of pen is `density` px of the canvas, whatever the drawing's units.
  const pen = `--zoom:${1 / density};--line:${density}px;color:var(--forest-ink, var(--color-text-muted))`;
  return bitmapOf(`<svg xmlns="http://www.w3.org/2000/svg" class="${inkClass}" width="${w}" height="${h}" viewBox="${box.left} ${box.top} ${box.width} ${box.height}" preserveAspectRatio="none" stroke-linecap="round" stroke-linejoin="round" style="${inkStyle()};${pen}"><style>${inks}${woodInk}${bagInk}path{vector-effect:non-scaling-stroke}${css}</style>${drawing}</svg>`, w, h);
}

/** Lay a canvas over the part `box` of the drawing that fills its parent. */
function lay(canvas: HTMLCanvasElement, box: Box, whole: Box): HTMLCanvasElement {
  const share = (part: number, of: number) => `${(part / of) * 100}%`;
  Object.assign(canvas.style, { left: share(box.left - whole.left, whole.width), top: share(box.top - whole.top, whole.height), width: share(box.width, whole.width), height: share(box.height, whole.height) });
  return canvas;
}

/** What is inked of a drawing on the page or on one fetched, without what only wide windows have. */
function inked(svg: Element): string {
  const copy = svg.cloneNode(true) as Element;
  for (const el of copy.querySelectorAll<SVGElement>('[data-from]')) if (Number(el.dataset.from) > window.innerWidth) el.remove();
  return new XMLSerializer().serializeToString(copy).replace(/^<svg[^>]*>|<\/svg>$/g, '');
}

/** The part of each piece of the bag that has something on it, in its units. */
const PIECES: Record<string, Box> = {
  back: { left: -310, top: -100, width: 610, height: 990 },
  'flap-open': { left: -240, top: 15, width: 480, height: 260 },
  contents: { left: -175, top: 80, width: 345, height: 260 },
  front: { left: -250, top: 250, width: 580, height: 650 },
  'flap-closed': { left: -240, top: 170, width: 480, height: 410 },
};
const WHOLE: Box = BAG_BOX;
/** The trunk at two sizes, each as long as the window shows of it from that point of the way (`from`) on: this share of a window above the peg, and below it. */
const TRUNK_SEEN = { above: 0.6, below: 0.95 };
const TRUNK_LEVELS = [{ level: 'shut', from: 0.22 }, { level: 'open', from: 0.68 }] as const;
/** The cover is mostly seen at about this share of its full size: from the bag on, until it has turned. */
const COVER_SEEN = 0.85;
/** From this wide a window on the notebook lies open at two pages (Notebook.astro). */
const SPREAD_FROM = 2520;
/** The trees at the side are seen shrunk (trip/places/classes.ts): this many window heights of them, from the top of the page down. */
const SIDE_SEEN = 1.35;

/**
 * Everything, painted from `page` (the Classes page that is up, or one
 * fetched) and `smallBag`, the bag's drawing in the clearing. Each bitmap has
 * an idle moment of its own; null if, in between, they were no longer `wanted`.
 */
export async function paintBag(page: Element, smallBag: string, sight: Sight, wanted: () => boolean): Promise<BagPlates | null> {
  try { return await paintAll(page, smallBag, sight, async (...what) => {
    await new Promise<void>(whenIdle);
    if (!wanted()) throw NOT_WANTED;
    return paintOne(...what);
  }); } catch (reason) { if (reason === NOT_WANTED) return null; throw reason; }
}
const NOT_WANTED = Symbol('not wanted');

async function paintAll(page: Element, smallBag: string, sight: Sight, paint: typeof paintOne): Promise<BagPlates> {
  const { near, nearer, H, W, zoom } = sight, sizeAt = (level: Level) => near.unit * nearer ** (LEVELS[level] - 1);
  const piece = (name: string) => inked(page.querySelector(`[data-bag-piece="${name}"] > svg`)!);
  const names = Object.keys(PIECES), shutBag = piece('back') + piece('front') + piece('flap-closed');
  const small = lay(await paint(smallBag, 'ink', WHOLE, sizeAt('small'), DENSITY), WHOLE, WHOLE);
  const shut = lay(await paint(shutBag, 'ink', WHOLE, sizeAt('shut'), DENSITY, FAINT_FROM_AFAR), WHOLE, WHOLE);
  const opening = new Map<string, HTMLCanvasElement>(), open = new Map<string, HTMLCanvasElement>();
  for (const name of names) {
    const drawing = piece(name), box = PIECES[name];
    opening.set(name, lay(await paint(drawing, 'ink', box, sizeAt('opening'), DENSITY), box, WHOLE));
    open.set(name, lay(await paint(drawing, 'ink', box, sizeAt('open'), DENSITY), box, WHOLE));
  }
  const rim = [opening, open].map((at) => lay(copyOf(at.get('front')!), PIECES.front, WHOLE));

  const trunkSvg = page.querySelector('[data-bag-part="trunk"] > svg')!, whole = boxOf(trunkSvg), bark = inked(trunkSvg), trunk: HTMLCanvasElement[] = [];
  for (const { level, from } of TRUNK_LEVELS) {
    const seen = H / (near.unit * nearer ** (from - 1)), top = Math.max(whole.top, -seen * TRUNK_SEEN.above), bottom = Math.min(whole.top + whole.height, seen * TRUNK_SEEN.below);
    const box = { left: whole.left, width: whole.width, top, height: bottom - top };
    trunk.push(lay(await paint(bark, 'woods', box, sizeAt(level), WOOD_DENSITY), box, whole));
  }

  let side: HTMLCanvasElement | null = null, limb: HTMLCanvasElement | null = null;
  const sideSvg = page.querySelector('[data-bag-part="side"] > svg'), limbSvg = page.querySelector('[data-bag-part="limb"] > svg');
  if (sideSvg && W >= Number((sideSvg as SVGElement).dataset.shown)) {
    const all = boxOf(sideSvg), box = { ...all, height: Math.min(all.height, (H / zoom) * SIDE_SEEN - all.top) };
    side = lay(await paint(inked(sideSvg), 'woods', box, zoom, WOOD_DENSITY), box, all);
  }
  if (limbSvg && W >= Number((limbSvg as SVGElement).dataset.shown)) limb = lay(await paint(inked(limbSvg), 'woods', boxOf(limbSvg), zoom, WOOD_DENSITY), boxOf(limbSvg), boxOf(limbSvg));

  const paintCard = async (svg: Element) => { const card = boxOf(svg); return lay(await paint(inked(svg), 'ink', card, zoom * COVER_SEEN, DENSITY), card, card); };
  const cover = await paintCard(page.querySelector('[data-cover] > svg')!);
  const coverInside = W < SPREAD_FROM ? await paintCard(page.querySelector('[data-cover-inside] > svg')!) : null;
  return { key: keyOf(sight), small, shut, opening, open, rim, trunk, side, limb, cover, coverInside };
}

function copyOf(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const copy = canvas.cloneNode() as HTMLCanvasElement;
  copy.getContext('2d')!.drawImage(canvas, 0, 0);
  return copy;
}

/** Lay them over the drawings they stand in for; which shows when is the trip's to say, by these names. */
export function layBag(plates: BagPlates, page: Element) {
  const over = (part: Element | null, canvases: (HTMLCanvasElement | null)[], levels: string[]) => {
    if (!part || !canvases[0]) return;
    canvases.forEach((canvas, i) => { canvas!.dataset.level = levels[i] ?? ''; });
    for (const old of part.querySelectorAll(':scope > .plate')) if (!canvases.includes(old as HTMLCanvasElement)) old.remove();
    part.append(...canvases as HTMLCanvasElement[]);
    part.classList.add('has-plate');
  };
  const part = (name: string) => page.querySelector(`[data-bag-part="${name}"]`);
  over(part('far'), [plates.small, plates.shut], ['small', 'shut']);
  for (const [name, canvas] of plates.opening) over(page.querySelector(`[data-bag-piece="${name}"]`), [canvas, plates.open.get(name)!], ['opening', 'open']);
  over(part('rim'), plates.rim, ['opening', 'open']);
  over(part('trunk'), plates.trunk, ['trunkFar', 'trunkNear']);
  over(part('side'), [plates.side], []);
  over(part('limb'), [plates.limb], []);
  over(page.querySelector('[data-cover]'), [plates.cover], []);
  over(page.querySelector('[data-cover-inside]'), [plates.coverInside], []);
}
