// BALLASTWORKS — deterministic screenshot capture (FINAL LOCK v2).
// Serves game/ on 127.0.0.1, opens ?shot=1..4 in Playwright Chromium at exactly
// 1280x720, waits for window.__BALLASTWORKS_SHOT_READY__, and exports adaptive
// JPEG: start quality 86, -4 until <= 225 KiB (230400 B); throw if still > 250 KiB
// or the dimensions are not 1280x720.
import http from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire('/tmp/pw/package.json');
const { chromium } = require('playwright-core');

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const GAME = join(root, 'game');
const OUT = join(root, 'screenshots');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const SHOTS = [
  { id: 1, file: '01-cover-ballast-launch.jpg' },
  { id: 2, file: '02-build-pontoon-blueprint.jpg' },
  { id: 3, file: '03-collapse-and-flight.jpg' },
  { id: 4, file: '04-kiln-topple-result.jpg' },
];

const server = http.createServer((req, res) => {
  const p = join(GAME, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
  try {
    const data = readFileSync(p);
    res.writeHead(200, { 'Content-Type': MIME[extname(p)] || 'application/octet-stream' });
    res.end(data);
  } catch { res.writeHead(404); res.end('nf'); }
});

const browser = await chromium.launch({
  executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
});
await new Promise((r) => server.listen(8124, r));
mkdirSync(OUT, { recursive: true });
try {
  for (const shot of SHOTS) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
    await page.goto(`http://127.0.0.1:8124/index.html?shot=${shot.id}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__BALLASTWORKS_SHOT_READY__ === true, null, { timeout: 20000 });
    const shotLog = await page.evaluate(() => document.getElementById('status')?.textContent ?? '');
    let quality = 86, path = join(OUT, shot.file), bytes = Infinity;
    while (quality >= 40) {
      await page.screenshot({ path, type: 'jpeg', quality });
      bytes = statSync(path).size;
      if (bytes <= 230400) break;
      quality -= 4;
    }
    if (bytes > 262144) throw new Error(`${shot.file} still ${bytes} B at quality ${quality}`);
    const dims = await page.evaluate(() => ({ w: document.getElementById('viewport').width, h: document.getElementById('viewport').height }));
    if (dims.w !== 1280 || dims.h !== 720) throw new Error(`${shot.file} dimensions ${dims.w}x${dims.h}`);
    console.log(`shot ${shot.id} -> ${shot.file} ${bytes} B quality ${quality} errors=${JSON.stringify(errors)} status=${shotLog}`);
    await page.close();
  }
  console.log('CAPTURE OK');
} finally {
  await browser.close();
  server.close();
}
