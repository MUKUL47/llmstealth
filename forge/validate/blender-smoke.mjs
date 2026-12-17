#!/usr/bin/env node
// Imports every shipped .glb into Blender headless (one process, CPU only) and checks triangle counts,
// node and material names, sockets (bone sockets too) and clips against the manifests. Both animation
// libraries are evaluated at 3 frames per action and compared with the forge's own FK, once from the rest
// pose and once played back to back, so a pose that leaks from one clip into the next shows.
// Read only: it reports Blender's version against the lock and never writes the lock (npm run lock does).
// Not part of npm test: it starts Blender.
//   node validate/blender-smoke.mjs [files...]       FORGE_BLENDER overrides the binary.
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readLock } from '../engine/lock.mjs';
import { loadRig, forward } from '../engine/skeleton.mjs';
import { clipPose, fingerFill } from '../engine/character.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const OUT = join(ROOT, 'out');
const json = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null);

function glbJson(file) {
  const b = readFileSync(join(OUT, file));
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
}

// Forge FK at three frames of each clip: what Blender's evaluation of the action must reproduce.
function fkSamples(lib) {
  const rig = loadRig(ROOT, lib.rig);
  const out = {};
  for (const c of lib.clips) {
    const name = lib.imported ? c.name.replace(/^imp_/, '') : c.name;
    const clip = json(join(ROOT, lib.imported ? 'clips-imported' : 'clips', `${name}.json`));
    const last = clip.loop ? clip.frames : clip.frames - 1;
    // Finger joints are keyed from the clip's hand pose when the library is built (rig v2), not from the clip file.
    // An overlay keys only its mask, so the other hand's fingers stay at rest in Blender.
    const fingers = Object.fromEntries(Object.entries(fingerFill(rig, clip)).filter(([b]) => clip.layer !== 'overlay' || clip.mask?.includes(b)).map(([b, r]) => [b, { r }]));
    out[c.name] = {
      layer: clip.layer,
      samples: [0, Math.floor(last / 2), last].map((frame) => ({
        frame,
        bones: Object.fromEntries(Object.entries(forward(rig, { ...fingers, ...clipPose(clip, frame) })).map(([b, w]) => [b, w.p])),
      })),
    };
  }
  return out;
}

const m = json(join(OUT, 'manifest.json')) ?? {};
const v = json(join(OUT, 'vfx-manifest.json')) ?? {};
const wanted = new Set(process.argv.slice(2));
const rigHeads = (name) => Object.fromEntries(loadRig(ROOT, name).bones.map((b) => [b.name, b.head]));
const entries = [...(m.assets ?? []), ...(m.characters ?? []), ...(m.animationLibraries ?? []), ...(v.effects ?? [])]
  .filter((e) => !wanted.size || wanted.has(e.file) || wanted.has(e.id))
  .map((e) => {
    const g = glbJson(e.file);
    const isLib = Array.isArray(e.clips) && e.clips[0]?.frames !== undefined;
    const heads = e.rig ? rigHeads(e.rig) : null;
    return {
      file: e.file,
      triangles: isLib ? null : (e.triangles ?? null),
      // Joints arrive as bones, other nodes as objects; skinned-mesh and armature nodes may be renamed by design.
      nodeNames: (g.nodes ?? []).filter((n) => n.name && n.skin === undefined).map((n) => n.name),
      meshNodes: (g.nodes ?? []).filter((n) => n.mesh !== undefined).map((n) => n.name),
      // Baked shading must arrive as a colour attribute on every mesh whose primitives carry COLOR_0.
      colorMeshes: (g.nodes ?? []).filter((n) => n.mesh !== undefined && g.meshes[n.mesh].primitives.some((p) => p.attributes.COLOR_0 !== undefined)).map((n) => n.name),
      materials: (g.materials ?? []).map((x) => x.name),
      // A bone socket's rest world position is its joint's head plus its offset (rest rotations are identity).
      sockets: (e.sockets ?? []).map((s) => (s.bone ? { ...s, world: s.translation.map((x, k) => x + heads[s.bone][k]) } : s)),
      animations: (g.animations ?? []).map((a) => a.name),
      ...(isLib ? { fk: fkSamples(e) } : {}),
    };
  });

const dir = mkdtempSync(join(tmpdir(), 'forge-smoke-'));
try {
  const jobPath = join(dir, 'job.json');
  writeFileSync(jobPath, JSON.stringify({ out: OUT, entries }));
  const script = new URL('./blender_smoke.py', import.meta.url).pathname;
  const r = spawnSync(process.env.FORGE_BLENDER ?? 'blender', ['-b', '--factory-startup', '--python-exit-code', '1', '--python', script, '--', jobPath], { encoding: 'utf8', maxBuffer: 256 << 20 });
  const line = (r.stdout ?? '').split('\n').find((l) => l.startsWith('FORGE_SMOKE '));
  if (!line) {
    console.error(`blender failed (status ${r.status}):\n${((r.stdout ?? '') + (r.stderr ?? '') + (r.error?.message ?? '')).split('\n').slice(-30).join('\n')}`);
    process.exit(2);
  }
  const report = JSON.parse(line.slice('FORGE_SMOKE '.length));
  let bad = 0;
  for (const x of report.results) {
    if (x.note) console.log(`${x.file}: ${x.note}`);
    if (!x.issues.length) continue;
    bad++;
    console.log(`${x.file}:\n  ${x.issues.join('\n  ')}`);
  }
  const version = report.blender.split(' ')[0];
  const locked = readLock()?.tools?.blender;
  if (locked && locked !== version) console.log(`note: Blender ${version} ran this; the lock was made with ${locked}. Rebuild the Blender outputs and run npm run lock if bytes moved.`);
  console.log(`blender ${report.blender}: ${report.results.length} files imported, ${bad} with issues`);
  process.exit(bad ? 1 : 0);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
