// The SVG masters (public/worlds/forest/*.svg) are the source of truth for
// every mark the forest draws: parsed once into parts, each a list of marks
// with its path (as Path2D for Canvas2D and as path data for the WebGL and SVG
// painters), what fills and strokes it, its pen width and its opacity.
// Nothing is rasterised ahead of drawing.

import bearSvg from '../../../../public/worlds/forest/bear.svg?raw';
import foxSvg from '../../../../public/worlds/forest/fox.svg?raw';
import deerSvg from '../../../../public/worlds/forest/deer.svg?raw';
import owlSvg from '../../../../public/worlds/forest/owl.svg?raw';
import woodpeckerSvg from '../../../../public/worlds/forest/woodpecker.svg?raw';
import butterflySvg from '../../../../public/worlds/forest/butterfly.svg?raw';
import fireflySvg from '../../../../public/worlds/forest/firefly.svg?raw';
import botanicalSvg from '../../../../public/worlds/forest/botanical.svg?raw';
import branchSvg from '../../../../public/worlds/forest/branch.svg?raw';
import trunk0Svg from '../../../../public/worlds/forest/trunk-0.svg?raw';
import trunk1Svg from '../../../../public/worlds/forest/trunk-1.svg?raw';
import trunk2Svg from '../../../../public/worlds/forest/trunk-2.svg?raw';

/** Which of the palette's colours a fill or stroke takes (data-fill, data-stroke in the SVG). */
export type InkRole = 'none' | 'paper' | 'ink' | 'violet';

/** One <path> of a master. */
export interface Mark {
  path: Path2D;
  /** the SVG path data */
  d: string;
  fill: InkRole;
  stroke: InkRole;
  /** pen width, in the master's units (stroke-width) */
  width: number;
  /** opacity, 0-1 */
  alpha: number;
}
/** A named group of marks ([data-part]), drawn together. */
export type Part = readonly Mark[];

type Attributes = Record<string, string>;

/**
 * The masters are our own flat SVG, read with a small tag scanner rather than
 * DOMParser, which a worker does not have. Like `group.querySelectorAll('path')`
 * it gives every <path> under each [data-part] element, in document order.
 */
export function scanSvg(source: string): { parts: Record<string, Attributes[]>; paths: Attributes[] } {
  const parts: Record<string, Attributes[]> = {}, paths: Attributes[] = [];
  const open: (string | null)[] = [];
  const body = source.replace(/<!--[\s\S]*?-->/g, '').replace(/<[?!][\s\S]*?>/g, '');
  for (const tag of body.matchAll(/<(\/?)([\w:-]+)((?:[^>"]|"[^"]*")*?)(\/?)>/g)) {
    const [, closing, name, attributeText, selfClosing] = tag;
    if (closing) { open.pop(); continue; }
    const attributes: Attributes = {};
    for (const at of attributeText.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)) attributes[at[1]] = at[2];
    if (name === 'path') {
      paths.push(attributes);
      for (const part of open) if (part) parts[part].push(attributes);
    }
    const part = attributes['data-part'] ?? null;
    if (part) parts[part] = [];
    if (!selfClosing) open.push(part);
  }
  return { parts, paths };
}

/** The Path2D, where there is a canvas to draw it on (the Work page is drawn from the same masters at build time, as path data). */
const canvasPath = (d: string) => (typeof Path2D === 'undefined' ? undefined : new Path2D(d)) as Path2D;

/** One master file, by part. */
class Drawing {
  private parts: Record<string, Part> = {};
  constructor(source: string) {
    for (const [name, paths] of Object.entries(scanSvg(source).parts)) {
      this.parts[name] = paths.map((p) => ({
        path: canvasPath(p.d),
        d: p.d,
        fill: p['data-fill'] as InkRole,
        stroke: p['data-stroke'] as InkRole,
        width: Number(p['stroke-width'] ?? null),
        alpha: Number(p.opacity ?? 1),
      }));
    }
  }
  part(name: string) { return this.parts[name]; }
}

// The masters ride in this module rather than in each page's HTML: the bundle
// is fetched once and cached, where an inline copy was ~76 KB re-downloaded
// and re-parsed on every navigation.
export const masterSources = {
  bear: bearSvg, fox: foxSvg, deer: deerSvg, owl: owlSvg, woodpecker: woodpeckerSvg, butterfly: butterflySvg,
  firefly: fireflySvg, botanical: botanicalSvg, branch: branchSvg, trunk0: trunk0Svg, trunk1: trunk1Svg, trunk2: trunk2Svg,
};

export const masters = {
  bear: new Drawing(masterSources.bear), fox: new Drawing(masterSources.fox), deer: new Drawing(masterSources.deer),
  owl: new Drawing(masterSources.owl), pecker: new Drawing(masterSources.woodpecker),
  butterfly: new Drawing(masterSources.butterfly), firefly: new Drawing(masterSources.firefly),
  /** leaf, oak, grass, fern, pebble, puddle */
  plants: new Drawing(masterSources.botanical),
  /** the bough template: outline (x 0-100 along it, y in thirds of its width) and bark grain */
  branch: new Drawing(masterSources.branch),
  trunks: [new Drawing(masterSources.trunk0), new Drawing(masterSources.trunk1), new Drawing(masterSources.trunk2)],
};
