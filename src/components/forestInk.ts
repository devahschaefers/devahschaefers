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

/** A whole creature from its rig, at rest: every part with its transform,
    less the alternates (`omit`) the scene swaps in while it moves. */
export function inkCreature(file: string, omit: string[] = []): InkPart | null {
  const path = `public/worlds/forest/${file}`;
  if (!existsSync(path)) return null;
  const svg = readFileSync(path, 'utf8');
  const vb = svg.match(/viewBox="([^"]+)"/)?.[1] ?? '0 0 10 10';
  const groups = [...svg.matchAll(/<g[^>]*data-part="([^"]+)"[^>]*>[\s\S]*?<\/g>/g)]
    .filter((m) => !omit.includes(m[1]) && !/display:\s*none/.test(m[0].slice(0, m[0].indexOf('>'))))
    .map((m) => m[0]);
  const inner = groups.join('')
    .replace(/\s(id|data-(part|fill|stroke|pivot)|inkscape:[a-z]+)="[^"]*"/g, '')
    .replace(INK, 'currentColor')
    .replace(PAPER, 'var(--creature-paper, var(--color-bg))')
    .replace(VIOLET, 'var(--creature-pop, var(--color-pop))')
    .replace(/<path /g, '<path vector-effect="non-scaling-stroke" ')
    .trim();
  return { viewBox: vb, inner };
}
