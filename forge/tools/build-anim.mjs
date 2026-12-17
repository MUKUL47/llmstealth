#!/usr/bin/env node
// Rebuilds only the animation libraries (out/anim/<rig>.glb) through Blender and updates their manifest entries,
// leaving the character bodies alone. node backends/blender/cli.mjs still rebuilds both.
//   node tools/build-anim.mjs [rig...]   (default: every rig a character uses)
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, checkAgainst } from '../engine/build.mjs';
import { listCharacters, loadCharacter } from '../engine/character.mjs';
import { buildLibrary } from '../backends/blender/cli.mjs';
import { writeCredits } from '../engine/provenance.mjs';

const rigs = process.argv.length > 2 ? process.argv.slice(2) : [...new Set(listCharacters().map((id) => loadCharacter(id).rig))].sort();
const built = rigs.map((rig) => {
  const t0 = Date.now();
  const e = buildLibrary(rig);
  console.log(`anim/${rig} ${e.clips.length} clips  ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  return e;
});
const path = join(ROOT, 'out', 'manifest.json');
const manifest = JSON.parse(readFileSync(path, 'utf8'));
// Keyed by file, so the rig's imported library entry survives.
const all = new Map((manifest.animationLibraries ?? []).map((e) => [e.file, e]));
for (const e of built) all.set(e.file, e);
manifest.animationLibraries = [...all.values()].sort((a, b) => (a.file < b.file ? -1 : 1));
checkAgainst('manifest', manifest, 'out/manifest.json');
writeFileSync(path, JSON.stringify(manifest, null, 2) + '\n');
writeCredits(path);
