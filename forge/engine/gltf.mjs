import { readFileSync } from 'node:fs';
// Minimal glTF 2.0 binary (.glb) writer using only core features: no extensions.

const ARRAY_BUFFER = 34962;
const ELEMENT_ARRAY_BUFFER = 34963;
const FLOAT = 5126;
const UNSIGNED_SHORT = 5123;
const UNSIGNED_INT = 5125;

const pad4 = (n) => (4 - (n % 4)) % 4;

// COLOR_0 as normalized integers (core glTF 2.0 allows UNSIGNED_BYTE and UNSIGNED_SHORT, normalized), VEC4 because
// each vertex attribute element must start on a 4-byte boundary (round-4 tech TI4-1). 8 bits unless that moves some
// colour by more than COLOUR_TOL in sRGB (8-bit linear is coarse near black: its first step is sRGB 13/255); then 16.
const COLOUR_TOL = 3 / 255;
const toSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
export function quantColour(col3) {
  const n = col3.length / 3;
  const clamp = (v) => Math.min(1, Math.max(0, v));
  let worst = 0;
  for (let i = 0; i < col3.length; i++) { const c = clamp(col3[i]); worst = Math.max(worst, Math.abs(toSrgb(Math.round(c * 255) / 255) - toSrgb(c))); }
  const wide = worst > COLOUR_TOL;
  const T = wide ? Uint16Array : Uint8Array, M = wide ? 65535 : 255;
  const out = new T(n * 4);
  for (let k = 0; k < n; k++) { for (let j = 0; j < 3; j++) out[k * 4 + j] = Math.round(clamp(col3[k * 3 + j]) * M); out[k * 4 + 3] = M; }
  return out;
}

export const FORGE_VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

/**
 * asset: { name, root: { primitives: [{ slot, positions, normals, colors?, indices }], children: [{ name, translation, rotation, primitives, children }] },
 *          materials: { [slot]: { baseColor: [r,g,b] linear, emissive?: [r,g,b], roughness, metallic } },
 *          sockets: [{ name, translation, rotation }], extras }
 */
export function writeGlb(asset) {
  const chunks = [];
  let byteLength = 0;
  const bufferViews = [];
  const accessors = [];

  function addView(typed, target) {
    const bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
    bufferViews.push({ buffer: 0, byteOffset: byteLength, byteLength: bytes.length, target });
    chunks.push(bytes);
    byteLength += bytes.length;
    const p = pad4(byteLength);
    if (p) { chunks.push(new Uint8Array(p)); byteLength += p; }
    return bufferViews.length - 1;
  }

  function addAccessor(typed, type, target, withBounds, normalized = false) {
    const view = addView(typed, target);
    const componentType = typed instanceof Float32Array ? FLOAT : typed instanceof Uint8Array ? 5121 : typed instanceof Uint16Array ? UNSIGNED_SHORT : UNSIGNED_INT;
    const size = { VEC4: 4, VEC3: 3 }[type] ?? 1;
    const acc = { bufferView: view, componentType, count: typed.length / size, type, ...(normalized ? { normalized: true } : {}) };
    // The glTF schema requires count >= 1 and bufferView byteLength >= 1.
    if (acc.count < 1) throw new Error('writeGlb: empty accessor (a primitive with no data)');
    if (withBounds) {
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < typed.length; i += 3) {
        for (let k = 0; k < 3; k++) {
          min[k] = Math.min(min[k], typed[i + k]);
          max[k] = Math.max(max[k], typed[i + k]);
        }
      }
      if (![...min, ...max].every(Number.isFinite)) throw new Error('writeGlb: non-finite vertex position');
      acc.min = min;
      acc.max = max;
    }
    accessors.push(acc);
    return accessors.length - 1;
  }

  // Engines rename dotted names (Godot, Unreal), so node, mesh and material names use "_"; dotted ids stay in extras.
  // Every forge key lives under extras.forge: loaders claim plain keys (Three r187 reads userData.pivot as a vector).
  const safe = (n) => n.replace(/\./g, '_');
  const slots = [];
  const walk = (n) => { for (const p of n.primitives) if (!slots.includes(p.slot)) slots.push(p.slot); n.children.forEach(walk); };
  walk(asset.root);
  const materials = slots.map((slot) => {
    const m = asset.materials[slot];
    const mat = {
      name: safe(slot),
      pbrMetallicRoughness: {
        baseColorFactor: [...m.baseColor, 1],
        metallicFactor: m.metallic,
        roughnessFactor: m.roughness,
      },
      extras: { forge: { slot } },
    };
    if (m.emissive) mat.emissiveFactor = m.emissive;
    return mat;
  });

  const meshes = [];
  const addMesh = (name, prims) => {
    if (!prims.length) return undefined;
    meshes.push({
      name: safe(name),
      primitives: prims.map((p) => ({
        attributes: {
          POSITION: addAccessor(p.positions, 'VEC3', ARRAY_BUFFER, true),
          NORMAL: addAccessor(p.normals, 'VEC3', ARRAY_BUFFER, false),
          // Baked shading: a linear multiplier on baseColorFactor (glTF 2.0, COLOR_0), values in [0, 1].
          ...(p.colors ? { COLOR_0: addAccessor(quantColour(p.colors), 'VEC4', ARRAY_BUFFER, false, true) } : {}),
        },
        indices: addAccessor(p.indices, 'SCALAR', ELEMENT_ARRAY_BUFFER, false),
        material: slots.indexOf(p.slot),
        mode: 4,
      })),
    });
    return meshes.length - 1;
  };

  // Node order: root, its sockets, then pivot nodes depth first.
  const nodes = [{ name: safe(asset.name), extras: asset.extras }];
  const rootMesh = addMesh(asset.name, asset.root.primitives);
  if (rootMesh !== undefined) nodes[0].mesh = rootMesh;
  const rootChildren = [];
  for (const s of asset.sockets) {
    nodes.push({ name: `socket_${s.name}`, translation: s.translation, rotation: s.rotation, extras: { forge: { socket: s.name } } });
    rootChildren.push(nodes.length - 1);
  }
  const addNode = (n) => {
    const node = { name: safe(n.name), translation: n.translation, rotation: n.rotation, ...(n.scale ? { scale: n.scale } : {}), extras: { forge: { pivot: n.name } } };
    nodes.push(node);
    const i = nodes.length - 1;
    const mesh = addMesh(n.name, n.primitives);
    if (mesh !== undefined) node.mesh = mesh;
    const kids = n.children.map(addNode);
    if (kids.length) node.children = kids;
    return i;
  };
  for (const c of asset.root.children) rootChildren.push(addNode(c));
  if (rootChildren.length) nodes[0].children = rootChildren;

  const json = {
    asset: { version: '2.0', generator: `asset-forge ${FORGE_VERSION}` },
    scene: 0,
    scenes: [{ name: safe(asset.name), nodes: [0] }],
    nodes,
    meshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength }],
  };

  const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const jsonPad = pad4(jsonBytes.length);
  const jsonChunkLen = jsonBytes.length + jsonPad;
  const total = 12 + 8 + jsonChunkLen + 8 + byteLength;
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); // 'glTF'
  dv.setUint32(4, 2, true);
  dv.setUint32(8, total, true);
  dv.setUint32(12, jsonChunkLen, true);
  dv.setUint32(16, 0x4e4f534a, true); // 'JSON'
  out.set(jsonBytes, 20);
  out.fill(0x20, 20 + jsonBytes.length, 20 + jsonChunkLen); // JSON chunk pads with spaces
  let o = 20 + jsonChunkLen;
  dv.setUint32(o, byteLength, true);
  dv.setUint32(o + 4, 0x004e4942, true); // 'BIN\0'
  o += 8;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}
