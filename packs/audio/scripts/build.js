// Validate every sound/music/events file, then write manifest.json and bundle.json.
// `node scripts/build.js --check` validates and fails if the written manifest is stale (for CI).
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORY_BUS, validateRecipe, validateEvents, validateMusic, maxDuration } from '../engine/schema.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
const errors = [];
const readJson = (p) => {
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch (e) { errors.push(`${p}: ${e.message}`); return null; }
};

const sounds = {};
for (const f of readdirSync(join(root, 'sounds')).filter((n) => n.endsWith('.json')).sort()) {
  const r = readJson(join(root, 'sounds', f));
  if (!r) continue;
  if (f !== `${r.id}.json`) errors.push(`${f}: filename must be "${r.id}.json"`);
  if (sounds[r.id]) errors.push(`duplicate id ${r.id}`);
  errors.push(...validateRecipe(r));
  sounds[r.id] = r;
}

const music = {};
for (const f of readdirSync(join(root, 'music')).filter((n) => n.endsWith('.json')).sort()) {
  const m = readJson(join(root, 'music', f));
  if (!m) continue;
  errors.push(...validateMusic(m));
  music[m.id] = m;
}

const events = existsSync(join(root, 'events.json')) ? readJson(join(root, 'events.json')) : { events: {} };
if (events) errors.push(...validateEvents(events, new Set(Object.keys(sounds))));

if (errors.length) {
  console.error(errors.map((e) => `ERROR ${e}`).join('\n'));
  process.exit(1);
}

const manifest = {
  generated: 'by scripts/build.js, do not edit',
  count: Object.keys(sounds).length,
  sounds: Object.values(sounds).map((r) => ({
    id: r.id, category: r.category, bus: r.bus ?? CATEGORY_BUS[r.category], tags: r.tags, maxDuration: maxDuration(r), file: `sounds/${r.id}.json`,
  })),
  music: Object.keys(music).map((id) => ({ id, file: `music/${id}.json` })),
};
const manifestText = JSON.stringify(manifest, null, 2) + '\n';
const bundleText = JSON.stringify({ sounds, events, music });

if (check) {
  const cur = existsSync(join(root, 'manifest.json')) ? readFileSync(join(root, 'manifest.json'), 'utf8') : '';
  if (cur !== manifestText) { console.error('manifest.json is stale: run node scripts/build.js'); process.exit(1); }
  console.log(`ok: ${manifest.count} sounds, ${manifest.music.length} music, manifest up to date`);
} else {
  writeFileSync(join(root, 'manifest.json'), manifestText);
  writeFileSync(join(root, 'bundle.json'), bundleText);
  console.log(`built: ${manifest.count} sounds, ${manifest.music.length} music`);
}
