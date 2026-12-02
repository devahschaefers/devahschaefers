// Shared bits for bench.mjs and run.mjs: browser launch on the GPU display, process-tree CPU, nvidia-smi sampling.
import { chromium, firefox } from 'playwright';
import { readFileSync, readdirSync } from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';

export const DISPLAY = process.env.RIG_DISPLAY || ':91';
// Scrub the parent's Wayland session hints so both browsers pick X11 on our display.
export const ENV = { ...process.env, DISPLAY, XDG_SESSION_TYPE: 'x11', WAYLAND_DISPLAY: '', MOZ_ENABLE_WAYLAND: '0' };
delete ENV.WAYLAND_DISPLAY;

export function displayUp() {
  try { execFileSync('xdpyinfo', [], { env: ENV, stdio: 'ignore' }); return true; } catch { return false; }
}

// Launch a headed browser on the GPU display through launchServer (so we know the root PID).
// opts.prefs: extra Firefox prefs; opts.args: extra args.
export async function launch(kind, opts = {}) {
  const B = kind === 'firefox' ? firefox : chromium;
  const args = [...(opts.args || [])];
  const prefs = { ...(opts.prefs || {}) };
  if (kind === 'chromium') args.unshift('--ozone-platform=x11');
  const server = await B.launchServer({ headless: false, args, firefoxUserPrefs: kind === 'firefox' ? prefs : undefined, env: ENV });
  const browser = await B.connect(server.wsEndpoint());
  return { browser, server, pid: server.process().pid, args, prefs, close: async () => { try { await browser.close(); } catch {} try { await server.close(); } catch {} } };
}

// All PIDs descending from root (inclusive) and their summed utime+stime in clock ticks.
const HZ = 100;
export function procTree(root) {
  const all = new Map();
  for (const d of readdirSync('/proc')) {
    if (!/^\d+$/.test(d)) continue;
    try { const s = readFileSync(`/proc/${d}/stat`, 'utf8'); const f = s.slice(s.lastIndexOf(')') + 2).split(' ');
      all.set(+d, { pp: +f[1], ticks: +f[11] + +f[12], name: s.slice(s.indexOf('(') + 1, s.lastIndexOf(')')) }); } catch {}
  }
  const want = new Set([root]); let grew = true;
  while (grew) { grew = false; for (const [pid, v] of all) if (!want.has(pid) && want.has(v.pp)) { want.add(pid); grew = true; } }
  let ticks = 0; const procs = {};
  for (const pid of want) { const v = all.get(pid); if (!v) continue; ticks += v.ticks; procs[pid] = v; }
  return { ticks, procs };
}
// Per-thread ticks, keyed "proc/thread" with numeric suffixes stripped (e.g. "Isolated Web Co/DOM Worker").
// Process label: Chromium children are all "chrome", so use their --type= (renderer, gpu-process, utility...).
export function procLabel(pid) {
  let pname = ''; try { const s = readFileSync(`/proc/${pid}/stat`, 'utf8'); pname = s.slice(s.indexOf('(') + 1, s.lastIndexOf(')')); } catch { return null; }
  if (pname === 'chrome') { try { const c = readFileSync(`/proc/${pid}/cmdline`, 'utf8'); const m = c.match(/--type=([\w-]+)/); return m ? 'chrome-' + m[1] : 'chrome-browser'; } catch {} }
  return pname.replace(/\s*\d+$/, '');
}
export function threadTicks(pids) {
  const out = {};
  for (const pid of pids) {
    const pname = procLabel(pid); if (!pname) continue;
    try { for (const t of readdirSync(`/proc/${pid}/task`)) { try { const s = readFileSync(`/proc/${pid}/task/${t}/stat`, 'utf8');
      const name = pname + '/' + s.slice(s.indexOf('(') + 1, s.lastIndexOf(')')).replace(/[#\s]*\d+$/, '').trim();
      const f = s.slice(s.lastIndexOf(')') + 2).split(' '); out[name] = (out[name] ?? 0) + +f[11] + +f[12]; } catch {} } } catch {}
  }
  return out;
}
// CPU meter over a window: start() then stop() -> { cores, threads: {name: cores} } (new PIDs that appear midway are counted from 0).
export function cpuMeter(root) {
  let t0, a, th0;
  return {
    start() { a = procTree(root); th0 = threadTicks(Object.keys(a.procs)); t0 = performance.now(); },
    stop(topN = 8) {
      const b = procTree(root); const t1 = performance.now(); const secs = (t1 - t0) / 1000;
      let d = 0; for (const [pid, v] of Object.entries(b.procs)) d += v.ticks - (a.procs[pid]?.ticks ?? 0);
      const th1 = threadTicks(Object.keys(b.procs));
      const byProc = {}; for (const [k, v] of Object.entries(th1)) { const p = k.split('/')[0]; byProc[p] = (byProc[p] ?? 0) + (v - (th0[k] ?? 0)) / HZ / secs; }
      const threads = Object.entries(th1).map(([k, v]) => [k, +((v - (th0[k] ?? 0)) / HZ / secs).toFixed(2)]).filter(([, v]) => v >= 0.02).sort((x, y) => y[1] - x[1]).slice(0, topN);
      return { cores: +(d / HZ / secs).toFixed(2), procs: Object.keys(b.procs).length, byProc: Object.fromEntries(Object.entries(byProc).filter(([, v]) => v >= 0.01).sort((x, y) => y[1] - x[1]).map(([k, v]) => [k, +v.toFixed(2)])), threads: Object.fromEntries(threads) };
    },
  };
}

// nvidia-smi sampler: start() then stop() -> { util: {mean,max}, memMB: {mean,max}, n }
export function gpuMeter(ms = 500) {
  let proc, buf = '';
  return {
    start() {
      try { proc = spawn('nvidia-smi', ['--query-gpu=utilization.gpu,memory.used', '--format=csv,noheader,nounits', `-lms`, String(ms)], { stdio: ['ignore', 'pipe', 'ignore'] });
        proc.stdout.on('data', (d) => (buf += d)); } catch { proc = null; }
    },
    async stop() {
      if (!proc) return null;
      proc.kill('SIGTERM'); await new Promise((r) => { proc.once('exit', r); setTimeout(r, 1000); });
      const rows = buf.trim().split('\n').map((l) => l.split(',').map((x) => +x.trim())).filter((r) => r.length === 2 && r.every(Number.isFinite));
      rows.shift(); // first sample is taken at spawn time, before the window
      if (!rows.length) return null;
      const st = (a) => ({ mean: +(a.reduce((s, x) => s + x, 0) / a.length).toFixed(1), max: Math.max(...a) });
      return { util: st(rows.map((r) => r[0])), memMB: st(rows.map((r) => r[1])), n: rows.length };
    },
  };
}
