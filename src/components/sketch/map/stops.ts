// SKETCH. The stops along the trail of a post: which drawing lies beside which section.
import { NEUROTECH } from './neurotech';
import { Plate, WIDE, type Drawing } from './plate';
import { RESUME } from './resume';

const POSTS: Record<string, Drawing>[] = [NEUROTECH, RESUME];
export interface Stop { svg: string; wide: number; high: number }
/** The stop at the section whose heading has this id. */
export function stopAt(id: string): Stop | undefined {
  const post = POSTS.find((drawings) => id in drawings);
  if (!post) return undefined;
  const index = Object.keys(post).indexOf(id), plate = new Plate(index + 11);
  post[id].draw(plate);
  return { svg: plate.svg(), wide: WIDE, high: post[id].high };
}
