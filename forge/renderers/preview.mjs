#!/usr/bin/env node
// Usage: node renderers/preview.mjs [--backend three-preview] [ids...]
// A backend is renderers/<name>/render.mjs exporting renderPreviews({ root, entries, outDir }) -> png paths.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const args = process.argv.slice(2);
const bi = args.indexOf('--backend');
const backend = bi >= 0 ? args.splice(bi, 2)[1] : 'three-preview';
const ids = new Set(args);

const manifest = JSON.parse(readFileSync(join(root, 'out', 'manifest.json'), 'utf8'));
const entries = manifest.assets.filter((a) => !ids.size || ids.has(a.id));
const { renderPreviews } = await import(`./${backend}/render.mjs`);
const written = await renderPreviews({ root, entries, outDir: join(root, 'previews') });
for (const p of written) console.log('wrote', p);
