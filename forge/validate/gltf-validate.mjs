// glTF 2.0 validator in pure Node, modelled on the Khronos glTF-Validator: issue codes and rules follow its
// ISSUES.md (https://github.com/KhronosGroup/glTF-Validator/blob/main/ISSUES.md) and the glTF 2.0 spec
// (https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html); see references/05-gltf-engine-agnostic.md.
// Shares no code with engine/ so a writer bug can't hide itself. Codes starting FORGE_ are this project's rules.
//   node validate/gltf-validate.mjs out/*.glb      (exit 1 on any error or warning)
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const COMPONENT = { 5120: [Int8Array, 1], 5121: [Uint8Array, 1], 5122: [Int16Array, 2], 5123: [Uint16Array, 2], 5125: [Uint32Array, 4], 5126: [Float32Array, 4] };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const FLOAT = 5126, ELEMENT_ARRAY_BUFFER = 34963;
const RESTART = { 5121: 0xff, 5123: 0xffff, 5125: 0xffffffff };
const UNIT_TOL = 0.0005;
// Godot's String.validate_node_name replaces . : @ / " % ; Unreal object names forbid . and spaces.
export const SAFE_NAME = /^[A-Za-z0-9_-]*$/;
// Rig rule (references/01-humanoid-rig.md): only these bones may carry translation tracks.
const TRANSLATING_BONES = /^(root|hips)$/i;
const LOOP_TOL = 1e-4;

const srgbToLinear = (hex) => [1, 3, 5].map((i) => {
  const c = parseInt(hex.slice(i, i + 2), 16) / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

/** opts.palette: the palette JSON the file was built with, to check material colours and metallic. */
const IBM_TOL = 1e-4;
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
// Column-major 4x4 product a × b, as glTF stores matrices.
function mat4Mul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}

export function validateGlb(bytes, { label = 'glb', palette } = {}) {
  const errors = [], warnings = [], infos = [];
  const E = (code, msg, ptr = '') => errors.push({ code, message: msg, pointer: ptr });
  const W = (code, msg, ptr = '') => warnings.push({ code, message: msg, pointer: ptr });
  const I = (code, msg, ptr = '') => infos.push({ code, message: msg, pointer: ptr });
  const result = () => ({ label, errors, warnings, infos });

  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const dv = new DataView(buf);
  if (bytes.byteLength < 20 || dv.getUint32(0, true) !== 0x46546c67) { E('GLB_INVALID_MAGIC', 'not a glb'); return result(); }
  if (dv.getUint32(4, true) !== 2) E('GLB_INVALID_VERSION', 'container version is not 2');
  if (dv.getUint32(8, true) !== bytes.byteLength) E('GLB_LENGTH_MISMATCH', `header length ${dv.getUint32(8, true)} != file size ${bytes.byteLength}`);
  const chunks = [];
  for (let o = 12; o + 8 <= bytes.byteLength;) {
    const len = dv.getUint32(o, true), type = dv.getUint32(o + 4, true);
    if (len % 4) E('GLB_CHUNK_LENGTH_UNALIGNED', `chunk at ${o} length ${len} is not a multiple of 4`);
    if (o + 8 + len > bytes.byteLength) { E('GLB_CHUNK_TOO_BIG', `chunk at ${o} runs past the end`); break; }
    if (len === 0) E('GLB_EMPTY_CHUNK', `chunk at ${o} is empty`);
    chunks.push({ type, start: o + 8, len });
    o += 8 + len + ((4 - (len % 4)) % 4);
  }
  if (chunks[0]?.type !== 0x4e4f534a) { E('GLB_UNEXPECTED_FIRST_CHUNK', 'first chunk is not JSON'); return result(); }
  if (chunks[1] && chunks[1].type !== 0x004e4942) E('GLB_UNEXPECTED_BIN_CHUNK', 'second chunk is not BIN');
  let g;
  try { g = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, chunks[0].start, chunks[0].len))); }
  catch (e) { E('INVALID_JSON', e.message); return result(); }
  const bin = chunks[1]?.type === 0x004e4942 ? buf.slice(chunks[1].start, chunks[1].start + chunks[1].len) : null;

  if (g.asset?.version !== '2.0') E('UNKNOWN_ASSET_MAJOR_VERSION', `asset.version ${g.asset?.version}`, '/asset/version');
  if (!g.asset?.generator || !/\d/.test(g.asset.generator)) I('FORGE_GENERATOR_UNVERSIONED', `generator "${g.asset?.generator}" carries no version`, '/asset/generator');
  if (g.extensionsRequired?.length) E('FORGE_EXTENSION_REQUIRED', `requires ${g.extensionsRequired.join(', ')}; outputs are core glTF`, '/extensionsRequired');
  // Scenes (T3-10) prefix every joint with the character id and add KHR_lights_punctual, never required.
  const isScene = Boolean(g.scenes?.[0]?.extras?.forge?.sceneId);
  if (g.extensionsUsed?.length && !(isScene && g.extensionsUsed.every((x) => x === 'KHR_lights_punctual') && !g.extensionsRequired)) W('FORGE_EXTENSION_USED', `uses ${g.extensionsUsed.join(', ')}; outputs are core glTF`, '/extensionsUsed');

  const arr = (k) => g[k] ?? [];
  const has = (k, i) => Number.isInteger(i) && i >= 0 && i < arr(k).length;
  const ref = (k, i, ptr) => { if (!has(k, i)) { E('UNRESOLVED_REFERENCE', `${k}[${i}] does not exist`, ptr); return false; } return true; };

  // Buffers and views.
  arr('buffers').forEach((b, i) => {
    if (b.uri !== undefined) return;
    if (i !== 0 || !bin) { E('BUFFER_MISSING_GLB_DATA', `buffer ${i} has no uri and no BIN chunk`, `/buffers/${i}`); return; }
    if (b.byteLength > bin.byteLength) E('BUFFER_BYTE_LENGTH_MISMATCH', `byteLength ${b.byteLength} > BIN ${bin.byteLength}`, '/buffers/0');
    else if (bin.byteLength - b.byteLength > 3) W('BUFFER_GLB_CHUNK_TOO_BIG', `BIN has ${bin.byteLength - b.byteLength} extra bytes`, '/buffers/0');
  });
  arr('bufferViews').forEach((v, i) => {
    const p = `/bufferViews/${i}`;
    if (!ref('buffers', v.buffer, `${p}/buffer`)) return;
    if (!(v.byteLength >= 1)) E('VALUE_NOT_IN_RANGE', `byteLength ${v.byteLength} < 1`, `${p}/byteLength`);
    if ((v.byteOffset ?? 0) + v.byteLength > g.buffers[v.buffer].byteLength) E('BUFFER_VIEW_TOO_LONG', 'does not fit its buffer', p);
    if (v.byteStride !== undefined) {
      if (v.target === ELEMENT_ARRAY_BUFFER) E('BUFFER_VIEW_INVALID_BYTE_STRIDE', 'byteStride on an index view', p);
      if (v.byteStride < 4 || v.byteStride > 252 || v.byteStride % 4) E('VALUE_NOT_IN_RANGE', `byteStride ${v.byteStride}`, p);
      if (v.byteStride > v.byteLength) E('BUFFER_VIEW_TOO_BIG_BYTE_STRIDE', 'byteStride > byteLength', p);
    }
  });

  // Accessors: layout, then values.
  const data = [];
  arr('accessors').forEach((a, i) => {
    const p = `/accessors/${i}`;
    const ct = COMPONENT[a.componentType], w = WIDTH[a.type];
    if (!ct || !w) { E('INVALID_ACCESSOR', `componentType ${a.componentType} / type ${a.type}`, p); return; }
    if (!(a.count >= 1)) { E('VALUE_NOT_IN_RANGE', `count ${a.count} < 1`, `${p}/count`); return; }
    if (a.normalized && (a.componentType === FLOAT || a.componentType === 5125)) E('ACCESSOR_NORMALIZED_INVALID', 'only (u)byte and (u)short can be normalized', p);
    // Sparse (morph targets): the base view or zeros, then the listed elements; indices must rise strictly and stay
    // under count, and the result is checked like a dense accessor (finite values, min/max).
    if (a.sparse) {
      const sp = a.sparse, it = COMPONENT[sp.indices?.componentType];
      if (!it || ![5121, 5123, 5125].includes(sp.indices.componentType)) { E('INVALID_ACCESSOR', 'sparse indices need an unsigned integer type', `${p}/sparse`); return; }
      if (!(sp.count >= 1 && sp.count <= a.count)) { E('VALUE_NOT_IN_RANGE', `sparse count ${sp.count}`, `${p}/sparse/count`); return; }
      if (!ref('bufferViews', sp.indices.bufferView, `${p}/sparse/indices`) || !ref('bufferViews', sp.values.bufferView, `${p}/sparse/values`) || !bin) return;
      const [T, size] = ct;
      const span = (sv, n, sz, q) => {
        const v = g.bufferViews[sv.bufferView], start = (v.byteOffset ?? 0) + (sv.byteOffset ?? 0);
        if (start % sz) { E('ACCESSOR_TOTAL_OFFSET_ALIGNMENT', 'sparse data misaligned', q); return null; }
        if ((sv.byteOffset ?? 0) + n * sz > v.byteLength) { E('ACCESSOR_TOO_LONG', 'sparse data runs past its bufferView', q); return null; }
        return start;
      };
      const is = span(sp.indices, sp.count, it[1], `${p}/sparse/indices`), vs = span(sp.values, sp.count * w, size, `${p}/sparse/values`);
      if (is === null || vs === null) return;
      const idx = new it[0](bin, is, sp.count), val = new T(bin, vs, sp.count * w);
      let vals = new T(a.count * w);
      if (a.bufferView !== undefined) {
        if (!ref('bufferViews', a.bufferView, `${p}/bufferView`)) return;
        const bs = span({ bufferView: a.bufferView, byteOffset: a.byteOffset }, a.count * w, size, p);
        if (bs === null) return;
        vals = new T(bin, bs, a.count * w).slice();
      }
      for (let e = 0; e < sp.count; e++) {
        if (idx[e] >= a.count || (e && idx[e] <= idx[e - 1])) { E('ACCESSOR_SPARSE_INDICES_NON_INCREASING', `sparse index ${idx[e]} at ${e}`, `${p}/sparse/indices`); return; }
        for (let c = 0; c < w; c++) vals[idx[e] * w + c] = val[e * w + c];
      }
      data[i] = vals;
      if (a.componentType === FLOAT && !vals.every(Number.isFinite)) E('ACCESSOR_INVALID_FLOAT', 'NaN or infinite value', p);
      checkBounds(a, vals, w, p);
      return;
    }
    if (a.bufferView === undefined) return;
    if (!ref('bufferViews', a.bufferView, `${p}/bufferView`)) return;
    const v = g.bufferViews[a.bufferView];
    const [T, size] = ct;
    const off = a.byteOffset ?? 0;
    if (off % size) E('ACCESSOR_OFFSET_ALIGNMENT', `byteOffset ${off} not a multiple of ${size}`, p);
    if (((v.byteOffset ?? 0) + off) % size) E('ACCESSOR_TOTAL_OFFSET_ALIGNMENT', 'total offset misaligned', p);
    if (a.type === 'MAT4' && ((v.byteOffset ?? 0) + off) % 4) E('ACCESSOR_MATRIX_ALIGNMENT', 'matrix not 4-byte aligned', p);
    const elem = size * w, stride = v.byteStride ?? elem;
    if (v.byteStride !== undefined && v.byteStride < elem) E('ACCESSOR_SMALL_BYTESTRIDE', `byteStride ${v.byteStride} < element ${elem}`, p);
    if (off + stride * (a.count - 1) + elem > v.byteLength) { E('ACCESSOR_TOO_LONG', 'runs past its bufferView', p); return; }
    if (g.buffers[v.buffer].uri !== undefined || !bin) return;
    const start = (v.byteOffset ?? 0) + off;
    if (start % size) return;
    let vals;
    if (stride === elem) vals = new T(bin, start, a.count * w);
    else {
      vals = new T(a.count * w);
      for (let e = 0; e < a.count; e++) vals.set(new T(bin, start + e * stride, w), e * w);
    }
    data[i] = vals;
    if (a.componentType === FLOAT && !vals.every(Number.isFinite)) E('ACCESSOR_INVALID_FLOAT', 'NaN or infinite value', p);
    checkBounds(a, vals, w, p);
  });
  function checkBounds(a, vals, w, p) {
    if (a.min || a.max) {
      if ((a.min && a.min.length !== w) || (a.max && a.max.length !== w)) { E('ACCESSOR_MIN_MAX_LENGTH', `min/max need ${w} values`, p); return; }
      const mn = Array(w).fill(Infinity), mx = Array(w).fill(-Infinity);
      for (let k = 0; k < vals.length; k++) { const c = k % w; if (vals[k] < mn[c]) mn[c] = vals[k]; if (vals[k] > mx[c]) mx[c] = vals[k]; }
      // Declared bounds are compared at float32 precision.
      const f32 = Math.fround;
      for (let c = 0; c < w; c++) {
        if (a.min && f32(a.min[c]) !== f32(mn[c])) E(f32(mn[c]) < f32(a.min[c]) ? 'ACCESSOR_ELEMENT_OUT_OF_MIN_BOUND' : 'ACCESSOR_MIN_MISMATCH', `min[${c}] ${a.min[c]} vs actual ${mn[c]}`, `${p}/min`);
        if (a.max && f32(a.max[c]) !== f32(mx[c])) E(f32(mx[c]) > f32(a.max[c]) ? 'ACCESSOR_ELEMENT_OUT_OF_MAX_BOUND' : 'ACCESSOR_MAX_MISMATCH', `max[${c}] ${a.max[c]} vs actual ${mx[c]}`, `${p}/max`);
      }
    }
  }
  const acc = (i) => g.accessors?.[i];

  // Meshes.
  const used = { accessors: new Set(), materials: new Set(), meshes: new Set() };
  let degenerate = 0;
  const skinnedMeshes = new Set();
  arr('meshes').forEach((m, mi) => {
    if (!m.primitives?.length) E('VALUE_NOT_IN_RANGE', 'mesh has no primitives', `/meshes/${mi}`);
    (m.primitives ?? []).forEach((pr, pi) => {
      const p = `/meshes/${mi}/primitives/${pi}`;
      const attrs = pr.attributes ?? {};
      let count;
      for (const [name, ai] of Object.entries(attrs)) {
        if (!ref('accessors', ai, `${p}/attributes/${name}`)) continue;
        used.accessors.add(ai);
        const a = acc(ai);
        if (count === undefined) count = a.count;
        else if (a.count !== count) E('MESH_PRIMITIVE_UNEQUAL_ACCESSOR_COUNT', `${name} count ${a.count} != ${count}`, p);
        const want = { POSITION: ['VEC3', [FLOAT]], NORMAL: ['VEC3', [FLOAT]], TANGENT: ['VEC4', [FLOAT]] }[name]
          ?? (/^TEXCOORD_\d+$/.test(name) ? ['VEC2', [FLOAT, 5121, 5123]] : /^JOINTS_\d+$/.test(name) ? ['VEC4', [5121, 5123]]
            : /^WEIGHTS_\d+$/.test(name) ? ['VEC4', [FLOAT, 5121, 5123]] : /^COLOR_\d+$/.test(name) ? [null, [FLOAT, 5121, 5123]] : /^_/.test(name) ? [null, null] : undefined);
        if (!want) { E('MESH_PRIMITIVE_INVALID_ATTRIBUTE', `attribute ${name}`, p); continue; }
        if ((want[0] && a.type !== want[0]) || (want[1] && !want[1].includes(a.componentType))) E('MESH_PRIMITIVE_ATTRIBUTES_ACCESSOR_INVALID_FORMAT', `${name} is ${a.type}/${a.componentType}`, p);
        if (a.componentType === 5125) E('MESH_PRIMITIVE_ATTRIBUTES_ACCESSOR_UNSIGNED_INT', `${name} uses UNSIGNED_INT`, p);
        if (a.bufferView !== undefined && g.bufferViews[a.bufferView]?.target === ELEMENT_ARRAY_BUFFER) E('FORGE_ATTRIBUTE_IN_INDEX_VIEW', `${name} lives in an index bufferView`, p);
        const d = data[ai];
        if (name === 'POSITION' && (!a.min || !a.max)) E('MESH_PRIMITIVE_POSITION_ACCESSOR_WITHOUT_BOUNDS', 'POSITION needs min and max', p);
        if (d && name === 'NORMAL') {
          for (let k = 0; k < d.length; k += 3) if (Math.abs(Math.hypot(d[k], d[k + 1], d[k + 2]) - 1) > UNIT_TOL) { E('ACCESSOR_VECTOR3_NON_UNIT', `normal ${k / 3} has length ${Math.hypot(d[k], d[k + 1], d[k + 2]).toFixed(4)}`, p); break; }
        }
        if (d && name === 'TANGENT') {
          for (let k = 0; k < d.length; k += 4) if (Math.abs(d[k + 3]) !== 1) { E('ACCESSOR_INVALID_SIGN', `tangent ${k / 4} w is ${d[k + 3]}`, p); break; }
        }
      }
      if (attrs.POSITION === undefined) W('MESH_PRIMITIVE_NO_POSITION', 'no POSITION', p);
      const sets = (pre) => Object.keys(attrs).filter((k) => k.startsWith(pre)).map((k) => Number(k.split('_')[1])).sort((x, y) => x - y);
      for (const pre of ['TEXCOORD_', 'COLOR_', 'JOINTS_', 'WEIGHTS_']) if (sets(pre).some((n, k) => n !== k)) E('MESH_PRIMITIVE_INDEXED_SEMANTIC_CONTINUITY', `${pre}n not contiguous from 0`, p);
      if (sets('JOINTS_').length !== sets('WEIGHTS_').length) E('MESH_PRIMITIVE_JOINTS_WEIGHTS_MISMATCH', 'JOINTS_n and WEIGHTS_n sets differ', p);
      // Unreal Interchange keeps 4 influences, so a second set would be silently cut.
      if (sets('JOINTS_').length > 1) E('FORGE_SKIN_INFLUENCES', 'more than 4 influences per vertex (JOINTS_1)', p);
      if (attrs.JOINTS_0 !== undefined) skinnedMeshes.add(mi);
      if (pr.material !== undefined && ref('materials', pr.material, `${p}/material`)) used.materials.add(pr.material);
      const mode = pr.mode ?? 4;
      if (pr.indices !== undefined && ref('accessors', pr.indices, `${p}/indices`)) {
        used.accessors.add(pr.indices);
        const a = acc(pr.indices), d = data[pr.indices];
        if (a.type !== 'SCALAR' || !RESTART[a.componentType]) E('MESH_PRIMITIVE_INDICES_ACCESSOR_INVALID_FORMAT', `indices are ${a.type}/${a.componentType}`, p);
        const view = g.bufferViews?.[a.bufferView];
        if (view?.byteStride !== undefined) E('MESH_PRIMITIVE_INDICES_ACCESSOR_WITH_BYTESTRIDE', 'index view has byteStride', p);
        if (view && view.target !== undefined && view.target !== ELEMENT_ARRAY_BUFFER) E('FORGE_INDEX_VIEW_TARGET', `index view target ${view.target}`, p);
        if (mode === 4 && a.count % 3) W('MESH_PRIMITIVE_INCOMPATIBLE_MODE', `${a.count} indices for TRIANGLES`, p);
        if (d && count !== undefined) {
          for (let k = 0; k < d.length; k++) {
            if (d[k] === RESTART[a.componentType]) { E('ACCESSOR_INDEX_PRIMITIVE_RESTART', `index ${k} is the restart value`, p); break; }
            if (d[k] >= count) { E('ACCESSOR_INDEX_OOB', `index ${k} = ${d[k]} >= vertex count ${count}`, p); break; }
          }
          if (mode === 4) for (let k = 0; k + 2 < d.length; k += 3) if (d[k] === d[k + 1] || d[k + 1] === d[k + 2] || d[k] === d[k + 2]) degenerate++;
        }
      } else if (mode === 4 && count % 3) W('MESH_PRIMITIVE_INCOMPATIBLE_MODE', `${count} vertices for TRIANGLES`, p);
    });
  });
  if (degenerate) I('ACCESSOR_INDEX_TRIANGLE_DEGENERATE', `${degenerate} degenerate triangles`);

  // Node graph.
  const nodes = arr('nodes');
  const parent = new Map();
  const jointSet = new Set(arr('skins').flatMap((s) => s.joints ?? []));
  nodes.forEach((n, i) => {
    const p = `/nodes/${i}`;
    for (const c of n.children ?? []) {
      if (!ref('nodes', c, `${p}/children`)) continue;
      if (parent.has(c)) E('NODE_PARENT_OVERRIDE', `node ${c} has more than one parent`, p);
      else parent.set(c, i);
    }
    if (n.matrix && (n.translation || n.rotation || n.scale)) E('NODE_MATRIX_TRS', 'matrix and TRS together', p);
    if (n.rotation && Math.abs(Math.hypot(...n.rotation) - 1) > UNIT_TOL) E('ROTATION_NON_UNIT', `|q| = ${Math.hypot(...n.rotation)}`, `${p}/rotation`);
    if (n.mesh !== undefined && ref('meshes', n.mesh, `${p}/mesh`)) used.meshes.add(n.mesh);
    if (n.skin !== undefined && ref('skins', n.skin, `${p}/skin`)) {
      if (n.mesh === undefined || !skinnedMeshes.has(n.mesh)) E('NODE_SKIN_WITH_NON_SKINNED_MESH', 'skin on a mesh without JOINTS_0/WEIGHTS_0', p);
    } else if (n.mesh !== undefined && skinnedMeshes.has(n.mesh)) W('NODE_SKINNED_MESH_WITHOUT_SKIN', 'skinned mesh without a skin', p);
    if (jointSet.has(i)) {
      if (n.matrix) E('FORGE_BONE_MATRIX', `bone "${n.name}" uses matrix; bones use TRS`, p);
      if (n.scale && n.scale.some((s) => Math.abs(s - 1) > 1e-6)) E('FORGE_BONE_SCALE', `bone "${n.name}" has scale [${n.scale}]; bones keep scale 1`, `${p}/scale`);
    }
  });
  nodes.forEach((_, i) => {
    const seen = new Set([i]);
    for (let c = parent.get(i); c !== undefined; c = parent.get(c)) {
      if (seen.has(c)) { E('NODE_LOOP', `node ${i} is in a cycle`, `/nodes/${i}`); break; }
      seen.add(c);
    }
  });
  // The spec ignores a skinned mesh node's own transform; engines differ on whether they do.
  nodes.forEach((n, i) => {
    if (n.skin === undefined) return;
    const p = `/nodes/${i}`;
    if (parent.has(i)) E('FORGE_SKINNED_MESH_NON_ROOT', `skinned mesh "${n.name}" is not a scene root (validator: NODE_SKINNED_MESH_NON_ROOT)`, p);
    const ident = (!n.translation || n.translation.every((v) => v === 0)) && (!n.rotation || (n.rotation[3] === 1 && n.rotation.slice(0, 3).every((v) => v === 0)))
      && (!n.scale || n.scale.every((v) => v === 1)) && !n.matrix;
    if (!ident) E('FORGE_SKINNED_MESH_LOCAL_TRANSFORMS', `skinned mesh "${n.name}" has its own transform (validator: NODE_SKINNED_MESH_LOCAL_TRANSFORMS)`, p);
  });
  const inScene = new Set();
  arr('scenes').forEach((s, si) => {
    for (const r of s.nodes ?? []) {
      if (!ref('nodes', r, `/scenes/${si}/nodes`)) continue;
      if (parent.has(r)) E('SCENE_NON_ROOT_NODE', `node ${r} is not a root`, `/scenes/${si}`);
      const stack = [r];
      while (stack.length) { const n = stack.pop(); if (inScene.has(n)) continue; inScene.add(n); stack.push(...(nodes[n]?.children ?? [])); }
    }
  });
  if (g.scene !== undefined) ref('scenes', g.scene, '/scene');
  nodes.forEach((n, i) => {
    if (n.mesh === undefined && !n.children?.length && n.camera === undefined && !jointSet.has(i)) I('NODE_EMPTY', `node "${n.name}" is empty`, `/nodes/${i}`);
  });

  // Skins.
  const ancestors = (i) => { const out = []; for (let c = i; c !== undefined; c = parent.get(c)) out.push(c); return out; };
  const localMatrix = (n) => {
    if (n.matrix) return n.matrix;
    const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], [tx, ty, tz] = n.translation ?? [0, 0, 0];
    return [
      (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
      2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
      2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
      tx, ty, tz, 1,
    ];
  };
  const worldMatrix = (i) => ancestors(i).reduce((m, a) => mat4Mul(localMatrix(nodes[a]), m), IDENTITY);
  arr('skins').forEach((s, si) => {
    const p = `/skins/${si}`;
    const joints = s.joints ?? [];
    if (!joints.length) E('VALUE_NOT_IN_RANGE', 'skin has no joints', p);
    if (new Set(joints).size !== joints.length) E('VALUE_NOT_UNIQUE', 'joint listed twice', `${p}/joints`);
    if (!joints.every((j) => ref('nodes', j, `${p}/joints`))) return;
    if (s.inverseBindMatrices !== undefined && ref('accessors', s.inverseBindMatrices, `${p}/inverseBindMatrices`)) {
      used.accessors.add(s.inverseBindMatrices);
      const a = acc(s.inverseBindMatrices);
      if (a.type !== 'MAT4' || a.componentType !== FLOAT) E('SKIN_IBM_INVALID_FORMAT', `${a.type}/${a.componentType}`, p);
      if (a.count < joints.length) E('INVALID_IBM_ACCESSOR_COUNT', `${a.count} matrices for ${joints.length} joints`, p);
      if (a.bufferView !== undefined && g.bufferViews[a.bufferView]?.byteStride !== undefined) E('SKIN_IBM_ACCESSOR_WITH_BYTESTRIDE', 'IBM view has byteStride', p);
      const d = data[s.inverseBindMatrices];
      if (d) for (let k = 0; k < d.length; k += 16) if (d[k + 3] !== 0 || d[k + 7] !== 0 || d[k + 11] !== 0 || d[k + 15] !== 1) { E('ACCESSOR_INVALID_IBM', `matrix ${k / 16} is not affine`, p); break; }
      // The bind pose must be the rest pose the file describes: IBM[j] × world(joint j) = identity.
      if (d) for (const [k, j] of joints.entries()) {
        if (k * 16 + 16 > d.length || !nodes[j]) break;
        const prod = mat4Mul(Array.from(d.subarray(k * 16, k * 16 + 16)), worldMatrix(j));
        const off = Math.max(...prod.map((v, q) => Math.abs(v - (q % 5 === 0 ? 1 : 0))));
        if (off > IBM_TOL) { E('FORGE_IBM_NOT_REST', `inverse bind matrix ${k} (joint "${nodes[j].name}") does not undo the joint's rest transform (off by ${off.toExponential(1)})`, p); break; }
      }
    }
    const chains = joints.map((j) => new Set(ancestors(j)));
    const common = ancestors(joints[0]).filter((c) => chains.every((ch) => ch.has(c)));
    if (!common.length) E('SKIN_NO_COMMON_ROOT', 'joints have no common root', p);
    if (s.skeleton !== undefined && ref('nodes', s.skeleton, `${p}/skeleton`) && !common.includes(s.skeleton)) E('SKIN_SKELETON_INVALID', 'skeleton is not a common root of the joints', p);
    nodes.forEach((n, ni) => {
      if (n.skin !== si || n.mesh === undefined) return;
      for (const pr of g.meshes?.[n.mesh]?.primitives ?? []) {
        const J = data[pr.attributes?.JOINTS_0], Wt = data[pr.attributes?.WEIGHTS_0];
        if (!J || !Wt) continue;
        const wa = acc(pr.attributes.WEIGHTS_0);
        const scale = wa.componentType === FLOAT ? 1 : wa.componentType === 5121 ? 255 : 65535;
        let oob = 0, neg = 0, unnorm = 0, dup = 0, zeroIdx = 0;
        for (let v = 0; v < J.length; v += 4) {
          let sum = 0, nonzero = 0;
          const seen = new Set();
          for (let k = 0; k < 4; k++) {
            const wv = Wt[v + k] / scale;
            if (wv < 0) neg++;
            if (wv !== 0) {
              nonzero++;
              if (J[v + k] >= joints.length) oob++;
              if (seen.has(J[v + k])) dup++;
              seen.add(J[v + k]);
            } else if (J[v + k] !== 0) zeroIdx++;
            sum += wv;
          }
          // Spec implementation note: float sums within 2e-7 per non-zero weight; normalized ints sum to exactly 1.
          const tol = wa.componentType === FLOAT ? 2e-7 * Math.max(nonzero, 1) : 0.5 / scale;
          if (Math.abs(sum - 1) > tol) unnorm++;
        }
        const pp = `/nodes/${ni}`;
        if (oob) E('ACCESSOR_JOINTS_INDEX_OOB', `${oob} joint indices past the skin's ${joints.length} joints`, pp);
        if (dup) E('ACCESSOR_JOINTS_INDEX_DUPLICATE', `${dup} vertices use one joint twice`, pp);
        if (neg) E('ACCESSOR_WEIGHTS_NEGATIVE', `${neg} negative weights`, pp);
        if (unnorm) E('ACCESSOR_WEIGHTS_NON_NORMALIZED', `${unnorm} vertices whose weights do not sum to 1`, pp);
        if (zeroIdx) W('ACCESSOR_JOINTS_USED_ZERO_WEIGHT', `${zeroIdx} zero weights with a non-zero joint index`, pp);
      }
    });
    if (!joints.some((j) => inScene.has(j))) E('NODE_SKIN_NO_SCENE', 'no joint is in a scene', p);
  });

  // Animations.
  const PATH = { translation: 'VEC3', rotation: 'VEC4', scale: 'VEC3', weights: 'SCALAR' };
  arr('animations').forEach((an, ai) => {
    const p = `/animations/${ai}`;
    const targets = new Set();
    const loop = (an.extras?.forge?.loop ?? an.extras?.loop) === true;
    (an.channels ?? []).forEach((ch, ci) => {
      const cp = `${p}/channels/${ci}`;
      if (!an.samplers?.[ch.sampler]) E('UNRESOLVED_REFERENCE', `sampler ${ch.sampler}`, cp);
      const t = ch.target ?? {};
      if (!PATH[t.path]) E('INVALID_ENUM', `path ${t.path}`, cp);
      if (t.node === undefined) return;
      if (!ref('nodes', t.node, `${cp}/target/node`)) return;
      const key = `${t.node}/${t.path}`;
      if (targets.has(key)) E('ANIMATION_DUPLICATE_TARGETS', `node ${t.node} ${t.path} targeted twice`, cp);
      targets.add(key);
      const tn = nodes[t.node];
      if (tn.matrix && t.path !== 'weights') E('ANIMATION_CHANNEL_TARGET_NODE_MATRIX', 'animates a node that uses matrix', cp);
      if (tn.skin !== undefined && t.path !== 'weights') W('ANIMATION_CHANNEL_TARGET_NODE_SKIN', 'animating a skinned mesh node has no effect', cp);
      if (jointSet.has(t.node) && t.path === 'translation' && !TRANSLATING_BONES.test((isScene ? tn.extras?.forge?.joint : null) ?? tn.name ?? '')) E('FORGE_BONE_TRANSLATION_TRACK', `"${an.name}" moves bone "${tn.name}"; only root and hips carry translation`, cp);
      const s = an.samplers?.[ch.sampler];
      if (!s || !has('accessors', s.input) || !has('accessors', s.output)) return;
      const out = acc(s.output);
      const okFormat = t.path === 'rotation'
        ? out.type === 'VEC4' && (out.componentType === FLOAT || out.normalized)
        : out.type === PATH[t.path] && (out.componentType === FLOAT || t.path === 'weights');
      if (!okFormat) E('ANIMATION_SAMPLER_OUTPUT_ACCESSOR_INVALID_FORMAT', `${t.path} output is ${out.type}/${out.componentType}`, cp);
      const n = acc(s.input).count, interp = s.interpolation ?? 'LINEAR';
      let per = 1;
      if (t.path === 'weights') { per = g.meshes?.[tn.mesh]?.primitives?.[0]?.targets?.length ?? 0; if (!per) E('ANIMATION_CHANNEL_TARGET_NODE_WEIGHTS_NO_MORPHS', 'weights on a mesh without morph targets', cp); }
      const want = n * per * (interp === 'CUBICSPLINE' ? 3 : 1);
      if (per && out.count !== want) E('ANIMATION_SAMPLER_OUTPUT_ACCESSOR_INVALID_COUNT', `output count ${out.count}, expected ${want}`, cp);
      const d = data[s.output];
      if (!d) return;
      const w = WIDTH[out.type];
      if (t.path === 'rotation' && out.componentType === FLOAT) {
        for (let k = 0; k < d.length; k += 4) if (Math.abs(Math.hypot(d[k], d[k + 1], d[k + 2], d[k + 3]) - 1) > UNIT_TOL) { E('ACCESSOR_ANIMATION_SAMPLER_OUTPUT_NON_NORMALIZED_QUATERNION', `key ${k / 4} not unit`, cp); break; }
      }
      if (t.path === 'scale' && jointSet.has(t.node) && [...d].some((v) => Math.abs(v - 1) > 1e-6)) E('FORGE_BONE_SCALE', `"${an.name}" scales bone "${tn.name}"`, cp);
      // A looping character clip must end on its first pose, or it pops at the wrap. Rotations compare up to sign
      // (q and -q are one pose). Bones only: VFX loops may reset a sawtooth position on purpose.
      if (loop && jointSet.has(t.node) && interp !== 'CUBICSPLINE' && out.count > 1) {
        const div = out.normalized ? { 5121: 255, 5123: 65535, 5122: 32767, 5120: 127 }[out.componentType] : 1;
        const first = [...d.slice(0, w)].map((v) => v / div), last = [...d.slice(d.length - w)].map((v) => v / div);
        let diff = Math.max(...first.map((v, k) => Math.abs(v - last[k])));
        if (t.path === 'rotation') diff = Math.min(diff, Math.max(...first.map((v, k) => Math.abs(v + last[k]))));
        if (diff > LOOP_TOL) E('FORGE_LOOP_SEAM', `loop clip "${an.name}": ${tn.name} ${t.path} ends ${diff.toExponential(1)} away from its first key`, cp);
      }
    });
    (an.samplers ?? []).forEach((s, si) => {
      const sp = `${p}/samplers/${si}`;
      if (!ref('accessors', s.input, `${sp}/input`) || !ref('accessors', s.output, `${sp}/output`)) return;
      used.accessors.add(s.input); used.accessors.add(s.output);
      const a = acc(s.input);
      if (a.type !== 'SCALAR' || a.componentType !== FLOAT) E('ANIMATION_SAMPLER_INPUT_ACCESSOR_INVALID_FORMAT', `${a.type}/${a.componentType}`, sp);
      if (!a.min || !a.max) E('ANIMATION_SAMPLER_INPUT_ACCESSOR_WITHOUT_BOUNDS', 'input needs min and max', sp);
      if ((s.interpolation ?? 'LINEAR') === 'CUBICSPLINE' && a.count < 2) E('ANIMATION_SAMPLER_INPUT_ACCESSOR_TOO_FEW_ELEMENTS', 'CUBICSPLINE needs 2 keys', sp);
      const d = data[s.input];
      if (d) {
        if (d[0] < 0) E('ACCESSOR_ANIMATION_INPUT_NEGATIVE', `first time ${d[0]}`, sp);
        for (let k = 1; k < d.length; k++) if (!(d[k] > d[k - 1])) { E('ACCESSOR_ANIMATION_INPUT_NON_INCREASING', `time ${k} = ${d[k]} after ${d[k - 1]}`, sp); break; }
      }
    });
  });

  // Materials: factor ranges; metallic must be explicit (glTF's default is 1, fully metal); colours linear.
  // Loaders claim some plain extras keys: Three r187's GLTFLoader reads userData.pivot as a vector and
  // userData.targetNames as morph names. Forge data goes under extras.forge.
  arr('nodes').forEach((n, i) => {
    if (n.extras && 'pivot' in n.extras) E('FORGE_EXTRAS_RESERVED', `node "${n.name}" sets extras.pivot, which Three's GLTFLoader reads as its own pivot vector; use extras.forge.pivot`, `/nodes/${i}/extras/pivot`);
  });
  // Every forge key sits under extras.forge (round-4 tech T4-4); the only plain key allowed is a mesh's targetNames,
  // which Three and Blender read there to name morph targets.
  for (const k of ['scenes', 'nodes', 'meshes', 'materials', 'animations', 'skins', 'cameras']) arr(k).forEach((o, i) => {
    const stray = Object.keys(o.extras ?? {}).filter((x) => x !== 'forge' && !(k === 'meshes' && x === 'targetNames'));
    if (stray.length) E('FORGE_EXTRAS_NAMESPACE', `${k.slice(0, -1)} "${o.name ?? i}" has extras outside extras.forge: ${stray.join(', ')}`, `/${k}/${i}/extras`);
  });
  arr('meshes').forEach((m, i) => {
    const names = m.extras?.targetNames;
    const count = m.primitives?.[0]?.targets?.length ?? 0;
    if (names !== undefined && (!Array.isArray(names) || names.length !== count)) E('FORGE_EXTRAS_RESERVED', `mesh "${m.name}" extras.targetNames has ${Array.isArray(names) ? names.length : 'no list of'} names for ${count} morph targets`, `/meshes/${i}/extras/targetNames`);
  });
  arr('images').forEach((im, i) => {
    const p = `/images/${i}`;
    if (im.bufferView !== undefined) {
      ref('bufferViews', im.bufferView, `${p}/bufferView`);
      if (!['image/png', 'image/jpeg'].includes(im.mimeType)) E('IMAGE_MIME_TYPE_INVALID', `image ${i}: a bufferView image needs mimeType image/png or image/jpeg`, p);
    } else if (im.uri === undefined) E('UNDEFINED_PROPERTY', `image ${i} has neither uri nor bufferView`, p);
  });
  arr('textures').forEach((t, i) => {
    if (t.source !== undefined) ref('images', t.source, `/textures/${i}/source`);
    if (t.sampler !== undefined) ref('samplers', t.sampler, `/textures/${i}/sampler`);
  });
  arr('materials').forEach((m, i) => {
    const p = `/materials/${i}`;
    const pbr = m.pbrMetallicRoughness ?? {};
    for (const [k, t] of [['baseColorTexture', pbr.baseColorTexture], ['metallicRoughnessTexture', pbr.metallicRoughnessTexture],
      ['normalTexture', m.normalTexture], ['occlusionTexture', m.occlusionTexture], ['emissiveTexture', m.emissiveTexture]]) {
      if (t) ref('textures', t.index, `${p}/${k}/index`);
    }
    const vals = [...(pbr.baseColorFactor ?? []), pbr.metallicFactor ?? 1, pbr.roughnessFactor ?? 1, ...(m.emissiveFactor ?? [])];
    if (vals.some((v) => !(v >= 0 && v <= 1))) E('VALUE_NOT_IN_RANGE', `material "${m.name}" has a factor outside 0..1`, p);
    if (pbr.metallicFactor === undefined) E('FORGE_METALLIC_IMPLICIT', `material "${m.name}" leaves metallicFactor at the default 1; write it explicitly`, p);
    const slotName = m.extras?.forge?.slot ?? m.extras?.slot ?? m.name;
    const slot = palette?.slots?.[slotName] ?? palette?.slots?.[Object.keys(palette?.slots ?? {}).find((k) => k.replace(/\./g, '_') === slotName)];
    if (!slot) return;
    if (!slot.metallic && pbr.metallicFactor !== undefined && pbr.metallicFactor !== 0) E('FORGE_METALLIC_NONMETAL', `material "${m.name}": slot is not metal, metallicFactor must be 0 (is ${pbr.metallicFactor})`, p);
    const want = Array.isArray(slot.linear) ? slot.linear : typeof slot.color === 'string' && /^#[0-9a-f]{6}$/i.test(slot.color) ? srgbToLinear(slot.color) : null;
    const got = pbr.baseColorFactor ?? [1, 1, 1, 1];
    if (want && want.some((v, k) => Math.abs(v - got[k]) > 2e-3)) {
      const srgb = typeof slot.color === 'string' ? [1, 3, 5].map((k) => parseInt(slot.color.slice(k, k + 2), 16) / 255) : null;
      const looksSrgb = srgb && srgb.every((v, k) => Math.abs(v - got[k]) < 2e-3);
      E('FORGE_COLOR_NOT_LINEAR', `material "${m.name}" baseColorFactor [${got.slice(0, 3).map((v) => v.toFixed(4))}] is not the linear form of ${slot.color}${looksSrgb ? ' (it is the sRGB value)' : ''}`, p);
    }
  });

  // Engine-safe, unique names.
  for (const k of ['nodes', 'meshes', 'materials', 'scenes', 'skins', 'animations']) {
    arr(k).forEach((o, i) => { if (o.name !== undefined && !SAFE_NAME.test(o.name)) E('FORGE_NAME_UNSAFE', `${{ nodes: "node", meshes: "mesh", materials: "material", scenes: "scene", skins: "skin", animations: "animation" }[k]} name "${o.name}" has characters engines rename; use A-Z a-z 0-9 _ -`, `/${k}/${i}/name`); });
  }
  for (const k of ['nodes', 'materials', 'animations']) {
    const n = arr(k).map((o) => o.name).filter((x) => x !== undefined);
    const d = [...new Set(n.filter((x, i) => n.indexOf(x) !== i))];
    if (d.length) E('FORGE_NAME_DUPLICATE', `duplicate ${k} names: ${d.join(', ')}`, `/${k}`);
  }

  arr('accessors').forEach((_, i) => { if (!used.accessors.has(i)) I('UNUSED_OBJECT', `accessor ${i} unused`, `/accessors/${i}`); });
  arr('materials').forEach((_, i) => { if (!used.materials.has(i)) I('UNUSED_OBJECT', `material ${i} unused`, `/materials/${i}`); });
  arr('meshes').forEach((_, i) => { if (!used.meshes.has(i)) I('UNUSED_OBJECT', `mesh ${i} unused`, `/meshes/${i}`); });
  return result();
}

// Optional second opinion: the official Khronos validator, if the owner installs it
// (FORGE_GLTF_VALIDATOR=/path/to/gltf_validator). Not installed on this machine, so this path is untested.
export function officialValidator(file) {
  const bin = process.env.FORGE_GLTF_VALIDATOR;
  if (!bin) return null;
  const r = spawnSync(bin, ['-o', file], { encoding: 'utf8' });
  if (r.error) return { ok: false, output: r.error.message };
  try {
    const report = JSON.parse(r.stdout);
    return { ok: (report.issues?.numErrors ?? 1) === 0, output: `${report.issues?.numErrors} errors, ${report.issues?.numWarnings} warnings` };
  } catch {
    return { ok: r.status === 0, output: (r.stdout + r.stderr).slice(-2000) };
  }
}

export function format(r, { infos = false } = {}) {
  const lines = [];
  for (const [kind, list] of [['error', r.errors], ['warning', r.warnings], ...(infos ? [['info', r.infos]] : [])]) {
    for (const x of list) lines.push(`${r.label}: ${kind} ${x.code}${x.pointer ? ` ${x.pointer}` : ''}: ${x.message}`);
  }
  return lines.join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let bad = 0;
  // A retired spec ({ "retired": ... }) leaves its old out/<id>.glb behind until someone may delete it; skip those.
  const specsDir = new URL('../specs/', import.meta.url).pathname;
  const retired = (f) => {
    const spec = `${specsDir}${f.split('/').pop().replace(/\.glb$/, '')}.json`;
    return existsSync(spec) && 'retired' in JSON.parse(readFileSync(spec, 'utf8'));
  };
  // Animation libraries of a retired rig (out/anim/humanoid-v1*.glb) stay on disk once no manifest lists them.
  const outDir = new URL('../out/', import.meta.url).pathname;
  const m = existsSync(`${outDir}manifest.json`) ? JSON.parse(readFileSync(`${outDir}manifest.json`, 'utf8')) : null;
  const libs = new Set((m?.animationLibraries ?? []).map((l) => l.file.split('/').pop()));
  const unlisted = (f) => /\/anim\/[^/]+\.glb$/.test(f) && m && !libs.has(f.split('/').pop());
  const skip = (f) => retired(f) || unlisted(f);
  const all = process.argv.slice(2);
  const files = all.filter((f) => !skip(f));
  if (files.length < all.length) console.log(`skipped ${all.length - files.length} retired or unlisted files: ${all.filter(skip).map((f) => f.split('/').pop()).join(', ')}`);
  for (const f of files) {
    const r = validateGlb(readFileSync(f), { label: f });
    const text = format(r, { infos: process.env.FORGE_INFOS === '1' });
    if (text) console.log(text);
    const off = officialValidator(f);
    if (off) { console.log(`${f}: khronos gltf_validator: ${off.output}`); if (!off.ok) bad++; }
    if (r.errors.length || r.warnings.length) bad++;
  }
  console.log(`${files.length} files, ${bad} with errors or warnings`);
  process.exit(bad ? 1 : 0);
}
