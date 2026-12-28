// The drawings among the words of the posts: which one belongs to which heading
// or passage, and where it lies there.
import { NEUROTECH } from './neurotech';
import { Plate, type Drawing, type Place } from './plate';
import { RESUME } from './resume';

const POSTS = [NEUROTECH, RESUME];
/** One of them, drawn. `beside`: plate.ts, `AtPassage`. */
export interface PlacedDrawing { svg: string; wide: number; high: number | 'passage'; place: Place; beside?: string }

/** Any number: what is uneven in a drawing hangs on it. */
const SEED = 12;
function placed({ wide, high, draw }: Drawing, place: Place, beside?: string): PlacedDrawing {
  const plate = new Plate(SEED);
  draw(plate);
  return { svg: plate.svg(), wide, high, place, beside };
}

export function drawingAtHeading(id: string): PlacedDrawing | undefined {
  const drawing = POSTS.map(({ headings }) => headings[id]).find(Boolean);
  return drawing && placed(drawing, 'title');
}
/** `html`: the passage. */
export function drawingAtPassage(html: string): PlacedDrawing | undefined {
  const words = html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' '), found = POSTS.flatMap(({ passages }) => passages).find(({ says }) => words.includes(says));
  return found && placed(found.drawing, found.place, found.beside);
}
