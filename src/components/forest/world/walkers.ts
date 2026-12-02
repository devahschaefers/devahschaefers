// The animals that walk the bottom edge: a fox that trots across every few
// minutes and glances at you halfway, and a deer that steps out of a gutter
// at dawn and dusk to graze. State only; paint/canvas/walkers.ts draws them.
//
// Units: screen px, seconds. Each is drawn at a scale (screen px per master
// unit); their heights above the ground are in master units times that.

import type { Layout } from './layout';
import { clamp } from './math';
import type { Weather } from './weather';

export const FoxState = { Away: 0, Trotting: 1, Glancing: 2 } as const;
export const DeerState = { Away: 0, SteppingIn: 1, Grazing: 2, Leaving: 3 } as const;

/** The fox is drawn at FOX_SCALE of its master per unit of zoom. */
export const FOX_SCALE = 0.67;
/** It first comes FOX_FIRST plus up to FOX_FIRST_SPREAD s in, then every FOX_GAP plus up to FOX_GAP_SPREAD. */
const FOX_FIRST = 45;
const FOX_FIRST_SPREAD = 60;
const FOX_GAP = 150;
const FOX_GAP_SPREAD = 180;
/** It enters FOX_ENTER px past a side and is gone FOX_EXIT px past the other (times the zoom). */
const FOX_ENTER = 70;
const FOX_EXIT = 90;
/** It trots at FOX_SPEED px/s (times the zoom), a stride every FOX_STRIDE px (its phase in radians). */
const FOX_SPEED = 95;
const FOX_STRIDE = 14;
/** Between GLANCE_FROM and GLANCE_TO of the way across it stops and looks out for GLANCE_SECONDS, turning at GLANCE_IN per s and back at GLANCE_OUT. */
const GLANCE_FROM = 0.4;
const GLANCE_TO = 0.6;
const GLANCE_SECONDS = 1.5;
const GLANCE_IN = 3;
const GLANCE_OUT = 2.5;
/** In master units: the fox stands FOX_LEGS high and reaches FOX_HEAD above that; FOX_HALF_LENGTH either side of its middle. */
const FOX_LEGS = 31;
const FOX_HEAD = 48;
const FOX_HALF_LENGTH = 80;
/** Room round a walker for its pen and its stride, screen px: above it, and to each side. */
const HEAD_ROOM = 6;
const SIDE_ROOM = 10;

/** The deer is scaled to its gutter, a tenth of a unit per DEER_GUTTER_UNITS px of it, held to DEER_MIN..DEER_MAX (times the zoom); its master is in tenths. */
const DEER_GUTTER_UNITS = 8.5;
const DEER_MIN = 5;
export const DEER_MAX = 8.2;
export const DEER_UNITS = 10;
/** It first comes DEER_FIRST plus up to DEER_FIRST_SPREAD s in, then every DEER_GAP plus up to DEER_GAP_SPREAD, while dawn or dusk is past DEER_TWILIGHT; it leaves when it falls under DEER_DUSK_ENDS. */
const DEER_FIRST = 20;
const DEER_FIRST_SPREAD = 40;
const DEER_GAP = 200;
const DEER_GAP_SPREAD = 160;
const DEER_TWILIGHT = 0.15;
const DEER_DUSK_ENDS = 0.05;
/** It starts DEER_START units outside and stands when its nose is DEER_STAND plus DEER_STAND_EXTRA units in (DEER_GUTTER_EDGE px short of the column at most); it is gone DEER_GONE_EXTRA units past its own length out. */
const DEER_START = -10;
const DEER_STAND = 7;
const DEER_STAND_EXTRA = 1.5;
const DEER_GUTTER_EDGE = 4;
const DEER_GONE_EXTRA = 3;
/** Units per s in and out, and the stride's phase per s. */
const DEER_IN_SPEED = 3.2;
const DEER_IN_STRIDE = 3.2;
const DEER_OUT_SPEED = 3.6;
const DEER_OUT_STRIDE = 3.4;
/** It grazes GRAZE plus up to GRAZE_SPREAD s, dipping its head after FIRST_DIP plus up to FIRST_DIP_SPREAD s, down for DIP_DOWN plus up to DIP_SPREAD, up for DIP_UP plus up to DIP_SPREAD; the head moves at DIP_EASE per s (LEAVE_EASE leaving). */
const GRAZE = 10;
const GRAZE_SPREAD = 10;
const FIRST_DIP = 1;
const FIRST_DIP_SPREAD = 2;
const DIP_DOWN = 2.5;
const DIP_UP = 1.5;
const DIP_SPREAD = 3;
const DIP_EASE = 2.2;
const LEAVE_EASE = 3;
const FIRST_DIP_COUNTDOWN = 2;
/** Its ear twitches EAR_TWITCHES a second on average and settles at EAR_SETTLE per s. */
const EAR_TWITCHES = 0.4;
const EAR_SETTLE = 4;
/** In tenths of a unit: it stands DEER_LEGS high and its head reaches DEER_HEAD above that; DEER_HALF_LENGTH either side of its middle. */
export const DEER_LEGS = 61;
const DEER_HEAD = 95;
export const DEER_HALF_LENGTH = 85;
/** Its middle is DEER_BODY_BACK units behind its nose facing in, DEER_BODY_FORWARD ahead of it facing out. */
const DEER_BODY_BACK = 5;
const DEER_BODY_FORWARD = -1.2;

/** How high a fox reaches above the ground, screen px. */
const foxTop = (zoom: number) => (FOX_LEGS + FOX_HEAD) * zoom * FOX_SCALE + HEAD_ROOM;
/** The deer's scale for a gutter. */
const deerScaleFor = (gutter: number, zoom: number) => clamp(gutter / DEER_GUTTER_UNITS, DEER_MIN, DEER_MAX * zoom);
/** How high a deer of that scale reaches above the ground, screen px. */
const deerTop = (scale: number) => (DEER_LEGS + DEER_HEAD) * scale / DEER_UNITS + HEAD_ROOM;

export class Fox {
  state: number = FoxState.Away;
  /** its middle, screen px */
  x = 0;
  /** 1 heading right, -1 left */
  dir = 1;
  /** the stride, radians */
  phase = 0;
  /** how far it has turned to look out, 0-1 */
  glance = 0;
  private timer = 0;
  private glanced = false;
  private next = FOX_FIRST + Math.random() * FOX_FIRST_SPREAD;

  constructor(private layout: Layout) {}

  summon() { if (this.state === FoxState.Away) this.start(); }

  private start() {
    const layout = this.layout;
    this.state = FoxState.Trotting;
    this.dir = Math.random() < 0.5 ? 1 : -1;
    this.x = this.dir > 0 ? -FOX_ENTER * layout.zoom : layout.W + FOX_ENTER * layout.zoom;
    this.glanced = false;
    this.glance = 0;
  }

  update(dt: number, t: number) {
    const layout = this.layout, zoom = layout.zoom;
    if (this.state === FoxState.Away) {
      if (t > this.next) { this.start(); this.next = t + FOX_GAP + Math.random() * FOX_GAP_SPREAD; }
    } else if (this.state === FoxState.Trotting) {
      const speed = FOX_SPEED * zoom;
      this.x += speed * this.dir * dt;
      this.phase += (speed / (FOX_STRIDE * zoom)) * dt;
      this.glance = Math.max(0, this.glance - dt * GLANCE_OUT);
      const mid = this.x > layout.W * GLANCE_FROM && this.x < layout.W * GLANCE_TO;
      if (mid && !this.glanced) {
        this.glanced = true;
        this.state = FoxState.Glancing;
        this.timer = 0;
      }
      if (this.x < -FOX_EXIT * zoom || this.x > layout.W + FOX_EXIT * zoom) { this.state = FoxState.Away; this.next = t + FOX_GAP + Math.random() * FOX_GAP_SPREAD; }
    } else {
      this.timer += dt;
      this.glance = Math.min(1, this.glance + dt * GLANCE_IN);
      if (this.timer > GLANCE_SECONDS) this.state = FoxState.Trotting;
    }
  }

  /** How high above the ground it reaches, screen px; 0 when away. */
  top(): number { return this.state === FoxState.Away ? 0 : foxTop(this.layout.zoom); }
  /** Where it is drawn about (screen px), and how far it can reach either side of that. */
  at(): [number, number] { return [this.x, FOX_HALF_LENGTH * this.layout.zoom * FOX_SCALE + SIDE_ROOM]; }
}

export class Deer {
  state: number = DeerState.Away;
  /** how far its nose is inside the page, units */
  x = 0;
  /** the gutter it comes from: -1 left, 1 right */
  side = -1;
  /** which way it faces: 1 right, -1 left */
  dir = 1;
  /** the stride, radians */
  phase = 0;
  /** how far its head is down to graze, 0-1, and an ear's twitch, 0-1 */
  dip = 0;
  ear = 0;
  private timer = 0;
  private dipTarget = 0;
  private nextDip = 0;
  private next = DEER_FIRST + Math.random() * DEER_FIRST_SPREAD;

  constructor(private layout: Layout) {}

  summon() { if (this.state === DeerState.Away) this.start(); }

  private start() {
    const layout = this.layout;
    const gutterL = layout.colL, gutterR = layout.W - layout.colR;
    this.side = gutterL === gutterR ? (Math.random() < 0.5 ? -1 : 1) : gutterL > gutterR ? -1 : 1;
    this.dir = -this.side; // facing into the clearing
    this.state = DeerState.SteppingIn;
    this.x = DEER_START;
    this.timer = 0;
    this.dip = 0; this.dipTarget = 0; this.nextDip = FIRST_DIP_COUNTDOWN;
  }

  /** Its scale, screen px per unit: by the size of its gutter. */
  scale(): number {
    const layout = this.layout;
    return deerScaleFor(this.side < 0 ? layout.colL : layout.W - layout.colR, layout.zoom);
  }

  update(dt: number, t: number, weather: Weather) {
    const layout = this.layout;
    const twilight = Math.max(weather.dawn, weather.dusk);
    if (this.state === DeerState.Away) {
      if (twilight > DEER_TWILIGHT && t > this.next) { this.start(); this.next = t + DEER_GAP + Math.random() * DEER_GAP_SPREAD; }
      return;
    }
    const scale = this.scale();
    const length = DEER_STAND * scale;
    const gutter = this.side < 0 ? layout.colL : layout.W - layout.colR;
    const stand = Math.min(gutter - DEER_GUTTER_EDGE, length + DEER_STAND_EXTRA * scale);
    if (this.state === DeerState.SteppingIn) {
      this.x += DEER_IN_SPEED * scale * dt;
      this.phase += DEER_IN_STRIDE * dt;
      if (this.x >= stand) { this.state = DeerState.Grazing; this.timer = GRAZE + Math.random() * GRAZE_SPREAD; this.nextDip = FIRST_DIP + Math.random() * FIRST_DIP_SPREAD; }
    } else if (this.state === DeerState.Grazing) {
      this.timer -= dt;
      this.nextDip -= dt;
      if (this.nextDip < 0) {
        this.dipTarget = this.dipTarget > 0.5 ? 0 : 1;
        this.nextDip = this.dipTarget > 0.5 ? DIP_DOWN + Math.random() * DIP_SPREAD : DIP_UP + Math.random() * DIP_SPREAD;
      }
      this.dip += (this.dipTarget - this.dip) * Math.min(1, dt * DIP_EASE);
      this.ear = Math.max(0, this.ear - dt * EAR_SETTLE);
      if (Math.random() < dt * EAR_TWITCHES) this.ear = 1;
      if (this.timer <= 0 || twilight < DEER_DUSK_ENDS) { this.state = DeerState.Leaving; this.dir = -this.dir; }
    } else {
      this.dip += (0 - this.dip) * Math.min(1, dt * LEAVE_EASE);
      this.x -= DEER_OUT_SPEED * scale * dt;
      this.phase += DEER_OUT_STRIDE * dt;
      if (this.x < -length - DEER_GONE_EXTRA * scale) this.state = DeerState.Away;
    }
  }

  /** How high above the ground it reaches, screen px; 0 when away. */
  top(): number { return this.state === DeerState.Away ? 0 : deerTop(this.scale()); }

  /** Its middle, screen px. */
  middleX(): number {
    const layout = this.layout, scale = this.scale();
    const noseX = (this.side < 0 ? 0 : layout.W) - this.side * this.x;
    return noseX - this.dir * (this.dir === -this.side ? DEER_BODY_BACK * scale : DEER_BODY_FORWARD * scale);
  }

  /** Where it is drawn about (screen px), and how far it can reach either side of that. */
  at(): [number, number] { return [this.middleX(), DEER_HALF_LENGTH * this.scale() / DEER_UNITS + SIDE_ROOM]; }
}

/** The tallest a deer and a fox can stand on this layout, screen px, for sizing their layers. */
export function walkersMaxTop(layout: Layout): [number, number] {
  const deer = deerTop(Math.max(deerScaleFor(layout.colL, layout.zoom), deerScaleFor(layout.W - layout.colR, layout.zoom)));
  return [deer, foxTop(layout.zoom)];
}

/** The widest a deer can reach either side of its middle on any layout at zoom zoom, screen px. */
export const deerMaxReach = (zoom: number) => DEER_HALF_LENGTH * DEER_MAX * zoom / DEER_UNITS + SIDE_ROOM;
