// SKETCH. The open book, both halves lying flat, for pages of another shape
// than the book had: it is drawn as it is and stretched, which the pen does
// not notice (its strokes do not scale).
import { BOOK_BOX, FOLD, INK_UNITS, openBook } from '../book/open-book';

export const flatBook = () => openBook(FOLD.flat);
export const viewBox = (low: number = -BOOK_BOX.down, high: number = BOOK_BOX.up) => [BOOK_BOX.left, -high, BOOK_BOX.right - BOOK_BOX.left, high - low].map((n) => n * INK_UNITS).join(' ');
