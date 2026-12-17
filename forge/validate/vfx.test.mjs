// VFX kind: specs, manifest and out/vfx/*.glb, read back with the independent reader.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { readGlb } from './glb-read.mjs';
import { check } from '../engine/schema-check.mjs';
import { checkVfx, buildVfx } from '../engine/vfx.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const json = (...p) => JSON.parse(readFileSync(join(ROOT, ...p), 'utf8'));
const EPS = 0.001;
const specs = readdirSync(join(ROOT, 'vfx')).filter((f) => f.endsWith('.json')).sort().map((f) => ({ file: f, spec: json('vfx', f) }));
const manifest = json('out', 'vfx-manifest.json');
const byId = new Map(manifest.effects.map((e) => [e.id, e]));

// Own TRS walk (not the engine's) so a transform bug in the builder can't validate itself.
function quatRotate([x, y, z, w], [vx, vy, vz]) {
  const ix = w * vx + y * vz - z * vy, iy = w * vy + z * vx - x * vz, iz = w * vz + x * vy - y * vx, iw = -x * vx - y * vy - z * vz;
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
}
function restBounds(g, accessor) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const walk = (ni, chain) => {
    const n = g.nodes[ni];
    const next = [n, ...chain];
    if (n.mesh !== undefined) {
      for (const prim of g.meshes[n.mesh].primitives) {
        const p = accessor(prim.attributes.POSITION).data;
        for (let i = 0; i < p.length; i += 3) {
          let q = [p[i], p[i + 1], p[i + 2]];
          for (const t of next) {
            const s = t.scale ?? [1, 1, 1];
            q = quatRotate(t.rotation ?? [0, 0, 0, 1], [q[0] * s[0], q[1] * s[1], q[2] * s[2]]).map((v, k) => v + (t.translation?.[k] ?? 0));
          }
          for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], q[k]); max[k] = Math.max(max[k], q[k]); }
        }
      }
    }
    for (const c of n.children ?? []) walk(c, next);
  };
  walk(g.scenes[g.scene].nodes[0], []);
  return { min, max };
}

test('vfx specs and the vfx manifest match their schemas and rules', () => {
  for (const { file, spec } of specs) {
    assert.deepEqual(checkVfx(spec), [], file);
    assert.equal(spec.id, file.replace(/\.json$/, ''));
    assert.ok(byId.has(spec.id), `${spec.id} missing from out/vfx-manifest.json (run: node engine/vfx-cli.mjs)`);
  }
  assert.deepEqual(check(json('schema', 'vfx-manifest.schema.json'), manifest), []);
  assert.equal(manifest.effects.length, specs.length, 'manifest lists effects with no spec');
});

test('vfx rules reject bad params', () => {
  const base = specs.find((s) => s.spec.id === 'burst.takedown').spec;
  const bad = (mut, pattern) => {
    const s = structuredClone(base);
    mut(s);
    const errors = checkVfx(s);
    assert.ok(errors.some((e) => pattern.test(e)), `expected ${pattern}, got ${JSON.stringify(errors)}`);
  };
  bad((s) => { s.materials.dust.opacity = 1.5; }, /must be <= 1/);
  bad((s) => { s.runtime.curves[0].keys.push([0.9, 0]); }, /outside 0\.\.0\.6/);
  bad((s) => { s.runtime.curves[0].keys = [[0, 1], [0.6, 2]]; }, /opacity value 2/);
  bad((s) => { s.animations[0].tracks[1].keys[0][1] = [0, 0, 0]; }, /singular/);
  bad((s) => { s.layers[0].material = 'nope'; }, /unknown material/);
  bad((s) => { s.runtime.particles[0].count = 100; }, /must be <= 64/);
  bad((s) => { s.runtime.particles[0].lifetime = [0.8, 0.2]; }, /lifetime/);
  bad((s) => { s.size.w = 500; }, /must be <= 30/);
  bad((s) => { s.animations[0].tracks[0].keys = [[0, [0, 0, 0]], [0.3, [0, 0, 1]], [0.2, [0, 0, 2]]]; }, /strictly increase/);
  bad((s) => { s.runtime.playGltfAnimation = 'missing'; }, /no animation/);
});

for (const { spec } of specs) {
  test(`${spec.id}: glb reads back and matches its spec`, () => {
    const entry = byId.get(spec.id);
    const bytes = readFileSync(join(ROOT, 'out', entry.file));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256, 'manifest hash is stale');
    const { json: g, accessor } = readGlb(bytes);
    assert.equal(g.asset.version, '2.0');
    assert.equal(g.extensionsUsed, undefined, 'core glTF only: no extensions');
    assert.equal(g.extensionsRequired, undefined);

    // Materials: emissive-driven, blend mode agrees with opacity and vertex alpha.
    const alphaMats = new Set();
    for (const m of g.meshes) for (const p of m.primitives) if (p.attributes.COLOR_0 !== undefined) alphaMats.add(p.material);
    g.materials.forEach((mat, i) => {
      const s = spec.materials[mat.name];
      assert.ok(s, `material ${mat.name} not declared in the spec`);
      const a = mat.pbrMetallicRoughness.baseColorFactor[3];
      assert.ok(Math.abs(a - (s.opacity ?? 1)) < 1e-6, `${mat.name}: alpha ${a} != opacity`);
      const wantBlend = a < 1 || alphaMats.has(i);
      assert.equal(mat.alphaMode ?? 'OPAQUE', wantBlend ? 'BLEND' : 'OPAQUE', `${mat.name}: alphaMode`);
      assert.ok(mat.emissiveFactor.every((c) => c >= 0 && c <= 1), `${mat.name}: emissiveFactor outside 0..1`);
      assert.ok(Math.max(...mat.emissiveFactor) > 0.01, `${mat.name}: an effect material must glow`);
      assert.equal(mat.doubleSided, s.doubleSided ?? true);
    });

    // Geometry: triangles only, unit normals, winding agrees with normals, vertex alpha in range.
    const meshTris = g.meshes.map((m) => m.primitives.reduce((n, p) => {
      assert.equal(p.mode ?? 4, 4);
      const pos = accessor(p.attributes.POSITION), nrm = accessor(p.attributes.NORMAL).data, idx = accessor(p.indices).data;
      const P = pos.data;
      for (let i = 0; i < nrm.length; i += 3) assert.ok(Math.abs(Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) - 1) < 1e-3, 'normals must be unit length');
      for (let t = 0; t < idx.length; t += 3) {
        const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
        const e1 = [0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k]), e2 = [0, 1, 2].map((k) => P[c * 3 + k] - P[a * 3 + k]);
        const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const nsum = [0, 1, 2].map((k) => nrm[a * 3 + k] + nrm[b * 3 + k] + nrm[c * 3 + k]);
        assert.ok(cr[0] * nsum[0] + cr[1] * nsum[1] + cr[2] * nsum[2] > 0, `${m.name}: triangle ${t / 3} wound against its normals`);
      }
      if (p.attributes.COLOR_0 !== undefined) {
        const c = accessor(p.attributes.COLOR_0);
        assert.equal(c.meta.type, 'VEC4');
        for (let i = 3; i < c.data.length; i += 4) assert.ok(c.data[i] >= 0 && c.data[i] <= 1, 'vertex alpha outside 0..1');
      }
      return n + idx.length / 3;
    }, 0));
    const triangles = g.nodes.reduce((n, node) => n + (node.mesh !== undefined ? meshTris[node.mesh] : 0), 0);
    assert.equal(triangles, entry.triangles, 'manifest triangle count is wrong');
    assert.ok(triangles <= spec.budget.triangles, `${triangles} triangles over budget ${spec.budget.triangles}`);

    // Size in metres: rest pose fits the declared box (catches centimetre or tile-unit specs).
    const b = restBounds(g, accessor);
    const s = spec.size, yMin = s.yMin ?? 0, zMin = s.zMin ?? -s.d / 2;
    assert.ok(b.min[0] >= -s.w / 2 - EPS && b.max[0] <= s.w / 2 + EPS, `x ${b.min[0]}..${b.max[0]} outside w ${s.w}`);
    assert.ok(b.min[1] >= yMin - EPS && b.max[1] <= yMin + s.h + EPS, `y ${b.min[1]}..${b.max[1]} outside ${yMin}..${yMin + s.h}`);
    assert.ok(b.min[2] >= zMin - EPS && b.max[2] <= zMin + s.d + EPS, `z ${b.min[2]}..${b.max[2]} outside ${zMin}..${zMin + s.d}`);
    // The box must be tight too, or engines cull and place by a lie.
    assert.ok(b.max[0] - b.min[0] >= 0.7 * s.w && b.max[2] - b.min[2] >= 0.7 * s.d, 'size box is much larger than the effect');
    b.min.forEach((v, k) => assert.ok(Math.abs(v - entry.bounds.min[k]) < EPS && Math.abs(b.max[k] - entry.bounds.max[k]) < EPS, 'manifest bounds are wrong'));
    for (const k of [0, 1, 2]) assert.ok(entry.boundsAnimated.min[k] <= entry.bounds.min[k] + EPS && entry.boundsAnimated.max[k] >= entry.bounds.max[k] - EPS);
    if (spec.category === 'decal') assert.ok(b.min[1] >= -EPS, 'floor decals must not sink under the floor');

    // Animations: valid samplers within the spec's duration, unit quaternions, no zero scale.
    assert.equal((g.animations ?? []).length, (spec.animations ?? []).length);
    for (const [ai, a] of (g.animations ?? []).entries()) {
      const sa = spec.animations[ai];
      assert.equal(a.name, sa.name);
      for (const ch of a.channels) {
        assert.ok(g.nodes[ch.target.node], 'channel targets a missing node');
        const smp = a.samplers[ch.sampler];
        const input = accessor(smp.input), output = accessor(smp.output);
        assert.ok(input.meta.min && input.meta.max, 'sampler input needs min and max (glTF rule)');
        assert.ok(input.meta.max[0] <= sa.duration + 1e-6, 'keys run past the animation duration');
        for (let i = 1; i < input.data.length; i++) assert.ok(input.data[i] > input.data[i - 1], 'key times must increase');
        const w = ch.target.path === 'rotation' ? 4 : 3;
        assert.equal(output.data.length, input.data.length * w, 'output count does not match input');
        for (let i = 0; i < output.data.length; i += w) {
          const v = [...output.data.slice(i, i + w)];
          if (w === 4) assert.ok(Math.abs(Math.hypot(...v) - 1) < 1e-4, 'rotation key is not a unit quaternion');
          if (ch.target.path === 'scale') assert.ok(v.every((x) => x > 0), 'zero or negative scale key');
        }
      }
    }
  });

  test(`${spec.id}: build is deterministic and out/vfx is current`, () => {
    const a = buildVfx(spec).glb, b = buildVfx(structuredClone(spec)).glb;
    assert.ok(Buffer.from(a).equals(Buffer.from(b)), 'two builds of the same spec differ');
    const path = join(ROOT, 'out', 'vfx', `${spec.id}.glb`);
    assert.ok(existsSync(path) && Buffer.from(a).equals(readFileSync(path)), 'out/vfx is stale: run node engine/vfx-cli.mjs');
  });
}
