#!/usr/bin/env node
// Writes previews/imported/<clip>.png: four stills across each retargeted clip (out/anim/<rig>.imported.glb) on one
// character, side view, through viewer/index.html in one headless Chromium (same setup as renderers/character-preview.mjs).
// Usage: node tools/retarget-preview.mjs [clip names...]   (character: FORGE_PREVIEW_CHAR, default guard.basic)
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';

const PLAYWRIGHT = process.env.FORGE_PLAYWRIGHT ?? '/home/mukul/mukul/wortweise/node_modules/playwright-core/index.mjs';
const CHROME = process.env.FORGE_CHROME ?? '/home/mukul/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary' };
const root = new URL('..', import.meta.url).pathname;
const CHAR = process.env.FORGE_PREVIEW_CHAR ?? 'guard.basic';
const index = JSON.parse(readFileSync(join(root, 'clips-imported', 'index.json'), 'utf8'));
const only = new Set(process.argv.slice(2));
const clips = index.clips.filter((c) => !only.size || only.has(c.name));

const { chromium } = await import(PLAYWRIGHT);
const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--renderer-process-limit=1'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await page.route('http://forge.local/**', (route) => {
    const rel = normalize(decodeURIComponent(new URL(route.request().url()).pathname)).replace(/^\/+/, '');
    const file = join(root, rel);
    if (rel.includes('..') || !existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(file) });
  });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto(`http://forge.local/viewer/index.html#char:${encodeURIComponent(CHAR)}`);
  await page.waitForFunction(() => window.viewerReady === true, null, { timeout: 60000 });
  mkdirSync(join(root, 'previews', 'imported'), { recursive: true });
  for (const c of clips) {
    const duration = c.frames / 30;
    const png = await page.evaluate(async ({ id, clip, duration, label }) => {
      const W = 300, H = 380, times = [0, 0.25, 0.5, 0.75];
      const out = document.createElement('canvas');
      out.width = W * times.length; out.height = H;
      const g = out.getContext('2d');
      for (let i = 0; i < times.length; i++) {
        const url = await window.viewerPose({ id, clip, overlay: null, time: times[i] * duration, theta: Math.PI / 2.6, phi: 1.35, dist: 4.2, size: [W, H] });
        const img = new Image();
        img.src = url;
        await img.decode();
        g.drawImage(img, i * W, 0);
        g.fillStyle = '#d5dae2'; g.font = '14px system-ui, sans-serif';
        g.fillText(i === 0 ? label : `t = ${(times[i] * duration).toFixed(2)} s`, i * W + 10, 20);
      }
      return out.toDataURL('image/png');
    }, { id: CHAR, clip: `imp_${c.name}`, duration, label: `${c.name} · ${c.original}` });
    writeFileSync(join(root, 'previews', 'imported', `${c.name}.png`), Buffer.from(png.split(',')[1], 'base64'));
    console.log('wrote', `previews/imported/${c.name}.png`);
  }
} finally {
  await browser.close();
}
