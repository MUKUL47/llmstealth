#!/usr/bin/env node
// Readability check: the forge kit in a test room at the game's iso camera (orthographic, 35° down, 45° around,
// 12 tiles tall at ZOOM 0.85). Characters are skinned and posed through viewer/character-player.js, effects play
// through viewer/vfx-player.js, emissive is drawn at 1.0 and the night is lit by lights/night.json plus the
// lights the effects ship. Writes previews/<prefix><shot>.png, previews/_readability_sizes.json and
// previews/<prefix>stats.json (HSV value p10-p90 of the non-background pixels, the visual critic's spread measure).
// Usage: node tools/readability/shoot.mjs [--prefix _r2_after_] [--query amb=0.55] [shot names...]
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';

const ROOT = new URL('../..', import.meta.url).pathname;
const args = process.argv.slice(2);
const pi = args.indexOf('--prefix');
const prefix = pi >= 0 ? args.splice(pi, 2)[1] : '_readability_';
// --query adds URL parameters to every shot, e.g. amb=0.55 to reproduce an older preset for a before shot.
const qi = args.indexOf('--query');
const extraQuery = qi >= 0 ? `&${args.splice(qi, 2)[1]}` : '';

const SHOTS = {
  'office-night-cut': 'scene=office&light=night&cut=1&vfx=1',
  'office-night-full': 'scene=office&light=night&vfx=1',
  'office-close-cut': 'scene=office&light=night&cut=1&vfx=1&half=3.2',
  'office-viewer-close': 'scene=office&light=viewer&half=3.2&chars=0',
  'office-silhouette-cut': 'scene=office&light=night&cut=1&sil=1',
  'archive-night-cut': 'scene=archive&light=night&cut=1',
  'archive-viewer-close': 'scene=archive&light=viewer&half=3.6&chars=0',
  'doors-night': 'scene=doors&light=night',
  'doors-cut': 'scene=doors&light=night&cutall=1&cut=1',
  'signals-cut': 'scene=signals&light=night&cut=1&cutall=1',
  'decals': 'scene=decals&light=night',
  'corridor-night': 'scene=corridor&light=night',
};
const wanted = args.length ? args : Object.keys(SHOTS);
for (const w of wanted) if (!SHOTS[w]) { console.error(`unknown shot ${w}; have: ${Object.keys(SHOTS).join(', ')}`); process.exit(2); }

// 1 m at game zoom, 1080p: 1080 px / 12 tiles × 0.85 (iso-renderer ZOOM).
const PX_PER_M = (1080 / 12) * 0.85;
const MIN_PX = 12;
const manifest = JSON.parse(readFileSync(join(ROOT, 'out', 'manifest.json'), 'utf8'));
const sizes = manifest.assets.map((a) => {
  const w = a.bounds.max[0] - a.bounds.min[0], d = a.bounds.max[2] - a.bounds.min[2], h = a.bounds.max[1] - a.bounds.min[1];
  const longest = Math.max(w, d, h);
  const interactive = a.tags.includes('interactive');
  return {
    id: a.id, interactive, signal: a.signal ?? null,
    longestSidePx: Math.round(longest * PX_PER_M), heightPx: Math.round(h * PX_PER_M),
    ...(interactive && longest * PX_PER_M < MIN_PX ? { fail: `under ${MIN_PX} px` } : {}),
  };
});
writeFileSync(join(ROOT, 'previews', '_readability_sizes.json'), JSON.stringify({ pxPerMetre: PX_PER_M, minInteractablePx: MIN_PX, assets: sizes }, null, 1) + '\n');
const small = sizes.filter((s) => s.fail);
console.log(`sizes: ${sizes.length} assets, ${small.length} interactables under ${MIN_PX} px${small.length ? `: ${small.map((s) => s.id).join(', ')}` : ''}`);

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary' };
const server = createServer((req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  const f = join(ROOT, p);
  if (!f.startsWith(ROOT) || !existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' });
  res.end(readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const { chromium } = await import(process.env.FORGE_PLAYWRIGHT ?? '/home/mukul/mukul/wortweise/node_modules/playwright-core/index.mjs');
const browser = await chromium.launch({
  executablePath: process.env.FORGE_CHROME ?? '/home/mukul/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
let failed = false;
const stats = {};
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', (e) => { failed = true; console.error('pageerror:', e.message); });
  for (const name of wanted) {
    await page.goto(`http://127.0.0.1:${port}/tools/readability/room.html?${SHOTS[name]}${extraQuery}&nolab=1`);
    await page.waitForFunction(() => window.__done === true, null, { timeout: 240000 });
    stats[name] = await page.evaluate(() => window.__stats);
    const out = join(ROOT, 'previews', `${prefix}${name}.png`);
    await page.screenshot({ path: out });
    console.log(`wrote ${out}  value p10-p90 ${stats[name]?.p10}-${stats[name]?.p90} (spread ${stats[name]?.spread})`);
  }
} finally {
  await browser.close();
  server.close();
}
writeFileSync(join(ROOT, 'previews', `${prefix}stats.json`), JSON.stringify(stats, null, 1) + '\n');
process.exit(failed ? 1 : 0);
