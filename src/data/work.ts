// A flat list of the work, keyed by slug, built from experience.ts. No new
// copy lives here: each entry keeps the wording every lens gives it, so a page
// can show the same role or project tailored to whichever lens is being read.
import { categories } from './experience';

export type LensId = 'ml' | 'swe' | 'agents' | 'data';

export interface Lens {
  id: LensId;
  label: string;
  tagline: string;
}

export interface LensView {
  /** position in that lens: roles first, then projects, as experience.ts lists them */
  rank: number;
  summary?: string;
  bullets?: string[];
  description?: string;
  stat?: string;
}

export interface WorkEntry {
  slug: string;
  kind: 'role' | 'project';
  /** the role held, or the project's title */
  title: string;
  company?: string;
  dates?: string;
  /** an outside link, for an entry with no write-up */
  link?: string;
  current?: boolean;
  lenses: Partial<Record<LensId, LensView>>;
}

export const lenses: Lens[] = categories.map(({ id, label, tagline }) => ({
  id: id as LensId,
  label,
  tagline,
}));

const bySlug = new Map<string, WorkEntry>();

for (const cat of categories) {
  const lens = cat.id as LensId;
  let rank = 0;

  for (const exp of cat.experiences) {
    rank += 1;
    if (!exp.postSlug) continue;
    const entry: WorkEntry = bySlug.get(exp.postSlug) ?? {
      slug: exp.postSlug,
      kind: 'role',
      title: exp.role,
      company: exp.company,
      dates: exp.dates,
      lenses: {},
    };
    entry.lenses[lens] = { rank, summary: exp.summary, bullets: exp.bullets };
    bySlug.set(exp.postSlug, entry);
  }

  for (const project of cat.projects) {
    rank += 1;
    if (!project.postSlug) continue;
    const entry: WorkEntry = bySlug.get(project.postSlug) ?? {
      slug: project.postSlug,
      kind: 'project',
      title: project.title,
      lenses: {},
    };
    entry.lenses[lens] = { rank, description: project.description, stat: project.stat };
    bySlug.set(project.postSlug, entry);
  }
}

/** The current role. No write-up yet, so it only links out. */
export const currentRole: WorkEntry = {
  slug: 'abundant',
  kind: 'role',
  title: 'Member of Technical Staff',
  company: 'Abundant',
  link: 'https://www.abundant.ai/',
  current: true,
  lenses: {},
};

/** Roles first, then projects, each in the order experience.ts first names them. */
export const work: WorkEntry[] = [
  ...[...bySlug.values()].filter((e) => e.kind === 'role'),
  ...[...bySlug.values()].filter((e) => e.kind === 'project'),
];

export const workBySlug = new Map(work.map((e) => [e.slug, e]));

export const lensIds = (entry: WorkEntry) => Object.keys(entry.lenses) as LensId[];

/** The lens an entry is read through when none is chosen: its first. */
export const firstLens = (entry: WorkEntry) => lensIds(entry)[0];

/** Entries on one lens, in rank order. */
export const workFor = (lens: LensId) =>
  work
    .filter((e) => e.lenses[lens])
    .sort((a, b) => a.lenses[lens]!.rank - b.lenses[lens]!.rank);

export const workHref = (entry: WorkEntry, lens?: LensId | null) =>
  entry.link ?? `/experience/${lens && entry.lenses[lens] ? lens : firstLens(entry)}/${entry.slug}`;
