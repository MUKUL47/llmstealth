#!/usr/bin/env node
// Usage: node tools/export-hub-scenes.mjs [hubForgeDir]   (default: the llm-stealth hub copy)
// Copies out/scenes/ into a hub copy of the forge. The hub's artifact server doesn't serve .glb, so each scene
// goes as embedded .gltf (<id>.gltf; --wrap: base64 JSON <id>.glb.json) and the hub's scenes.json points at it.
// The static sets (<id>.set.glb) are the game's files, not the viewer's, so they stay out of the hub. Also copies the
// viewer's scene player and the GLTFLoader it needs (viewer/vendor), which tools/export-hub.mjs does not copy.
// Run after tools/export-hub.mjs, which copies the viewer page itself.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { toHub } from './export-hub-gltf.mjs';

const root = new URL('..', import.meta.url).pathname;
const hub = process.argv[2] ?? '/home/mukul/mukul/llm-stealth/hub/live/forge';
const list = JSON.parse(readFileSync(join(root, 'out', 'scenes', 'scenes.json'), 'utf8'));
mkdirSync(join(hub, 'out', 'scenes'), { recursive: true });
let bytes = 0;
for (const s of list.scenes) {
  const r = toHub(root, hub, s.file);
  bytes += r.bytes;
  s.file = r.file;
  delete s.set;
}
writeFileSync(join(hub, 'out', 'scenes', 'scenes.json'), JSON.stringify(list, null, 2) + '\n');
mkdirSync(join(hub, 'viewer', 'vendor'), { recursive: true });
for (const f of ['index.html', 'scene-player.js', 'scene-vision.js']) copyFileSync(join(root, 'viewer', f), join(hub, 'viewer', f));
for (const f of ['GLTFLoader.js', 'BufferGeometryUtils.js', 'SkeletonUtils.js', 'three.module.js', 'three.core.js', 'LICENSE_three_MIT']) {
  copyFileSync(join(root, 'viewer', 'vendor', f), join(hub, 'viewer', 'vendor', f));
}
console.log(`exported ${list.scenes.length} scene(s) to ${hub}/out/scenes (${(bytes / 1e6).toFixed(1)} MB of hub models)`);
