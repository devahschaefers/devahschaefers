// The messages between the page (host.ts) and the scene. The same
// handler runs inside the worker and, where a browser cannot hand canvases to
// a worker, on the page itself, so both paths behave alike.

import type { PageInfo } from './page';
import type { Palette } from '../paint/palette';
import type { SlotName } from './tile';
import { Scene, type CanopyOpts, type SceneOut, type StillScenery, type Viewport } from '../scene';
import type { Surface } from './surface';
import type { Overrides } from '../world/weather';

export const CALLS = ['summonBear', 'summonFox', 'summonDeer', 'peck', 'quality', 'profile', 'inspect', 'loseGl', 'settleOwl'] as const;
export type CallName = (typeof CALLS)[number];

export type ToScene =
  | { type: 'init'; reduce: boolean; offThread: boolean; pal: Palette;
      page: PageInfo; saved: [number, boolean]; cpu: boolean; overrides: Overrides; run: boolean; canopy?: CanopyOpts;
      /** seconds the forest's clock moves per drawn frame, or 0 for real time (?forest=step:60, for tests) */
      step?: number; clearing?: boolean }
  /** canvases the scene asked for: slot, id, the canvas (transferred, in a worker) */
  | { type: 'canvases'; got: [SlotName, number, Surface][] }
  | { type: 'layout'; page: PageInfo; hop: boolean }
  /** the visitor is on the way to, or at, another part of the wood */
  | { type: 'clearing'; seen: boolean }
  | { type: 'scroll'; y: number; max: number }
  /** the page has placed the canvases of frame message `seq` */
  | { type: 'placed'; seq: number }
  /** the visual viewport (pinch zoom) */
  | { type: 'viewport'; v: Viewport }
  | { type: 'pointer'; x: number; y: number }
  | { type: 'gone' }
  | { type: 'click'; x: number; y: number }
  | { type: 'run'; on: boolean }
  | { type: 'overrides'; o: Overrides }
  | { type: 'call'; id: number; name: CallName; args: unknown[] };

export type FromScene =
  | { type: 'ink'; ink: string; dimming: string }
  | { type: 'tier'; t: number; lock: boolean }
  | { type: 'ready' }
  /** the owl has come down on its board from a flight */
  | { type: 'owl-landed' }
  | { type: 'svg'; svg: StillScenery }
  | { type: 'grow'; want: [SlotName, number][] }
  | { type: 'frame'; boxes: Float32Array | null; seq: number; haze: number }
  | { type: 'reply'; id: number; v: unknown };

export function sceneHandler(post: (m: FromScene, transfer?: Transferable[]) => void) {
  let scene: Scene | null = null;
  const out: SceneOut = {
    ink: (ink, dimming) => post({ type: 'ink', ink, dimming }),
    tier: (t, lock) => post({ type: 'tier', t, lock }),
    ready: () => post({ type: 'ready' }),
    owlLanded: () => post({ type: 'owl-landed' }),
    svg: (svg) => post({ type: 'svg', svg }),
    grow: (want) => post({ type: 'grow', want }),
    frame: (boxes, seq, haze) => post({ type: 'frame', boxes, seq, haze }, boxes ? [boxes.buffer] : []),
  };
  return (m: ToScene) => {
    if (m.type === 'init') {
      scene?.stop();
      scene = new Scene(m.reduce, m.offThread, m.pal, m.page, m.saved, m.cpu, out, m.canopy, m.step, m.clearing);
      scene.overrides = m.overrides;
      if (m.run) scene.start();
      else scene.paint();
      return;
    }
    if (m.type === 'call') {
      let v: unknown;
      if (scene && CALLS.includes(m.name)) v = (scene[m.name] as (...a: unknown[]) => unknown).apply(scene, m.args);
      post({ type: 'reply', id: m.id, v });
      return;
    }
    if (!scene) return;
    switch (m.type) {
      case 'layout': scene.layout(m.page, m.hop); break;
      case 'clearing': scene.showClearing(m.seen); break;
      case 'scroll': scene.scroll(m.y, m.max); break;
      case 'placed': scene.placed(m.seq); break;
      case 'viewport': scene.viewport(m.v); break;
      case 'pointer': scene.pointer(m.x, m.y); break;
      case 'gone': scene.pointerGone(); break;
      case 'click': scene.click(m.x, m.y); break;
      case 'run': if (m.on) scene.start(); else scene.stop(); break;
      case 'overrides': scene.overrides = m.o; break;
      case 'canvases': scene.canvases(m.got); break;
    }
  };
}
