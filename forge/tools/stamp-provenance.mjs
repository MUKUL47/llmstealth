#!/usr/bin/env node
// Brings the provenance of Blender outputs already on disk up to date without starting Blender: stamps
// glTF asset.copyright, writes `provenance` and the new sha256 into their manifest entries, and regenerates
// out/CREDITS.md. The builders do the same on every build; this is for files built before they did.
//   node tools/stamp-provenance.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { ROOT, checkAgainst } from '../engine/build.mjs';
import { loadCharacter } from '../engine/character.mjs';
import { characterProvenance, copyrightFor, stampCopyright, writeCredits } from '../engine/provenance.mjs';

const manifestPath = join(ROOT, 'out', 'manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const sha = (file) => createHash('sha256').update(readFileSync(join(ROOT, 'out', file))).digest('hex');
for (const c of manifest.characters ?? []) {
  const provenance = characterProvenance(loadCharacter(c.id));
  const changed = stampCopyright(join(ROOT, 'out', c.file), copyrightFor(provenance));
  // Keep key order: provenance sits before backend, as the builder writes it.
  const { backend, generator, sha256, structureHash, provenance: _old, ...rest } = c;
  Object.keys(c).forEach((k) => delete c[k]);
  Object.assign(c, rest, { provenance, backend, generator, sha256: sha(c.file ?? rest.file), structureHash });
  console.log(`${c.id.padEnd(16)} ${changed ? 'stamped' : 'unchanged'}`);
}
checkAgainst('manifest', manifest, 'out/manifest.json');
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
writeCredits(manifestPath);
