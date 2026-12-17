// Independent .glb reader for validation: shares no code with engine/ so a writer bug can't hide itself.

const COMPONENT = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array, 5122: Int16Array, 5120: Int8Array };
const NORM = { 5121: 255, 5123: 65535, 5122: 32767, 5120: 127 };
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

export function readGlb(bytes) {
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a glb: bad magic');
  if (dv.getUint32(4, true) !== 2) throw new Error('glb container version is not 2');
  if (dv.getUint32(8, true) !== bytes.byteLength) throw new Error('glb length header does not match file size');
  const jsonLen = dv.getUint32(12, true);
  if (dv.getUint32(16, true) !== 0x4e4f534a) throw new Error('first chunk is not JSON');
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)));
  let bin = null;
  const binAt = 20 + jsonLen;
  if (binAt < bytes.byteLength) {
    const binLen = dv.getUint32(binAt, true);
    if (dv.getUint32(binAt + 4, true) !== 0x004e4942) throw new Error('second chunk is not BIN');
    bin = buf.slice(binAt + 8, binAt + 8 + binLen);
  }

  function view(bv, byteOffset, T, n, what) {
    const v = json.bufferViews[bv];
    const off = (v.byteOffset ?? 0) + (byteOffset ?? 0);
    if (off % T.BYTES_PER_ELEMENT) throw new Error(`${what}: misaligned`);
    if (off + n * T.BYTES_PER_ELEMENT > bin.byteLength) throw new Error(`${what}: out of buffer range`);
    return new T(bin, off, n);
  }

  function accessor(i) {
    const a = json.accessors[i];
    const T = COMPONENT[a.componentType];
    if (!T) throw new Error(`accessor ${i}: unsupported component type ${a.componentType}`);
    const k = SIZE[a.type], n = a.count * k;
    if (!a.sparse) return { meta: a, data: view(a.bufferView, a.byteOffset, T, n, `accessor ${i}`) };
    // Sparse (morph targets): zeros or the base view, then the listed elements replaced.
    const data = a.bufferView === undefined ? new T(n) : view(a.bufferView, a.byteOffset, T, n, `accessor ${i}`).slice();
    const s = a.sparse;
    const idx = view(s.indices.bufferView, s.indices.byteOffset, COMPONENT[s.indices.componentType], s.count, `accessor ${i} sparse indices`);
    const val = view(s.values.bufferView, s.values.byteOffset, T, s.count * k, `accessor ${i} sparse values`);
    for (let e = 0; e < s.count; e++) {
      if (idx[e] >= a.count) throw new Error(`accessor ${i}: sparse index ${idx[e]} out of range`);
      for (let c = 0; c < k; c++) data[idx[e] * k + c] = val[e * k + c];
    }
    return { meta: a, data };
  }

  // Float values: normalized integers divided out as glTF 2.0 says (signed: max(c / max, -1)).
  function floats(i) {
    const { meta, data } = accessor(i);
    if (data instanceof Float32Array || !meta.normalized) return data;
    const d = NORM[meta.componentType];
    return Float32Array.from(data, (v) => Math.max(v / d, -1));
  }

  return { json, accessor, floats };
}
