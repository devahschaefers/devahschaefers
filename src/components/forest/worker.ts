// The forest, off the main thread. However long a frame takes to draw (a
// browser that rasterises canvas on the CPU can take tens of ms), scrolling,
// links and text on the page never wait for it.

import { sceneHandler, type ToScene } from './protocol';

// Every browser that can hand a canvas to a worker also animates there, but
// keep a timer rather than a dead forest.
const g = self as unknown as {
  requestAnimationFrame?: (cb: FrameRequestCallback) => number;
  cancelAnimationFrame?: (id: number) => void;
};
if (typeof g.requestAnimationFrame !== 'function') {
  g.requestAnimationFrame = (cb) => self.setTimeout(() => cb(performance.now()), 16) as unknown as number;
  g.cancelAnimationFrame = (id) => self.clearTimeout(id);
}

const handle = sceneHandler((m, t) => self.postMessage(m, { transfer: t ?? [] }));
self.onmessage = (e: MessageEvent<ToScene>) => handle(e.data);
