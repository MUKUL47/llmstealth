// forge.lock.json pins what the forge ships and what it was built from:
//   files    sha256 of every shipped file in out/: glbs, manifests, physics sidecars, CREDITS.md
//   inputs   sha256 of every file a build reads: specs, palettes, styles, characters, bases and their source
//            meshes, rigs, clips (own and imported), retarget jobs and their source takes, schemas, targets,
//            and the code that turns them into bytes (engine, Blender backend, retarget and library tools)
//   actions  per output, one key over its inputs' hashes (Bazel-style action key), so drift names the
//            outputs a changed input feeds
// Update it only on purpose: node engine/cli.mjs --accept  (or npm run lock).
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { join, dirname, relative } from 'node:path';
import { FORGE_VERSION } from './gltf.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
export const LOCK_PATH = join(ROOT, 'forge.lock.json');

const readJson = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null);
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const listDir = (dir, ext = '.json') => (existsSync(join(ROOT, dir))
  ? readdirSync(join(ROOT, dir)).filter((f) => f.endsWith(ext) && statSync(join(ROOT, dir, f)).isFile()).sort().map((f) => `${dir}/${f}`)
  : []);
const isRetired = (rel) => 'retired' in (readJson(join(ROOT, rel)) ?? {});

// Files the manifests ship, relative to out/. Stale files nobody lists (retired variants) are not pinned.
export function shippedFiles(out = join(ROOT, 'out')) {
  const m = readJson(join(out, 'manifest.json'));
  const v = readJson(join(out, 'vfx-manifest.json'));
  const sc = readJson(join(out, 'scenes', 'scenes.json'));
  const sidecars = [...(m?.assets ?? []), ...(m?.characters ?? [])].map((e) => `${e.id}.physics.json`);
  return [...new Set([
    ...(m ? ['manifest.json'] : []),
    ...(v ? ['vfx-manifest.json'] : []),
    ...(existsSync(join(out, 'CREDITS.md')) ? ['CREDITS.md'] : []),
    ...(m?.assets ?? []).map((e) => e.file),
    ...(m?.characters ?? []).map((e) => e.file),
    ...(m?.animationLibraries ?? []).map((e) => e.file),
    ...(v?.effects ?? []).map((e) => e.file),
    ...sidecars.filter((f) => existsSync(join(out, f))),
    ...(sc ? ['scenes/scenes.json', ...(sc.scenes ?? []).flatMap((e) => [e.file, ...(e.set ? [e.set.file] : [])])] : []),
  ])].sort();
}

export function currentHashes(out = join(ROOT, 'out')) {
  return Object.fromEntries(shippedFiles(out).filter((f) => existsSync(join(out, f))).map((f) => [f, sha(join(out, f))]));
}

// A glTF source names its buffers by uri; the .bin beside it is as much a source as the .gltf.
function withBuffers(rel) {
  if (!rel.endsWith('.gltf') || !existsSync(join(ROOT, rel))) return [rel];
  const g = readJson(join(ROOT, rel));
  return [rel, ...(g.buffers ?? []).filter((b) => b.uri && !b.uri.startsWith('data:'))
    .map((b) => relative(ROOT, join(ROOT, dirname(rel), decodeURIComponent(b.uri))))];
}

// Which inputs feed which outputs. Code shared by every output of a kind is listed once per kind.
export function buildGraph() {
  const code = (...files) => files.filter((f) => existsSync(join(ROOT, f)));
  const engineCode = listDir('engine', '.mjs').filter((f) => !/character|skeleton|vfx|lock|cli|scene/.test(f));
  const schemas = listDir('schema');
  const m = readJson(join(ROOT, 'out', 'manifest.json')) ?? {};
  const v = readJson(join(ROOT, 'out', 'vfx-manifest.json')) ?? {};
  const actions = {};

  for (const e of m.assets ?? []) {
    const spec = readJson(join(ROOT, 'specs', `${e.id}.json`)) ?? {};
    const deps = [`specs/${e.id}.json`, `palettes/${spec.palette ?? e.palette}.json`, `styles/${spec.style ?? 'lowpoly-flat'}.json`,
      ...engineCode, 'engine/cli.mjs', 'validate/gltf-validate.mjs', ...schemas];
    actions[e.file] = deps;
    actions[`${e.id}.physics.json`] = deps;
  }
  const charCode = code('engine/character.mjs', 'engine/skeleton.mjs', 'engine/provenance.mjs', 'backends/blender/cli.mjs', 'backends/blender/build_character.py');
  for (const e of m.characters ?? []) {
    const spec = readJson(join(ROOT, 'characters', `${e.id}.json`)) ?? {};
    const baseName = typeof spec.base === 'string' ? spec.base : spec.base?.name;
    const base = baseName ? readJson(join(ROOT, 'bases', `${baseName}.json`)) : null;
    const deps = [`characters/${e.id}.json`, `rigs/${e.rig}.json`, `palettes/${e.palette}.json`, ...charCode, ...engineCode, ...schemas,
      ...(base ? [`bases/${baseName}.json`, ...withBuffers(base.source),
        ...(spec.base.extras ?? []).map((x) => base.extras?.[x.name]?.source).filter(Boolean).flatMap(withBuffers)] : [])];
    actions[e.file] = deps;
    actions[`${e.id}.physics.json`] = deps;
  }
  const jobs = readJson(join(ROOT, 'tools', 'retarget-jobs.json'))?.clips ?? [];
  const importedSources = [...new Set(jobs.map((j) => j.file))].flatMap(withBuffers);
  for (const l of m.animationLibraries ?? []) {
    actions[l.file] = l.imported
      ? [...listDir('clips-imported'), `rigs/${l.rig}.json`, ...charCode, ...schemas, ...importedSources,
        ...code('tools/retarget-jobs.json', 'tools/retarget.py', 'tools/retarget-clean.mjs', 'tools/retarget-library.mjs')]
      : [...listDir('clips'), `rigs/${l.rig}.json`, ...charCode, ...schemas];
  }
  const vfxCode = code('engine/vfx.mjs', 'engine/vfx-cli.mjs', 'engine/math.mjs', 'engine/gltf.mjs', 'validate/gltf-validate.mjs');
  for (const e of v.effects ?? []) actions[e.file] = [`vfx/${e.id}.json`, ...vfxCode, 'schema/vfx.schema.json', 'schema/vfx-manifest.schema.json'];

  // Scenes read built outputs too (out/*.glb): each entry lists every file it read, so a rebuilt prop or clip
  // library makes the scene stale. Scene entries are kept out of the manifest summary below.
  const sc = readJson(join(ROOT, 'out', 'scenes', 'scenes.json'));
  const sceneActions = {};
  for (const e of sc?.scenes ?? []) { sceneActions[e.file] = Object.keys(e.inputs ?? {}); if (e.set) sceneActions[e.set.file] = sceneActions[e.file]; }
  if (sc) sceneActions['scenes/scenes.json'] = [...new Set(Object.values(sceneActions).flat())];

  // Manifests and credits summarise everything above, plus the targets they are checked against.
  const all = [...new Set(Object.values(actions).flat())];
  const summary = [...all, ...listDir('targets'), ...code('engine/provenance.mjs', 'tools/make-targets.mjs')];
  actions['manifest.json'] = summary;
  actions['CREDITS.md'] = summary;
  if (v.effects) actions['vfx-manifest.json'] = (v.effects ?? []).flatMap((e) => actions[e.file]);
  // Retired spec stubs are pinned too: un-retiring one is a change.
  for (const f of listDir('specs')) if (isRetired(f)) actions['manifest.json'].push(f);
  Object.assign(actions, sceneActions);
  for (const k of Object.keys(actions)) actions[k] = [...new Set(actions[k])].sort();
  return actions;
}

export function inputHashes(graph = buildGraph()) {
  const files = [...new Set(Object.values(graph).flat())].sort();
  return Object.fromEntries(files.map((f) => [f, existsSync(join(ROOT, f)) ? sha(join(ROOT, f)) : null]));
}

const actionKey = (deps, inputs) => createHash('sha256').update(deps.map((d) => `${d}\0${inputs[d]}\n`).join('')).digest('hex');

// Blender is a snap that refreshes on its own, so its version is recorded next to the hashes it produced.
export function blenderVersion() {
  const r = spawnSync(process.env.FORGE_BLENDER ?? 'blender', ['--version'], { encoding: 'utf8', timeout: 60000 });
  return r.status === 0 ? (r.stdout.match(/Blender (\S+)/)?.[1] ?? null) : null;
}

export function readLock() {
  return readJson(LOCK_PATH);
}

export function writeLock({ blender } = {}) {
  const prev = readLock();
  const graph = buildGraph();
  const inputs = inputHashes(graph);
  const files = currentHashes();
  const lock = {
    lockVersion: 2,
    note: 'Pinned output hashes, input hashes and per-output action keys. Regenerate on purpose with: node engine/cli.mjs --accept',
    tools: {
      forge: FORGE_VERSION,
      node: process.version,
      blender: blender ?? blenderVersion() ?? prev?.tools?.blender ?? null,
    },
    files,
    inputs,
    actions: Object.fromEntries(Object.keys(files).filter((f) => graph[f]).map((f) => [f, actionKey(graph[f], inputs)])),
  };
  writeFileSync(LOCK_PATH, JSON.stringify(lock, null, 2) + '\n');
  return lock;
}

// Returns readable differences between the tree and the lock; empty when they agree.
export function lockDrift() {
  const lock = readLock();
  if (!lock) return ['forge.lock.json missing: run node engine/cli.mjs --accept'];
  if (lock.lockVersion !== 2) return [`forge.lock.json is version ${lock.lockVersion}; run node engine/cli.mjs --accept`];
  const now = currentHashes();
  const drift = [];
  for (const [f, h] of Object.entries(now)) {
    if (!(f in lock.files)) drift.push(`${f}: new, not in the lock`);
    else if (lock.files[f] !== h) drift.push(`${f}: bytes changed since the lock`);
  }
  for (const f of Object.keys(lock.files)) if (!(f in now)) drift.push(`${f}: in the lock but no longer shipped`);
  const graph = buildGraph();
  const inputs = inputHashes(graph);
  const feeds = new Map();
  for (const [out, deps] of Object.entries(graph)) for (const d of deps) feeds.set(d, [...(feeds.get(d) ?? []), out]);
  for (const [f, h] of Object.entries(inputs)) {
    if (lock.inputs?.[f] === h) continue;
    const what = !(f in (lock.inputs ?? {})) ? 'new input, not in the lock' : h === null ? 'input missing' : 'input changed since the lock';
    const outs = feeds.get(f) ?? [];
    drift.push(`${f}: ${what}; rebuild ${outs.length > 4 ? `${outs.slice(0, 4).join(', ')} and ${outs.length - 4} more` : outs.join(', ')}`);
  }
  for (const f of Object.keys(lock.inputs ?? {})) if (!(f in inputs)) drift.push(`${f}: input in the lock is no longer read by any build`);
  if (lock.tools?.forge !== FORGE_VERSION) drift.push(`engine version ${FORGE_VERSION}, lock was made with ${lock.tools?.forge}`);
  return drift;
}
