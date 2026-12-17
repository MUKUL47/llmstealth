// tools/map-to-scene.mjs: deterministic output, every c1-l3 map item mapped, and the checked-in scene matches a fresh
// conversion. Reads the game's map files (read only); skips when the game repo is not next to the forge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { convertMap } from '../tools/map-to-scene.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const json = (p) => JSON.parse(readFileSync(p, 'utf8'));
const DESIGN = process.env.FORGE_GAME_MAPS ? join(process.env.FORGE_GAME_MAPS, 'c1-l3.design.json') : '/home/mukul/mukul/llm-stealth/game/tools/maps/c1-l3.design.json';
const skip = !existsSync(DESIGN) && 'game map files not found';

const run = () => {
  const design = json(DESIGN);
  const map = json(join(dirname(DESIGN), design.map));
  const out = convertMap({ design, map, mapping: json(join(ROOT, 'scenes', 'mapping', 'map-mapping.json')), manifest: json(join(ROOT, 'out', 'manifest.json')),
    vfxManifest: json(join(ROOT, 'out', 'vfx-manifest.json')), id: 'records-vault-full' });
  return { ...out, map };
};

test('map-to-scene: the same inputs give the same scene and report', { skip }, () => {
  const a = run(), b = run();
  assert.equal(JSON.stringify(a.spec), JSON.stringify(b.spec));
  assert.equal(JSON.stringify(a.report), JSON.stringify(b.report));
});

test('map-to-scene: every c1-l3 map item is mapped, nothing unmapped', { skip }, () => {
  const { report, map } = run();
  assert.deepEqual(report.unmapped, []);
  const refs = new Set(report.mapped.map((m) => m.ref));
  map.floors[0].entities.forEach((e, i) => assert.ok(refs.has(e.id ?? `${e.asset}#${i}`), `entity ${e.id ?? `${e.asset}#${i}`} (${e.asset}) is not in the report`));
});

test('map-to-scene: every guard and civilian is in the scene, patrols follow their map routes', { skip }, () => {
  const { spec, map } = run();
  const people = map.floors[0].entities.filter((e) => e.overrides?.['routine.route']);
  for (const e of people) {
    const c = spec.characters.find((x) => x.id === e.id.replace(/-/g, '_'));
    assert.ok(c, `${e.id} missing`);
    const route = map.routes.find((r) => r.id === e.overrides['routine.route']);
    const tiles = new Set(route.waypoints.map((w) => `${w.at.x},${w.at.y}`));
    if (tiles.size > 1) {
      const pts = new Set(c.patrol.path.map((p) => `${Math.floor(p.at[0])},${Math.floor(p.at[1])}`));
      for (const t of tiles) assert.ok(pts.has(t), `${e.id}: waypoint ${t} not on the patrol`);
    }
  }
  assert.equal(spec.characters.filter((c) => c.role === 'player').length, 1);
});

test('map-to-scene: scenes/records-vault-full.json is the current conversion', { skip }, () => {
  const { spec } = run();
  const disk = json(join(ROOT, 'scenes', 'records-vault-full.json'));
  // The CLI also records where the map came from; the rest must match byte for byte.
  assert.equal(JSON.stringify({ ...disk, source: null, label: null }), JSON.stringify({ ...spec, source: null, label: null }));
});
