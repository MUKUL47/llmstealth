// The imported clip library and the clip contract shared by every library:
// - the imported library is managed output: in the manifest, named safely, holding exactly the clips that
//   passed the plausibility gate;
// - every base clip in every library keys the same channels (T2-6), so no pose leaks between clips;
// - in-place means in place: the root spans under 1 cm, otherwise the clip says `root` and its delta (T2-7);
// - provenance and credits reach the outputs (T2-4).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { readGlb } from './glb-read.mjs';
import { creditsText, LIBRARIES } from '../engine/provenance.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const json = (...p) => JSON.parse(readFileSync(join(ROOT, ...p), 'utf8'));
const manifest = json('out', 'manifest.json');
const libs = manifest.animationLibraries ?? [];
const IN_PLACE_SPAN = 0.01;
const clipFiles = (dir) => readdirSync(join(ROOT, dir)).filter((f) => f.endsWith('.json') && f !== 'index.json').map((f) => [`${dir}/${f}`, json(dir, f)]);
const glb = (file) => readGlb(readFileSync(join(ROOT, 'out', file)));

test('imported library: listed in the manifest, safe names, exactly the clips that passed the gate', () => {
  const lib = libs.find((l) => l.imported);
  assert.ok(lib, 'no animationLibraries entry with imported: true (run node tools/retarget-library.mjs)');
  const { json: g } = glb(lib.file);
  for (const list of ['scenes', 'skins', 'nodes', 'animations']) {
    for (const x of g[list] ?? []) assert.match(x.name, /^[A-Za-z0-9_-]+$/, `${list} name "${x.name}" is not engine-safe`);
  }
  const passed = json('clips-imported', 'index.json').clips.filter((c) => !c.excluded && c.name !== 'torch_idle').map((c) => `imp_${c.name}`).sort();
  assert.deepEqual(lib.clips.map((c) => c.name).sort(), passed);
  assert.deepEqual(g.animations.map((a) => a.name).sort(), passed);
});

for (const lib of libs) {
  test(`${lib.file}: every base clip keys the same channels (all rotations, root and hips translation)`, () => {
    const { json: g } = glb(lib.file);
    const expected = [...lib.bones.map((b) => `${b}.rotation`), 'root.translation', 'hips.translation'].sort();
    for (const a of g.animations) {
      const c = lib.clips.find((x) => x.name === a.name);
      if (c.layer !== 'base') continue;
      const got = a.channels.map((ch) => `${g.nodes[ch.target.node].name}.${ch.target.path}`).sort();
      assert.deepEqual(got, expected, `${a.name}: channel set differs`);
    }
  });

  test(`${lib.file}: provenance on every clip, copyright when third-party data is inside`, () => {
    const { json: g } = glb(lib.file);
    for (const c of lib.clips) assert.ok(c.provenance?.origin, `${c.name}: no provenance`);
    const third = [...new Set(lib.clips.filter((c) => c.provenance.origin === 'third-party').map((c) => c.provenance.library))].sort();
    assert.deepEqual(lib.provenance, third);
    if (!third.length) return assert.equal(g.asset.copyright, undefined);
    for (const id of third) assert.ok(g.asset.copyright?.includes(LIBRARIES[id].name), `asset.copyright does not name ${LIBRARIES[id].name}`);
    if (third.includes('cmu-mocap')) assert.ok(g.asset.copyright.includes('NSF EIA-0196217'), 'CMU credit line missing from asset.copyright');
  });
}

for (const [file, clip] of [...clipFiles('clips'), ...clipFiles('clips-imported')]) {
  const t = clip.tracks.root?.translation;
  if (!t) continue;
  test(`${file}: rootMotion.mode matches the root's travel`, () => {
    const span = Math.max(...[1, 2, 3].map((k) => Math.max(...t.map((key) => key[k])) - Math.min(...t.map((key) => key[k]))));
    if (clip.rootMotion.mode === 'in-place') {
      assert.ok(span < IN_PLACE_SPAN, `in-place, but the root travels ${(span * 100).toFixed(1)} cm; set mode root with its delta`);
    } else {
      const delta = t[t.length - 1].slice(1).map((v, k) => v - t[0][k + 1]);
      assert.ok(clip.rootMotion.delta?.every((v, k) => Math.abs(v - delta[k]) < 1e-5), `delta ${clip.rootMotion.delta} is not ${delta}`);
    }
  });
}

test('characters on a third-party base carry provenance and asset.copyright', () => {
  for (const c of manifest.characters ?? []) {
    const spec = json('characters', `${c.id}.json`);
    const { json: g } = glb(c.file);
    const third = (c.provenance ?? []).filter((p) => p.origin === 'third-party');
    if (!spec.base) { assert.equal(g.asset.copyright, undefined, `${c.id}: forge-made, no copyright expected`); continue; }
    assert.ok(third.length, `${c.id}: base body with no third-party provenance`);
    for (const p of third) {
      assert.ok(p.spdx && p.file && p.sha256, `${c.id}: provenance needs spdx, file and sha256`);
      assert.ok(existsSync(join(ROOT, p.file)), `${c.id}: source ${p.file} missing`);
    }
    assert.ok(g.asset.copyright?.includes(LIBRARIES[third[0].library].name), `${c.id}: asset.copyright does not credit the base`);
  }
});

test('out/CREDITS.md is generated from the manifest and carries the CMU credit line', () => {
  const text = readFileSync(join(ROOT, 'out', 'CREDITS.md'), 'utf8');
  assert.equal(text, creditsText(manifest), 'stale: run node tools/stamp-provenance.mjs (or any build)');
  assert.ok(text.includes(LIBRARIES['cmu-mocap'].credit));
});

test('imported clips: slide the foot lock had to remove (diagnostic, T2-18)', (t) => {
  const warned = json('clips-imported', 'index.json').clips.filter((c) => c.gate?.warnings && !c.excluded);
  t.diagnostic(warned.map((c) => `${c.name}: ${c.gate.warnings.join('; ')}`).join(' | ') || 'none');
});
