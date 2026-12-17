// Every shipped .glb (props, characters, vfx) passes validate/gltf-validate.mjs: no errors, no warnings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { validateGlb, format } from './gltf-validate.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const json = (...p) => (existsSync(join(ROOT, ...p)) ? JSON.parse(readFileSync(join(ROOT, ...p), 'utf8')) : null);
const manifest = json('out', 'manifest.json') ?? {};
const vfx = json('out', 'vfx-manifest.json') ?? {};
const entries = [...(manifest.assets ?? []), ...(manifest.characters ?? []), ...(manifest.animationLibraries ?? []), ...(vfx.effects ?? [])];

// Outputs not yet migrated to a rule; each line names its owner. Remove a line once its files pass.
const PENDING = [];

for (const e of entries) {
  test(`${e.file}: valid glTF`, () => {
    const palette = e.palette ? json('palettes', `${e.palette}.json`) : null;
    const r = validateGlb(readFileSync(join(ROOT, 'out', e.file)), { label: e.file, palette });
    const keep = (x) => !PENDING.some((p) => p.files.test(e.file) && p.code === x.code);
    const left = { ...r, errors: r.errors.filter(keep), warnings: r.warnings.filter(keep) };
    assert.equal(left.errors.length + left.warnings.length, 0, format(left));
  });
}

test('the validator catches what it claims to', () => {
  const box = readFileSync(join(ROOT, 'out', manifest.assets[0].file));
  // Corrupt a copy's JSON: a dotted node name, a non-unit rotation, a plain extras.pivot and an implicit metallic factor.
  const len = box.readUInt32LE(12);
  const g = JSON.parse(box.subarray(20, 20 + len).toString('utf8'));
  g.nodes[0].name = 'bad.name';
  g.nodes.push({ name: 'twist', rotation: [0, 0, 0, 2], extras: { pivot: 'leaf' } });
  g.nodes[0].children = [...(g.nodes[0].children ?? []), g.nodes.length - 1];
  delete g.materials[0].pbrMetallicRoughness.metallicFactor;
  let text = Buffer.from(JSON.stringify(g));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const rest = box.subarray(20 + len);
  const out = Buffer.concat([box.subarray(0, 20), text, rest]);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(text.length, 12);
  const codes = validateGlb(out).errors.map((x) => x.code);
  for (const c of ['FORGE_NAME_UNSAFE', 'ROTATION_NON_UNIT', 'FORGE_METALLIC_IMPLICIT', 'FORGE_EXTRAS_RESERVED', 'FORGE_EXTRAS_NAMESPACE']) assert.ok(codes.includes(c), `${c} not reported: ${codes}`);
});

// Round-4 tech T4-4: loaders own plain extras keys, so every forge value sits under extras.forge in every shipped
// file, scenes and static sets included. Checked here without the validator, which shares the rule.
test('no forge extras outside extras.forge in any shipped glb', () => {
  const scenes = json('out', 'scenes', 'scenes.json')?.scenes ?? [];
  const files = [...entries.map((e) => e.file), ...scenes.flatMap((s) => [s.file, ...(s.set ? [s.set.file] : [])])];
  const stray = [];
  for (const f of files) {
    const b = readFileSync(join(ROOT, 'out', f));
    const g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
    for (const k of ['scenes', 'nodes', 'meshes', 'materials', 'animations', 'skins', 'cameras']) (g[k] ?? []).forEach((o, i) => {
      for (const x of Object.keys(o.extras ?? {})) if (x !== 'forge' && !(k === 'meshes' && x === 'targetNames')) stray.push(`${f} ${k}[${i}].extras.${x}`);
    });
    for (const l of g.extensions?.KHR_lights_punctual?.lights ?? []) for (const x of Object.keys(l.extras ?? {})) if (x !== 'forge') stray.push(`${f} light ${l.name}.extras.${x}`);
  }
  assert.deepEqual(stray.slice(0, 20), [], `${stray.length} plain extras keys`);
});

test('the validator catches a shifted bind pose and an unresolved texture', () => {
  const skinned = (manifest.characters ?? [])[0];
  if (!skinned) return;
  const b = readFileSync(join(ROOT, 'out', skinned.file));
  const len = b.readUInt32LE(12);
  const g = JSON.parse(b.subarray(20, 20 + len).toString('utf8'));
  const a = g.accessors[g.skins[0].inverseBindMatrices], v = g.bufferViews[a.bufferView];
  const shifted = Buffer.from(b);
  const at = 20 + len + 8 + (v.byteOffset ?? 0) + (a.byteOffset ?? 0) + 48; // first matrix, translation x
  shifted.writeFloatLE(shifted.readFloatLE(at) + 0.3, at);
  assert.ok(validateGlb(shifted).errors.some((x) => x.code === 'FORGE_IBM_NOT_REST'), 'IBM shifted 0.3 m not reported');
  g.materials[0].pbrMetallicRoughness.baseColorTexture = { index: 0 };
  let text = Buffer.from(JSON.stringify(g));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const out = Buffer.concat([b.subarray(0, 20), text, b.subarray(20 + len)]);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(text.length, 12);
  assert.ok(validateGlb(out).errors.some((x) => x.code === 'UNRESOLVED_REFERENCE'), 'texture with no textures array not reported');
});
