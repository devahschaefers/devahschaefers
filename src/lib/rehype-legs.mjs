// Cuts a write-up into the legs of a walk: everything from one h2 to the
// next becomes its own station (the same torn sheet on two stakes that
// Station.astro draws), alternating sides of the hill, so a long read is a
// run of sheets the footpath threads between instead of one tall column.
// Runs on the hast tree of every MDX file in the work collection; the
// Full/TLDR toggle still hides and shows the wrapper around them.
import { paper, TOP_H, BOT_H, STAKE_HEAD, STAKE_FOOT, STAKE_GRASS } from './paper.mjs';

const el = (tagName, properties = {}, children = []) => ({ type: 'element', tagName, properties, children });
const path = (className, d) => el('path', { className: [className], d });
const svg = (className, viewBox, children, stretch = false) =>
  el('svg', { className, viewBox, ...(stretch ? { preserveAspectRatio: 'none' } : {}) }, children);

function textLength(node) {
  if (node.type === 'text') return node.value.length;
  return (node.children ?? []).reduce((n, c) => n + textLength(c), 0);
}

function station(nodes, i) {
  const chars = nodes.reduce((n, c) => n + textLength(c), 0);
  const runs = Math.max(8, Math.min(140, Math.round(chars / 45)));
  const p = paper(31 + i * 7, runs);
  return el('section', { className: ['station', 'leg'], dataStation: '', dataSide: i % 2 ? 'l' : 'r' }, [
    el('div', { className: ['station-stakes'], ariaHidden: 'true' }, [
      svg(['stake-head', 'stake--a'], '0 0 10 24', [path('ink', STAKE_HEAD)]),
      svg(['stake-head', 'stake--b'], '0 0 10 24', [path('ink', STAKE_HEAD)]),
      svg(['stake-foot', 'stake--a'], '0 0 30 34', [path('wood', STAKE_FOOT), path('ink', STAKE_GRASS)]),
      svg(['stake-foot', 'stake--b'], '0 0 30 34', [path('wood', STAKE_FOOT), path('ink', STAKE_GRASS)]),
    ]),
    el('div', { className: ['station-paper'], ariaHidden: 'true' }, [
      svg(['paper-top'], `0 0 600 ${TOP_H}`, [path('paper', p.topFill), path('ink', p.topInk), path('pin', p.pins)], true),
      svg(['paper-mid'], '0 0 600 100', [path('paper', p.midFill), path('ink', p.midInk)], true),
      svg(['paper-bottom'], `0 0 600 ${BOT_H}`, [path('paper', p.botFill), path('ink', p.botInk)], true),
    ]),
    el('div', { className: ['station-body'] }, nodes),
  ]);
}

export default function rehypeLegs() {
  return (tree) => {
    const keep = [];
    const groups = [];
    let cur = null;
    for (const node of tree.children) {
      if (node.type === 'mdxjsEsm') { keep.push(node); continue; }
      if (node.type === 'element' && node.tagName === 'h2') { cur = [node]; groups.push(cur); continue; }
      if (!cur) {
        if (node.type === 'text' && !node.value.trim()) continue;
        cur = [];
        groups.push(cur);
      }
      cur.push(node);
    }
    tree.children = [...keep, ...groups.map(station)];
  };
}
