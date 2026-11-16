// What hangs deeper in the forest. Every page names the sheets one step
// further in (its children, or its siblings on a leaf page) and the sheets
// behind it; Depth.astro hangs them and the four section sheets around the
// near one. No copy is written here: titles and lines come from
// experience.ts, the write-ups' frontmatter and classes.ts.
import { categories, type Category } from './experience';

export interface FarItem {
  /** unique on the page; also the shared view-transition name with its near sheet */
  key: string;
  href: string;
  /** hand-lettered on the board above the slip */
  label: string;
  /** the first, readable line on the slip */
  title?: string;
  /** real lines from the page it leads to, drawn small */
  lines: string[];
}

export interface Crumb { href: string; label: string }

export const CLEARING: Crumb = { href: '/', label: 'the clearing' };

/** Every linked entry of a lens, in the order the lens lists them. */
export function lensEntries(cat: Category) {
  return [
    ...cat.experiences.filter((e) => e.postSlug).map((e) => ({
      slug: e.postSlug!, title: e.summary, sub: `${e.role}, ${e.company}`,
    })),
    ...cat.projects.filter((p) => p.postSlug).map((p) => ({
      slug: p.postSlug!, title: p.title, sub: 'Project',
    })),
  ];
}

export function lensItem(cat: Category): FarItem {
  return {
    key: `lens-${cat.id}`,
    href: `/experience/${cat.id}`,
    label: cat.label,
    title: cat.tagline,
    lines: lensEntries(cat).map((e) => e.title),
  };
}

export const lensItems = (except?: string): FarItem[] =>
  categories.filter((c) => c.id !== except).map(lensItem);

/**
 * The short name a write-up goes by on the lenses (a role's one-line
 * summary, or a project's title), for boards too small for a post title.
 */
export function shortName(slug: string): string | undefined {
  for (const c of categories) {
    const e = c.experiences.find((x) => x.postSlug === slug);
    if (e) return e.summary;
    const p = c.projects.find((x) => x.postSlug === slug);
    if (p) return p.title;
  }
  return undefined;
}

/** The write-ups either side of this one in its lens: the next first. */
export function neighbours(cat: Category, slug: string) {
  const all = lensEntries(cat);
  const i = all.findIndex((e) => e.slug === slug);
  const prev = i > 0 ? all[i - 1] : null;
  const next = i >= 0 && i < all.length - 1 ? all[i + 1] : null;
  return { prev, next };
}
