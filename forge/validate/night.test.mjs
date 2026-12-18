// Night look contract (art round 3: A3-4, A3-5, A3-6, AI3-2, VI3-4): one night preset, walls never brighter
// than floors, and the night targets in lights/night.json measured with validate/look.mjs's Three r187 model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { valueSpread, spreadOf } from './look.mjs';
import { readGlb } from './glb-read.mjs';
import { luminance } from './color.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const json = (...p) => JSON.parse(readFileSync(join(ROOT, ...p), 'utf8'));
const S = json('palettes', 'llm-stealth.json').slots;
const night = json('lights', 'night.json');
const out = (id) => join(ROOT, 'out', `${id}.glb`);
const floors = Object.keys(S).filter((k) => k.startsWith('floor.') && k !== 'floor.grid');
const pool = json('vfx', 'pool.light.warm.json').runtime.light;
const lamp = { at: pool.at, color: pool.color, intensity: pool.intensity, range: pool.range };
const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

test('one night preset: scenes read lights/<preset>.json, the old scene preset is retired', () => {
  assert.equal(night.lightsVersion, 2);
  for (const f of readdirSync(join(ROOT, 'scenes')).filter((x) => x.endsWith('.json'))) {
    const preset = json('scenes', f).lighting?.preset;
    if (preset) assert.ok(readdirSync(join(ROOT, 'lights')).includes(`${preset}.json`), `${f}: preset ${preset} is not in lights/`);
  }
  // The retired stub may be deleted (team/cleanup/cleanup.sh); while it exists it must stay retired.
  const old = join(ROOT, 'scenes', 'lighting', 'night.json');
  assert.ok(!existsSync(old) || 'retired' in json('scenes', 'lighting', 'night.json'), 'scenes/lighting/night.json must stay retired or be gone');
});

// The cut cap is the plan's light wall line, so it is left out; the big wall faces and trims must not outshine
// the floor where play happens (KayKit Dungeon: the floor is the lightest surface).
test('palette: walls are never brighter than any floor', () => {
  const darkest = Math.min(...floors.map((f) => luminance(S[f].color)));
  for (const w of ['wall.face', 'wall.panel', 'wall.edge']) assert.ok(luminance(S[w].color) <= darkest, `${w} ${S[w].color} is brighter than the darkest floor`);
});

test('baked shading: kit walls get darker above the rail, so the wall top is never the lightest band', () => {
  const { json: g, accessor, floats } = readGlb(readFileSync(out('wall.straight')));
  const face = g.materials.findIndex((m) => m.extras?.forge?.slot === 'wall.face');
  let rail = 0, top = 1;
  for (const m of g.meshes) for (const p of m.primitives) {
    if (p.material !== face) continue;
    const pos = accessor(p.attributes.POSITION).data, col = floats(p.attributes.COLOR_0), cw = accessor(p.attributes.COLOR_0).meta.type === 'VEC4' ? 4 : 3;
    for (let i = 0; i < pos.length / 3; i++) {
      const y = pos[3 * i + 1], k = col[cw * i + 1];
      if (Math.abs(y - 0.95) < 0.1) rail = Math.max(rail, k);
      if (y > 2.6) top = Math.min(top, k);
    }
  }
  assert.ok(top < rail, `wall top ${top} is not darker than the rail ${rail}`);
});

// Floor under ambient and moon only, against the same floor right under a lamp: the art direction's one-third rule,
// with the critic's 0.25 as the floor of it.
test(`night: an unlit floor is at least ${night.targets.darkToLit} of a pool-lit floor`, () => {
  const v = (pts) => spreadOf(valueSpread(out('floor.office'), night, { points: pts, samples: true }).samples).p90;
  const ratio = srgbToLinear(v([])) / srgbToLinear(v([lamp]));
  assert.ok(ratio >= night.targets.darkToLit, `unlit:lit ${ratio.toFixed(3)} under ${night.targets.darkToLit}`);
});

// A reference night room at the game camera: 7 x 7 office floor, two back walls, furniture, a rack, a vending
// machine and one lamp pool. Not the scene itself (that needs a browser); it guards the preset and the palette.
// Measured 2026-12-17: 0.43 against the critic's frame target of 0.5 (the scene frame adds characters, markers and
// more lamps). The assert keeps today's floor so nothing slides back; the gap is printed until a later round closes it.
// Loop 1 (art #6) 0.4 -> 0.38: the floor tiles lost their vertical sides (an undercut frustum, so no seam lines), and this
// model has no occlusion: the box sides it used to count were hidden under the neighbouring tile yet added dark samples.
const ROOM_FLOOR = 0.38;
test(`night: reference room brightness spread (target ${night.targets.spread})`, (t) => {
  const all = [];
  const add = (id, at) => all.push(...valueSpread(out(id), night, { points: [lamp], at, samples: true }).samples);
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) add('floor.office', [x, 0, z]);
  for (let i = -3; i <= 3; i++) { add('wall.straight', [i, 0, -3.5]); }
  for (const [id, at] of [['desk.monitor', [1, 0, -1]], ['locker.hide', [-2, 0, -2.8]], ['shelf.basic', [-0.5, 0, -3]], ['chair.basic', [1, 0, 0]],
    ['server.rack', [2.5, 0, -2.8]], ['vending.machine', [-2.8, 0, 0.5]], ['dress.lamp.desk', [1.5, 0.76, -1.2]], ['dress.box.stack', [2.6, 0, 2]], ['cooler.water', [-2.8, 0, 2]]]) add(id, at);
  const { spread, p10, p90 } = spreadOf(all);
  t.diagnostic(`reference room p10 ${p10} p90 ${p90} spread ${spread} (target ${night.targets.spread})`);
  assert.ok(spread >= ROOM_FLOOR, `spread ${spread} under ${ROOM_FLOOR}`);
});

// A3-8, AI3-4: every slot a material state swaps has a face looking up, so the fixed camera always sees the state.
test('state cues: every materialStates slot has an up-facing face', () => {
  const manifest = json('out', 'manifest.json');
  // An asset the iso view hides (a ceiling lamp) shows its state on its iso stub, which this loop checks itself.
  for (const a of manifest.assets.filter((x) => x.materialStates && !(x.iso?.hide && x.iso.stub))) {
    const { json: g, accessor } = readGlb(readFileSync(out(a.id)));
    const up = new Set();
    for (const m of g.meshes) for (const p of m.primitives) {
      const n = accessor(p.attributes.NORMAL).data;
      for (let i = 1; i < n.length; i += 3) if (n[i] >= 0.7) { up.add(g.materials[p.material].extras.forge.slot); break; }
    }
    for (const swaps of Object.values(a.materialStates)) for (const slot of Object.keys(swaps)) {
      const dotted = Object.keys(S).find((k) => k.replace(/\./g, '_') === slot) ?? slot;
      assert.ok(up.has(dotted), `${a.id}: state slot ${dotted} has no up-facing face`);
    }
  }
});

test('chunky style: a thin panel with a decal on its face keeps its thickness; a bare one grows', async () => {
  const { chunkGuard } = await import('../engine/parts.mjs');
  const style = json('styles', 'chunky.json');
  const panel = { type: 'box', size: [0.4, 0.6, 0.02], at: [0, 1, 0], slot: 'olive' };
  const decal = { type: 'decal', size: [0.2, 0.1], at: [0, 1.1, 0.011], slot: 'paper' };
  assert.equal(chunkGuard([panel, decal], style)[0].chunk, false);
  assert.equal(chunkGuard([panel], style)[0].chunk, undefined);
});
