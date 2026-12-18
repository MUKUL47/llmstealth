// Characters and animation libraries: node --test validate/   (Node built-ins only)
// Forward kinematics and the structure hash are written again here, apart from engine/, so a backend or
// engine bug cannot hide itself. Set FORGE_BLENDER_TEST=1 to also rebuild through Blender and compare.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readGlb } from './glb-read.mjs';
import { check, registerSchema } from '../engine/schema-check.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const json = (...p) => JSON.parse(readFileSync(join(ROOT, ...p), 'utf8'));
const listJson = (dir) => (existsSync(join(ROOT, dir)) ? readdirSync(join(ROOT, dir)).filter((f) => f.endsWith('.json')).sort() : []);
registerSchema('spec.schema.json', json('schema', 'spec.schema.json'));
const schemaErrors = (name, v) => check(json('schema', `${name}.schema.json`), v);

const SLIDE_LIMIT = 0.02; // metres a planted foot may drift over one contact
const PLANT_BAND = 0.003; // a sole point is on the floor while it is this close to y = 0

const manifest = json('out', 'manifest.json');
const characters = listJson('characters').map((f) => json('characters', f));
const clips = listJson('clips').map((f) => json('clips', f));
const rigs = new Map(listJson('rigs').map((f) => { const r = json('rigs', f); return [r.name, r]; }));

// --- independent maths ---
const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const qrot = (q, v) => { const p = qmul(qmul(q, [...v, 0]), [-q[0], -q[1], -q[2], q[3]]); return [p[0], p[1], p[2]]; };
const add = (a, b) => a.map((v, i) => v + b[i]);

function glbFile(rel) {
  const bytes = readFileSync(join(ROOT, 'out', rel));
  return { bytes, ...readGlb(bytes) };
}

function structureHashOf(g, accessor) {
  const r = (v) => { const x = Math.round(v * 1e5) / 1e5; return x === 0 ? 0 : x; };
  const acc = (i) => { const { meta, data } = accessor(i); return meta.componentType === 5126 ? Array.from(data, r) : Array.from(data); };
  const canon = {
    nodes: g.nodes.map((n) => ({
      name: n.name, children: n.children ?? [], mesh: n.mesh, skin: n.skin, extras: n.extras,
      t: (n.translation ?? [0, 0, 0]).map(r), q: (n.rotation ?? [0, 0, 0, 1]).map(r), s: (n.scale ?? [1, 1, 1]).map(r),
    })),
    scenes: g.scenes,
    skins: (g.skins ?? []).map((s) => ({ joints: s.joints, skeleton: s.skeleton, ibm: acc(s.inverseBindMatrices) })),
    materials: g.materials ?? [],
    meshes: (g.meshes ?? []).map((m) => m.primitives.map((p) => ({
      material: p.material, mode: p.mode ?? 4, indices: acc(p.indices),
      attributes: Object.fromEntries(Object.keys(p.attributes).sort().map((k) => [k, acc(p.attributes[k])])),
    }))),
    animations: (g.animations ?? []).map((a) => ({
      name: a.name, extras: a.extras,
      channels: a.channels.map((c) => ({ ...c.target, interpolation: a.samplers[c.sampler].interpolation ?? 'LINEAR', input: acc(a.samplers[c.sampler].input), output: acc(a.samplers[c.sampler].output) })),
    })),
  };
  return createHash('sha256').update(JSON.stringify(canon)).digest('hex');
}

const parentOf = (g) => { const p = new Map(); g.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => p.set(c, i))); return p; };
const nodeIndex = (g, name) => g.nodes.findIndex((n) => n.name === name);

// World transforms of the named joints at rest, with optional per-node local overrides { t, q }.
function worldPose(g, names, override = new Map()) {
  const parent = parentOf(g);
  const memo = new Map();
  const world = (i) => {
    if (memo.has(i)) return memo.get(i);
    const n = g.nodes[i];
    const o = override.get(i) ?? {};
    const t = o.t ?? n.translation ?? [0, 0, 0];
    const q = o.q ?? n.rotation ?? [0, 0, 0, 1];
    const p = parent.has(i) ? world(parent.get(i)) : { p: [0, 0, 0], q: [0, 0, 0, 1] };
    const w = { p: add(p.p, qrot(p.q, t)), q: qmul(p.q, q) };
    memo.set(i, w);
    return w;
  };
  return Object.fromEntries(names.map((nm) => [nm, world(nodeIndex(g, nm))]));
}

test('characters, clips and rigs match their schemas; the manifest lists them', () => {
  for (const c of characters) assert.deepEqual(schemaErrors('character', c), [], c.id);
  for (const c of clips) assert.deepEqual(schemaErrors('clip', c), [], c.name);
  for (const r of rigs.values()) assert.deepEqual(schemaErrors('rig', r), [], r.name);
  assert.deepEqual(schemaErrors('manifest', manifest), []);
  for (const c of characters) assert.ok(manifest.characters?.some((e) => e.id === c.id), `${c.id} missing from the manifest (run node backends/blender/cli.mjs)`);
});

test('rigs: parents first, symmetric, VRM 1.0 humanoid names', () => {
  const VRM = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'leftEye', 'rightEye', 'jaw',
    'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'leftToes', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot', 'rightToes',
    'leftShoulder', 'leftUpperArm', 'leftLowerArm', 'leftHand', 'rightShoulder', 'rightUpperArm', 'rightLowerArm', 'rightHand',
    ...['left', 'right'].flatMap((s) => ['ThumbMetacarpal', 'ThumbProximal', 'ThumbDistal', ...['Index', 'Middle', 'Ring', 'Little'].flatMap((f) => [`${f}Proximal`, `${f}Intermediate`, `${f}Distal`])].map((n) => s + n))];
  const REQUIRED = ['hips', 'spine', 'head', 'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot',
    'leftUpperArm', 'leftLowerArm', 'leftHand', 'rightUpperArm', 'rightLowerArm', 'rightHand'];
  for (const r of rigs.values()) {
    const seen = new Set();
    for (const b of r.bones) {
      assert.ok(b.parent === null || seen.has(b.parent), `${r.name}: ${b.name} before its parent`);
      seen.add(b.name);
      const other = b.name.replace(/^left/, 'RIGHT').replace(/^right/, 'left').replace(/^RIGHT/, 'right');
      const o = r.bones.find((x) => x.name === other);
      assert.ok(o, `${r.name}: ${b.name} has no mirror`);
      assert.deepEqual([-o.head[0], o.head[1], o.head[2]].map((v) => v + 0), b.head.map((v) => v + 0), `${r.name}: ${b.name} is not mirrored`);
    }
    if (r.humanoid === 'vrm-1.0') {
      for (const n of REQUIRED) assert.ok(seen.has(n), `${r.name}: VRM required bone ${n} missing`);
      for (const b of r.bones) assert.ok(b.name === 'root' || VRM.includes(b.name), `${r.name}: ${b.name} is not a VRM humanBone name`);
      // T-pose: arms along X at one height, feet on the floor.
      for (const side of ['left', 'right']) {
        const y = ['UpperArm', 'LowerArm', 'Hand'].map((s) => r.bones.find((b) => b.name === side + s).head[1]);
        assert.ok(Math.max(...y) - Math.min(...y) < 1e-9, `${r.name}: ${side} arm is not level (T-pose)`);
      }
    }
  }
});

// The imported library (retargeted clips) has its own tests in validate/imported.test.mjs.
for (const lib of (manifest.animationLibraries ?? []).filter((l) => !l.imported)) {
  const rig = rigs.get(lib.rig);
  const { bytes, json: g, accessor } = glbFile(lib.file);
  const rigClips = clips.filter((c) => c.rig === lib.rig);

  test(`anim/${lib.rig}: library reads back, joints match the rig, clip list is complete`, () => {
    assert.equal(createHash('sha256').update(bytes).digest('hex'), lib.sha256, 'manifest sha256 is stale');
    assert.equal(structureHashOf(g, accessor), lib.structureHash, 'manifest structureHash is stale');
    assert.equal(g.extensionsUsed, undefined, 'core glTF only');
    for (const n of g.nodes) assert.ok(!n.name.includes('.'), `node name ${n.name} has a dot`);
    const rest = worldPose(g, rig.bones.map((b) => b.name));
    for (const b of rig.bones) {
      const n = g.nodes[nodeIndex(g, b.name)];
      assert.ok(n, `joint ${b.name} missing`);
      assert.ok(!n.rotation || Math.abs(n.rotation[3]) > 1 - 1e-6, `${b.name}: rest rotation is not identity`);
      rest[b.name].p.forEach((v, k) => assert.ok(Math.abs(v - b.head[k]) < 1e-4, `${b.name} rest at ${rest[b.name].p} not ${b.head}`));
      if (b.parent) assert.equal(parentOf(g).get(nodeIndex(g, b.name)), nodeIndex(g, b.parent), `${b.name}: wrong parent`);
    }
    assert.deepEqual(g.animations.map((a) => a.name).sort(), rigClips.map((c) => c.name).sort());
    assert.deepEqual(lib.clips.map((c) => c.name).sort(), rigClips.map((c) => c.name).sort());
  });

  for (const clip of rigClips) {
    test(`anim/${lib.rig} ${clip.name}: duration, loop, channels`, () => {
      const a = g.animations.find((x) => x.name === clip.name);
      assert.ok(a, 'animation missing');
      const owned = clip.layer === 'overlay' ? clip.mask : rig.bones.map((b) => b.name);
      const targets = new Set(a.channels.map((c) => g.nodes[c.target.node].name));
      assert.deepEqual([...targets].sort(), [...owned].sort(), clip.layer === 'overlay' ? 'overlay must touch only its mask' : 'base clip must key every bone');
      for (const c of a.channels) {
        const s = a.samplers[c.sampler];
        const node = g.nodes[c.target.node].name;
        assert.ok(c.target.path === 'rotation' || (c.target.path === 'translation' && ['root', 'hips'].includes(node)), `${node}.${c.target.path}: only root and hips translate, nothing scales`);
        assert.equal(s.interpolation ?? 'LINEAR', 'LINEAR');
        const t = accessor(s.input).data;
        assert.equal(t.length, clip.frames + 1, 'one key per frame plus the loop frame');
        assert.ok(Math.abs(t[0]) < 1e-6 && Math.abs(t[t.length - 1] - clip.frames / clip.fps) < 1e-4, `duration ${t[t.length - 1]} is not ${clip.frames}/${clip.fps}`);
        const o = accessor(s.output).data, w = o.length / t.length;
        if (clip.loop) for (let k = 0; k < w; k++) assert.ok(Math.abs(o[k] - o[o.length - w + k]) < 1e-5, `${g.nodes[c.target.node].name}.${c.target.path}: last key differs from the first`);
      }
      assert.equal(a.extras?.forge?.speed, clip.rootMotion.speed);
      assert.equal(a.extras?.forge?.loop, clip.loop);
    });

    if (clip.layer !== 'base') continue;
    test(`anim/${lib.rig} ${clip.name}: planted heel and toe drift under ${SLIDE_LIMIT * 100} cm at ${clip.rootMotion.speed} m/s`, (t) => {
      const a = g.animations.find((x) => x.name === clip.name);
      const n = clip.frames;
      const samples = [];
      for (let f = 0; f < n; f++) {
        const override = new Map();
        for (const c of a.channels) {
          const o = accessor(a.samplers[c.sampler].output).data;
          const cur = override.get(c.target.node) ?? {};
          if (c.target.path === 'rotation') cur.q = Array.from(o.subarray(f * 4, f * 4 + 4));
          if (c.target.path === 'translation') cur.t = Array.from(o.subarray(f * 3, f * 3 + 3));
          override.set(c.target.node, cur);
        }
        samples.push(worldPose(g, ['leftFoot', 'rightFoot'], override));
      }
      const period = clip.frames / clip.fps;
      // Entity velocity along Z: a -z clip walks backwards while facing +Z.
      const vz = clip.rootMotion.speed * (clip.rootMotion.direction === '-z' ? -1 : 1);
      const report = [];
      for (const foot of ['leftFoot', 'rightFoot']) {
        let worst = 0, plantedFrames = 0;
        for (const point of ['heel', 'toe']) {
          const local = rig.footContacts[point];
          // World position of the sole point as if the entity moves along +Z at the clip's speed.
          const pos = samples.map((s, f) => add(add(s[foot].p, qrot(s[foot].q, local)), [0, 0, (vz * f) / clip.fps]));
          const down = pos.map((p) => p[1] <= PLANT_BAND);
          assert.ok(Math.min(...pos.map((p) => p[1])) > -PLANT_BAND, `${foot} ${point} sinks below the floor`);
          plantedFrames = Math.max(plantedFrames, down.filter(Boolean).length);
          // Each contact run (wrapping at the loop, where the entity is one cycle further on) must hold still.
          for (let f0 = 0; f0 < n; f0++) {
            // A one-shot (a stepping turn) does not wrap: its first and last stances are different floor spots.
            if (!clip.loop && down[f0] && f0 > 0 && down[f0 - 1]) continue;
            if (!down[f0] || (clip.loop && down[(f0 - 1 + n) % n] && !down.every(Boolean))) continue;
            const p0 = pos[f0];
            for (let k = 1; (clip.loop ? k < n : f0 + k < n) && down[(f0 + k) % n]; k++) {
              const f = f0 + k;
              const p = add(pos[f % n], [0, 0, f >= n ? vz * period : 0]);
              worst = Math.max(worst, Math.hypot(p[0] - p0[0], p[2] - p0[2]));
            }
            if (down.every(Boolean)) break;
          }
        }
        assert.ok(plantedFrames > 0, `${foot} never touches the floor`);
        if (clip.rootMotion.stride) assert.ok(plantedFrames >= Math.floor(clip.rootMotion.stride.stance * n * 0.6), `${foot}: on the floor only ${plantedFrames} frames`);
        assert.ok(worst < SLIDE_LIMIT, `${foot}: planted sole drifts ${(worst * 100).toFixed(2)} cm`);
        report.push(`${foot} ${(worst * 1000).toFixed(2)} mm`);
      }
      t.diagnostic(`${clip.name}: ${report.join(', ')}`);
    });
  }

  test(`anim/${lib.rig}: stride maths agree with speed and timing`, () => {
    for (const c of rigClips) {
      const s = c.rootMotion.stride;
      if (!s) continue;
      assert.equal(s.speed, c.rootMotion.speed, c.name);
      assert.ok(Math.abs(s.period - c.frames / c.fps) < 1e-4, `${c.name}: period`);
      assert.ok(Math.abs(s.cycle - s.speed * s.period) < 1e-3, `${c.name}: cycle = speed × period`);
      assert.ok(Math.abs(s.step - s.cycle / 2) < 1e-3, `${c.name}: step`);
    }
  });
}

for (const entry of manifest.characters ?? []) {
  const spec = characters.find((c) => c.id === entry.id);
  test(`${entry.id}: skinned glb reads back and matches its spec and rig`, () => {
    assert.ok(spec, `${entry.id} has no characters/ spec`);
    const rig = rigs.get(spec.rig);
    const { bytes, json: g, accessor } = glbFile(entry.file);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256, 'manifest sha256 is stale');
    assert.equal(structureHashOf(g, accessor), entry.structureHash, 'manifest structureHash is stale');
    assert.equal(g.extensionsUsed, undefined, 'core glTF only');
    assert.equal(g.animations, undefined, 'clips belong in the animation library, not the character');
    for (const n of g.nodes) assert.ok(!n.name.includes('.'), `node name ${n.name} has a dot`);
    for (const m of g.materials) assert.ok(!m.name.includes('.'), `material name ${m.name} has a dot`);

    // Skinned mesh node at the scene root with identity transform; the skeleton's own root is `root` at the origin.
    const sceneRoots = g.scenes[g.scene ?? 0].nodes.map((i) => g.nodes[i]);
    const meshRoot = sceneRoots.find((n) => n.name === entry.node);
    assert.ok(meshRoot && meshRoot.skin === 0, `${entry.node} is not a skinned scene root`);
    assert.ok(!meshRoot.translation && !meshRoot.rotation && !meshRoot.scale && !meshRoot.matrix, 'skinned mesh node must have identity transform');
    assert.ok(sceneRoots.some((n) => n.name === 'root'), 'root joint must be a scene root');
    for (const n of g.nodes) assert.ok(!n.scale && !n.matrix, `${n.name}: no scale or matrix on nodes`);

    assert.equal(g.skins.length, 1);
    const skin = g.skins[0];
    const jointNames = skin.joints.map((j) => g.nodes[j].name);
    assert.deepEqual([...jointNames].sort(), rig.bones.map((b) => b.name).sort(), 'joints are not the rig');
    const rest = worldPose(g, jointNames);
    const ibm = accessor(skin.inverseBindMatrices).data;
    jointNames.forEach((name, j) => {
      const b = rig.bones.find((x) => x.name === name);
      rest[name].p.forEach((v, k) => assert.ok(Math.abs(v - b.head[k]) < 1e-4, `${name}: rest ${rest[name].p} not ${b.head}`));
      // Identity rest rotation: the inverse bind matrix is a pure translation by -head.
      const m = ibm.subarray(j * 16, j * 16 + 16);
      [0, 5, 10, 15].forEach((d) => assert.ok(Math.abs(m[d] - 1) < 1e-5, `${name}: inverse bind has rotation`));
      [12, 13, 14].forEach((d, k) => assert.ok(Math.abs(m[d] + b.head[k]) < 1e-4, `${name}: inverse bind translation`));
    });

    const palette = json('palettes', `${spec.palette}.json`);
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    let triangles = 0, blended = 0;
    const meshNode = g.nodes.find((n) => n.skin === 0);
    for (const prim of g.meshes[meshNode.mesh].primitives) {
      const mat = g.materials[prim.material];
      assert.equal(mat.pbrMetallicRoughness.metallicFactor, 0, `${mat.name}: metallicFactor must be 0`);
      const p = accessor(prim.attributes.POSITION).data;
      if (prim.attributes.COLOR_0 !== undefined) {
        // The merged body (engine/char-merge.mjs): white base, each slot's linear colour in COLOR_0 over its range.
        assert.deepEqual(mat.pbrMetallicRoughness.baseColorFactor, [1, 1, 1, 1], `${mat.name}: a vertex-coloured material is white`);
        assert.equal(mat.extras?.forge?.tint?.length, 3, `${mat.name}: extras.forge.tint missing`);
        const C = accessor(prim.attributes.COLOR_0).data, I = accessor(prim.indices).data;
        let covered = 0;
        for (const r of mat.extras.forge.slots) {
          const slot = palette.slots[r.slot];
          assert.ok(slot, `${mat.name}: slot ${r.slot} not in the palette`);
          const want = slot.linear ?? [1, 3, 5].map((k) => { const c = parseInt(slot.color.slice(k, k + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
          for (const k of [r.first, r.first + r.count - 1]) want.forEach((w, c) => assert.ok(Math.abs(C[I[k] * 3 + c] - w) < 2e-3, `${mat.name}: ${r.slot} colour ${C[I[k] * 3 + c]} not ${w}`));
          covered += r.count;
        }
        assert.equal(covered, I.length, `${mat.name}: slot ranges do not cover the indices`);
      } else {
        assert.ok(palette.slots[mat.extras?.forge?.slot], `material ${mat.name} has no palette slot in extras.forge`);
        assert.equal(mat.name, mat.extras.forge.slot.replace(/\./g, '_'));
      }
      assert.equal(prim.attributes.JOINTS_1, undefined, 'at most 4 influences (JOINTS_0 only)');
      assert.equal(prim.attributes.WEIGHTS_1, undefined, 'at most 4 influences (WEIGHTS_0 only)');
      const J = accessor(prim.attributes.JOINTS_0).data, W = accessor(prim.attributes.WEIGHTS_0).data;
      for (let v = 0; v < p.length / 3; v++) {
        for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[v * 3 + k]); max[k] = Math.max(max[k], p[v * 3 + k]); }
        const w = [W[v * 4], W[v * 4 + 1], W[v * 4 + 2], W[v * 4 + 3]];
        for (let k = 0; k < 4; k++) if (w[k] > 0) assert.ok(J[v * 4 + k] < skin.joints.length, `vertex ${v}: joint index out of range`);
        if (spec.base) {
          // Skinned body: up to 4 weights, none negative, summing to 1.
          assert.ok(w.every((x) => x >= 0) && Math.abs(w.reduce((a, b) => a + b, 0) - 1) < 2e-3, `vertex ${v}: weights ${w} do not sum to 1`);
          if (w.filter((x) => x > 0).length > 1) blended++;
        } else {
          // Rigid segments: one joint at full weight, nothing else.
          w.sort((a, b) => b - a);
          assert.ok(Math.abs(w[0] - 1) < 1e-6 && w[1] < 1e-6, `vertex ${v} is not bound 100% to one bone`);
        }
      }
      triangles += accessor(prim.indices).data.length / 3;
    }
    // Draw budget (light-merge fix): each primitive is drawn as body, hull, rim and shadow.
    assert.ok(g.meshes[meshNode.mesh].primitives.length <= 3, `${g.meshes[meshNode.mesh].primitives.length} primitives: the draw merge did not run`);
    assert.equal(entry.primitives, g.meshes[meshNode.mesh].primitives.length, 'manifest primitives');
    if (spec.base) assert.ok(blended > 100, `only ${blended} vertices blend bones: the body does not deform smoothly`);
    assert.equal(triangles, entry.triangles, 'manifest triangle count');
    assert.ok(triangles <= spec.budget.triangles, `${triangles} triangles over budget ${spec.budget.triangles}`);
    const fp = spec.footprint, E = 0.001;
    assert.ok(min[1] >= -E && max[1] <= fp.h + E, `height ${min[1]}..${max[1]} outside 0..${fp.h}`);
    assert.ok(Math.abs(min[0]) <= fp.w / 2 + E && max[0] <= fp.w / 2 + E, `x ${min[0]}..${max[0]} outside footprint`);
    assert.ok(Math.abs(min[2]) <= fp.d / 2 + E && max[2] <= fp.d / 2 + E, `z ${min[2]}..${max[2]} outside footprint`);

    const parent = parentOf(g);
    for (const s of spec.sockets ?? []) {
      const i = nodeIndex(g, `socket_${s.name}`);
      assert.ok(i >= 0, `socket ${s.name} missing`);
      assert.equal(g.nodes[i].extras?.forge?.socket, s.name);
      assert.equal(g.nodes[parent.get(i)].name, s.bone, `socket ${s.name} is not a child of ${s.bone}`);
      g.nodes[i].translation.forEach((v, k) => assert.ok(Math.abs(v - s.at[k] * (rig.bodyScale ?? 1)) < 1e-4, `socket ${s.name} moved`));
    }
    for (const c of spec.clips) assert.ok(clips.some((x) => x.name === c && x.rig === spec.rig), `clip ${c} not in the ${spec.rig} library`);
  });
}

// A fitted base body must stand on the rig's soles: skin every vertex in each base clip (linear blend skinning,
// own FK) and check the mesh never sinks through the floor and touches it whenever a rig sole point is planted.
const SINK_LIMIT = 0.03;
for (const entry of manifest.characters ?? []) {
  const spec = characters.find((c) => c.id === entry.id);
  if (!spec?.base) continue;
  const lib = (manifest.animationLibraries ?? []).find((l) => l.file === entry.animations);
  for (const name of spec.clips) {
    const clip = clips.find((c) => c.name === name);
    if (!clip || clip.layer !== 'base' || !lib) continue;
    test(`${entry.id} ${name}: skinned mesh stays on the floor`, (t) => {
      const rig = rigs.get(spec.rig);
      const { json: g, accessor } = glbFile(entry.file);
      const { json: lg, accessor: lacc } = glbFile(lib.file);
      const a = lg.animations.find((x) => x.name === name);
      const skin = g.skins[0];
      const jointNames = skin.joints.map((j) => g.nodes[j].name);
      const heads = jointNames.map((n) => rig.bones.find((b) => b.name === n).head);
      const prims = g.meshes[g.nodes.find((n) => n.skin === 0).mesh].primitives.map((p) => ({
        P: accessor(p.attributes.POSITION).data, J: accessor(p.attributes.JOINTS_0).data, W: accessor(p.attributes.WEIGHTS_0).data,
      }));
      const step = Math.max(1, Math.floor(clip.frames / 12));
      let lowest = Infinity, highestPlanted = -Infinity;
      for (let f = 0; f < clip.frames; f += step) {
        const override = new Map();
        for (const c of a.channels) {
          const o = lacc(a.samplers[c.sampler].output).data;
          const i = nodeIndex(g, lg.nodes[c.target.node].name);
          const cur = override.get(i) ?? {};
          if (c.target.path === 'rotation') cur.q = Array.from(o.subarray(f * 4, f * 4 + 4));
          if (c.target.path === 'translation') cur.t = Array.from(o.subarray(f * 3, f * 3 + 3));
          override.set(i, cur);
        }
        const pose = worldPose(g, jointNames, override);
        const planted = ['leftFoot', 'rightFoot'].some((foot) => ['heel', 'toe'].some((pt) =>
          add(pose[foot].p, qrot(pose[foot].q, rig.footContacts[pt]))[1] <= PLANT_BAND));
        const world = jointNames.map((n) => pose[n]);
        let minY = Infinity;
        for (const { P, J, W } of prims) {
          for (let v = 0; v < P.length / 3; v++) {
            let y = 0;
            for (let k = 0; k < 4; k++) {
              const w = W[v * 4 + k];
              if (!w) continue;
              const j = J[v * 4 + k], h = heads[j];
              y += w * add(world[j].p, qrot(world[j].q, [P[v * 3] - h[0], P[v * 3 + 1] - h[1], P[v * 3 + 2] - h[2]]))[1];
            }
            minY = Math.min(minY, y);
          }
        }
        lowest = Math.min(lowest, minY);
        if (planted) highestPlanted = Math.max(highestPlanted, minY);
        assert.ok(minY > -SINK_LIMIT, `frame ${f}: mesh sinks ${(-minY * 100).toFixed(1)} cm below the floor`);
        if (planted) assert.ok(minY < SINK_LIMIT, `frame ${f}: a rig sole is planted but the mesh floats ${(minY * 100).toFixed(1)} cm up`);
      }
      t.diagnostic(`${name}: lowest vertex ${(lowest * 1000).toFixed(1)} mm, worst planted frame ${(highestPlanted * 1000).toFixed(1)} mm`);
    });
  }
}

test('Blender rebuild is byte-stable (FORGE_BLENDER_TEST=1)', { skip: !process.env.FORGE_BLENDER_TEST }, async () => {
  const { buildCharacter, buildLibrary } = await import('../backends/blender/cli.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'forge-det-'));
  try {
    for (const lib of manifest.animationLibraries.filter((l) => !l.imported)) {
      const e = buildLibrary(lib.rig, dir);
      assert.equal(e.structureHash, lib.structureHash, `${lib.rig}: structure changed`);
      assert.equal(e.sha256, lib.sha256, `${lib.rig}: bytes changed`);
    }
    for (const c of manifest.characters) {
      const e = buildCharacter(c.id, dir);
      assert.equal(e.structureHash, c.structureHash, `${c.id}: structure changed`);
      assert.equal(e.sha256, c.sha256, `${c.id}: bytes changed`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
