// The clearing's residents together: the owl, the woodpecker, fireflies,
// butterflies, the fox and the deer. Each lives in its own module; this one
// makes them in a fixed order and steps them in a fixed order, since they
// share Math.random and the order is part of how a visit plays out.

import type { Flora } from './flora';
import { Butterflies, Fireflies } from './insects';
import { Owl } from './owl';
import { Pecker } from './pecker';
import { Deer, Fox } from './walkers';
import type { Weather } from './weather';

export class Creatures {
  readonly owl: Owl;
  readonly pecker: Pecker;
  readonly fox: Fox;
  readonly deer: Deer;
  readonly fireflies: Fireflies;
  readonly butterflies: Butterflies;

  constructor(flora: Flora, owlLanded: () => void) {
    const layout = flora.layout;
    this.owl = new Owl(flora, owlLanded);
    this.pecker = new Pecker(flora);
    this.fox = new Fox(layout);
    this.deer = new Deer(layout);
    this.fireflies = new Fireflies(layout);
    this.butterflies = new Butterflies(layout);
  }

  /** A click: the owl hoots if it was hit; returns whether it was. */
  click(x: number, y: number, t: number): boolean { return this.owl.click(x, y, t); }

  update(dt: number, t: number, weather: Weather, pointerX: number, pointerY: number) {
    this.owl.perch(dt, t);
    this.pecker.move(dt);
    this.owl.look(dt, t, pointerX);
    this.pecker.tap(dt, t);
    this.fireflies.update(dt, t, weather, pointerX, pointerY);
    this.butterflies.update(dt, t, weather);
    this.fox.update(dt, t);
    this.deer.update(dt, t, weather);
  }

  inspect() {
    const { owl, fox, deer } = this;
    return { owl: { x: owl.x, y: owl.y, yaw: owl.yaw, blink: owl.blink, flies: !!owl.inFlight },
      fox: { state: fox.state, x: fox.x, phase: fox.phase },
      deer: { state: deer.state, x: deer.x, dip: deer.dip }, peck: this.pecker.tapTime };
  }
}
