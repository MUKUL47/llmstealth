// Readability rules from the art critic's round 1 (critique/round1-art.md, A1-1..A1-11, AI-1, AI-2, AI-5):
// palette value bands and contrast, interactable signal badges seen from above, pickup read size, cut-ready kit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readGlb } from './glb-read.mjs';
import { luminance, contrast, deltaE, saturation } from './color.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const json = (...p) => JSON.parse(readFileSync(join(ROOT, ...p), 'utf8'));
const palette = json('palettes', 'llm-stealth.json');
const S = palette.slots;
const manifest = json('out', 'manifest.json');
const NIGHT_BG = '#0b0e14';
const floors = Object.keys(S).filter((k) => k.startsWith('floor.') && k !== 'floor.grid');
const signals = Object.keys(S).filter((k) => k.startsWith('sig.'));
const brightestFloor = floors.reduce((a, b) => (luminance(S[a].color) >= luminance(S[b].color) ? a : b));

test('palette: metallicFactor 0 everywhere (no environment map in the game; metal faces go dark)', () => {
  for (const [k, v] of Object.entries(S)) assert.ok(!v.metallic, `${k}: metallic ${v.metallic}; use a lower roughness for the metal look`);
});

test('palette: floors stand off the night background and differ from each other', () => {
  for (const f of floors) assert.ok(contrast(S[f].color, NIGHT_BG) >= 1.5, `${f} ${S[f].color} is ${contrast(S[f].color, NIGHT_BG).toFixed(2)}:1 on the background, under 1.5`);
  for (let i = 0; i < floors.length; i++) for (let j = i + 1; j < floors.length; j++) {
    const d = deltaE(S[floors[i]].color, S[floors[j]].color);
    assert.ok(d >= 0.015, `${floors[i]} and ${floors[j]} are ${d.toFixed(3)} apart in OKLab, under 0.015`);
  }
});

// Loop 1 (art #6) reverses round 4's darker coping: the tops are a step lighter than the faces, so walls and cut
// stubs read as form with a lit top instead of one flat slate value; a step, not a light wire outline.
test('palette: walls are dark faces with a coping one step lighter', () => {
  assert.ok(luminance(S['wall.face'].color) <= 0.08, 'wall.face must be dark');
  const c = contrast(S['wall.cap'].color, S['wall.face'].color);
  assert.ok(luminance(S['wall.cap'].color) > luminance(S['wall.face'].color), 'wall.cap must be lighter than wall.face');
  assert.ok(c >= 1.25 && c <= 1.8, `wall.cap is ${c.toFixed(2)}:1 over wall.face, outside 1.25-1.8`);
  assert.ok(luminance(S['cut.cap'].color) < Math.min(...floors.map((f) => luminance(S[f].color))), 'cut.cap (poché) must be darker than every floor');
});

test('palette: signal hues glow and stand out on every floor and on wall faces', () => {
  for (const k of ['sig.key', 'sig.switch', 'sig.lure', 'sig.hide', 'sig.doc', 'sig.locked', 'sig.objective', 'sig.use', 'sig.exit']) assert.ok(S[k], `${k} missing`);
  for (const k of signals) {
    assert.ok(S[k].emissive > 0, `${k} must be emissive`);
    for (const f of [...floors, 'wall.face']) assert.ok(contrast(S[k].color, S[f].color) >= 2.5, `${k} on ${f}: ${contrast(S[k].color, S[f].color).toFixed(2)}:1, under 2.5`);
  }
});

// Colour is reserved for meaning (art direction: materials dark, saturation at most 0.4).
const MEANING = /^(sig|lit|role|char|exit|cable|civ|skin|hair|uniform|thief|rubber|window|glass|foliage|fabric)\b/;
const WARM = /^(wood|cardboard|door|clay|paint)\b/;
test('palette: material colours stay calm', () => {
  for (const [k, v] of Object.entries(S)) {
    if (MEANING.test(k)) continue;
    // Base material tokens come from the game (up to 0.45); edge accents must stay calmer than the bodies (A1-13).
    // Warm KayKit-style woods and card (round 4, VI4-7) may run warmer than the rest.
    const cap = WARM.test(k) ? 0.62 : k.endsWith('.edge') ? 0.35 : 0.45;
    assert.ok(saturation(v.color) <= cap, `${k} ${v.color}: saturation ${saturation(v.color).toFixed(2)} over ${cap}`);
  }
});

test('palette: variants only recolour slots that exist', () => {
  for (const [name, v] of Object.entries(palette.variants ?? {})) for (const slot of Object.keys(v.slots)) assert.ok(S[slot], `variant ${name}: no slot ${slot}`);
});

// World-space faces per node, rest pose.
function trs(n) {
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], t = n.translation ?? [0, 0, 0], [a, b, c] = n.scale ?? [1, 1, 1];
  return [a * (1 - 2 * (y * y + z * z)), a * 2 * (x * y + z * w), a * 2 * (x * z - y * w), 0, b * 2 * (x * y - z * w), b * (1 - 2 * (x * x + z * z)), b * 2 * (y * z + x * w), 0,
    c * 2 * (x * z + y * w), c * 2 * (y * z - x * w), c * (1 - 2 * (x * x + y * y)), 0, t[0], t[1], t[2], 1];
}
const mul = (A, B) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += A[k * 4 + r] * B[c * 4 + k]; return o; };
function prims(entry) {
  const { json: g, accessor } = readGlb(readFileSync(join(ROOT, 'out', entry.file)));
  const out = [];
  const walk = (i, m, hidden) => {
    const n = g.nodes[i];
    const mm = mul(m, trs(n));
    const h = hidden || (entry.cut?.nodes ?? []).includes(n.extras?.forge?.pivot);
    if (n.mesh !== undefined) for (const p of g.meshes[n.mesh].primitives) {
      const pos = accessor(p.attributes.POSITION).data, nrm = accessor(p.attributes.NORMAL).data;
      const w = [], ny = [];
      for (let k = 0; k < pos.length; k += 3) {
        w.push([0, 1, 2].map((r) => mm[r] * pos[k] + mm[4 + r] * pos[k + 1] + mm[8 + r] * pos[k + 2] + mm[12 + r]));
        ny.push(mm[1] * nrm[k] + mm[5] * nrm[k + 1] + mm[9] * nrm[k + 2]);
      }
      out.push({ slot: g.materials[p.material].extras.forge.slot, w, ny, inCut: h });
    }
    for (const c of n.children ?? []) walk(c, mm, h);
  };
  walk(g.scenes[0].nodes[0], trs({}), false);
  return out;
}

const assets = manifest.assets;
// Identity cues that must survive the cut (A1-12, A2-4): the taped locker's X and number.
const KEEP = { 'locker.taped': ['paper'] };
// Stairs stay whole: their treads are the floor the player walks on.
// A piece hung high (the iso lamp stub, min 2.4 m) covers no one from the floor up; scene-cli blocks only below 1 m too.
const isTall = (a) => a.bounds.max[1] > 1.6 && a.bounds.min[1] < 1 && ['kit', 'structure', 'prop'].includes(a.class) && !a.tags.some((t) => ['floor', 'stairs'].includes(t));

for (const a of assets) {
  test(`${a.id}: readability`, () => {
    const ps = prims(a);
    if (a.tags.includes('interactive')) assert.ok(a.signal, 'interactive assets need a signal class (A1-1)');
    if (a.signal) {
      const top = ps.filter((p) => p.slot === `sig.${a.signal}` && p.ny.some((y) => y >= 0.7));
      assert.ok(top.length, `no sig.${a.signal} face visible from above`);
      if (a.cut) assert.ok(top.some((p) => !p.inCut), `sig.${a.signal} must also show on the stub when cut (floor badge)`);
    }
    if (a.tags.includes('pickup')) {
      const longest = Math.max(...[0, 1, 2].map((k) => a.bounds.max[k] - a.bounds.min[k]));
      assert.ok(longest >= 0.2 - 1e-6, `pickup longest side ${longest} m, under the 0.2 m read size (A1-11)`);
    }
    if (isTall(a)) assert.ok(a.cut || a.iso?.hide || a.proxy, 'tall kit, structures and props need a cut node, iso.hide or a play proxy (A1-5)');
    if (a.cut) {
      for (const p of ps) if (!p.inCut) for (const v of p.w) assert.ok(v[1] <= a.cut.at + 0.003, `${p.slot} rises to ${v[1]} above the cut at ${a.cut.at} outside the cut nodes`);
      const stub = ps.some((p) => !p.inCut && p.w.some((v) => v[1] > 0.05));
      const cap = a.cut.cap ?? 'cut.cap';
      // 'own' caps (round 4, A4-2) carry each cut solid's slot: look for an up-facing stub face at the cut height.
      if (stub && cap === 'own') assert.ok(ps.some((p) => !p.inCut && p.w.some((v, i) => Math.abs(v[1] - a.cut.at) < 0.003 && p.ny[i] > 0.9)), 'cut stub has no cap face');
      else if (stub) assert.ok(ps.some((p) => p.slot === cap && !p.inCut), `cut stub has no ${cap} face`);
      // Cut walls keep the 2D plan's light wall line (A2-4): the stub cap is wall.cap, never the background poché.
      if (a.class === 'kit' && a.tags.includes('wall')) assert.equal(cap, 'wall.cap', 'wall stubs are capped in wall.cap');
      // What the camera keeps of a cut asset (A2-4, AI2-2): its signal and its identity slots.
      for (const k of [...(a.signal ? [`sig.${a.signal}`] : []), ...(KEEP[a.id] ?? [])]) assert.ok(a.cut.stub.includes(k), `${k} is lost when cut (stub keeps ${a.cut.stub.join(', ')})`);
    }
    // A dark prop needs a light rim to separate it from the floor (A1-3).
    if (!['kit', 'item'].includes(a.class) && !a.tags.some((t) => ['flat', 'decal', 'ceiling', 'overhead'].includes(t))) {
      const best = Math.max(...a.materials.map((m) => Object.keys(S).find((k) => k.replace(/\./g, '_') === m)).map((k) => contrast(S[k].color, S[brightestFloor].color)));
      assert.ok(best >= 2, `no slot reaches 2:1 on ${brightestFloor} (best ${best.toFixed(2)}): add a light edge`);
    }
  });
}
