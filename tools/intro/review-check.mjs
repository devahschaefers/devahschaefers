// bun tools/intro/review-check.mjs
//
// All of the clearing is there after an intro, whatever is done with the
// review bar: scrubbed when it is over, played on, replayed, switched; in a
// wide window and in a narrow one (below 1024 px the page is laid out
// differently). Uses dist/.
import { chromium } from 'playwright';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { alone, GPU, ROOT, serve } from './lib.mjs';
alone();
const SCENES = readdirSync(join(ROOT, 'src/components/intro/scenes')).map((file) => file.replace('.ts', ''));
const SIZES = { wide: { width: 1440, height: 900 }, narrow: { width: 964, height: 900 } };
const PARTS = ['.trail', '[data-plane]', '[data-slot="sky"]', '[data-slot="moon"]', '[data-forest-trunks]', '[data-forest-belongings]', '.campfire .part:not(.flame):not(.steam)', '.perch-log .log', '.perch-log > div', '[data-words] h1', '[data-words] h1 ~ *:not(script)'];
const server = await serve(), browser = await chromium.launch({ args: GPU });
let failed = 0;

/** How much each part of the page is to be seen, and how many animations a scene has left behind. */
const look = (page) => page.evaluate((parts) => {
  const seen = {};
  for (const part of parts) document.querySelectorAll(part).forEach((el, i) => {
    let opacity = 1;
    for (let e = el; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
    const { visibility, transform } = getComputedStyle(el);
    seen[`${part} ${i}`] = `${opacity.toFixed(2)} ${visibility} ${transform}`;
  });
  return { seen, left: document.getAnimations().filter((animation) => animation.constructor === Animation).length };
}, PARTS);

async function check(size, scene) {
  const page = await (await browser.newContext({ viewport: SIZES[size] })).newPage();
  page.setDefaultTimeout(15000);
  await page.addInitScript(() => { document.hasFocus = () => true; });
  await page.goto(`${server.url}/?intro=0`);
  await page.waitForSelector('[data-forest].is-ready', { state: 'attached' });
  await page.waitForTimeout(2500);
  const { seen: own } = await look(page);
  const over = async (step) => {
    await page.waitForFunction(() => 'introOver' in document.documentElement.dataset, null, { timeout: 15000, polling: 100 });
    // The night's dimming, a transition of the page's own.
    await page.waitForTimeout(2500);
    const { seen, left } = await look(page), wrong = Object.keys(own).filter((part) => seen[part] !== own[part]);
    const isRight = !wrong.length && !left;
    if (!isRight) failed++;
    console.log(isRight ? 'ok  ' : 'FAIL', size, scene, step, isRight ? '' : `${left} animations left; ${wrong.slice(0, 5).map((part) => `${part}: ${seen[part]}, not ${own[part]}`).join('; ')}`);
  };
  const started = () => page.waitForFunction(() => 'introOn' in document.documentElement.dataset && document.querySelector('.intro-review'), null, { timeout: 15000, polling: 50 });
  const press = async (label) => { await Promise.all([page.waitForNavigation(), page.click(`.intro-review button:text-is("${label}")`)]); await started(); };
  const slide = async (share) => { const { x, y, width, height } = await page.locator('.intro-review input').boundingBox(); await page.mouse.click(x + width * share, y + height / 2); };
  try {
    await page.goto(`${server.url}/?intro=${scene}&review`);
    await over('played');
    await Promise.all([page.waitForNavigation(), slide(0.85)]); await started();
    await slide(0.5);
    await page.click('.intro-review button:text-is("1x")');
    await over('scrubbed and played on');
    await Promise.all([page.waitForNavigation(), slide(0.85)]); await started();
    await press(SCENES[(SCENES.indexOf(scene) + 1) % SCENES.length].replaceAll('-', ' '));
    await over('held near its end, then the next');
  } catch (error) { failed++; console.log('FAIL', size, scene, String(error).split('\n')[0]); }
  await page.context().close();
}
await Promise.all(Object.keys(SIZES).flatMap((size) => SCENES.map((scene) => check(size, scene))));
await browser.close(); server.stop();
process.exit(failed ? 1 : 0);
