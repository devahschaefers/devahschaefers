// node bench.mjs <url> <firefox|chromium> <w> <h> <dpr> [--settle 8000] [--secs 15] [--label X] [--dpr-mode native|emulate]
//   [--pref k=v ...] (Firefox pref; v parsed as JSON when possible) [--arg --flag ...] (extra browser arg) [--no-ready]
// Headed browser on the GPU display (./start-gpu-display.sh first). Fresh context (empty localStorage),
// Document.prototype.hasFocus stubbed to true, waits for [data-forest].is-ready then --settle ms, then measures
// over --secs: forest.inspect() before/after, page rAF intervals, browser process-tree CPU, nvidia-smi GPU util.
// Prints one JSON line.
import { launch, displayUp, cpuMeter, gpuMeter, DISPLAY } from './lib.mjs';
import { execFileSync } from 'node:child_process';

const argv = process.argv.slice(2);
const pos = []; const opt = { settle: 8000, secs: 15, label: null, 'dpr-mode': 'native' }; const prefs = {}; const extraArgs = []; let waitReady = true;
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--pref') { const [k, ...v] = argv[++i].split('='); const s = v.join('='); try { prefs[k] = JSON.parse(s); } catch { prefs[k] = s; } }
  else if (a === '--arg') extraArgs.push(argv[++i]);
  else if (a === '--no-ready') waitReady = false;
  else if (a.startsWith('--')) opt[a.slice(2)] = argv[++i];
  else pos.push(a);
}
const [url, br, W, H, DPR] = [pos[0], pos[1], +pos[2], +pos[3], +pos[4]];
if (!url || !['firefox', 'chromium'].includes(br) || !W || !H || !DPR) { console.error('usage: bench.mjs <url> <firefox|chromium> <w> <h> <dpr> [--settle ms] [--secs s] [--label X] [--dpr-mode native|emulate] [--pref k=v] [--arg flag]'); process.exit(2); }
if (!displayUp()) { console.error(`display ${DISPLAY} is not up; run ./start-gpu-display.sh`); process.exit(2); }
const settle = +opt.settle, secs = +opt.secs, native = opt['dpr-mode'] === 'native';

// native: the window really is W*dpr x H*dpr device pixels (like a Retina Mac); emulate: Playwright deviceScaleFactor override only.
const args = [...extraArgs];
if (br === 'firefox') { prefs['webgl.sanitize-unmasked-renderer'] ??= false; if (native) prefs['layout.css.devPixelsPerPx'] ??= String(DPR); }
if (br === 'chromium' && native) args.push(`--force-device-scale-factor=${DPR}`);
const L = await launch(br, { args, prefs });
const out = { label: opt.label, url, br, version: L.browser.version(), vp: `${W}x${H}@${DPR}`, dprMode: opt['dpr-mode'], settleMs: settle, secs, prefs: br === 'firefox' ? prefs : undefined, args: br === 'chromium' ? args : undefined };
try {
  // Playwright always applies deviceScaleFactor (default 1), so pass it in both modes; native mode additionally scales the real window.
  const ctxOpts = { viewport: { width: W, height: H }, deviceScaleFactor: DPR };
  const ctx = await L.browser.newContext(ctxOpts);
  await ctx.addInitScript(() => { Document.prototype.hasFocus = function () { return true; }; });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 200))); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  await page.goto(url);
  if (waitReady) await page.waitForSelector('[data-forest].is-ready', { timeout: 30000 }).catch(() => errs.push('no [data-forest].is-ready within 30s'));
  out.page = await page.evaluate(() => ({ innerW: innerWidth, innerH: innerHeight, dpr: devicePixelRatio, ls: (() => { try { return Object.keys(localStorage).length; } catch { return null; } })(),
    gl: (() => { const gl = document.createElement('canvas').getContext('webgl'); const e = gl?.getExtension('WEBGL_debug_renderer_info'); const r = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : null; gl?.getExtension('WEBGL_lose_context')?.loseContext(); return r; })() }));
  try { const t = execFileSync('xwininfo', ['-root', '-children'], { env: { ...process.env, DISPLAY } }).toString(); out.page.xWindows = [...t.matchAll(/(\d+)x(\d+)\+-?\d+\+-?\d+/g)].map((m) => `${m[1]}x${m[2]}`).filter((s) => s !== '1x1' && s !== '10x10').slice(0, 4); } catch {}
  await page.waitForTimeout(settle);
  const inspect = () => page.evaluate(async () => { try { const i = await window.forest?.inspect?.(); return i ? { ...i, _t: performance.now() } : null; } catch (e) { return { error: String(e) }; } });
  const i0 = await inspect();
  const cpu = cpuMeter(L.pid), gpu = gpuMeter(500);
  const rafP = page.evaluate((ms) => new Promise((done) => { const iv = []; let last = 0, t0 = 0; const f = (now) => { if (!t0) t0 = now; else iv.push(now - last); last = now; if (now - t0 < ms) requestAnimationFrame(f); else done({ iv, span: now - t0 }); }; requestAnimationFrame(f); }), secs * 1000);
  cpu.start(); gpu.start(); const t0 = Date.now();
  const raf = await rafP;
  const cpuRes = cpu.stop(8); const gpuRes = await gpu.stop(); const wall = (Date.now() - t0) / 1000;
  const i1 = await inspect();
  const s = [...raf.iv].sort((a, b) => a - b); const q = (p) => +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1);
  out.raf = { fps: +(raf.iv.length / (raf.span / 1000)).toFixed(1), medMs: q(0.5), p95Ms: q(0.95), maxMs: +s[s.length - 1].toFixed(1), gaps50: raf.iv.filter((x) => x > 50).length, frames: raf.iv.length };
  const pick = (i) => i && !i.error ? { tier: i.tier ?? null, floor: i.floor ?? null, govFps: i.fps ?? null, size: i.size ?? null, drawn: i.drawn ?? null, frameMs: i.frameMs ?? null, worstMs: i.worstMs ?? null, gapMs: i.gapMs ?? null, bitmapMB: i.bitmapMB ?? null, offThread: i.offThread ?? null, locked: i.locked ?? null } : i;
  out.forest = { before: pick(i0), after: pick(i1), drawnFps: i0?.drawn != null && i1?.drawn != null ? +((i1.drawn - i0.drawn) / ((i1._t - i0._t) / 1000)).toFixed(1) : null };
  out.cpu = { cores: cpuRes.cores, procs: cpuRes.procs, wallS: +wall.toFixed(1), byProc: cpuRes.byProc, topThreads: cpuRes.threads };
  out.gpu = gpuRes;
  out.saved = await page.evaluate(() => { try { return Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k).slice(0, 120)])); } catch { return null; } });
  out.errs = errs.slice(0, 5);
} catch (e) { out.error = String(e).split('\n')[0]; }
finally { await L.close(); }
console.log(JSON.stringify(out));
