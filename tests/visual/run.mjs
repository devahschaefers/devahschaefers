// Visual regression test for the forest: renders it with a fixed seed and a
// fixed clock and compares the pixels with the goldens in ./golden.
//
//   bun run test:visual                 build, serve dist/ on a free port, compare
//   bun run test:visual --update        write the goldens instead
//   bun run test:visual --no-build      use dist/ as it is
//   bun run test:visual --url=http://127.0.0.1:4568   test a running server
//   bun run test:visual --only=night    the configurations whose name has "night"
//   bun run test:visual --level=0 --share=0   fail on any change at all (diffs for every shot that moved)
//
// How the forest is held still: the page is told it cannot hand canvases to a
// worker, so the scene runs on the page's main thread, where Playwright's fake
// clock drives requestAnimationFrame, timers and performance.now(); Math.random
// is replaced by a seeded generator before any page script runs; ?forest=step:60
// moves the forest's clock exactly 1/60 s per drawn frame; and the quality
// governor is pinned to the top tier. The webfonts (from Google Fonts) are left
// out, so the page is laid out once, in the fallback font, not again whenever
// the network delivers. Two runs of the same build then draw the same pixels
// (on the same machine and GPU driver) but for 1-3 levels of dithering in the
// soft light, well under LEVEL.
//
// Chromium runs headless on the real GPU (the flags below); the WebGL canopy
// needs it, and the goldens were made with it. Results differ across GPUs and
// drivers, so the goldens belong to the machine that made them: regenerate
// them (on the commit you trust) when moving to another.
//
// On a failure the actual image and a diff (changed pixels red over the
// golden, dimmed) go to tests/visual/out/.

import { chromium } from 'playwright';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIGS } from './configs.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const GOLDEN = join(HERE, 'golden');
const OUT = join(HERE, 'out');
const ASTRO = join(ROOT, 'node_modules', 'astro', 'bin', 'astro.mjs');

const GPU = ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'];
const VIEWPORT = { width: 1280, height: 800 };
/** One requestAnimationFrame period of Playwright's fake clock, ms: one drawn frame. */
const FRAME_MS = 16;

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const update = flag('update');
/** A pixel counts as changed when a channel differs by more than LEVEL (0-255; --level=N)... */
const LEVEL = Number(option('level') ?? 8);
/** ...and a shot fails when more than SHARE of its pixels changed (0.1%; --share=X). */
const SHARE = Number(option('share') ?? 0.001);
const only = option('only');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json',
  '.xml': 'application/xml', '.txt': 'text/plain', '.ico': 'image/x-icon' };

/**
 * Build (unless --no-build) and serve dist/ on a free port. A plain static
 * server, not `astro preview`: Astro runs one preview per project, and the
 * project may already be serving one.
 */
async function serve() {
  if (!flag('no-build')) {
    const b = spawnSync(process.execPath, [ASTRO, 'build'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
    if (b.status !== 0) throw new Error('astro build failed');
  }
  const dist = join(ROOT, 'dist');
  const server = createHttpServer((req, res) => {
    let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (path.includes('..')) { res.writeHead(400).end(); return; }
    let file = join(dist, path);
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    else if (!existsSync(file) && existsSync(file + '.html')) file += '.html';
    if (!existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, stop: () => server.close() };
}

/** Runs in the page before its own scripts: main thread, seeded randomness, focus. */
function holdStill() {
  delete HTMLCanvasElement.prototype.transferControlToOffscreen;
  let a = 12345;
  Math.random = () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  document.hasFocus = () => true;
  try { localStorage.clear(); } catch { /* none */ }
}

/**
 * No webfonts (they come from Google Fonts): the page is laid out in the
 * fallback font from the first frame, rather than re-laid out whenever the
 * network delivers, and the test needs no network.
 */
async function offline(context) {
  await context.route(/^https?:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
}

/** The visit has had its intro (components/intro): these tests are of the page. */
const introSeen = (context) => context.addInitScript(() => sessionStorage.setItem('intro-seen', '1'));

/** Load one configuration and take its shots: [{ name, png }]. */
async function render(browser, base, config) {
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: config.dpr, timezoneId: 'America/Los_Angeles', locale: 'en-US' });
  await offline(context);
  await introSeen(context);
  await context.addInitScript(holdStill);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.clock.install({ time: new Date('2026-07-01T12:00:00') });
  await page.clock.pauseAt(new Date('2026-07-01T12:00:01'));
  await page.goto(`${base}/?forest=${config.query},step:60`, { waitUntil: 'load' });
  // The scene's module is loaded with the page's own clock stopped: wait (in real time) for it to answer.
  await page.waitForFunction(() => window.forest?.inspect().then(Boolean), null, { polling: 50, timeout: 20000 });
  for (let i = 0; i < 30; i++) await page.clock.runFor(50);
  await page.evaluate(() => { window.forest.quality(0); window.forest.fox(); window.forest.bear(); window.forest.deer(); });
  if (config.pinch) {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: config.pinch });
  }
  await page.clock.runFor(3000);
  const shots = [];
  let frame = 0;
  for (const [name, at, clip] of [...config.shots].sort((a, b) => a[1] - b[1])) {
    if (at > frame) { await page.clock.runFor(FRAME_MS * (at - frame)); frame = at; }
    const png = await page.screenshot({ animations: 'disabled', caret: 'hide', ...(clip ? { clip } : {}) });
    shots.push({ name: `${config.name}-${name}`, png });
  }
  const info = await page.evaluate(() => window.forest.inspect());
  await context.close();
  if (errors.length) throw new Error(`${config.name}: page errors: ${errors.join(' | ')}`);
  const want = config.query.includes('canopy:2d') ? 'canvas2d' : 'webgl2';
  if (info.canopy.renderer !== want) throw new Error(`${config.name}: canopy drawn by ${info.canopy.renderer}, not ${want}`);
  return shots;
}

/**
 * The worker path, which the goldens cannot cover (a worker runs on the real
 * clock): the forest comes up off the main thread, with each painter, draws
 * frames and raises no errors.
 */
async function smoke(browser, base, query) {
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2 });
  await offline(context);
  await introSeen(context);
  await context.addInitScript(() => { document.hasFocus = () => true; });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${base}/?forest=${query}`, { waitUntil: 'load' });
  await page.waitForSelector('[data-forest].is-ready', { timeout: 20000 });
  const a = await page.evaluate(() => window.forest.inspect());
  await page.waitForTimeout(1000);
  const b = await page.evaluate(() => window.forest.inspect());
  await context.close();
  const problems = [...errors];
  if (!a.offThread) problems.push('not in a worker');
  if (!(b.drawn > a.drawn)) problems.push('no frames drawn');
  return { renderer: b.canopy.renderer, fps: +((b.drawn - a.drawn) / (b.time - a.time || 1)).toFixed(0), problems };
}

/** Decode both PNGs in a page and diff them there (no image library needed). */
async function compare(page, golden, actual) {
  return page.evaluate(async ([g, a, level]) => {
    const decode = async (b64) => {
      const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
      const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(bmp, 0, 0);
      return { w: bmp.width, h: bmp.height, d: x.getImageData(0, 0, bmp.width, bmp.height).data };
    };
    const G = await decode(g), A = await decode(a);
    if (G.w !== A.w || G.h !== A.h) return { size: `${A.w}x${A.h} vs golden ${G.w}x${G.h}` };
    const out = new OffscreenCanvas(G.w, G.h), ox = out.getContext('2d');
    const img = ox.createImageData(G.w, G.h), o = img.data;
    let max = 0, sum = 0, changed = 0;
    for (let i = 0; i < G.d.length; i += 4) {
      let m = 0;
      for (let k = 0; k < 3; k++) { const d = Math.abs(G.d[i + k] - A.d[i + k]); sum += d; if (d > m) m = d; }
      if (m > max) max = m;
      if (m > level) { changed++; o[i] = 255; o[i + 1] = 0; o[i + 2] = 0; }
      else { const v = (G.d[i] + G.d[i + 1] + G.d[i + 2]) / 12; o[i] = o[i + 1] = o[i + 2] = v; }
      o[i + 3] = 255;
    }
    const total = G.w * G.h;
    let diff = null;
    if (changed) {
      ox.putImageData(img, 0, 0);
      const bytes = new Uint8Array(await (await out.convertToBlob({ type: 'image/png' })).arrayBuffer());
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      diff = btoa(s);
    }
    return { max, mean: sum / (total * 3), changed, total, diff };
  }, [golden.toString('base64'), actual.toString('base64'), LEVEL]);
}

async function main() {
  const configs = CONFIGS.filter((c) => !only || c.name.includes(only));
  const server = option('url') ? { url: option('url').replace(/\/$/, ''), stop() {} } : await serve();
  const browser = await chromium.launch({ args: GPU });
  const differ = await (await browser.newContext()).newPage();
  mkdirSync(GOLDEN, { recursive: true });
  const rows = [];
  let failed = 0;
  try {
    for (const config of configs) {
      for (const { name, png } of await render(browser, server.url, config)) {
        const file = join(GOLDEN, `${name}.png`);
        if (update) { writeFileSync(file, png); rows.push({ name, result: 'written' }); continue; }
        if (!existsSync(file)) { failed++; rows.push({ name, result: 'FAIL (no golden; run with --update)' }); continue; }
        const r = await compare(differ, readFileSync(file), png);
        const ok = !r.size && r.changed / r.total <= SHARE;
        if (!ok) {
          failed++;
          mkdirSync(OUT, { recursive: true });
          writeFileSync(join(OUT, `${name}.actual.png`), png);
          if (r.diff) writeFileSync(join(OUT, `${name}.diff.png`), Buffer.from(r.diff, 'base64'));
        }
        rows.push({ name, result: ok ? 'ok' : 'FAIL', ...(r.size ? { size: r.size }
          : { max: r.max, mean: +r.mean.toFixed(4), changed: `${(100 * r.changed / r.total).toFixed(3)}%` }) });
      }
    }
    if (!only && !update) {
      for (const [name, query] of [['worker-gl', 'hour:12'], ['worker-2d', 'hour:12,canopy:2d']]) {
        const s = await smoke(browser, server.url, query);
        if (s.problems.length) failed++;
        rows.push({ name, result: s.problems.length ? `FAIL (${s.problems.join('; ')})` : `ok (${s.renderer}, drawing)` });
      }
    }
  } finally {
    await browser.close();
    server.stop();
  }
  console.table(rows);
  if (failed) { console.error(`${failed} shot(s) differ from the goldens; see ${OUT}`); process.exit(1); }
  console.log(update ? `goldens written to ${GOLDEN}` : `all ${rows.length} shots match the goldens (pixel level > ${LEVEL} on at most ${SHARE * 100}% of pixels)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
