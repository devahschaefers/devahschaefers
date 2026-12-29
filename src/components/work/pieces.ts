// The pieces of work as the tree shows them: what stands where comes from
// data/work.ts, what the name tags say comes from the write-ups themselves
// (title, and the context line: "Open Project @ Berkeley · Lead Developer ·
// Jan 2025 — May 2025"). A piece whose dates there and here disagree stops
// the build, so the trunk can never tell another story than the write-up.

import { getCollection } from 'astro:content';
import { WORK_PIECES, type Month, type WorkPiece } from '../../data/work';
import { getWorkPostSlug, groupWorkPosts, type WorkPost } from '../../data/workContent';

export interface PieceOfWork extends WorkPiece {
  post: WorkPost;
  tldr: WorkPost | undefined;
  title: string;
  /** who it was for and as what; empty for a project */
  role: string;
  /** "Jan – May 2025" */
  dates: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const written = ([year, month]: Month) => `${MONTHS[month - 1]} ${year}`;

/** What the write-up's date line must say for this span. */
function spanLine({ kind, from, to }: WorkPiece): string {
  return kind === 'project' && to !== 'present' && written(from) === written(to) ? written(from) : `${written(from)} — ${to === 'present' ? 'Present' : written(to)}`;
}

function checkSpan(piece: WorkPiece, dates: string, where: string) {
  if (spanLine(piece) !== dates) throw new Error(`${where} says "${dates}", but data/work.ts places it at "${spanLine(piece)}"`);
}

/** The year is said once when both ends share it. */
const shortDates = (dates: string) => dates.replace(' — ', ' – ').replace(/^(\w+) (\d{4}) – (\w+) \2$/, '$1 – $3 $2');

/** "Open Project @ Berkeley · Lead Developer" reads "Lead Developer, Open Project" on a tag. */
function shortRole(parts: string[]): string {
  const [place, role] = parts;
  return role ? `${role}, ${place.replace(/ @ .*/, '')}` : place;
}

/** Every piece on the tree, newest first. */
export async function piecesOfWork(): Promise<PieceOfWork[]> {
  const { posts, tldrBySlug } = groupWorkPosts(await getCollection('work'));
  const bySlug = new Map(posts.map((post) => [getWorkPostSlug(post), post]));
  for (const slug of bySlug.keys()) if (!WORK_PIECES.some((piece) => piece.slug === slug)) throw new Error(`${slug} has a write-up but no place on the Work tree (data/work.ts)`);
  return WORK_PIECES.map((piece) => {
    const post = bySlug.get(piece.slug);
    if (!post) throw new Error(`data/work.ts names ${piece.slug}, which has no write-up`);
    const tldr = tldrBySlug.get(piece.slug), parts = (post.data.context ?? '').split(' · ');
    for (const file of [post, tldr]) if (file) checkSpan(piece, (file.data.context ?? '').split(' · ').at(-1)!, file.id);
    const dates = parts.pop()!;
    return { ...piece, post, tldr, title: post.data.title, role: piece.kind === 'work' ? shortRole(parts) : '', dates: shortDates(dates) };
  });
}
