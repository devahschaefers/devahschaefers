// bun tools/intro/gate-check.mjs
//
// Who gets the site's own intro and who does not, and that the dark over the
// waiting page always lifts, whatever fails. Uses dist/.
import { chromium } from 'playwright';
import { alone, GPU, serve, WINDOWS } from './lib.mjs';
alone();
const server = await serve(), browser = await chromium.launch({ args: GPU });
let failed = 0;
/** The forest and the words fade in this long at most, ms. */
const COMES_UP = 2500;
const PLAYS = true, NONE = false, PHONE = WINDOWS.phone;

/** Opens `path` and says whether an intro played, and that the page is there within so many ms after. */
async function check(what, expected, { path = '/', context: options = {}, focus = true, before, within = 13000 } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options }), page = await context.newPage();
  await context.addInitScript((focus) => {
    if (focus) document.hasFocus = () => true;
    else document.hasFocus = () => false;
    window.hasPlayed = false;
    new MutationObserver(() => { if ('introOn' in document.documentElement.dataset) window.hasPlayed = true; }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-intro-on'] });
  }, focus);
  let isRight = false, got = '';
  try {
    await before?.(page);
    const began = Date.now();
    await page.goto(server.url + path, { waitUntil: 'commit' });
    await page.waitForFunction(() => document.querySelector('h1') && document.readyState === 'complete' && !('intro' in document.documentElement.dataset), null, { timeout: within, polling: 100 });
    const lifted = Date.now() - began;
    await page.waitForTimeout(COMES_UP);
    const { hasPlayed, cover, words, forest } = await page.evaluate(() => ({
      hasPlayed: window.hasPlayed,
      cover: getComputedStyle(document.documentElement, '::after').content,
      words: [...document.querySelectorAll('.reveal > *, .fade-in')].every((el) => getComputedStyle(el).opacity === '1'),
      forest: getComputedStyle(document.querySelector('[data-forest]')).opacity === '1',
    }));
    isRight = hasPlayed === expected && (cover === 'none' || cover === 'normal') && words && forest;
    got = `${hasPlayed ? 'played' : 'no intro'}, the page after ${(lifted / 1000).toFixed(1)} s${words ? '' : ', WITHOUT ITS WORDS'}${forest ? '' : ', WITHOUT THE FOREST'}`;
  } catch (error) { got = String(error).split('\n')[0]; }
  if (!isRight) failed++;
  console.log(isRight ? 'ok  ' : 'FAIL', what.padEnd(40), got);
  await context.close();
}
const visit = (path) => async (page) => { await page.goto(server.url + path); await page.waitForFunction(() => !('intro' in document.documentElement.dataset), null, { timeout: 15000 }); };
const block = (pattern) => async (page) => { await page.route(pattern, (route) => route.abort()); };

await Promise.all([
  check('first visit, home', PLAYS),
  check('home again in the same visit', NONE, { before: visit('/') }),
  check('came in by another page', NONE, { before: visit('/blogs/') }),
]);
// A phone can say that the page has no focus until it is tapped.
await Promise.all([
  check('phone that says it has no focus', PLAYS, { focus: false, context: PHONE }),
  check('the same, another page', NONE, { focus: false, context: PHONE, path: '/blogs/' }),
  check('the same, reduced motion', NONE, { focus: false, context: { ...PHONE, reducedMotion: 'reduce' } }),
]);
await Promise.all([
  check('another page', NONE, { path: '/blogs/' }),
  check('reduced motion', NONE, { context: { reducedMotion: 'reduce' } }),
  check('window without the focus', PLAYS, { focus: false }),
  check('the conductor does not load', NONE, { before: block(/conductor/), within: 6000 }),
  check('the scene does not load', NONE, { before: block(/_astro\/fireflies/), within: 6000 }),
]);
await browser.close(); server.stop();
process.exit(failed ? 1 : 0);
