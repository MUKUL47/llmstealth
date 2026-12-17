#!/usr/bin/env node
// Writes previews/_scene_<id>.png (the scene's game camera) and previews/_scene_<id>.close.png (an orbit shot
// near the vault door), by driving viewer/index.html in one headless Chromium that is closed afterwards.
//   node renderers/scene-still.mjs [ids...] [--time <s>]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';

const PLAYWRIGHT = process.env.FORGE_PLAYWRIGHT ?? '/home/mukul/mukul/wortweise/node_modules/playwright-core/index.mjs';
const CHROME = process.env.FORGE_CHROME ?? '/home/mukul/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary' };
const root = new URL('..', import.meta.url).pathname;

const args = process.argv.slice(2);
const ti = args.indexOf('--time');
const time = ti >= 0 ? Number(args[ti + 1]) : null;
const ids = new Set(args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--time'));
const list = JSON.parse(readFileSync(join(root, 'out', 'scenes', 'scenes.json'), 'utf8')).scenes.filter((s) => !ids.size || ids.has(s.id));

const { chromium } = await import(PLAYWRIGHT);
const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--renderer-process-limit=1'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await page.route('http://forge.local/**', (route) => {
    const rel = normalize(decodeURIComponent(new URL(route.request().url()).pathname)).replace(/^\/+/, '');
    const file = join(root, rel);
    if (rel.includes('..') || !existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(file) });
  });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  mkdirSync(join(root, 'previews'), { recursive: true });
  for (const s of list) {
    await page.goto(`http://forge.local/viewer/index.html#scene:${encodeURIComponent(s.id)}`);
    await page.waitForFunction(() => window.viewerReady === true, null, { timeout: 120000 });
    // Default: a moment in the loop where the patrolling guard stands in the anteroom, mid-look.
    const t = time ?? (s.animation ? s.animation.duration * 0.55 : 0);
    const shots = [
      [`_scene_${s.id}.png`, { id: s.id, camera: s.defaultCamera, time: t, size: [1600, 900] }],
      [`_scene_${s.id}.close.png`, { id: s.id, camera: null, time: t, target: [28.4, 0.8, 5.6], theta: 0.35, phi: 1.05, dist: 5.6, size: [1600, 900] }],
    ];
    for (const [name, opts] of shots) {
      const url = await page.evaluate((o) => window.viewerScene(o), opts);
      writeFileSync(join(root, 'previews', name), Buffer.from(url.split(',')[1], 'base64'));
      console.log('wrote', `previews/${name}`);
    }
  }
} finally {
  await browser.close();
}
