// What the page needs to know before the intro itself is loaded.

/** The intro visitors get: the name of a file in scenes/, or '' for none. */
export const OWN_INTRO = 'fireflies';
/** sessionStorage: this visit has had its intro. */
export const SEEN_KEY = 'intro-seen';
/** The conductor gets this long to load, ms; then the page is shown without an intro. */
export const LOAD_WAIT = 3000;

/** The night every intro starts in, 0 to 255 each: the page waits in it (Intro.astro), and it is a scene's first picture. */
export const NIGHT = [11, 12, 17] as const;
