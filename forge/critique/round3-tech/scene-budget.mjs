// Scene performance budget check, a draft from the round-3 tech critic (T3-2, TI3-1). Not wired into npm test.
// Usage: node critique/round3-tech/scene-budget.mjs out/scenes/<id>.glb [--shadows all|viewer|extras] [--budget file.json]
// Counts what a forward renderer submits per frame from the file alone: main-pass draw calls (one per primitive per
// mesh node), triangles, materials, and an estimate of shadow-pass draws. A point light renders six cube faces and a
// spot one, each drawing only the casters inside its range, so casters are culled by the light's range sphere and,
// for point lights, by which cube faces a caster's box corners fall in. Measured in Three r187 on records-vault-night:
// 4,760 calls and 1.16M triangles with the 6 punctual lights casting (pivot NaN fixed); `--shadows viewer` estimates
// 4,423 and 1.17M, so within about 10%.
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const file = args.find((a) => a.endsWith('.glb'));
const opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args[i + 1]; };
const shadowMode = opt('--shadows', 'extras');
const BUDGET = {
  mainDraws: 250, totalDraws: 600, mainTriangles: 150000, totalTriangles: 400000, materials: 48,
  shadowLights: 2, shadowPasses: 8,
  ...(opt('--budget') ? JSON.parse(readFileSync(opt('--budget'), 'utf8')) : {}),
};

const b = readFileSync(file);
const g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
const nodes = g.nodes ?? [], meshes = g.meshes ?? [], acc = g.accessors ?? [];

const mul = (a, c) => { const o = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * c[j * 4 + k]; return o; };
const trs = (n) => {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], [tx, ty, tz] = n.translation ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
};
const apply = (m, p) => [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
const tris = (p) => (p.indices !== undefined ? acc[p.indices].count : acc[p.attributes.POSITION].count) / 3;
const isVfx = (n) => n.extras?.vfx !== undefined;

const draws = []; // { tris, corners[8] world, skinned }
const lights = [];
const L = g.extensions?.KHR_lights_punctual?.lights ?? [];
const skinnedNode = new Set(nodes.map((n, i) => (n.skin !== undefined ? i : -1)).filter((i) => i >= 0));
function walk(i, parent, vfx) {
  const n = nodes[i]; const m = mul(parent, trs(n)); const fx = vfx || isVfx(n);
  if (n.mesh !== undefined) for (const p of meshes[n.mesh].primitives) {
    const a = acc[p.attributes.POSITION];
    const lo = a.min ?? [0, 0, 0], hi = a.max ?? [0, 0, 0];
    // Skinned meshes sit at the root with identity; their bind-pose box is good enough for a budget.
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => apply(skinnedNode.has(i) ? trs({}) : m, [k & 1 ? hi[0] : lo[0], k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2]]));
    const mat = g.materials?.[p.material];
    draws.push({ tris: tris(p), corners, caster: !fx && mat?.alphaMode !== 'BLEND', skinned: skinnedNode.has(i) });
  }
  const li = n.extensions?.KHR_lights_punctual?.light;
  if (li !== undefined) {
    const d = L[li]; const pos = apply(m, [0, 0, 0]); const fwd = apply(m, [0, 0, -1]).map((v, k) => v - pos[k]);
    // all: every light; viewer: what viewer/scene-player.js does today (every punctual light but the sun);
    // extras: only lights whose extras.shadow is true (the proposed contract).
    const shadow = shadowMode === 'all' ? true : shadowMode === 'viewer' ? d.type !== 'directional' : (d.extras?.shadow ?? n.extras?.shadow ?? false);
    lights.push({ name: d.name ?? n.name, type: d.type, range: d.range ?? Infinity, pos, fwd, outer: d.spot?.outerConeAngle ?? Math.PI / 4, shadow });
  }
  for (const c of n.children ?? []) walk(c, m, fx);
}
const I = trs({});
for (const r of g.scenes[g.scene ?? 0].nodes) walk(r, I, false);

const mainDraws = draws.length, mainTris = draws.reduce((s, d) => s + d.tris, 0);
let shadowDraws = 0, shadowTris = 0, shadowPasses = 0;
const perLight = [];
// Three culls each shadow camera by the caster's bounding sphere, so this does too.
const sphere = (c) => { const ctr = [0, 1, 2].map((k) => (Math.min(...c.map((q) => q[k])) + Math.max(...c.map((q) => q[k]))) / 2); return { ctr, r: Math.max(...c.map((q) => Math.hypot(...q.map((x, k) => x - ctr[k])))) }; };
const AX = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
for (const l of lights.filter((x) => x.shadow)) {
  let ld = 0, lt = 0;
  // Skinned meshes are usually not culled at all (Three's viewer sets frustumCulled = false; their bind box is stale),
  // so they are drawn in every shadow pass: a moving character is the most expensive caster in a scene.
  const casters = draws.filter((d) => d.caster).map((d) => ({ d, s: sphere(d.corners) })).filter(({ d, s }) => d.skinned || Math.hypot(...s.ctr.map((x, k) => x - l.pos[k])) - s.r <= l.range);
  if (l.type === 'point') {
    shadowPasses += 6;
    for (const { d, s } of casters) {
      const v = s.ctr.map((x, k) => x - l.pos[k]);
      // A 90-degree face frustum: the sphere must not lie fully outside any of its four side planes.
      const hits = d.skinned ? 6 : AX.filter((a) => { const k = a.findIndex((x) => x !== 0), sg = a[k]; const along = v[k] * sg;
        return [0, 1, 2].filter((j) => j !== k).every((j) => (along - Math.abs(v[j])) / Math.SQRT2 >= -s.r) && along + s.r >= 0.1; }).length;
      ld += hits; lt += hits * d.tris;
    }
  } else if (l.type === 'spot') {
    shadowPasses += 1;
    const f = Math.hypot(...l.fwd) || 1; const dir = l.fwd.map((x) => x / f);
    // Three's spot shadow camera is a square frustum with fov = 2 x outer angle; its corners reach atan(sqrt2 tan a).
    const half = Math.atan(Math.SQRT2 * Math.tan(Math.min(l.outer, 1.5)));
    for (const { d, s } of casters) {
      const v = s.ctr.map((x, k) => x - l.pos[k]); const len = Math.hypot(...v);
      const ang = len <= s.r ? 0 : Math.acos(Math.max(-1, Math.min(1, (v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2]) / len))) - Math.asin(Math.min(1, s.r / len));
      if (d.skinned || ang <= half) { ld++; lt += d.tris; }
    }
  } else { shadowPasses += 1; for (const { d } of casters) { ld++; lt += d.tris; } }
  shadowDraws += ld; shadowTris += lt; perLight.push(`${l.name} (${l.type}): ${ld} draws`);
}
const shadowLights = lights.filter((x) => x.shadow).length;
const rows = [
  ['main-pass draw calls', mainDraws, BUDGET.mainDraws],
  ['draw calls incl. shadows (est.)', mainDraws + shadowDraws, BUDGET.totalDraws],
  ['main-pass triangles', mainTris, BUDGET.mainTriangles],
  ['triangles incl. shadows (est.)', mainTris + shadowTris, BUDGET.totalTriangles],
  ['materials', (g.materials ?? []).length, BUDGET.materials],
  ['shadow-casting lights', shadowLights, BUDGET.shadowLights],
  ['shadow passes (point 6, spot 1, sun 1)', shadowPasses, BUDGET.shadowPasses],
];
let over = 0;
console.log(`${file} (shadows: ${shadowMode})`);
for (const [k, v, max] of rows) { const bad = v > max; over += bad; console.log(`${bad ? 'OVER' : 'ok  '} ${k}: ${v.toLocaleString('en')} (budget ${max.toLocaleString('en')})`); }
if (perLight.length) console.log('  ' + perLight.join('; '));
process.exit(over ? 1 : 0);
