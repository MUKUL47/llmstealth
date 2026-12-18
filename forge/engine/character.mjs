// Character kind: checks a character spec and turns it into a backend job (finished geometry per bone,
// the rig and per-frame quaternions). Pure JS; a backend only assembles and exports.
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { ROOT, checkAgainst, loadPalette, loadStyle } from './build.mjs';
import { registerSchema } from './schema-check.mjs';
import { buildPart } from './parts.mjs';
import { toPrimitives, transformFaces } from './mesh.mjs';
import { mirror, round5, round6 } from './math.mjs';
import { qEuler, qNorm, qRotate, loadRig, authoringRig, bodyScale, handPose, forward, v3 } from './skeleton.mjs';

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
registerSchema('spec.schema.json', readJson(join(ROOT, 'schema', 'spec.schema.json')));

export const listCharacters = (root = ROOT) =>
  readdirSync(join(root, 'characters')).filter((f) => f.endsWith('.json')).sort().map((f) => f.replace(/\.json$/, ''));

export function loadCharacter(id, root = ROOT) {
  const spec = readJson(join(root, 'characters', `${id}.json`));
  checkAgainst('character', spec, `characters/${id}.json`);
  if (spec.id !== id) throw new Error(`characters/${id}.json: id "${spec.id}" must match the file name`);
  return spec;
}

export function loadClip(name, root = ROOT) {
  const clip = readJson(join(root, 'clips', `${name}.json`));
  checkAgainst('clip', clip, `clips/${name}.json`);
  if (clip.name !== name) throw new Error(`clips/${name}.json: name "${clip.name}" must match the file name`);
  return clip;
}

export function loadCheckedRig(name, root = ROOT) {
  checkAgainst('rig', readJson(join(root, 'rigs', `${name}.json`)), `rigs/${name}.json`);
  return loadRig(root, name);
}

// Linear between keys, held before the first and after the last. A looping clip's frame `frames` is frame 0.
export function sampleKeys(keys, frame) {
  if (frame <= keys[0][0]) return keys[0].slice(1);
  for (let i = 1; i < keys.length; i++) {
    if (frame <= keys[i][0]) {
      const a = keys[i - 1], b = keys[i];
      const s = (frame - a[0]) / (b[0] - a[0]);
      return a.slice(1).map((v, k) => v + (b[k + 1] - v) * s);
    }
  }
  return keys[keys.length - 1].slice(1);
}

/** Local pose at a frame: { bone: { r: quat, t: offset } } for every bone with a track. */
export function clipPose(clip, frame) {
  const f = clip.loop && frame >= clip.frames ? frame % clip.frames : frame;
  const pose = {};
  for (const [bone, tr] of Object.entries(clip.tracks)) {
    pose[bone] = {
      r: tr.rotation ? qNorm(sampleKeys(tr.rotation, f)) : [0, 0, 0, 1],
      t: tr.translation ? sampleKeys(tr.translation, f) : [0, 0, 0],
    };
  }
  return pose;
}

function resolveSlots(parts, outfit) {
  return parts.map((p) => ({
    ...p,
    ...(p.slot ? { slot: outfit[p.slot] ?? p.slot } : {}),
    ...(p.parts ? { parts: resolveSlots(p.parts, outfit) } : {}),
  }));
}

const otherSide = (bone) => (/^left[A-Z]/.test(bone) ? bone.replace(/^left/, 'right') : /^right[A-Z]/.test(bone) ? bone.replace(/^right/, 'left') : null);

// glTF node and material names avoid dots: some engines read them as path separators.
export const nodeName = (id) => id.replace(/\./g, '_');

// srgb hex -> linear, same rule as the prop path.
function srgbToLinear(hex) {
  return [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return round5(c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  });
}

export function characterJob(spec, root = ROOT) {
  // Bodies, role props and sockets are fitted at the authoring size; Blender scales the finished character (job.scale).
  const shipped = loadCheckedRig(spec.rig, root);
  const scale = bodyScale(shipped);
  const rig = authoringRig(root, spec.rig);
  const palette = loadPalette(spec.palette, root);
  const style = loadStyle(spec.style ?? 'lowpoly-flat', root);
  const outfit = spec.outfit ?? {};
  const ctx = { mult: 1, nextGroup: 0 };
  const boneOf = (name, where) => {
    const b = rig.byName.get(name);
    if (!b) throw new Error(`${spec.id}: ${where} names bone "${name}", which rig ${rig.name} does not have`);
    return b;
  };

  // [bone, faces in model space]; segments first in rig order, then mirrored sides, then attachments.
  const pieces = [];
  if (!spec.segments && !spec.base) throw new Error(`${spec.id}: needs segments or a base body`);
  const segs = new Map(Object.entries(spec.segments ?? {}));
  const build = (bone, parts) => buildPart({ type: 'group', at: bone.head, parts: resolveSlots(parts, outfit) }, undefined, style, ctx, 'flat');
  for (const b of rig.bones) {
    if (segs.has(b.name)) pieces.push([b.name, build(b, segs.get(b.name))]);
    else if (spec.mirrorSides && segs.has(otherSide(b.name) ?? '')) {
      const src = boneOf(otherSide(b.name), 'mirrorSides');
      if (src.head.some((v, k) => Math.abs((k === 0 ? -v : v) - b.head[k]) > 1e-9)) {
        throw new Error(`${spec.id}: rig is not symmetric at ${b.name}, so mirrorSides cannot copy ${src.name}`);
      }
      pieces.push([b.name, transformFaces(build(src, segs.get(src.name)), mirror('x'))]);
    }
  }
  for (const name of segs.keys()) boneOf(name, 'segments');
  for (const a of spec.attachments ?? []) pieces.push([a.bone, build(boneOf(a.bone, `attachment ${a.name}`), a.parts)]);

  const slots = [];
  const slotIndex = (slot, where) => {
    if (!palette.slots[slot]) throw new Error(`${spec.id}: ${where}: palette ${palette.name} has no slot "${slot}"`);
    if (!slots.includes(slot)) slots.push(slot);
    return slots.indexOf(slot);
  };
  const base = spec.base ? baseJob(spec, rig, outfit, slotIndex, root) : null;
  const out = [];
  let triangles = base ? base.triangles : 0;
  for (const [bone, faces] of pieces) {
    for (const prim of toPrimitives(faces)) {
      out.push({ bone, material: slotIndex(prim.slot, bone), positions: Array.from(prim.positions, round5), indices: Array.from(prim.indices) });
      triangles += prim.indices.length / 3;
    }
  }
  const materials = slots.map((slot) => {
    const s = palette.slots[slot];
    const base = srgbToLinear(s.color);
    return {
      name: nodeName(slot),
      slot,
      baseColor: base,
      roughness: s.roughness ?? style.roughness,
      // Characters are cloth, skin and plastic: always 0 (references/04-lowpoly-look.md rule 3).
      metallic: 0,
      ...(s.emissive ? { emissive: base.map((c) => round5(c * s.emissive)) } : {}),
    };
  });

  const sockets = (spec.sockets ?? []).map((s) => {
    const b = boneOf(s.bone, `socket ${s.name}`);
    return {
      name: s.name, bone: s.bone, at: s.at, note: s.note,
      position: s.at.map((v, k) => round5(v + b.head[k])),
      rotation: qNorm(qEuler(s.rot ?? [0, 0, 0])).map(round6),
    };
  });

  for (const name of spec.clips) {
    const clip = loadClip(name, root);
    if (clip.rig !== rig.name) throw new Error(`${spec.id}: clip ${name} is for rig ${clip.rig}, not ${rig.name}`);
  }

  return {
    rig: shipped,
    scale,
    triangles,
    job: {
      name: nodeName(spec.id),
      fps: 30,
      scale,
      extras: { id: spec.id, rig: rig.name, palette: palette.name, kind: 'character' },
      bones: rig.bones.map((b) => ({ name: b.name, parent: b.parent, head: b.head })),
      materials,
      pieces: out,
      ...(base ? { base: base.job, smooth: true, morphDefaults: base.morphDefaults } : {}),
      sockets: sockets.map(({ name, bone, position, rotation }) => ({ name, bone, position, rotation })),
      clips: [],
    },
    sockets,
  };
}

const mirrorName = (n) => n.replace(/_l$/, '_r').replace(/^left/, 'right');
const mirrorPoint = (p) => (typeof p === 'string' ? mirrorName(p) : [-p[0], p[1], p[2]]);

export function loadBase(name, root = ROOT) {
  const base = readJson(join(root, 'bases', `${name}.json`));
  checkAgainst('base', base, `bases/${name}.json`);
  if (base.name !== name) throw new Error(`bases/${name}.json: name "${base.name}" must match the file name`);
  return base;
}

// The Blender side gets the base with mirrors expanded, `same` resolved and every slot as a material index.
function baseJob(spec, rig, outfit, slotIndex, root) {
  const b = loadBase(spec.base.name, root);
  if (b.rig !== rig.name) throw new Error(`${spec.id}: base ${b.name} is fitted to rig ${b.rig}, not ${rig.name}`);
  const boneMap = { ...b.boneMap };
  const fit = { ...b.fit };
  if (b.mirror) {
    for (const [k, v] of Object.entries(b.boneMap)) if (mirrorName(k) !== k) boneMap[mirrorName(k)] = mirrorName(v);
    for (const [k, v] of Object.entries(b.fit)) {
      if (mirrorName(k) === k) continue;
      fit[mirrorName(k)] = v.same ? { same: mirrorName(v.same) } : { ...v, src: v.src.map(mirrorPoint), dst: v.dst.map(mirrorPoint) };
    }
  }
  for (const [k, v] of Object.entries(fit)) {
    if (v.same) {
      if (!fit[v.same] || fit[v.same].same) throw new Error(`bases/${b.name}.json: fit ${k} shares "${v.same}", which is not a map`);
      fit[k] = fit[v.same];
    } else if (!v.src || !v.dst || v.src.length !== v.dst.length) throw new Error(`bases/${b.name}.json: fit ${k} needs src and dst of the same length`);
    for (const p of fit[k].dst) if (typeof p === 'string' && !rig.byName.has(p)) throw new Error(`bases/${b.name}.json: fit ${k} names rig bone "${p}"`);
  }
  for (const v of Object.values(boneMap)) if (!rig.byName.has(v)) throw new Error(`bases/${b.name}.json: boneMap names rig bone "${v}"`);
  const slotOf = (role, where) => slotIndex(outfit[role] ?? role, where);
  const drop = new Set(spec.base.drop ?? []);
  const meshes = b.meshes.filter((m) => !drop.has(m.name)).map((m) => ({
    source: join(root, b.source), mesh: m.name,
    triangles: spec.base.triangles?.[m.name] ?? m.triangles,
    material: m.role === 'body' ? null : slotOf(m.role, `base mesh ${m.name}`),
    ...(m.keep ? { keep: m.keep } : {}),
    // A textured source mesh (the eyes) is split into materials by the texture's colour classes, kept undecimated.
    ...(m.texture ? {
      texture: {
        path: join(root, m.texture.path),
        classes: m.texture.classes.map(({ role, note, ...c }) => ({ ...c, material: slotOf(role, `base mesh ${m.name} texture class ${role}`) })),
      },
    } : {}),
  }));
  for (const m of meshes) {
    if (m.keep && m.keep.triangles >= m.triangles) throw new Error(`${spec.id}: base mesh ${m.mesh} keeps ${m.keep.triangles} of only ${m.triangles} triangles`);
  }
  for (const e of spec.base.extras ?? []) {
    const x = b.extras?.[e.name];
    if (!x) throw new Error(`${spec.id}: base ${b.name} has no extra "${e.name}"`);
    meshes.push({ source: join(root, x.source), mesh: x.mesh, triangles: e.triangles ?? 300, material: slotOf(e.slot, `extra ${e.name}`) });
  }
  const checkBones = (bones, where) => {
    for (const n of bones ?? []) if (!rig.bones.some((x) => x.name === n || (/^[A-Z]/.test(n) && x.name.endsWith(n)))) throw new Error(`${spec.id}: ${where} names bone "${n}"`);
  };
  const region = (r, where) => {
    checkBones(r.bones, where);
    const { slot, note, ...rest } = r;
    return { ...rest, material: slotOf(slot, where) };
  };
  const regions = spec.base.regions.map((r, i) => region(r, `region ${i}`));
  const clothes = (spec.base.clothes ?? []).map((c) => {
    const where = `clothes ${c.name}`;
    c.covers.forEach((r) => checkBones(r.bones, where));
    for (const f of c.folds ?? []) checkBones(f.bones, where);
    return {
      name: c.name,
      material: slotOf(c.slot, where),
      covers: c.covers.map(({ note, ...r }) => r),
      regions: (c.regions ?? []).map((r, i) => region(r, `${where} region ${i}`)),
      offset: c.offset ?? 0.012,
      smooth: c.smooth ?? 10,
      hem: c.hem ?? 0,
      keepRing: c.keepRing ?? 1,
      straightHem: c.straightHem ?? true,
      loosen: (c.loosen ?? []).map(({ note, ...z }) => z),
      folds: (c.folds ?? []).map(({ note, ...f }) => ({ from: 0, to: 1, ...f })),
    };
  });
  const h = spec.base.hood;
  if (h) {
    checkBones(h.onBones, 'hood onBones');
    checkBones(h.hides, 'hood hides');
  }
  const hood = h && {
    material: slotOf(h.slot, 'hood'),
    centre: h.centre, reach: h.reach ?? 0.6, offset: h.offset ?? 0.03,
    rows: h.rows ?? 20, cols: h.cols ?? 36, top: h.top ?? 86,
    hem: h.hem, opening: h.opening, drape: h.drape ?? 20, weightSmooth: h.weightSmooth ?? 3,
    onBones: h.onBones, hides: h.hides ?? ['head', 'neck'], hideBeyond: h.hideBeyond ?? 1.6,
    bumps: (h.bumps ?? []).map(({ note, ...b }) => b),
    lining: { material: slotOf(h.lining.slot, 'hood lining'), reach: h.lining.reach ?? 1.9, inset: h.lining.inset ?? 0.004 },
    trim: { material: slotOf(h.trim.slot, 'hood trim'), width: h.trim.width ?? 0.012, lift: h.trim.lift ?? 0.002 },
    ...(h.crown ? { crown: { material: slotOf(h.crown.slot, 'hood crown'), above: h.crown.above } } : {}),
  };
  const straps = (spec.base.straps ?? []).map((s) => ({
    name: s.name, material: slotOf(s.slot, `strap ${s.name}`), from: s.from, to: s.to,
    width: s.width ?? 0.045, offset: s.offset ?? 0.006, segments: s.segments ?? 48,
    ...(s.bones ? { bones: s.bones } : {}),
  }));
  const under = (name) => [name, ...rig.bones.filter((x) => x.parent === name).flatMap((x) => under(x.name))];
  const proportions = (b.proportions ?? []).flatMap((e) => {
    const sides = e.mirror ? [e.bone, otherSide(e.bone) ?? e.bone] : [e.bone];
    return [...new Set(sides)].map((bone) => {
      if (!rig.byName.has(bone)) throw new Error(`bases/${b.name}.json: proportions name rig bone "${bone}"`);
      // `at` moves the centre off the joint (x mirrored on the other side), e.g. a head that grows up more than down.
      const at = e.at ? [bone === e.bone ? e.at[0] : -e.at[0], e.at[1], e.at[2]] : [0, 0, 0];
      return { bones: e.only ? [bone] : under(bone), about: v3.add(rig.byName.get(bone).head, at), scale: typeof e.scale === 'number' ? [e.scale, e.scale, e.scale] : e.scale };
    });
  });
  return {
    // Shells reuse the faces they hide, so the decimation targets stay the estimate; straps add two per segment.
    triangles: meshes.reduce((n, m) => n + m.triangles, 0) + straps.reduce((n, s) => n + 2 * s.segments, 0),
    job: {
      name: b.name, skeleton: join(root, b.source), offset: b.offset ?? [0, 0, 0], boneMap, fit, meshes, regions, clothes, straps,
      ...(hood ? { hood } : {}),
      ...(spec.base.slim ? { slim: spec.base.slim } : {}),
      ...(proportions.length ? { proportions } : {}),
      ...(b.soften ? { soften: b.soften.map((e) => ({ bones: (e.mirror ? [e.bone, otherSide(e.bone)] : [e.bone]).flatMap((x) => (e.only ? [x] : under(x))), passes: e.passes, minWeight: e.minWeight ?? 0.5 })) } : {}),
      ...(b.headShape ? { headShape: {
        ...b.headShape, note: undefined, centre: v3.add(rig.byName.get('head').head, b.headShape.centre),
        ...(b.headShape.face ? { face: { ...b.headShape.face, eyeY: rig.byName.get('head').head[1] + b.headShape.face.below } } : {}),
      } } : {}),
      ...(b.hands ? { hands: { poses: b.hands.poses } } : {}),
    },
    morphDefaults: b.hands ? Object.fromEntries(['L', 'R'].map((s) => [`hand${s}_${b.hands.default}`, 1])) : {},
  };
}

export const listClips = (root = ROOT) =>
  readdirSync(join(root, 'clips')).filter((f) => f.endsWith('.json')).sort().map((f) => f.replace(/\.json$/, ''));

/** One animation library per rig: the skeleton plus every clip written for it, no mesh. */
// Every base clip keys the same channels: all rotations plus root and hips translation (constant where unused),
// so switching clips in an engine that keeps unkeyed channels (Blender, Three's mixer, Godot without RESET)
// never leaves a stale pose. Other bones never translate, so bone lengths stay the character's.
export const BASE_TRANSLATED = ['root', 'hips'];
export const keysTranslation = (clip, bone) => (clip.layer === 'base' ? BASE_TRANSLATED.includes(bone) : !!clip.tracks[bone]?.translation);

// Rig v2 finger joints a clip does not key take the clip's hand pose (`hands.left/right`, else the rig default), so a
// hand pose reaches every engine and the scene as plain bone rotations (critic round 3, N3-3).
export function fingerFill(rig, clip) {
  if (!rig.hands) return {};
  const out = {};
  for (const side of ['left', 'right']) Object.assign(out, handPose(rig, side, clip.hands?.[side] ?? rig.hands.default));
  return out;
}

// Heel strikes of a looping in-place gait: the first frame of each run where the heel sole point is within 1 cm of the
// floor (rest heel height is 0), per foot. Engines end an eased stop on the next one (targets `locomotion.decel`).
export function footContacts(rig, clip) {
  if (!clip.loop || !(clip.rootMotion.speed > 0)) return null;
  const heel = rig.footContacts.heel;
  const low = { left: [], right: [] };
  for (let f = 0; f < clip.frames; f++) {
    const w = forward(rig, clipPose(clip, f));
    for (const side of ['left', 'right']) low[side].push(v3.add(w[`${side}Foot`].p, qRotate(w[`${side}Foot`].q, heel))[1] < 0.01);
  }
  const out = {};
  for (const side of ['left', 'right']) out[side] = low[side].map((d, f) => d && !low[side][(f - 1 + clip.frames) % clip.frames]).flatMap((s, f) => (s ? [f] : []));
  return out;
}

export function libraryJob(rigName, root = ROOT) {
  const rig = loadCheckedRig(rigName, root);
  const clips = listClips(root).map((n) => loadClip(n, root)).filter((c) => c.rig === rig.name);
  const jobClips = clips.map((clip) => {
    for (const bone of [...Object.keys(clip.tracks), ...(clip.mask ?? [])]) {
      if (!rig.byName.has(bone)) throw new Error(`clip ${clip.name}: rig ${rig.name} has no bone "${bone}"`);
    }
    // An overlay keys only its mask, so engines that bind by channel never see it touch other bones.
    const bones = clip.layer === 'overlay' ? rig.bones.filter((b) => clip.mask.includes(b.name)) : rig.bones;
    const tracks = {};
    for (const b of bones) {
      if (clip.tracks[b.name]?.translation && !['root', 'hips'].includes(b.name)) {
        throw new Error(`clip ${clip.name}: only root and hips may translate, not ${b.name}`);
      }
      tracks[b.name] = { r: [], ...(keysTranslation(clip, b.name) ? { t: [] } : {}) };
    }
    const fingers = fingerFill(rig, clip);
    for (let f = 0; f <= clip.frames; f++) {
      const pose = clipPose(clip, f);
      for (const b of bones) {
        tracks[b.name].r.push((pose[b.name]?.r ?? fingers[b.name] ?? [0, 0, 0, 1]).map(round6));
        tracks[b.name].t?.push((pose[b.name]?.t ?? [0, 0, 0]).map(round6));
      }
    }
    return {
      name: clip.name,
      frames: clip.frames,
      tracks,
      extras: {
        loop: clip.loop, fps: clip.fps, frames: clip.frames, layer: clip.layer, ...(clip.mask ? { mask: clip.mask } : {}), ...(clip.hands ? { hands: clip.hands } : {}),
        speed: clip.rootMotion.speed, rootMotion: clip.rootMotion.mode, direction: clip.rootMotion.direction,
        ...(clip.rootMotion.turn !== undefined ? { turn: clip.rootMotion.turn } : {}),
        ...(clip.rootMotion.delta ? { delta: clip.rootMotion.delta } : {}),
        ...(clip.events ? { events: clip.events } : {}),
        ...(clip.prop ? { prop: clip.prop } : {}),
      },
    };
  });
  return {
    rig,
    clips,
    job: {
      name: rig.name,
      fps: 30,
      extras: { rig: rig.name, kind: 'animation-library', humanoid: rig.humanoid },
      bones: rig.bones.map((b) => ({ name: b.name, parent: b.parent, head: b.head })),
      materials: [],
      pieces: [],
      sockets: [],
      clips: jobClips,
    },
  };
}

// Hash of what an engine sees (node tree, rest transforms, skin, mesh data, animation samples), with floats
// rounded to 1e-5 so exporter float noise does not count. Used instead of bytes when the backend is not byte-stable.
export function structureHash(bytes) {
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const dv = new DataView(buf);
  const jsonLen = dv.getUint32(12, true);
  const g = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)));
  const binStart = 20 + jsonLen + 8;
  const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array };
  const N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const r = (v) => { const x = Math.round(v * 1e5) / 1e5; return x === 0 ? 0 : x; };
  const acc = (i) => {
    const a = g.accessors[i], v = g.bufferViews[a.bufferView];
    const C = T[a.componentType];
    const arr = new C(buf, binStart + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), a.count * N[a.type]);
    return C === Float32Array ? Array.from(arr, r) : Array.from(arr);
  };
  const canon = {
    nodes: g.nodes.map((n) => ({
      name: n.name, children: n.children ?? [], mesh: n.mesh, skin: n.skin, extras: n.extras,
      t: (n.translation ?? [0, 0, 0]).map(r), q: (n.rotation ?? [0, 0, 0, 1]).map(r), s: (n.scale ?? [1, 1, 1]).map(r),
    })),
    scenes: g.scenes,
    skins: (g.skins ?? []).map((s) => ({ joints: s.joints, skeleton: s.skeleton, ibm: acc(s.inverseBindMatrices) })),
    materials: g.materials ?? [],
    meshes: (g.meshes ?? []).map((m) => m.primitives.map((p) => ({
      material: p.material, mode: p.mode ?? 4, indices: acc(p.indices),
      attributes: Object.fromEntries(Object.keys(p.attributes).sort().map((k) => [k, acc(p.attributes[k])])),
    }))),
    animations: (g.animations ?? []).map((a) => ({
      name: a.name, extras: a.extras,
      channels: a.channels.map((c) => ({ ...c.target, interpolation: a.samplers[c.sampler].interpolation ?? 'LINEAR', input: acc(a.samplers[c.sampler].input), output: acc(a.samplers[c.sampler].output) })),
    })),
  };
  return createHash('sha256').update(JSON.stringify(canon)).digest('hex');
}

