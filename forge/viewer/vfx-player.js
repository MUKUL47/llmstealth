// Plays a forge VFX: the .glb (node tree, emissive alpha materials, core glTF animations) plus the
// manifest's runtime params (curves, colour over life). Three.js is passed in so the viewer and the
// preview renderer can each use their own vendored copy. A reference for engines, not a dependency.

export function parseVfxGlb(THREE, buf) {
  const dv = new DataView(buf);
  const jsonLen = dv.getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)));
  const binStart = 20 + jsonLen + 8;
  const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array };
  const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const acc = (i) => {
    const a = gltf.accessors[i], v = gltf.bufferViews[a.bufferView], C = T[a.componentType];
    const n = a.count * SIZE[a.type];
    return new C(buf.slice(binStart + v.byteOffset, binStart + v.byteOffset + n * C.BYTES_PER_ELEMENT));
  };
  const geoms = gltf.meshes.map((m) => m.primitives.map((p) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(acc(p.attributes.POSITION), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(acc(p.attributes.NORMAL), 3));
    if (p.attributes.COLOR_0 !== undefined) g.setAttribute('color', new THREE.BufferAttribute(acc(p.attributes.COLOR_0), 4));
    g.setIndex(new THREE.BufferAttribute(acc(p.indices), 1));
    return { g, material: p.material, vertexAlpha: p.attributes.COLOR_0 !== undefined };
  }));
  const lin = (c) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace);
  // One material per mesh instance so per-layer curves don't leak into layers sharing a material.
  const makeMaterial = (mi, vertexAlpha) => {
    const m = gltf.materials[mi], pbr = m.pbrMetallicRoughness, vfx = m.extras?.forge?.vfx ?? m.extras?.vfx ?? {};
    const blend = m.alphaMode === 'BLEND';
    const mat = new THREE.MeshStandardMaterial({
      color: lin(pbr.baseColorFactor), emissive: lin(m.emissiveFactor ?? [0, 0, 0]),
      metalness: pbr.metallicFactor ?? 0, roughness: pbr.roughnessFactor ?? 1,
      transparent: blend, opacity: pbr.baseColorFactor[3], depthWrite: !blend || vfx.depthWrite === true,
      side: m.doubleSided ? THREE.DoubleSide : THREE.FrontSide, vertexColors: vertexAlpha,
      blending: vfx.blend === 'additive' ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    mat.name = m.name;
    mat.userData.base = { opacity: mat.opacity, emissive: mat.emissive.clone() };
    return mat;
  };
  const objects = gltf.nodes.map((n) => {
    const o = new THREE.Group();
    o.name = n.name ?? '';
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    o.userData.rest = { position: o.position.clone(), quaternion: o.quaternion.clone(), scale: o.scale.clone() };
    if (n.mesh !== undefined) for (const p of geoms[n.mesh]) o.add(new THREE.Mesh(p.g, makeMaterial(p.material, p.vertexAlpha)));
    return o;
  });
  gltf.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => objects[i].add(objects[c])));
  const root = objects[gltf.scenes[gltf.scene ?? 0].nodes[0]];
  const clips = (gltf.animations ?? []).map((a) => {
    const samplers = a.samplers.map((s) => ({ times: acc(s.input), values: acc(s.output), interpolation: s.interpolation ?? 'LINEAR' }));
    return {
      name: a.name,
      duration: a.extras?.forge?.duration ?? a.extras?.duration ?? Math.max(...samplers.map((s) => s.times[s.times.length - 1])),
      loop: a.extras?.forge?.loop ?? a.extras?.loop ?? true,
      channels: a.channels.map((c) => ({ node: objects[c.target.node], path: c.target.path, s: samplers[c.sampler] })),
    };
  });
  return { gltf, root, objects, clips };
}

function sampleChannel(THREE, ch, t, out) {
  const { times, values, interpolation } = ch.s;
  const w = ch.path === 'rotation' ? 4 : 3;
  const at = (i) => Array.from(values.subarray(i * w, i * w + w));
  let i = 0;
  if (t <= times[0]) return out.fromArray(at(0));
  if (t >= times[times.length - 1]) return out.fromArray(at(times.length - 1));
  while (times[i + 1] < t) i++;
  if (interpolation === 'STEP') return out.fromArray(at(i));
  const u = (t - times[i]) / (times[i + 1] - times[i]);
  if (w === 4) return out.slerpQuaternions(new THREE.Quaternion().fromArray(at(i)), new THREE.Quaternion().fromArray(at(i + 1)), u);
  return out.fromArray(at(i)).lerp(new THREE.Vector3().fromArray(at(i + 1)), u);
}

export function evalCurve(keys, t, ease = 'linear') {
  if (t <= keys[0][0]) return keys[0][1];
  const last = keys[keys.length - 1];
  if (t >= last[0]) return last[1];
  let i = 0;
  while (keys[i + 1][0] < t) i++;
  if (ease === 'step') return keys[i][1];
  let u = (t - keys[i][0]) / (keys[i + 1][0] - keys[i][0]);
  if (ease === 'smooth') u = u * u * (3 - 2 * u);
  return keys[i][1] + (keys[i + 1][1] - keys[i][1]) * u;
}

// entry: the effect's vfx-manifest.json entry. update(t) poses the effect at t seconds of its life.
export function createVfxPlayer(THREE, parsed, entry) {
  const rt = entry.runtime ?? { duration: 1, loop: true };
  const clip = parsed.clips.find((c) => c.name === rt.playGltfAnimation) ?? parsed.clips[0];
  const layerOf = new Map();
  for (const l of entry.layers ?? []) {
    layerOf.set(l.name, parsed.objects.filter((o) => o.name === l.name || l.nodes.includes(o.name)));
  }
  const allMeshes = [];
  parsed.root.traverse((o) => { if (o.isMesh) allMeshes.push(o); });
  const meshesFor = (target) => {
    if (target === '*') return allMeshes;
    if (layerOf.has(target)) {
      const objs = layerOf.get(target);
      return allMeshes.filter((m) => objs.some((o) => o === m.parent || o === m.parent?.parent?.parent));
    }
    return allMeshes.filter((m) => m.material.name === target);
  };
  const curves = (rt.curves ?? []).map((c) => ({ ...c, meshes: meshesFor(c.target), nodes: layerOf.get(c.target)?.slice(0, 1) ?? [parsed.root] }));
  const colours = (rt.colorOverLife ?? []).map((c) => ({ ...c, meshes: meshesFor(c.target) }));
  const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion();

  function update(time, { applyRuntime = true } = {}) {
    const life = rt.loop ? time % rt.duration : Math.min(time, rt.duration);
    for (const o of parsed.objects) {
      o.position.copy(o.userData.rest.position);
      o.quaternion.copy(o.userData.rest.quaternion);
      o.scale.copy(o.userData.rest.scale);
    }
    if (clip) {
      const ct = clip.loop ? life % clip.duration : Math.min(life, clip.duration);
      for (const ch of clip.channels) {
        if (ch.path === 'rotation') ch.node.quaternion.copy(sampleChannel(THREE, ch, ct, tmpQ));
        else ch.node[ch.path === 'translation' ? 'position' : 'scale'].copy(sampleChannel(THREE, ch, ct, tmpV));
      }
    }
    for (const m of allMeshes) {
      const b = m.material.userData.base;
      m.material.opacity = b.opacity;
      m.material.emissive.copy(b.emissive);
      m.visible = true;
    }
    if (!applyRuntime) return life;
    // Curve values multiply the authored opacity, emissive and scale (1 = as built), like Unity's over-lifetime modules.
    for (const c of curves) {
      const v = evalCurve(c.keys, life, c.ease);
      if (c.property === 'opacity') c.meshes.forEach((m) => { m.material.opacity *= v; });
      else if (c.property === 'emissive') c.meshes.forEach((m) => m.material.emissive.multiplyScalar(v));
      else if (c.property === 'visible') c.meshes.forEach((m) => { m.visible = m.visible && v >= 0.5; });
      else if (c.property === 'scale') c.nodes.forEach((n) => n.scale.multiplyScalar(v));
    }
    for (const c of colours) {
      const k = c.keys;
      let i = 0;
      while (i < k.length - 2 && k[i + 1][0] < life) i++;
      const u = Math.min(1, Math.max(0, (life - k[i][0]) / (k[i + 1][0] - k[i][0] || 1)));
      const col = new THREE.Color(k[i][1]).lerp(new THREE.Color(k[i + 1][1]), u);
      const a = k[i][2] + (k[i + 1][2] - k[i][2]) * u;
      c.meshes.forEach((m) => { m.material.emissive.copy(col); m.material.opacity *= a; });
    }
    return life;
  }
  return { object: parsed.root, update, duration: rt.duration, loop: rt.loop };
}
