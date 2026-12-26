// SKETCH. The styles of page the close-up book can have, all in the forest's ink.
export const PAPERS = [
  { key: 'branches', name: 'Branches' },
  { key: 'printed', name: 'Old print' },
  { key: 'storybook', name: 'Storybook' },
  { key: 'torn', name: 'Torn sheets' },
  { key: 'map', name: 'Trail map' },
] as const;
/** `worn` is the paper of the round before: darker edges and shafts of light. */
export type Paper = (typeof PAPERS)[number]['key'] | 'worn';
