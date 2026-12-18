// Characters for the viewer: a skinned character glb plus its rig's animation library glb, read with
// a small parser of our own (core glTF: nodes, one skin, LINEAR animations) and played with Three's AnimationMixer.

function readGlb(buf) {
  const dv = new DataView(buf);
  const jsonLen = dv.getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)));
  const binStart = 20 + jsonLen + 8;
  const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array };
  const N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const view = (bv, byteOffset, C, count) => {
    const v = gltf.bufferViews[bv];
    const off = binStart + (v.byteOffset ?? 0) + (byteOffset ?? 0);
    return new C(buf.slice(off, off + count * C.BYTES_PER_ELEMENT));
  };
  const acc = (i) => {
    const a = gltf.accessors[i];
    const C = T[a.componentType], n = N[a.type];
    const out = a.bufferView === undefined ? new C(a.count * n) : view(a.bufferView, a.byteOffset, C, a.count * n);
    // Sparse accessors (morph targets from Blender): zeros or the base view, with listed elements replaced.
    if (a.sparse) {
      const s = a.sparse;
      const idx = view(s.indices.bufferView, s.indices.byteOffset, T[s.indices.componentType], s.count);
      const val = view(s.values.bufferView, s.values.byteOffset, C, s.count * n);
      for (let k = 0; k < s.count; k++) for (let c = 0; c < n; c++) out[idx[k] * n + c] = val[k * n + c];
    }
    return out;
  };
  return { gltf, acc };
}

export function parseCharacter(THREE, buf) {
  const { gltf, acc } = readGlb(buf);
  const skin = gltf.skins[0];
  const joints = new Set(skin.joints);
  const objs = gltf.nodes.map((n, i) => {
    const o = joints.has(i) ? new THREE.Bone() : new THREE.Object3D();
    o.name = n.name;
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    o.userData = n.extras ?? {};
    return o;
  });
  gltf.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => objs[i].add(objs[c])));
  const root = new THREE.Group();
  for (const i of gltf.scenes[gltf.scene ?? 0].nodes) root.add(objs[i]);
  root.updateMatrixWorld(true);
  const ibm = acc(skin.inverseBindMatrices);
  const skeleton = new THREE.Skeleton(
    skin.joints.map((j) => objs[j]),
    skin.joints.map((_, k) => new THREE.Matrix4().fromArray(ibm, k * 16)),
  );
  const meshes = [];
  gltf.nodes.forEach((n, i) => {
    if (n.mesh === undefined) return;
    for (const p of gltf.meshes[n.mesh].primitives) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(acc(p.attributes.POSITION), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(acc(p.attributes.NORMAL), 3));
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from(acc(p.attributes.JOINTS_0)), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(acc(p.attributes.WEIGHTS_0), 4));
      g.setIndex(new THREE.BufferAttribute(acc(p.indices), 1));
      // The merged body's slot colours (engine/char-merge.mjs), multiplied by the white base colour.
      if (p.attributes.COLOR_0 !== undefined) g.setAttribute('color', new THREE.BufferAttribute(acc(p.attributes.COLOR_0), gltf.accessors[p.attributes.COLOR_0].type === 'VEC4' ? 4 : 3));
      if (p.targets) {
        // glTF morph targets are deltas; hand poses live here (handL_grip...), defaults in mesh.weights.
        g.morphTargetsRelative = true;
        g.morphAttributes.position = p.targets.map((t) => new THREE.BufferAttribute(acc(t.POSITION), 3));
        if (p.targets.every((t) => t.NORMAL !== undefined)) g.morphAttributes.normal = p.targets.map((t) => new THREE.BufferAttribute(acc(t.NORMAL), 3));
      }
      const m = gltf.materials[p.material], pbr = m.pbrMetallicRoughness;
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color().setRGB(...pbr.baseColorFactor.slice(0, 3), THREE.LinearSRGBColorSpace),
        metalness: pbr.metallicFactor ?? 1, roughness: pbr.roughnessFactor ?? 1, vertexColors: p.attributes.COLOR_0 !== undefined,
      });
      if (m.emissiveFactor) mat.emissive = new THREE.Color().setRGB(...m.emissiveFactor, THREE.LinearSRGBColorSpace);
      mat.name = m.name;
      const mesh = new THREE.SkinnedMesh(g, mat);
      // Bounds come from the bind pose; an animated limb can leave them, so never cull.
      mesh.frustumCulled = false;
      objs[i].add(mesh);
      mesh.bind(skeleton, mesh.matrixWorld);
      if (p.targets) {
        const names = gltf.meshes[n.mesh].extras?.targetNames ?? [];
        mesh.morphTargetDictionary = Object.fromEntries(names.map((nm, k) => [nm, k]));
        mesh.morphTargetInfluences = p.targets.map((_, k) => gltf.meshes[n.mesh].weights?.[k] ?? 0);
      }
      meshes.push(mesh);
    }
  });
  return { root, skeleton, meshes, sockets: objs.filter((o) => o.userData.socket) };
}

export function parseLibrary(THREE, buf) {
  const { gltf, acc } = readGlb(buf);
  return (gltf.animations ?? []).map((a) => {
    const tracks = a.channels.map((c) => {
      const s = a.samplers[c.sampler];
      const name = gltf.nodes[c.target.node].name;
      const times = acc(s.input), values = acc(s.output);
      if (c.target.path === 'rotation') return new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, values);
      return new THREE.VectorKeyframeTrack(`${name}.${c.target.path === 'translation' ? 'position' : 'scale'}`, times, values);
    });
    return { clip: new THREE.AnimationClip(a.name, -1, tracks), extras: { ...(a.extras ?? {}), ...(a.extras?.forge ?? {}) } };
  });
}

/**
 * One character with its rig's clips. A base clip drives the whole skeleton; an overlay owns only its
 * mask bones, so while one is on the base clip plays without those bones' tracks (the engine-side recipe).
 */
export function createCharacterPlayer(THREE, charBuf, libBuf, extraLibBufs = []) {
  const view = parseCharacter(THREE, charBuf);
  const clips = [libBuf, ...extraLibBufs].flatMap((b) => parseLibrary(THREE, b));
  const mixer = new THREE.AnimationMixer(view.root);
  const bones = new THREE.SkeletonHelper(view.root);
  bones.material.depthTest = false;
  bones.material.transparent = true;
  bones.renderOrder = 11;
  bones.visible = false;
  view.root.add(bones);
  const byName = new Map(clips.map((c) => [c.clip.name, c]));
  const masked = new Map();
  const state = { base: null, overlay: null, rate: 1, playing: true, distance: 0 };
  let baseAction = null, overlayActions = [];
  // `overlay` may be one name or several ("hold_torch_R,hand_belt_L"): masks are unioned (critic N2-11).
  const overlayList = () => (state.overlay ? String(state.overlay).split(',').filter((o) => byName.has(o)) : []);

  function baseClip() {
    const b = byName.get(state.base);
    const os = overlayList().map((o) => byName.get(o));
    if (!os.length) return b.clip;
    const key = `${b.clip.name}|${os.map((o) => o.clip.name).join('+')}`;
    if (!masked.has(key)) {
      const mask = new Set(os.flatMap((o) => o.extras.mask ?? []));
      masked.set(key, new THREE.AnimationClip(`${b.clip.name}-masked`, b.clip.duration, b.clip.tracks.filter((t) => !mask.has(t.name.split('.')[0]))));
    }
    return masked.get(key);
  }

  // Hand poses: a clip's extras.hands names the morph per side; an overlay's hand wins over the base clip's.
  // Rig humanoid-v2 has no hand morphs (the library keys the finger joints), so this only acts on v1 bodies.
  function applyHands() {
    const want = { L: 'relaxed', R: 'relaxed' };
    for (const name of [state.base, ...overlayList()]) {
      const h = byName.get(name)?.extras?.hands;
      if (h?.left) want.L = h.left;
      if (h?.right) want.R = h.right;
    }
    for (const m of view.meshes) {
      if (!m.morphTargetDictionary) continue;
      for (const [nm, k] of Object.entries(m.morphTargetDictionary)) {
        const [, side, pose] = nm.match(/^hand([LR])_(.+)$/) ?? [];
        if (side) m.morphTargetInfluences[k] = want[side] === pose ? 1 : 0;
      }
    }
  }

  function rebuild(fade = false) {
    const t = baseAction ? baseAction.time : 0;
    const old = baseAction, oldDur = old?.getClip().duration;
    mixer.stopAllAction();
    // Back to rest first, so a bone no clip keys never keeps the last clip's pose.
    view.skeleton.pose();
    baseAction = state.base ? mixer.clipAction(baseClip()).play() : null;
    if (baseAction) baseAction.time = t % baseAction.getClip().duration;
    // Critic N3-11 / NI3-6: a gait change (walk -> run) keeps the cycle phase, since every looping gait starts on the
    // left heel strike, and cross-fades over 0.25 s instead of cutting.
    if (fade && old && baseAction && old.getClip() !== baseAction.getClip()) {
      const loops = byName.get(state.base)?.extras?.loop && old.loop !== THREE.LoopOnce;
      if (loops) baseAction.time = (t / oldDur) * baseAction.getClip().duration;
      old.reset().play();
      old.time = t;
      old.crossFadeTo(baseAction, 0.25, false);
    }
    overlayActions = overlayList().map((o) => mixer.clipAction(byName.get(o).clip).play());
    applyHands();
    mixer.update(0);
  }

  return {
    object: view.root,
    view,
    clips: clips.map((c) => ({ name: c.clip.name, duration: c.clip.duration, ...c.extras })),
    state,
    setClip(name, { fade = true } = {}) { state.base = name; rebuild(fade); },
    setOverlay(name) { state.overlay = name || null; rebuild(); },
    setRate(x) { state.rate = x; },
    setPlaying(on) { state.playing = on; },
    showBones(on) { bones.visible = on; },
    // Signed: a -z clip (body drag) travels backwards, so the floor scrolls the other way.
    speed() { const e = byName.get(state.base)?.extras; return (e?.speed ?? 0) * (e?.direction === '-z' ? -1 : 1); },
    seek(time) {
      if (baseAction) baseAction.time = time % baseAction.getClip().duration;
      for (const a of overlayActions) a.time = time % a.getClip().duration;
      state.distance = time * this.speed();
      mixer.update(0);
    },
    update(dt) {
      if (!state.playing) return;
      const step = dt * state.rate;
      mixer.update(step);
      state.distance += step * this.speed();
    },
    dispose() {
      mixer.stopAllAction();
      view.root.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    },
  };
}
