#!/usr/bin/env node
// Builds out/anim/<rig>.imported.glb from clips-imported/*.json through the Blender backend and lists it under
// `animationLibraries` with `imported: true`, so it is pinned, tested and credited like the main library.
// Animation names get an `imp_` prefix to stay apart from clips/.
// Usage: node tools/retarget-library.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { checkAgainst } from '../engine/build.mjs';
import { loadCheckedRig, clipPose, keysTranslation, fingerFill } from '../engine/character.mjs';
import { runBlender, canonicalize, libraryEntry } from '../backends/blender/cli.mjs';
import { writeCredits } from '../engine/provenance.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const DIR = join(ROOT, 'clips-imported');
const round6 = (v) => { const r = Math.round(v * 1e6) / 1e6; return r === 0 ? 0 : r; };
const rig = loadCheckedRig('humanoid-v2');
// index.json lists the clips the current jobs produce, so stale files from earlier runs stay out.
const listed = JSON.parse(readFileSync(join(DIR, 'index.json'), 'utf8')).clips.filter((c) => !c.excluded && c.name !== 'torch_idle').map((c) => c.name);
const clips = listed.map((n) => JSON.parse(readFileSync(join(DIR, `${n}.json`), 'utf8'))).filter((c) => c.rig === rig.name);

const jobClips = clips.map((clip) => {
  const tracks = {};
  for (const b of rig.bones) tracks[b.name] = { r: [], ...(keysTranslation(clip, b.name) ? { t: [] } : {}) };
  const fingers = fingerFill(rig, clip);
  for (let f = 0; f <= clip.frames; f++) {
    // A one-shot holds its last pose for the extra key the library format stores.
    const pose = clipPose(clip, clip.loop ? f : Math.min(f, clip.frames - 1));
    for (const b of rig.bones) {
      tracks[b.name].r.push((pose[b.name]?.r ?? fingers[b.name] ?? [0, 0, 0, 1]).map(round6));
      tracks[b.name].t?.push((pose[b.name]?.t ?? [0, 0, 0]).map(round6));
    }
  }
  return {
    name: `imp_${clip.name}`, frames: clip.frames, tracks,
    extras: { loop: clip.loop, fps: clip.fps, frames: clip.frames, layer: clip.layer, ...(clip.hands ? { hands: clip.hands } : {}), speed: clip.rootMotion.speed, rootMotion: clip.rootMotion.mode, ...(clip.rootMotion.delta ? { delta: clip.rootMotion.delta } : {}), direction: clip.rootMotion.direction, ...(clip.prop ? { prop: clip.prop } : {}), imported: true },
  };
});

const job = {
  name: `${rig.name}_imported`, fps: 30,
  extras: { rig: rig.name, kind: 'animation-library', humanoid: rig.humanoid, imported: true },
  bones: rig.bones.map((b) => ({ name: b.name, parent: b.parent, head: b.head })),
  materials: [], pieces: [], sockets: [], clips: jobClips,
};
mkdirSync(join(ROOT, 'out', 'anim'), { recursive: true });
const file = `anim/${rig.name}.imported.glb`;
const out = join(ROOT, 'out', file);
runBlender(job, out);
canonicalize(out);
const entry = libraryEntry({ rig, clips, file, imported: true, names: (c) => `imp_${c.name}` });
const manifestPath = join(ROOT, 'out', 'manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
// Libraries of a retired rig (humanoid-v1) leave the manifest when no character uses that rig any more.
const live = new Set((manifest.characters ?? []).map((c) => c.rig));
const all = new Map((manifest.animationLibraries ?? []).filter((e) => live.has(e.rig)).map((e) => [e.file, e]));
all.set(file, entry);
manifest.animationLibraries = [...all.values()].sort((a, b) => (a.file < b.file ? -1 : 1));
checkAgainst('manifest', manifest, 'out/manifest.json');
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
writeCredits(manifestPath);
console.log(`wrote ${out} (${jobClips.length} clips) and its manifest entry`);
