// bun run bench -- <url> [<url> ...] [--browsers chromium,firefox] [--size 1512x864@2]
//   [--settle 8000] [--secs 15] [--keep-display]
//
// Measures each page in each browser, one after another (so the CPU and GPU
// numbers are not shared), on the GPU display: starts it if it is down, and
// stops it again afterwards unless it was already up or --keep-display is
// given. Each measurement is bench.mjs in its own process; its JSON line is
// appended to run/results.jsonl, and a summary table is printed at the end.

import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { displayUp } from './lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const urls = [];
const opt = { browsers: 'chromium,firefox', size: '1512x864@2', settle: '8000', secs: '15' };
let keepDisplay = false;
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--keep-display') keepDisplay = true;
  else if (a.startsWith('--')) opt[a.slice(2)] = argv[++i];
  else urls.push(a);
}
const size = opt.size.match(/^(\d+)x(\d+)@([\d.]+)$/);
if (!urls.length || !size) {
  console.error('usage: bun run bench -- <url> [<url> ...] [--browsers chromium,firefox] [--size WxH@DPR] [--settle ms] [--secs s] [--keep-display]');
  process.exit(2);
}
const [, width, height, dpr] = size;

const wasUp = displayUp();
if (!wasUp) execFileSync(join(here, 'start-gpu-display.sh'), { stdio: 'inherit' });

const results = [];
mkdirSync(join(here, 'run'), { recursive: true });
try {
  for (const browser of opt.browsers.split(',')) {
    for (const url of urls) {
      process.stderr.write(`${browser} ${url} ...\n`);
      const run = spawnSync('node', [join(here, 'bench.mjs'), url, browser, width, height, dpr,
        '--settle', opt.settle, '--secs', opt.secs, '--label', `${browser} ${url}`], { encoding: 'utf8' });
      const line = run.stdout.trim().split('\n').pop() ?? '';
      let result;
      try { result = JSON.parse(line); } catch { result = { url, br: browser, error: (run.stderr || line).trim().split('\n')[0] }; }
      appendFileSync(join(here, 'run', 'results.jsonl'), JSON.stringify({ at: new Date().toISOString(), ...result }) + '\n');
      results.push(result);
    }
  }
} finally {
  if (!wasUp && !keepDisplay) execFileSync(join(here, 'stop-gpu-display.sh'), { stdio: 'inherit' });
}

const row = (r) => r.error ? { browser: r.br, url: r.url, error: r.error } : {
  browser: r.br, url: r.url,
  'page fps': r.raf?.fps, 'p95 ms': r.raf?.p95Ms, 'gaps>50ms': r.raf?.gaps50,
  'drawn fps': r.forest?.drawnFps, tier: r.forest?.after?.tier, 'frame ms': r.forest?.after?.frameMs,
  'bitmap MB': r.forest?.after?.bitmapMB, 'cpu cores': r.cpu?.cores,
  'gpu %': r.gpu?.util?.mean, errors: r.errs?.length ?? 0,
};
console.table(results.map(row));
