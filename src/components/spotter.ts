// The field card's memory: which of the clearing's six residents this
// visitor has spotted. Kept in localStorage when there is one and in memory
// when there is not (private windows, blocked storage), so the card always
// works for the length of a visit. The state is mirrored on <html> as
// data-spotted="owl fox ..." and every drawing of the card styles itself
// from that, so nothing has to be re-rendered when a find lands.

export const SPOTS = ['owl', 'woodpecker', 'fox', 'deer', 'bear', 'firefly'] as const;
export type Spot = (typeof SPOTS)[number];

const KEY = 'spotter-card';
const mem = new Set<Spot>();
let stampTimer = 0;

function load(): Set<Spot> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (Array.isArray(raw)) for (const s of raw) if ((SPOTS as readonly string[]).includes(s)) mem.add(s);
  } catch { /* storage unavailable: this visit only */ }
  return mem;
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify([...mem])); } catch { /* not remembered */ }
}

const WORDS = ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'All six'];

/** Write the state onto the page: the attribute the CSS reads, the tallies. */
export function apply() {
  const seen = load();
  const root = document.documentElement;
  root.dataset.spotted = SPOTS.filter((s) => seen.has(s)).join(' ');
  root.toggleAttribute('data-spotted-all', seen.size === SPOTS.length);
  document.dispatchEvent(new CustomEvent('spotter:change'));
  for (const el of document.querySelectorAll<HTMLElement>('[data-spot-count]')) {
    el.textContent = seen.size === SPOTS.length ? 'All six spotted' : `${WORDS[seen.size]} of six spotted`;
  }
  for (const el of document.querySelectorAll<HTMLElement>('[data-spot-state]')) {
    el.textContent = seen.has(el.dataset.spotState as Spot) ? 'spotted' : 'not yet spotted';
  }
}

export function has(s: Spot) { return load().has(s); }

/** A find. Returns false if it was already on the card. */
export function found(s: Spot): boolean {
  if (load().has(s)) return false;
  mem.add(s);
  save();
  apply();
  // The stamp lands on this creature's row (FieldCard.astro animates it).
  const root = document.documentElement;
  root.dataset.stamp = s;
  window.clearTimeout(stampTimer);
  stampTimer = window.setTimeout(() => delete root.dataset.stamp, 1600);
  const live = document.querySelector<HTMLElement>('[data-spot-live]');
  if (live) live.textContent = `Spotted: the ${s}. ${mem.size} of six on your field card.`;
  return true;
}

export function reset() {
  mem.clear();
  try { localStorage.removeItem(KEY); } catch { /* nothing kept */ }
  delete document.documentElement.dataset.stamp;
  apply();
}
