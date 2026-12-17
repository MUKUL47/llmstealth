// Consumer contract (TI2-1): every shipped .glb goes through a standard glTF loader, Three.js r187's
// GLTFLoader (vendored in validate/vendor/, MIT), and the scene it builds must reach every triangle the
// manifest counts, in every node: pivots, cut-away `_upper` nodes and sockets included. A loader that reads
// only the root node's mesh loses geometry on these files; the diagnostics list how much.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { Box3, Matrix4, Quaternion, Vector3 } from '../viewer/vendor/three.module.js';

const ROOT = new URL('..', import.meta.url).pathname;
const json = (...p) => (existsSync(join(ROOT, ...p)) ? JSON.parse(readFileSync(join(ROOT, ...p), 'utf8')) : null);
const manifest = json('out', 'manifest.json') ?? {};
const vfx = json('out', 'vfx-manifest.json') ?? {};

function load(file) {
  const b = readFileSync(join(ROOT, 'out', file));
  const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  return new Promise((resolve, reject) => new GLTFLoader().parse(ab, '', resolve, reject));
}
const fileJson = (file) => {
  const b = readFileSync(join(ROOT, 'out', file));
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
};

function sceneTriangles(scene) {
  let tris = 0;
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });
  return tris;
}

// Triangles a loader that reads only scenes[0].nodes[0].mesh would see (the game's iso loader today).
function rootOnlyTriangles(g) {
  const root = g.nodes[g.scenes[g.scene ?? 0].nodes[0]];
  if (root.mesh === undefined) return 0;
  return g.meshes[root.mesh].primitives.reduce((n, p) => n + (p.indices !== undefined ? g.accessors[p.indices].count : g.accessors[p.attributes.POSITION].count) / 3, 0);
}

// The forge's own world matrix for every glTF node, straight from the file's TRS (or matrix).
function fileWorldMatrices(g) {
  const out = new Map();
  const visit = (i, parent) => {
    const n = g.nodes[i];
    const local = n.matrix ? new Matrix4().fromArray(n.matrix)
      : new Matrix4().compose(new Vector3(...(n.translation ?? [0, 0, 0])), new Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new Vector3(...(n.scale ?? [1, 1, 1])));
    const world = parent ? parent.clone().multiply(local) : local;
    out.set(i, world);
    for (const c of n.children ?? []) visit(c, world);
  };
  for (const i of g.scenes[g.scene ?? 0].nodes) visit(i, null);
  return out;
}

// A loader that misreads a node (Three r187 took extras.pivot for its own pivot vector) shows up as a
// non-finite or shifted world matrix, which a triangle count cannot see.
function checkTransforms(gltf, g, label) {
  gltf.scene.updateMatrixWorld(true);
  const want = fileWorldMatrices(g);
  let compared = 0;
  gltf.scene.traverse((o) => {
    assert.ok(o.matrixWorld.elements.every(Number.isFinite), `${label}: node "${o.name}" has a non-finite world matrix`);
    if (o.isMesh && !o.isSkinnedMesh) {
      o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
      assert.ok([...b.min.toArray(), ...b.max.toArray()].every(Number.isFinite), `${label}: mesh "${o.name}" has non-finite bounds`);
    }
    const idx = gltf.parser.associations.get(o)?.nodes;
    if (idx === undefined || !want.has(idx)) return;
    const a = o.matrixWorld.elements, e = want.get(idx).elements;
    for (let k = 0; k < 16; k++) assert.ok(Math.abs(a[k] - e[k]) < 1e-5, `${label}: node "${g.nodes[idx].name}" world matrix differs from the file's TRS (element ${k}: ${a[k]} vs ${e[k]})`);
    compared++;
  });
  assert.equal(compared, want.size, `${label}: ${want.size - compared} glTF nodes have no loaded object to compare`);
}

// Rest-pose bounds of every mesh in world space; must equal the manifest's bounds.
function worldBounds(scene) {
  const box = new Box3();
  scene.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } });
  return box;
}

const lossy = [];
const meshEntries = [
  ...(manifest.assets ?? []).map((e) => ({ ...e, kind: 'asset' })),
  ...(manifest.characters ?? []).map((e) => ({ ...e, kind: 'character' })),
  ...(vfx.effects ?? []).map((e) => ({ ...e, kind: 'vfx' })),
];

for (const e of meshEntries) {
  test(`consumer: ${e.file} loads through GLTFLoader with every triangle and node`, async () => {
    const gltf = await load(e.file);
    const g = fileJson(e.file);
    assert.equal(sceneTriangles(gltf.scene), e.triangles, 'triangles reached through the scene graph differ from the manifest');
    // Every named node arrives (Three keeps glTF names, sanitised only for characters it does not allow).
    const names = new Set();
    gltf.scene.traverse((o) => names.add(o.name));
    for (const n of g.nodes) if (n.name) assert.ok(names.has(n.name), `node "${n.name}" missing from the loaded scene`);
    for (const s of e.sockets ?? []) assert.ok(gltf.scene.getObjectByName(s.node ?? `socket_${s.name}`), `socket ${s.name} not found by name`);
    for (const n of e.cut?.nodes ?? []) assert.ok(gltf.scene.getObjectByName(n), `cut node ${n} not found by name`);
    if (e.kind === 'character') {
      let skinned = 0;
      gltf.scene.traverse((o) => { if (o.isSkinnedMesh) { skinned++; assert.equal(o.skeleton.bones.length, e.bones.length, 'skeleton bones'); } });
      assert.ok(skinned > 0, 'no skinned mesh');
    }
    checkTransforms(gltf, g, e.id);
    if (e.kind === 'asset') {
      const b = worldBounds(gltf.scene);
      for (let k = 0; k < 3; k++) {
        assert.ok(Math.abs(b.min.getComponent(k) - e.bounds.min[k]) < 1e-4 && Math.abs(b.max.getComponent(k) - e.bounds.max[k]) < 1e-4,
          `bounds through GLTFLoader ${b.min.toArray()}..${b.max.toArray()} differ from the manifest ${e.bounds.min}..${e.bounds.max}`);
      }
      for (const n of e.nodes ?? []) {
        const o = gltf.scene.getObjectByName(n.name);
        assert.ok(o.position.toArray().every((v, k) => Math.abs(v - n.translation[k]) < 1e-5), `pivot ${n.name}: loaded position ${o.position.toArray()} differs from the manifest ${n.translation}`);
      }
    }
    const rootOnly = rootOnlyTriangles(g);
    if (rootOnly < e.triangles) lossy.push(`${e.id} ${Math.round((1 - rootOnly / e.triangles) * 100)}%`);
  });
}

for (const l of manifest.animationLibraries ?? []) {
  test(`consumer: ${l.file} loads through GLTFLoader with every clip and joint`, async () => {
    const gltf = await load(l.file);
    assert.deepEqual(gltf.animations.map((a) => a.name).sort(), l.clips.map((c) => c.name).sort());
    for (const b of l.bones) assert.ok(gltf.scene.getObjectByName(b), `joint ${b} missing`);
    for (const a of gltf.animations) {
      const c = l.clips.find((x) => x.name === a.name);
      assert.ok(Math.abs(a.duration - c.duration) < 1e-3, `${a.name}: duration ${a.duration}, manifest ${c.duration}`);
    }
  });
}

const scenes = json('out', 'scenes', 'scenes.json');
for (const sc of scenes?.scenes ?? []) {
  const file = sc.file;
  if (!existsSync(join(ROOT, 'out', file))) continue;
  test(`consumer: ${file} has finite transforms and bounds through GLTFLoader`, async () => {
    checkTransforms(await load(file), fileJson(file), sc.id ?? file);
  });
}

test('consumer: report what a root-mesh-only loader would lose', (t) => {
  t.diagnostic(`${lossy.length} files keep geometry outside the root node: ${lossy.join(', ')}`);
});
