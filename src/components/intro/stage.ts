// What a scene is given to play with: a stage over the page, the places of
// the things in the clearing, and one clock.
//
// The one rule: the picture is a function of the time since the scene began.
// Everything goes through animate() and onFrame(), so that a scene can be
// stopped, scrubbed and filmed, and so that at its end all of it can be taken
// away at once, leaving the page as it would have been.
//
// Units: seconds; places in screen px (as getBoundingClientRect gives them).
// Lengths in CSS are in the page's zoom: screen px / zoom.

const SECOND = 1000;

export interface Box { x: number; y: number; w: number; h: number; cx: number; cy: number }

/** A scene: a file in scenes/ exports one as its default. */
export interface Intro {
  /** what the review bar calls it */
  title: string;
  /** how long it is, s */
  seconds: number;
  /** Sets everything up, for the picture at 0 s to be shown next. What takes long goes here: the page is still dark. */
  begin(stage: Stage): void | Promise<void>;
}

export interface Timing {
  /** when it begins and how long it takes, s */
  at?: number;
  for: number;
  easing?: string;
}

const boxOf = (el: Element): Box => {
  const { left: x, top: y, width: w, height: h } = el.getBoundingClientRect();
  return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
};

export class Stage {
  /** Over the whole page: put what the scene adds in here. */
  readonly el = document.createElement('div');
  readonly W: number;
  readonly H: number;
  /** the page's zoom: screen px per CSS px */
  readonly zoom: number;
  readonly animations: Animation[] = [];
  readonly frames: ((t: number) => void)[] = [];
  private readonly undoing: (() => void)[] = [];

  constructor() {
    this.el.className = 'intro-stage';
    this.el.setAttribute('aria-hidden', 'true');
    document.body.append(this.el);
    const forest = document.querySelector<HTMLElement>('[data-forest]')!, rect = forest.getBoundingClientRect();
    this.W = rect.width;
    this.H = rect.height;
    this.zoom = rect.width / parseFloat(getComputedStyle(forest).width);
    this.forestLives(false);
  }

  get isPhone() { return !matchMedia('(min-width: 1024px)').matches; }

  /**
   * An animation on the scene's clock. It holds its first picture before it
   * begins and its last until the scene is over; then it is cancelled, so the
   * last picture of anything of the page's own must be how the page has it.
   */
  animate(el: Element, keyframes: Keyframe[] | PropertyIndexedKeyframes, { at = 0, for: seconds, easing = 'linear' }: Timing): Animation {
    const animation = el.animate(keyframes, { delay: at * SECOND, duration: seconds * SECOND, easing, fill: 'both' });
    animation.pause();
    this.animations.push(animation);
    return animation;
  }

  /** Called with the time (s) before every frame, for what cannot be an animation. It has to give the same picture for the same time. */
  onFrame(draw: (t: number) => void) { this.frames.push(draw); }

  /** Whatever a scene does to the page otherwise (a class, a style), it says here how to undo. */
  atEnd(undo: () => void) { this.undoing.push(undo); }

  /** An element of the scene's own, on the stage. */
  add<T extends keyof HTMLElementTagNameMap>(tag: T, css = '', className = ''): HTMLElementTagNameMap[T] {
    const el = document.createElement(tag);
    el.style.cssText = css;
    if (className) el.className = className;
    this.el.append(el);
    return el;
  }

  /**
   * Whether the forest lives (sways, walks, glows) during the scene. It is
   * held still from the start, which is what lets the rest move smoothly:
   * drawing it takes most of a frame. Let it go once the picture is calm; it
   * goes on from the very frame it was held at. At the end it lives anyway.
   */
  forestLives(on: boolean) {
    if (on === this.isForestLive) return;
    this.isForestLive = on;
    document.dispatchEvent(new CustomEvent('forest:hold', { detail: { on: !on } }));
  }
  private isForestLive = true;

  /** Something of the page: the first that matches, or null (a phone has no signpost and no book). */
  find(selector: string) { return document.querySelector<HTMLElement | SVGElement>(selector); }

  /** Where the things in the clearing are, on screen. Null: not in this window. */
  places() {
    const at = (selector: string) => { const el = this.find(selector); return el && getComputedStyle(el).display !== 'none' ? boxOf(el) : null; };
    const fire = at('.campfire')!;
    return {
      words: at('[data-words]')!,
      camp: at('[data-stands="camp"]')!,
      /** the campfire's whole drawing, tripod and all; its flames are at `flames` */
      fire,
      flames: { x: fire.cx, y: fire.y + fire.h * FLAMES_DOWN },
      log: at('.perch-log .log svg')!,
      links: at('.perch-log > div'),
      post: at('[data-post]'),
      boards: [...document.querySelectorAll('[data-board]')].map((el) => ({ el: el as HTMLElement, box: boxOf(el) })),
      book: at('[data-belonging="book"]'),
      backpack: at('[data-belonging="backpack"]'),
    };
  }

  /** The scene is over, or skipped. */
  strike() {
    for (const animation of this.animations.splice(0)) animation.cancel();
    this.frames.length = 0;
    for (const undo of this.undoing.splice(0).reverse()) undo();
    this.el.remove();
    this.forestLives(true);
  }
}
/** The flames burn this far down the campfire's drawing. */
const FLAMES_DOWN = 0.8;
