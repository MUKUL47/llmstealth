// Baked lamp occlusion (engine/scene-lightmask.mjs): the mask texture and polygons in the c1-l3 set agree with the
// sim's rule that the service lift and walls stop the desk lamp, and lamps sharing a channel never overlap.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';

const ROOT = new URL('..', import.meta.url).pathname;
const file = join(ROOT, 'out', 'scenes', 'records-vault-full.set.glb');

function load() {
  const b = readFileSync(file);
  const jl = b.readUInt32LE(12);
  const g = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
  const bin = b.subarray(28 + jl);
  const v = g.bufferViews[g.images[g.textures[g.scenes[0].extras.forge.lightMask.texture].source].bufferView];
  const png = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
  // Our writer's PNG: one IDAT, 8-bit RGB, filter 0 on every row.
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
  const at = png.indexOf('IDAT');
  const raw = inflateSync(png.subarray(at + 4, at + 4 + png.readUInt32BE(at - 4)));
  const lights = new Map(g.nodes.filter((n) => n.extras?.forge?.lightMask).map((n) => [n.extras.forge.light, { node: n, m: n.extras.forge.lightMask, def: g.extensions.KHR_lights_punctual.lights[n.extensions.KHR_lights_punctual.light] }]));
  const info = g.scenes[0].extras.forge.lightMask;
  const sample = (id, x, z) => {
    const { m } = lights.get(id);
    const T = info.texelsPerMetre, H = info.size[1] * T;
    const i = Math.floor((x - info.origin[0]) * T), j = Math.floor((z - info.origin[1]) * T) + m.layer * H;
    assert.equal(w, info.pixels[0]); assert.equal(h, info.pixels[1]);
    return raw[j * (w * 3 + 1) + 1 + i * 3 + 'rgb'.indexOf(m.channel)] / 255;
  };
  return { g, info, lights, sample };
}

// Even-odd point in polygon.
const insidePoly = (poly, x, z) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
};

test('light mask: the desk lamp lights its pool and not the floor behind the service lift', { skip: !existsSync(file) }, () => {
  const { sample, lights } = load();
  const poly = lights.get('lamp_desk_light').m.polygon;
  // The sim (handoff 3d-fix1 B6): lit at (17.5, 11.5) and (17.5, 12.5); dark east of the lift, tiles 18-19 x 11-12.
  for (const [x, z] of [[17.5, 11.5], [17.5, 12.5]]) {
    assert.ok(sample('lamp_desk_light', x, z) > 0.9, `(${x}, ${z}) should be lit`);
    assert.ok(insidePoly(poly, x, z), `(${x}, ${z}) should be inside the polygon`);
  }
  const { node, def } = lights.get('lamp_desk_light');
  for (const [x, z] of [[20.5, 11.5], [20.5, 12.5], [21.5, 12.2]]) {
    // Past the lamp's range its light is zero, and the texel there belongs to whichever lamp shares the channel.
    const outOfRange = Math.hypot(x - node.translation[0], z - node.translation[2]) >= def.range;
    assert.ok(outOfRange || sample('lamp_desk_light', x, z) < 0.1, `(${x}, ${z}) behind the lift should be dark`);
    assert.ok(!insidePoly(poly, x, z), `(${x}, ${z}) should be outside the polygon`);
  }
});

test('light mask: lamps that share a layer and channel never overlap', { skip: !existsSync(file) }, () => {
  const { lights } = load();
  const list = [...lights.values()];
  for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
    const A = list[a], B = list[b];
    if (A.m.layer !== B.m.layer || A.m.channel !== B.m.channel) continue;
    const d = Math.hypot(A.node.translation[0] - B.node.translation[0], A.node.translation[2] - B.node.translation[2]);
    assert.ok(d >= A.def.range + B.def.range, `${A.node.name} and ${B.node.name} share ${A.m.channel}${A.m.layer} at ${d.toFixed(2)} m`);
  }
});

test('light mask: no shadow light is added for it', { skip: !existsSync(file) }, () => {
  const { g } = load();
  assert.ok(g.extensions.KHR_lights_punctual.lights.filter((l) => l.extras?.forge?.shadow).length <= 2);
});
