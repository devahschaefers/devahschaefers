// The bar for looking at the intros (?intro=<name>&review): play again, at any
// speed, stop anywhere, and switch between them. Not for visitors.

import type { Player } from './conductor';

const SPEEDS = [1, 0.5, 0.25];

export function showBar(player: Player, names: string[]) {
  const { seconds, title } = player.intro, bar = document.createElement('div');
  bar.className = 'intro-review';
  bar.style.cssText = 'position:fixed;left:50%;bottom:8px;transform:translateX(-50%);z-index:2000;display:flex;flex-wrap:wrap;justify-content:center;gap:4px 8px;align-items:center;width:max-content;max-width:96%;padding:5px 9px;border-radius:7px;background:#000b;color:#ccc;font:9px/1.5 sans-serif;';
  const button = (label: string, press: () => void, on = false) => {
    const el = document.createElement('button');
    el.textContent = label;
    el.style.cssText = `cursor:pointer;padding:2px 6px;border-radius:4px;border:1px solid #666;color:${on ? '#111' : '#ccc'};background:${on ? '#ccc' : 'none'};`;
    el.onclick = () => { press(); el.blur(); };
    bar.append(el);
  };
  // The page is loaded anew each time: nothing of one intro can stay behind in the next, and it is always the newest build.
  const again = (name: string, heldAt?: number) => { location.assign(`/?intro=${name}&review${heldAt === undefined ? '' : `&at=${heldAt}`}`); };
  for (const name of names) button(name.replace(/-/g, ' '), () => again(name), name === player.name);
  button('replay', () => again(player.name));
  for (const speed of SPEEDS) button(`${speed}x`, () => { if (isOver) again(player.name); else player.play(player.time(), speed); });
  const slider = Object.assign(document.createElement('input'), { type: 'range', min: '0', max: String(seconds - 0.01), step: '0.01', title });
  slider.style.width = '130px';
  let isHeld = false, isOver = false;
  slider.oninput = () => { if (!isOver) { isHeld = true; player.seek(Number(slider.value)); } };
  // Once the intro is over there is only the page: the slider then opens it again, at that moment.
  slider.onchange = () => { if (isOver) again(player.name, Number(slider.value)); };
  const clock = document.createElement('span');
  bar.append(slider, clock);
  document.body.append(bar);
  player.over.then(() => { isOver = true; });
  (function follow() {
    if (!bar.isConnected) return;
    if (!isOver && (!isHeld || document.activeElement !== slider)) slider.value = String(player.time());
    clock.textContent = isOver ? 'the page' : `${player.time().toFixed(2)} s`;
    requestAnimationFrame(follow);
  })();
}
