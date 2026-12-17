#!/usr/bin/env node
// Usage: node tools/export-hub-characters.mjs [hubForgeDir]   (default: the llm-stealth hub copy)
// Character side of the hub export; run it after tools/export-hub.mjs. Writes each character, its physics sidecar
// and the rigs' animation libraries as embedded .gltf (--wrap: base64 JSON wrappers), and sets `characters` and
// `animationLibraries` in the hub manifest to point at them.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { toHub } from './export-hub-gltf.mjs';

const root = new URL('..', import.meta.url).pathname;
const hub = process.argv[2] ?? '/home/mukul/mukul/llm-stealth/hub/live/forge';
const manifest = JSON.parse(readFileSync(join(root, 'out', 'manifest.json'), 'utf8'));
const hubPath = join(hub, 'out', 'manifest.json');
if (!existsSync(hubPath)) { console.error(`${hubPath} missing: run tools/export-hub.mjs first`); process.exit(2); }
const hubManifest = JSON.parse(readFileSync(hubPath, 'utf8'));

let bytes = 0;
const wrap = (file) => { const r = toHub(root, hub, file); bytes += r.bytes; return r.file; };
// The imported library is a manifest entry now (imported: true); the viewer still finds it beside the main one.
hubManifest.animationLibraries = (manifest.animationLibraries ?? []).map((l) => ({ ...l, file: wrap(l.file) }));
// Credits travel with the files they cover.
copyFileSync(join(root, 'out', 'CREDITS.md'), join(hub, 'out', 'CREDITS.md'));
hubManifest.characters = (manifest.characters ?? []).map((c) => {
  const physics = `${c.id}.physics.json`;
  if (existsSync(join(root, 'out', physics))) copyFileSync(join(root, 'out', physics), join(hub, 'out', physics));
  const lib = hubManifest.animationLibraries.find((l) => (manifest.animationLibraries ?? []).some((m) => m.file === c.animations && m.rig === l.rig && !l.imported));
  return { ...c, file: wrap(c.file), animations: lib?.file ?? c.animations };
});
writeFileSync(hubPath, JSON.stringify(hubManifest, null, 2) + '\n');

mkdirSync(join(hub, 'viewer'), { recursive: true });
for (const f of readdirSync(join(root, 'viewer'))) {
  if (f.endsWith('.html') || f.endsWith('.js')) copyFileSync(join(root, 'viewer', f), join(hub, 'viewer', f));
}
console.log(`exported ${hubManifest.characters.length} characters and ${hubManifest.animationLibraries.length} animation libraries to ${hub}/out (${(bytes / 1e6).toFixed(2)} MB of hub models)`);
