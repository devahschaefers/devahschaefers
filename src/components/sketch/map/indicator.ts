// SKETCH. The reading indicator in the EEG post's margin: a fanning neural
// network drawn in flat vector ink that fires down the margin as the post is
// read, from 0 at the head to complete at the foot.
//
// Units: CSS px from the margin's upper-left corner, y down; seconds.

import { clamp } from '../../forest/world/math';
import { planNetwork, sampleAxonAtY, type AxonSegment, type NetworkBand } from './network';
import type { NeuronGeometry } from './neuron';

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
/** Radius of a synaptic bouton at the tip of an axon terminal branch, px. */
const BOUTON_R = 1.55;
/** Radius of each tiny neurotransmitter dot crossing a synaptic cleft, px. */
const CLEFT_DOT_R = 1.15;
/** Radius of the crisp action-potential wavefront dot while traveling down an axon, px. */
const WAVE_TIP_R = 2.15;
/** Duration of the brief synaptic cleft spark when the wavefront crosses a synapse, s. */
const SPARK_DURATION = 0.44;
/** Duration of the subtle concentric firing ring when a neuron soma ignites, s. */
const RING_DURATION = 0.38;
/** Period and travel duration of the quiet ambient impulse gliding into the active reading frontier, s. */
const AMBIENT_CYCLE = 3.2;
const AMBIENT_TRAVEL = 0.72;
/** Normalized length of the short leading impulse highlight on an axon (in pathLength=1 units). */
const IMPULSE_SPAN = 0.14;
/** Distance within which a parked reading frontier keeps the synaptic cleft dots gently visible, px. */
const CLEFT_HOLD_BAND = 11;
/** Vertical fade span over which a neuron soma transitions from dormant to fired as `read` crosses it, px. */
const SOMA_FADE_HALF = 7;

interface AxonView {
  seg: AxonSegment;
  litPath: SVGPathElement;
  impulsePath: SVGPathElement | null;
  tipDot: SVGCircleElement | null;
  arborLit: SVGGElement | null;
  cleftDots: SVGCircleElement[];
  /** Cached last-written states for zero-waste dirty checking. */
  lastOffset: number;
  lastLitOpacity: number;
  lastImpulseOffset: number;
  lastImpulseOpacity: number;
  lastTipX: number;
  lastTipY: number;
  lastTipOpacity: number;
  lastArborOpacity: number;
  lastCleftOpacities: number[];
  /** Countdown (s) for the brief synaptic discharge spark after crossing synapseY. */
  sparkLeft: number;
  /** Whether `read` was already past `synapseY` on the previous frame (edge detector for downward crossing). */
  wasPastSynapse: boolean;
}

interface NeuronView {
  geom: NeuronGeometry;
  recvLit: SVGPathElement | null;
  bodyLit: SVGGElement;
  ring: SVGCircleElement | null;
  lastRecvOpacity: number;
  lastBodyOpacity: number;
  lastRingProgress: number;
  ringLeft: number;
  wasFired: boolean;
}

interface BandView {
  band: NetworkBand;
  axons: AxonView[];
  neurons: NeuronView[];
  state: 'dim' | 'active' | 'lit';
}

const fmt = (n: number) => `${Math.round(n * 10) / 10}`;

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      el.setAttribute(key, value);
    }
  }
  return el;
}

function setOpacityIfChanged(el: SVGElement, prev: number, next: number): number {
  const q = Math.round(next * 100) / 100;
  if (q === prev) return prev;
  el.style.opacity = String(q);
  return q;
}

function setDashOffsetIfChanged(el: SVGPathElement, prev: number, next: number): number {
  const q = Math.round(next * 1000) / 1000;
  if (q === prev) return prev;
  el.style.strokeDashoffset = String(q);
  return q;
}

function buildAxonView(seg: AxonSegment, parent: SVGSVGElement, still: boolean): AxonView {
  // Dormant axon & terminal arbor (static, never mutated after creation).
  parent.append(svgEl('path', { class: 'syn-axon-dim', d: seg.d }));
  if (seg.arbor) {
    const arborD = [seg.arbor.primaryPath, ...seg.arbor.flankPaths].join('');
    parent.append(svgEl('path', { class: 'syn-arbor-dim', d: arborD }));
    for (const [bx, by] of seg.arbor.boutons) {
      parent.append(svgEl('circle', { class: 'syn-bouton-dim', cx: fmt(bx), cy: fmt(by), r: String(BOUTON_R) }));
    }
  }

  // Lit violet axon trace (masked via stroke-dashoffset on pathLength=1).
  const litPath = svgEl('path', { class: 'syn-axon-lit', pathLength: '1', d: seg.d });
  litPath.style.strokeDasharray = '1 1.05';
  litPath.style.strokeDashoffset = '1';
  litPath.style.opacity = '0';
  parent.append(litPath);

  // Short bright impulse highlight (animated only when motion is enabled).
  let impulsePath: SVGPathElement | null = null;
  let tipDot: SVGCircleElement | null = null;
  if (!still) {
    impulsePath = svgEl('path', { class: 'syn-impulse', pathLength: '1', d: seg.d });
    impulsePath.style.strokeDasharray = `${IMPULSE_SPAN} 2`;
    impulsePath.style.strokeDashoffset = '1';
    impulsePath.style.opacity = '0';
    parent.append(impulsePath);

    tipDot = svgEl('circle', { class: 'syn-tip', cx: '0', cy: '0', r: String(WAVE_TIP_R) });
    tipDot.style.opacity = '0';
    parent.append(tipDot);
  }

  let arborLit: SVGGElement | null = null;
  const cleftDots: SVGCircleElement[] = [];
  if (seg.arbor) {
    const arborD = [seg.arbor.primaryPath, ...seg.arbor.flankPaths].join('');
    arborLit = svgEl('g', { class: 'syn-arbor-lit-group' });
    arborLit.style.opacity = '0';
    arborLit.append(svgEl('path', { class: 'syn-arbor-lit', d: arborD }));
    for (const [bx, by] of seg.arbor.boutons) {
      arborLit.append(svgEl('circle', { class: 'syn-bouton-lit', cx: fmt(bx), cy: fmt(by), r: String(BOUTON_R) }));
    }
    parent.append(arborLit);

    for (const [cx, cy] of seg.arbor.cleftDots) {
      const dot = svgEl('circle', { class: 'syn-cleft-dot', cx: fmt(cx), cy: fmt(cy), r: String(CLEFT_DOT_R) });
      dot.style.opacity = '0';
      parent.append(dot);
      cleftDots.push(dot);
    }
  }

  return {
    seg,
    litPath,
    impulsePath,
    tipDot,
    arborLit,
    cleftDots,
    lastOffset: 1,
    lastLitOpacity: 0,
    lastImpulseOffset: 1,
    lastImpulseOpacity: 0,
    lastTipX: NaN,
    lastTipY: NaN,
    lastTipOpacity: 0,
    lastArborOpacity: 0,
    lastCleftOpacities: cleftDots.map(() => 0),
    sparkLeft: 0,
    wasPastSynapse: false,
  };
}

function buildNeuronView(geom: NeuronGeometry, parent: SVGSVGElement, still: boolean): NeuronView {
  const recvD = geom.receiverPaths.join('');
  const dendD = geom.dendritePaths.join('');
  const twigD = geom.twigPaths.join('');

  // Dormant layer (static, never mutated after creation).
  if (recvD || dendD) parent.append(svgEl('path', { class: 'syn-dend-dim', d: `${recvD}${dendD}` }));
  if (twigD) parent.append(svgEl('path', { class: 'syn-twig-dim', d: twigD }));
  parent.append(svgEl('path', { class: 'syn-soma-dim', d: geom.somaPath }));
  parent.append(svgEl('circle', { class: 'syn-halo-dim', cx: fmt(geom.nucleus.x), cy: fmt(geom.nucleus.y), r: fmt(geom.nucleus.haloR) }));
  parent.append(svgEl('circle', { class: 'syn-core-dim', cx: fmt(geom.nucleus.x), cy: fmt(geom.nucleus.y), r: fmt(geom.nucleus.coreR) }));

  // Receiving dendrites light up first, carrying the signal from the cleft down into the soma.
  let recvLit: SVGPathElement | null = null;
  if (recvD) {
    recvLit = svgEl('path', { class: 'syn-dend-lit', d: recvD });
    recvLit.style.opacity = '0';
    parent.append(recvLit);
  }

  // Energized neuron group: soma, nucleus, and radiating dendrites.
  const bodyLit = svgEl('g', { class: 'syn-neuron-lit' });
  bodyLit.style.opacity = '0';
  if (dendD) bodyLit.append(svgEl('path', { class: 'syn-dend-lit', d: dendD }));
  if (twigD) bodyLit.append(svgEl('path', { class: 'syn-twig-lit', d: twigD }));
  bodyLit.append(svgEl('path', { class: 'syn-soma-lit', d: geom.somaPath }));
  bodyLit.append(svgEl('circle', { class: 'syn-halo-lit', cx: fmt(geom.nucleus.x), cy: fmt(geom.nucleus.y), r: fmt(geom.nucleus.haloR) }));
  bodyLit.append(svgEl('circle', { class: 'syn-core-lit', cx: fmt(geom.nucleus.x), cy: fmt(geom.nucleus.y), r: fmt(geom.nucleus.coreR) }));
  parent.append(bodyLit);

  // Subtle concentric ring expanding once as the soma fires (skipped under reduced motion).
  let ring: SVGCircleElement | null = null;
  if (!still) {
    ring = svgEl('circle', {
      class: 'syn-ring',
      cx: fmt(geom.nucleus.x),
      cy: fmt(geom.nucleus.y),
      r: fmt(geom.nucleus.haloR),
    });
    ring.style.transformOrigin = `${fmt(geom.nucleus.x)}px ${fmt(geom.nucleus.y)}px`;
    ring.style.opacity = '0';
    parent.append(ring);
  }

  return {
    geom,
    recvLit,
    bodyLit,
    ring,
    lastRecvOpacity: 0,
    lastBodyOpacity: 0,
    lastRingProgress: -1,
    ringLeft: 0,
    wasFired: false,
  };
}

/** Draws the indicator into `into`, an empty element at the margin's upper-left corner. */
export function drawIndicator(into: HTMLElement, margin: Margin, still: boolean): Indicator {
  into.replaceChildren();
  if (margin.wide < 48 || margin.high < 60) {
    return { step() {} };
  }

  const network = planNetwork(margin);
  const root = document.createElement('div');
  root.className = 'synapse-map';

  const bandViews: BandView[] = network.bands.map((band, bandIdx) => {
    const bandHeight = Math.max(10, band.yMax - band.yMin);
    const svg = svgEl('svg', {
      class: 'synapse-band trail-ink',
      viewBox: `0 ${fmt(band.yMin)} ${fmt(network.wide)} ${fmt(bandHeight)}`,
      width: fmt(network.wide),
      height: fmt(bandHeight),
    });
    svg.style.top = `${fmt(band.yMin)}px`;

    // Connect the very top of the network visually to the base of the EEG head portrait.
    if (bandIdx === 0) {
      svg.append(svgEl('path', { class: 'syn-stub', d: network.portraitStub }));
    }

    // Draw axons beneath somas so hillocks and dendrites overlap cleanly.
    const axons = band.axons.map((seg) => buildAxonView(seg, svg, still));
    const neurons = band.neurons.map((geom) => buildNeuronView(geom, svg, still));

    root.append(svg);
    return { band, axons, neurons, state: 'dim' };
  });

  into.append(root);

  let lastRead = NaN;
  let clock = 0;

  function updateAxon(view: AxonView, read: number, dt: number, ambientPhase: number, isFrontierAxon: boolean): boolean {
    const { seg } = view;
    const fullyLit = read >= seg.yEnd;
    const started = read > seg.yStart + 0.25;
    let animating = false;

    // 1. Lit violet trace along the axon.
    let progress = 0;
    let tipX = 0;
    let tipY = 0;
    if (fullyLit) {
      progress = 1;
      view.lastOffset = setDashOffsetIfChanged(view.litPath, view.lastOffset, 0);
      view.lastLitOpacity = setOpacityIfChanged(view.litPath, view.lastLitOpacity, 1);
    } else if (started) {
      const sample = sampleAxonAtY(seg.samples, read);
      progress = sample.s;
      tipX = sample.x;
      tipY = sample.y;
      view.lastOffset = setDashOffsetIfChanged(view.litPath, view.lastOffset, 1 - progress);
      view.lastLitOpacity = setOpacityIfChanged(view.litPath, view.lastLitOpacity, 1);
    } else {
      view.lastOffset = setDashOffsetIfChanged(view.litPath, view.lastOffset, 1);
      view.lastLitOpacity = setOpacityIfChanged(view.litPath, view.lastLitOpacity, 0);
    }

    // 2. Leading action-potential tip dot and short bright impulse gleam (motion enabled only).
    if (!still && view.tipDot && view.impulsePath) {
      if (started && !fullyLit && progress > 0.01) {
        const qx = Math.round(tipX * 10) / 10;
        const qy = Math.round(tipY * 10) / 10;
        if (qx !== view.lastTipX || qy !== view.lastTipY) {
          view.lastTipX = qx;
          view.lastTipY = qy;
          view.tipDot.style.transform = `translate(${qx}px, ${qy}px)`;
        }
        view.lastTipOpacity = setOpacityIfChanged(view.tipDot, view.lastTipOpacity, 1);

        // Short leading gleam riding right behind the wavefront tip (clamped so it never passes `progress`).
        const head = Math.max(0, progress - IMPULSE_SPAN * 0.85);
        view.lastImpulseOffset = setDashOffsetIfChanged(view.impulsePath, view.lastImpulseOffset, -head);
        view.lastImpulseOpacity = setOpacityIfChanged(view.impulsePath, view.lastImpulseOpacity, 0.85);
      } else {
        view.lastTipOpacity = setOpacityIfChanged(view.tipDot, view.lastTipOpacity, 0);
        // Subtle periodic impulse shooting down the lit axon immediately leading into the active reading point.
        if (isFrontierAxon && fullyLit && ambientPhase >= 0 && ambientPhase <= 1) {
          const head = ambientPhase * (1 + IMPULSE_SPAN) - IMPULSE_SPAN;
          const fade = Math.sin(ambientPhase * Math.PI);
          view.lastImpulseOffset = setDashOffsetIfChanged(view.impulsePath, view.lastImpulseOffset, -head);
          view.lastImpulseOpacity = setOpacityIfChanged(view.impulsePath, view.lastImpulseOpacity, fade * 0.72);
          animating = true;
        } else {
          view.lastImpulseOpacity = setOpacityIfChanged(view.impulsePath, view.lastImpulseOpacity, 0);
        }
      }
    }

    // 3. Terminal arbor + rounded boutons light up as the signal reaches the end of the axon.
    if (view.arborLit) {
      const arborAlpha = clamp((read - (seg.yEnd - 12)) / 10, 0, 1);
      view.lastArborOpacity = setOpacityIfChanged(view.arborLit, view.lastArborOpacity, arborAlpha);
    }

    // 4. Synaptic cleft discharge sparks when crossing `synapseY` near the frontier (skip off-screen scrollbar jumps).
    if (seg.synapseY !== undefined && view.cleftDots.length > 0) {
      const past = read >= seg.synapseY;
      if (past && !view.wasPastSynapse && !still && read - seg.synapseY < 90) {
        view.sparkLeft = SPARK_DURATION;
      }
      view.wasPastSynapse = past;

      if (view.sparkLeft > 0) {
        view.sparkLeft = Math.max(0, view.sparkLeft - dt);
        animating = true;
      }

      const parkedNear = Math.abs(read - seg.synapseY) <= CLEFT_HOLD_BAND && read > 1;
      const sparkProgress = view.sparkLeft > 0 ? 1 - view.sparkLeft / SPARK_DURATION : -1;

      for (let i = 0; i < view.cleftDots.length; i++) {
        let alpha = 0;
        if (sparkProgress >= 0) {
          // Staggered sequential flash across the 3 tiny dots bridging the cleft.
          const peak = 0.2 + i * 0.22;
          const dist = Math.abs(sparkProgress - peak);
          alpha = clamp(1 - dist * 2.6, 0, 1);
        } else if (parkedNear) {
          alpha = still ? 0.8 : 0.72;
        }
        view.lastCleftOpacities[i] = setOpacityIfChanged(view.cleftDots[i], view.lastCleftOpacities[i], alpha);
      }
    }

    return animating;
  }

  function updateNeuron(view: NeuronView, read: number, dt: number): boolean {
    const { geom } = view;
    let animating = false;

    // Receiving dendrite ignites right after the synaptic cleft.
    if (view.recvLit) {
      const recvAlpha = clamp((read - (geom.yTop + 2)) / 14, 0, 1);
      view.lastRecvOpacity = setOpacityIfChanged(view.recvLit, view.lastRecvOpacity, recvAlpha);
    }

    // Soma, nucleus, and radiating dendrites energize smoothly as `read` crosses the soma center.
    const bodyAlpha = clamp((read - (geom.y - SOMA_FADE_HALF)) / (SOMA_FADE_HALF * 2), 0, 1);
    view.lastBodyOpacity = setOpacityIfChanged(view.bodyLit, view.lastBodyOpacity, bodyAlpha);

    const fired = read >= geom.y;
    if (fired && !view.wasFired && !still && read - geom.y < 90) {
      view.ringLeft = RING_DURATION;
    }
    view.wasFired = fired;

    if (!still && view.ring) {
      if (view.ringLeft > 0) {
        view.ringLeft = Math.max(0, view.ringLeft - dt);
        const p = 1 - view.ringLeft / RING_DURATION;
        const qp = Math.round(p * 100) / 100;
        if (qp !== view.lastRingProgress) {
          view.lastRingProgress = qp;
          const scale = 1 + qp * 1.15;
          view.ring.style.transform = `scale(${scale.toFixed(2)})`;
          view.ring.style.opacity = ((1 - qp) * 0.75).toFixed(2);
        }
        animating = true;
      } else if (view.lastRingProgress !== -1) {
        view.lastRingProgress = -1;
        view.ring.style.opacity = '0';
      }
    }

    return animating;
  }

  function step(dt: number, read: number, top: number) {
    const clampedRead = clamp(read, 0, margin.high);
    const readChanged = Number.isNaN(lastRead) || Math.abs(clampedRead - lastRead) >= 0.05;
    lastRead = clampedRead;
    if (!still) clock += dt;

    // Quiet ambient impulse glides once per AMBIENT_CYCLE along the lit axon just above `read` (never at read = 0 or foot).
    const allowAmbient = !still && clampedRead > 18 && clampedRead < margin.high - 4;
    const cyclePos = clock % AMBIENT_CYCLE;
    const ambientPhase = allowAmbient && cyclePos < AMBIENT_TRAVEL ? cyclePos / AMBIENT_TRAVEL : -1;
    // Keep ambient impulse strictly inside the visible window above `read`.
    const ambientMinY = Math.max(0, Math.min(clampedRead - 230, top));

    for (const bv of bandViews) {
      const aboveRead = clampedRead > bv.band.activeEnd + 16;
      const belowRead = clampedRead < bv.band.activeStart - 16;

      // Fast skip: bands already settled completely above or below `read` do zero work even while scrolling.
      if (bv.state === 'dim' && belowRead) continue;
      const bandNeedsAmbient =
        ambientPhase >= 0 &&
        bv.band.activeEnd >= ambientMinY &&
        bv.band.activeStart <= clampedRead;
      if (bv.state === 'lit' && aboveRead && !bandNeedsAmbient) continue;
      if (!readChanged && bv.state !== 'active' && !bandNeedsAmbient) continue;

      let stillAnimating = false;
      for (const ax of bv.axons) {
        const isFrontier =
          bandNeedsAmbient &&
          ax.seg.yEnd <= clampedRead + 8 &&
          ax.seg.yEnd >= clampedRead - 210 &&
          ax.seg.yStart >= ambientMinY - 40;
        if (updateAxon(ax, clampedRead, dt, ambientPhase, isFrontier)) {
          stillAnimating = true;
        }
      }
      for (const nv of bv.neurons) {
        if (updateNeuron(nv, clampedRead, dt)) {
          stillAnimating = true;
        }
      }

      if (stillAnimating) {
        bv.state = 'active';
      } else if (aboveRead) {
        bv.state = 'lit';
      } else if (belowRead) {
        bv.state = 'dim';
      } else {
        bv.state = 'active';
      }
    }
  }

  return { step };
}
