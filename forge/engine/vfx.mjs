// VFX kind: vfx/<id>.json -> small core-glTF mesh (layers as nodes, emissive + alpha blend, optional
// node animations) plus a manifest entry carrying the runtime params glTF cannot express.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { check } from './schema-check.mjs';
import { round5, round6, normalize } from './math.mjs';

export const VFX_ROOT = new URL('..', import.meta.url).pathname;

export const VFX_CONVENTIONS = {
  format: 'glTF 2.0 binary (.glb), core features only',
  units: 'metres, seconds',
  up: '+Y',
  front: '+Z',
  origin: 'effect anchor point',
  handedness: 'right',
  contract: 'the mesh plus the runtime params is the whole effect',
};

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
let schemaCache;
const vfxSchema = () => (schemaCache ??= readJson(join(VFX_ROOT, 'schema', 'vfx.schema.json')));

// ---------- checks the schema subset cannot express ----------

const isVec3 = (v) => Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number' && Number.isFinite(x));
const isHex = (s) => typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s);

function checkKeys(keys, duration, label, errors, valueCheck) {
  let prev = -Infinity;
  for (const k of keys) {
    const [t, v] = k;
    if (typeof t !== 'number' || t < 0 || t > duration + 1e-9) errors.push(`${label}: key time ${t} outside 0..${duration} s`);
    if (t <= prev) errors.push(`${label}: key times must strictly increase (${prev} then ${t})`);
    prev = t;
    if (valueCheck) { const e = valueCheck(v, k); if (e) errors.push(`${label}: ${e}`); }
  }
}

const RANGE = {
  opacity: [0, 1], emissive: [0, 1], visible: [0, 1], scale: [0.001, 20],
  offsetX: [-30, 30], offsetZ: [-30, 30], angleDeg: [0, 360],
};
const inRange = (prop) => (v) => (typeof v === 'number' && v >= RANGE[prop][0] && v <= RANGE[prop][1] ? null : `${prop} value ${v} outside ${RANGE[prop].join('..')}`);

export function checkVfx(spec) {
  const errors = check(vfxSchema(), spec);
  if (errors.length) return errors;
  const mats = new Set(Object.keys(spec.materials));
  const layers = new Map();
  for (const l of spec.layers) {
    if (layers.has(l.name)) errors.push(`layer ${l.name}: duplicate name`);
    layers.set(l.name, l);
    if (!mats.has(l.material)) errors.push(`layer ${l.name}: unknown material "${l.material}"`);
    if (l.innerRadius !== undefined && l.innerRadius >= l.radius) errors.push(`layer ${l.name}: innerRadius must be under radius`);
    if (l.shape === 'capsule' && l.height < 2 * l.radius) errors.push(`layer ${l.name}: capsule height must be at least 2 x radius`);
    if (l.fade && ['octahedron', 'blob', 'capsule'].includes(l.shape)) errors.push(`layer ${l.name}: fade is not supported on ${l.shape}`);
    if (l.fade?.along === 'radial' && l.shape !== 'disc') errors.push(`layer ${l.name}: radial fade needs a disc`);
    if (l.fade?.along === 'length' && l.shape !== 'cone') errors.push(`layer ${l.name}: length fade needs a cone`);
    if (l.copies && !!l.copies.radial === !!l.copies.repeat) errors.push(`layer ${l.name}: copies needs exactly one of radial or repeat`);
    if (l.copies?.repeat && !l.copies.step) errors.push(`layer ${l.name}: repeat copies need a step`);
  }
  const anims = new Set();
  for (const a of spec.animations ?? []) {
    if (anims.has(a.name)) errors.push(`animation ${a.name}: duplicate name`);
    anims.add(a.name);
    for (const [i, tr] of a.tracks.entries()) {
      const label = `animation ${a.name} track ${i}`;
      const layer = layers.get(tr.layer);
      if (!layer) { errors.push(`${label}: unknown layer "${tr.layer}"`); continue; }
      if (tr.target === 'copies' && !layer.copies) errors.push(`${label}: target copies but layer ${tr.layer} has none`);
      checkKeys(tr.keys, a.duration, label, errors, (v) => {
        if (!isVec3(v)) return 'value must be [x, y, z]';
        if (tr.path === 'scale' && v.some((s) => s < 0.001 || s > 20)) return `scale ${v} outside 0.001..20 (0 makes a singular matrix)`;
        return null;
      });
      if (tr.path === 'rotation') {
        // Quaternion LINEAR takes the short way round, so a step of 180 deg or more is ambiguous.
        for (let k = 1; k < tr.keys.length; k++) {
          const d = tr.keys[k][1].map((x, j) => Math.abs(x - tr.keys[k - 1][1][j]));
          if (Math.max(...d) >= 180) errors.push(`${label}: rotation step ${d} deg must stay under 180 per key`);
        }
      }
      if (tr.keys[0][0] !== 0) errors.push(`${label}: first key must be at t = 0`);
    }
  }
  const rt = spec.runtime;
  const known = (t) => t === '*' || layers.has(t) || mats.has(t);
  if (rt.playGltfAnimation && !anims.has(rt.playGltfAnimation)) errors.push(`runtime.playGltfAnimation: no animation "${rt.playGltfAnimation}"`);
  for (const [i, c] of (rt.curves ?? []).entries()) {
    if (!known(c.target)) errors.push(`runtime.curves[${i}]: unknown target "${c.target}"`);
    checkKeys(c.keys, rt.duration, `runtime.curves[${i}] ${c.target}.${c.property}`, errors, inRange(c.property));
  }
  for (const [i, c] of (rt.colorOverLife ?? []).entries()) {
    if (!known(c.target)) errors.push(`runtime.colorOverLife[${i}]: unknown target "${c.target}"`);
    checkKeys(c.keys, rt.duration, `runtime.colorOverLife[${i}]`, errors, (hex, k) => (isHex(hex) && typeof k[2] === 'number' && k[2] >= 0 && k[2] <= 1 ? null : 'keys are [t, "#rrggbb", alpha 0..1]'));
  }
  for (const [i, p] of (rt.particles ?? []).entries()) {
    const label = `runtime.particles[${i}]`;
    if (!layers.has(p.template)) errors.push(`${label}: template "${p.template}" is not a layer`);
    if (!p.count && !p.rate) errors.push(`${label}: needs a count (burst) or a rate`);
    if (p.lifetime[0] <= 0 || p.lifetime[0] > p.lifetime[1] || p.lifetime[1] > 30) errors.push(`${label}: lifetime must be 0 < min <= max <= 30 s`);
    if (p.speed[0] < 0 || p.speed[0] > p.speed[1] || p.speed[1] > 50) errors.push(`${label}: speed must be 0 <= min <= max <= 50 m/s`);
    if (p.sizeOverLife) checkKeys(p.sizeOverLife, 1, `${label}.sizeOverLife (life 0..1)`, errors, inRange('scale'));
    if (p.opacityOverLife) checkKeys(p.opacityOverLife, 1, `${label}.opacityOverLife (life 0..1)`, errors, inRange('opacity'));
  }
  for (const [i, b] of (rt.bindings ?? []).entries()) {
    if (!known(b.target)) errors.push(`runtime.bindings[${i}]: unknown target "${b.target}"`);
    let prev = -Infinity;
    for (const [x, v] of b.map) {
      if (x <= prev) errors.push(`runtime.bindings[${i}]: map inputs must strictly increase`);
      prev = x;
      const e = inRange(b.property)(v);
      if (e) errors.push(`runtime.bindings[${i}]: ${e}`);
    }
  }
  for (const [state, set] of Object.entries(rt.states ?? {})) {
    for (const m of Object.keys(set)) if (!mats.has(m)) errors.push(`runtime.states.${state}: unknown material "${m}"`);
  }
  if (rt.screen) checkKeys(rt.screen.keys, rt.duration, 'runtime.screen', errors, inRange('opacity'));
  for (const a of spec.animations ?? []) {
    if (rt.loop && a.loop === false) errors.push(`animation ${a.name}: runtime loops but the animation does not`);
  }
  return errors;
}

export function loadVfx(path) {
  const spec = readJson(path);
  const errors = checkVfx(spec);
  if (errors.length) throw new Error(`${path} is not a valid vfx spec:\n  ${errors.join('\n  ')}`);
  return spec;
}

// ---------- geometry (layer-local; every shape is tiny on purpose) ----------

const DEG = Math.PI / 180;

function meshBuilder() {
  const m = { pos: [], nrm: [], alpha: [], idx: [] };
  m.v = (p, n, a = 1) => { m.pos.push(...p); m.nrm.push(...n); m.alpha.push(a); return m.pos.length / 3 - 1; };
  // Orders the triangle so its winding agrees with the vertex normal (back-face culling keeps it).
  m.t = (a, b, c) => {
    const P = (i) => m.pos.slice(i * 3, i * 3 + 3);
    const [pa, pb, pc] = [P(a), P(b), P(c)];
    const e1 = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
    const e2 = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const n = m.nrm.slice(a * 3, a * 3 + 3);
    if (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] >= 0) m.idx.push(a, b, c); else m.idx.push(a, c, b);
  };
  return m;
}

const ramp = (fade, t) => (fade ? fade.from + (fade.to - fade.from) * t ** (fade.power ?? 1) : 1);

function disc(l, m) {
  const R = l.radius, r0 = l.innerRadius ?? 0, A = (l.angleDeg ?? 360) * DEG, K = l.rings ?? 1;
  const full = (l.angleDeg ?? 360) >= 360;
  const spans = [];
  if (l.dashes) {
    const step = A / l.dashes.count, duty = l.dashes.duty ?? 0.5;
    const segs = Math.max(1, Math.round(l.segments / l.dashes.count));
    for (let d = 0; d < l.dashes.count; d++) spans.push([-A / 2 + d * step, -A / 2 + d * step + step * duty, segs]);
  } else spans.push([-A / 2, A / 2, l.segments]);
  const up = [0, 1, 0];
  const fadeR = l.fade?.along === 'radial' ? l.fade : null;
  for (const [a0, a1, S] of spans) {
    const cols = full && !l.dashes ? S : S + 1;
    const ring = [];
    for (let k = 0; k <= K; k++) {
      const t = k / K, r = r0 + (R - r0) * t, alpha = ramp(fadeR, t);
      if (r === 0) { ring.push(Array(cols).fill(m.v([0, 0, 0], up, alpha))); continue; }
      const row = [];
      for (let s = 0; s < cols; s++) {
        const th = a0 + ((a1 - a0) * s) / S;
        row.push(m.v([r * Math.sin(th), 0, r * Math.cos(th)], up, alpha));
      }
      ring.push(row);
    }
    for (let k = 0; k < K; k++) {
      for (let s = 0; s < S; s++) {
        const s1 = (s + 1) % cols;
        const [a, b, c, d] = [ring[k][s], ring[k][s1], ring[k + 1][s1], ring[k + 1][s]];
        if (a === b) m.t(a, c, d); else { m.t(a, b, c); m.t(a, c, d); }
      }
    }
  }
}

function cone(l, m) {
  const L = l.length, R = l.radius, r0 = l.radiusStart ?? 0, S = l.segments, K = l.rings ?? 1;
  const slope = (R - r0) / L;
  const fadeL = l.fade?.along === 'length' ? l.fade : null;
  const rows = [];
  for (let k = 0; k <= K; k++) {
    const t = k / K, z = L * t, r = r0 + (R - r0) * t, row = [];
    for (let s = 0; s < S; s++) {
      const ph = (2 * Math.PI * s) / S, c = Math.cos(ph), sn = Math.sin(ph);
      row.push(m.v([r * c, r * sn, z], normalize([c, sn, -slope]), ramp(fadeL, t)));
    }
    rows.push(row);
  }
  for (let k = 0; k < K; k++) {
    for (let s = 0; s < S; s++) {
      const s1 = (s + 1) % S;
      if (k === 0 && r0 === 0) { m.t(rows[0][s], rows[1][s], rows[1][s1]); continue; }
      m.t(rows[k][s], rows[k][s1], rows[k + 1][s1]);
      m.t(rows[k][s], rows[k + 1][s1], rows[k + 1][s]);
    }
  }
}

const planePoint = (plane, a, b) => (plane === 'xz' ? [a, 0, b] : [a, b, 0]);
const planeNormal = (plane) => (plane === 'xz' ? [0, 1, 0] : [0, 0, 1]);

function quad(l, m) {
  const [w, h] = l.size, n = planeNormal(l.plane);
  const nu = l.fade?.along === 'u' ? (l.rings ?? 1) : 1;
  const nv = l.fade?.along === 'v' ? (l.rings ?? 1) : 1;
  const grid = [];
  for (let j = 0; j <= nv; j++) {
    const row = [];
    for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv;
      const t = l.fade?.along === 'u' ? u : v;
      row.push(m.v(planePoint(l.plane, -w / 2 + w * u, -h / 2 + h * v), n, ramp(l.fade, t)));
    }
    grid.push(row);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    m.t(grid[j][i], grid[j][i + 1], grid[j + 1][i + 1]);
    m.t(grid[j][i], grid[j + 1][i + 1], grid[j + 1][i]);
  }
}

// Ear clipping: footprints and chevrons are concave, so a fan would overlap itself.
function polygon(l, m) {
  const pts = l.points, n = planeNormal(l.plane);
  let area = 0;
  for (let i = 0; i < pts.length; i++) { const [a, b] = pts[i], [c, d] = pts[(i + 1) % pts.length]; area += a * d - c * b; }
  const ccw = area > 0;
  const [minA, maxA] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))];
  const [minB, maxB] = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
  const ids = pts.map(([a, b]) => {
    const t = l.fade?.along === 'u' ? (a - minA) / (maxA - minA || 1) : (b - minB) / (maxB - minB || 1);
    return m.v(planePoint(l.plane, a, b), n, ramp(l.fade, t));
  });
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const inside = (p, a, b, c) => cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  let ring = pts.map((_, i) => i);
  if (!ccw) ring.reverse();
  let guard = 0;
  while (ring.length > 3 && guard++ < 1000) {
    let clipped = false;
    for (let i = 0; i < ring.length; i++) {
      const ia = ring[(i + ring.length - 1) % ring.length], ib = ring[i], ic = ring[(i + 1) % ring.length];
      const [a, b, c] = [pts[ia], pts[ib], pts[ic]];
      if (cross(a, b, c) <= 1e-12) continue;
      if (ring.some((j) => j !== ia && j !== ib && j !== ic && inside(pts[j], a, b, c))) continue;
      m.t(ids[ia], ids[ib], ids[ic]);
      ring.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) throw new Error(`layer ${l.name}: polygon is self-intersecting or degenerate`);
  }
  m.t(ids[ring[0]], ids[ring[1]], ids[ring[2]]);
}

function flatTris(tris, m) {
  for (const [a, b, c] of tris) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = normalize([e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]);
    const ctr = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    // Closed convex shapes centred on the origin: the outward normal points away from the centre.
    if (n[0] * ctr[0] + n[1] * ctr[1] + n[2] * ctr[2] < 0) n = n.map((x) => -x);
    m.t(m.v(a, n), m.v(b, n), m.v(c, n));
  }
}

function octahedron(l, m) {
  const r = l.radius, h = l.height / 2;
  const top = [0, h, 0], bot = [0, -h, 0];
  const eq = [[r, 0, 0], [0, 0, r], [-r, 0, 0], [0, 0, -r]];
  const tris = [];
  for (let i = 0; i < 4; i++) { const a = eq[i], b = eq[(i + 1) % 4]; tris.push([top, a, b], [bot, b, a]); }
  flatTris(tris, m);
}

function blob(l, m) {
  const p = (1 + Math.sqrt(5)) / 2, sy = l.scaleY ?? 1;
  const raw = [[-1, p, 0], [1, p, 0], [-1, -p, 0], [1, -p, 0], [0, -1, p], [0, 1, p], [0, -1, -p], [0, 1, -p], [p, 0, -1], [p, 0, 1], [-p, 0, -1], [-p, 0, 1]];
  const v = raw.map((q) => { const n = normalize(q); return [n[0] * l.radius, n[1] * l.radius * sy, n[2] * l.radius]; });
  const f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  flatTris(f.map((t) => t.map((i) => v[i])), m);
}

function capsule(l, m) {
  const r = l.radius, half = l.height / 2 - r, S = l.segments, H = 3;
  const rows = [];
  // Rings from the top pole to the bottom pole; the two hemispheres share the cylinder's rim rows.
  const lat = [];
  for (let i = 0; i <= H; i++) lat.push([Math.PI / 2 - (i * Math.PI) / 2 / H, half]);
  for (let i = 0; i <= H; i++) lat.push([-(i * Math.PI) / 2 / H, -half]);
  for (const [phi, cy] of lat) {
    const row = [];
    for (let s = 0; s < S; s++) {
      const th = (2 * Math.PI * s) / S;
      const n = [Math.cos(phi) * Math.sin(th), Math.sin(phi), Math.cos(phi) * Math.cos(th)];
      row.push(m.v([n[0] * r, cy + n[1] * r, n[2] * r], normalize(n.map((x) => (Math.abs(x) < 1e-12 ? 0 : x)))));
    }
    rows.push(row);
  }
  for (let k = 0; k < rows.length - 1; k++) {
    for (let s = 0; s < S; s++) {
      const s1 = (s + 1) % S;
      const [a, b, c, d] = [rows[k][s], rows[k][s1], rows[k + 1][s1], rows[k + 1][s]];
      if (k !== 0) m.t(a, b, c);
      if (k !== rows.length - 2) m.t(a, c, d);
    }
  }
}

const SHAPES = { disc, cone, quad, polygon, octahedron, blob, capsule };

export function layerMesh(l) {
  const m = meshBuilder();
  SHAPES[l.shape](l, m);
  return {
    positions: new Float32Array(m.pos.map(round5)),
    normals: new Float32Array(m.nrm.map(round6)),
    alphas: l.fade ? m.alpha.map(round5) : null,
    indices: new Uint16Array(m.idx),
  };
}

// ---------- transforms ----------

function quatEuler([x, y, z] = [0, 0, 0]) {
  // X, then Y, then Z about fixed axes: q = qz * qy * qx.
  const h = (d) => (d * DEG) / 2;
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(h(x)), Math.sin(h(x)), Math.cos(h(y)), Math.sin(h(y)), Math.cos(h(z)), Math.sin(h(z))];
  return [
    sx * cy * cz - cx * sy * sz,
    cx * sy * cz + sx * cy * sz,
    cx * cy * sz - sx * sy * cz,
    cx * cy * cz + sx * sy * sz,
  ];
}

function rotateByQuat(q, v) {
  const [x, y, z, w] = q;
  const uv = [y * v[2] - z * v[1], z * v[0] - x * v[2], x * v[1] - y * v[0]];
  const uuv = [y * uv[2] - z * uv[1], z * uv[0] - x * uv[2], x * uv[1] - y * uv[0]];
  return [v[0] + 2 * (w * uv[0] + uuv[0]), v[1] + 2 * (w * uv[1] + uuv[1]), v[2] + 2 * (w * uv[2] + uuv[2])];
}
const applyTRS = (trs, p) => {
  const s = trs.scale ?? [1, 1, 1];
  const r = rotateByQuat(trs.rotation ?? [0, 0, 0, 1], [p[0] * s[0], p[1] * s[1], p[2] * s[2]]);
  const t = trs.translation ?? [0, 0, 0];
  return [r[0] + t[0], r[1] + t[1], r[2] + t[2]];
};

// Deterministic per-copy jitter in [-1, 1]; no random source so builds are byte-stable.
function hash01(i, k) {
  let h = (i * 374761393 + k * 668265263) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 0xffffffff * 2 - 1;
}

// ---------- scene graph + glTF ----------

const srgbToLinear = (hex) => [1, 3, 5].map((i) => {
  const c = parseInt(hex.slice(i, i + 2), 16) / 255;
  return round5(c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
});

function buildGraph(spec) {
  // Godot and Unreal rename dotted names, so the root and scene take the id with `_`; extras.forge.vfx keeps the dotted id.
  const nodes = [{ name: spec.id.replace(/\./g, '_'), children: [], extras: { forge: { vfx: spec.id, category: spec.category } } }];
  const layerInfo = new Map();
  const meshes = [];
  const usedMats = [];
  for (const l of spec.layers) {
    if (!usedMats.includes(l.material)) usedMats.push(l.material);
    const mesh = layerMesh(l);
    meshes.push({ name: l.name, layer: l, mesh, material: usedMats.indexOf(l.material) });
    const meshIndex = meshes.length - 1;
    const layerNode = { name: l.name, extras: { forge: { layer: l.name, material: l.material } } };
    if (l.at) layerNode.translation = l.at.map(round5);
    if (l.rot) layerNode.rotation = quatEuler(l.rot).map(round6);
    nodes.push(layerNode);
    const li = nodes.length - 1;
    nodes[0].children.push(li);
    const copies = [];
    if (!l.copies) layerNode.mesh = meshIndex;
    else {
      const n = l.copies.radial ?? l.copies.repeat;
      layerNode.children = [];
      for (let i = 0; i < n; i++) {
        const pivot = { name: `${l.name}_pivot${i}` };
        if (l.copies.radial) pivot.rotation = quatEuler([0, (l.copies.startDeg ?? 0) + (i * 360) / n, 0]).map(round6);
        const t = (l.copies.step ?? [0, 0, 0]).map((s, k) => s * i + (l.copies.jitter?.[k] ?? 0) * hash01(i, k));
        if (t.some((v) => v !== 0)) pivot.translation = t.map(round5);
        nodes.push(pivot);
        const pi = nodes.length - 1;
        layerNode.children.push(pi);
        nodes.push({ name: `${l.name}_${i}`, mesh: meshIndex });
        nodes[pi].children = [nodes.length - 1];
        copies.push(nodes.length - 1);
      }
    }
    layerInfo.set(l.name, { node: li, copies, layer: l });
  }
  return { nodes, meshes, usedMats, layerInfo };
}

function animationTracks(spec, layerInfo) {
  return (spec.animations ?? []).map((a) => ({
    name: a.name,
    duration: a.duration,
    loop: a.loop ?? spec.runtime.loop,
    tracks: a.tracks.map((tr) => {
      const info = layerInfo.get(tr.layer);
      const toLayer = (tr.target ?? 'layer') === 'layer';
      const base = toLayer ? info.layer.at ?? [0, 0, 0] : [0, 0, 0];
      const values = tr.keys.map(([, v]) => {
        if (tr.path === 'translation') return v.map((x, k) => round5(x + base[k]));
        if (tr.path === 'scale') return v.map(round5);
        return quatEuler(v).map(round6);
      });
      // Keep consecutive quaternions in one hemisphere so LINEAR (nlerp/slerp) turns the intended way.
      if (tr.path === 'rotation') for (let i = 1; i < values.length; i++) {
        const d = values[i].reduce((s, x, k) => s + x * values[i - 1][k], 0);
        if (d < 0) values[i] = values[i].map((x) => round6(-x));
      }
      return {
        nodes: toLayer ? [info.node] : info.copies,
        path: tr.path,
        interpolation: tr.interpolation ?? 'LINEAR',
        times: tr.keys.map(([t]) => round5(t)),
        values,
      };
    }),
  }));
}

function writeVfxGlb(spec, graph, anims) {
  const chunks = [];
  let byteLength = 0;
  const bufferViews = [], accessors = [];
  const pad4 = (n) => (4 - (n % 4)) % 4;
  function accessor(typed, type, target, bounds) {
    const bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
    const view = { buffer: 0, byteOffset: byteLength, byteLength: bytes.length };
    if (target) view.target = target;
    bufferViews.push(view);
    chunks.push(bytes);
    byteLength += bytes.length;
    const p = pad4(byteLength);
    if (p) { chunks.push(new Uint8Array(p)); byteLength += p; }
    const size = { SCALAR: 1, VEC3: 3, VEC4: 4 }[type];
    const acc = { bufferView: bufferViews.length - 1, componentType: typed instanceof Float32Array ? 5126 : 5123, count: typed.length / size, type };
    if (bounds) {
      acc.min = Array(size).fill(Infinity);
      acc.max = Array(size).fill(-Infinity);
      for (let i = 0; i < typed.length; i++) {
        acc.min[i % size] = Math.min(acc.min[i % size], typed[i]);
        acc.max[i % size] = Math.max(acc.max[i % size], typed[i]);
      }
    }
    accessors.push(acc);
    return accessors.length - 1;
  }

  const blended = new Set(graph.meshes.filter((m) => m.mesh.alphas).map((m) => m.layer.material));
  const materials = graph.usedMats.map((name) => {
    const m = spec.materials[name];
    const lin = srgbToLinear(m.color);
    const opacity = m.opacity ?? 1;
    const mat = {
      name,
      pbrMetallicRoughness: {
        baseColorFactor: [...lin.map((c) => round5(c * (m.lit ?? 0))), opacity],
        metallicFactor: 0,
        roughnessFactor: 1,
      },
      emissiveFactor: lin.map((c) => round5(c * (m.emissive ?? 1))),
      doubleSided: m.doubleSided ?? true,
      extras: { forge: { vfx: { blend: m.blend ?? 'alpha', depthWrite: true, color: m.color } } },
    };
    // Only blended materials skip the depth buffer; an opaque one that skipped it would be drawn over by the floor.
    if (opacity < 1 || blended.has(name)) {
      mat.alphaMode = 'BLEND';
      mat.extras.forge.vfx.depthWrite = spec.runtime.depthWrite ?? false;
    }
    return mat;
  });

  const meshes = graph.meshes.map(({ name, mesh, material }) => {
    const attributes = {
      POSITION: accessor(mesh.positions, 'VEC3', 34962, true),
      NORMAL: accessor(mesh.normals, 'VEC3', 34962, false),
    };
    if (mesh.alphas) {
      const c = new Float32Array(mesh.alphas.length * 4);
      mesh.alphas.forEach((a, i) => c.set([1, 1, 1, a], i * 4));
      attributes.COLOR_0 = accessor(c, 'VEC4', 34962, false);
    }
    return { name, primitives: [{ attributes, indices: accessor(mesh.indices, 'SCALAR', 34963, false), material, mode: 4 }] };
  });

  const animations = anims.map((a) => {
    const samplers = [], channels = [];
    for (const tr of a.tracks) {
      const input = accessor(new Float32Array(tr.times), 'SCALAR', undefined, true);
      const output = accessor(new Float32Array(tr.values.flat()), tr.path === 'rotation' ? 'VEC4' : 'VEC3', undefined, false);
      samplers.push({ input, output, interpolation: tr.interpolation });
      for (const node of tr.nodes) channels.push({ sampler: samplers.length - 1, target: { node, path: tr.path } });
    }
    return { name: a.name, samplers, channels, extras: { forge: { loop: a.loop, duration: a.duration } } };
  });

  const json = {
    asset: { version: '2.0', generator: 'asset-forge vfx' },
    scene: 0,
    scenes: [{ name: spec.id.replace(/\./g, '_'), nodes: [0] }],
    nodes: graph.nodes,
    meshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength }],
  };
  if (animations.length) json.animations = animations;

  const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const jsonLen = jsonBytes.length + pad4(jsonBytes.length);
  const total = 12 + 8 + jsonLen + 8 + byteLength;
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, total, true);
  dv.setUint32(12, jsonLen, true);
  dv.setUint32(16, 0x4e4f534a, true);
  out.set(jsonBytes, 20);
  out.fill(0x20, 20 + jsonBytes.length, 20 + jsonLen);
  let o = 20 + jsonLen;
  dv.setUint32(o, byteLength, true);
  dv.setUint32(o + 4, 0x004e4942, true);
  o += 8;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

// World-space bounds of every mesh vertex, with optional per-node TRS overrides (animation samples).
function sceneBounds(graph, override = new Map()) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const walk = (ni, chain) => {
    const n = graph.nodes[ni];
    const trs = { translation: n.translation, rotation: n.rotation, scale: n.scale, ...(override.get(ni) ?? {}) };
    const next = [trs, ...chain];
    if (n.mesh !== undefined) {
      const p = graph.meshes[n.mesh].mesh.positions;
      for (let i = 0; i < p.length; i += 3) {
        let q = [p[i], p[i + 1], p[i + 2]];
        for (const t of next) q = applyTRS(t, q);
        for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], q[k]); max[k] = Math.max(max[k], q[k]); }
      }
    }
    for (const c of n.children ?? []) walk(c, next);
  };
  walk(0, []);
  return { min: min.map(round5), max: max.map(round5) };
}

function sampleTrack(tr, t) {
  const ts = tr.times;
  if (t <= ts[0]) return tr.values[0];
  if (t >= ts[ts.length - 1]) return tr.values[ts.length - 1];
  let i = 0;
  while (ts[i + 1] < t) i++;
  if (tr.interpolation === 'STEP') return tr.values[i];
  const u = (t - ts[i]) / (ts[i + 1] - ts[i]);
  const v = tr.values[i].map((x, k) => x + (tr.values[i + 1][k] - x) * u);
  return tr.path === 'rotation' ? normalize4(v) : v;
}
const normalize4 = (q) => { const l = Math.hypot(...q) || 1; return q.map((x) => x / l); };

function animatedBounds(graph, anims, rest) {
  const min = [...rest.min], max = [...rest.max];
  for (const a of anims) {
    const times = [...new Set(a.tracks.flatMap((tr) => tr.times))];
    // Extra midpoints catch rotations that sweep past an axis between keys.
    for (let i = 0; i < 16; i++) times.push((a.duration * i) / 16);
    for (const t of times) {
      const ov = new Map();
      for (const tr of a.tracks) for (const n of tr.nodes) ov.set(n, { ...(ov.get(n) ?? {}), [tr.path]: sampleTrack(tr, t) });
      const b = sceneBounds(graph, ov);
      for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], b.min[k]); max[k] = Math.max(max[k], b.max[k]); }
    }
  }
  return { min: min.map(round5), max: max.map(round5) };
}

export function buildVfx(spec) {
  const errors = checkVfx(spec);
  if (errors.length) throw new Error(`${spec.id}: ${errors.join('; ')}`);
  const graph = buildGraph(spec);
  const anims = animationTracks(spec, graph.layerInfo);
  const glb = writeVfxGlb(spec, graph, anims);
  const meshTris = graph.meshes.map((m) => m.mesh.indices.length / 3);
  const triangles = graph.nodes.reduce((n, node) => n + (node.mesh !== undefined ? meshTris[node.mesh] : 0), 0);
  const bounds = sceneBounds(graph);
  const entry = {
    id: spec.id,
    label: spec.label,
    file: `vfx/${spec.id}.glb`,
    category: spec.category,
    tags: spec.tags ?? [],
    size: { yMin: 0, zMin: -spec.size.d / 2, ...spec.size },
    bounds,
    boundsAnimated: animatedBounds(graph, anims, bounds),
    triangles,
    layers: spec.layers.map((l) => ({
      name: l.name, material: l.material, shape: l.shape,
      nodes: graph.layerInfo.get(l.name).copies.length ? graph.layerInfo.get(l.name).copies.map((i) => graph.nodes[i].name) : [l.name],
    })),
    materials: graph.usedMats.map((name) => {
      const m = spec.materials[name];
      return {
        name, color: m.color, opacity: m.opacity ?? 1, emissive: m.emissive ?? 1, blend: m.blend ?? 'alpha',
        alphaMode: m.opacity < 1 || graph.meshes.some((x) => x.mesh.alphas && x.layer.material === name) ? 'BLEND' : 'OPAQUE',
        ...(m.token ? { token: m.token } : {}),
      };
    }),
    gltfAnimations: anims.map((a) => ({ name: a.name, duration: a.duration, loop: a.loop })),
    runtime: spec.runtime,
    sha256: createHash('sha256').update(glb).digest('hex'),
  };
  if (!entry.label) delete entry.label;
  return { glb, entry };
}
