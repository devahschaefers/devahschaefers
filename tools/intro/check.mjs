// bun run intro:check <name...> [--size=laptop,phone]
//
// After an intro, played to its end or cut short, the page has to be the page:
// the same elements, attributes and styles as without one, nothing left
// playing, and the same pixels but for the live forest and the fire. Uses dist/.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { alone, GPU, names, option, serve, WINDOWS } from './lib.mjs';

alone();
const server = await serve(), browser = await chromium.launch({ args: GPU });
let failed = 0;

/** The page as text, without what lives (canvases, flames) and the marks of the intro itself. */
const state = () => {
  const LIVE = '.forest-slot, .forest-haze, .campfire, script, style, link, astro-dev-toolbar, .plate';
  const lines = [], walk = (el, depth) => {
    if (el.matches(LIVE)) return;
    const attributes = [...el.attributes].filter(({ name }) => !name.startsWith('data-intro') && !(el === document.documentElement && name === 'style')).map(({ name, value }) => `${name}=${value.trim()}`).filter((a) => a !== 'style=' && a !== 'class=').sort();
    lines.push(`${' '.repeat(depth)}${el.tagName} ${attributes.join(' ')}`);
    for (const child of el.children) walk(child, depth + 1);
  };
  walk(document.documentElement, 0);
  const playing = document.getAnimations().filter((a) => !(a instanceof CSSTransition) && !(a instanceof CSSAnimation)).length;
  return { lines, playing };
};
async function after(size, query, act) {
  const context = await browser.newContext(WINDOWS[size]), page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => { document.hasFocus = () => true; document.addEventListener('forest:owl-landed', () => { window.owlLanded = true; }); });
  await page.goto(`${server.url}/?${query}&forest=hour:22,season:summer,weather:clear`);
  await page.waitForSelector('[data-forest].is-ready');
  if (query !== 'intro=0') {
    if (act) { await page.waitForFunction(() => 'introOn' in document.documentElement.dataset, null, { timeout: 20000 }); await page.waitForTimeout(act); await page.keyboard.press('Shift'); }
    await page.waitForFunction(() => 'introOver' in document.documentElement.dataset, null, { timeout: 30000 });
  }
  // What is over stays over, also if the review bar (or anyone) still asks it for a moment.
  await page.evaluate(() => { window.intro?.seek(1); window.intro?.play(1); });
  await page.waitForTimeout(2600);
  // The owl flies from the name to its board, which gives for a moment.
  await page.waitForFunction(() => window.owlLanded, null, { timeout: 20000 });
  await page.waitForTimeout(1300);
  const at = await page.evaluate(state);
  await page.addStyleTag({ content: '.forest-slot, .campfire { visibility: hidden !important } .forest-slot * { visibility: hidden !important }' });
  await page.mouse.move(1, 1);
  await page.waitForTimeout(300);
  const png = await page.screenshot();
  await context.close();
  if (option('keep')) writeFileSync(`${option('keep')}/${size}-${query}-${act ?? 0}.png`, png);
  return { ...at, png, errors };
}
const differ = await browser.newPage();
const pixels = (a, b) => differ.evaluate(async ([a, b]) => {
  const read = async (s) => { const m = await createImageBitmap(await (await fetch(`data:image/png;base64,${s}`)).blob()), c = new OffscreenCanvas(m.width, m.height), x = c.getContext('2d'); x.drawImage(m, 0, 0); return x.getImageData(0, 0, m.width, m.height).data; };
  const A = await read(a), B = await read(b);
  let n = 0, box = [1e9, 1e9, 0, 0];
  const W = (await createImageBitmap(await (await fetch(`data:image/png;base64,${a}`)).blob())).width;
  for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 6) { const x = (i / 4) % W, y = Math.floor(i / 4 / W); n++; box = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)]; }
  return { n, box };
}, [a.toString('base64'), b.toString('base64')]);

// The windows side by side; in each, one page after the other.
await Promise.all(option('size', Object.keys(WINDOWS).join()).split(',').map(async (size) => {
  const plain = await after(size, 'intro=0');
  for (const name of names) for (const cut of [0, 900]) {
    await compare(plain, size, name, cut);
  }
}));
/** Once more if it is not right: a page now and then draws a letter differently for no reason of ours. What is really wrong is wrong twice. */
async function compare(plain, size, name, cut, isSecond = false) {
    const got = await after(size, `intro=${name}`, cut), what = `${name} ${size} ${cut ? 'cut short' : 'to its end'}`;
    const extra = got.lines.filter((l) => !plain.lines.includes(l)), gone = plain.lines.filter((l) => !got.lines.includes(l)), changed = await pixels(plain.png, got.png);
    const isRight = !extra.length && !gone.length && !got.errors.length && got.playing === plain.playing && changed.n === 0;
    if (!isRight && !isSecond) return compare(await after(size, 'intro=0'), size, name, cut, true);
    if (!isRight) failed++;
    console.log(isRight ? 'ok  ' : 'FAIL', what, isSecond ? '(second try)' : '', isRight ? '' : JSON.stringify({ changed, playing: [plain.playing, got.playing], extra: extra.slice(0, 5), gone: gone.slice(0, 5), errors: got.errors }, null, 1).slice(0, 1500));
}
await browser.close(); server.stop();
process.exit(failed ? 1 : 0);
