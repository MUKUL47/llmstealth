// Scenes (scenes/<id>.json -> out/scenes/<id>.glb): schema, the forge validator plus the scene rules, a load
// through Three's GLTFLoader (triangles, skins, lights, cameras, the loop), patrol bounds and byte-stable rebuilds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { check } from '../engine/schema-check.mjs';
import { buildScene, validateScene } from '../engine/scene-cli.mjs';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { format } from './gltf-validate.mjs';
import { sceneBudget } from '../engine/scene-budget.mjs';
import { sceneMotion, motionSummary } from './scene-motion.mjs';
import { clipFan } from '../viewer/scene-vision.js';

const ROOT = new URL('..', import.meta.url).pathname;
const json = (...p) => JSON.parse(readFileSync(join(ROOT, ...p), 'utf8'));
const ids = existsSync(join(ROOT, 'scenes')) ? readdirSync(join(ROOT, 'scenes')).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')).sort() : [];
const listed = existsSync(join(ROOT, 'out', 'scenes', 'scenes.json')) ? json('out', 'scenes', 'scenes.json').scenes : [];
const sha = (b) => createHash('sha256').update(b).digest('hex');
const glbJson = (b) => JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
const load = (b) => new Promise((resolve, reject) => new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', resolve, reject));
// An export is current when every file it read still has the hash it was built from.
const stale = (entry) => Object.entries(entry.inputs).filter(([f, h]) => !existsSync(join(ROOT, f)) || sha(readFileSync(join(ROOT, f))) !== h).map(([f]) => f);

for (const id of ids) {
  const entry = listed.find((s) => s.id === id);

  test(`scene ${id}: spec matches schema/scene.schema.json`, () => {
    assert.deepEqual(check(json('schema', 'scene.schema.json'), json('scenes', `${id}.json`)), []);
  });

  test(`scene ${id}: exported and listed in out/scenes/scenes.json`, () => {
    assert.ok(entry, `run node engine/scene-cli.mjs ${id}`);
    assert.equal(sha(readFileSync(join(ROOT, 'out', entry.file))), entry.sha256);
  });
  if (!entry) continue;
  const bytes = readFileSync(join(ROOT, 'out', entry.file));
  const g = glbJson(bytes);

  test(`scene ${id}: forge validator clean (KHR_lights_punctual the only extension, never required)`, () => {
    const r = validateScene(bytes, json('palettes', 'llm-stealth.json'));
    assert.equal(r.errors.length + r.warnings.length, 0, format({ label: id, ...r }));
    assert.deepEqual(g.extensionsUsed, ['KHR_lights_punctual']);
    assert.equal(g.extensionsRequired, undefined);
  });

  test(`scene ${id}: a standard loader reaches every triangle, skin, light, camera and the loop`, async () => {
    const gl = await load(bytes);
    let tris = 0;
    const skinned = new Set();
    const lights = { PointLight: 0, SpotLight: 0, DirectionalLight: 0 };
    gl.scene.traverse((o) => {
      if (o.isMesh) tris += o.geometry.index.count / 3;
      // The loader makes one SkinnedMesh per primitive; one skeleton per character.
      if (o.isSkinnedMesh) skinned.add(o.skeleton);
      if (o.type in lights) lights[o.type]++;
    });
    assert.equal(tris, entry.triangles);
    assert.equal(skinned.size, entry.characters.length);
    const want = { PointLight: 0, SpotLight: 0, DirectionalLight: 0 };
    for (const l of entry.lights) want[{ point: 'PointLight', spot: 'SpotLight', directional: 'DirectionalLight' }[l.type]]++;
    assert.deepEqual(lights, want);
    assert.equal(gl.cameras.length, entry.cameras.length);
    assert.ok(gl.cameras[0].isOrthographicCamera, 'the default (game) camera is orthographic');
    if (entry.animation) {
      assert.equal(gl.animations.length, 1);
      assert.ok(Math.abs(gl.animations[0].duration - entry.animation.duration) < 1e-3);
    }
  });

  test(`scene ${id}: characters stand on their joint trees, skins at the root, patrols in rate and inside the window`, () => {
    const spec = json('scenes', `${id}.json`);
    const roots = new Set(g.scenes[0].nodes);
    for (const c of spec.characters ?? []) {
      const mesh = g.nodes.findIndex((n) => n.name === c.id);
      assert.ok(roots.has(mesh), `${c.id}: skinned mesh at the scene root`);
      assert.equal(g.nodes[mesh].translation, undefined);
      const e = entry.characters.find((x) => x.id === c.id);
      if (c.patrol) assert.ok(e.rate >= 0.8 && e.rate <= 1.25, `${c.id}: rate ${e.rate}`);
    }
    const w = spec.source?.window;
    if (!w || !g.animations) return;
    const bin = bytes.subarray(28 + bytes.readUInt32LE(12));
    for (const ch of g.animations[0].channels) {
      const n = g.nodes[ch.target.node];
      if (n.extras?.forge?.joint !== 'root' || ch.target.path !== 'translation') continue;
      const a = g.accessors[g.animations[0].samplers[ch.sampler].output];
      const v = g.bufferViews[a.bufferView];
      const d = new Float32Array(bin.buffer.slice(bin.byteOffset + v.byteOffset, bin.byteOffset + v.byteOffset + a.count * 12));
      for (let k = 0; k < d.length; k += 3) {
        assert.ok(d[k] >= w.x && d[k] <= w.x + w.w && d[k + 2] >= w.z && d[k + 2] <= w.z + w.d, `${n.name} leaves the window at key ${k / 3}: ${d[k]}, ${d[k + 2]}`);
      }
    }
  });

  // A stale scene fails (T3-4): it would ship props, clips or lights that no longer exist. FORGE_ALLOW_STALE=1
  // turns it into a skip while a props or character rebuild is in flight.
  test(`scene ${id}: rebuild is byte-identical`, (t) => {
    const changed = stale(entry);
    const why = `out/ changed since the export (${changed.slice(0, 3).join(', ')}${changed.length > 3 ? ' ...' : ''}); run node engine/scene-cli.mjs ${id}`;
    if (changed.length && process.env.FORGE_ALLOW_STALE === '1') return t.skip(why);
    assert.deepEqual(changed, [], why);
    const a = buildScene(id), b = buildScene(id);
    assert.ok(a.bytes.equals(b.bytes), 'two builds differ');
    assert.ok(a.bytes.equals(bytes), 'the shipped file differs from a fresh build');
    // T4-7: the recorded inputs are this scene's own, whatever the process built before.
    assert.deepEqual(a.entry.inputs, entry.inputs, 'inputs differ from the shipped scenes.json entry');
    if (entry.set) assert.ok(buildScene(id, { variant: 'set' }).bytes.equals(readFileSync(join(ROOT, 'out', entry.set.file))), 'the shipped set differs from a fresh build');
  });

  // Round-4 tech TI4-3, T4-11: the static set the game loads.
  test(`scene ${id}: static set has no characters, loop or preview cameras, and carries the map entity ids`, () => {
    assert.ok(entry.set, 'no set file listed');
    const sb = readFileSync(join(ROOT, 'out', entry.set.file));
    assert.equal(sha(sb), entry.set.sha256);
    const sg = glbJson(sb);
    const r = validateScene(sb, json('palettes', 'llm-stealth.json'));
    assert.equal(r.errors.length + r.warnings.length, 0, format({ label: `${id} set`, ...r }));
    assert.equal(sg.animations, undefined);
    assert.equal(sg.skins, undefined);
    assert.equal(sg.cameras.length, 1);
    const sx = sg.scenes[0].extras.forge;
    assert.equal(sx.variant, 'set');
    const spec = json('scenes', `${id}.json`);
    const refs = spec.placements.filter((p) => p.ref);
    const byId = new Map(sg.nodes.filter((n) => n.extras?.forge?.entityId).map((n) => [n.extras.forge.entityId, n]));
    for (const p of refs) {
      const n = byId.get(p.ref);
      // A placement merged whole into the statics keeps no root; everything that moves or is interactive does.
      if (n) assert.ok([n.extras.forge.instance, n.extras.forge.instance.replace(/_\d+$/, '')].includes(p.id), `${p.ref}: ${n.extras.forge.instance} is not ${p.id}`);
    }
    assert.equal(sx.entities.length, byId.size);
    if (refs.length) assert.ok(byId.size > 0, 'no placement root carries its entity id');
  });

  test(`scene ${id}: inside its performance budget, at most 2 shadow-casting lights`, () => {
    const spec = json('scenes', `${id}.json`);
    const r = sceneBudget(g, spec.budget ?? {});
    assert.deepEqual(r.over, [], JSON.stringify(r.figures));
    assert.ok(r.figures.shadowLights <= 2);
    assert.deepEqual(entry.budget.figures, r.figures);
    // T4-3: every scene is measured from its game camera, once per room.
    assert.ok(r.views.length >= 1 + (spec.rooms?.length ?? 0), 'no per-view figures');
    if ((spec.budget?.views ?? 'enforce') === 'enforce') assert.ok(r.figures.viewTotalDraws <= 600 && r.figures.viewMainDraws <= 250);
  });

  test(`scene ${id}: hand-pose morphs animated through a weights channel and stored sparse`, () => {
    const spec = json('scenes', `${id}.json`);
    const withTargets = g.meshes.filter((m) => m.primitives.some((p) => p.targets));
    for (const m of withTargets) for (const p of m.primitives) for (const t of p.targets ?? []) {
      for (const ai of Object.values(t)) assert.ok(g.accessors[ai].sparse || g.accessors[ai].bufferView === undefined, `${m.name}: a morph target stored dense`);
    }
    const overlaid = (spec.characters ?? []).filter((c) => (c.overlays ?? []).length);
    const weightsNodes = new Set((g.animations?.[0].channels ?? []).filter((c) => c.target.path === 'weights').map((c) => g.nodes[c.target.node].name));
    for (const c of overlaid) {
      const node = g.nodes.find((n) => n.name === c.id);
      if (g.meshes[node.mesh].primitives.some((p) => p.targets)) assert.ok(weightsNodes.has(c.id), `${c.id}: hand overlays but no weights channel`);
    }
  });

  // Round-3 animation NI3-5, measured by forward kinematics over the baked loop (validate/scene-motion.mjs).
  test(`scene ${id}: turns under the cap, planted feet hold through starts and stops, cone follows the head`, () => {
    const m = motionSummary(sceneMotion(bytes));
    for (const c of (json('scenes', `${id}.json`).characters ?? []).filter((x) => x.patrol)) {
      const r = m[c.id];
      // 0.1 s windows read a 120 deg/s smoothstep turn at up to ~121; 5 deg/s covers the window, not slack in the rule.
      assert.ok(r.yawRate <= r.turnCap + 5, `${c.id}: root turns at ${r.yawRate} deg/s, cap ${r.turnCap}`);
      // Round 4 (T4-9, N4-2): the walk plays alone while the root moves, cross-fades happen at rest, and the bake
      // holds planted feet (foot lock). 0.5 m/s is the critic's stop bound; it was 1.6-2.3 m/s at stops in round 4.
      assert.ok(r.slide <= 0.5, `${c.id}: planted foot slides ${r.slide} m/s`);
      assert.ok(r.gazeGap <= 10, `${c.id}: cone ${r.gazeGap} deg off the head`);
      // The cone is the head's, so it may lead the body, but look_around swings it about 60 deg; past 75 means a wrong socket.
      assert.ok(r.headLead > 0 && r.headLead <= 75, `${c.id}: cone leads the body by ${r.headLead} deg`);
    }
  });

  // Round-4 tech T4-2, animation N4-1: the loop closes on every patrol, so the seam is just another frame. The root
  // never moves faster than 1.5x its patrol speed anywhere, the seam included, and the wrap moves it no more than
  // one frame of walking.
  test(`scene ${id}: loop seam: no patrol root jumps, anywhere or across the wrap`, () => {
    const m = sceneMotion(bytes);
    for (const c of (json('scenes', `${id}.json`).characters ?? []).filter((x) => x.patrol)) {
      const rows = m.characters[c.id].rows, v = m.characters[c.id].patrol.speed;
      const W = Math.max(1, Math.round(m.fps / 10));
      let peak = 0, at = 0;
      for (let k = W; k < rows.length; k++) {
        const sp = Math.hypot(rows[k].root[0] - rows[k - W].root[0], rows[k].root[2] - rows[k - W].root[2]) * m.fps / W;
        if (sp > peak) { peak = sp; at = rows[k].t; }
      }
      assert.ok(peak <= 1.5 * v, `${c.id}: root at ${peak.toFixed(2)} m/s (t ${at.toFixed(2)}), patrol ${v} m/s`);
      const first = rows[0].root, last = rows.at(-1).root;
      assert.ok(Math.hypot(last[0] - first[0], last[2] - first[2]) <= v / m.fps + 1e-3, `${c.id}: the wrap moves the root ${Math.hypot(last[0] - first[0], last[2] - first[2]).toFixed(3)} m`);
    }
  });

  test(`scene ${id}: cut-away rooms, occluders, and cones clipped by walls`, () => {
    const x = g.scenes[0].extras?.forge ?? {};
    const spec = json('scenes', `${id}.json`);
    if (!spec.rooms) return;
    assert.deepEqual(x.rooms.map((r) => r.id), spec.rooms.map((r) => r.id));
    const cut = g.nodes.filter((n) => n.extras?.forge?.cutFor);
    assert.ok(cut.length > 0, 'nothing is cut for any room');
    for (const n of cut) for (const r of n.extras.forge.cutFor) assert.ok(x.rooms.some((q) => q.id === r), `${n.name}: unknown room ${r}`);
    const fans = g.nodes.filter((n) => n.extras?.forge?.clipFan);
    for (const n of fans) {
      const f = n.extras.forge.clipFan;
      // A fan from each room centre must be shorter than its range somewhere when walls surround it.
      const [r0] = x.rooms.find((q) => q.id === x.focus)?.rects ?? x.rooms[0].rects;
      const radii = clipFan([r0.x + r0.w / 2, r0.z + r0.d / 2], 0, 180, 30, x.occluders);
      assert.ok(Math.min(...radii) < 30 && f.range > 0);
    }
  });
}

// Round-4 tech T4-6: the README's "at most 2 shadow lights" holds whatever a spec says.
test('scene budget: a spec cannot raise the shadow-light or shadow-pass cap', () => {
  const id = ids.find((x) => x === 'records-vault-night') ?? ids[0];
  if (!id) return;
  const spec = json('scenes', `${id}.json`);
  const raised = { ...spec, budget: { ...(spec.budget ?? {}), shadowLights: 9, shadowPasses: 40, totalDraws: 5000 } };
  const { report } = buildScene(id, { specOverride: raised, allowOver: true });
  assert.ok(report.errors.some((e) => e.code === 'FORGE_SCENE_BUDGET' && /shadowLights 9/.test(e.message)), 'a raised shadow cap was accepted');
});

test('lamp stubs: every iso ceiling lamp has a fadeable stub with its own index range and light', () => {
  const entry = listed.find((s) => s.id === 'records-vault-full');
  if (!entry) return;
  const g = glbJson(readFileSync(join(ROOT, 'out', entry.set.file)));
  const lamps = json('scenes', 'records-vault-full.json').placements.filter((p) => p.asset === 'lamp.ceiling').map((p) => p.id);
  const anchors = new Map(g.nodes.filter((n) => n.extras?.forge?.role === 'lamp.stub').map((n) => [n.extras.forge.lamp, n.extras.forge]));
  const meshes = g.nodes.filter((n) => n.extras?.forge?.role === 'lamp.stubs');
  assert.ok(meshes.length > 0 && meshes.length <= 6, `${meshes.length} lamp-stubs nodes`);
  for (const id of lamps) {
    const a = anchors.get(id);
    assert.ok(a?.fadeOverCharacters && a.light && a.radius > 0, `${id}: no stub anchor with a light`);
    assert.ok(a.meshes.some((m) => meshes.find((n) => n.name === m)?.extras.forge.merged.instances[id]), `${id}: no index range`);
  }
  assert.equal(anchors.size, lamps.length);
});
