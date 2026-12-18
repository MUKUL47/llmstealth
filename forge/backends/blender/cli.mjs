#!/usr/bin/env node
// Builds through Blender (headless, CPU only):
//   out/anim/<rig>.glb  one animation library per rig: the skeleton and every clip in clips/ for it
//   out/<id>.glb        each characters/<id>.json: skinned mesh, skeleton and sockets, no clips
// and lists them under `animationLibraries` and `characters` in out/manifest.json.
// Usage: node backends/blender/cli.mjs [--no-library] [character ids...]   Blender binary: $FORGE_BLENDER, default `blender`.
import { writeFileSync, readFileSync, mkdtempSync, rmSync, existsSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, checkAgainst } from '../../engine/build.mjs';
import { listCharacters, loadCharacter, characterJob, libraryJob, structureHash, nodeName, footContacts } from '../../engine/character.mjs';
import { mergeCharacter } from '../../engine/char-merge.mjs';
import { clipProvenance, characterProvenance, copyrightFor, librariesOf, stampCopyright, writeCredits } from '../../engine/provenance.mjs';

const BLENDER = process.env.FORGE_BLENDER ?? 'blender';
const SCRIPT = new URL('./build_character.py', import.meta.url).pathname;
const r5 = (v) => Math.round(v * 1e5) / 1e5 || 0;

export function runBlender(job, outPath) {
  const dir = mkdtempSync(join(tmpdir(), 'forge-blender-'));
  try {
    const jobPath = join(dir, 'job.json');
    writeFileSync(jobPath, JSON.stringify(job));
    const r = spawnSync(BLENDER, ['-b', '--factory-startup', '--python-exit-code', '1', '--python', SCRIPT, '--', jobPath, outPath], {
      encoding: 'utf8', maxBuffer: 64 << 20,
    });
    if (r.status !== 0 || !/FORGE_OK/.test(r.stdout)) {
      throw new Error(`blender failed (status ${r.status}):\n${(r.stdout + r.stderr).split('\n').slice(-30).join('\n')}`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Blender's axis conversion leaves float32 noise in node transforms (scale 1.0000001, rotation 4e-8).
// Rewrite only the JSON chunk: round node TRS to 1e-6 and drop identity parts. Accessor data is untouched.
export function canonicalize(path) {
  const bytes = readFileSync(path);
  const g = gltfJson(bytes);
  const r6 = (v) => { const x = Math.round(v * 1e6) / 1e6; return x === 0 ? 0 : x; };
  for (const n of g.nodes) {
    if (n.translation) { n.translation = n.translation.map(r6); if (n.translation.every((v) => v === 0)) delete n.translation; }
    if (n.rotation) {
      const q = n.rotation.map(r6), l = Math.hypot(...q);
      n.rotation = q.map((v) => r6(v / l));
      if (n.rotation[3] === 1) delete n.rotation;
    }
    if (n.scale && n.scale.every((v) => Math.abs(v - 1) < 1e-5)) delete n.scale;
  }
  namespaceExtras(g);
  const jsonLen = bytes.readUInt32LE(12);
  const bin = bytes.subarray(20 + jsonLen);
  let text = Buffer.from(JSON.stringify(g), 'utf8');
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(20 + text.length + bin.length, 8);
  head.writeUInt32LE(text.length, 12);
  head.writeUInt32LE(0x4e4f534a, 16);
  writeFileSync(path, Buffer.concat([head, text, bin]));
}

// Blender writes custom properties as plain extras (socket, slot, rig, loop, speed, ...); every forge key moves under
// extras.forge (round-4 tech T4-4), because loaders claim plain keys. A mesh's targetNames stays plain: Three and
// Blender read the morph target names there. Idempotent.
export function namespaceExtras(g) {
  const ns = (o, keep = []) => {
    if (!o?.extras) return;
    const { forge, ...rest } = o.extras;
    const plain = Object.fromEntries(Object.entries(rest).filter(([k]) => keep.includes(k)));
    const moved = Object.fromEntries(Object.entries(rest).filter(([k]) => !keep.includes(k)));
    const f = { ...moved, ...(forge ?? {}) };
    o.extras = { ...plain, ...(Object.keys(f).length ? { forge: f } : {}) };
    if (!Object.keys(o.extras).length) delete o.extras;
  };
  for (const k of ['scenes', 'nodes', 'materials', 'animations', 'skins', 'cameras']) for (const o of g[k] ?? []) ns(o);
  for (const m of g.meshes ?? []) ns(m, ['targetNames']);
  return g;
}

const gltfJson = (bytes) => JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8'));
const hashes = (bytes) => ({
  generator: gltfJson(bytes).asset.generator,
  sha256: createHash('sha256').update(bytes).digest('hex'),
  structureHash: structureHash(bytes),
});

// Manifest entry for a library file already written: clip list with provenance, copyright stamped in the glb.
// `names` maps a clip to its glTF animation name (the imported library prefixes imp_).
export function libraryEntry({ rig, clips, file, outDir = join(ROOT, 'out'), imported = false, names = (c) => c.name }) {
  const prov = clips.map((c) => clipProvenance(c, { imported }));
  stampCopyright(join(outDir, file), copyrightFor(prov));
  return {
    rig: rig.name,
    file,
    ...(rig.humanoid ? { humanoid: rig.humanoid } : {}),
    ...(imported ? { imported: true } : {}),
    bones: rig.bones.map((b) => b.name),
    clips: clips.map((c, i) => ({
      name: names(c),
      ...(c.label ? { label: c.label } : {}),
      frames: c.frames,
      fps: c.fps,
      duration: r5(c.frames / c.fps),
      loop: c.loop,
      layer: c.layer,
      ...(c.mask ? { mask: c.mask } : {}),
      ...(c.hands ? { hands: c.hands } : {}),
      speed: c.rootMotion.speed,
      ...(c.rootMotion.mode === 'root' ? { rootMotion: 'root', delta: c.rootMotion.delta } : {}),
      ...(c.rootMotion.turn !== undefined ? { turn: c.rootMotion.turn } : {}),
      ...(footContacts(rig, c) ? { contacts: footContacts(rig, c) } : {}),
      ...(c.events ? { events: c.events } : {}),
      ...(c.prop ? { prop: c.prop } : {}),
      provenance: prov[i],
    })),
    provenance: librariesOf(prov),
    backend: 'blender',
    ...hashes(readFileSync(join(outDir, file))),
  };
}

export function buildLibrary(rigName, outDir = join(ROOT, 'out')) {
  const { job, clips, rig } = libraryJob(rigName);
  mkdirSync(join(outDir, 'anim'), { recursive: true });
  const file = `anim/${rig.name}.glb`;
  runBlender(job, join(outDir, file));
  canonicalize(join(outDir, file));
  return libraryEntry({ rig, clips, file, outDir });
}

export function buildCharacter(id, outDir = join(ROOT, 'out')) {
  const spec = loadCharacter(id);
  const { job, triangles: planned, sockets, rig, scale } = characterJob(spec);
  if (planned > spec.budget.triangles) throw new Error(`${id}: ${planned} triangles over budget ${spec.budget.triangles}`);
  mkdirSync(outDir, { recursive: true });
  const file = `${id}.glb`;
  runBlender(job, join(outDir, file));
  canonicalize(join(outDir, file));
  writeFileSync(join(outDir, file), mergeCharacter(readFileSync(join(outDir, file))));
  const provenance = characterProvenance(spec);
  const targetsPath = join(ROOT, 'targets', 'ghost-ledger-characters.json');
  const locomotion = existsSync(targetsPath) ? JSON.parse(readFileSync(targetsPath, 'utf8')).locomotion : null;
  stampCopyright(join(outDir, file), copyrightFor(provenance));
  const bytes = readFileSync(join(outDir, file));
  const g = gltfJson(bytes);
  // Same file shape as the props' physics sidecar: one upright capsule on the root bone.
  const cap = spec.collider ? { radius: spec.collider.radius * scale, height: spec.collider.height * scale } : { radius: 0.25 * scale, height: rig.height };
  writeFileSync(join(outDir, `${id}.physics.json`), JSON.stringify({
    id, units: 'metres', vocabulary: 'OMI_physics_shape',
    shapes: [{ node: 'root', shape: 'capsule', radius: r5(cap.radius), height: r5(cap.height), translation: [0, r5(cap.height / 2), 0], rotation: [0, 0, 0, 1] }],
  }, null, 1) + '\n');
  // A base body's count is known only after Blender decimates it.
  const triangles = g.meshes[0].primitives.reduce((n, p) => n + g.accessors[p.indices].count / 3, 0);
  if (triangles > spec.budget.triangles) throw new Error(`${id}: ${triangles} triangles over budget ${spec.budget.triangles}`);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of g.meshes[0].primitives) {
    const a = g.accessors[p.attributes.POSITION];
    for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], a.min[k]); max[k] = Math.max(max[k], a.max[k]); }
  }
  return {
    id,
    ...(spec.label ? { label: spec.label } : {}),
    file,
    node: `${nodeName(id)}_mesh`,
    kind: 'character',
    rig: rig.name,
    animations: `anim/${rig.name}.glb`,
    clips: spec.clips,
    bones: rig.bones.map((b) => b.name),
    footprint: Object.fromEntries(Object.entries(spec.footprint).map(([k, v]) => [k, r5(v * scale)])),
    bounds: { min: min.map(r5), max: max.map(r5) },
    triangles,
    ...(locomotion ? { locomotion } : {}),
    ...(sockets.some((s) => s.name === 'gaze') ? { gaze: 'gaze' } : {}),
    sockets: sockets.map((s) => ({
      name: s.name, node: `socket_${s.name}`, bone: s.bone, translation: s.at.map((v) => r5(v * scale)), rotation: s.rotation,
      ...(s.note ? { note: s.note } : {}),
    })),
    palette: spec.palette,
    materials: g.materials.map((m) => m.name),
    slots: job.materials.map((m) => m.slot),
    primitives: g.meshes[0].primitives.length,
    tags: spec.tags ?? [],
    provenance,
    backend: 'blender',
    ...hashes(bytes),
  };
}

// Exit codes, as engine/cli.mjs: 0 built; 1 refused (spec, clip, budget or Blender failure); 2 usage.
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  // --no-library keeps out/anim as it is, so a character pass does not pin clips someone else is editing.
  const noLibrary = args.includes('--no-library');
  const wanted = args.filter((a) => a !== '--no-library');
  const unknown = wanted.filter((id) => id.startsWith('-') || !listCharacters().includes(id));
  if (unknown.length) {
    console.error(`unknown character or flag: ${unknown.join(', ')}; have: ${listCharacters().join(', ')}`);
    process.exit(2);
  }
  const ids = wanted.length ? wanted : listCharacters();
  try {
    main(ids, { noLibrary });
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

function main(ids, { noLibrary = false } = {}) {
  const rigs = noLibrary ? [] : [...new Set(ids.map((id) => loadCharacter(id).rig))].sort();
  const libs = new Map();
  for (const rig of rigs) {
    const t0 = Date.now();
    const e = buildLibrary(rig);
    libs.set(rig, e);
    console.log(`anim/${rig.padEnd(12)} ${e.clips.length} clips  ${e.bones.length} bones  ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
  const built = new Map();
  for (const id of ids) {
    const t0 = Date.now();
    const e = buildCharacter(id);
    built.set(id, e);
    console.log(`${id.padEnd(17)} ${String(e.triangles).padStart(5)} tris  ${e.bones.length} bones  ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
  // Re-read just before writing: the prop CLI may have rewritten `assets` meanwhile.
  const manifestPath = join(ROOT, 'out', 'manifest.json');
  if (!existsSync(manifestPath)) throw new Error('out/manifest.json missing: run node engine/cli.mjs first');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const known = new Set(listCharacters());
  const chars = new Map((manifest.characters ?? []).map((e) => [e.id, e]));
  for (const [id, e] of built) chars.set(id, e);
  manifest.characters = [...chars.values()].filter((e) => known.has(e.id)).sort((a, b) => (a.id < b.id ? -1 : 1));
  // Keyed by file: a rig has its main library and may have an imported one (tools/retarget-library.mjs).
  // Libraries of a retired rig (humanoid-v1) leave the manifest once no character uses that rig.
  const live = new Set(manifest.characters.map((c) => c.rig));
  const all = new Map((manifest.animationLibraries ?? []).filter((e) => live.has(e.rig)).map((e) => [e.file, e]));
  for (const e of libs.values()) all.set(e.file, e);
  manifest.animationLibraries = [...all.values()].sort((a, b) => (a.file < b.file ? -1 : 1));
  checkAgainst('manifest', manifest, 'out/manifest.json');
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  writeCredits(manifestPath);
  console.log(`manifest: ${manifest.characters.length} characters, ${manifest.animationLibraries.length} animation libraries`);
}
