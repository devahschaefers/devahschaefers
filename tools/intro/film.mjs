// bun run intro:film <name> [--size=devah|laptop|narrow|phone] [--at=0,0.5,1.2 | --every=0.5] [--forest=hour:22] [--out=dir] [--cols=3]
//
// Stills of an intro at exact moments (its clock is held and set), each in
// full, and all of them on one sheet. Uses dist/: build first.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { alone, forest, GPU, names, option, serve, WINDOWS } from './lib.mjs';

alone();
const [name] = names, size = option('size', 'devah'), out = option('out', join(homedir(), '.cache/intro-film', name));
mkdirSync(out, { recursive: true });
const server = await serve(), browser = await chromium.launch({ args: GPU });
const page = await (await browser.newContext(WINDOWS[size])).newPage();
page.on('pageerror', (e) => console.log('page error:', String(e)));
page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
await page.goto(`${server.url}/?intro=${name}&hold${forest}`);
await page.waitForFunction(() => 'introOn' in document.documentElement.dataset || 'introOver' in document.documentElement.dataset, null, { timeout: 30000 });
const seconds = await page.evaluate(() => window.intro.intro.seconds), every = Number(option('every', seconds / 11));
const moments = option('at') ? option('at').split(',').map(Number) : Array.from({ length: Math.floor(seconds / every + 1e-6) + 1 }, (_, i) => i * every);
const files = [];
for (const t of moments) {
  await page.evaluate(async (at) => { window.intro.seek(at); for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r)); }, t);
  const file = join(out, `${size}-${t.toFixed(2).padStart(5, '0')}.png`);
  await page.screenshot({ path: file });
  files.push(file);
}
await browser.close(); server.stop();
const sheet = join(out, `${size}-sheet.jpg`);
spawnSync('montage', ['-label', '%f', ...files, '-tile', `${option('cols', size === 'phone' ? 6 : 3)}x`, '-geometry', size === 'phone' ? '300x+6+6' : '760x+6+6', '-background', '#444', '-quality', '88', sheet], { stdio: 'inherit' });
console.log(`${seconds} s, ${files.length} stills: ${sheet}`);
