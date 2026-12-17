#!/usr/bin/env node
// Usage: node engine/vfx-cli.mjs [vfx ids...]   (no ids = every spec in vfx/)
// Writes out/vfx/<id>.glb and out/vfx-manifest.json.
import { readdirSync, writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VFX_ROOT, VFX_CONVENTIONS, loadVfx, buildVfx } from './vfx.mjs';
import { check } from './schema-check.mjs';

const wanted = new Set(process.argv.slice(2));
const outDir = join(VFX_ROOT, 'out', 'vfx');
mkdirSync(outDir, { recursive: true });
const manifestPath = join(VFX_ROOT, 'out', 'vfx-manifest.json');
const previous = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')).effects : [];
const entries = new Map(previous.map((e) => [e.id, e]));

const files = readdirSync(join(VFX_ROOT, 'vfx')).filter((f) => f.endsWith('.json')).sort();
for (const f of files) {
  const spec = loadVfx(join(VFX_ROOT, 'vfx', f));
  if (spec.id !== f.replace(/\.json$/, '')) throw new Error(`${f}: id "${spec.id}" must match the file name`);
  if (wanted.size && !wanted.has(spec.id)) continue;
  const { glb, entry } = buildVfx(spec);
  if (entry.triangles > spec.budget.triangles) throw new Error(`${spec.id}: ${entry.triangles} triangles over budget ${spec.budget.triangles}`);
  writeFileSync(join(outDir, `${spec.id}.glb`), glb);
  entries.set(entry.id, entry);
  console.log(`${entry.id.padEnd(24)} ${String(entry.triangles).padStart(4)} tris  ${String(glb.length).padStart(6)} bytes  anims: ${entry.gltfAnimations.map((a) => a.name).join(', ') || '-'}`);
}

const ids = new Set(files.map((f) => f.replace(/\.json$/, '')));
const manifest = {
  vfxManifestVersion: 2,
  conventions: VFX_CONVENTIONS,
  effects: [...entries.values()].filter((e) => ids.has(e.id)).sort((a, b) => (a.id < b.id ? -1 : 1)),
};
const schema = JSON.parse(readFileSync(join(VFX_ROOT, 'schema', 'vfx-manifest.schema.json'), 'utf8'));
const errors = check(schema, manifest);
if (errors.length) throw new Error(`out/vfx-manifest.json is invalid:\n  ${errors.join('\n  ')}`);
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(`wrote ${manifest.effects.length} effects to out/vfx/`);
