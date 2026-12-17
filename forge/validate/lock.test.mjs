// out/ and its inputs must match forge.lock.json. After an intended change: node engine/cli.mjs --accept
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lockDrift, readLock, buildGraph } from '../engine/lock.mjs';

test('out/ and its inputs match forge.lock.json', () => {
  const drift = lockDrift();
  assert.deepEqual(drift, [], `${drift.join('\n')}\nIf the change is intended, rebuild what it names, then run: node engine/cli.mjs --accept`);
});

test('the lock records the tools that made the files', () => {
  const lock = readLock();
  assert.ok(lock?.tools?.forge && lock.tools.node, 'forge and node versions recorded');
  assert.ok('blender' in lock.tools, 'blender version recorded (null when not installed)');
});

// What the critic could change without any test noticing (T2-3) must now be pinned.
test('the lock pins manifests, sidecars, credits, both libraries and the inputs of Blender outputs', () => {
  const lock = readLock();
  const files = Object.keys(lock.files), inputs = Object.keys(lock.inputs);
  for (const f of ['manifest.json', 'vfx-manifest.json', 'CREDITS.md', 'door.basic.physics.json', 'anim/humanoid-v2.glb', 'anim/humanoid-v2.imported.glb']) {
    assert.ok(files.includes(f), `${f} not pinned`);
  }
  for (const f of ['clips/walk.json', 'clips-imported/index.json', 'backends/blender/build_character.py', 'tools/retarget.py', 'rigs/humanoid-v2.json', 'specs/door.basic.json']) {
    assert.ok(inputs.includes(f), `input ${f} not pinned`);
  }
  assert.ok(inputs.some((f) => f.startsWith('sources/cmu-mocap/bvh/')), 'mocap source takes not pinned');
  assert.ok(inputs.some((f) => f.startsWith('sources/quaternius-chars/') && f.endsWith('.bin')), 'base body buffers not pinned');
  const graph = buildGraph();
  for (const f of Object.keys(lock.actions)) assert.ok(graph[f], `action for ${f} has no inputs`);
  assert.ok(graph['anim/humanoid-v2.glb'].includes('clips/walk.json'), 'a clip edit must name the library it feeds');
});
