// The flat list behind the Work register: every role and project once, keyed
// by write-up slug, carrying its wording per lens. Built from experience.ts
// (the source of which lens shows what, and in what order); no copy lives
// here except the current role, which has no write-up.
import { categories, type Category } from './experience';

export type LensId = 'ml' | 'swe' | 'agents' | 'data';

export interface LensWording {
  /** the short per-lens name of the work (roles only) */
  summary?: string;
  /** roles */
  bullets?: string[];
  /** projects */
  description?: string;
  stat?: string;
  /** position within the lens: roles first, then projects, as experience.ts orders them */
  rank: number;
}

export interface WorkEntry {
  slug: string;
  kind: 'role' | 'project';
  /** role name or project title */
  title: string;
  company?: string;
  dates?: string;
  lenses: Partial<Record<LensId, LensWording>>;
  /** an outside link instead of a write-up */
  link?: string;
  current?: boolean;
}

export const lenses = categories as (Category & { id: LensId })[];

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "Aug 2025 — Dec 2025" → [end, start] as sortable month counts */
function span(dates = ''): [number, number] {
  const [start, end] = dates.split('—').map((part) => {
    const [mon, year] = part.trim().toLowerCase().split(/\s+/);
    if (mon === 'present') return Infinity;
    return Number(year) * 12 + MONTHS.indexOf(mon);
  });
  return [end ?? start ?? 0, start ?? 0];
}

function build(): WorkEntry[] {
  const bySlug = new Map<string, WorkEntry>();

  for (const cat of lenses) {
    let rank = 0;
    for (const exp of cat.experiences) {
      if (!exp.postSlug) continue;
      const entry = bySlug.get(exp.postSlug) ?? {
        slug: exp.postSlug, kind: 'role' as const, title: exp.role, company: exp.company, dates: exp.dates, lenses: {},
      };
      entry.lenses[cat.id] = { summary: exp.summary, bullets: exp.bullets, rank: rank++ };
      bySlug.set(exp.postSlug, entry);
    }
    for (const project of cat.projects) {
      if (!project.postSlug) continue;
      const entry = bySlug.get(project.postSlug) ?? {
        slug: project.postSlug, kind: 'project' as const, title: project.title, lenses: {},
      };
      entry.lenses[cat.id] = { description: project.description, stat: project.stat, rank: rank++ };
      bySlug.set(project.postSlug, entry);
    }
  }

  const all = [...bySlug.values()];
  // Roles newest first; projects in the order experience.ts first names them.
  const roles = all.filter((e) => e.kind === 'role').sort((a, b) => {
    const [ae, as] = span(a.dates), [be, bs] = span(b.dates);
    return be === ae ? bs - as : be > ae ? 1 : -1;
  });
  const projects = all.filter((e) => e.kind === 'project');

  return [
    {
      slug: 'abundant', kind: 'role', title: 'Member of Technical Staff', company: 'Abundant',
      link: 'https://www.abundant.ai/', current: true, lenses: {},
    },
    ...roles,
    ...projects,
  ];
}

export const work: WorkEntry[] = build();

export interface WorkRow {
  entry: WorkEntry;
  /** the lens whose wording and write-up route this row uses */
  lens?: LensId;
  wording?: LensWording;
  /** the other lenses this entry is also written for */
  others: LensId[];
  href?: string;
  /** a project's one number: this lens's, else the first lens that has one */
  stat?: string;
  /** the years on the register's right edge: "2024–25", "2026–now", "current" */
  when?: string;
}

/** "Aug 2024 — Jan 2025" → "2024–25"; "Jan 2026 — Present" → "2026–now" */
function years(dates?: string): string | undefined {
  if (!dates) return undefined;
  const [from, to = ''] = dates.split('—').map((part) => part.trim());
  const a = from.match(/\d{4}/)?.[0];
  const b = /present/i.test(to) ? 'now' : to.match(/\d{4}/)?.[0];
  if (!a) return undefined;
  if (!b || b === a) return a;
  return b === 'now' ? `${a}–now` : `${a}–${b.slice(2)}`;
}

function row(entry: WorkEntry, lens?: LensId): WorkRow {
  const filed = lenses.map((l) => l.id).filter((id) => entry.lenses[id]);
  const use = lens && entry.lenses[lens] ? lens : filed[0];
  const wording = use ? entry.lenses[use] : undefined;
  return {
    entry,
    lens: use,
    wording,
    others: filed.filter((id) => id !== use),
    href: entry.link ?? (use ? `/experience/${use}/${entry.slug}` : undefined),
    stat: entry.kind === 'project' ? wording?.stat ?? filed.map((id) => entry.lenses[id]!.stat).find(Boolean) : undefined,
    when: entry.current ? 'current' : years(entry.dates),
  };
}

/** The register as one lens reads it: the current role, the lens's entries
    in rank order, then everything else. With no lens, everything in order. */
export function register(lens?: LensId): { current: WorkRow[]; top: WorkRow[]; also: WorkRow[] } {
  const current = work.filter((e) => e.current).map((e) => row(e));
  const rest = work.filter((e) => !e.current);
  if (!lens) return { current, top: rest.map((e) => row(e)), also: [] };
  return {
    current,
    top: rest
      .filter((e) => e.lenses[lens])
      .sort((a, b) => a.lenses[lens]!.rank - b.lenses[lens]!.rank)
      .map((e) => row(e, lens)),
    also: rest.filter((e) => !e.lenses[lens]).map((e) => row(e)),
  };
}
