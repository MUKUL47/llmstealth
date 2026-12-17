#!/usr/bin/env node
// Imports every out/scenes/*.glb into Blender headless (one process, CPU only) and checks triangles, node names,
// lights by type, cameras, armatures and the loop animation against out/scenes/scenes.json. Not part of npm test.
//   node validate/scene-smoke.mjs [ids...]        FORGE_BLENDER overrides the binary.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const OUT = join(ROOT, 'out');
const wanted = new Set(process.argv.slice(2));
const list = JSON.parse(readFileSync(join(OUT, 'scenes', 'scenes.json'), 'utf8')).scenes.filter((s) => !wanted.size || wanted.has(s.id));
const entries = list.map((s) => {
  const b = readFileSync(join(OUT, s.file));
  const g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
  const joints = new Set((g.skins ?? []).flatMap((k) => k.joints));
  return {
    file: s.file,
    triangles: s.triangles,
    // Skinned-mesh nodes become armature-parented objects and may be renamed; joints arrive as bones.
    nodeNames: g.nodes.filter((n) => n.skin === undefined && n.camera === undefined && !n.extensions && !joints.has(g.nodes.indexOf(n))).map((n) => n.name),
    meshNodes: g.nodes.filter((n) => n.mesh !== undefined).map((n) => n.name),
    lights: s.lights,
    cameras: s.cameras.length,
    characters: s.characters.length,
    joints: joints.size,
    jointRoots: (g.skins ?? []).map((k) => g.nodes[k.skeleton].name),
    animation: s.animation?.name ?? null,
  };
});
const dir = mkdtempSync(join(tmpdir(), 'forge-scene-smoke-'));
try {
  const jobPath = join(dir, 'job.json');
  writeFileSync(jobPath, JSON.stringify({ out: OUT, entries }));
  const script = new URL('./scene_smoke.py', import.meta.url).pathname;
  const r = spawnSync(process.env.FORGE_BLENDER ?? 'blender', ['-b', '--factory-startup', '--python-exit-code', '1', '--python', script, '--', jobPath], { encoding: 'utf8', maxBuffer: 256 << 20 });
  const line = (r.stdout ?? '').split('\n').find((l) => l.startsWith('FORGE_SCENE_SMOKE '));
  if (!line) {
    console.error(`blender failed (status ${r.status}):\n${((r.stdout ?? '') + (r.stderr ?? '')).split('\n').slice(-30).join('\n')}`);
    process.exit(2);
  }
  const report = JSON.parse(line.slice('FORGE_SCENE_SMOKE '.length));
  let bad = 0;
  for (const x of report.results) {
    console.log(`${x.file}: ${x.note ?? ''}`);
    if (x.issues.length) { bad++; console.log(`  ${x.issues.join('\n  ')}`); }
  }
  console.log(`blender ${report.blender}: ${report.results.length} scenes imported, ${bad} with issues`);
  process.exit(bad ? 1 : 0);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
