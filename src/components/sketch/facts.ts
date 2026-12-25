// SKETCH. The short version of a piece, as its separate facts.
import type { PieceOfWork } from '../work/pieces';

const html = (text: string) => text.trim().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`(.+?)`/g, '<code>$1</code>');
export const factsOf = (piece: PieceOfWork) => (piece.tldr?.body ?? '').split(/\n-\s+/).slice(1).map((fact) => html(fact.replace(/\s+/g, ' ')));
export const yearOf = (piece: PieceOfWork) => (piece.to === 'present' ? piece.from : piece.to)[0];
