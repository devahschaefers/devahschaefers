// The accession catalogue: each Work entry's number, the families it is
// filed under and the plant drawn for it. Shared by the cards, the write-up
// sheets and the blog ledger so a specimen is the same plant everywhere.
import { lenses, work, type LensId, type WorkEntry } from '../../data/work';
import { FAMILY_NAME, FAMILY_OF, specimen, type Family, type Specimen } from './specimen';

export interface Accession {
  entry: WorkEntry;
  i: number;
  no: string;
  filed: LensId[];
  first?: LensId;
  families: Family[];
  /** "Ferns & grasses" */
  family: string;
  spec: Specimen;
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export const catalog: Accession[] = work.map((entry, i) => {
  const filed = lenses.map((l) => l.id).filter((id) => entry.lenses[id]);
  const families = filed.map((id) => FAMILY_OF[id]) as Family[];
  return {
    entry, i, filed, first: filed[0], families,
    no: String(i + 1).padStart(2, '0'),
    family: families.length ? cap(families.map((f) => FAMILY_NAME[f]).join(' & ')) : 'Unfurling',
    spec: specimen(entry.slug, families),
  };
});

export const accession = (slug: string) => catalog.find((a) => a.entry.slug === slug);
