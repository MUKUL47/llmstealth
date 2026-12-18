// Run: node --test validate/   (Node built-ins only)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { readGlb } from './glb-read.mjs';
import { check } from '../engine/schema-check.mjs';
import { buildAsset, loadPalette, loadStyle } from '../engine/build.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const json = (...p) => JSON.parse(readFileSync(join(ROOT, ...p), 'utf8'));
const listJson = (dir) => readdirSync(join(ROOT, dir)).filter((f) => f.endsWith('.json')).sort();

const EPS = 0.001;
const specs = listJson('specs').map((f) => ({ file: f, spec: json('specs', f) })).filter((s) => !('retired' in s.spec));
const manifest = json('out', 'manifest.json');
const byId = new Map(manifest.assets.map((a) => [a.id, a]));


// Every mesh primitive with its node's world matrix (column-major), walking from the scene root.
function trsMatrix(n) {
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1];
  const t = n.translation ?? [0, 0, 0];
  const [a, b, c] = n.scale ?? [1, 1, 1];
  return [a * (1 - 2 * (y * y + z * z)), a * 2 * (x * y + z * w), a * 2 * (x * z - y * w), 0,
    b * 2 * (x * y - z * w), b * (1 - 2 * (x * x + z * z)), b * 2 * (y * z + x * w), 0,
    c * 2 * (x * z + y * w), c * 2 * (y * z - x * w), c * (1 - 2 * (x * x + y * y)), 0, t[0], t[1], t[2], 1];
}
function mul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
function meshPrims(g) {
  const out = [];
  const walk = (i, parent) => {
    const n = g.nodes[i];
    const m = mul(parent, trsMatrix(n));
    if (n.mesh !== undefined) for (const prim of g.meshes[n.mesh].primitives) out.push({ prim, m });
    for (const c of n.children ?? []) walk(c, m);
  };
  walk(g.scenes[g.scene].nodes[0], trsMatrix({}));
  return out;
}
function worldPoints(p, m) {
  const o = new Float64Array(p.length);
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) o[i + k] = m[k] * p[i] + m[4 + k] * p[i + 1] + m[8 + k] * p[i + 2] + m[12 + k];
  return o;
}

function schemaErrors(name, value) {
  return check(json('schema', `${name}.schema.json`), value);
}

test('specs, palettes, styles and manifest match their schemas', () => {
  for (const { file, spec } of specs) assert.deepEqual(schemaErrors('spec', spec), [], file);
  for (const f of listJson('palettes')) assert.deepEqual(schemaErrors('palette', json('palettes', f)), [], f);
  for (const f of listJson('styles')) assert.deepEqual(schemaErrors('style', json('styles', f)), [], f);
  assert.deepEqual(schemaErrors('manifest', manifest), []);
});

test('ids are unique and match file names; every spec is built', () => {
  const ids = specs.map((s) => s.spec.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate spec ids');
  for (const { file, spec } of specs) {
    assert.equal(spec.id, file.replace(/\.json$/, ''));
    assert.ok(byId.has(spec.id), `${spec.id} missing from out/manifest.json (run: node engine/cli.mjs)`);
  }
  assert.equal(new Set(manifest.assets.map((a) => a.id)).size, manifest.assets.length, 'duplicate manifest ids');
});

for (const { spec } of specs) {
  test(`${spec.id}: glb reads back and matches its spec`, () => {
    const entry = byId.get(spec.id);
    const path = join(ROOT, 'out', entry.file);
    assert.ok(existsSync(path), `${entry.file} missing`);
    const bytes = readFileSync(path);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256, 'manifest hash is stale');

    const { json: g, accessor } = readGlb(bytes);
    assert.equal(g.asset.version, '2.0');
    assert.equal(g.extensionsUsed, undefined, 'core glTF only: no extensions');
    assert.equal(g.extensionsRequired, undefined);

    const palette = json('palettes', `${spec.palette}.json`);
    const root = g.nodes[g.scenes[g.scene].nodes[0]];
    assert.equal(root.matrix, undefined, 'root node must not carry a transform');
    assert.equal(root.translation ?? undefined, undefined);

    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    let triangles = 0;
    for (const { prim, m } of meshPrims(g)) {
      assert.equal(prim.mode ?? 4, 4, 'triangles only');
      const mat = g.materials[prim.material];
      assert.ok(palette.slots[mat.extras?.forge?.slot], `material ${mat.name} does not name a palette slot in extras.forge.slot`);
      assert.ok(!/[.:@/"%]/.test(mat.name), `material name ${mat.name} has characters engines rename`);
      const pos = accessor(prim.attributes.POSITION);
      const nrm = accessor(prim.attributes.NORMAL).data;
      const idx = accessor(prim.indices).data;
      const p = pos.data;
      const w = worldPoints(p, m);
      const pmin = [Infinity, Infinity, Infinity], pmax = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < p.length; i += 3) {
        for (let k = 0; k < 3; k++) {
          pmin[k] = Math.min(pmin[k], p[i + k]);
          pmax[k] = Math.max(pmax[k], p[i + k]);
        }
        assert.ok(Math.abs(Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) - 1) < 1e-3, 'normals must be unit length');
      }
      assert.deepEqual(pos.meta.min, pmin, 'POSITION min is wrong');
      assert.deepEqual(pos.meta.max, pmax, 'POSITION max is wrong');
      for (let i = 0; i < w.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], w[i + k]); max[k] = Math.max(max[k], w[i + k]); }

      assert.equal(idx.length % 3, 0);
      const vcount = p.length / 3;
      for (let t = 0; t < idx.length; t += 3) {
        const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
        assert.ok(a < vcount && b < vcount && c < vcount, 'index out of range');
        // Winding must agree with the stored normal, or engines that cull back faces drop the triangle.
        const e1 = [p[b * 3] - p[a * 3], p[b * 3 + 1] - p[a * 3 + 1], p[b * 3 + 2] - p[a * 3 + 2]];
        const e2 = [p[c * 3] - p[a * 3], p[c * 3 + 1] - p[a * 3 + 1], p[c * 3 + 2] - p[a * 3 + 2]];
        const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        assert.ok(cr[0] * nrm[a * 3] + cr[1] * nrm[a * 3 + 1] + cr[2] * nrm[a * 3 + 2] > 0, `${mat.name}: triangle ${t / 3} wound against its normal`);
      }
      triangles += idx.length / 3;
    }

    const fp = spec.footprint;
    // Scale sanity: catches specs authored in centimetres or tiles of another size.
    for (const k of ['w', 'd', 'h']) assert.ok(fp[k] >= 0.02 && fp[k] <= 50, `footprint ${k}=${fp[k]} m is not a plausible prop size`);
    // Floor kit lies under the walkable surface (conventions.floorTop = 0, art round 2 A2-1).
    if ((spec.tags ?? []).includes('floor')) {
      assert.ok(min[1] >= -fp.h - EPS && max[1] <= 0.005 + EPS, `floor kit spans y ${min[1]}..${max[1]}; its top must be y = 0`);
    } else {
      assert.ok(min[1] >= -EPS, `mesh dips ${min[1]} m below the floor`);
      assert.ok(max[1] <= fp.h + EPS, `height ${max[1]} exceeds footprint h ${fp.h}`);
    }
    assert.ok(min[0] >= -fp.w / 2 - EPS && max[0] <= fp.w / 2 + EPS, `x ${min[0]}..${max[0]} outside footprint w ${fp.w}`);
    assert.ok(min[2] >= -fp.d / 2 - EPS && max[2] <= fp.d / 2 + EPS, `z ${min[2]}..${max[2]} outside footprint d ${fp.d}`);
    const fill = fp.fill ?? 0.7;
    assert.ok(max[0] - min[0] >= fill * fp.w, `width ${max[0] - min[0]} fills under ${fill} of ${fp.w}`);
    assert.ok(max[2] - min[2] >= fill * fp.d, `depth ${max[2] - min[2]} fills under ${fill} of ${fp.d}`);
    // A floor decal (loop 2 floor marks) is one flat layer: it has no height to fill.
    if (!(spec.tags ?? []).includes('decal')) assert.ok(max[1] - min[1] >= fill * fp.h, `height ${max[1] - min[1]} fills under ${fill} of ${fp.h}`);

    assert.equal(triangles, entry.triangles, 'manifest triangle count is wrong');
    assert.ok(triangles <= spec.budget.triangles, `${triangles} triangles over budget ${spec.budget.triangles}`);

    const sockets = new Map(g.nodes.filter((n) => n.extras?.forge?.socket).map((n) => [n.extras.forge.socket, n]));
    for (const s of spec.sockets ?? []) {
      const node = sockets.get(s.name);
      assert.ok(node, `socket ${s.name} missing from the glb`);
      assert.ok(root.children.includes(g.nodes.indexOf(node)), `socket ${s.name} is not a child of the asset node`);
      node.translation.forEach((v, k) => assert.ok(Math.abs(v - s.at[k]) < 1e-4, `socket ${s.name} moved`));
      const q = node.rotation;
      assert.ok(Math.abs(Math.hypot(...q) - 1) < 1e-4, `socket ${s.name} rotation is not a unit quaternion`);
      assert.ok(Math.abs(s.at[0]) <= fp.w / 2 + 1 && Math.abs(s.at[2]) <= fp.d / 2 + 1 && s.at[1] >= -EPS, `socket ${s.name} is far outside the asset`);
    }
    assert.equal(sockets.size, (spec.sockets ?? []).length, 'glb has sockets the spec does not declare');
  });

  test(`${spec.id}: build is deterministic and out/ is current`, () => {
    const palette = loadPalette(spec.palette);
    const style = loadStyle(spec.style ?? 'lowpoly-flat');
    const a = buildAsset(spec, palette, style).glb;
    const b = buildAsset(structuredClone(spec), palette, style).glb;
    assert.ok(Buffer.from(a).equals(Buffer.from(b)), 'two builds of the same spec differ');
    assert.ok(Buffer.from(a).equals(readFileSync(join(ROOT, 'out', `${spec.id}.glb`))), 'out/ is stale: run node engine/cli.mjs');
  });
}

test('every spec has a class whose style budget covers it', () => {
  for (const { spec } of specs) {
    assert.ok(spec.class, `${spec.id}: no class`);
    const style = json('styles', `${spec.style ?? 'lowpoly-flat'}.json`);
    const cap = style.budgets?.[spec.class];
    assert.ok(cap, `${spec.id}: style ${style.name} has no budget for class ${spec.class}`);
    assert.ok(spec.budget.triangles <= cap, `${spec.id}: budget ${spec.budget.triangles} over the ${spec.class} cap ${cap}`);
  }
});

// A state variant must drop in where its base stands: same origin convention, same sockets, a different state name.
test('state variants match their base asset', () => {
  const byIdSpec = new Map(specs.map((s) => [s.spec.id, s.spec]));
  for (const { spec } of specs) {
    if (!spec.variantOf) continue;
    const base = byIdSpec.get(spec.variantOf);
    assert.ok(base, `${spec.id}: variantOf ${spec.variantOf} does not exist`);
    assert.equal(base.variantOf, undefined, `${spec.id}: base ${base.id} is itself a variant`);
    assert.ok(spec.state && base.state && spec.state !== base.state, `${spec.id}: needs a state name different from the base's`);
    assert.deepEqual(spec.sockets ?? [], base.sockets ?? [], `${spec.id}: sockets differ from ${base.id}`);
    assert.equal(spec.class, base.class);
    assert.ok(spec.id.startsWith(`${base.id}.`), `${spec.id}: id should be <base>.<state>`);
  }
});

test('pivot nodes and state tables are consistent', () => {
  for (const { spec } of specs) {
    const entry = byId.get(spec.id);
    const { json: g } = readGlb(readFileSync(join(ROOT, 'out', entry.file)));
    const pivots = g.nodes.filter((n) => n.extras?.forge?.pivot);
    assert.deepEqual(pivots.map((n) => n.extras.forge.pivot).sort(), (entry.nodes ?? []).map((n) => n.name).sort(), `${spec.id}: manifest nodes differ from the glb`);
    for (const n of g.nodes) assert.ok(!/[.:@/"%]/.test(n.name), `${spec.id}: node name ${n.name} has characters engines rename`);
    if (spec.states) {
      assert.ok(spec.state && spec.states[spec.state], `${spec.id}: default state must be one of states`);
      for (const pose of Object.values(entry.states)) {
        assert.deepEqual(Object.keys(pose).sort(), pivots.map((n) => n.extras.forge.pivot).sort(), `${spec.id}: a state must place every pivot`);
        for (const t of Object.values(pose)) assert.ok(Math.abs(Math.hypot(...t.rotation) - 1) < 1e-4);
      }
      // The default state is the pose written in the file, so a game that ignores states still shows it.
      for (const n of pivots) {
        const d = entry.states[spec.state][n.extras.forge.pivot];
        d.translation.forEach((v, k) => assert.ok(Math.abs(v - (n.translation ?? [0, 0, 0])[k]) < 1e-4, `${spec.id}: ${n.name} rest != default state`));
        d.rotation.forEach((v, k) => assert.ok(Math.abs(v - (n.rotation ?? [0, 0, 0, 1])[k]) < 1e-4, `${spec.id}: ${n.name} rest != default state`));
      }
    }
  }
});
