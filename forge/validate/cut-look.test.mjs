// Round-4 art contract: walls down (a cut.low band on walls and tall props), cut caps in the cut material's own
// colour (never the background), a coping darker than the wall face, and whole-map conversion of angled walls.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { luminance } from './color.mjs';
import { convertMap } from '../tools/map-to-scene.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const json = (...p) => JSON.parse(readFileSync(join(ROOT, ...p), 'utf8'));
const manifest = json('out', 'manifest.json');
const S = json('palettes', 'llm-stealth.json').slots;

test('walls down: every wall piece has a cut.low band at 0.9 m above its 0.3 m stub', () => {
  const walls = manifest.assets.filter((a) => a.tags.includes('wall') && a.cut);
  assert.ok(walls.length >= 8);
  for (const a of walls) {
    assert.equal(a.cut.low?.at, 0.9, `${a.id} has no walls-down band`);
    assert.ok(a.cut.low.nodes.length > 0 && a.cut.low.nodes.every((n) => a.cut.nodes.some((c) => n.startsWith(c))), `${a.id}: low nodes must sit under the cut nodes`);
  }
});

test('cut caps: no asset caps its cut in the background colour', () => {
  for (const a of manifest.assets.filter((x) => x.cut)) {
    assert.notEqual(a.cut.cap, 'cut.cap', `${a.id} caps in cut.cap (the background)`);
    assert.ok(a.cut.cap === 'own' || S[a.cut.cap], `${a.id}: cap slot ${a.cut.cap}`);
  }
});

test('coping: wall.cap is one step lighter than the wall face (loop-1 art #6), and lighter than the background', () => {
  assert.ok(luminance(S['wall.cap'].color) > luminance(S['wall.face'].color));
  assert.ok(luminance(S['wall.cap'].color) > luminance(S['cut.cap'].color));
});

const MAPS = process.env.FORGE_GAME_MAPS ?? join(ROOT, '..', 'game', 'tools', 'maps');
const L2 = join(MAPS, 'c1-l2.design.json');
test('map-to-scene: c1-l2 maps its diagonal glass and both curved walls; lamps move off walls', { skip: !existsSync(L2) && 'game map files not found' }, () => {
  const design = JSON.parse(readFileSync(L2, 'utf8'));
  const map = JSON.parse(readFileSync(join(dirname(L2), design.map), 'utf8'));
  const { spec, report } = convertMap({ design, map, mapping: json('scenes', 'mapping', 'map-mapping.json'), manifest, vfxManifest: json('out', 'vfx-manifest.json'), id: 'c1-l2-full' });
  assert.deepEqual(report.unmapped, []);
  const angled = spec.placements.filter((p) => p.scale);
  assert.ok(angled.some((p) => p.asset === 'wall.glass'), 'diagonal glass');
  assert.ok(angled.filter((p) => p.id.startsWith('arc_')).length >= 12, 'two arcs of 6 chords');
  assert.ok(report.adjusted.some((x) => /lamp moved/.test(x.note)), 'lamps on wall tiles move off the wall');
});
