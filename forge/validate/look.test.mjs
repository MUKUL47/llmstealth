// Round-2 art and visual contract: the floor height (A2-1, AI2-3), the baked COLOR_0 shading (VI2-1), one
// accent per object and the brightness spread under neutral light (V2-1, VI2-3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readGlb } from './glb-read.mjs';
import { saturation } from './color.mjs';
import { valueSpread } from './look.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const json = (...p) => JSON.parse(readFileSync(join(ROOT, ...p), 'utf8'));
const manifest = json('out', 'manifest.json');
const vfx = json('out', 'vfx-manifest.json');
const S = json('palettes', 'llm-stealth.json').slots;
const specOf = (id) => json('specs', `${id}.json`);
const slotOf = (mat) => Object.keys(S).find((k) => k.replace(/\./g, '_') === mat);

test('floor contract: floor kit tops are y = 0, pickups and floor effects sit above every floor', () => {
  const { floorTop, decalLift } = manifest.conventions;
  assert.equal(floorTop, 0);
  const floors = manifest.assets.filter((a) => a.tags.includes('floor'));
  assert.ok(floors.length >= 11);
  const floorMax = Math.max(...floors.map((f) => f.bounds.max[1]));
  for (const f of floors) assert.ok(f.bounds.max[1] <= floorTop + 0.005 && f.bounds.min[1] < floorTop, `${f.id} spans ${f.bounds.min[1]}..${f.bounds.max[1]}`);
  assert.ok(decalLift > floorMax, `decalLift ${decalLift} must clear the floor decals (${floorMax})`);
  for (const a of manifest.assets.filter((x) => x.class === 'item' || x.tags.includes('pickup'))) {
    assert.ok(a.bounds.min[1] >= floorTop - 1e-6, `${a.id} dips under the floor`);
    assert.ok(a.bounds.max[1] >= decalLift, `${a.id} top ${a.bounds.max[1]} is buried in the floor decals`);
  }
  for (const e of vfx.effects.filter((x) => x.runtime.anchor === 'floor')) {
    const low = Math.min(...json('vfx', `${e.id}.json`).layers.filter((l) => l.at).map((l) => l.at[1]));
    assert.ok(low >= decalLift, `${e.id}: lowest layer at y ${low}, under decalLift ${decalLift}`);
  }
});

const shaded = manifest.assets.filter((a) => json('styles', `${specOf(a.id).style}.json`).shade);
test('baked shading: every shaded asset carries COLOR_0 in [0, 1] on every primitive', () => {
  assert.ok(shaded.length > 60);
  for (const a of shaded) {
    const { json: g, accessor, floats } = readGlb(readFileSync(join(ROOT, 'out', a.file)));
    for (const m of g.meshes) for (const p of m.primitives) {
      assert.ok(p.attributes.COLOR_0 !== undefined, `${a.id}: ${m.name} has no COLOR_0`);
      const c = accessor(p.attributes.COLOR_0);
      // Round-4 tech TI4-1: normalized UNSIGNED_BYTE or UNSIGNED_SHORT VEC4, alpha 1.
      assert.ok(c.meta.type === 'VEC4' && c.meta.normalized && [5121, 5123].includes(c.meta.componentType), `${a.id}: COLOR_0 is ${c.meta.type}/${c.meta.componentType}`);
      const d = floats(p.attributes.COLOR_0);
      for (let k = 3; k < d.length; k += 4) assert.equal(d[k], 1, `${a.id}: COLOR_0 alpha ${d[k]}`);
      for (const v of d) assert.ok(v >= 0 && v <= 1, `${a.id}: COLOR_0 value ${v} outside [0, 1]`);
    }
  }
});

test('one saturated accent per object (glowing signal slots aside)', () => {
  for (const a of manifest.assets) {
    const accents = a.materials.map(slotOf).filter((k) => k && !S[k].emissive && saturation(S[k].color) > 0.45);
    assert.ok(accents.length <= 1, `${a.id}: ${accents.join(', ')}`);
  }
});

// Packs measure 0.60-0.69 on whole store shots; single flat pieces (floors, papers) can't, so the bar is per
// class: every standing prop shows a real light-to-shade range, and the prop mean must not slide back.
test('brightness spread under neutral light', () => {
  const rows = manifest.assets.map((a) => ({ id: a.id, cls: a.class, ...valueSpread(join(ROOT, 'out', a.file)) }));
  const props = rows.filter((r) => ['prop', 'structure', 'vehicle', 'hero'].includes(r.cls) && !['dock.plate', 'lamp.ceiling'].includes(r.id));
  for (const r of props) assert.ok(r.spread >= 0.1, `${r.id}: value p10-p90 ${r.p10}-${r.p90}, spread ${r.spread} under 0.1`);
  const mean = props.reduce((s, r) => s + r.spread, 0) / props.length;
  assert.ok(mean >= 0.33, `prop mean spread ${mean.toFixed(3)} under 0.33`);
});
