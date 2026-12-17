#!/usr/bin/env node
// Copies the asset forge's out/ (manifest.json and .glb models) into the web app's static assets, so the game never
// reads the forge repo at run time. Checks each model's sha256 against the manifest and reports how the mapping in
// apps/web/src/iso/forge-map.json lines up with what the forge has.
//
//   node game/tools/forge-sync.mjs [--forge <forge dir>]   (or FORGE_DIR=...)
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const game = resolve(here, "..");
const argi = process.argv.indexOf("--forge");
const forge = resolve(argi > 0 ? process.argv[argi + 1] : process.env.FORGE_DIR ?? join(game, "..", "forge"));
const src = join(forge, "out");
const dest = join(game, "apps", "web", "public", "forge");
const mapFile = join(game, "apps", "web", "src", "iso", "forge-map.json");

if (!existsSync(join(src, "manifest.json"))) {
  console.error(`forge-sync: no manifest at ${src}; build the forge first (node engine/cli.mjs).`);
  process.exit(1);
}
const manifest = JSON.parse(readFileSync(join(src, "manifest.json"), "utf8"));
mkdirSync(dest, { recursive: true });

let bad = 0;
const copied = [];
for (const a of manifest.assets) {
  const from = join(src, a.file);
  if (!existsSync(from)) {
    console.error(`  missing  ${a.file}`);
    bad++;
    continue;
  }
  const sha = createHash("sha256").update(readFileSync(from)).digest("hex");
  if (a.sha256 && sha !== a.sha256) {
    console.error(`  sha256 mismatch  ${a.file} (rebuild the forge)`);
    bad++;
    continue;
  }
  copyFileSync(from, join(dest, a.file));
  copied.push(a);
}
// Static sets the game maps to a level (forge-map.json `sets`), checked against scenes.json like the models.
const sets = JSON.parse(readFileSync(mapFile, "utf8")).sets ?? {};
const scenesFile = join(src, "scenes", "scenes.json");
const sceneIndex = existsSync(scenesFile) ? JSON.parse(readFileSync(scenesFile, "utf8")).scenes ?? [] : [];
for (const [level, file] of Object.entries(sets)) {
  const from = join(src, file);
  if (!existsSync(from)) {
    console.error(`  missing set  ${file} (for ${level})`);
    bad++;
    continue;
  }
  const want = sceneIndex.find((s) => s.set?.file === file)?.set?.sha256;
  const sha = createHash("sha256").update(readFileSync(from)).digest("hex");
  if (want && sha !== want) {
    console.error(`  sha256 mismatch  ${file} (rebuild the forge)`);
    bad++;
    continue;
  }
  mkdirSync(dirname(join(dest, file)), { recursive: true });
  copyFileSync(from, join(dest, file));
  console.log(`  set ${level.padEnd(8)} ${file}`);
}
// Stealth VFX for the iso stealth view (forge-map.json `vfx`); the forge manifest has no sha256 for these yet.
const vfx = JSON.parse(readFileSync(mapFile, "utf8")).vfx ?? [];
mkdirSync(join(dest, "vfx"), { recursive: true });
for (const id of vfx) {
  const from = join(src, "vfx", `${id}.glb`);
  if (!existsSync(from)) {
    console.error(`  missing vfx  vfx/${id}.glb`);
    bad++;
    continue;
  }
  copyFileSync(from, join(dest, "vfx", `${id}.glb`));
}
console.log(`  ${vfx.length} stealth vfx`);
// Characters and their rigs' animation libraries, for the skinned figures the animation driver plays.
const chars = [];
const libs = [];
for (const [list, out] of [[manifest.characters ?? [], chars], [manifest.animationLibraries ?? [], libs]]) {
  for (const a of list) {
    const from = join(src, a.file);
    if (!existsSync(from)) {
      console.error(`  missing  ${a.file}`);
      bad++;
      continue;
    }
    const sha = createHash("sha256").update(readFileSync(from)).digest("hex");
    if (a.sha256 && sha !== a.sha256) {
      console.error(`  sha256 mismatch  ${a.file} (rebuild the forge)`);
      bad++;
      continue;
    }
    mkdirSync(dirname(join(dest, a.file)), { recursive: true });
    copyFileSync(from, join(dest, a.file));
    out.push(a);
  }
}
console.log(`  ${chars.length} characters, ${libs.length} animation libraries`);
// The copied manifest lists only what was copied, so the game never asks for a file that is not there.
writeFileSync(join(dest, "manifest.json"), JSON.stringify({ ...manifest, assets: copied, characters: chars, animationLibraries: libs }, null, 2) + "\n");

const known = new Set([...manifest.assets, ...(manifest.characters ?? [])].map((a) => a.file));
const stale = readdirSync(dest).filter((f) => f.endsWith(".glb") && !known.has(f));

const map = JSON.parse(readFileSync(mapFile, "utf8"));
const have = new Set(copied.map((a) => a.id));
const mapped = new Set();
const missing = [];
for (const [game, e] of Object.entries(map.assets)) {
  mapped.add(e.forge);
  if (!have.has(e.forge)) missing.push(`${game} -> ${e.forge}`);
}
const unmapped = copied.map((a) => a.id).filter((id) => !mapped.has(id));

console.log(`forge-sync: ${copied.length} models to ${dest}`);
for (const a of copied) console.log(`  ${a.id.padEnd(24)} ${String(a.triangles).padStart(6)} tris`);
if (missing.length) console.log(`mapped but not in the forge yet (box look stays): ${missing.join(", ")}`);
if (unmapped.length) console.log(`in the forge but not mapped to a game asset: ${unmapped.join(", ")}`);
if (stale.length) console.log(`stale files no longer in the forge (safe to delete by hand): ${stale.join(", ")}`);
process.exit(bad ? 1 : 0);
