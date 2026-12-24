// Fireflies. One blinks in the dark, another answers; then the whole wood
// does, in a wave of light. In ones and twos they come to the cold fire pit
// and circle it, closer and closer, while a few stay out among the trees. One
// after another they slip into the wood. It is dark; the wood glows from
// inside; and the fire takes. Out they fly, and the clearing comes up behind
// them.

import { playFireflies } from '../fireflies/play';
import type { Intro } from '../stage';

const SECONDS = 6;

const intro: Intro = {
  title: 'Fireflies',
  seconds: SECONDS,
  begin: (stage) => playFireflies(stage, {
    seconds: SECONDS, coming: 31, staying: 8,
    moments: { wave: 1.1, pull: 1.5, gathered: 3.35, sink: 3.55, sunk: 4.08, burst: 4.42, dark: 5.9 },
  }),
};
export default intro;
