#!/usr/bin/env node
// Usage: node tools/export-hub-vfx.mjs [hubForgeDir]
// Copies out/vfx/ into a hub copy of the forge. The hub's artifact server doesn't serve .glb, so each model goes as
// embedded .gltf (--wrap: base64 JSON <id>.glb.json) and the manifest points at it; the viewer (copied too) reads both.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { toHub } from './export-hub-gltf.mjs';

const root = new URL('..', import.meta.url).pathname;
const hub = process.argv[2] ?? '/home/mukul/mukul/llm-stealth/hub/live/forge';
const manifest = JSON.parse(readFileSync(join(root, 'out', 'vfx-manifest.json'), 'utf8'));
mkdirSync(join(hub, 'out', 'vfx'), { recursive: true });
mkdirSync(join(hub, 'viewer'), { recursive: true });
for (const e of manifest.effects) e.file = toHub(root, hub, e.file).file;
writeFileSync(join(hub, 'out', 'vfx-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
for (const f of ['index.html', 'vfx-player.js']) copyFileSync(join(root, 'viewer', f), join(hub, 'viewer', f));
console.log(`exported ${manifest.effects.length} effects to ${hub}`);
