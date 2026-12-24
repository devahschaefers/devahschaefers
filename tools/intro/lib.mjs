// Shared by the intro tools: a server for dist/, the lock, the windows.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2' };

export const WINDOWS = {
  devah: { viewport: { width: 2560, height: 1540 }, deviceScaleFactor: 1 },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  // Half of a laptop's screen: below 1024 px the page is laid out as on a phone, only wide.
  narrow: { viewport: { width: 964, height: 900 }, deviceScaleFactor: 2 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
export const GPU = ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'];

const args = process.argv.slice(2);
export const names = args.filter((a) => !a.startsWith('--'));
export const flag = (name) => args.includes(`--${name}`);
export const option = (name, or) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? or;

/** One browser on this machine at a time, and no more than 4 GB for it: run the tool again under a lock and a limit. */
export function alone() {
  if (process.env.INTRO_ALONE) return;
  const { status } = spawnSync('flock', ['/tmp/personalwebsite-intro.lock', 'systemd-run', '--user', '--scope', '--quiet', '--collect', '-p', 'MemoryMax=4G', process.execPath, ...process.argv.slice(1)],
    { stdio: 'inherit', env: { ...process.env, INTRO_ALONE: '1' } });
  process.exit(status ?? 1);
}

export async function serve() {
  const dist = join(ROOT, 'dist');
  const server = createServer((req, res) => {
    let file = join(dist, normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
  });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  return { url: `http://127.0.0.1:${server.address().port}`, stop: () => server.close() };
}
/** ?forest= for the time of day and so on, if asked for (--forest=hour:21,season:winter). */
export const forest = option('forest') ? `&forest=${option('forest')}` : '';
