// SKETCH. The drawings of a post: which one belongs to which heading or passage, and where it lies there.
import { NEUROTECH } from './neurotech';
import { Plate, type Drawing, type Place } from './plate';
import { RESUME } from './resume';

const POSTS = [NEUROTECH, RESUME];
/** `beside`: plate.ts, `AtPassage`. */
export interface Stop { svg: string; wide: number; high: number | 'passage'; place: Place; beside?: string }

/** Any number: what is uneven in a drawing hangs on it. */
const SEED = 12;
function stop({ wide, high, draw }: Drawing, place: Place, beside?: string): Stop {
  const plate = new Plate(SEED);
  draw(plate);
  return { svg: plate.svg(), wide, high, place, beside };
}

export function stopAtHeading(id: string): Stop | undefined {
  const drawing = POSTS.map(({ headings }) => headings[id]).find(Boolean);
  return drawing && stop(drawing, 'title');
}
/** `html`: the passage. */
export function stopAtPassage(html: string): Stop | undefined {
  const words = html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' '), found = POSTS.flatMap(({ passages }) => passages).find(({ says }) => words.includes(says));
  return found && stop(found.drawing, found.place, found.beside);
}
