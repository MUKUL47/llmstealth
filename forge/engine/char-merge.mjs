// Character draw merge (light-merge fix, 2026-12-18). A character came out of Blender as one primitive per palette
// slot, 9-14 of them, and the game draws each one four times (body, role hull, x-ray rim, shadow): most of the desk
// room's draws. This pass folds every matte slot into one vertex-coloured `body` primitive. Slots with their own
// finish stay apart: a glossy slot (roughness under GLOSS, the eye glint, steel) and an emissive slot (the torch lens),
// which leaves 1-3 primitives.
//
// The body material is white (baseColorFactor 1) so glTF's base colour = factor x COLOR_0 gives each slot its own
// colour. Anything that read material.color as "the body colour" (the body value lift) must read COLOR_0 instead;
// extras.forge.tint is the area-weighted mean slot colour for engines that can only take one colour.
// extras.forge.slots keeps which index ranges came from which palette slot, so tools can still reason per slot.
const GLOSS = 0.6;
const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const r4 = (v) => Math.round(v * 1e4) / 1e4 + 0;

function parse(bytes) {
  const jsonLen = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.subarray(20, 20 + jsonLen).toString('utf8'));
  const binStart = 20 + jsonLen + 8;
  const bin = bytes.subarray(binStart, binStart + bytes.readUInt32LE(20 + jsonLen));
  return { json, bin };
}

function read(json, bin, i) {
  const a = json.accessors[i], v = json.bufferViews[a.bufferView], T = COMP[a.componentType], w = WIDTH[a.type];
  if (v.byteStride && v.byteStride !== w * T.BYTES_PER_ELEMENT) throw new Error(`char-merge: accessor ${i} is interleaved`);
  if (a.sparse) throw new Error(`char-merge: accessor ${i} is sparse`);
  const off = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  return new T(bin.buffer.slice(off, off + a.count * w * T.BYTES_PER_ELEMENT));
}

const finishOf = (m) => ((m.emissiveFactor ?? [0, 0, 0]).some((v) => v > 0) ? 'glow' : (m.pbrMetallicRoughness?.roughnessFactor ?? 1) < GLOSS ? 'gloss' : 'body');

// Returns new glb bytes, or the input when there is nothing to merge. Idempotent: a merged file merges to itself.
export function mergeCharacter(bytes) {
  const { json, bin } = parse(bytes);
  if (json.meshes?.length !== 1) throw new Error('char-merge: expects one mesh');
  const mesh = json.meshes[0];
  if (mesh.primitives.some((p) => p.targets?.length)) throw new Error('char-merge: morph targets are not merged');
  if (mesh.primitives.some((p) => p.attributes.COLOR_0 !== undefined)) return bytes;
  const groups = new Map();
  for (const p of mesh.primitives) {
    // Emissive slots never merge: an emissive colour can't come from COLOR_0 in core glTF.
    const f = finishOf(json.materials[p.material]), k = f === 'glow' ? `glow-${p.material}` : f;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  }
  if ([...groups.values()].every((ps) => ps.length === 1)) return bytes;

  // Every accessor the file keeps, re-packed with the new ones into a fresh buffer.
  const out = { accessors: [], views: [], chunks: [], length: 0 };
  const push = (typed, type, extra = {}) => {
    const b = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
    out.views.push({ buffer: 0, byteOffset: out.length, byteLength: b.length, ...(extra.target ? { target: extra.target } : {}) });
    out.chunks.push(b);
    out.length += b.length;
    const pad = (4 - (out.length % 4)) % 4;
    if (pad) { out.chunks.push(new Uint8Array(pad)); out.length += pad; }
    const acc = { bufferView: out.views.length - 1, componentType: Number(Object.keys(COMP).find((c) => COMP[c] === typed.constructor)), count: typed.length / WIDTH[type], type, ...(extra.normalized ? { normalized: true } : {}) };
    if (extra.minmax) {
      const w = WIDTH[type];
      acc.min = new Array(w).fill(Infinity); acc.max = new Array(w).fill(-Infinity);
      for (let i = 0; i < typed.length; i += w) for (let k = 0; k < w; k++) { acc.min[k] = Math.min(acc.min[k], typed[i + k]); acc.max[k] = Math.max(acc.max[k], typed[i + k]); }
    }
    out.accessors.push(acc);
    return out.accessors.length - 1;
  };
  const copy = (i) => {
    const a = json.accessors[i];
    return push(read(json, bin, i), a.type, { normalized: a.normalized, minmax: a.min !== undefined, target: json.bufferViews[a.bufferView].target });
  };

  const materials = [];
  const matIndex = new Map();
  const keepMat = (mi) => { if (!matIndex.has(mi)) { materials.push(json.materials[mi]); matIndex.set(mi, materials.length - 1); } return matIndex.get(mi); };
  const prims = [];
  const rank = (k) => ['body', 'gloss'].indexOf(k) + 1 || 3;
  for (const [kind, ps] of [...groups.entries()].sort((a, b) => rank(a[0]) - rank(b[0]))) {
    if (ps.length === 1) {
      const p = ps[0];
      prims.push({ attributes: Object.fromEntries(Object.entries(p.attributes).map(([k, ai]) => [k, copy(ai)])), indices: copy(p.indices), material: keepMat(p.material), mode: p.mode ?? 4 });
      continue;
    }
    const parts = ps.map((p) => ({ p, m: json.materials[p.material], P: read(json, bin, p.attributes.POSITION), N: read(json, bin, p.attributes.NORMAL), J: read(json, bin, p.attributes.JOINTS_0), W: read(json, bin, p.attributes.WEIGHTS_0), I: read(json, bin, p.indices) }));
    const attrs = Object.keys(ps[0].attributes).sort().join();
    if (ps.some((p) => Object.keys(p.attributes).sort().join() !== attrs)) throw new Error(`char-merge: ${kind} slots differ in attributes`);
    const nv = parts.reduce((n, x) => n + x.P.length / 3, 0), ni = parts.reduce((n, x) => n + x.I.length, 0);
    const JT = parts.some((x) => x.J instanceof Uint16Array) ? Uint16Array : Uint8Array;
    const WT = parts[0].W.constructor;
    if (parts.some((x) => x.W.constructor !== WT)) throw new Error('char-merge: WEIGHTS_0 types differ');
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), J = new JT(nv * 4), W = new WT(nv * 4), C = new Float32Array(nv * 3);
    const I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const slots = [];
    const tint = [0, 0, 0];
    let vo = 0, io = 0, area = 0, rough = 0;
    for (const x of parts) {
      const n = x.P.length / 3, col = x.m.pbrMetallicRoughness.baseColorFactor.slice(0, 3);
      P.set(x.P, vo * 3); N.set(x.N, vo * 3); J.set(x.J, vo * 4); W.set(x.W, vo * 4);
      for (let v = 0; v < n; v++) C.set(col, (vo + v) * 3);
      for (let k = 0; k < x.I.length; k++) I[io + k] = x.I[k] + vo;
      let a = 0;
      for (let t = 0; t < x.I.length; t += 3) {
        const A = x.I[t] * 3, B = x.I[t + 1] * 3, D = x.I[t + 2] * 3;
        const ux = x.P[B] - x.P[A], uy = x.P[B + 1] - x.P[A + 1], uz = x.P[B + 2] - x.P[A + 2];
        const wx = x.P[D] - x.P[A], wy = x.P[D + 1] - x.P[A + 1], wz = x.P[D + 2] - x.P[A + 2];
        a += Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2;
      }
      col.forEach((c, k) => { tint[k] += c * a; });
      area += a; rough += x.m.pbrMetallicRoughness.roughnessFactor * a;
      slots.push({ slot: x.m.extras?.forge?.slot ?? x.m.name, first: io, count: x.I.length });
      vo += n; io += x.I.length;
    }
    const finish = kind === 'body' ? 'matte' : kind;
    const material = {
      name: `char_${kind}`,
      pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: r4(Math.round((rough / area) * 20) / 20) },
      extras: { forge: { finish: `vertex colour, ${finish}`, note: 'base colour in COLOR_0 (linear); per-slot index ranges in slots', tint: tint.map((c) => r4(c / area)), slots } },
    };
    materials.push(material);
    prims.push({
      attributes: { POSITION: push(P, 'VEC3', { minmax: true, target: 34962 }), NORMAL: push(N, 'VEC3', { target: 34962 }), JOINTS_0: push(J, 'VEC4', { target: 34962 }), WEIGHTS_0: push(W, 'VEC4', { target: 34962, normalized: WT !== Float32Array }), COLOR_0: push(C, 'VEC3', { target: 34962 }) },
      indices: push(I, 'SCALAR', { target: 34963 }),
      material: materials.length - 1,
      mode: 4,
    });
  }
  for (const s of json.skins ?? []) if (s.inverseBindMatrices !== undefined) s.inverseBindMatrices = copy(s.inverseBindMatrices);
  for (const an of json.animations ?? []) for (const sm of an.samplers) { sm.input = copy(sm.input); sm.output = copy(sm.output); }
  mesh.primitives = prims;
  json.materials = materials;
  json.accessors = out.accessors;
  json.bufferViews = out.views;
  json.buffers = [{ byteLength: out.length }];

  let text = Buffer.from(JSON.stringify(json), 'utf8');
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const body = Buffer.concat(out.chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength)));
  const head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + text.length + 8 + body.length, 8);
  head.writeUInt32LE(text.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  const binHead = Buffer.alloc(8); binHead.writeUInt32LE(body.length, 0); binHead.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, text, binHead, body]);
}
