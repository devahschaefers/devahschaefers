// Which drawing stands for which piece of work.

import { desktop } from './desktop';
import { servers, trophy, faces } from './research';
import { calendar } from './calendar';
import { chessKnight } from './chess-knight';
import { chip } from './chip';
import { clubKey } from './club-key';
import { electrodeHead } from './electrode-head';
import type { Easel } from './easel';
import { folders } from './folders';
import { magnifier } from './magnifier';
import { messageBird } from './message-bird';
import { openDoor } from './open-door';
import { parcel } from './parcel';
import { resumePage } from './resume-page';
import { satellite } from './satellite';

const DRAWINGS: Record<string, (easel: Easel) => void> = {
  'abundant-ai': servers,
  'habitual-reward-hacking': trophy,
  'emotion-representations': faces,
  kiln: desktop,
  'neurotech-eeg': electrodeHead,
  'resume-editing-agent': resumePage,
  'chip-power-gnn': chip,
  'open-project-platform': clubKey,
  'ai-file-organizer': folders,
  'chess-rag': chessKnight,
  'disaster-nlp': messageBird,
  'classroom-scraper': openDoor,
  cubesat: satellite,
  'disinfo-detection': magnifier,
  'raycast-calendar': calendar,
};
/** The drawing for a piece of work; one that has none yet is a parcel. */
export const drawingOf = (slug: string) => DRAWINGS[slug] ?? parcel;
