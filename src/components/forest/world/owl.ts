// The owl: sits on a limb (or on the board the page gives it), turns its head
// after the cursor, blinks, hops between boards when the page changes, flies to
// one that is far off (owl-flight.ts), and hoots when clicked. State only; paint/canvas/creatures.ts draws it.
//
// Units: screen px, seconds; the owl's own drawing is in master units (its
// scale is screen px per unit).

import type { Flora } from './flora';
import { clamp, signedNoise } from './math';
import { OwlFlight, type FlightPose } from './owl-flight';

/** Its size on a limb, and on a board (at least BOARD_MIN), per unit of zoom. */
export const LIMB_SCALE = 0.68;
const BOARD_SCALE = 0.5;
const BOARD_MIN = 0.58;
/** A hop takes HOP_SECONDS plus a second per HOP_PX_PER_S px, held to HOP_MIN..HOP_MAX s, and rises HOP_HEIGHT px plus HOP_HEIGHT_PER_PX of the way (times the zoom). */
const HOP_SECONDS = 0.32;
const HOP_PX_PER_S = 600;
const HOP_MIN = 0.36;
const HOP_MAX = 0.7;
const HOP_HEIGHT = 18;
const HOP_HEIGHT_PER_PX = 0.12;
/** A perch that moves less than this (px) is not a hop. */
const PERCH_SLOP = 0.5;
/**
 * Squash through a hop (1 is its own shape): a crouch of CROUCH over the
 * first CROUCH_END of it, a stretch of STRETCH across the flight
 * (FLIGHT_SPAN long), a soft landing of LAND_SQUASH from LAND_START (over
 * LAND_SPAN).
 */
const CROUCH_END = 0.14;
const CROUCH = 0.14;
const FLIGHT_SPAN = 0.7;
const STRETCH = 0.07;
const LAND_START = 0.84;
const LAND_SPAN = 0.16;
const LAND_SQUASH = 0.1;
/** It looks toward the cursor across YAW_REACH of the page; without one it looks about IDLE_YAW at IDLE_YAW_RATE; it turns at YAW_EASE per s. */
export const YAW_REACH = 0.35;
const IDLE_YAW = 0.4;
const IDLE_YAW_RATE = 0.15;
const YAW_EASE = 3;
/** The first blink comes FIRST_BLINK s in; then every BLINK_GAP plus up to BLINK_GAP_SPREAD s. A blink takes BLINK_SECONDS, a double one DOUBLE_BLINK_SECONDS, one in DOUBLE_BLINK_CHANCE. */
const FIRST_BLINK = 2.5;
const BLINK_GAP = 3;
const BLINK_GAP_SPREAD = 6;
const BLINK_SECONDS = 0.26;
const DOUBLE_BLINK_SECONDS = 0.5;
const DOUBLE_BLINK_CHANCE = 0.25;
/** A click within HIT_HALF_WIDTH x HIT_UP / HIT_DOWN hit units (each HIT_UNIT px, times the zoom) of its feet hits it. */
const HIT_UNIT = 11;
const HIT_HALF_WIDTH = 1.4;
const HIT_UP = 4.8;
const HIT_DOWN = 0.5;
/** Down from a flight, it hoots after so many s. */
const HOOTS_AFTER_LANDING = 0.55;
/** A pointer further left than this is none (the page parks it at -9999). */
export const NO_POINTER = -1000;

export class Owl {
  /** where its feet are, screen px */
  x = 0;
  y = 0;
  /** where its head is turned, -1 (left) to 1 */
  yaw = 0;
  /** how shut its eyes are, 0-1 */
  blink = 0;
  /** squashed (under 1) or stretched (over 1) through a hop */
  squash = 1;
  /** when it last hooted, forest s */
  hootAt = -5;
  private nextBlink = FIRST_BLINK;
  /** s into the current blink, or -1 */
  private blinkTime = -1;
  private doubleBlink = false;
  // A perch given by the page (the fingerpost board or the phone plank)
  // instead of a limb, and the hop between two such perches.
  perchSet = false;
  private perchX = 0;
  private perchY = 0;
  private hopFromX = 0;
  private hopFromY = 0;
  /** s into the hop, or -1 */
  private hopTime = -1;
  private hopSeconds = 0.5;
  private hopHeight = 0;
  // The flight it is on, how far into it (s), and how it looks right now.
  private flight: OwlFlight | null = null;
  private flightTime = 0;
  inFlight: FlightPose | null = null;
  /** s until it hoots, or -1 */
  private hootsIn = -1;
  private point = new Float32Array(2);

  /** `landed`: called when it comes down from a flight. */
  constructor(private flora: Flora, private landed: () => void) {}

  /** Where it is and how big: [x, y, scale], or null with no perch. */
  place(): [number, number, number] | null {
    const F = this.flora, zoom = F.layout.zoom;
    if (!this.perchSet && F.owlBough < 0) return null;
    return [this.x, this.y, this.perchSet ? Math.max(BOARD_MIN, zoom * BOARD_SCALE) : zoom * LIMB_SCALE];
  }

  /**
   * Put it on a perch the page chose (screen px, the point its feet stand
   * on). With `hop` it jumps there from where it is; without, it is simply
   * there (first paint, resize, or the plank scrolling under it).
   */
  setPerch(x: number, y: number, hop: boolean) {
    const zoom = this.flora.layout.zoom;
    const was = this.perchSet;
    this.perchSet = true;
    const moved = Math.abs(x - this.perchX) > PERCH_SLOP || Math.abs(y - this.perchY) > PERCH_SLOP;
    this.perchX = x; this.perchY = y;
    if (!was || !hop) {
      if (this.hopTime < 0 && !this.flight) { this.x = x; this.y = y; }
      return;
    }
    if (!moved || this.flight) return;
    this.hopFromX = this.x; this.hopFromY = this.y;
    const distance = Math.hypot(x - this.hopFromX, y - this.hopFromY);
    this.hopSeconds = clamp(HOP_SECONDS + distance / HOP_PX_PER_S, HOP_MIN, HOP_MAX);
    this.hopHeight = (HOP_HEIGHT + distance * HOP_HEIGHT_PER_PX) * zoom;
    this.hopTime = 0;
  }

  /** Fly from where it is to a perch the page chose. */
  flyTo(x: number, y: number) {
    this.flight = new OwlFlight(this.x, this.y, x, y, this.flora.layout.zoom);
    this.flightTime = 0;
    this.hopTime = -1;
    this.perchX = x; this.perchY = y;
  }

  /** It is on its perch at once, whatever it was doing. */
  settle() {
    this.flight = this.inFlight = null;
    this.hopTime = this.hootsIn = -1;
    this.squash = 1;
    if (this.perchSet) { this.x = this.perchX; this.y = this.perchY; }
  }

  /** Back to the limb (no nav on the page, or reduced motion on a phone). */
  clearPerch() { this.settle(); this.perchSet = false; }

  /** Hoot if (x, y) hits it; returns whether it did. */
  click(x: number, y: number, t: number): boolean {
    const s = HIT_UNIT * this.flora.layout.zoom;
    if (Math.abs(x - this.x) < s * HIT_HALF_WIDTH && y > this.y - s * HIT_UP && y < this.y + s * HIT_DOWN) {
      this.hootAt = t;
      return true;
    }
    return false;
  }

  /** Follow its perch: the board the page gave it (hopping between boards), else the limb as it sways. */
  perch(dt: number, t: number) {
    const F = this.flora;
    if (this.hootsIn >= 0 && (this.hootsIn -= dt) < 0) this.hootAt = t;
    if (this.flight) {
      this.flightTime += dt;
      const pose = this.flight.at(this.flightTime, this.perchX, this.perchY);
      this.inFlight = pose;
      this.x = pose.x; this.y = pose.y; this.squash = pose.squash;
      if (this.flightTime < this.flight.seconds) return;
      this.settle();
      this.hootsIn = HOOTS_AFTER_LANDING;
      this.landed();
    } else if (this.perchSet) {
      if (this.hopTime >= 0) {
        this.hopTime += dt;
        const f = clamp(this.hopTime / this.hopSeconds, 0, 1);
        const eased = f * f * (3 - 2 * f);
        this.x = this.hopFromX + (this.perchX - this.hopFromX) * eased;
        this.y = this.hopFromY + (this.perchY - this.hopFromY) * eased - Math.sin(f * Math.PI) * this.hopHeight;
        // crouch, stretch through the air, land soft
        this.squash = f < CROUCH_END ? 1 - CROUCH * Math.sin((f / CROUCH_END) * Math.PI)
          : f > LAND_START ? 1 - LAND_SQUASH * Math.sin(((f - LAND_START) / LAND_SPAN) * Math.PI)
          : 1 + STRETCH * Math.sin(((f - CROUCH_END) / FLIGHT_SPAN) * Math.PI);
        if (f >= 1) { this.hopTime = -1; this.squash = 1; }
      } else {
        this.x = this.perchX; this.y = this.perchY; this.squash = 1;
      }
    } else if (F.owlBough >= 0) {
      F.pointOn(F.owlBough, F.owlBoughAt, this.point, 0);
      this.x = this.point[0]; this.y = this.point[1];
      this.squash = 1;
    }
  }

  /** Turn toward the cursor (or look about) and blink now and then. */
  look(dt: number, t: number, pointerX: number) {
    const layout = this.flora.layout;
    const target = this.inFlight ? this.inFlight.yaw : pointerX > NO_POINTER ? clamp((pointerX - this.x) / (layout.W * YAW_REACH), -1, 1) : signedNoise(t * IDLE_YAW_RATE) * IDLE_YAW;
    this.yaw += (target - this.yaw) * Math.min(1, dt * YAW_EASE);
    if (this.blinkTime < 0 && t > this.nextBlink) {
      this.blinkTime = 0;
      this.doubleBlink = Math.random() < DOUBLE_BLINK_CHANCE;
    }
    if (this.blinkTime >= 0) {
      this.blinkTime += dt;
      const f = this.blinkTime / (this.doubleBlink ? DOUBLE_BLINK_SECONDS : BLINK_SECONDS);
      this.blink = f < 1 ? Math.pow(Math.sin(f * Math.PI * (this.doubleBlink ? 2 : 1)), 2) : 0;
      if (f >= 1) { this.blinkTime = -1; this.nextBlink = t + BLINK_GAP + Math.random() * BLINK_GAP_SPREAD; }
    }
  }
}
