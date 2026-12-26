// SKETCH. The reading indicator in the EEG post's margin: a network of nerve cells
// in flat ink. A signal runs down it as the post is read, from 0 at the head to
// the last cell at the end.
//
// Units: CSS px from the margin's upper-left corner, y down; seconds.

import { clamp } from '../../forest/world/math';
import { planNetwork, strandAtY, type NetworkBand, type Signal, type Strand } from './network';
import type { NeuronGeometry } from './neuron';
import type { Tuft } from './tuft';

/** What there is to know about the margin. */
export interface Margin {
  /** Its width, and the height the indicator runs over: 0 is the head of the post, `high` is where it is read to the end. */
  wide: number;
  high: number;
  /** The middle of the foot of the portrait at the head of the post, just above the margin. */
  portrait: { x: number; y: number };
  /** The drawings that lie in the margin, from the top down. Each covers this box. */
  drawings: readonly { left: number; right: number; top: number; foot: number }[];
}

export interface Indicator {
  /** Called every frame. `read`: how far down the post is read, 0 to `high`; it follows the scroll, softened a little. `top`: where the window's upper edge is. */
  step: (dt: number, read: number, top: number) => void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
/** The bright point where the signal is, px. */
const SIGNAL_R = 2.15;
/** The bright stretch behind it, as a part of the strand's length. */
const GLEAM = 0.14;
/** The ring that goes out from a cell as it fires: how long it takes, s, and how much it grows. */
const RING_TIME = 0.38;
const RING_GROWS = 1.15;
/** Only a cell this near the reader rings, px, so a jump down the page does not set them all off. */
const RING_NEAR = 90;
/** While the page rests, a gleam runs down to the reader once in this time, and takes this long, s. */
const REST_EVERY = 3.2;
const REST_RUN = 0.72;
/** The strands it runs down end within this distance above the reader, px. */
const REST_REACH = 210;
/** A slice of the network this far from the reader has nothing left to do, px. */
const SETTLED = 16;

const tenth = (n: number) => `${Math.round(n * 10) / 10}`;

function draw<K extends keyof SVGElementTagNameMap>(into: SVGElement, tag: K, attributes: Record<string, string>): SVGElementTagNameMap[K] {
  const mark = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) mark.setAttribute(name, value);
  into.append(mark);
  return mark;
}

/** Sets one style of a mark, and only when it changes: Firefox repaints for every write, changed or not. */
function styleOf(mark: SVGElement, name: 'opacity' | 'strokeDashoffset' | 'transform', now: string) {
  mark.style[name] = now;
  return (next: string) => { if (next !== now) mark.style[name] = now = next; };
}
const share = (n: number) => String(Math.round(n * 100) / 100);
const along = (n: number) => String(Math.round(n * 1000) / 1000);

/** Moves on by `dt` with the post read down to `read`. `rest` is how far the resting gleam has run, or -1. */
type Step = (read: number, dt: number, rest: number) => void;

/** A line of ink, and the bright stretch that runs down it. */
function drawStrand({ d, samples, yStart, yEnd, weight }: Strand, unlit: SVGElement, lit: SVGElement, still: boolean): Step {
  draw(unlit, 'path', { class: `syn-axon-dim ${weight}`, d });
  const line = (cls: string, dash: string) => {
    const path = draw(lit, 'path', { class: cls, pathLength: '1', d });
    path.style.strokeDasharray = dash;
    return { shown: styleOf(path, 'opacity', '0'), offset: styleOf(path, 'strokeDashoffset', '1') };
  };
  const ink = line(`syn-axon-lit ${weight}`, '1 1.05');
  const gleam = weight !== 'back' && !still ? line('syn-impulse', `${GLEAM} 2`) : null;

  return (read, _dt, rest) => {
    const done = read >= yEnd, { s } = strandAtY(samples, read);
    ink.shown(read > yStart ? '1' : '0');
    ink.offset(along(done ? 0 : 1 - s));
    if (!gleam) return;
    if (read > yStart && !done) {
      gleam.offset(along(-Math.max(0, s - GLEAM)));
      gleam.shown('0.85');
    } else if (done && rest >= 0 && yEnd > read - REST_REACH) {
      gleam.offset(along(GLEAM - rest * (1 + GLEAM)));
      gleam.shown(share(Math.sin(rest * Math.PI) * 0.72));
    } else gleam.shown('0');
  };
}

/** The bright point of a signal, on its way from one cell to the next. */
function drawSignal({ samples, yStart, yEnd }: Signal, lit: SVGElement): Step {
  const point = draw(lit, 'circle', { class: 'syn-tip', r: String(SIGNAL_R) });
  const shown = styleOf(point, 'opacity', '0'), at = styleOf(point, 'transform', 'none');
  return (read) => {
    const running = read > yStart && read < yEnd;
    shown(running ? '1' : '0');
    if (!running) return;
    const { x, y } = strandAtY(samples, read);
    at(`translate(${tenth(x)}px, ${tenth(y)}px)`);
  };
}

/** The fork in an arm. It comes alight all together as the signal comes by. */
function drawTuft({ stem, twigs, yTop, yFoot }: Tuft, unlit: SVGElement, lit: SVGElement): Step {
  const both = (into: SVGElement, state: 'dim' | 'lit') => {
    draw(into, 'path', { class: `syn-axon-${state} twig`, d: twigs });
    draw(into, 'path', { class: `syn-axon-${state} back`, d: stem });
  };
  both(unlit, 'dim');
  const fired = draw(lit, 'g', {});
  both(fired, 'lit');
  const shown = styleOf(fired, 'opacity', '0');
  return (read) => shown(share(clamp((read - yTop) / (yFoot - yTop), 0, 1)));
}

/** A cell. It fires as the signal comes down its arms into the middle. */
function drawNeuron({ x, y, yTop, somaPath, nucleus }: NeuronGeometry, unlit: SVGElement, lit: SVGElement, still: boolean): Step {
  const spot = { cx: tenth(nucleus.x), cy: tenth(nucleus.y) };
  const body = (into: SVGElement, state: 'dim' | 'lit') => {
    draw(into, 'path', { class: `syn-soma-${state}`, d: somaPath });
    draw(into, 'circle', { class: `syn-halo-${state}`, ...spot, r: tenth(nucleus.haloR) });
    draw(into, 'circle', { class: `syn-core-${state}`, ...spot, r: tenth(nucleus.coreR) });
  };
  body(unlit, 'dim');
  const fired = draw(lit, 'g', {});
  body(fired, 'lit');
  const firedShown = styleOf(fired, 'opacity', '0');
  const ring = still ? null : draw(lit, 'circle', { class: 'syn-ring', ...spot, r: tenth(nucleus.haloR) });
  if (ring) ring.style.transformOrigin = `${tenth(x)}px ${tenth(y)}px`;
  const ringShown = ring && styleOf(ring, 'opacity', '0'), ringSize = ring && styleOf(ring, 'transform', 'none');
  let ringLeft = 0, before = NaN;

  return (read, dt) => {
    firedShown(share(clamp((read - yTop) / (y - yTop), 0, 1)));
    if (!ringShown || !ringSize) return;
    if (before < y && read >= y && read - y < RING_NEAR) ringLeft = RING_TIME;
    before = read;
    ringLeft = Math.max(0, ringLeft - dt);
    const gone = 1 - ringLeft / RING_TIME;
    ringShown(share((1 - gone) * 0.75));
    if (ringLeft) ringSize(`scale(${share(1 + gone * RING_GROWS)})`);
  };
}

function drawBand(band: NetworkBand, wide: number, stub: string | null, still: boolean) {
  const top = stub ? Math.min(-20, band.yMin) : band.yMin - 4, high = band.yMax + 4 - top;
  const picture = document.createElementNS(SVG_NS, 'svg');
  picture.setAttribute('class', 'synapse-band trail-ink');
  picture.setAttribute('viewBox', `0 ${tenth(top)} ${tenth(wide)} ${tenth(high)}`);
  picture.setAttribute('width', tenth(wide));
  picture.setAttribute('height', tenth(high));
  picture.style.top = `${tenth(top)}px`;
  if (stub) draw(picture, 'path', { class: 'syn-stub', d: stub });
  const unlit = draw(picture, 'g', {}), lit = draw(picture, 'g', {});
  const steps = [
    ...band.strands.map((strand) => drawStrand(strand, unlit, lit, still)),
    ...band.tufts.map((tuft) => drawTuft(tuft, unlit, lit)),
    ...band.neurons.map((neuron) => drawNeuron(neuron, unlit, lit, still)),
    ...(still ? [] : band.signals.map((signal) => drawSignal(signal, lit))),
  ];
  // Beyond these heights everything in the slice is wholly unlit, or wholly lit with nothing left to run.
  return { picture, steps, from: band.yMin - SETTLED, to: band.yMax + REST_REACH + SETTLED, settled: '' };
}

/** Draws the indicator into `into`, an empty element at the margin's upper-left corner. */
export function drawIndicator(into: HTMLElement, margin: Margin, still: boolean): Indicator {
  into.replaceChildren();
  // On a phone the margin is not there.
  if (margin.wide < 48 || margin.high < 60) return { step() {} };

  const network = planNetwork(margin), root = document.createElement('div');
  root.className = 'synapse-map';
  const bands = network.bands.map((band, i) => drawBand(band, network.wide, i === 0 ? network.portraitStub : null, still));
  root.append(...bands.map(({ picture }) => picture));
  into.append(root);

  let clock = 0;
  return {
    step(dt, read) {
      clock += dt;
      const run = (clock % REST_EVERY) / REST_RUN, rest = !still && run < 1 && read < margin.high - 1 ? run : -1;
      for (const band of bands) {
        const settled = read < band.from ? 'unlit' : read > band.to ? 'lit' : '';
        if (settled && settled === band.settled) continue;
        band.settled = settled;
        for (const step of band.steps) step(read, dt, rest);
      }
    },
  };
}
