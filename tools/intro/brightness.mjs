// bun tools/intro/brightness.mjs <name...> [--size=devah|laptop|narrow|phone] [--every=0.25]
//
// How bright the picture is all through an intro, against the page it ends on:
// it starts dark, comes up to the page, and never goes past it. For the whole
// window, for its lines (the brightest 1% of it), and for its brightest part (of
// 12 x 8). 1.00 is the page. Uses dist/.
import { chromium } from 'playwright';
import { alone, forest, GPU, names, option, serve, WINDOWS } from './lib.mjs';
alone();
const COLS = 12, ROWS = 8, LINES = 0.01, size = option('size', 'laptop'), every = Number(option('every', '0.25'));
/** Past the page by more than this, a part of the window counts as too bright. */
const PAST = 1.1;
const server = await serve(), browser = await chromium.launch({ args: GPU });

/** Light above the page's ground, for the whole picture and each part of it. */
async function light(reader, picture) {
  return reader.evaluate(async ({ data, COLS, ROWS, LINES }) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), canvas = new OffscreenCanvas(image.width, image.height), ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const { data: px } = ctx.getImageData(0, 0, image.width, image.height), parts = new Array(COLS * ROWS).fill(0), levels = new Uint32Array(256);
    for (let y = 0, p = 0; y < image.height; y++) for (let x = 0; x < image.width; x++, p += 4) {
      const level = 0.2126 * px[p] + 0.7152 * px[p + 1] + 0.0722 * px[p + 2];
      parts[Math.floor((y * ROWS) / image.height) * COLS + Math.floor((x * COLS) / image.width)] += level;
      levels[Math.round(level)]++;
    }
    const each = (image.width * image.height) / parts.length;
    let lines = 0;
    for (let level = 255, left = image.width * image.height * LINES, from = left; level >= 0 && left > 0; level--) { const some = Math.min(left, levels[level]); lines += (some * level) / from; left -= some; }
    return { parts: parts.map((sum) => sum / each), lines };
  }, { data: picture.toString('base64'), COLS, ROWS, LINES });
}
const mean = (parts) => parts.reduce((sum, part) => sum + part, 0) / parts.length;

await Promise.all(names.map(async (name) => {
  const context = await browser.newContext({ ...WINDOWS[size], deviceScaleFactor: 1 }), page = await context.newPage(), reader = await browser.newPage();
  await page.addInitScript(() => { document.hasFocus = () => true; });
  await page.goto(`${server.url}/?intro=${name}&hold${forest}`);
  await page.waitForFunction(() => 'introOn' in document.documentElement.dataset, null, { timeout: 20000 });
  const seconds = await page.evaluate(() => window.intro.intro.seconds), rows = [];
  for (let t = 0; t < seconds; t += every) {
    await page.evaluate((at) => { window.intro.seek(at); return new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }); }, t);
    rows.push([t, await light(reader, await page.screenshot())]);
  }
  await page.evaluate(() => window.intro.end());
  await page.waitForTimeout(2500);
  const own = await light(reader, await page.screenshot()), whole = mean(own.parts);
  console.log(`\n${name} (${size}): the page is ${whole.toFixed(1)} of 255`);
  for (const [t, { parts, lines }] of rows) {
    const now = mean(parts) / whole, ink = lines / own.lines, most = Math.max(...parts.map((part, i) => part / own.parts[i]));
    console.log(`${t.toFixed(2)} s  ${now.toFixed(2)} ${'#'.repeat(Math.round(now * 40)).padEnd(48)} lines ${ink.toFixed(2)}  brightest part ${most.toFixed(2)}${now > 1.02 || ink > PAST || most > PAST ? '  TOO BRIGHT' : ''}`);
  }
}));
await browser.close(); server.stop();
