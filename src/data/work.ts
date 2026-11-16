// The work, flat. One entry per write-up, keyed by slug, built from
// experience.ts with no new copy: each lens an entry appears under keeps its
// own wording (summary, bullets or description) and its rank inside that
// lens. experience.ts stays the source of which lens shows what.
import { categories } from './experience';

export type LensId = 'ml' | 'swe' | 'agents' | 'data';

export interface LensWording {
  /** short line under the title (roles only) */
  summary?: string;
  /** roles */
  bullets?: string[];
  /** projects */
  description?: string;
  stat?: string;
  /** position inside the lens: roles first, then projects */
  rank: number;
}

export interface WorkEntry {
  slug: string;
  kind: 'role' | 'project';
  /** role name or project title */
  title: string;
  company?: string;
  dates?: string;
  /** an outside link instead of a write-up */
  link?: string;
  current?: boolean;
  lenses: Partial<Record<LensId, LensWording>>;
}

export const lenses = categories.map((c) => ({ id: c.id as LensId, label: c.label, tagline: c.tagline }));

const bySlug = new Map<string, WorkEntry>();

for (const cat of categories) {
  const id = cat.id as LensId;
  cat.experiences.forEach((exp, i) => {
    if (!exp.postSlug) return;
    let e = bySlug.get(exp.postSlug);
    if (!e) {
      e = { slug: exp.postSlug, kind: 'role', title: exp.role, company: exp.company, dates: exp.dates, lenses: {} };
      bySlug.set(e.slug, e);
    }
    e.lenses[id] = { summary: exp.summary, bullets: exp.bullets, rank: i };
  });
  cat.projects.forEach((p, i) => {
    if (!p.postSlug) return;
    let e = bySlug.get(p.postSlug);
    if (!e) {
      e = { slug: p.postSlug, kind: 'project', title: p.title, lenses: {} };
      bySlug.set(e.slug, e);
    }
    e.lenses[id] = { description: p.description, stat: p.stat, rank: cat.experiences.length + i };
  });
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** "Jan 2026 — Present" → 2026.0, for newest-first ordering */
function started(dates?: string) {
  const m = dates?.match(/([A-Za-z]{3})\w*\s+(\d{4})/);
  return m ? +m[2] + MONTHS.indexOf(m[1].toLowerCase()) / 12 : 0;
}

/** Where I am now. No write-up, so it only links out. */
export const current: WorkEntry = {
  slug: 'abundant',
  kind: 'role',
  title: 'Member of Technical Staff',
  company: 'Abundant',
  link: 'https://www.abundant.ai/',
  current: true,
  lenses: {},
};

const written = [...bySlug.values()];
const roles = written.filter((e) => e.kind === 'role').sort((a, b) => started(b.dates) - started(a.dates));
const projects = written.filter((e) => e.kind === 'project');

/** Everything: the current role, roles newest first, then projects. */
export const work: WorkEntry[] = [current, ...roles, ...projects];

export const firstLens = (e: WorkEntry) => Object.keys(e.lenses)[0] as LensId | undefined;

export interface WorkView {
  entry: WorkEntry;
  /** matches the lens (everything matches when there is none) */
  lit: boolean;
  /** the wording to show: the lens's own, else the entry's first */
  wording?: LensWording;
  href: string;
}

/** The entries as one lens sees them: matching ones first in the lens's own
    order and wording, the rest after in the everything order. */
export function viewWork(lens: LensId | null): WorkView[] {
  const view = (entry: WorkEntry): WorkView => {
    if (entry.link) return { entry, lit: true, href: entry.link };
    const own = lens ? entry.lenses[lens] : undefined;
    const first = firstLens(entry)!;
    return {
      entry,
      lit: !lens || !!own,
      wording: own ?? entry.lenses[first],
      href: `/experience/${own ? lens : first}/${entry.slug}`,
    };
  };
  const all = work.map(view);
  if (!lens) return all;
  const lit = all.filter((v) => v.lit && !v.entry.link).sort((a, b) => a.wording!.rank - b.wording!.rank);
  return [...all.filter((v) => v.entry.link), ...lit, ...all.filter((v) => !v.lit)];
}
