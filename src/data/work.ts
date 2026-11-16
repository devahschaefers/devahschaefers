// The work, as one flat list keyed by write-up slug. Nothing here is new
// copy: every entry is assembled from experience.ts, which stays the source
// of which lens shows what and how it words it. A lens (ML, SWE, Agents,
// Data) is a way of telling the same list: its own order, its own summary,
// its own bullets.
import { categories } from './experience';

export type LensId = 'ml' | 'swe' | 'agents' | 'data';

/** One lens's wording of an entry. */
export interface LensView {
  /** position in that lens's telling, roles before projects */
  rank: number;
  summary?: string;
  bullets?: string[];
  description?: string;
  stat?: string;
}

export interface WorkEntry {
  slug: string;
  kind: 'role' | 'project';
  /** the role, or the project's title */
  title: string;
  company?: string;
  dates?: string;
  /** where the entry leads when it has no write-up */
  link?: string;
  current?: boolean;
  lenses: Partial<Record<LensId, LensView>>;
  /** the first lens that lists it: the wording the "everything" view uses */
  first?: LensId;
}

/** Each lens has a resident of the clearing who vouches for it. */
export const GUIDES = {
  ml: { animal: 'owl', mark: 'feather' },
  swe: { animal: 'woodpecker', mark: 'peck' },
  agents: { animal: 'fox', mark: 'paw' },
  data: { animal: 'deer', mark: 'hoof' },
} as const satisfies Record<LensId, { animal: string; mark: string }>;

export const lenses = categories.map((c) => ({
  id: c.id as LensId,
  label: c.label,
  tagline: c.tagline,
  ...GUIDES[c.id as LensId],
}));

export type Lens = (typeof lenses)[number];

function build(): WorkEntry[] {
  const bySlug = new Map<string, WorkEntry>();
  const roles: WorkEntry[] = [];
  const projects: WorkEntry[] = [];

  for (const cat of categories) {
    const lens = cat.id as LensId;
    let rank = 0;
    for (const exp of cat.experiences) {
      if (!exp.postSlug) continue;
      let e = bySlug.get(exp.postSlug);
      if (!e) {
        e = { slug: exp.postSlug, kind: 'role', title: exp.role, company: exp.company, dates: exp.dates, lenses: {}, first: lens };
        bySlug.set(e.slug, e);
        roles.push(e);
      }
      e.lenses[lens] = { rank: rank++, summary: exp.summary, bullets: exp.bullets };
    }
    for (const p of cat.projects) {
      if (!p.postSlug) continue;
      let e = bySlug.get(p.postSlug);
      if (!e) {
        e = { slug: p.postSlug, kind: 'project', title: p.title, lenses: {}, first: lens };
        bySlug.set(e.slug, e);
        projects.push(e);
      }
      e.lenses[lens] = { rank: rank++, description: p.description, stat: p.stat };
    }
  }

  const abundant: WorkEntry = {
    slug: 'abundant',
    kind: 'role',
    title: 'Member of Technical Staff',
    company: 'Abundant',
    link: 'https://www.abundant.ai/',
    current: true,
    lenses: {},
  };

  return [abundant, ...roles, ...projects];
}

/** Everything, in "everything" order: the current role, roles, then projects. */
export const work: WorkEntry[] = build();

/** A lens's telling: what it vouches for in its own order, then the rest. */
export function tell(lens?: LensId) {
  if (!lens) return { picks: work, rest: [] as WorkEntry[] };
  const picks = work
    .filter((e) => e.lenses[lens])
    .sort((a, b) => a.lenses[lens]!.rank - b.lenses[lens]!.rank);
  const rest = work.filter((e) => !e.lenses[lens] && !e.current);
  return { picks: [...work.filter((e) => e.current), ...picks], rest };
}

/** The wording to show for an entry under a lens (or its first lens). */
export function wording(e: WorkEntry, lens?: LensId): LensView | undefined {
  return (lens && e.lenses[lens]) || (e.first && e.lenses[e.first]) || undefined;
}

/** The write-up an entry leads to from a given view, with the way back. */
export function writeupHref(e: WorkEntry, lens?: LensId): string | undefined {
  if (e.link) return e.link;
  if (!e.first) return undefined;
  if (lens && e.lenses[lens]) return `/experience/${lens}/${e.slug}`;
  return `/experience/${e.first}/${e.slug}?from=${lens ?? 'all'}`;
}
