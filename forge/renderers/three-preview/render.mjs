// Preview backend: Three.js in one headless Chromium. Paths can be overridden by env vars.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';

const PLAYWRIGHT = process.env.FORGE_PLAYWRIGHT ?? '/home/mukul/mukul/wortweise/node_modules/playwright-core/index.mjs';
const CHROME = process.env.FORGE_CHROME ?? '/home/mukul/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary' };

export async function renderPreviews({ root, entries, outDir }) {
  const { chromium } = await import(PLAYWRIGHT);
  const here = new URL('.', import.meta.url).pathname;
  const browser = await chromium.launch({
    executablePath: CHROME,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--renderer-process-limit=1'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 600 } });
    // Serve files from disk on a fake origin so ES modules load without a local server.
    await page.route('http://forge.local/**', (route) => {
      const url = new URL(route.request().url());
      const rel = normalize(decodeURIComponent(url.pathname)).replace(/^\/+/, '');
      const file = rel.startsWith('out/') ? join(root, rel) : join(here, rel);
      if (rel.includes('..') || !existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
      return route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(file) });
    });
    page.on('pageerror', (e) => console.error('page error:', e.message));
    await page.goto('http://forge.local/viewer.html');
    await page.waitForFunction(() => window.ready === true, null, { timeout: 30000 });
    mkdirSync(outDir, { recursive: true });
    const written = [];
    for (const entry of entries) {
      const url = await page.evaluate((e) => window.renderAsset(e), entry);
      const path = join(outDir, `${entry.id}.png`);
      writeFileSync(path, Buffer.from(url.split(',')[1], 'base64'));
      written.push(path);
    }
    return written;
  } finally {
    await browser.close();
  }
}
