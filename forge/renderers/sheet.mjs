#!/usr/bin/env node
// Usage: node renderers/sheet.mjs   -> previews/_sheet.png: the isometric half of every prop preview, labelled.
// Run after renderers/preview.mjs; it only composes existing PNGs, in one headless Chromium.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const PLAYWRIGHT = process.env.FORGE_PLAYWRIGHT ?? '/home/mukul/mukul/wortweise/node_modules/playwright-core/index.mjs';
const CHROME = process.env.FORGE_CHROME ?? '/home/mukul/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome';
const root = new URL('..', import.meta.url).pathname;
const manifest = JSON.parse(readFileSync(join(root, 'out', 'manifest.json'), 'utf8'));
const tiles = manifest.assets
  .filter((a) => existsSync(join(root, 'previews', `${a.id}.png`)))
  .map((a) => ({ id: a.id, tris: a.triangles, states: Object.keys(a.states ?? {}), png: readFileSync(join(root, 'previews', `${a.id}.png`)).toString('base64') }));

const { chromium } = await import(PLAYWRIGHT);
const browser = await chromium.launch({ executablePath: CHROME, args: ['--renderer-process-limit=1'] });
try {
  const page = await browser.newPage();
  const url = await page.evaluate(async (tiles) => {
    const T = 220, LABEL = 34, COLS = 10;
    const rows = Math.ceil(tiles.length / COLS);
    const c = document.createElement('canvas');
    c.width = COLS * T; c.height = rows * (T + LABEL);
    const g = c.getContext('2d');
    g.fillStyle = '#20252e'; g.fillRect(0, 0, c.width, c.height);
    for (const [i, t] of tiles.entries()) {
      const img = new Image();
      img.src = `data:image/png;base64,${t.png}`;
      await img.decode();
      const x = (i % COLS) * T, y = Math.floor(i / COLS) * (T + LABEL);
      // Left half of a preview is the 35-degree game camera view.
      g.drawImage(img, 0, 0, img.width / 2, img.height, x, y, T, T * (img.height / (img.width / 2)));
      g.fillStyle = '#e8ecf3'; g.font = '13px sans-serif';
      g.fillText(t.id, x + 6, y + T + 14);
      g.fillStyle = '#a1adc2'; g.font = '11px sans-serif';
      g.fillText(`${t.tris} tris${t.states.length ? ' · ' + t.states.join('/') : ''}`, x + 6, y + T + 28);
    }
    return c.toDataURL('image/png');
  }, tiles);
  writeFileSync(join(root, 'previews', '_sheet.png'), Buffer.from(url.split(',')[1], 'base64'));
  console.log(`wrote previews/_sheet.png (${tiles.length} assets)`);
} finally {
  await browser.close();
}
