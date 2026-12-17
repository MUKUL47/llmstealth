#!/usr/bin/env node
// Usage: node engine/cli.mjs [spec ids...]   (no ids = every spec in specs/)
//        node engine/cli.mjs --accept          rebuild nothing; pin out/ hashes in forge.lock.json
//        node engine/cli.mjs --check           exit 2 if out/ differs from forge.lock.json
// Exit codes: 0 built; 1 one or more assets refused (the rest are written); 2 usage error or lock drift.
import { readdirSync, writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { physicsSidecar } from './physics.mjs';
import { ROOT, CONVENTIONS, loadSpec, loadPalette, loadStyle, buildAsset, checkAgainst } from './build.mjs';
import { checkFit, checkContract } from './lint.mjs';
import { writeCredits } from './provenance.mjs';
import { writeLock, lockDrift } from './lock.mjs';
import { validateGlb, format } from '../validate/gltf-validate.mjs';

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
for (const f of flags) if (!['--accept', '--check'].includes(f)) { console.error(`unknown flag ${f}`); process.exit(2); }
if (flags.has('--accept')) {
  const lock = writeLock();
  console.log(`forge.lock.json: ${Object.keys(lock.files).length} files pinned (forge ${lock.tools.forge}, node ${lock.tools.node}, blender ${lock.tools.blender})`);
  process.exit(0);
}
if (flags.has('--check')) {
  const drift = lockDrift();
  for (const d of drift) console.error(d);
  console.log(drift.length ? `${drift.length} differences from forge.lock.json` : 'out/ matches forge.lock.json');
  process.exit(drift.length ? 2 : 0);
}
const wanted = new Set(args);
const outDir = join(ROOT, 'out');
mkdirSync(outDir, { recursive: true });

// A spec file holding only { "retired": ... } is skipped until someone deletes it (agents may not delete files).
const files = readdirSync(join(ROOT, 'specs')).filter((f) => f.endsWith('.json')
  && !('retired' in JSON.parse(readFileSync(join(ROOT, 'specs', f), 'utf8')))).sort();
// VFX, proxy and collider references are checked against the spec folders, so build order does not matter.
const refs = {
  assetIds: new Set(files.map((f) => f.replace(/\.json$/, ''))),
  vfxIds: new Set(readdirSync(join(ROOT, 'vfx')).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''))),
};
const manifestPath = join(outDir, 'manifest.json');
const previous = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')).assets : [];
const entries = new Map(previous.map((e) => [e.id, e]));

const refused = [];
for (const f of files) {
  const id = f.replace(/\.json$/, '');
  if (wanted.size && !wanted.has(id)) continue;
  let glb, entry, physics;
  // Nothing is written for a refused asset: its old file and manifest entry (if any) stay as they were.
  try {
    const spec = loadSpec(join(ROOT, 'specs', f));
    if (spec.id !== id) throw new Error(`id "${spec.id}" must match the file name`);
    const palette = loadPalette(spec.palette), style = loadStyle(spec.style ?? 'lowpoly-flat');
    ({ glb, entry } = buildAsset(spec, palette, style));
    const problems = [...checkFit(spec, entry, style), ...checkContract(spec, entry, refs)];
    const v = validateGlb(glb, { label: entry.file, palette });
    if (v.errors.length || v.warnings.length) problems.push(...format(v).split('\n'));
    if (problems.length) throw new Error(problems.join('\n  '));
    physics = physicsSidecar(spec, glb);
  } catch (e) {
    refused.push(id);
    console.error(`REFUSED ${id}:\n  ${e.message.replace(new RegExp(`^${id.replace(/\./g, '\\.')}: `), '')}`);
    continue;
  }
  writeFileSync(join(outDir, entry.file), glb);
  writeFileSync(join(outDir, `${entry.id}.physics.json`), JSON.stringify(physics, null, 1) + '\n');
  entries.set(entry.id, entry);
  console.log(`${entry.id.padEnd(16)} ${String(entry.triangles).padStart(5)} tris  ${glb.length} bytes  sockets: ${entry.sockets.map((s) => s.name).join(', ')}`);
}

const ids = new Set(files.map((f) => f.replace(/\.json$/, '')));
const manifest = {
  manifestVersion: 2,
  conventions: CONVENTIONS,
  assets: [...entries.values()].filter((e) => ids.has(e.id)).sort((a, b) => (a.id < b.id ? -1 : 1)),
};
// Characters and animation libraries are written by backends/blender/cli.mjs; keep them.
const prev = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};
for (const k of ['characters', 'animationLibraries']) if (prev[k]) manifest[k] = prev[k];
checkAgainst('manifest', manifest, 'out/manifest.json');
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
writeCredits(manifestPath);
console.log(`wrote ${manifest.assets.length} assets to out/`);
const drift = lockDrift();
if (drift.length) console.log(`note: ${drift.length} differences from forge.lock.json (npm test fails until you run: node engine/cli.mjs --accept)`);
if (refused.length) {
  console.error(`${refused.length} refused: ${refused.join(', ')}`);
  process.exit(1);
}
