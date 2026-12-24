// bun tools/intro/words.mjs [scene ...] [--browser=firefox]
//
// The words are on the page a while after each intro. Firefox runs on the GPU display. Uses dist/.
import { chromium } from 'playwright';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { launch } from '../forest-bench/lib.mjs';
import { alone, GPU, option, ROOT, serve } from './lib.mjs';
alone();
const asked = process.argv.slice(2).filter((word) => !word.startsWith('--'));
const scenes = asked.length ? asked : readdirSync(join(ROOT, 'src/components/intro/scenes')).map((file) => file.replace('.ts', '')), server = await serve(), kind = option('browser', 'chromium');
const rig = kind === 'firefox' ? await launch('firefox') : null, browser = rig?.browser ?? await chromium.launch({ args: GPU });
let failed = 0;
for (const name of scenes) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  try {
    await page.addInitScript(() => { document.hasFocus = () => true; });
    await page.goto(`${server.url}/?intro=${name}&review`, { waitUntil: 'commit' });
    await page.waitForFunction(() => 'introOver' in document.documentElement.dataset, null, { timeout: 30000 });
    await page.waitForTimeout(1500);
    const seen = await page.evaluate(() => [...document.querySelectorAll('#hero h1, #hero h1 ~ *:not(script), .social-link')].map((el) => { let o = 1; for (let e = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); return getComputedStyle(el).visibility === 'visible' ? o : 0; }));
    const isRight = seen.length > 4 && seen.every((o) => o === 1);
    if (!isRight) failed++;
    console.log(isRight ? 'ok  ' : 'FAIL', kind, name, isRight ? '' : seen.join(' '));
  } catch (error) {
    failed++;
    const state = await page.evaluate(() => JSON.stringify({ ...document.documentElement.dataset, player: window.intro && Object.fromEntries(Object.entries(window.intro).filter(([, value]) => typeof value !== 'function' && typeof value !== 'object')) })).catch(String);
    console.log('FAIL', kind, name, String(error).split('\n')[0], state);
  }
  await page.context().close();
}
await (rig ? rig.close() : browser.close()); server.stop();
process.exit(failed ? 1 : 0);
