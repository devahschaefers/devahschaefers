// bun run intro:smooth <name> [--browsers=chromium,firefox] [--size=1512x864@2]
//
// Plays the intro for real on the GPU display (tools/forest-bench) and tells
// how even its frames were. Compare with --intro=0-like numbers from the same
// run ("the page"): this machine is slower than most. Uses dist/.
import { launch, displayUp } from '../forest-bench/lib.mjs';
import { alone, forest, names, option, serve } from './lib.mjs';

alone();
if (!displayUp()) { console.log('start the display first: bash tools/forest-bench/start-gpu-display.sh (RIG_DISPLAY=:NN for another number)'); process.exit(2); }
const [, W, H, dpr] = option('size', '1512x864@2').match(/(\d+)x(\d+)@([\d.]+)/).map(Number), server = await serve();
const tell = (gaps) => { const s = [...gaps].sort((a, b) => a - b); return `${gaps.length} frames, median ${s[s.length >> 1]?.toFixed(1)} ms, p95 ${s[Math.floor(s.length * 0.95)]?.toFixed(1)}, worst ${s.at(-1)?.toFixed(0)}, over 34 ms: ${gaps.filter((g) => g > 34).length}`; };
for (const kind of option('browsers', 'chromium,firefox').split(',')) {
  const { browser, close } = await launch(kind);
  const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: dpr })).newPage();
  await page.addInitScript(() => {
    document.hasFocus = () => true;
    window.gaps = { intro: [], page: [], long: [] };
    let last = 0, began = 0;
    requestAnimationFrame(function step(t) {
      const { dataset } = document.documentElement, now = 'introOn' in dataset ? 'intro' : 'introOver' in dataset ? 'page' : null;
      if (now === 'intro' && !began) began = t;
      if (now && last) { window.gaps[now].push(t - last); if (now === 'intro' && t - last > 34) window.gaps.long.push(`${((t - began) / 1000).toFixed(2)}s:${Math.round(t - last)}`); }
      last = now ? t : 0;
      requestAnimationFrame(step);
    });
  });
  await page.goto(`${server.url}/?intro=${names[0]}${forest}`);
  await page.waitForFunction(() => 'introOver' in document.documentElement.dataset, null, { timeout: 40000 });
  await page.waitForTimeout(3000);
  const gaps = await page.evaluate(() => window.gaps);
  console.log(`${kind} ${W}x${H}@${dpr}\n  intro: ${tell(gaps.intro)}\n  the page after it: ${tell(gaps.page)}\n  long frames at: ${gaps.long.join(' ') || 'none'}`);
  await close();
}
server.stop();
