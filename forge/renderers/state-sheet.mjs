#!/usr/bin/env node
// Usage: node renderers/state-sheet.mjs <out.png> <ids...>
// One row per asset, one cell per state: a close view fitted to the asset, plus the same pose at the game camera's
// 80 and 55 px per metre, so a state change can be judged at the size the player sees it. One headless Chromium.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname, normalize, isAbsolute } from 'node:path';

const PLAYWRIGHT = process.env.FORGE_PLAYWRIGHT ?? '/home/mukul/mukul/wortweise/node_modules/playwright-core/index.mjs';
const CHROME = process.env.FORGE_CHROME ?? '/home/mukul/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary' };
const root = new URL('..', import.meta.url).pathname;
const here = join(root, 'renderers', 'three-preview');
const [outArg, ...ids] = process.argv.slice(2);
if (!outArg || !ids.length) { console.error('usage: node renderers/state-sheet.mjs <out.png> <ids...>'); process.exit(2); }
const outPath = isAbsolute(outArg) ? outArg : join(root, outArg);

const manifest = JSON.parse(readFileSync(join(root, 'out', 'manifest.json'), 'utf8'));
const entries = ids.map((id) => manifest.assets.find((a) => a.id === id) ?? (() => { throw new Error(`no asset ${id}`); })());
const CLOSE = 240, GAME = 120;

const { chromium } = await import(PLAYWRIGHT);
const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--renderer-process-limit=1'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 600 } });
  await page.route('http://forge.local/**', (route) => {
    const rel = normalize(decodeURIComponent(new URL(route.request().url()).pathname)).replace(/^\/+/, '');
    const file = rel.startsWith('out/') ? join(root, rel) : join(here, rel);
    if (rel.includes('..') || !existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(file) });
  });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto('http://forge.local/viewer.html');
  await page.waitForFunction(() => window.ready === true, null, { timeout: 30000 });

  const rows = [];
  for (const e of entries) {
    const states = e.states ? Object.keys(e.states) : Object.keys(e.materialStates ?? {}).length ? ['rest', ...Object.keys(e.materialStates)] : [e.state ?? 'rest'];
    const diag = Math.hypot(...e.bounds.max.map((v, k) => v - e.bounds.min[k]));
    const cells = [];
    for (const st of states) {
      cells.push({
        state: st,
        close: await page.evaluate(([en, s, p, z]) => window.renderStateTile(en, s, p, z), [e, st, CLOSE / (diag * 1.25), CLOSE]),
        g80: await page.evaluate(([en, s, p, z]) => window.renderStateTile(en, s, p, z), [e, st, 80, GAME]),
        g55: await page.evaluate(([en, s, p, z]) => window.renderStateTile(en, s, p, z), [e, st, 55, GAME]),
      });
    }
    rows.push({ id: e.id, tris: e.triangles, cells });
  }

  const url = await page.evaluate(async ({ rows, CLOSE, GAME }) => {
    const LABEL = 22, CELL = CLOSE + GAME + 10, HEAD = 26;
    const cols = Math.max(...rows.map((r) => r.cells.length));
    const c = document.createElement('canvas');
    c.width = cols * CELL + 10; c.height = rows.length * (CLOSE + LABEL + HEAD) + 10;
    const g = c.getContext('2d');
    g.fillStyle = '#171b22'; g.fillRect(0, 0, c.width, c.height);
    const draw = async (src, x, y) => { const im = new Image(); im.src = src; await im.decode(); g.drawImage(im, x, y); };
    for (const [ri, r] of rows.entries()) {
      const y0 = 5 + ri * (CLOSE + LABEL + HEAD);
      g.fillStyle = '#e8ecf3'; g.font = 'bold 15px sans-serif';
      g.fillText(`${r.id}  (${r.tris} tris)`, 10, y0 + 17);
      for (const [ci, cell] of r.cells.entries()) {
        const x = 5 + ci * CELL, y = y0 + HEAD;
        await draw(cell.close, x, y);
        await draw(cell.g80, x + CLOSE + 4, y);
        await draw(cell.g55, x + CLOSE + 4, y + GAME);
        g.fillStyle = '#ffd27a'; g.font = '13px sans-serif';
        g.fillText(cell.state, x + 4, y + CLOSE + 16);
        g.fillStyle = '#8f9bb0'; g.font = '10px sans-serif';
        g.fillText('80 px/m', x + CLOSE + 8, y + 12);
        g.fillText('55 px/m', x + CLOSE + 8, y + GAME + 12);
      }
    }
    return c.toDataURL('image/png');
  }, { rows, CLOSE, GAME });
  writeFileSync(outPath, Buffer.from(url.split(',')[1], 'base64'));
  console.log(`wrote ${outPath} (${rows.length} assets)`);
} finally {
  await browser.close();
}
