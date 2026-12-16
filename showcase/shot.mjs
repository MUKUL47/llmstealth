import { chromium } from '/home/mukul/mukul/wortweise/node_modules/playwright-core/index.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const HERE = new URL('.', import.meta.url).pathname;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  try {
    if (u.includes('..')) throw 0;
    const f = u === '/' ? '/index.html' : u; const b = await readFile(HERE + f.slice(1));
    res.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' }); res.end(b);
  } catch { res.writeHead(404); res.end(); }
}).listen(8840);

const browser = await chromium.launch({ executablePath: '/home/mukul/.cache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-linux64/chrome-headless-shell' });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  page.on('console', m => m.type() === 'error' && console.log('console:', m.text()));
  page.on('pageerror', e => console.log('pageerror:', e.message));
  for (const [q, file] of [['?shot', 'showcase.png'], ['?shot&labels=0', 'showcase-nolabels.png']]) {
    await page.goto('http://localhost:8840/' + q);
    await page.waitForSelector('html[data-ready="1"]', { state: 'attached', timeout: 8000 });
    await page.screenshot({ path: HERE + file });
  }
  await page.setViewportSize({ width: 400, height: 300 });
  await page.goto('http://localhost:8840/');
  await page.waitForSelector('html[data-ready="1"]', { state: 'attached', timeout: 8000 });
  await page.screenshot({ path: '/tmp/claude-1000/s/849064033906/scratchpad/narrow.png' });
} finally { await browser.close(); server.close(); }
