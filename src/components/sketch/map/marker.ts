// SKETCH. Who goes down the trail. The hiker of the EEG post wears the cap and
// really walks; the resume post's trail is drawn by a pencil.
//
// Units: CSS px, the origin on the trail, y down.
const HIP = -12.5, THIGH = 6.4, SHIN = 6.4, SHOULDER = -20;
/** At rest the arms hang and sway this much, radians, about once in so many seconds. */
const SWAY = 0.13, BREATH = 3.4;

/** Both legs and arms `stride` radians into the walk. `going`: 1 in full walk, 0 when they stand; `clock`: seconds. */
export function limbs(stride: number, going: number, clock: number): { near: string; far: string } {
  const one = (phase: number, stands: number) => {
    const thigh = going * 0.5 * Math.sin(phase) + (1 - going) * stands, knee = 0.12 + going * 0.75 * Math.max(0, Math.cos(phase + 0.35)), shin = thigh - knee;
    const kx = Math.sin(thigh) * THIGH, ky = HIP + Math.cos(thigh) * THIGH, fx = kx + Math.sin(shin) * SHIN, fy = ky + Math.cos(shin) * SHIN;
    const arm = -0.55 * going * Math.sin(phase) + (1 - going) * SWAY * Math.sin((clock * Math.PI * 2) / BREATH);
    return `M0 ${HIP}L${kx.toFixed(1)} ${ky.toFixed(1)}L${fx.toFixed(1)} ${fy.toFixed(1)}l2.6 0.3M0.5 ${SHOULDER}l${(Math.sin(arm) * 5).toFixed(2)} ${(Math.cos(arm) * 5).toFixed(2)}l${(Math.sin(arm + 0.7) * 4).toFixed(2)} ${(Math.cos(arm + 0.7) * 4).toFixed(2)}`;
  };
  return { near: one(stride, 0.16), far: one(stride + Math.PI, -0.1) };
}

export const HIKER = `<g data-hiker><path data-far class="thin"/><path class="leafy" d="M-1.5 -21.5H-6Q-7.5 -21 -7.5 -18V-13.5H-1.5Z"/><path class="leafy" d="M-2 -21.5Q0 -23 2.2 -21.5L2.4 -12H-2.2Z"/><circle class="leafy" cx="0.8" cy="-26.5" r="4"/><path class="cap" d="M-3.2 -26Q-3.6 -31 0.8 -31Q5 -31 4.9 -27.2Z"/><path class="thin" d="M-1.5 -29.5l-3 -1.5M1 -31v-2.5M3.7 -30l2 -2"/><path data-near/></g>`;
export const PENCIL = '<g data-pencil><path class="violet" d="M0 0L2.6 -8.4L18 -30L24 -25.7L8.6 -4.1Z"/><path class="violet" d="M2.6 -8.4L8.6 -4.1M18 -30L24 -25.7M20.2 -33L26.2 -28.7L24 -25.7L18 -30Z"/><path class="tip" d="M0 0L1 -3.3L3.3 -1.6Z"/></g>';
