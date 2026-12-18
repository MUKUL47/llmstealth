// Engine-level checks for the specVersion 2 features, on small inline specs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { readGlb } from './glb-read.mjs';
import { check } from '../engine/schema-check.mjs';
import { buildAsset, loadPalette, loadStyle } from '../engine/build.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const specSchema = JSON.parse(readFileSync(join(ROOT, 'schema', 'spec.schema.json'), 'utf8'));
const palette = loadPalette('llm-stealth');
const flat = loadStyle('lowpoly-flat');
const smoothStyle = loadStyle('detailed-smooth');

// Re-pinned 2026-12-17 when node and material names lost their dots (engines rename dotted names) and the
// vault and taped locker gained pivot nodes; again for the art round 1 (vault frame and cut, taped-locker
// lid cues). vehicle.van did not move with the cut engine change. Again for art round 3: extras under extras.forge,
// the chunky style and palette, two-sided vault cues, van wheels. These outputs must not move without a reason.
// Re-pinned in round 4 (tech fixes T4-12): COLOR_0 ships as normalized UNSIGNED_BYTE/SHORT VEC4.
const GOLDEN = {
  'door.vault': '3b0e3df14301c92eb029ddea6551277f16fb7696d60556c3eaf0eac565922223', // re-pinned: lighter wall.cap header (loop-1 art #6)
  'locker.taped': '103293b93f53b6e6bec1447a4dccf6ad399965b12979948bb70b8224acb0a276',
  'vehicle.van': '7e31c8a4c3fc3caf7fd32e1506da2f47d489f2cdd3509fb03ee45dfd9955d91d', // re-pinned: 5.0 x 2.1 x 2.45 m (scale fix 2026-12-18)
};

const spec = (parts, extra = {}) => ({
  specVersion: 2, id: 'test.part', palette: 'llm-stealth',
  footprint: { w: 1, d: 1, h: 1 }, budget: { triangles: 100000 }, parts, ...extra,
});

function mesh(s, style = flat) {
  const { glb, entry } = buildAsset(s, palette, style);
  const { json, accessor } = readGlb(glb);
  return json.meshes[0].primitives.map((p) => ({
    pos: accessor(p.attributes.POSITION).data,
    nrm: accessor(p.attributes.NORMAL).data,
    idx: accessor(p.indices).data,
    entry,
  }));
}

// Closed and consistently wound: every directed edge (by position) is matched by its reverse exactly once.
function assertWatertight(prims, label) {
  const edges = new Map();
  const key = (pos, i) => `${pos[i * 3]},${pos[i * 3 + 1]},${pos[i * 3 + 2]}`;
  for (const { pos, idx } of prims) {
    for (let t = 0; t < idx.length; t += 3) {
      for (let e = 0; e < 3; e++) {
        const k = `${key(pos, idx[t + e])}>${key(pos, idx[t + (e + 1) % 3])}`;
        edges.set(k, (edges.get(k) ?? 0) + 1);
      }
    }
  }
  for (const [k, n] of edges) {
    assert.equal(n, 1, `${label}: edge ${k} used ${n} times in one direction`);
    const [a, b] = k.split('>');
    assert.equal(edges.get(`${b}>${a}`), 1, `${label}: edge ${k} has no opposite (open or flipped)`);
  }
}

test('pinned low-poly assets match their hashes', () => {
  for (const [id, sha] of Object.entries(GOLDEN)) {
    const s = JSON.parse(readFileSync(join(ROOT, 'specs', `${id}.json`), 'utf8'));
    const { glb } = buildAsset(s, loadPalette(s.palette), loadStyle(s.style ?? 'lowpoly-flat'));
    assert.equal(createHash('sha256').update(glb).digest('hex'), sha, id);
  }
});

test('specVersion 1 rejects specVersion 2 features', () => {
  const v1 = (parts, extra) => ({ ...spec(parts, extra), specVersion: 1 });
  const box = { type: 'box', size: [1, 1, 1], slot: 'steel' };
  assert.deepEqual(check(specSchema, v1([box])), []);
  assert.ok(check(specSchema, v1([box], { detail: 'high' })).length);
  assert.ok(check(specSchema, v1([{ ...box, shading: 'smooth' }])).length);
  assert.ok(check(specSchema, v1([{ type: 'group', parts: [{ ...box, along: { path: [[0, 0, 0], [1, 0, 0]], count: 2 } }] }])).length);
  assert.ok(check(specSchema, v1([{ type: 'lathe', profile: [[0, 0], [1, 0], [0, 1]], slot: 'steel' }])).length);
  assert.ok(check(specSchema, v1([{ type: 'cylinder', radius: 1, height: 1, bevel: 0.1, slot: 'steel' }])).length);
  assert.deepEqual(check(specSchema, spec([{ ...box, shading: 'smooth' }], { detail: 'high' })), []);
});

test('new primitives are closed, consistently wound solids', () => {
  const cases = {
    roundBox: { type: 'bevelBox', size: [0.6, 0.4, 0.5], bevel: 0.1, bevelSegments: 3, slot: 'steel' },
    lathe: { type: 'lathe', profile: [[0, 0], [0.3, 0], [0.35, 0.2], [0.2, 0.4], [0, 0.4]], segments: 10, slot: 'steel' },
    roundedCylinder: { type: 'cylinder', radius: 0.3, height: 0.2, bevel: 0.05, bevelSegments: 3, axis: 'x', slot: 'steel' },
    sweep: { type: 'sweep', radius: 0.05, path: [[0, 0, 0], [0.2, 0.1, 0], [0.3, 0.3, 0.1], [0.3, 0.5, 0.3]], pathSegments: 4, slot: 'steel' },
    closedSweep: { type: 'sweep', radius: 0.03, closed: true, path: [[0.3, 0, 0], [0, 0.1, 0.3], [-0.3, 0, 0], [0, -0.1, -0.3]], pathSegments: 4, slot: 'steel' },
    roundedHandle: { type: 'handle', length: 0.2, thickness: 0.02, standoff: 0.04, rounded: true, slot: 'steel' },
  };
  for (const [name, part] of Object.entries(cases)) {
    assertWatertight(mesh(spec([part])), `${name} flat`);
    assertWatertight(mesh(spec([{ ...part, shading: 'smooth' }]), smoothStyle), `${name} smooth`);
  }
});

test('smooth shading shares vertices and bends normals; flat keeps one normal per face', () => {
  const cyl = { type: 'cylinder', radius: 0.3, height: 0.5, segments: 16, slot: 'steel' };
  const [f] = mesh(spec([cyl]));
  const [s] = mesh(spec([{ ...cyl, shading: 'smooth' }]));
  assert.equal(f.idx.length, s.idx.length, 'same triangles either way');
  assert.equal(f.pos.length / 3, 96, 'flat: 16 + 16 cap vertices and 4 per side quad');
  assert.equal(s.pos.length / 3, 64, 'smooth: side quads share their 32 rim vertices');
  // A side vertex's normal is radial (no y), and the caps stay hard: their normals are exactly ±Y.
  let radial = 0, caps = 0;
  for (let i = 0; i < s.nrm.length; i += 3) {
    if (Math.abs(s.nrm[i + 1]) === 1) caps++;
    else if (Math.abs(s.nrm[i + 1]) < 1e-6) radial++;
  }
  assert.equal(radial, 32, 'one radial normal per side vertex');
  assert.equal(caps, 32, 'caps keep their own flat normals');
});

test('detail multiplies segment counts', () => {
  const cyl = { type: 'cylinder', radius: 0.3, height: 0.5, segments: 8, slot: 'steel' };
  const tris = (d) => mesh(spec([cyl], { detail: d }))[0].idx.length / 3;
  assert.equal(tris('low'), 8 * 4 - 4);
  assert.equal(tris('medium'), 16 * 4 - 4);
  assert.equal(tris('high'), 24 * 4 - 4);
});

test('along spaces copies by arc length and aligns them to the path', () => {
  const ring = { type: 'torus', radius: 0.05, tube: 0.01, segments: 8, slot: 'steel',
    along: { path: [[0, 0, 0], [0, 1, 0]], count: 5 } };
  const [m] = mesh(spec([ring]));
  assert.equal(m.idx.length / 3, 5 * 8 * 4 * 2);
  const ys = new Set();
  for (let i = 1; i < m.pos.length; i += 3) ys.add(Math.round(m.pos[i] * 100) / 100);
  // A ring threaded on a vertical path lies flat: its tube spans only ±0.01 around each stop.
  for (const y of [0, 0.25, 0.5, 0.75, 1]) assert.ok(ys.has(y), `no ring at y=${y}`);
  assert.ok(Math.max(...ys) <= 1.01 && Math.min(...ys) >= -0.01);
});
