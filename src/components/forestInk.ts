// Build-time helper: lift one drawn part out of a forest SVG master so it can
// be inlined in the page as DOM, with its ink bound to the site's colour
// tokens (and the scene's night ink) instead of the hex the masters carry.
// The masters stay the source of truth; nothing is duplicated by hand.
import { existsSync, readFileSync } from 'node:fs';

export interface InkPart {
  viewBox: string;
  /** inner <path> markup, colours rewritten to CSS variables */
  inner: string;
}

const INK = /#9a968e/gi;
const PAPER = /#201f24/gi;
const VIOLET = /#8e94cd/gi;

export function inkPart(file: string, part: string, viewBox?: string): InkPart | null {
  const path = `public/worlds/forest/${file}`;
  if (!existsSync(path)) return null;
  const svg = readFileSync(path, 'utf8');
  const vb = viewBox ?? svg.match(/viewBox="([^"]+)"/)?.[1] ?? '0 0 10 10';
  const g = svg.match(new RegExp(`<g[^>]*data-part="${part}"[^>]*>([\\s\\S]*?)</g>`));
  if (!g) return null;
  const inner = g[1]
    .replace(/\s*data-(fill|stroke|pivot)="[^"]*"/g, '')
    .replace(INK, 'currentColor')
    .replace(PAPER, 'var(--color-bg)')
    .replace(VIOLET, 'var(--color-pop)')
    .replace(/<path /g, '<path vector-effect="non-scaling-stroke" ')
    .trim();
  return { viewBox: vb, inner };
}

/**
 * A whole drawing as a rig the page can animate with CSS: every part keeps
 * its place (the master's translate stays on an outer group) and gets an
 * inner `g.rig-<part>` whose own origin is the part's pivot, so a CSS
 * rotation swings a leg from the hip. Hidden parts stay hidden unless the
 * stylesheet shows them.
 */
export function inkRig(file: string, hide: string[] = []): InkPart | null {
  const path = `public/worlds/forest/${file}`;
  if (!existsSync(path)) return null;
  const svg = readFileSync(path, 'utf8');
  const vb = svg.match(/viewBox="([^"]+)"/)?.[1] ?? '0 0 10 10';
  const parts = [...svg.matchAll(/<g([^>]*)data-part="([^"]+)"([^>]*)>([\s\S]*?)<\/g>/g)];
  const inner = parts
    .filter(([, , part]) => !hide.includes(part))
    .map(([, pre, part, post, body]) => {
      const t = `${pre}${post}`.match(/transform="([^"]*)"/)?.[1] ?? '';
      const paths = body
        .replace(/\s*data-(fill|stroke|pivot)="[^"]*"/g, '')
        .replace(INK, 'currentColor')
        .replace(PAPER, 'var(--color-bg)')
        .replace(VIOLET, 'var(--color-pop)')
        .replace(/<path /g, '<path vector-effect="non-scaling-stroke" ')
        .trim();
      return `<g${t ? ` transform="${t}"` : ''}><g data-rig class="rig-${part}">${paths}</g></g>`;
    })
    .join('');
  return { viewBox: vb, inner: `<g data-rig class="rig-all">${inner}</g>` };
}
