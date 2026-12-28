// SKETCH. The drawings of a post: which one belongs to which heading or passage, and where it lies there.
import { NEUROTECH } from './neurotech';
import { Plate, WIDE, type Drawing, type Place } from './plate';
import { RESUME } from './resume';

const POSTS = [NEUROTECH, RESUME];
export interface Stop { svg: string; wide: number; high: number | 'passage'; place: Place; /** in the margin: % of the way down what it stands beside */ down: number }

/** Any number: what is uneven in a drawing hangs on it. */
const SEED = 12;
function stop({ wide = WIDE, high, draw }: Drawing, place: Place = 'margin', down = 0): Stop {
  const plate = new Plate(SEED);
  draw(plate);
  return { svg: plate.svg(), wide, high, place, down: down * 100 };
}

export function stopAtHeading(id: string): Stop | undefined {
  const post = POSTS.find(({ headings }) => headings[id]);
  return post && stop(post.headings[id], post.headingsPlace);
}
/** `html`: the passage. */
export function stopAtPassage(html: string): Stop | undefined {
  const words = html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' '), found = POSTS.flatMap(({ passages }) => passages).find(({ says }) => words.includes(says));
  return found && stop(found.drawing, found.place, found.down);
}
