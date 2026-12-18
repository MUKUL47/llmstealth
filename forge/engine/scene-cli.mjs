#!/usr/bin/env node
// Scene export: scenes/<id>.json -> out/scenes/<id>.glb plus out/scenes/scenes.json.
//   node engine/scene-cli.mjs [ids...] [--allow-over]   (default: every scene in scenes/)
// One glTF 2.0 scene that copies in the built assets from out/, keeps their pivot, cut and socket nodes, skins each
// character on its own joint tree, bakes every character clip, patrol, hand pose and effect animation into one
// looping animation named after the scene, and writes lights as KHR_lights_punctual (the only extension: core glTF
// has no lights) and cameras as core cameras.
// Runtime cost is part of the contract (round-3 tech critique T3-2): static meshes are merged per room cell and
// material, only lights marked castShadow cast, characters carry bounds padded for their animation, and the build
// refuses a scene over the budget in engine/scene-budget.mjs (--allow-over, or the spec's `budget`, to debug).
// Every forge value on a node, light or scene sits under extras.forge: loaders own plain keys (Three r187 reads
// extras.pivot as its own pivot vector).
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { check } from './schema-check.mjs';
import { FORGE_VERSION, quantColour } from './gltf.mjs';
import { sceneBudget, DEFAULT_BUDGET, PLAY_MARGIN } from './scene-budget.mjs';
import { bakeSceneAO } from './scene-ao.mjs';
import { floorShade } from './scene-floor.mjs';
import { bakeLightMask } from './scene-lightmask.mjs';
import { validateGlb, format } from '../validate/gltf-validate.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const OUT = join(ROOT, 'out');
const FPS = 30;
const BLEND = 0.3; // seconds of crossfade between clips, and across the loop seam
const HALF = BLEND / 2;
const STOP_FADE = 0.1;
const RATE_BAND = [0.8, 1.25];
// Patrol motion (round-3 animation critique N3-1, N3-2): turn-rate caps, the time to reach patrol speed, and the
// corner radius aimed for (shrunk on short legs, where the walker slows instead to keep the turn rate).
// Fallbacks; a character's manifest `locomotion` contract (round-3 animation N3-2) overrides each.
const TURN_CAP = { relaxed: 120, alerted: 180 };
const ACCEL_TIME = 0.4;
const DECEL_TIME = 0.45;
const MIN_CORNER_RADIUS = 0.4;
const MERGE_CELL = 4;
const SMALL_CASTER_H = 0.45;
const readJson = (...p) => JSON.parse(readFileSync(join(...p), 'utf8'));
const safe = (s) => s.replace(/\./g, '_');
const deg = Math.PI / 180;
// Forge values of a source node or clip, from extras.forge (current files) or plain extras (older files).
const fxRead = (e) => { if (!e) return {}; const { forge, ...rest } = e; return { ...rest, ...(forge ?? {}) }; };
const sha = (b) => createHash('sha256').update(b).digest('hex');

// ---------- small maths ----------
const qMul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const qNorm = (q) => { const l = Math.hypot(...q) || 1; return q.map((v) => v / l); };
const qNlerp = (a, b, w) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; return qNorm(a.map((v, i) => v * (1 - w) + s * b[i] * w)); };
const qYaw = (d) => [0, Math.sin((d * deg) / 2), 0, Math.cos((d * deg) / 2)];
const qPitch = (d) => [Math.sin((d * deg) / 2), 0, 0, Math.cos((d * deg) / 2)];
const qRot = (q, v) => {
  const [x, y, z, w] = q;
  const ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2];
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
};
const lerp = (a, b, w) => a.map((v, i) => v * (1 - w) + b[i] * w);
const norm3 = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// Rotation whose -Z looks from eye toward target (+Y up): the glTF camera and light convention.
function qLookAt(eye, target) {
  const z = norm3(eye.map((v, i) => v - target[i]));
  let x = cross([0, 1, 0], z);
  if (Math.hypot(...x) < 1e-6) x = [1, 0, 0];
  x = norm3(x);
  const y = cross(z, x);
  const [m00, m01, m02, m10, m11, m12, m20, m21, m22] = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
  const tr = m00 + m11 + m22;
  let q;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s]; }
  return qNorm(q);
}
const r6 = (v) => Math.round(v * 1e6) / 1e6 || 0;
const hexLinear = (hex) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return r6(c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); });
const angle = (a) => ((a % 360) + 540) % 360 - 180;
const headingOf = (from, to) => Math.atan2(to[0] - from[0], to[1] - from[1]) / deg;
// Column-major TRS -> 4x4, and a 4x4 product.
function trsMatrix(t = [0, 0, 0], q = [0, 0, 0, 1], s = [1, 1, 1]) {
  const [x, y, z, w] = q;
  return [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
    2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
    2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, t[0], t[1], t[2], 1];
}
function m4Mul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
// Inverse of a rigid transform (rotation + translation).
function m4InvRigid(m) {
  const R = [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]];
  const t = [m[12], m[13], m[14]];
  const it = [-(R[0] * t[0] + R[1] * t[1] + R[2] * t[2]), -(R[3] * t[0] + R[4] * t[1] + R[5] * t[2]), -(R[6] * t[0] + R[7] * t[1] + R[8] * t[2])];
  return [R[0], R[3], R[6], 0, R[1], R[4], R[7], 0, R[2], R[5], R[8], 0, ...it, 1];
}
const m4Point = (m, p) => [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
// Normal matrix: inverse transpose of the upper 3x3, column-major.
function normalMatrix(m) {
  const [a, b, c, d, e, f, g, h, i] = [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]];
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C || 1;
  return [A / det, B / det, C / det, -(b * i - c * h) / det, (a * i - c * g) / det, -(a * h - b * g) / det, (b * f - c * e) / det, -(a * f - c * d) / det, (a * e - b * d) / det];
}
const n3 = (n, v) => [n[0] * v[0] + n[3] * v[1] + n[6] * v[2], n[1] * v[0] + n[4] * v[1] + n[7] * v[2], n[2] * v[0] + n[5] * v[1] + n[8] * v[2]];
const smooth = (x) => { const c = Math.min(Math.max(x, 0), 1); return c * c * (3 - 2 * c); };

// ---------- reading source .glb files ----------
const COMP = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array, 5122: Int16Array, 5120: Int8Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const NORM_DIV = { 5121: 255, 5123: 65535, 5120: 127, 5122: 32767 };
const glbCache = new Map();
// The files one buildScene read, so a scene's recorded inputs don't depend on what the process built before it (T4-7).
let reading = null;
function loadGlb(file) {
  if (glbCache.has(file)) { reading?.add(glbCache.get(file)); return glbCache.get(file); }
  const b = readFileSync(join(OUT, file));
  const jsonLen = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + jsonLen).toString('utf8'));
  const binAt = 20 + jsonLen;
  const bin = binAt < b.length ? b.subarray(binAt + 8, binAt + 8 + b.readUInt32LE(binAt)) : Buffer.alloc(0);
  const g = { file, json, bin, sha256: sha(b) };
  const viewData = (vi, T, n, extraOff = 0, w = 1) => {
    const v = json.bufferViews[vi];
    const off = bin.byteOffset + (v.byteOffset ?? 0) + extraOff;
    const stride = v.byteStride ?? w * T.BYTES_PER_ELEMENT;
    if (stride === w * T.BYTES_PER_ELEMENT) return new T(bin.buffer.slice(off, off + n * T.BYTES_PER_ELEMENT));
    const out = new T(n);
    const src = new DataView(bin.buffer, off);
    const get = { 1: 'getUint8', 2: T === Int16Array ? 'getInt16' : 'getUint16', 4: T === Float32Array ? 'getFloat32' : 'getUint32' }[T.BYTES_PER_ELEMENT];
    for (let e = 0; e < n / w; e++) for (let k = 0; k < w; k++) out[e * w + k] = src[get](e * stride + k * T.BYTES_PER_ELEMENT, true);
    return out;
  };
  g.viewData = viewData;
  // Dense copy of any accessor: strided views are packed and sparse ones are filled in.
  g.read = (i) => {
    const a = json.accessors[i];
    const T = COMP[a.componentType];
    const w = WIDTH[a.type];
    const n = a.count * w;
    const out = a.bufferView === undefined ? new T(n) : viewData(a.bufferView, T, n, a.byteOffset ?? 0, w);
    if (a.sparse) {
      const IT = COMP[a.sparse.indices.componentType];
      const idx = viewData(a.sparse.indices.bufferView, IT, a.sparse.count, a.sparse.indices.byteOffset ?? 0);
      const vals = viewData(a.sparse.values.bufferView, T, a.sparse.count * w, a.sparse.values.byteOffset ?? 0, w);
      for (let k = 0; k < a.sparse.count; k++) for (let c = 0; c < w; c++) out[idx[k] * w + c] = vals[k * w + c];
    }
    return out;
  };
  // Float values of an accessor, normalized integers divided out (vertex colours may be stored as bytes).
  g.readFloat = (i) => {
    const a = json.accessors[i];
    const d = g.read(i);
    if (d instanceof Float32Array) return d;
    const div = a.normalized ? NORM_DIV[a.componentType] : 1;
    return Float32Array.from(d, (v) => v / div);
  };
  glbCache.set(file, g);
  reading?.add(g);
  return g;
}

// Linear (or step) sample of one animation sampler at time t.
function sampleTrack(times, values, width, t, step, isQuat) {
  const n = times.length;
  const at = (k) => Array.from(values.subarray(k * width, k * width + width));
  if (t <= times[0]) return at(0);
  if (t >= times[n - 1]) return at(n - 1);
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (times[mid] <= t) lo = mid; else hi = mid; }
  if (step) return at(lo);
  const w = (t - times[lo]) / (times[hi] - times[lo]);
  return isQuat ? qNlerp(at(lo), at(hi), w) : lerp(at(lo), at(hi), w);
}

// Clips of an animation library, by name: { duration, layer, mask, speed, hands, turn, tracks: { bone: { rotation?, translation? } } }.
function loadLibrary(file) {
  const g = loadGlb(file);
  const clips = {};
  for (const a of g.json.animations ?? []) {
    const tracks = {};
    let duration = 0;
    for (const ch of a.channels) {
      if (ch.target.path === 'weights') continue;
      const s = a.samplers[ch.sampler];
      const bone = g.json.nodes[ch.target.node].name;
      const times = g.read(s.input);
      duration = Math.max(duration, times[times.length - 1]);
      (tracks[bone] ??= {})[ch.target.path] = { times, values: g.read(s.output), step: s.interpolation === 'STEP' };
    }
    const e = fxRead(a.extras);
    const clip = { name: a.name, duration: e.frames && e.fps ? e.frames / e.fps : duration, layer: e.layer ?? 'base', mask: e.mask, speed: e.speed ?? 0, loop: e.loop !== false, hands: e.hands ?? null, tracks };
    // A turn-in-place clip carries its own root yaw (round-3 animation N3-1). Only clips that say they turn
    // (extras.forge.turn, or a turn_ name in older libraries) and end where they began count: hide_in also turns
    // 180, but steps 0.6 m into the hide.
    const rr = tracks.root?.rotation;
    const inPlace = !(e.delta ?? []).some((v) => Math.abs(v) > 0.02);
    if (!clip.loop && !clip.speed && rr && inPlace && (e.turn !== undefined || /^turn_/.test(a.name))) {
      const yawOf = (q) => Math.atan2(2 * (q[3] * q[1] + q[0] * q[2]), 1 - 2 * (q[1] * q[1] + q[0] * q[0])) / deg;
      const n = rr.times.length;
      const measured = angle(yawOf(Array.from(rr.values.subarray((n - 1) * 4, n * 4))) - yawOf(Array.from(rr.values.subarray(0, 4))));
      // The authored turn keeps +180 and -180 apart; the measured angle wraps both to -180.
      const turn = e.turn ?? measured;
      if (Math.abs(turn) >= 45) {
        clip.turn = turn;
        // Peak root yaw rate over 0.1 s, so a scheduler can slow the clip to stay under a turn-rate cap.
        let peak = 0;
        for (let k = 0; k < n; k++) for (let j = k + 1; j < n && rr.times[j] - rr.times[k] <= 0.1 + 1e-6; j++) {
          if (rr.times[j] - rr.times[k] < 0.09) continue;
          peak = Math.max(peak, Math.abs(angle(yawOf(Array.from(rr.values.subarray(j * 4, j * 4 + 4))) - yawOf(Array.from(rr.values.subarray(k * 4, k * 4 + 4))))) / (rr.times[j] - rr.times[k]));
        }
        clip.turnPeak = peak || Math.abs(turn) / clip.duration;
      }
    }
    clips[a.name] = clip;
  }
  return clips;
}
function clipPose(clip, t) {
  const tt = clip.loop ? ((t % clip.duration) + clip.duration) % clip.duration : Math.min(Math.max(t, 0), clip.duration);
  const pose = {};
  for (const [bone, tr] of Object.entries(clip.tracks)) {
    pose[bone] = {};
    if (tr.rotation) pose[bone].rotation = sampleTrack(tr.rotation.times, tr.rotation.values, 4, tt, tr.rotation.step, true);
    if (tr.translation) pose[bone].translation = sampleTrack(tr.translation.times, tr.translation.values, 3, tt, tr.translation.step, false);
  }
  return pose;
}
// `__w` holds morph weights (hand poses) and blends like the bones.
function blendPose(a, b, w) {
  if (w <= 0) return a;
  if (w >= 1) return b;
  const o = {};
  for (const bone of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (bone === '__w') { o.__w = a.__w && b.__w ? lerp(a.__w, b.__w, w) : (b.__w ?? a.__w); continue; }
    const pa = a[bone] ?? b[bone], pb = b[bone] ?? a[bone];
    o[bone] = {};
    if (pa.rotation || pb.rotation) o[bone].rotation = qNlerp(pa.rotation ?? pb.rotation, pb.rotation ?? pa.rotation, w);
    if (pa.translation || pb.translation) o[bone].translation = lerp(pa.translation ?? pb.translation, pb.translation ?? pa.translation, w);
  }
  return o;
}

// ---------- the scene document being written ----------
function createDoc() {
  const json = { asset: {}, scene: 0, scenes: [], nodes: [], meshes: [], materials: [], skins: [], cameras: [], animations: [], accessors: [], bufferViews: [], buffers: [] };
  const chunks = [];
  let byteLength = 0;
  const view = (typed, target) => {
    const bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
    json.bufferViews.push({ buffer: 0, byteOffset: byteLength, byteLength: bytes.length, ...(target ? { target } : {}) });
    chunks.push(bytes);
    byteLength += bytes.length;
    const p = (4 - (byteLength % 4)) % 4;
    if (p) { chunks.push(new Uint8Array(p)); byteLength += p; }
    return json.bufferViews.length - 1;
  };
  const accessor = (typed, type, extra = {}) => {
    const componentType = Number(Object.keys(COMP).find((k) => COMP[k] === typed.constructor));
    json.accessors.push({ bufferView: view(typed, extra.target), componentType, count: typed.length / WIDTH[type], type, ...(extra.normalized ? { normalized: true } : {}), ...(extra.minmax ? minMax(typed, WIDTH[type]) : {}) });
    return json.accessors.length - 1;
  };
  const toBytes = () => {
    json.buffers = [{ byteLength }];
    const jsonBytes = Buffer.from(JSON.stringify(json));
    const jsonPad = (4 - (jsonBytes.length % 4)) % 4;
    const total = 12 + 8 + jsonBytes.length + jsonPad + 8 + byteLength;
    const out = Buffer.alloc(total);
    out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(total, 8);
    out.writeUInt32LE(jsonBytes.length + jsonPad, 12); out.writeUInt32LE(0x4e4f534a, 16);
    jsonBytes.copy(out, 20); out.fill(0x20, 20 + jsonBytes.length, 20 + jsonBytes.length + jsonPad);
    let o = 20 + jsonBytes.length + jsonPad;
    out.writeUInt32LE(byteLength, o); out.writeUInt32LE(0x004e4942, o + 4); o += 8;
    for (const c of chunks) { Buffer.from(c.buffer, c.byteOffset, c.byteLength).copy(out, o); o += c.byteLength; }
    return out;
  };
  return { json, view, accessor, toBytes };
}
function minMax(typed, w) {
  const min = new Array(w).fill(Infinity), max = new Array(w).fill(-Infinity);
  for (let i = 0; i < typed.length; i += w) for (let k = 0; k < w; k++) { min[k] = Math.min(min[k], typed[i + k]); max[k] = Math.max(max[k], typed[i + k]); }
  return { min, max };
}

// The shared material of merged vertex-coloured geometry: white base, one metallic and roughness finish, the roughness
// rounded to quarters so near-equal slots share a draw.
function vertexColourMaterial(metallic, roughness) {
  const r = Math.round(roughness * 4) / 4, m = metallic > 0.5 ? 1 : 0;
  return { name: `vc-${m ? 'metal' : 'matte'}-r${Math.round(r * 100)}`, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: m, roughnessFactor: r }, extras: { forge: { finish: 'vertex colour', note: 'base colour in COLOR_0' } } };
}

// One material per finish (TI3-4 at scene level): an opaque, unlit-by-itself, untextured slot moves its base colour
// into COLOR_0, which glTF multiplies by baseColorFactor 1, so slots of one finish draw in one call.
function plainFinish(mat) {
  const pbr = mat.pbrMetallicRoughness ?? {};
  const glows = (mat.emissiveFactor ?? []).some((x) => x > 0);
  const textured = pbr.baseColorTexture || mat.normalTexture || mat.emissiveTexture || pbr.metallicRoughnessTexture;
  if (glows || textured || (mat.alphaMode ?? 'OPAQUE') !== 'OPAQUE' || mat.doubleSided) return null;
  return { material: vertexColourMaterial(pbr.metallicFactor ?? 0, pbr.roughnessFactor ?? 1), tint: (pbr.baseColorFactor ?? [1, 1, 1, 1]).slice(0, 3) };
}

// ---------- rooms, cuts and sight ----------
const inRect = (p, r, shrink = 0) => p[0] > r.x + shrink && p[0] < r.x + r.w - shrink && p[1] > r.z + shrink && p[1] < r.z + r.d - shrink;
// Floor points of a placed asset, for the cut-away test: the centre line of a thin piece (a wall), else the corners
// and centre of its footprint pulled 10% in.
function footprintPoints(bounds, at, rotY) {
  const q = qYaw(rotY);
  const [x0, , z0] = bounds.min, [x1, , z1] = bounds.max;
  const local = z1 - z0 < 0.3
    ? [[x0 + 0.05, (z0 + z1) / 2], [(x0 + x1) / 2, (z0 + z1) / 2], [x1 - 0.05, (z0 + z1) / 2]]
    : [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => [x * 0.9 + (x0 + x1) * 0.05, z * 0.9 + (z0 + z1) * 0.05]).concat([[(x0 + x1) / 2, (z0 + z1) / 2]]);
  return local.map(([x, z]) => { const v = qRot(q, [x, 0, z]); return [v[0] + at[0], v[2] + at[2]]; });
}
// Rooms whose floor a placed piece hides from the game camera: some floor point of the room lies within the piece's
// shadow along the camera's ground direction (height / tan(elevation)). Floor right behind a prop that stands inside
// the room does not count (minBehind), or every prop would cut.
function cutRooms(points, height, rooms, cam, minBehind) {
  const reach = height / Math.tan(cam.elevationDeg * deg);
  const dir = [Math.sin(cam.yawDeg * deg), Math.cos(cam.yawDeg * deg)];
  const out = [];
  for (const room of rooms) {
    const hit = points.some((p) => {
      const inside = room.rects.some((r) => inRect(p, r, 0.05));
      for (let s = inside ? minBehind : 0.02; s <= reach; s += 0.1) {
        const q = [p[0] - dir[0] * s, p[1] - dir[1] * s];
        if (room.rects.some((r) => inRect(q, r, 0.05))) return true;
      }
      return false;
    });
    if (hit) out.push(room.id);
  }
  return out;
}
// An occluder box on the floor plane for an asset placed at `at` turned rotY: { c, h, rotY, top }.
function boxOf(bounds, at, rotY, id) {
  const cx = (bounds.min[0] + bounds.max[0]) / 2, cz = (bounds.min[2] + bounds.max[2]) / 2;
  const v = qRot(qYaw(rotY), [cx, 0, cz]);
  return { id, c: [r6(at[0] + v[0]), r6(at[2] + v[2])], h: [r6((bounds.max[0] - bounds.min[0]) / 2), r6((bounds.max[2] - bounds.min[2]) / 2)], rotY: rotY || 0, top: r6(at[1] + bounds.max[1]) };
}
function scaledBounds(b, s) {
  const lo = b.min.map((v, k) => Math.min(v * s[k], b.max[k] * s[k])), hi = b.max.map((v, k) => Math.max(v * s[k], b.min[k] * s[k]));
  return { min: lo, max: hi };
}
function insideBox(p, o, pad = 0) {
  const a = (o.rotY ?? 0) * deg, c = Math.cos(a), s = Math.sin(a);
  const x = p[0] - o.c[0], z = p[1] - o.c[1];
  return Math.abs(x * c - z * s) <= o.h[0] + pad && Math.abs(x * s + z * c) <= o.h[1] + pad;
}

// ---------- export one scene ----------
export function buildScene(id, { allowOver = false, specOverride = null, variant = 'full' } = {}) {
  const specPath = join(ROOT, 'scenes', `${id}.json`);
  const spec = specOverride ?? readJson(specPath);
  reading = new Set();
  try { return buildSceneInner(id, spec, specPath, { allowOver, variant }); } finally { reading = null; }
}

function buildSceneInner(id, spec, specPath, { allowOver, variant }) {
  const isSet = variant === 'set';
  const read = reading;
  const errors = check(readJson(ROOT, 'schema', 'scene.schema.json'), spec).map((e) => `scenes/${id}.json ${e}`);
  if (errors.length) throw new Error(errors.join('\n'));
  if (spec.id !== id) throw new Error(`scenes/${id}.json: id "${spec.id}" does not match the file name`);
  const manifest = readJson(OUT, 'manifest.json');
  const vfxManifest = readJson(OUT, 'vfx-manifest.json');
  // One preset format for the viewer, the readability room and scenes (art round 3, A3-5).
  const presetPath = join(ROOT, 'lights', `${spec.lighting.preset}.json`);
  const preset = readJson(presetPath);
  const paletteName = manifest.assets[0]?.palette ?? 'llm-stealth';
  const palette = readJson(ROOT, 'palettes', `${paletteName}.json`);
  const assets = new Map(manifest.assets.map((a) => [a.id, a]));
  const chars = new Map(manifest.characters.map((c) => [c.id, c]));
  const effects = new Map(vfxManifest.effects.map((e) => [e.id, e]));
  const fail = (msg) => { throw new Error(`scenes/${id}.json: ${msg}`); };
  // Game gaits (round-4 animation N4-6): a patrol that names one takes its speed, clip, corner radius and turn rate
  // from the gait table, the manifest's when it carries one, else the targets file the manifest is checked against.
  let gaitSource = null;
  const usesGait = (spec.characters ?? []).some((c) => c.patrol?.gait);
  let gaits = manifest.gaits ?? manifest.characters.find((c) => c.locomotion?.gaits)?.locomotion.gaits ?? null;
  if (!gaits && usesGait) {
    gaitSource = 'targets/ghost-ledger-characters.json';
    gaits = existsSync(join(ROOT, gaitSource)) ? readJson(ROOT, gaitSource).gaits ?? {} : {};
  }
  const withGait = (c) => {
    if (!c.patrol?.gait) return c;
    const gt = gaits[c.patrol.gait] ?? fail(`character ${c.id}: gait "${c.patrol.gait}" is not in the gait table`);
    return { ...c, patrol: { ...c.patrol, clip: gt.clip, speed: gt.speed, cornerRadius: gt.cornerRadius, turnRate: gt.turnRate } };
  };
  const lint = [];

  const gameCam = spec.cameras.find((c) => c.type === 'iso') ?? { elevationDeg: 35, yawDeg: 45 };
  const rooms = spec.rooms ?? [];
  const roomIds = new Set(rooms.map((r) => r.id));
  if (roomIds.size !== rooms.length) fail('room ids must be unique');
  if (spec.focus && !roomIds.has(spec.focus)) fail(`focus "${spec.focus}" is not a room`);
  const win = spec.source?.window;
  const inWindow = (x, z, pad = 1e-6) => !win || (x >= win.x - pad && x <= win.x + win.w + pad && z >= win.z - pad && z <= win.z + win.d + pad);

  const doc = createDoc();
  const { json } = doc;
  const roots = [];
  const names = new Set();
  const addNode = (n) => {
    if (names.has(n.name)) fail(`node name "${n.name}" used twice`);
    names.add(n.name);
    json.nodes.push(n);
    return json.nodes.length - 1;
  };
  const used = { assets: new Set(), vfx: new Set(), characters: new Set(), clips: new Set() };
  const instances = [];

  // Materials: one per palette slot shared by every asset; a clash (same name, other factors) gets the asset prefix.
  const matByKey = new Map();
  const addMaterial = (m, prefix) => {
    const key = JSON.stringify(m);
    if (matByKey.has(key)) return matByKey.get(key);
    let name = m.name;
    if (json.materials.some((x) => x.name === name)) name = `${prefix}-${m.name}`;
    json.materials.push({ ...m, name });
    matByKey.set(key, json.materials.length - 1);
    return json.materials.length - 1;
  };
  // Accessors copied once per source file; `transform` re-writes vertex data (character placement). Sparse accessors
  // (hand-pose morph targets) stay sparse: only their listed values are transformed.
  const accCache = new Map();
  const copyAccessor = (g, i, transform) => {
    const key = `${g.file}#${i}${transform ? `#${transform.key}` : ''}`;
    if (accCache.has(key)) return accCache.get(key);
    const a = g.json.accessors[i];
    const n = doc.json.accessors.length;
    if (a.sparse && a.bufferView === undefined) {
      const T = COMP[a.componentType], w = WIDTH[a.type];
      const idx = g.viewData(a.sparse.indices.bufferView, COMP[a.sparse.indices.componentType], a.sparse.count, a.sparse.indices.byteOffset ?? 0);
      let vals = g.viewData(a.sparse.values.bufferView, T, a.sparse.count * w, a.sparse.values.byteOffset ?? 0, w);
      if (transform) vals = transform.fn(vals);
      const mm = minMax(vals, w);
      if (a.sparse.count < a.count) for (let k = 0; k < w; k++) { mm.min[k] = Math.min(mm.min[k], 0); mm.max[k] = Math.max(mm.max[k], 0); }
      doc.json.accessors.push({ componentType: a.componentType, count: a.count, type: a.type, ...(a.normalized ? { normalized: true } : {}),
        ...(a.min ? mm : {}),
        sparse: { count: a.sparse.count, indices: { bufferView: doc.view(idx), componentType: a.sparse.indices.componentType }, values: { bufferView: doc.view(vals) } } });
    } else {
      const v = g.json.bufferViews[a.bufferView] ?? {};
      let data = g.read(i);
      if (transform) data = transform.fn(data);
      doc.json.accessors.push({ bufferView: doc.view(data, v.target), componentType: a.componentType, count: a.count, type: a.type,
        ...(a.normalized ? { normalized: true } : {}),
        ...(transform && a.min ? minMax(data, WIDTH[a.type]) : a.min ? { min: a.min, max: a.max } : {}) });
    }
    accCache.set(key, n);
    return n;
  };
  // Bakes primitives into one: positions and normals through each part's world matrix (identity when absent),
  // base colour tints multiplied into COLOR_0, indices offset. `ranges` gives each instance's index range.
  // Floor tiles (not decals) take a smooth value field read at each vertex (engine/scene-floor.mjs).
  const floorTileFiles = new Set([...assets.values()].filter((a) => a.class === 'kit' && a.tags?.includes('floor') && !a.tags.includes('decal')).map((a) => a.file));
  const bakeArrays = (parts) => {
    let vCount = 0, iCount = 0, colour = false;
    for (const part of parts) {
      vCount += part.g.json.accessors[part.prim.attributes.POSITION].count;
      iCount += part.g.json.accessors[part.prim.indices].count;
      if (part.prim.attributes.COLOR_0 !== undefined || part.tint) colour = true;
    }
    const pos = new Float32Array(vCount * 3), nor = new Float32Array(vCount * 3), col = colour ? new Float32Array(vCount * 3) : null;
    const idx = vCount > 65535 ? new Uint32Array(iCount) : new Uint16Array(iCount);
    const ranges = {};
    let vo = 0, io = 0;
    for (const part of parts) {
      const { g, prim } = part;
      const world = part.world ?? trsMatrix();
      const tint = part.tint ?? [1, 1, 1];
      const field = part.tint && floorTileFiles.has(g.file);
      const P = g.readFloat(prim.attributes.POSITION);
      const N = prim.attributes.NORMAL !== undefined ? g.readFloat(prim.attributes.NORMAL) : null;
      const C = prim.attributes.COLOR_0 !== undefined ? g.readFloat(prim.attributes.COLOR_0) : null;
      const cw = C ? WIDTH[g.json.accessors[prim.attributes.COLOR_0].type] : 0;
      const I = g.read(prim.indices);
      const nm = normalMatrix(world);
      const nv = P.length / 3;
      for (let k = 0; k < nv; k++) {
        pos.set(m4Point(world, [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]]).map(r6), (vo + k) * 3);
        nor.set(N ? norm3(n3(nm, [N[k * 3], N[k * 3 + 1], N[k * 3 + 2]])) : [0, 1, 0], (vo + k) * 3);
        if (col) col.set(C ? [C[k * cw] * tint[0], C[k * cw + 1] * tint[1], C[k * cw + 2] * tint[2]] : tint, (vo + k) * 3);
        if (field) { const f = floorShade(pos[(vo + k) * 3], pos[(vo + k) * 3 + 2]); for (let c = 0; c < 3; c++) col[(vo + k) * 3 + c] *= f; }
      }
      for (let k = 0; k < I.length; k++) idx[io + k] = I[k] + vo;
      const r = ranges[part.inst];
      if (r && r[0] + r[1] === io) r[1] += I.length; else if (!r) ranges[part.inst] = [io, I.length];
      vo += nv; io += I.length;
    }
    return { pos, nor, col, idx, iCount, ranges };
  };
  const writeBaked = ({ pos, nor, col, idx, iCount, ranges }) => {
    const attributes = { POSITION: doc.accessor(pos, 'VEC3', { target: 34962, minmax: true }), NORMAL: doc.accessor(nor, 'VEC3', { target: 34962 }) };
    if (col) attributes.COLOR_0 = doc.accessor(quantColour(col), 'VEC4', { target: 34962, normalized: true });
    return { attributes, indices: doc.accessor(idx, 'SCALAR', { target: 34963 }), iCount, ranges };
  };
  const bakeParts = (parts) => writeBaked(bakeArrays(parts));

  // Meshes copied once per (file, material variant, primitive subset); instances share them.
  const meshCache = new Map();
  // `finishOf` (static props): primitives whose material has a plain finish are baked into one vertex-coloured
  // primitive per finish, like the merged cells; the rest are copied as they are.
  const copyMesh = (g, mi, prefix, matVariant = null, vertexXf = null, keep = null, finishOf = null) => {
    const key = `${g.file}#${mi}#${matVariant?.key ?? ''}#${vertexXf?.key ?? ''}#${keep ? [...keep].join(',') : ''}#${finishOf ? 'vc' : ''}`;
    if (meshCache.has(key)) return meshCache.get(key);
    const m = g.json.meshes[mi];
    const baked = new Map();
    const own = m.primitives.filter((p, k) => {
      if (keep && !keep.has(k)) return false;
      const srcMat = g.json.materials[p.material];
      const fin = finishOf?.(srcMat, matVariant?.fn(srcMat) ?? srcMat, p);
      if (!fin) return true;
      const fk = addMaterial(fin.material, 'vc');
      if (!baked.has(fk)) baked.set(fk, []);
      baked.get(fk).push({ g, prim: p, tint: fin.tint, inst: '' });
      return false;
    });
    const bakedPrims = [...baked.entries()].map(([material, parts]) => { const b = bakeParts(parts); return { attributes: b.attributes, indices: b.indices, material, mode: 4 }; });
    const prims = [...bakedPrims, ...own.map((p) => {
      const attributes = {};
      for (const [k, ai] of Object.entries(p.attributes)) attributes[k] = copyAccessor(g, ai, vertexXf && (k === 'POSITION' || k === 'NORMAL') ? vertexXf[k] : null);
      const srcMat = g.json.materials[p.material];
      const mat = matVariant?.fn(srcMat) ?? srcMat;
      return {
        attributes,
        indices: copyAccessor(g, p.indices),
        material: addMaterial(mat, prefix),
        mode: p.mode ?? 4,
        ...(p.targets ? { targets: p.targets.map((t) => Object.fromEntries(Object.entries(t).map(([k, ai]) => [k, copyAccessor(g, ai, vertexXf && (k === 'POSITION' || k === 'NORMAL') ? vertexXf.delta : null)]))) } : {}),
      };
    })];
    let name = m.name === prefix || !m.name ? prefix : `${prefix}-${m.name}`;
    if (matVariant) name += `-${matVariant.key}`;
    if (vertexXf) name += `-${vertexXf.key}`;
    if (keep) name += `-p${[...keep].join('_')}`;
    if (finishOf) name += '-vc';
    // targetNames stays a plain mesh extra: Three and Blender read it there to name the morph targets.
    json.meshes.push({ name, primitives: prims, ...(m.weights ? { weights: m.weights } : {}), ...(m.extras ? { extras: m.extras } : {}) });
    meshCache.set(key, json.meshes.length - 1);
    return json.meshes.length - 1;
  };

  // ---- static merging (TI3-2): primitives of static nodes, baked to world space, one mesh per (cell, material,
  // cut rooms, shadow flag). Moving pivots, interactive placements, signal and state-swapped slots stay their own nodes.
  // A level's game view spans 25 x 14 m, so 4 m cells mostly add draws there; 8 m cells cut a level's view by
  // about a fifth (round-4 tech T4-3, measured on c1-l2-full) and still cull at the screen edge.
  const mergeCell = spec.merge?.cell ?? (spec.budget?.tier === 'level' ? 2 * MERGE_CELL : MERGE_CELL);
  const mergeOn = spec.merge?.enabled !== false;
  const buckets = new Map();
  const toBucket = (g, prim, world, material, info) => {
    // Cut parts already group by the rooms they hide, which is as local as a cell; a cell split would only add draws.
    if (info.cutFor.length) info = { ...info, cell: ['cut'] };
    const key = `${info.cell.join('_')}|${material}|${info.cutFor.join(',')}|${info.band ?? ''}|${info.cast ? 1 : 0}`;
    if (!buckets.has(key)) buckets.set(key, { material, cell: info.cell, cutFor: info.cutFor, band: info.band ?? null, cast: info.cast, parts: [] });
    buckets.get(key).parts.push({ g, prim, world, inst: info.inst, tint: info.tint ?? null });
  };

  // Copies a prop or effect tree under a new root; returns { root, byName } (source node name -> new index).
  const copyTree = (g, inst, prefix, { skip = new Set(), state = null, matVariant = null, at, rotY = 0, scale, extras, merge = null, cut = null, collapse = null }) => {
    const byName = {};
    const rootM = trsMatrix(at, qYaw(rotY), scale ?? [1, 1, 1]);
    const walk = (si, isRoot, parentM, moving, cutFor, band) => {
      const s = g.json.nodes[si];
      if (skip.has(s.name)) return undefined;
      const sx = fxRead(s.extras);
      const n = { name: isRoot ? inst : `${inst}-${s.name}` };
      const st = state?.[s.name];
      const t = st?.translation ?? s.translation, r = st?.rotation ?? s.rotation, sc = st?.scale ?? s.scale;
      let M;
      if (isRoot) {
        if (s.translation || s.rotation || s.scale || s.matrix) fail(`${g.file}: root node carries a transform; the scene places roots itself`);
        n.translation = at.map(r6);
        if (rotY) n.rotation = qYaw(rotY).map(r6);
        if (scale) n.scale = scale;
        n.extras = { forge: { ...sx, ...extras } };
        M = rootM;
      } else {
        if (t) n.translation = t;
        if (r) n.rotation = r;
        if (sc) n.scale = sc;
        n.extras = { forge: { ...sx, node: s.name } };
        M = m4Mul(parentM, trsMatrix(t, r, sc));
      }
      const isMover = moving || Boolean(merge?.movers.has(s.name));
      const myCut = cut?.nodes.has(s.name) ? cut.rooms : cutFor;
      // Walls-down band (art round 4): the part above cut.low hides level-wide, not only in focus.
      const myBand = cut?.low?.has(s.name) ? 'low' : band;
      if (myCut?.length && !isRoot) { n.extras.forge.cutFor = myCut; if (myBand) n.extras.forge.cutBand = myBand; }
      let keepMesh = s.mesh !== undefined;
      if (s.mesh !== undefined && merge && !isMover) {
        const m = g.json.meshes[s.mesh];
        const stay = new Set();
        m.primitives.forEach((p, k) => {
          const srcMat = g.json.materials[p.material];
          const slot = fxRead(srcMat.extras).slot ?? srcMat.name;
          const textured = srcMat.pbrMetallicRoughness?.baseColorTexture || srcMat.normalTexture || srcMat.emissiveTexture;
          if ((p.mode ?? 4) !== 4 || p.targets || textured || merge.keepSlots(srcMat.name, slot)) { stay.add(k); return; }
          const mat = matVariant?.fn(srcMat) ?? srcMat;
          const fin = plainFinish(mat);
          if (fin) toBucket(g, p, M, addMaterial(fin.material, 'vc'), { cell: merge.cell, cutFor: myCut ?? [], band: myCut?.length ? myBand : null, cast: merge.cast, inst, tint: fin.tint });
          else toBucket(g, p, M, addMaterial(mat, prefix), { cell: merge.cell, cutFor: myCut ?? [], band: myCut?.length ? myBand : null, cast: merge.cast, inst });
        });
        keepMesh = stay.size > 0;
        if (keepMesh) n.mesh = copyMesh(g, s.mesh, prefix, matVariant, null, stay.size === m.primitives.length ? null : stay, collapse);
      } else if (s.mesh !== undefined) n.mesh = copyMesh(g, s.mesh, prefix, matVariant, null, null, collapse);
      const kids = (s.children ?? []).map((c) => walk(c, false, M, isMover, myCut, myBand)).filter((c) => c !== undefined);
      if (kids.length) n.children = kids;
      // A static leaf whose geometry went into a merged mesh is dropped, unless it is a socket or a named pivot.
      if (merge && !isRoot && !keepMesh && !kids.length && !sx.socket && !sx.pivot) return undefined;
      if (merge && isRoot && !keepMesh && !kids.length && merge.dropEmptyRoot) return undefined;
      const i = addNode(n);
      byName[s.name] = i;
      return i;
    };
    const sceneRoots = g.json.scenes[g.json.scene ?? 0].nodes;
    if (sceneRoots.length !== 1) fail(`${g.file}: expected one scene root`);
    return { root: walk(sceneRoots[0], true, null, false, null, null), byName };
  };

  const formOf = (p) => p.form ?? spec.form ?? 'iso';
  const placeVfx = (inst, vfxId, opts) => {
    const e = effects.get(vfxId) ?? fail(`effect "${vfxId}" is not in out/vfx-manifest.json`);
    used.vfx.add(vfxId);
    const g = loadGlb(e.file);
    let matVariant = null;
    if (opts.state) {
      const colours = e.runtime.states?.[opts.state] ?? fail(`effect "${vfxId}" has no runtime state "${opts.state}"`);
      matVariant = { key: opts.state, fn: (m) => (colours[m.name] ? { ...m, emissiveFactor: hexLinear(colours[m.name]) } : m) };
    }
    // Effect materials carry the effect id: names like "fill" or "ring" would meet palette slots or each other.
    const prefixed = { key: `${matVariant?.key ?? ''}`, fn: (m) => { const mm = matVariant ? matVariant.fn(m) : m; return { ...mm, name: `${safe(vfxId)}-${m.name}${matVariant && mm !== m ? `-${opts.state}` : ''}`, extras: { ...m.extras, forge: { ...fxRead(m.extras), material: m.name } } }; } };
    const t = copyTree(g, inst, safe(vfxId), { at: opts.at ?? [0, 0, 0], rotY: opts.rotY, scale: opts.scale, matVariant: prefixed, extras: { instance: inst, vfx: vfxId, ...(opts.state ? { state: opts.state } : {}), ...(opts.extras ?? {}) } });
    instances.push({ id: inst, kind: 'vfx', vfx: vfxId, file: e.file });
    return { ...t, g, entry: e };
  };

  // ---- placements ----
  const vfxAnimated = [];
  const occluders = [];
  const blockers = [];
  const footprints = [];
  const placementTop = new Map();
  const stubsWanted = [];
  for (const p of spec.placements) {
    let a = assets.get(p.asset) ?? fail(`placement ${p.id}: asset "${p.asset}" is not in out/manifest.json`);
    const form = formOf(p);
    if (form !== 'full' && a.proxy?.use === 'play') a = assets.get(a.proxy.id) ?? fail(`placement ${p.id}: proxy "${a.proxy.id}" missing`);
    const tags = new Set(a.tags ?? []);
    // A scaled placement (diagonal and arc wall chords, art round 4 A4-7): its bounds scale with it.
    const ab = p.scale ? scaledBounds(a.bounds, p.scale) : a.bounds;
    if (p.scale && (p.run || p.fill)) fail(`placement ${p.id}: scale works on single placements only`);
    const copies = [];
    if (p.run) {
      const [x0, z0] = p.run.from, [x1, z1] = p.run.to;
      if (x0 !== x1 && z0 !== z1) fail(`placement ${p.id}: a run must be along X or along Z`);
      const len = Math.abs(x1 - x0) + Math.abs(z1 - z0);
      if (Math.abs(len - Math.round(len)) > 1e-9 || len < 1) fail(`placement ${p.id}: a run covers whole metres`);
      const dir = [Math.sign(x1 - x0), Math.sign(z1 - z0)];
      for (let k = 0; k < len; k++) copies.push({ at: [x0 + dir[0] * (k + 0.5), p.at?.[1] ?? 0, z0 + dir[1] * (k + 0.5)], rotY: (p.rotY ?? 0) + (dir[0] ? 0 : 90) });
    } else if (p.fill) {
      for (let j = 0; j < p.fill.d; j++) for (let i = 0; i < p.fill.w; i++) copies.push({ at: [p.fill.x + i + 0.5, p.at?.[1] ?? 0, p.fill.z + j + 0.5], rotY: p.rotY ?? 0 });
    } else {
      if (!p.at) fail(`placement ${p.id}: needs at, run or fill`);
      copies.push({ at: p.at, rotY: p.rotY ?? 0 });
    }
    // Placement checks (T3-6): inside the source window, on the floor unless set on another placement or mounted.
    for (const c of copies) if (!inWindow(c.at[0], c.at[2])) fail(`placement ${p.id}: ${c.at[0]}, ${c.at[2]} is outside the source window`);
    if (p.on) {
      const top = placementTop.get(p.on) ?? fail(`placement ${p.id}: on "${p.on}", which is not an earlier placement`);
      if (Math.abs((p.at?.[1] ?? 0) - top) > 0.03) fail(`placement ${p.id}: y ${p.at?.[1]} is not on top of ${p.on} (${top.toFixed(3)})`);
    } else if (!p.mount && copies.some((c) => Math.abs(c.at[1]) > 1e-6)) {
      fail(`placement ${p.id}: y ${copies[0].at[1]} is off the floor; say "on" (another placement) or "mount": true`);
    }
    placementTop.set(p.id, r6((p.at?.[1] ?? 0) + ab.max[1]));
    const height = ab.max[1] - Math.max(0, ab.min[1]);
    const isDoor = tags.has('door');
    const doorOpen = isDoor && ['open', 'propped'].includes(p.state ?? '');
    // Sight: walls (not glass), closed doors and props tagged blocks-sight. Movement: anything standing taller than
    // 0.3 m except open doors and ceiling fittings. A run is one box.
    const sight = !tags.has('glass') && (tags.has('wall') || (isDoor && !doorOpen) || tags.has('blocks-sight'));
    const blocks = !tags.has('floor') && height > 0.3 && !doorOpen && ab.min[1] < 1;
    if (sight || blocks) {
      let box;
      if (p.run) {
        const [x0, z0] = p.run.from, [x1, z1] = p.run.to;
        const d = (ab.max[2] - ab.min[2]) / 2;
        box = { id: p.id, c: [r6((x0 + x1) / 2), r6((z0 + z1) / 2)], h: x0 !== x1 ? [Math.abs(x1 - x0) / 2, d] : [d, Math.abs(z1 - z0) / 2], rotY: 0, top: r6(ab.max[1]) };
        if (sight) occluders.push(box);
        if (blocks) blockers.push(box);
      } else for (const c of copies) {
        box = boxOf(ab, c.at, c.rotY, p.id);
        if (sight) occluders.push(box);
        if (blocks) blockers.push(box);
      }
    }
    if (!tags.has('floor') && !tags.has('kit') && !p.on && height > 0.3) for (const c of copies) footprints.push({ id: p.id, box: boxOf(ab, c.at, c.rotY, p.id) });
    // Door cues (round-3 art A3-8): a door whose front faces away from the game camera shows its back.
    if (isDoor) for (const c of copies) {
      const front = [Math.sin(c.rotY * deg), Math.cos(c.rotY * deg)];
      const toCam = [Math.sin(gameCam.yawDeg * deg), Math.cos(gameCam.yawDeg * deg)];
      if (front[0] * toCam[0] + front[1] * toCam[1] < -0.1) lint.push(`door ${p.id}: its front faces away from the game camera, so the camera reads only the cues on its back and top (A3-8)`);
    }
    const movers = new Set();
    const stateList = Object.values(a.states ?? {});
    for (const node of new Set(stateList.flatMap((s) => Object.keys(s)))) {
      const vals = stateList.map((s) => JSON.stringify(s[node] ?? null));
      if (new Set(vals).size > 1) movers.add(node);
    }
    const swapSlots = new Set(Object.values(a.materialStates ?? {}).flatMap((s) => Object.keys(s)));
    // Interactive pieces that move (doors, lockers) merge only their static frame; ones without moving parts
    // (pickups, notes) stay whole for gameplay.
    const mergeable = mergeOn && p.merge !== false && (!tags.has('interactive') || movers.size > 0);
    copies.forEach((c, k) => {
      const inst = copies.length > 1 ? `${p.id}_${k + 1}` : p.id;
      if (form === 'iso' && a.iso?.hide) {
        if (a.iso.standIn) {
          const v = placeVfx(inst, a.iso.standIn, { at: c.at, rotY: c.rotY, extras: { standInFor: a.id } });
          roots.push(v.root);
          vfxAnimated.push(v);
        }
        if (a.iso.stub) stubsWanted.push({ inst, p, at: c.at, rotY: c.rotY, asset: a.iso.stub });
        return;
      }
      used.assets.add(a.id);
      const g = loadGlb(a.file);
      if (p.state && !a.states?.[p.state]) fail(`placement ${p.id}: ${a.id} has no state "${p.state}"`);
      let matVariant = null;
      if (p.materialState) {
        const swaps = a.materialStates?.[p.materialState] ?? fail(`placement ${p.id}: ${a.id} has no materialState "${p.materialState}"`);
        matVariant = { key: p.materialState, fn: (m) => {
          const s = swaps[m.name];
          if (!s) return m;
          return { ...m, name: safe(s.slot), pbrMetallicRoughness: { ...m.pbrMetallicRoughness, baseColorFactor: [...s.baseColor, 1], metallicFactor: s.metallic, roughnessFactor: s.roughness },
            ...(s.emissive ? { emissiveFactor: s.emissive } : {}), extras: { ...m.extras, forge: { ...fxRead(m.extras), slot: s.slot } } };
        } };
      }
      if (p.recolor) {
        // Per-placement base colours (floor-relative decals): merged pieces bake it into COLOR_0 like any finish.
        const prev = matVariant;
        const rc = Object.fromEntries(Object.entries(p.recolor).map(([slot, hex]) => [slot, hexLinear(hex)]));
        const tag = Object.values(p.recolor).join('').replace(/#/g, '');
        matVariant = { key: `${prev?.key ?? ''}rc${tag}`, fn: (m) => {
          const mm = prev ? prev.fn(m) : m;
          const slot = fxRead(mm.extras).slot ?? mm.name;
          const c = rc[slot] ?? rc[mm.name];
          return c ? { ...mm, name: `${mm.name}-${tag}`, pbrMetallicRoughness: { ...mm.pbrMetallicRoughness, baseColorFactor: [...c, 1] } } : mm;
        } };
      }
      if (p.cut && !a.cut) fail(`placement ${p.id}: ${a.id} has no cut`);
      const skip = new Set(p.cut ? a.cut.nodes : []);
      // Cut by the room in focus (round-3 art A3-2, A3-9, AI3-1): a piece's cut nodes name the rooms whose floor it hides.
      const cutFor = !p.cut && a.cut && rooms.length
        ? cutRooms(footprintPoints(ab, c.at, c.rotY), ab.max[1], rooms, gameCam, tags.has('kit') || tags.has('wall') || tags.has('structure') ? 0.02 : 1.0)
        : [];
      // Shadow-caster cull (scale fix 2026-12-18): props under SMALL_CASTER_H (papers, mugs, notes, binders) cast a moon
      // shadow of a few pixels at the game camera; each still cost a draw in every shadow pass.
      const noCast = p.castShadow === false || tags.has('floor') || ab.max[1] - ab.min[1] < SMALL_CASTER_H;
      const merge = mergeable ? {
        movers,
        cell: [Math.floor(c.at[0] / mergeCell), Math.floor(c.at[2] / mergeCell)],
        cast: !noCast,
        keepSlots: (name, slot) => swapSlots.has(name) || /^sig[._]/.test(slot) || /^sig[._]/.test(name),
        dropEmptyRoot: a.class === 'kit',
      } : null;
      const rootExtras = { instance: inst, id: a.id, ...(p.ref ? { entityId: p.ref } : {}), ...(p.state ? { state: p.state } : {}), ...(p.materialState ? { materialState: p.materialState } : {}), ...(p.cut ? { cut: { at: a.cut.at, removed: a.cut.nodes } } : {}), ...(cutFor.length ? { cutRooms: cutFor } : {}), ...(a.id !== p.asset ? { proxyFor: p.asset } : {}), ...(noCast ? { castShadow: false } : {}) };
      const t = copyTree(g, inst, safe(a.id), { skip, state: p.state ? a.states[p.state] : null, matVariant, at: c.at, rotY: c.rotY, scale: p.scale, merge,
        extras: rootExtras, cut: cutFor.length ? { nodes: new Set(a.cut.nodes), low: new Set(a.cut.low?.nodes ?? []), rooms: cutFor } : null,
        collapse: mergeOn ? (src, mat, prim) => (swapSlots.has(src.name) || /^sig[._]/.test(fxRead(src.extras).slot ?? src.name) || prim.targets || (prim.mode ?? 4) !== 4 ? null : plainFinish(mat)) : null });
      if (t.root !== undefined) roots.push(t.root);
      instances.push({ id: inst, kind: 'asset', asset: a.id, file: a.file });
    });
  }
  // Two tall placements on the same spot are a spec error.
  for (let i = 0; i < footprints.length; i++) for (let j = i + 1; j < footprints.length; j++) {
    const A = footprints[i].box, B = footprints[j].box;
    if (insideBox(A.c, B, -Math.min(B.h[0], B.h[1]) * 0.5) && insideBox(B.c, A, -Math.min(A.h[0], A.h[1]) * 0.5)) fail(`placements ${footprints[i].id} and ${footprints[j].id} stand on the same spot`);
  }

  // ---- merged statics ----
  const mergedInfo = [];
  const bucketList = [...buckets.entries()].sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)).map(([, b]) => ({ b, arrays: bakeArrays(b.parts) }));
  // Baked AO between objects (art round 4, engine/scene-ao.mjs), into the merged statics' COLOR_0.
  const aoStats = spec.merge?.ao === false ? null : bakeSceneAO(bucketList.map((x) => x.arrays));
  for (const { b, arrays } of bucketList) {
    const { attributes, indices, iCount, ranges } = writeBaked(arrays);
    const mat = json.materials[b.material];
    const name = `merged-${b.cell[0] === 'cut' ? '' : `c${b.cell.join('_').replace(/-/g, 'm')}-`}${mat.name}${b.cutFor.length ? `-cut-${b.cutFor.join('_')}` : ''}${b.band ? `-${b.band}` : ''}${b.cast ? '' : '-noshadow'}`;
    json.meshes.push({ name, primitives: [{ attributes, indices, material: b.material, mode: 4 }] });
    roots.push(addNode({ name, mesh: json.meshes.length - 1, extras: { forge: { merged: { cell: b.cell, size: mergeCell, instances: ranges }, ...(b.cutFor.length ? { cutFor: b.cutFor } : {}), ...(b.band ? { cutBand: b.band } : {}), ...(b.cast ? {} : { castShadow: false }) } } }));
    mergedInfo.push({ name, parts: b.parts.length, instances: Object.keys(ranges).length, triangles: iCount / 3 });
  }

  // ---- lamp stubs (README "Lamp stubs") ----
  // They never move, so every stub shares one node per material (a few draws per scene, not two per lamp); the
  // per-lamp index ranges let the engine fade one lamp where it covers a character. Kept out of the AO bake: a
  // lamp hanging at 2.4 m would darken the floor under its own pool.
  const stubBuckets = new Map();
  const stubAnchors = [];
  for (const s of stubsWanted) {
    const a = assets.get(s.asset) ?? fail(`placement ${s.p.id}: lamp stub "${s.asset}" is not in out/manifest.json`);
    used.assets.add(a.id);
    const g = loadGlb(a.file);
    const state = s.p.materialState;
    const swaps = state ? (a.materialStates?.[state] ?? fail(`placement ${s.p.id}: ${a.id} has no materialState "${state}"`)) : null;
    const light = (spec.lights ?? []).find((l) => l.for === s.inst || l.for === s.p.id);
    const walkStub = (si, M) => {
      const n = g.json.nodes[si];
      const W = m4Mul(M, trsMatrix(n.translation, n.rotation, n.scale));
      if (n.mesh !== undefined) for (const prim of g.json.meshes[n.mesh].primitives) {
        let mat = g.json.materials[prim.material];
        const sw = swaps?.[mat.name];
        if (sw) mat = { ...mat, name: safe(sw.slot), pbrMetallicRoughness: { ...mat.pbrMetallicRoughness, baseColorFactor: [...sw.baseColor, 1], metallicFactor: sw.metallic, roughnessFactor: sw.roughness },
          ...(sw.emissive ? { emissiveFactor: sw.emissive } : {}), extras: { ...mat.extras, forge: { ...fxRead(mat.extras), slot: sw.slot } } };
        const fin = plainFinish(mat);
        const mi = fin ? addMaterial(fin.material, 'vc') : addMaterial(mat, safe(a.id));
        if (!stubBuckets.has(mi)) stubBuckets.set(mi, []);
        stubBuckets.get(mi).push({ g, prim, world: W, inst: s.inst, tint: fin?.tint ?? null });
      }
      for (const c of n.children ?? []) walkStub(c, W);
    };
    for (const r of g.json.scenes[g.json.scene ?? 0].nodes) walkStub(r, trsMatrix(s.at, qYaw(s.rotY)));
    const b = a.bounds;
    stubAnchors.push({ name: `lamp-stub-${s.inst}`, translation: [s.at[0] + (b.min[0] + b.max[0]) / 2, s.at[1] + (b.min[1] + b.max[1]) / 2, s.at[2] + (b.min[2] + b.max[2]) / 2].map(r6),
      extras: { forge: { role: 'lamp.stub', lamp: s.inst, asset: a.id, ...(s.p.ref ? { entity: s.p.ref } : {}), ...(light ? { light: light.id } : {}), ...(state ? { materialState: state } : {}),
        fadeOverCharacters: true, radius: r6(Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]) / 2), castShadow: false } } });
  }
  const stubMeshNodes = [];
  for (const [material, parts] of [...stubBuckets.entries()].sort(([x], [y]) => x - y)) {
    const { attributes, indices, ranges } = bakeParts(parts);
    const name = `lamp-stubs-${json.materials[material].name}`;
    json.meshes.push({ name, primitives: [{ attributes, indices, material, mode: 4 }] });
    roots.push(addNode({ name, mesh: json.meshes.length - 1, extras: { forge: { role: 'lamp.stubs', fadeOverCharacters: true, castShadow: false, merged: { cell: ['lamp.stub'], size: 0, instances: ranges } } } }));
    stubMeshNodes.push(name);
  }
  for (const n of stubAnchors) roots.push(addNode({ ...n, extras: { forge: { ...n.extras.forge, meshes: stubMeshNodes } } }));

  // ---- characters ----
  const actors = [];
  for (const c of (isSet ? [] : spec.characters ?? []).map(withGait)) {
    const e = chars.get(c.character) ?? fail(`character ${c.id}: "${c.character}" is not in out/manifest.json characters`);
    used.characters.add(e.id);
    const lib = manifest.animationLibraries.find((l) => l.rig === e.rig && !l.imported) ?? fail(`character ${c.id}: no library for rig ${e.rig}`);
    const clips = loadLibrary(lib.file);
    const clipOf = (name, layer = 'base') => {
      const k = clips[name] ?? fail(`character ${c.id}: clip "${name}" is not in ${lib.file}`);
      if (k.layer !== layer) fail(`character ${c.id}: clip "${name}" is a ${k.layer} clip, used as ${layer}`);
      used.clips.add(name);
      return k;
    };
    const g = loadGlb(e.file);
    const at0 = c.patrol ? [c.patrol.path[0].at[0], c.at[1], c.patrol.path[0].at[1]] : c.at;
    const yaw0 = c.patrol ? (c.patrol.path[0].faceY ?? headingOf(c.patrol.path.at(-1).at, c.patrol.path[0].at)) : (c.rotY ?? 0);
    const P = trsMatrix(at0, qYaw(yaw0));
    const q0 = qYaw(yaw0);
    const key = `${c.id}`;
    const vertexXf = {
      key,
      POSITION: { key, fn: (d) => { const o = new Float32Array(d.length); for (let i = 0; i < d.length; i += 3) { const v = qRot(q0, [d[i], d[i + 1], d[i + 2]]); o[i] = v[0] + at0[0]; o[i + 1] = v[1] + at0[1]; o[i + 2] = v[2] + at0[2]; } return o; } },
      NORMAL: { key: `${key}r`, fn: (d) => { const o = new Float32Array(d.length); for (let i = 0; i < d.length; i += 3) o.set(qRot(q0, [d[i], d[i + 1], d[i + 2]]), i); return o; } },
    };
    vertexXf.delta = vertexXf.NORMAL;
    const sceneRoots = g.json.scenes[g.json.scene ?? 0].nodes;
    const meshSrc = sceneRoots.find((i) => g.json.nodes[i].skin !== undefined) ?? fail(`${e.file}: no skinned mesh at the scene root`);
    const jointSrc = sceneRoots.find((i) => i !== meshSrc);
    const byName = {};
    const walk = (si, isTop) => {
      const s = g.json.nodes[si];
      const sx = fxRead(s.extras);
      const n = { name: `${c.id}-${s.name}` };
      // The joint tree's top carries the placement, so the rest pose stands at the scene point (IBMs re-made below).
      if (isTop) { const q = qMul(q0, s.rotation ?? [0, 0, 0, 1]); n.translation = qRot(q0, s.translation ?? [0, 0, 0]).map((v, k) => r6(v + at0[k])); n.rotation = q.map(r6); }
      else { if (s.translation) n.translation = s.translation; if (s.rotation) n.rotation = s.rotation; if (s.scale) n.scale = s.scale; }
      n.extras = { forge: { ...sx, ...(sx.socket ? {} : { joint: s.name }), instance: c.id } };
      const i = addNode(n);
      byName[s.name] = i;
      const kids = (s.children ?? []).map((k) => walk(k, false));
      if (kids.length) n.children = kids;
      return i;
    };
    const top = walk(jointSrc, true);
    const srcSkin = g.json.skins[g.json.nodes[meshSrc].skin];
    const ibmSrc = g.read(srcSkin.inverseBindMatrices);
    const Pinv = m4InvRigid(P);
    const ibm = new Float32Array(ibmSrc.length);
    for (let k = 0; k < ibmSrc.length; k += 16) ibm.set(m4Mul(Array.from(ibmSrc.subarray(k, k + 16)), Pinv), k);
    json.skins.push({ name: c.id, joints: srcSkin.joints.map((j) => byName[g.json.nodes[j].name]), inverseBindMatrices: doc.accessor(ibm, 'MAT4'), skeleton: top });
    const srcMesh = g.json.meshes[g.json.nodes[meshSrc].mesh];
    const targetNames = srcMesh.primitives.some((p) => p.targets?.length) ? (srcMesh.extras?.targetNames ?? fxRead(srcMesh.extras).targetNames ?? []) : [];
    const role = c.role ?? ['guard', 'player', 'civilian'].find((r) => e.tags?.includes(r)) ?? 'civilian';
    const roleSlot = palette.slots?.[`role.${role}`];
    const meshNode = addNode({ name: c.id, mesh: copyMesh(g, g.json.nodes[meshSrc].mesh, safe(e.id), null, vertexXf), skin: json.skins.length - 1,
      extras: { forge: { instance: c.id, character: e.id, rig: e.rig, clip: c.clip, role, ...(roleSlot ? { outline: { slot: `role.${role}`, color: roleSlot.color } } : {}),
        ...(c.overlays?.length ? { overlays: c.overlays } : {}), ...(c.patrol ? { patrol: { ...(c.patrol.gait ? { gait: c.patrol.gait } : {}), clip: c.patrol.clip, speed: c.patrol.speed, turnCapDegPerS: c.patrol.alert ? (e.locomotion?.turnRate ?? TURN_CAP).alerted : c.patrol.turnRate ?? (e.locomotion?.turnRate ?? TURN_CAP).relaxed } } : {}),
        ...(c.ref ? { entityId: c.ref } : {}) } } });
    roots.push(meshNode, top);
    instances.push({ id: c.id, kind: 'character', character: e.id, file: e.file });
    actors.push({ spec: c, entry: e, nodes: json.nodes, byName, top, meshNode, clipOf, clips, at0, yaw0, targetNames, defaultWeights: srcMesh.weights ?? targetNames.map(() => 0), virtual: {} });
  }
  const actorById = new Map(actors.map((a) => [a.spec.id, a]));
  // Head socket for the gaze: the first of these the character has.
  const headSocket = (a) => ['gaze', 'eyes', 'head', 'head_top'].map((s) => a.byName[`socket_${s}`]).find((i) => i !== undefined) ?? a.byName.head;
  // `gaze` is a baked node on the floor under the head that turns with the head's yaw (cone); `aim: gaze` gives a
  // socket's position with the gaze's yaw (torch beam and light). Both are filled per frame in the loop below.
  const attachNode = (att, what) => {
    const a = actorById.get(att.to) ?? fail(`${what}: attach.to "${att.to}" is not a character in this scene`);
    if (att.socket === 'gaze' || att.aim === 'gaze') {
      if (headSocket(a) === undefined) fail(`${what}: ${a.entry.id} has no head socket or head joint for the gaze`);
      const sock = att.socket === 'gaze' ? null : att.socket;
      if (sock && a.byName[`socket_${sock}`] === undefined) fail(`${what}: ${a.entry.id} has no socket "${sock}"`);
      const vkey = sock ? `${sock}-aim` : 'gaze';
      if (a.virtual[vkey] === undefined) {
        a.virtual[vkey] = { node: addNode({ name: `${a.spec.id}-${vkey}`, extras: { forge: { instance: a.spec.id, baked: sock ? { position: `socket ${sock}`, yaw: 'gaze' } : { position: 'head on the floor', yaw: 'head' } } } }), socket: sock };
        roots.push(a.virtual[vkey].node);
      }
      return a.virtual[vkey].node;
    }
    if (!att.socket || att.socket === 'root') return a.byName.root ?? fail(`${what}: ${a.entry.id} has no root joint`);
    return a.byName[`socket_${att.socket}`] ?? fail(`${what}: ${a.entry.id} has no socket "${att.socket}"`);
  };

  // ---- effects ----
  for (const v of (spec.vfx ?? []).filter((x) => !(isSet && x.attach))) {
    const placed = placeVfx(v.id, v.vfx, { at: v.attach ? (v.at ?? [0, 0, 0]) : (v.at ?? fail(`vfx ${v.id}: needs at or attach`)), rotY: v.rotY, scale: v.scale, state: v.state, extras: v.attach ? { attachedTo: v.attach } : {} });
    const rf = json.nodes[placed.root].extras.forge;
    if (v.clip === 'walls') {
      // The shape the runtime clips against extras.forge.occluders each frame (round-3 art A3-7, AI3-6).
      const b = placed.entry.bounds;
      const s = v.scale ?? [1, 1, 1];
      if (placed.entry.runtime?.occlusion || placed.entry.runtime?.anchor?.startsWith('socket:head')) {
        const half = placed.entry.runtime?.occlusion?.fovDeg ? placed.entry.runtime.occlusion.fovDeg / 2 : Math.asin(Math.min(1, b.max[0] / b.max[2])) / deg;
        rf.clipFan = { range: r6(b.max[2] * s[2]), halfAngleDeg: r6(half), y: r6(b.max[1] * s[1]) };
      } else rf.clipBeam = { length: r6(b.max[2] * s[2]) };
    }
    if (v.attach) {
      const parent = json.nodes[attachNode(v.attach, `vfx ${v.id}`)];
      parent.children = [...(parent.children ?? []), placed.root];
    } else roots.push(placed.root);
    vfxAnimated.push(placed);
  }

  // ---- baked lamp occlusion (engine/scene-lightmask.mjs): a top-down mask texture plus a polygon per lamp ----
  const lightMask = bakeLightMask(spec, manifest, OUT);
  let lightMaskTexture = null;
  if (lightMask) {
    json.images = [{ name: `${safe(id)}-lightmask`, mimeType: 'image/png', bufferView: doc.view(new Uint8Array(lightMask.png)) }];
    // Linear filter for a soft edge; clamp so texels past the baked area never wrap onto the far side of the level.
    json.samplers = [{ magFilter: 9729, minFilter: 9729, wrapS: 33071, wrapT: 33071 }];
    json.textures = [{ name: `${safe(id)}-lightmask`, sampler: 0, source: 0 }];
    lightMaskTexture = 0;
  }

  // ---- lights (KHR_lights_punctual); only lights marked castShadow cast (T3-3) ----
  const lightDefs = [];
  const addLight = (l, source) => {
    const max = { point: 5000, spot: 5000, directional: 120000 }[l.type];
    if (l.intensity > max) fail(`light ${l.id}: ${l.intensity} ${l.type === 'directional' ? 'lx' : 'cd'} is above ${max}`);
    const def = { name: l.id, type: l.type, color: hexLinear(l.color), intensity: l.intensity };
    if (l.range && l.type !== 'directional') def.range = l.range;
    if (l.type === 'spot') {
      const outer = (l.outerConeDeg ?? 45) * deg, inner = (l.innerConeDeg ?? 0) * deg;
      if (!(inner < outer)) fail(`light ${l.id}: innerConeDeg must be below outerConeDeg`);
      def.spot = { innerConeAngle: r6(inner), outerConeAngle: r6(outer) };
    }
    if (l.castShadow) def.extras = { forge: { shadow: true } };
    lightDefs.push(def);
    const n = { name: `light-${l.id}`, extensions: { KHR_lights_punctual: { light: lightDefs.length - 1 } }, extras: { forge: { light: l.id, unit: l.type === 'directional' ? 'lx' : 'cd', source, shadow: Boolean(l.castShadow), ...(l.for ? { for: l.for } : {}),
      ...(lightMask?.perLight.has(l.id) ? { lightMask: lightMask.perLight.get(l.id) } : {}) } } };
    if (l.attach) {
      // A socket's +Z is its facing; the light shines down -Z, so turn it half way round.
      n.rotation = [0, 1, 0, 0];
      const i = addNode(n);
      const parent = json.nodes[attachNode(l.attach, `light ${l.id}`)];
      parent.children = [...(parent.children ?? []), i];
      return;
    }
    const at = l.at ?? [0, 0, 0];
    n.translation = at.map(r6);
    if (l.type !== 'point') n.rotation = qLookAt(at, l.aim ?? fail(`light ${l.id}: a ${l.type} light needs aim`)).map(r6);
    roots.push(addNode(n));
  };
  for (const l of preset.lights ?? []) addLight(l, `lights/${spec.lighting.preset}`);
  for (const l of (spec.lights ?? []).filter((x) => !(isSet && x.attach))) addLight(l, 'scene');

  // ---- cameras ----
  // The set keeps only the game camera: the rest are preview shots of the diorama.
  const cameraSpecs = isSet ? spec.cameras.filter((c) => c === gameCam) : spec.cameras;
  for (const c of cameraSpecs) {
    let eye, cam;
    if (c.type === 'iso') {
      const e = c.elevationDeg * deg, y = c.yawDeg * deg, d = c.distance;
      eye = [c.target[0] + d * Math.cos(e) * Math.sin(y), c.target[1] + d * Math.sin(e), c.target[2] + d * Math.cos(e) * Math.cos(y)];
      const aspect = c.aspect ?? 16 / 9;
      cam = { name: c.id, type: 'orthographic', orthographic: { xmag: r6(c.ymag * aspect), ymag: c.ymag, znear: c.znear ?? 0.1, zfar: c.zfar ?? 400 } };
    } else {
      eye = c.at ?? fail(`camera ${c.id}: a perspective camera needs at`);
      cam = { name: c.id, type: 'perspective', perspective: { yfov: r6((c.yfovDeg ?? 40) * deg), znear: c.znear ?? 0.05, zfar: c.zfar ?? 200, ...(c.aspect ? { aspectRatio: c.aspect } : {}) } };
    }
    if (cam[cam.type].zfar <= cam[cam.type].znear) fail(`camera ${c.id}: zfar must be beyond znear`);
    json.cameras.push(cam);
    roots.push(addNode({ name: `camera-${c.id}`, camera: json.cameras.length - 1, translation: eye.map(r6), rotation: qLookAt(eye, c.target).map(r6),
      extras: { forge: { camera: c.id, preset: c.type, ...(c.type === 'iso' ? { elevationDeg: c.elevationDeg, yawDeg: c.yawDeg, target: c.target } : { target: c.target }) } } }));
  }

  // ---- the loop: one animation for everything that moves ----
  let schedules = actors.map((a) => schedule(a, fail, blockers, inWindow));
  let duration = Math.max(1, ...schedules.map((s) => s.duration), ...vfxAnimated.flatMap((v) => (v.g.json.animations ?? []).map(() => v.entry.runtime.duration)));
  duration = Math.ceil(duration * FPS - 1e-6) / FPS;
  // Loop seam (round-4 tech T4-2, animation N4-1): every patrol ends exactly on the scene loop. A shorter patrol
  // stands longer at its first stop, so the scene wraps while each guard stands where its loop began, instead of
  // fading between two places on its route.
  schedules = schedules.map((s, i) => (actors[i].spec.patrol && s.duration < duration - 1e-9 ? schedule(actors[i], fail, blockers, inWindow, duration - s.duration) : s));
  for (const [i, s] of schedules.entries()) if (actors[i].spec.patrol && Math.abs(s.duration - duration) > 1e-6) fail(`character ${actors[i].spec.id}: patrol loop ${s.duration} s does not close on the scene loop ${duration} s`);
  const frames = Math.round(duration * FPS);
  const times = new Float32Array(frames + 1).map((_, k) => k / FPS);
  const input = doc.json.accessors.length;
  doc.accessor(times, 'SCALAR', { minmax: true });
  const channels = [], samplers = [];
  const track = (node, path, values) => {
    if (isSet) return;
    const w = path === 'rotation' ? 4 : path === 'weights' ? 1 : 3;
    // Rotations as normalized SHORT, which core glTF 2.0 allows for rotation outputs (translations must stay float
    // without KHR_mesh_quantization): half the bytes, 3e-5 per component.
    const out = path === 'rotation' ? doc.accessor(Int16Array.from(values.flat(), (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767)), 'VEC4', { normalized: true })
      : doc.accessor(new Float32Array(values.flat().map(r6)), { 4: 'VEC4', 3: 'VEC3', 1: 'SCALAR' }[w]);
    samplers.push({ input, interpolation: 'LINEAR', output: out });
    channels.push({ sampler: samplers.length - 1, target: { node, path } });
  };
  // Every value is evaluated at t and, inside the last BLEND seconds, faded toward its own continuation past the
  // loop (t - duration), so frame `duration` equals frame 0 for any engine that loops the animation.
  const seam = (f, t, isQuat) => {
    const w = smooth((t - (duration - BLEND)) / BLEND);
    if (w <= 0) return f(t);
    return isQuat ? qNlerp(f(t), f(t - duration), w) : lerp(f(t), f(t - duration), w);
  };
  const motion = [];
  schedules.forEach((s, ai) => {
    const a = actors[ai];
    // Characters whose own loop is shorter than the scene's are faded across the scene's seam like the effects.
    const poses = Array.from(times, (t) => {
      const w = smooth((t - (duration - BLEND)) / BLEND);
      return w > 0 ? blendPose(s.pose(t), s.pose(t - duration), w) : s.pose(t);
    });
    if (a.spec.patrol) s.report.footLock = footLock(a, poses);
    const bones = Object.keys(poses[0]).filter((b) => b !== '__w');
    for (const bone of bones) {
      const node = a.byName[bone];
      if (node === undefined) continue;
      if (poses[0][bone].rotation) track(node, 'rotation', poses.map((p) => p[bone].rotation));
      if (poses[0][bone].translation) track(node, 'translation', poses.map((p) => p[bone].translation));
    }
    // Hand poses as morph weights (T3-5, N3-3): Three, Blender and Godot all animate them.
    if (a.targetNames.length && poses[0].__w) track(a.meshNode, 'weights', poses.map((p) => p.__w));
    // Forward kinematics per frame: baked gaze and aim nodes and the animation bounds.
    const fk = poses.map((p) => fkWorld(json.nodes, a.top, a.byName, p));
    const head = headSocket(a);
    const hips = a.byName.hips ?? a.top;
    const yawOfM = (m) => Math.atan2(m[8], m[10]) / deg;
    const gazeYaw = head !== undefined ? fk.map((W) => yawOfM(W.get(head))) : null;
    for (const v of Object.values(a.virtual)) {
      const T = [], R = [];
      fk.forEach((W, k) => {
        if (v.socket) {
          const m = W.get(a.byName[`socket_${v.socket}`]);
          const f = norm3([m[8], m[9], m[10]]);
          T.push([m[12], m[13], m[14]]);
          R.push(qMul(qYaw(gazeYaw[k]), qPitch(-Math.asin(Math.max(-1, Math.min(1, f[1]))) / deg)));
        } else {
          const m = W.get(head);
          T.push([m[12], a.at0[1], m[14]]);
          R.push(qYaw(gazeYaw[k]));
        }
      });
      track(v.node, 'translation', T);
      track(v.node, 'rotation', R);
      // The rest transform is frame 0, for loaders and budget tools that never play the animation.
      Object.assign(json.nodes[v.node], { translation: T[0].map(r6), rotation: R[0].map(r6) });
    }
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    let radius = 0;
    for (const W of fk) {
      const c = W.get(hips);
      for (const m of W.values()) {
        for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], m[12 + k]); hi[k] = Math.max(hi[k], m[12 + k]); }
        radius = Math.max(radius, Math.hypot(m[12] - c[12], m[13] - c[13], m[14] - c[14]));
      }
    }
    // Bones sit inside the body; the pad covers flesh, clothes, hair and the chunky restyle's bigger hands and head.
    const PAD = 0.35;
    json.nodes[a.meshNode].extras.forge.bounds = { min: [lo[0] - PAD, Math.min(lo[1] - 0.05, a.at0[1]), lo[2] - PAD].map(r6), max: [hi[0] + PAD, hi[1] + PAD, hi[2] + PAD].map(r6),
      cullCenter: json.nodes[hips].name, cullRadius: r6(radius + PAD), note: 'Union over every frame of the loop. Cull with a sphere of cullRadius around the cullCenter joint each frame.' };
    motion.push({ id: a.spec.id, ...s.report });
  });
  for (const v of vfxAnimated) {
    for (const an of v.g.json.animations ?? []) {
      const d = v.entry.runtime.duration;
      for (const ch of an.channels) {
        const s = an.samplers[ch.sampler];
        const ti = v.g.read(s.input), vals = v.g.read(s.output);
        const isQuat = ch.target.path === 'rotation';
        const w = isQuat ? 4 : 3;
        const f = (t) => sampleTrack(ti, vals, w, v.entry.runtime.loop ? ((t % d) + d) % d : t, s.interpolation === 'STEP', isQuat);
        const node = v.byName[v.g.json.nodes[ch.target.node].name];
        if (node === undefined) continue;
        track(node, ch.target.path, Array.from(times, (t) => (v.entry.runtime.loop ? seam(f, t, isQuat) : f(t))));
      }
    }
  }
  const animName = safe(id).replace(/-/g, '_');
  if (channels.length && !isSet) json.animations.push({ name: animName, channels, samplers, extras: { forge: { loop: true, duration, fps: FPS, note: 'Every character clip, patrol, hand pose, gaze and looping effect in the scene, baked on one timeline; play it looped.' } } });

  // ---- assemble ----
  const { lights: _l, $schema: _s, targets: _t, shadows: _sh, description: _d, ...lighting } = preset;
  json.asset = { version: '2.0', generator: `asset-forge ${FORGE_VERSION} scene` };
  const copyrights = [...new Set([...read].sort((x, y) => (x.file < y.file ? -1 : 1)).map((g) => g.json.asset?.copyright).filter(Boolean))];
  if (copyrights.length) json.asset.copyright = copyrights.join(' ');
  const focus = spec.focus ?? rooms.find((r) => actors.some((a) => a.entry.tags?.includes('player') && r.rects.some((q) => inRect([a.at0[0], a.at0[2]], q))))?.id ?? rooms[0]?.id ?? null;
  json.scenes = [{ name: animName, nodes: roots, extras: { forge: {
    sceneId: id, sceneVersion: spec.sceneVersion, label: spec.label, form: spec.form ?? 'iso', metresPerTile: 1, window: win ?? null,
    lighting: { preset: spec.lighting.preset, ...lighting }, loop: channels.length && !isSet ? { animation: animName, duration } : null, defaultCamera: cameraSpecs[0].id,
    ...(isSet ? { variant: 'set', note: 'Static set for the game loader: no characters, no baked loop, no character effects or lights, the game camera only. Placement roots carry extras.forge.entityId, the game map entity they came from; `entities` lists them.',
      entities: json.nodes.filter((n) => n.extras?.forge?.entityId).map((n) => ({ entityId: n.extras.forge.entityId, node: n.name, asset: n.extras.forge.id, ...(n.extras.forge.state ? { state: n.extras.forge.state } : {}) })) } : {}),
    rooms: rooms.map((r) => ({ id: r.id, rects: r.rects, ...(r.label ? { label: r.label } : {}) })), focus,
    occluders,
    xray: { what: 'characters behind any occluder draw as a flat silhouette in their extras.forge.outline colour', depthFunc: 'greater', depthWrite: false, order: 'after the set, before the characters' },
    cut: 'Nodes with extras.forge.cutFor hide while one of those rooms is in focus (the game camera cut-away).',
    ...(stubAnchors.length ? { lampStubs: { meshes: stubMeshNodes, lamps: stubAnchors.length, contract: 'README.md, Scenes: Lamp stubs',
      rule: 'Each lamp-stub-<lamp> node (role lamp.stub) marks one lamp\'s visible source; its geometry is the index range merged.instances[<lamp>] in every lamp-stubs-* node (role lamp.stubs). Where a stub\'s screen disc (centre, radius) covers a character, fade that lamp\'s ranges toward about 25% over about 0.15 s; restore when clear.' } } : {}),
    // Runtime rules the per-view budget assumes (round-4 tech T4-3, T4-5); viewer/scene-player.js applies both.
    lightPool: { size: DEFAULT_BUDGET.viewLights, rule: 'Keep at most `size` non-shadow punctual lights visible: the ones nearest the focus room. The count never changes, so no shader recompiles; the rest show only their emissive lamp stand-ins.' },
    shadowFit: { margin: PLAY_MARGIN, rule: 'Fit the directional light\'s orthographic shadow box to the focus room plus `margin` metres, floor to wall top, each time the focus changes; not to the whole level.' },
    ...(aoStats ? { ao: { baked: 'COLOR_0 of the merged statics', radius: aoStats.radius, strength: aoStats.strength, meanAO: aoStats.meanAO } } : {}),
    ...(lightMask ? { lightMask: { texture: lightMaskTexture, ...lightMask.info,
      rule: 'Lamps cast no real-time shadow; this is their baked occlusion. Texel (u, v) covers world x = origin[0] + u * size[0], z = origin[1] + (v * layers - layer) * size[1] (v from the top row; layer k is the k-th band of rows). A light node with extras.forge.lightMask {layer, channel} multiplies its direct light by that layer\'s channel sampled at the shaded point\'s world XZ, on every surface; lights without it are unmasked. Lamps whose ranges overlap never share a channel. extras.forge.lightMask.polygon is the same visibility as a world-XZ polygon (lit inside).' } } : {}),
    cutPolicy: { default: 'walls-down', 'walls-down': 'Nodes with cutBand "low" hide always (camera-side walls and tall props stand at cut.low, about 0.9 m); nodes with cutFor hide while one of those rooms is in focus.', 'walls-up': 'Only the focus rule.' },
  } } }];
  json.extensionsUsed = ['KHR_lights_punctual'];
  json.extensions = { KHR_lights_punctual: { lights: lightDefs } };
  for (const k of ['skins', 'cameras', 'animations', 'materials']) if (!json[k].length) delete json[k];

  // ---- performance budget (T3-2, TI3-1) ----
  const budget = sceneBudget(json, spec.budget ?? {});
  const bytes = doc.toBytes();

  // ---- check ----
  const report = validateScene(bytes, palette);
  if (budget.viewOver.length && budget.budget.views === 'report') lint.push(`budget (views: report): ${budget.viewOver.join('; ')}`);
  if (budget.raised.length) report.errors.push({ code: 'FORGE_SCENE_BUDGET', message: budget.raised.join('; ') });
  if (budget.over.length && !allowOver) report.errors.push({ code: 'FORGE_SCENE_BUDGET', message: `over the performance budget: ${budget.over.join('; ')} (engine/scene-budget.mjs; --allow-over to debug)` });
  const triangles = countTriangles(json);
  const rel = (p) => p.slice(ROOT.length);
  const code = ['engine/scene-cli.mjs', 'engine/scene-budget.mjs', 'engine/gltf.mjs', 'engine/scene-ao.mjs', 'engine/scene-lightmask.mjs', 'schema/scene.schema.json', 'validate/gltf-validate.mjs', `palettes/${paletteName}.json`];
  const entry = {
    id, label: spec.label, file: `scenes/${id}.glb`, sha256: sha(bytes), bytes: bytes.length, triangles,
    nodes: json.nodes.length, meshes: json.meshes.length, materials: json.materials?.length ?? 0,
    lights: lightDefs.map((l) => ({ name: l.name, type: l.type, intensity: l.intensity, unit: l.type === 'directional' ? 'lx' : 'cd', castShadow: Boolean(l.extras?.forge?.shadow) })),
    cameras: spec.cameras.map((c) => c.id), defaultCamera: spec.cameras[0].id,
    animation: channels.length ? { name: animName, duration, channels: channels.length } : null,
    characters: actors.map((a) => ({ id: a.spec.id, character: a.entry.id, clips: [...a.clipsUsed], rate: a.rate ?? null })),
    instances: instances.length, extensionsUsed: ['KHR_lights_punctual'],
    ...(lightMask ? { lightMask: { ...lightMask.info, lights: Object.fromEntries([...lightMask.perLight].map(([k, v]) => [k, { layer: v.layer, channel: v.channel, darkShare: v.darkShare }])), contract: 'README.md, Scenes: Lamp occlusion' } } : {}),
    rooms: rooms.map((r) => r.id), focus,
    budget: { figures: budget.figures, limits: budget.budget, shadowPasses: budget.perLight, views: budget.views, merged: { cell: mergeCell, nodes: mergedInfo.length, parts: mergedInfo.reduce((s, m) => s + m.parts, 0) } },
    motion,
    lint,
    uses: { assets: [...used.assets].sort(), vfx: [...used.vfx].sort(), characters: [...used.characters].sort(), clips: [...used.clips].sort() },
    // Everything the bytes depend on: a stale scene fails the scene test and lock:check instead of skipping.
    inputs: Object.fromEntries([
      [rel(specPath), sha(readFileSync(specPath))], [rel(presetPath), sha(readFileSync(presetPath))],
      ...code.map((f) => [f, sha(readFileSync(join(ROOT, f)))]),
      ...[...read].map((g) => [`out/${g.file}`, g.sha256]),
      ...(lightMask?.files ?? []).map((f) => [rel(f), sha(readFileSync(f))]),
      // A generated spec: the converter and its mapping table made it (the game's own files are pinned by
      // source.sha256 inside the spec and checked by validate/map-to-scene.test.mjs).
      ...(spec.source?.generator ? [spec.source.generator, 'scenes/mapping/map-mapping.json'].filter((f) => existsSync(join(ROOT, f))).map((f) => [f, sha(readFileSync(join(ROOT, f)))]) : []),
      ...(gaitSource ? [[gaitSource, sha(readFileSync(join(ROOT, gaitSource)))]] : []),
      ['out/manifest.json', sha(readFileSync(join(OUT, 'manifest.json')))], ['out/vfx-manifest.json', sha(readFileSync(join(OUT, 'vfx-manifest.json')))],
    ].sort(([x], [y]) => (x < y ? -1 : 1))),
    lighting: { preset: spec.lighting.preset, ...lighting },
  };
  return { bytes, entry, report };
}

// Foot lock (round-4 animation N4-2b, NI4-2), a post-pass over a patrol's baked poses: while a foot is down (ankle
// within 4.5 cm of its lowest point in the loop) its floor position is held where it landed, and the leg reaches it
// by two-bone IK (hip and knee; the foot keeps its world rotation). Cross-fades and keyed turn remainders no longer
// drag a planted foot. When the foot lifts, the hold lets go over RELEASE frames. A patrol's poses close the loop
// (the last frame is the first), so contacts are found round the loop.
const RELEASE = 3;
function m4Quat(m) {
  const [m00, m01, m02, m10, m11, m12, m20, m21, m22] = [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]];
  const tr = m00 + m11 + m22;
  let q;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s]; }
  return qNorm(q);
}
const qInv = (q) => [-q[0], -q[1], -q[2], q[3]];
const qAxis = (ax, ang) => { const s = Math.sin(ang / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)]; };
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
function qFromTo(u, v) {
  const a = norm3(u), b = norm3(v), c = cross(a, b), d = dot3(a, b);
  if (d < -0.999999) return [0, 0, 0, 1];
  return qNorm([c[0], c[1], c[2], 1 + d]);
}
function footLock(a, poses) {
  const legs = [['leftUpperLeg', 'leftLowerLeg', 'leftFoot'], ['rightUpperLeg', 'rightLowerLeg', 'rightFoot']];
  if (!legs.flat().every((b) => a.byName[b] !== undefined)) return null;
  const N = poses.length - 1;
  const fk = poses.map((p) => fkWorld(a.nodes, a.top, a.byName, p));
  const pos = (k, b) => { const m = fk[k].get(a.byName[b]); return [m[12], m[13], m[14]]; };
  const localRot = (k, b) => poses[k][b]?.rotation ?? a.nodes[a.byName[b]].rotation ?? [0, 0, 0, 1];
  const parentOf = (b) => a.nodes.findIndex((n) => n.children?.includes(a.byName[b]));
  let frames = 0;
  for (const [up, lo, ft] of legs) {
    const y = Array.from({ length: N }, (_, k) => pos(k, ft)[1]);
    const minY = Math.min(...y);
    // A little above the 3 cm the motion test calls planted, so the release happens with the foot already lifting.
    const low = y.map((v) => v < minY + 0.045);
    if (low.every(Boolean) || !low.some(Boolean)) continue;
    const want = new Array(N).fill(null);
    const s0 = low.findIndex((x) => !x);
    for (let k = s0 + 1; k <= s0 + N; k++) {
      const i = k % N;
      if (!low[i] || low[(i - 1 + N) % N]) continue;
      const hold = pos(i, ft);
      let j = i;
      while (low[j]) { want[j] = { at: hold, w: 1 }; j = (j + 1) % N; if (j === i) break; }
      for (let r = 1; r <= RELEASE && !low[j]; r++, j = (j + 1) % N) {
        const w = 1 - r / (RELEASE + 1);
        if (!want[j] || want[j].w < w) want[j] = { at: hold, w };
      }
    }
    const hipParent = parentOf(up);
    for (let k = 0; k < N; k++) {
      if (!want[k]) continue;
      const A = pos(k, up), B = pos(k, lo), C = pos(k, ft);
      const T = [C[0] + (want[k].at[0] - C[0]) * want[k].w, C[1], C[2] + (want[k].at[2] - C[2]) * want[k].w];
      if (Math.hypot(T[0] - C[0], T[2] - C[2]) < 1e-5) continue;
      const la = Math.hypot(...sub3(B, A)), lb = Math.hypot(...sub3(C, B));
      const d = Math.min(Math.max(Math.hypot(...sub3(T, A)), Math.abs(la - lb) + 1e-4), la + lb - 1e-4);
      const n = cross(sub3(A, B), sub3(C, B));
      if (Math.hypot(...n) < 1e-6) continue;
      const th0 = Math.acos(Math.max(-1, Math.min(1, dot3(norm3(sub3(A, B)), norm3(sub3(C, B))))));
      const th = Math.acos(Math.max(-1, Math.min(1, (la * la + lb * lb - d * d) / (2 * la * lb))));
      const R1 = qAxis(norm3(n), th - th0);
      const C1 = qRot(R1, sub3(C, B)).map((v, i) => v + B[i]);
      const R2 = qFromTo(sub3(C1, A), sub3(T, A));
      const Wh = m4Quat(fk[k].get(hipParent)), Wu = m4Quat(fk[k].get(a.byName[up])), Wl = m4Quat(fk[k].get(a.byName[lo]));
      // A world rotation R on a bone with parent world rotation P becomes P^-1 R P on its local rotation.
      const local = (P, R, L) => qNorm(qMul(qMul(qMul(qInv(P), R), P), L));
      const Lu = local(Wh, R2, localRot(k, up));
      const Ll = local(Wu, R1, localRot(k, lo));
      // The foot keeps its world rotation: undo R2 R1 in the lower leg's frame.
      const Lf = local(Wl, qInv(qMul(R2, R1)), localRot(k, ft));
      poses[k] = { ...poses[k], [up]: { ...poses[k][up], rotation: Lu }, [lo]: { ...poses[k][lo], rotation: Ll }, [ft]: { ...poses[k][ft], rotation: Lf } };
      frames++;
    }
  }
  poses[N] = poses[0];
  return { frames };
}

// World matrices of a character's joint tree (joints and sockets) for one pose.
function fkWorld(nodes, top, byName, pose) {
  const out = new Map();
  const nameOf = new Map(Object.entries(byName).map(([k, v]) => [v, k]));
  const visit = (i, parent) => {
    const n = nodes[i];
    const p = pose[nameOf.get(i)] ?? {};
    const L = trsMatrix(p.translation ?? n.translation, p.rotation ?? n.rotation, n.scale);
    const W = parent ? m4Mul(parent, L) : L;
    out.set(i, W);
    for (const c of n.children ?? []) if (nameOf.has(c)) visit(c, W);
  };
  visit(top, null);
  return out;
}

// A character's timeline: segments (clips, root paths) with crossfades between them, evaluated in world space.
//   standing:  one clip at the placement;
//   patrol:    runs between pause waypoints with filleted corners, eased starts and stops and the walk's phase carried
//              by distance (round-3 animation N3-1, N3-2, NI3-1), and turns in place at the pauses capped at 120 deg/s
//              (180 when alerted), played by a turn clip when the library has one for that angle.
function schedule(a, fail, blockers, inWindow, pad = 0) {
  const c = a.spec;
  const overlays = (c.overlays ?? []).map((o) => a.clipOf(o, 'overlay'));
  a.clipsUsed = new Set(overlays.map((o) => o.name));
  const y = c.at[1];
  // Hand weights from a clip's extras.hands: relaxed unless it says otherwise; overlays set only their own side.
  const handW = (hands, base) => a.targetNames.map((nm, k) => {
    const m = /^hand([LR])_(\w+)$/.exec(nm);
    if (!m) return base ? base[k] : a.defaultWeights[k] ?? 0;
    const side = m[1] === 'L' ? 'left' : 'right';
    if (base && !hands?.[side]) return base[k];
    return (hands?.[side] ?? 'relaxed') === m[2] ? 1 : 0;
  });
  const withRoot = (p, r) => {
    const q = qYaw(r.yaw);
    const cr = p.root ?? {};
    return { ...p, root: { rotation: qMul(q, cr.rotation ?? [0, 0, 0, 1]), translation: qRot(q, cr.translation ?? [0, 0, 0]).map((v, k) => v + r.p[k]) } };
  };
  const local = (clip, t) => ({ ...clipPose(clip, t), ...(a.targetNames.length ? { __w: handW(clip.hands) } : {}) });
  const segs = [];
  const report = { turns: [], runs: [] };
  let duration;
  if (!c.patrol) {
    const k = a.clipOf(c.clip);
    a.clipsUsed.add(k.name);
    duration = k.duration;
    segs.push({ start: 0, end: duration, pose: (t) => withRoot(local(k, t), { p: a.at0, yaw: a.yaw0 }) });
  } else {
    const walk = a.clipOf(c.patrol.clip);
    a.clipsUsed.add(walk.name);
    if (!(walk.speed > 0)) fail(`character ${c.id}: patrol clip "${walk.name}" does not travel`);
    const v = c.patrol.speed;
    const rate = v / walk.speed;
    if (rate < RATE_BAND[0] || rate > RATE_BAND[1]) fail(`character ${c.id}: speed ${v} m/s plays ${walk.name} (${walk.speed} m/s) at ${rate.toFixed(2)}x, outside ${RATE_BAND.join('-')}x`);
    a.rate = Math.round(rate * 1000) / 1000;
    const loco = a.entry.locomotion ?? {};
    const cap = c.patrol.alert ? (loco.turnRate ?? TURN_CAP).alerted : c.patrol.turnRate ?? (loco.turnRate ?? TURN_CAP).relaxed;
    const capRad = cap * deg;
    // The fillet that lets the walker hold its speed round a corner at the cap: r = v / turn rate (the gait's own
    // cornerRadius when it names one).
    const ease = { accel: loco.accel ?? ACCEL_TIME, decel: loco.decel ?? DECEL_TIME, radius: Math.max(loco.minCornerRadius ?? MIN_CORNER_RADIUS, c.patrol.cornerRadius ?? v / capRad) };
    const idle = a.clipOf(c.clip);
    a.clipsUsed.add(idle.name);
    const turnClips = Object.values(a.clips).filter((k) => k.turn !== undefined && k.layer === 'base');
    const path = c.patrol.path;
    if (!(path[0].pause > 0)) fail(`character ${c.id}: a patrol starts with a pause at its first waypoint`);
    const stops = path.map((w, i) => (w.pause > 0 ? i : -1)).filter((i) => i >= 0);
    // Runs: from each pause waypoint through the plain ones to the next pause waypoint.
    const runs = stops.map((s, k) => {
      const e = stops[(k + 1) % stops.length];
      const pts = [path[s].at];
      for (let i = (s + 1) % path.length; ; i = (i + 1) % path.length) { pts.push(path[i].at); if (i === e) break; }
      // A wide fillet can cut a corridor corner into a blocker; then the walker takes a tighter corner and slows
      // into it (the arc speed is radius x cap), rather than the build failing (round-4 animation N4-6).
      const clash = (r) => {
        for (let s = 0; s <= r.length; s += 0.05) {
          const q = r.at(s).p;
          if (!inWindow(q[0], q[1])) return `leaves the source window at ${q.map((x) => x.toFixed(2)).join(', ')}`;
          const hit = blockers.find((b) => insideBox(q, b, 0.12));
          if (hit) return `runs through ${hit.id} at ${q.map((x) => x.toFixed(2)).join(', ')}`;
        }
        return null;
      };
      let r = buildRun(pts, v, capRad, ease), why = clash(r);
      for (let radius = ease.radius / 2; why && radius >= 0.1; radius /= 2) { r = buildRun(pts, v, capRad, { ...ease, radius }); why = clash(r); }
      if (why) fail(`character ${c.id}: the patrol ${why}`);
      return r;
    });
    for (const r of runs) report.runs.push({ length: r6(r.length), seconds: r6(r.duration), corners: r.corners });
    const turnDur = (d) => (Math.abs(d) < 1 ? 0 : Math.max(0.4, (1.5 * Math.abs(d)) / cap));
    // Start and stop phases (round-3 animation N3-2): a run starts the walk where a planted foot stands where the
    // idle's foot stands, and its clip time is stretched (at most 10%) to end on such a phase, so blending the walk
    // in and out moves no planted foot.
    const footAt = (clip, t) => {
      const W = fkWorld(a.nodes, a.top, a.byName, { ...clipPose(clip, t), root: { rotation: [0, 0, 0, 1], translation: [0, 0, 0] } });
      return ['leftFoot', 'rightFoot'].map((f) => (a.byName[f] === undefined ? null : W.get(a.byName[f])));
    };
    const idleFeet = footAt(idle, 0);
    const SAMPLES = 60;
    const phases = [];
    if (idleFeet.every(Boolean)) {
      const rows = Array.from({ length: SAMPLES }, (_, k) => ({ t: (k / SAMPLES) * walk.duration, feet: footAt(walk, (k / SAMPLES) * walk.duration) }));
      for (const side of [0, 1]) {
        const minY = Math.min(...rows.map((r) => r.feet[side][13]));
        const best = rows.filter((r) => r.feet[side][13] < minY + 0.02)
          .map((r) => ({ t: r.t, err: Math.hypot(r.feet[side][12] - idleFeet[side][12], r.feet[side][14] - idleFeet[side][14]) }))
          .sort((p, q) => p.err - q.err)[0];
        if (best) phases.push(best);
      }
    }
    const runClock = (len) => {
      if (!phases.length) return { t0: 0, k: 1 };
      const start = [...phases].sort((p, q) => p.err - q.err)[0].t;
      const raw = len / walk.speed;
      let best = { t0: start, k: 1, off: Infinity };
      for (const e of phases) for (let m = Math.floor((raw - e.t + start) / walk.duration) - 1; m <= Math.ceil((raw - e.t + start) / walk.duration) + 1; m++) {
        const total = e.t - start + m * walk.duration;
        if (total <= 0) continue;
        const k = total / raw;
        if (Math.abs(k - 1) < Math.abs(best.k - 1) && Math.abs(k - 1) <= 0.1) best = { t0: start, k };
      }
      return best;
    };
    // Stop clips (round-4 animation fixes, manifest locomotion.stops): a run ends on the gait's L or R stop, entered on
    // the gait frame it starts from (fromFrame), with the walk's distance clock stretched (at most 10%) to arrive on
    // that frame. The clip's root carries the last metres along the path and eases to rest on the idle's first pose.
    const stopTable = loco.stops?.[walk.name];
    const zOf = (clip) => {
      const tr = clip.tracks.root?.translation;
      if (!tr) return () => 0;
      const z0 = sampleTrack(tr.times, tr.values, 3, 0, tr.step, false)[2];
      return (tau) => sampleTrack(tr.times, tr.values, 3, tau, tr.step, false)[2] - z0;
    };
    const planStop = (len) => {
      if (!stopTable || !phases.length) return null;
      const start = [...phases].sort((p, q) => p.err - q.err)[0].t;
      let best = null;
      for (const side of ['left', 'right']) {
        const e = stopTable[side];
        if (!e || !a.clips[e.clip]) continue;
        const Lw = len - e.distance;
        if (Lw < 0.5) continue;
        const raw = Lw / walk.speed, from = e.fromFrame / FPS;
        for (let m = Math.floor((raw - from + start) / walk.duration) - 1; m <= Math.ceil((raw - from + start) / walk.duration) + 1; m++) {
          const total = from - start + m * walk.duration;
          if (total <= 0) continue;
          const kk = total / raw;
          if (Math.abs(kk - 1) <= 0.1 && (!best || Math.abs(kk - 1) < Math.abs(best.k - 1))) best = { side, clip: a.clipOf(e.clip), Lw, k: kk, t0: start };
        }
      }
      if (best) { a.clipsUsed.add(best.clip.name); best.z = zOf(best.clip); }
      return best;
    };
    let t = 0;
    stops.forEach((si, k) => {
      const w = path[si];
      const prevRun = runs[(k - 1 + runs.length) % runs.length], run = runs[k];
      const hIn = prevRun.at(prevRun.length).heading, hOut = run.at(0).heading;
      const face = w.faceY ?? hIn;
      const hold = a.clipOf(w.clip ?? c.clip);
      a.clipsUsed.add(hold.name);
      const d1 = angle(face - hIn), d2 = angle(hOut - face);
      const turns = [[hIn, d1], [face, d2]].map(([from, d]) => {
        const tc = turnClips.filter((q) => Math.sign(q.turn) === Math.sign(d) && Math.abs(Math.abs(q.turn) - Math.abs(d)) <= 45)
          .sort((p, q) => Math.abs(p.turn - d) - Math.abs(q.turn - d))[0];
        let dur = turnDur(d);
        // A turn clip is slowed until its own peak plus the keyed rest stays under the cap.
        if (tc) { dur = Math.max(dur, tc.duration / RATE_BAND[1], (tc.turnPeak * tc.duration + 1.5 * Math.abs(d - tc.turn)) / cap); a.clipsUsed.add(tc.name); }
        return { from, d, dur, clip: tc ?? null };
      });
      // The first stop also absorbs the loop-seam pad (see buildScene).
      const pause = Math.max(w.pause, turns[0].dur + turns[1].dur) + (k === 0 ? pad : 0);
      const at = [w.at[0], y, w.at[1]];
      const turnSeg = (start, tr) => ({
        start, end: start + tr.dur,
        pose: (tt) => {
          const u = Math.min(Math.max((tt - start) / (tr.dur || 1), 0), 1);
          if (tr.clip) {
            // The clip turns by its own angle; the keyed yaw adds only the rest, so the root ends on the new heading.
            const p = local(tr.clip, u * tr.clip.duration);
            return withRoot(p, { p: at, yaw: tr.from + (tr.d - tr.clip.turn) * smooth(u) });
          }
          return withRoot(local(idle, tt), { p: at, yaw: tr.from + tr.d * smooth(u) });
        },
      });
      if (turns[0].dur) { segs.push(turnSeg(t, turns[0])); report.turns.push({ at: w.at, deg: r6(turns[0].d), seconds: r6(turns[0].dur), clip: turns[0].clip?.name ?? null }); }
      const hs = t + turns[0].dur, he = t + pause - turns[1].dur;
      if (he > hs) segs.push({ start: hs, end: he, pose: (tt) => withRoot(local(hold, tt - hs), { p: at, yaw: face }) });
      if (turns[1].dur) { segs.push(turnSeg(he, turns[1])); report.turns.push({ at: w.at, deg: r6(turns[1].d), seconds: r6(turns[1].dur), clip: turns[1].clip?.name ?? null }); }
      t += pause;
      // Stops and starts (round-4 tech T4-9, animation N4-2): the walk alone plays while the root moves, its clock
      // driven by distance so the planted foot holds through the speed ramps, and the run's segment carries a
      // half-blend of standing walk pose at each end. The cross-fades to and from the idle therefore happen with
      // the root at rest: no planted foot is dragged by an idle that travels with a moving root. The clock is
      // stretched (at most 10%) so the walk stops on the phase whose planted foot stands where the idle's does.
      const rs = t + HALF;
      const plan = planStop(run.length);
      const moving = plan ? run.rebuild(plan.Lw) : run;
      const clock = plan ? { t0: plan.t0, k: plan.k } : runClock(run.length);
      const total = moving.duration + (plan ? plan.clip.duration : 0);
      const walkAt = (s) => { const r = run.at(s); return withRoot(local(walk, clock.t0 + (s / walk.speed) * clock.k), { p: [r.p[0], y, r.p[1]], yaw: r.heading }); };
      segs.push({
        start: t, end: rs + total + HALF,
        pose: (tt) => {
          const u = Math.min(Math.max(tt - rs, 0), total);
          if (!plan || u <= moving.duration) return walkAt(moving.sAt(u));
          const tau = u - moving.duration;
          const s = Math.min(plan.Lw + plan.z(tau), run.length);
          const r = run.at(s);
          // The path places the root, so the clip keeps only its root height and turn.
          const p = local(plan.clip, tau);
          const cr = p.root ?? {};
          const sp = withRoot({ ...p, root: { ...cr, translation: [0, cr.translation?.[1] ?? 0, 0] } }, { p: [r.p[0], y, r.p[1]], yaw: r.heading });
          // A short cross-fade in: the run and jog stops start a few cm off the gait's own foot pose.
          return tau < STOP_FADE ? blendPose(walkAt(Math.min(s, plan.Lw + walk.speed * tau)), sp, smooth(tau / STOP_FADE)) : sp;
        },
      });
      if (plan) report.runs[k].stop = { clip: plan.clip.name, fromMetres: r6(plan.Lw) };
      t = rs + total + HALF;
    });
    duration = Math.ceil(t * FPS - 1e-6) / FPS;
    segs.at(-1).end = duration;
  }
  const n = segs.length;
  const b = Math.min(BLEND, ...segs.map((s) => (s.end - s.start) / 2));
  const base = (t) => {
    const tw = ((t % duration) + duration) % duration;
    let i = segs.findIndex((s) => tw < s.end);
    if (i < 0) i = n - 1;
    const s = segs[i];
    if (n === 1) return s.pose(tw);
    // Neighbours across the loop seam are evaluated one loop away so their time stays continuous.
    const nextT = i === n - 1 ? tw - duration : tw, prevT = i === 0 ? tw + duration : tw;
    if (s.end - tw < b / 2) return blendPose(s.pose(tw), segs[(i + 1) % n].pose(nextT), 0.5 - (s.end - tw) / b);
    if (tw - s.start < b / 2) return blendPose(segs[(i - 1 + n) % n].pose(prevT), s.pose(tw), 0.5 + (tw - s.start) / b);
    return s.pose(tw);
  };
  const pose = (t) => {
    const p = { ...base(t) };
    for (const o of overlays) {
      const w = smooth((t - (duration - BLEND)) / BLEND);
      const op = blendPose(clipPose(o, t), clipPose(o, t - duration), w);
      for (const bone of o.mask ?? Object.keys(o.tracks)) if (op[bone]) p[bone] = op[bone];
      if (p.__w && o.hands) p.__w = handW(o.hands, p.__w);
    }
    return p;
  };
  return { duration, pose, report };
}

// One patrol run: a polyline with its inner corners filleted, and a speed profile that starts and ends at rest,
// accelerates over ease.accel, stops over ease.decel and slows on arcs so the heading never turns faster than the cap.
function buildRun(pts, v, capRad, ease, stopAt = null) {
  const pieces = [];
  const sub = (p, q) => [p[0] - q[0], p[1] - q[1]];
  const len2 = (d) => Math.hypot(d[0], d[1]);
  const unit = (d) => { const l = len2(d) || 1; return [d[0] / l, d[1] / l]; };
  const legs = pts.slice(1).map((p, i) => len2(sub(p, pts[i])));
  let cur = pts[0];
  const corners = [];
  for (let k = 1; k < pts.length - 1; k++) {
    const d1 = unit(sub(pts[k], pts[k - 1])), d2 = unit(sub(pts[k + 1], pts[k]));
    const th = Math.acos(Math.max(-1, Math.min(1, d1[0] * d2[0] + d1[1] * d2[1])));
    if (th < 1e-3) continue;
    const T = Math.min(ease.radius * Math.tan(th / 2), 0.45 * Math.min(legs[k - 1], legs[k]));
    const r = T / Math.tan(th / 2);
    const A = [pts[k][0] - d1[0] * T, pts[k][1] - d1[1] * T];
    const B = [pts[k][0] + d2[0] * T, pts[k][1] + d2[1] * T];
    pieces.push({ type: 'line', a: cur, d: unit(sub(A, cur)), len: len2(sub(A, cur)) });
    const ccw = d1[0] * d2[1] - d1[1] * d2[0] > 0 ? 1 : -1;
    pieces.push({ type: 'arc', a: A, d: d1, r, ccw, len: r * th });
    corners.push({ at: pts[k], radius: r6(r), deg: r6(th / deg) });
    cur = B;
  }
  const end = pts.at(-1);
  pieces.push({ type: 'line', a: cur, d: unit(sub(end, cur)), len: len2(sub(end, cur)) });
  const length = pieces.reduce((s, p) => s + p.len, 0);
  const rot = (d, ang) => [d[0] * Math.cos(ang) - d[1] * Math.sin(ang), d[0] * Math.sin(ang) + d[1] * Math.cos(ang)];
  const at = (s) => {
    let rest = Math.min(Math.max(s, 0), length);
    for (const p of pieces) {
      if (rest <= p.len + 1e-9 || p === pieces.at(-1)) {
        const u = Math.min(rest, p.len);
        if (p.type === 'line') return { p: [p.a[0] + p.d[0] * u, p.a[1] + p.d[1] * u], heading: Math.atan2(p.d[0], p.d[1]) / deg };
        // Arc: the centre sits r along the normal toward the turn; the position and tangent rotate by u / r.
        const nrm = p.ccw > 0 ? [-p.d[1], p.d[0]] : [p.d[1], -p.d[0]];
        const C = [p.a[0] + nrm[0] * p.r, p.a[1] + nrm[1] * p.r];
        const ang = (p.ccw * u) / p.r;
        const off = rot([p.a[0] - C[0], p.a[1] - C[1]], ang);
        const tan = rot(p.d, ang);
        return { p: [C[0] + off[0], C[1] + off[1]], heading: Math.atan2(tan[0], tan[1]) / deg };
      }
      rest -= p.len;
    }
    return { p: end, heading: 0 };
  };
  // Speed profile on a distance grid: the cap on arcs, then acceleration limits forward from rest and backward to rest.
  // With stopAt, the profile covers only the walk up to that distance and arrives at speed: a stop clip takes the rest.
  const walkLen = stopAt ?? length;
  const N = Math.max(2, Math.ceil(walkLen / 0.005));
  const acc = v / ease.accel, dec = v / ease.decel;
  const h = walkLen / N;
  const vel = new Float64Array(N + 1);
  for (let i = 0; i <= N; i++) {
    let s = i * h, lim = v;
    for (const p of pieces) { if (s <= p.len) { if (p.type === 'arc') lim = Math.min(v, p.r * capRad); break; } s -= p.len; }
    vel[i] = lim;
  }
  vel[0] = 0;
  for (let i = 1; i <= N; i++) vel[i] = Math.min(vel[i], Math.sqrt(vel[i - 1] ** 2 + 2 * acc * h));
  if (stopAt === null) vel[N] = 0;
  for (let i = N - 1; i >= 0; i--) vel[i] = Math.min(vel[i], Math.sqrt(vel[i + 1] ** 2 + 2 * dec * h));
  const time = new Float64Array(N + 1);
  for (let i = 1; i <= N; i++) time[i] = time[i - 1] + (2 * h) / Math.max(vel[i] + vel[i - 1], 1e-6);
  const duration = time[N];
  const find = (u) => { let lo = 0, hi = N; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (time[m] <= u) lo = m; else hi = m; } return lo; };
  const sAt = (u) => { if (u <= 0) return 0; if (u >= duration) return walkLen; const i = find(u); const w = (u - time[i]) / (time[i + 1] - time[i] || 1); return (i + w) * h; };
  const speedAt = (u) => { if (u <= 0 || u >= duration) return 0; const i = find(u); const w = (u - time[i]) / (time[i + 1] - time[i] || 1); return vel[i] * (1 - w) + vel[i + 1] * w; };
  return { length, walkLen, duration, at, sAt, speedAt, corners, rebuild: (to) => buildRun(pts, v, capRad, ease, to) };
}

function countTriangles(json) {
  let n = 0;
  for (const node of json.nodes) {
    if (node.mesh === undefined) continue;
    for (const p of json.meshes[node.mesh].primitives) n += json.accessors[p.indices].count / 3;
  }
  return n;
}

// The forge validator, with the two rules a scene meets differently, re-checked here in the scene's own terms:
//   FORGE_EXTENSION_USED for KHR_lights_punctual alone (lights need it; it is never required);
//   FORGE_BONE_TRANSLATION_TRACK on joints whose original name (extras.forge.joint) is root or hips: bone names
//   carry the character's instance id, because two characters may not share a node name.
export function validateScene(bytes, palette) {
  const r = validateGlb(bytes, { label: 'scene', palette });
  const g = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8'));
  const jointOf = (n) => fxRead(n?.extras).joint ?? '';
  const own = [];
  const allowed = (i) => {
    if (i.code === 'FORGE_EXTENSION_USED') return JSON.stringify(g.extensionsUsed) === '["KHR_lights_punctual"]';
    if (i.code === 'FORGE_BONE_TRANSLATION_TRACK') {
      const m = /channels\/(\d+)/.exec(i.pointer ?? '');
      const an = /animations\/(\d+)/.exec(i.pointer ?? '');
      if (!m || !an) return false;
      return /^(root|hips)$/.test(jointOf(g.nodes[g.animations[an[1]].channels[m[1]].target.node]));
    }
    return false;
  };
  const errors = r.errors.filter((i) => !allowed(i));
  const warnings = r.warnings.filter((i) => !allowed(i));
  if (g.extensionsRequired?.length) own.push('extensionsRequired must stay empty');
  const lights = g.extensions?.KHR_lights_punctual?.lights ?? [];
  lights.forEach((l, i) => {
    if (!['point', 'spot', 'directional'].includes(l.type)) own.push(`light ${i}: type ${l.type}`);
    if (!(l.intensity >= 0)) own.push(`light ${i}: intensity`);
    if (l.range !== undefined && !(l.range > 0)) own.push(`light ${i}: range must be > 0`);
    if (l.type === 'directional' && l.range !== undefined) own.push(`light ${i}: directional lights take no range`);
    if (l.type === 'spot' && !(l.spot && l.spot.innerConeAngle >= 0 && l.spot.innerConeAngle < l.spot.outerConeAngle && l.spot.outerConeAngle <= Math.PI / 2 + 1e-9)) own.push(`light ${i}: spot cone angles`);
    if (l.color && l.color.some((v) => v < 0 || v > 1)) own.push(`light ${i}: colour outside 0..1`);
  });
  const lightRefs = g.nodes.filter((n) => n.extensions?.KHR_lights_punctual).map((n) => n.extensions.KHR_lights_punctual.light);
  if (lightRefs.some((k) => !(k >= 0 && k < lights.length))) own.push('a node points at a light that does not exist');
  (g.cameras ?? []).forEach((c, i) => {
    const o = c[c.type];
    if (!o) own.push(`camera ${i}: no ${c.type} block`);
    else if (c.type === 'orthographic' && (!o.xmag || !o.ymag || !(o.zfar > o.znear) || o.znear < 0)) own.push(`camera ${i}: orthographic values`);
    else if (c.type === 'perspective' && (!(o.yfov > 0 && o.yfov < Math.PI) || !(o.znear > 0) || (o.zfar !== undefined && !(o.zfar > o.znear)))) own.push(`camera ${i}: perspective values`);
  });
  const joints = new Set((g.skins ?? []).flatMap((s) => s.joints));
  for (const an of g.animations ?? []) for (const ch of an.channels) {
    const n = g.nodes[ch.target.node];
    if (joints.has(ch.target.node) && ch.target.path === 'translation' && !/^(root|hips)$/.test(jointOf(n))) own.push(`animation moves joint ${n.name} (only root and hips translate)`);
  }
  for (const [i, n] of g.nodes.entries()) if (n.extras && Object.keys(n.extras).some((k) => k !== 'forge')) own.push(`node ${i} "${n.name}" has extras outside extras.forge`);
  return { errors: [...errors, ...own.map((m) => ({ code: 'FORGE_SCENE', message: m }))], warnings, infos: r.infos, raw: r };
}

// ---------- CLI ----------
const isMain = process.argv[1] && new URL(import.meta.url).pathname === new URL(`file://${process.argv[1]}`).pathname;
if (isMain) {
  const allowOver = process.argv.includes('--allow-over');
  const ids = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const all = existsSync(join(ROOT, 'scenes')) ? readdirSync(join(ROOT, 'scenes')).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')).sort() : [];
  const want = ids.length ? ids : all;
  for (const w of want) if (!all.includes(w)) { console.error(`no scene scenes/${w}.json`); process.exit(2); }
  mkdirSync(join(OUT, 'scenes'), { recursive: true });
  const listPath = join(OUT, 'scenes', 'scenes.json');
  const list = existsSync(listPath) ? JSON.parse(readFileSync(listPath, 'utf8')) : { scenesVersion: 1, scenes: [] };
  let bad = 0;
  for (const id of want) {
    try {
      const { bytes, entry, report } = buildScene(id, { allowOver });
      if (report.errors.length || report.warnings.length) {
        bad++;
        console.error(`${id}: refused\n${format({ ...report.raw, errors: report.errors, warnings: report.warnings })}`);
        continue;
      }
      // The static set for the game loader (round-4 tech TI4-3, T4-11): same placements, no actors or loop.
      const set = buildScene(id, { allowOver: true, variant: 'set' });
      if (set.report.errors.length || set.report.warnings.length) {
        bad++;
        console.error(`${id} (set): refused\n${format({ ...set.report.raw, errors: set.report.errors, warnings: set.report.warnings })}`);
        continue;
      }
      const setFile = `scenes/${id}.set.glb`;
      writeFileSync(join(OUT, entry.file), bytes);
      writeFileSync(join(OUT, setFile), set.bytes);
      entry.set = { file: setFile, sha256: set.entry.sha256, bytes: set.entry.bytes, triangles: set.entry.triangles, nodes: set.entry.nodes, entities: JSON.parse(set.bytes.subarray(20, 20 + set.bytes.readUInt32LE(12)).toString('utf8')).scenes[0].extras.forge.entities.length };
      list.scenes = [...list.scenes.filter((s) => s.id !== id), entry].sort((a, b) => a.id.localeCompare(b.id));
      const f = entry.budget.figures;
      console.log(`${id}: ${entry.file} ${(entry.bytes / 1e6).toFixed(2)} MB, ${entry.triangles.toLocaleString('en')} triangles, ${entry.nodes} nodes, ${entry.lights.length} lights, ${entry.cameras.length} cameras, ${entry.animation ? `${entry.animation.channels} channels over ${entry.animation.duration.toFixed(2)} s` : 'no animation'}`);
      console.log(`  budget: ${f.mainDraws} main draws, ${f.totalDraws} with shadows, ${f.totalTriangles.toLocaleString('en')} triangles with shadows, ${f.materials} materials, ${f.shadowLights} shadow lights (${f.shadowPasses} passes), ${f.lights} other lights`);
      if (f.viewMainDraws !== undefined) console.log(`  worst game view: ${f.viewMainDraws} main draws, ${f.viewTotalDraws} with shadows, ${f.viewTotalTriangles.toLocaleString('en')} triangles, ${f.viewLights} lit lights`);
      console.log(`  set: ${entry.set.file} ${(entry.set.bytes / 1e6).toFixed(2)} MB, ${entry.set.entities} entities`);
      for (const l of entry.lint) console.log(`  lint: ${l}`);
    } catch (e) {
      bad++;
      console.error(e.message);
    }
  }
  list.scenes = list.scenes.filter((s) => all.includes(s.id));
  writeFileSync(listPath, JSON.stringify(list, null, 2) + '\n');
  process.exit(bad ? 1 : 0);
}
