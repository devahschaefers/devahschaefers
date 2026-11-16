// A write-up is a split log laid lengthwise, and the saw has been through it
// at every section: this wraps each run of content up to the next <h2> in a
// <section class="bolt"> (one sawn length), with the two bark edges it needs
// (drawn from the patterns in SplitLog.astro). The gaps between bolts are
// real gaps, so the forest shows through the kerfs.

const el = (tagName, properties, children = []) => ({ type: 'element', tagName, properties, children });

export function boltEdges(i) {
  // a different stretch of the bark tile for each bolt
  const phase = (i * 197 + 61) % 720;
  const edge = (side) =>
    el('svg', { className: ['bolt-edge', `bolt-edge--${side}`], ariaHidden: 'true', style: `--ph:${phase + (side === 'r' ? 233 : 0)}px` }, [
      el('rect', { width: '48', height: '100%', fill: `url(#bark-${side})` }),
    ]);
  return [edge('l'), edge('r')];
}

export default function rehypeBolts() {
  return (tree) => {
    const keep = [];
    const groups = [];
    let cur = null;
    for (const node of tree.children) {
      if (node.type === 'mdxjsEsm') { keep.push(node); continue; }
      const h2 = node.type === 'element' && node.tagName === 'h2';
      if (!cur || h2) { cur = []; groups.push(cur); }
      cur.push(node);
    }
    const real = groups.filter((g) => g.some((n) => n.type !== 'text' || n.value.trim()));
    tree.children = [
      ...keep,
      ...real.map((g, i) => el('section', { className: ['bolt'] }, [...boltEdges(i + 1), el('div', { className: ['bolt-body'] }, g)])),
    ];
  };
}
