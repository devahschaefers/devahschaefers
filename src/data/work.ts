// The work, flat. experience.ts groups entries by lens (ML, SWE, Agents,
// Data) and repeats an entry under each lens it belongs to, reworded for
// that audience. This turns it inside out: one entry per write-up slug, with
// the wording for each lens hanging off it. No copy is written here; every
// string comes from experience.ts.
import { categories, type Category } from './experience';

export type LensId = 'ml' | 'swe' | 'agents' | 'data';

export interface LensWording {
  /** what was built, in a few words (a role's `summary`, a project's title) */
  summary: string;
  /** a role's bullets for this lens */
  bullets?: string[];
  /** a project's description for this lens */
  description?: string;
  stat?: string;
  /** position within the lens, roles before projects, 0 first */
  rank: number;
}

export interface WorkEntry {
  slug: string;
  kind: 'role' | 'project';
  /** the role held, or the project's name */
  title: string;
  company?: string;
  dates?: string;
  /** set for a role with no write-up: where its name links */
  link?: string;
  current?: boolean;
  lenses: Partial<Record<LensId, LensWording>>;
}

export const lenses = categories as (Category & { id: LensId })[];
export const lensIds = lenses.map((l) => l.id);
export const getLens = (id: string | undefined) => lenses.find((l) => l.id === id);

/** The current role. There is no write-up, so it only ever links out. */
export const currentRole: WorkEntry = {
  slug: 'abundant',
  kind: 'role',
  title: 'Member of Technical Staff',
  company: 'Abundant',
  link: 'https://www.abundant.ai/',
  current: true,
  lenses: {},
};

function build(): WorkEntry[] {
  const bySlug = new Map<string, WorkEntry>();
  for (const lens of lenses) {
    let rank = 0;
    for (const exp of lens.experiences) {
      if (!exp.postSlug) continue;
      let e = bySlug.get(exp.postSlug);
      if (!e) {
        e = { slug: exp.postSlug, kind: 'role', title: exp.role, company: exp.company, dates: exp.dates, lenses: {} };
        bySlug.set(e.slug, e);
      }
      e.lenses[lens.id] = { summary: exp.summary, bullets: exp.bullets, rank: rank++ };
    }
    for (const project of lens.projects) {
      if (!project.postSlug) continue;
      let e = bySlug.get(project.postSlug);
      if (!e) {
        e = { slug: project.postSlug, kind: 'project', title: project.title, lenses: {} };
        bySlug.set(e.slug, e);
      }
      e.lenses[lens.id] = { summary: project.title, description: project.description, stat: project.stat, rank: rank++ };
    }
  }
  return [...bySlug.values()];
}

/** Every write-up once, in the order experience.ts first mentions it. */
export const work: WorkEntry[] = build();

/** The lens an entry is shown under: the one asked for if it has it, else its first. */
export function lensOf(entry: WorkEntry, lens?: LensId): LensId {
  if (lens && entry.lenses[lens]) return lens;
  return lensIds.find((id) => entry.lenses[id])!;
}

export const wording = (entry: WorkEntry, lens?: LensId) => entry.lenses[lensOf(entry, lens)]!;

/** The write-up, under the lens it is being shown for. */
export const hrefOf = (entry: WorkEntry, lens?: LensId) =>
  entry.link ?? `/experience/${lensOf(entry, lens)}/${entry.slug}`;

/** The lead entries: a lens's top three, or with no lens the top of each. */
export function picks(lens?: LensId): { entry: WorkEntry; lens: LensId }[] {
  if (lens) {
    return work
      .filter((e) => e.lenses[lens])
      .sort((a, b) => a.lenses[lens]!.rank - b.lenses[lens]!.rank)
      .slice(0, 3)
      .map((entry) => ({ entry, lens }));
  }
  const seen = new Set<string>();
  const out: { entry: WorkEntry; lens: LensId }[] = [];
  for (const id of lensIds) {
    const top = work
      .filter((e) => e.lenses[id] && !seen.has(e.slug))
      .sort((a, b) => a.lenses[id]!.rank - b.lenses[id]!.rank)[0];
    if (top) { seen.add(top.slug); out.push({ entry: top, lens: id }); }
  }
  return out;
}

/** Everything the picks left out: the rest of the lens first, then the others. */
export function rest(lens?: LensId): { entry: WorkEntry; lens: LensId }[] {
  const lead = new Set(picks(lens).map((p) => p.entry.slug));
  const left = work.filter((e) => !lead.has(e.slug));
  const inLens = lens
    ? left.filter((e) => e.lenses[lens]).sort((a, b) => a.lenses[lens]!.rank - b.lenses[lens]!.rank)
    : [];
  const others = left.filter((e) => !inLens.includes(e));
  return [...inLens, ...others].map((entry) => ({ entry, lens: lensOf(entry, lens) }));
}

/** The first sentence of a longer description. */
export function firstSentence(text: string): string {
  const m = text.match(/^(.*?[.!?])\s+(?=[A-Z0-9])/);
  return m ? m[1] : text;
}
