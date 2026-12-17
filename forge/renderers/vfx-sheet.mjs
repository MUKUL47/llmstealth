#!/usr/bin/env node
// Usage: node renderers/vfx-sheet.mjs [ids...]  ->  previews/_vfx_sheet.png (one headless Chromium, closed after).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';

const PLAYWRIGHT = process.env.FORGE_PLAYWRIGHT ?? '/home/mukul/mukul/wortweise/node_modules/playwright-core/index.mjs';
const CHROME = process.env.FORGE_CHROME ?? '/home/mukul/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary' };
const root = new URL('..', import.meta.url).pathname;
const here = join(root, 'renderers', 'three-preview');
const ids = new Set(process.argv.slice(2));
const effects = JSON.parse(readFileSync(join(root, 'out', 'vfx-manifest.json'), 'utf8')).effects.filter((e) => !ids.size || ids.has(e.id));

const { chromium } = await import(PLAYWRIGHT);
const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--renderer-process-limit=1'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.route('http://forge.local/**', (route) => {
    const rel = normalize(decodeURIComponent(new URL(route.request().url()).pathname)).replace(/^\/+/, '');
    const file = rel.startsWith('out/') || rel.startsWith('viewer/') ? join(root, rel) : join(here, rel);
    if (rel.includes('..') || !existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(file) });
  });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto('http://forge.local/vfx-sheet.html');
  await page.waitForFunction(() => window.ready === true, null, { timeout: 30000 });
  const url = await page.evaluate((e) => window.renderSheet(e), effects);
  mkdirSync(join(root, 'previews'), { recursive: true });
  const path = join(root, 'previews', '_vfx_sheet.png');
  writeFileSync(path, Buffer.from(url.split(',')[1], 'base64'));
  console.log('wrote', path);
} finally {
  await browser.close();
}
