// SKETCH. Prints what is on the page onto its curve (bend.ts). Each word is
// set down by itself, a hair lower, turned and narrower where the paper is; it
// stays ordinary text: sharp at any size, to be selected and searched. Rules
// (under links, table rows, headings, lines of dots) are drawn along the
// curve, since a border can only be straight.
import { drop, moved, narrowed, slope } from './bend';

const SVG = 'http://www.w3.org/2000/svg';
/** Words end at a space, or after a hyphen or dash. */
const WORD = /\s+|[^\s-–—]+[-–—]?|[-–—]/g;
/** What must not begin a line, when it follows the end of a link or of bold words. */
const CLINGS = /^[.,:;!?)\]’'"”]+/;

function intoWords(print: HTMLElement) {
  const walker = document.createTreeWalker(print, NodeFilter.SHOW_TEXT), texts: Text[] = [];
  while (walker.nextNode()) if ((walker.currentNode as Text).data.trim() && !walker.currentNode.parentElement!.closest('svg, script, style')) texts.push(walker.currentNode as Text);
  for (const text of texts) {
    let words = text.data;
    const before = text.previousSibling, clinging = words.match(CLINGS)?.[0], last = before instanceof HTMLElement ? [...before.querySelectorAll('.word')].at(-1) : null;
    if (clinging && last) {
      const after = document.createElement('span');
      after.className = 'after'; after.textContent = clinging; last.append(after);
      words = words.slice(clinging.length);
    }
    const out = document.createDocumentFragment();
    for (const [part] of words.matchAll(WORD)) {
      if (!part.trim()) { out.append(' '); continue; }
      const word = document.createElement('span');
      word.className = 'word'; word.textContent = part; out.append(word);
    }
    text.replaceWith(out);
  }
}

function press(page: HTMLElement) {
  const zoom = page.currentCSSZoom ?? 1, print = page.querySelector<HTMLElement>('[data-print]')!, lines = page.querySelector<SVGSVGElement>('[data-lines]')!;
  const things = [...print.querySelectorAll<HTMLElement>('.word, [data-lies]')];
  for (const el of things) el.style.transform = '';
  const box = page.getBoundingClientRect(), wide = box.width / zoom;
  const at = things.map((el) => { const r = el.getBoundingClientRect(); return (r.left + r.width / 2 - box.left) / box.width; });
  // Rules, before anything is moved.
  const rules: { from: number; to: number; y: number; cls: string }[] = [];
  const rule = (r: DOMRect, y: number, cls: string) => rules.push({ from: (r.left - box.left) / box.width, to: (r.right - box.left) / box.width, y: (y - box.top) / zoom, cls });
  for (const el of print.querySelectorAll('[data-rule]')) { const r = el.getBoundingClientRect(); rule(r, r.top + r.height / 2, (el as HTMLElement).dataset.rule || 'rule'); }
  for (const link of print.querySelectorAll('.work-post a')) for (const r of link.getClientRects()) rule(r, r.bottom - 1.5 * zoom, 'link');
  for (const row of print.querySelectorAll('tr')) { const r = row.getBoundingClientRect(); rule(r, r.bottom, row.parentElement!.tagName === 'THEAD' ? 'row head' : 'row'); }
  things.forEach((el, i) => {
    const t = at[i], thin = el.dataset.lies === undefined ? narrowed(t) : 1;
    el.style.transform = `translate(${(moved(t) * wide).toFixed(2)}px,${drop(t).toFixed(2)}px) rotate(${(slope(t) / wide).toFixed(4)}rad)${thin < 0.999 ? ` scaleX(${thin.toFixed(3)})` : ''}`;
  });
  lines.replaceChildren(...rules.map(({ from, to, y, cls }) => {
    const path = document.createElementNS(SVG, 'path'), steps = Math.max(2, Math.ceil((to - from) * 26));
    path.setAttribute('class', cls);
    path.setAttribute('d', Array.from({ length: steps + 1 }, (_, i) => { const t = from + ((to - from) * i) / steps; return `${i ? 'L' : 'M'}${((t + moved(t)) * wide).toFixed(1)} ${(y + drop(t)).toFixed(2)}`; }).join(''));
    return path;
  }));
  page.classList.add('is-printed');
}

export function printPage() {
  const page = document.querySelector<HTMLElement>('[data-bent-page]');
  if (!page || page.dataset.set) return;
  page.dataset.set = 'true';
  intoWords(page.querySelector('[data-print]')!);
  press(page);
  document.fonts?.ready.then(() => press(page));
  let wide = page.clientWidth;
  new ResizeObserver(() => { if (page.clientWidth !== wide) { wide = page.clientWidth; press(page); } }).observe(page);
}
