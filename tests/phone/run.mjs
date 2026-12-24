// bun run test:phone      (uses dist/: build first)
//
// Goes to every place and back on a phone, and checks that the clearing is
// then as it was: its trunks, the book and the backpack, all in the window;
// and that the fire and the log, once there, do not go out and come up again.
//
// The browser has to behave as a phone's (isMobile): that one widens its
// window when something sticks out of the page, and the forest, measuring just
// then, would stand its right-hand trunk outside the screen.

import { chromium } from 'playwright';
import { GPU, serve } from '../../tools/intro/lib.mjs';

const PHONES = { 'iPhone in Safari': { width: 390, height: 664 }, 'small Android': { width: 360, height: 740 }, 'large phone': { width: 430, height: 932 } };
const PLACES = ['/blogs', '/experience', '/classes'];
/** The camera is there, and the forest has drawn what it was told, ms after a tap. */
const TRIP_OVER = 3000;
/** Nothing moves by more than this, px. */
const SAME = 1;

const inClearing = () => {
  const box = (selector) => { const { left, right } = document.querySelector(selector).getBoundingClientRect(); return { left, right }; };
  return {
    width: innerWidth,
    trunks: [...document.querySelectorAll('[data-forest-trunks] > g')].map((trunk) => trunk.transform.baseVal.consolidate().matrix.e),
    book: box('[data-belonging="book"]'), pose: document.querySelector('[data-belonging="book"]').dataset.pose, backpack: box('[data-belonging="backpack"]'), faintest: window.faintest,
  };
};

const server = await serve(), browser = await chromium.launch({ args: GPU });
let failed = 0;
function check(what, isRight, got) { if (!isRight) failed++; console.log(isRight ? 'ok  ' : 'FAIL', what.padEnd(50), isRight ? '' : got); }

await Promise.all(Object.entries(PHONES).map(async ([phone, viewport]) => {
  const page = await (await browser.newContext({ viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  await page.addInitScript(() => {
    sessionStorage.setItem('intro-seen', '1');
    // The faintest the camp is seen from each landing on.
    let hasLanded = false;
    const look = () => {
      if (hasLanded) for (const el of document.querySelectorAll('.reveal > *')) window.faintest = Math.min(window.faintest, Number(getComputedStyle(el).opacity));
      if (hasLanded) requestAnimationFrame(look);
    };
    document.addEventListener('forest:depart', () => { hasLanded = false; window.faintest = 1; });
    document.addEventListener('forest:arrive', () => { if (!hasLanded) { hasLanded = true; look(); } });
  });
  await page.goto(`${server.url}/?forest=hour:13`);
  await page.waitForSelector('[data-forest].is-ready', { state: 'attached' });
  const first = await page.evaluate(inClearing), isSeen = ({ left, right }) => right > left && left < viewport.width && right > 0;
  check(`${phone}: the book leans there`, first.pose === 'leaning' && isSeen(first.book), JSON.stringify(first));
  for (const place of PLACES) {
    for (const path of [place, '/']) { await page.tap(`nav a[href="${path}"]`); await page.waitForTimeout(TRIP_OVER); }
    const now = await page.evaluate(inClearing), isStill = now.trunks.length === first.trunks.length && now.trunks.every((x, i) => Math.abs(x - first.trunks[i]) <= SAME);
    check(`${phone}: home from ${place}`, isStill && now.width === viewport.width && now.pose === 'face-down' && now.faintest === 1 && isSeen(now.book) && isSeen(now.backpack), JSON.stringify(now));
  }
}));
await browser.close(); server.stop();
process.exit(failed ? 1 : 0);
