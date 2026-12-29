// What stands on the Work tree, and when it happened. Titles, roles and the
// dates people read come from the write-ups in src/content/work; the spans
// here place each piece on the trunk, and the build fails if a span and its
// write-up disagree (checkSpan in components/work/pieces.ts).

/** A month: year and month, 1-12. */
export type Month = readonly [year: number, month: number];

export interface WorkPiece {
  /** the write-up's file name, and its address: /experience/<slug> */
  slug: string;
  kind: 'work' | 'project';
  from: Month;
  /** the last month; 'present' while it goes on. A single-month project ends when it starts. */
  to: Month | 'present';
}

/** Newest first. */
export const WORK_PIECES: readonly WorkPiece[] = [
  { slug: 'habitual-reward-hacking', kind: 'work', from: [2026, 9], to: [2026, 12] },
  { slug: 'emotion-representations', kind: 'project', from: [2026, 10], to: [2026, 10] },
  { slug: 'kiln', kind: 'project', from: [2026, 8], to: 'present' },
  { slug: 'abundant-ai', kind: 'work', from: [2026, 6], to: 'present' },
  { slug: 'neurotech-eeg', kind: 'work', from: [2026, 1], to: 'present' },
  { slug: 'resume-editing-agent', kind: 'project', from: [2026, 1], to: [2026, 1] },
  { slug: 'chip-power-gnn', kind: 'work', from: [2025, 8], to: [2025, 12] },
  { slug: 'open-project-platform', kind: 'work', from: [2025, 1], to: [2025, 12] },
  { slug: 'ai-file-organizer', kind: 'project', from: [2025, 6], to: [2025, 6] },
  { slug: 'chess-rag', kind: 'work', from: [2025, 1], to: [2025, 5] },
  { slug: 'disaster-nlp', kind: 'project', from: [2025, 1], to: [2025, 1] },
  { slug: 'classroom-scraper', kind: 'work', from: [2024, 8], to: [2025, 1] },
  { slug: 'cubesat', kind: 'work', from: [2021, 8], to: [2024, 9] },
  { slug: 'disinfo-detection', kind: 'project', from: [2023, 6], to: [2023, 6] },
  { slug: 'raycast-calendar', kind: 'project', from: [2022, 8], to: [2022, 8] },
];

/** The pages Work was once sorted into; their addresses still answer (pages/experience). */
export const OLD_CATEGORIES = ['ml', 'swe', 'agents', 'data'] as const;
