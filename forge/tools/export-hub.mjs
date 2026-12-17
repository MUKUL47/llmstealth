#!/usr/bin/env node
// Usage: node tools/export-hub.mjs [hubForgeDir]   (default: the llm-stealth hub copy)
// Copies the props in out/ into a hub copy of the forge. The hub's artifact server doesn't serve .glb, so each
// model goes as a standard embedded .gltf (tools/export-hub-gltf.mjs; --wrap for the old base64 JSON wrapper) and
// the hub manifest's `file` fields point at those; the viewer (copied too) reads both. VFX has its own exporter.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { toHub } from './export-hub-gltf.mjs';

const root = new URL('..', import.meta.url).pathname;
const hub = process.argv[2] ?? '/home/mukul/mukul/llm-stealth/hub/live/forge';
const manifest = JSON.parse(readFileSync(join(root, 'out', 'manifest.json'), 'utf8'));
mkdirSync(join(hub, 'out'), { recursive: true });

let bytes = 0;
const wrap = (file) => { const r = toHub(root, hub, file); bytes += r.bytes; return r.file; };
for (const e of manifest.assets) {
  const physics = `${e.id}.physics.json`;
  if (existsSync(join(root, 'out', physics))) copyFileSync(join(root, 'out', physics), join(hub, 'out', physics));
  e.file = wrap(e.file);
}
// Characters and animation libraries belong to the character exporter: keep what it last wrote to the hub.
const hubPath = join(hub, 'out', 'manifest.json');
const previous = existsSync(hubPath) ? JSON.parse(readFileSync(hubPath, 'utf8')) : {};
for (const k of ['characters', 'animationLibraries']) {
  if (previous[k]) manifest[k] = previous[k];
  else delete manifest[k];
}
writeFileSync(hubPath, JSON.stringify(manifest, null, 2) + '\n');

mkdirSync(join(hub, 'viewer'), { recursive: true });
for (const f of readdirSync(join(root, 'viewer'))) {
  if (f.endsWith('.html') || f.endsWith('.js')) copyFileSync(join(root, 'viewer', f), join(hub, 'viewer', f));
}
console.log(`exported ${manifest.assets.length} props to ${hub}/out (${(bytes / 1e6).toFixed(1)} MB of hub models)`);
