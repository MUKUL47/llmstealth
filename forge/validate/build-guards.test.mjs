// The build must refuse broken specs before anything reaches out/ (critique round 1: T1-2 to T1-7, T1-15).
// Cases are the critic's breaker specs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAsset, loadPalette, loadStyle } from '../engine/build.mjs';
import { preflight, checkFit, checkContract } from '../engine/lint.mjs';
import { readGlb } from './glb-read.mjs';

const palette = loadPalette('llm-stealth');
const flat = loadStyle('lowpoly-flat');
const base = (id, parts, extra = {}) => ({ specVersion: 2, id, palette: 'llm-stealth', style: 'lowpoly-flat', class: 'prop',
  footprint: { w: 1, d: 1, h: 1 }, budget: { triangles: 800 }, parts, ...extra });
const box = { type: 'box', size: [1, 1, 1], at: [0, 0.5, 0], slot: 'steel' };

function problems(spec, style = flat) {
  const pre = preflight(spec, style);
  if (pre.length) return pre;
  return checkFit(spec, buildAsset(spec, palette, style).entry, style);
}
const expectProblem = (spec, re) => {
  const p = problems(spec);
  assert.ok(p.some((m) => re.test(m)), `${spec.id}: expected ${re}, got ${JSON.stringify(p)}`);
};

test('a clean spec passes', () => assert.deepEqual(problems(base('ok', [box])), []));

test('inside-out closed parts are named (T1-2)', () => {
  expectProblem(base('bad.insideout', [box, { type: 'lathe', name: 'shade', profile: [[0, 0.9], [0.3, 0.9], [0.3, 0.2], [0, 0.2]], segments: 8, slot: 'paper' }]),
    /parts\[1\] "shade" \(lathe\): inside out/);
});

test('zero-size parts and decals are rejected (T1-3)', () => {
  expectProblem(base('bad.degenerate', [box, { type: 'decal', size: [1e-6, 1e-6], at: [0, 0.5, 0.51], slot: 'paper' }]), /parts\[1\].*zero size/);
  expectProblem(base('bad.flat', [box, { type: 'box', size: [0.2, 0, 0.2], at: [0, 0.5, 0], slot: 'paper' }]), /parts\[1\].*(zero size|degenerate)/);
});

test('budgets, class caps and the hard ceiling are enforced (T1-4)', () => {
  expectProblem(base('bad.overbudget', [{ ...box, size: [0.01, 0.01, 0.01], repeat: { count: 100, step: [0.0099, 0.0099, 0] }, at: [-0.49, 0.005, 0] }, box], { budget: { triangles: 20 } }), /over budget/);
  expectProblem(base('bad.cap', [box], { budget: { triangles: 5000 } }), /over the prop cap/);
  const huge = base('bad.hugerepeat', [box, { type: 'cylinder', radius: 0.001, height: 0.001, segments: 96, at: [0, 0.5, 0.5], repeat: { count: 3000, step: [0, 0, 0] }, slot: 'paper' }], { budget: { triangles: 10000000 } });
  const t0 = Date.now();
  assert.match(preflight(huge, flat)[0], /hard ceiling/);
  assert.ok(Date.now() - t0 < 500, 'the ceiling is checked before the geometry is built');
});

test('footprint and fill are enforced (T1-4)', () => {
  expectProblem(base('bad.overlap', [box, { type: 'box', size: [0.2, 0.2, 0.2], at: [0, 0.5, 0.55], slot: 'paper' }]), /outside footprint d/);
  expectProblem(base('bad.thin', [{ ...box, size: [1, 1, 0.3] }]), /d extent .* fills under/);
});

test('duplicate and far sockets are rejected (T1-5)', () => {
  expectProblem(base('bad.dupsocket', [box], { sockets: [{ name: 'use', at: [0, 0, 0.6] }, { name: 'use', at: [0, 0, -0.6] }] }), /declared twice/);
  expectProblem(base('bad.farsocket', [box], { sockets: [{ name: 'tip', at: [0, 9, 0] }] }), /socket "tip".*outside/);
  assert.deepEqual(problems(base('ok.use', [box], { sockets: [{ name: 'use', at: [0, 0, 1.2] }] })), [], 'a use spot a tile in front is fine');
});

test('fields that do nothing on a part type are named (T1-6)', () => {
  // bevel is meaningful on box since the style auto-bevel (bevel 0 opts out), so use a torus field here.
  expectProblem(base('bad.ignored', [{ ...box, tube: 0.2 }]), /field "tube" has no effect on box/);
  expectProblem(base('bad.ignored2', [box, { type: 'cylinder', radius: 0.1, height: 0.2, size: [9, 9, 9], at: [0, 0.9, 0], slot: 'paper' }]), /field "size" has no effect on cylinder/);
});

test('specVersion 1 ignores a style\'s smooth shading (T1-7)', () => {
  const cyl = { type: 'cylinder', radius: 0.5, height: 1, segments: 16, at: [0, 0.5, 0], slot: 'steel' };
  const v1 = { ...base('v1', [cyl]), specVersion: 1 };
  const verts = (style) => {
    const { json } = readGlb(buildAsset(v1, palette, style).glb);
    return json.accessors[json.meshes[0].primitives[0].attributes.POSITION].count;
  };
  assert.equal(verts(loadStyle('detailed-smooth')), verts(flat), 'flat in both styles: 16 + 16 cap and 4 per side vertices');
});

test('duplicate path and profile points are named, not a raw ear-clipping stack (T1-15)', () => {
  expectProblem(base('bad.duppath', [box, { type: 'sweep', name: 'cable-7', radius: 0.03, path: [[0, 0.1, 0.52], [0, 0.1, 0.52], [0, 0.8, 0.52]], slot: 'paper' }]), /"cable-7" \(sweep\): path\[0\] repeats/);
  expectProblem(base('bad.dupvert', [box, { type: 'extrude', profile: [[0, 0], [0.3, 0], [0.3, 0], [0.3, 0.3], [0, 0.3]], depth: 0.1, at: [0, 0.2, 0.3], slot: 'paper' }]), /profile\[1\] repeats/);
});

test('an unknown palette lists the ones there are (T1-15)', () => {
  assert.throws(() => loadPalette('nope'), /unknown palette "nope"; have: llm-stealth/);
});

test('the schema checker refuses keywords it does not implement (T1-16)', async () => {
  const { check } = await import('../engine/schema-check.mjs');
  assert.throws(() => check({ type: 'string', minLength: 3 }, 'ab'), /keyword "minLength"/);
  assert.deepEqual(check({ type: 'string', description: 'x' }, 'ab'), []);
});

// Round 2 (T2-8, T2-13): contract references and self-crossing outlines.
const refs = { assetIds: new Set(['crate.small', 'door.basic']), vfxIds: new Set(['pool.light.warm']) };
const contract = (spec) => checkContract(spec, buildAsset(spec, palette, flat).entry, refs);
const leafDoor = (extra) => base('bad.ref', [box, { type: 'group', pivot: 'leaf', at: [0.4, 0, 0], parts: [{ ...box, size: [0.1, 0.9, 0.1], at: [0, 0.45, 0] }] }], extra);

test('contract references must resolve (T2-8)', () => {
  const has = (spec, re) => { const p = contract(spec); assert.ok(p.some((m) => re.test(m)), `expected ${re}, got ${JSON.stringify(p)}`); };
  has(base('bad.ref', [box], { iso: { hide: true, standIn: 'pool.nope' } }), /standIn "pool.nope"/);
  has(base('bad.ref', [box], { proxy: { id: 'nope.rack', use: 'play' } }), /proxy.id "nope.rack"/);
  has(base('bad.ref', [box], { proxy: { id: 'bad.ref', use: 'play' } }), /the asset itself/);
  has(leafDoor({ colliders: [{ shape: 'box', size: [0.1, 0.9, 0.1], at: [0, 0.45, 0], node: 'nope' }] }), /node "nope" is not the root or a pivot/);
  has(base('bad.ref', [box], { colliders: [{ shape: 'box', size: [5, 1, 1], at: [10, 0.5, 0] }] }), /outside the footprint/);
  assert.deepEqual(contract(leafDoor({ iso: { hide: true, standIn: 'pool.light.warm' }, colliders: [{ shape: 'box', size: [0.1, 0.9, 0.1], at: [0, 0.45, 0], node: 'leaf' }] })), []);
});

test('a self-crossing extrude profile is refused (T2-13)', () => {
  expectProblem(base('bad.bowtie', [box, { type: 'extrude', profile: [[-0.2, 0], [0.2, 0.4], [0.2, 0], [-0.2, 0.4]], depth: 0.1, at: [0, 0.5, 0.55], slot: 'paper' }]), /cross \(a bowtie\)/);
});
