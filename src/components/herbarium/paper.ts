// Paper, cut by hand. Every flat surface in the herbarium (the folio board,
// the mounting sheets, the cards, the typed labels, the seed packets) is the
// same three-piece drawing: a top edge, a middle that stretches to whatever
// height the copy needs, and a bottom edge, all in a 600-wide box with
// non-scaling strokes. The edges wander a pen-width off true, seeded, so no
// two papers are cut the same and none of them is a ruled rectangle.

function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f = (n: number) => Math.round(n * 100) / 100;
type Pt = [number, number];
const poly = (pts: Pt[]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');

export interface PaperOpts {
  seed: number;
  /** roughly how wide the paper is, in rem: keeps the side wander the same on a card and a sheet */
  wrem: number;
  /** how far the edges wander, in CSS px */
  amp: number;
  /** runs down each long side: a few lines of text each */
  runs: number;
  /** the odd deeper nick (deckle) */
  nick?: number;
}

export const EDGE_H = 16; // units in the top and bottom pieces; drawn 0.8rem tall
const X0 = 3, X1 = 597;

export function paperPaths({ seed, wrem, amp, runs, nick = 0 }: PaperOpts) {
  const r = mulberry(seed);
  const ux = (600 / (wrem * 16)) * amp; // px → box units, across
  const uy = (EDGE_H / 12.8) * amp; // px → box units, down (0.8rem = 12.8px)

  const cross = (base: number): Pt[] => {
    const n = Math.max(6, Math.round(wrem / 1.6));
    const step = (X1 - X0) / n;
    const pts: Pt[] = [];
    let drift = 0;
    for (let i = 0; i <= n; i++) {
      const inner = i > 0 && i < n;
      const x = inner ? X0 + i * step + (r() - 0.5) * step * 0.5 : i === 0 ? X0 : X1;
      drift = drift * 0.5 + (r() - 0.5) * 1.6;
      let y = base + drift * uy;
      if (inner && nick && r() < 0.12) y += nick * uy * (r() < 0.5 ? 1 : -1);
      pts.push([f(x), f(y)]);
    }
    return pts;
  };

  const side = (x: number): Pt[] => {
    const pts: Pt[] = [[x, 0]];
    let drift = 0;
    for (let i = 1; i < runs; i++) {
      const y = ((i + (r() - 0.5) * 0.7) / runs) * 100;
      drift = drift * 0.55 + (r() - 0.5) * 1.7;
      let dx = drift * ux;
      if (nick && r() < 0.1) dx += nick * ux * (r() < 0.6 ? 1 : -1) * (x < 300 ? 1 : -1);
      pts.push([f(x + dx), Math.round(y * 1000) / 1000]);
    }
    pts.push([x, 100]);
    return pts;
  };

  const top = cross(3), bot = cross(EDGE_H - 3);
  const L = side(X0), R = side(X1);
  const rev = <T,>(a: T[]) => [...a].reverse();
  return {
    topFill: `M${X0} ${EDGE_H} ${poly(top).replace('M', 'L')} L${X1} ${EDGE_H}Z`,
    topInk: `M${X0} ${EDGE_H + 0.5} ${poly(top).replace('M', 'L')} L${X1} ${EDGE_H + 0.5}`,
    midFill: `${poly(L)} ${poly(rev(R)).replace('M', 'L')}Z`,
    midInk: `${poly(L)} ${poly(R)}`,
    botFill: `M${X0} 0 L${X1} 0 ${poly(rev(bot)).replace('M', 'L')}Z`,
    botInk: `M${X1} -0.5 ${poly(rev(bot)).replace('M', 'L')} L${X0} -0.5`,
  };
}

export const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
