# Cleanup report, 2026-12-17

Delete script: `team/cleanup/cleanup.sh` (dry run by default, `--apply` deletes, then `cd forge && npm run lock`).
Every file is listed by name in the script; no globs.

## Inventory

| Path | Files | Size | Reason | Evidence |
|---|---|---|---|---|
| `forge/specs/{cabinet.hide.open, door.basic.open, door.vault.open, fuse.box.cut, gate.chain.open, light.switch.off, locker.hide.open, shutter.roll.open, van.doors.open}.json` | 9 | <1 KB | Retired stubs: each holds only `"retired": "Superseded by the base asset's pivot nodes and states table. Delete this file."` | `grep -rl <id>` over forge, game, hub, team, prototype, docs, content hits only `forge.lock.json`. `engine/cli.mjs`, `validate/forge.test.mjs` and `gltf-validate.mjs` already skip retired specs. `engine/lock.mjs:108` pins retired stubs, so relock after deleting. |
| `forge/out/<same ids>.glb` | 9 | 155 KB | Outputs of the retired specs. | Node check against `engine/lock.mjs shippedFiles()`: these and the two v1 libraries are the only `out/` files no manifest ships. |
| `forge/out/anim/humanoid-v1.glb`, `humanoid-v1.imported.glb` | 2 | 1.26 MB | Retired rig's animation libraries. | `out/manifest.json` `animationLibraries` lists only `humanoid-v2`; all 4 characters are `rig: humanoid-v2`; 0 hits in `forge.lock.json`. The only reader, `tools/readability/room.html`, now takes the library from the manifest (edit below). |
| `forge/scenes/lighting/night.json` (+ empty `scenes/lighting/`) | 1 | <1 KB | Retired stub, merged into `lights/night.json` in art round 3. | Only reader was `validate/night.test.mjs:27`, now changed to accept the file being gone. Not in the lock. |
| `forge/previews/_r2_*.png`, `_r3_*` (without `_r3_scene_before`, `_r3c_*`), `_r3_{before,after}_stats.json`, `_before_polish_*`, `_player_head_*`, `_wip_*`, `_readability_before_*`, 4 unreferenced `_readability_*` stills, `_scene_records-vault-full*` | 51 | 12.2 MB | One-off before/after shots from critic rounds 2 and 3, plus old stills. | Each name greps to 0 hits in forge, team, docs, hub json, DESIGN.md, migration and game/tools. 21 are byte-identical (md5) to copies in `hub/looks/`. `_readability_*` and `_scene_*` are rebuilt by `npm run readability` and `npm run preview:scenes`. The directory is gitignored. Kept: everything referenced, every `_r4_*` (round 4 is running) and `_walk_*` and `_loco_before` (locomotion agent). |
| `hub/live/forge/**/*.glb`, `**/*.glb.json` | 202 | 66.2 MB | The hub copy's old formats. | All 108 `file` entries in the hub `manifest.json`, `vfx-manifest.json` and `scenes/scenes.json` end in `.gltf`. The artifact serves 0 `.glb.json` under `live/forge/out` (it has 108 gltf, 90 physics, 3 json and 1 md). The export tools write `.gltf` unless given `--wrap`. Includes the hub copies of humanoid-v1. |
| `hub/looks/{art-map-moved-glow0.2, art-map-start-glow0.2, art-preview-glow-0.5, art-preview-glow-1.0, demo-c02-default, demo-c03-guard, feel-guard-cone, feel-overview}.png` | 8 | 2.8 MB | Not in `looks.json`. | `grep -rF` over all of `hub/` (looks/ excluded) gives 0 hits. `index.html` renders looks only from `looks.json`, and `tracks.json` names other files. |
| `game/packages/headless/test/zz-clockdbg.test.ts` | 1 | 2 KB | Debug probe ("scratch, safe to delete"). | It uses `it(` and **not** `it.skip`, so a 120 s probe runs on every full test run. `team/inbox/tech.md:18` says it is safe to delete. |
| `game/packages/headless/test/zz-dbg.test.ts`, `game/packages/npc/test/zz-dbg.test.ts` | 2 | <1 KB | Empty `it.skip` stubs whose own comment says "delete this file". | File contents. |
| `playtest/dbg.cjs` | 1 | <1 KB | One-off probe of layer 0 (2026-12-14). It hard-codes `~/mukul/narascreen/.../playwright-core`. | 0 references. |
| Empty dirs: `game/apps/editor/{scripts,shots}`, `packs/art3d/assets/sculta`, `packs/art3d/props/{previews,src,shots}` (then `props`) | 0 | 0 | Empty. | `find -type d -empty`. Nothing in the editor or in packs names them. `prototype/style-3d/assets/chars` is also empty but is kept, because `style-3d/index.html` reads it. |

**Total reclaimable: 82.6 MB.** That is 66.2 MB in hub glb, 12.2 MB in previews, 2.8 MB in hub looks, 1.4 MB in forge out, and under 0.1 MB in specs and scratch.

Checked and found **not** dead:
- `forge/clips-imported/cand_*` and `raw/cand_*` no longer exist.
- `hub/live/forge/**/*.physics.json` is read by `viewer/walk-mode.js`.
- The artifact's `live/demo/play/forge/*.glb.json` is read by `game/apps/web/src/iso/forge.ts:131`.
- `forge/critique/shots-*` (242 MB, gitignored) is evidence that the round reports cite.
- `forge/sources` (259 MB, gitignored) holds pinned third-party downloads.
- `forge/kits/*/humanoid-v1*` and `rigs/humanoid-v1.json` were not touched (rigs are owned by the locomotion agent).

`git status --porcelain` shows no untracked files, so nothing large is waiting to be picked up.

## Tidy edits made (no deletes)

- `forge/tools/readability/room.html`: the animation library now comes from `manifest.animationLibraries` for the characters' rig. It was hard-coded to `anim/humanoid-v1*.glb`, so it played v1 clips on v2 characters.
- `forge/tools/export-hub{,-characters,-scenes,-vfx}.mjs`: the default hub dir changed from `/home/mukul/mukul/llm-stealth/hub/live/forge` to `<forge>/../hub/live/forge`.
- `forge/validate/map-to-scene.test.mjs` and `cut-look.test.mjs`: the default game maps dir is now `<forge>/../game/tools/maps`. Before this, an absolute path skipped these tests in any other checkout. Both pass (8/8).
- `forge/validate/night.test.mjs`: accepts `scenes/lighting/night.json` being deleted. The test passes.
- `forge/README.md` (lines 150, 193 and 422): the hub export is now described as embedded `.gltf` (`--wrap` gives the old `.glb.json`).
- `team/research/iso-occlusion.md:182`: `~/mukul/asset-forge/...` changed to `forge/...`.

Every other "asset-forge" mention is the product name (schema `$id`, glTF generator, titles, package name) and was kept. The historical critique reports were also kept.

## For the owner or the writers (not changed)

- `game/apps/web/src/demo.ts:120` has `cat.unlockAll = true`, which opens every mission. This is the owner's decision.
- `forge/DECISIONS.md:8,34` still says the hub uses `.glb.json` wrappers. It is writer-owned.
- `hub/index.html` says "the separate asset-forge tool". It is writer-owned.
- `game/apps/web/public/forge` is a `forge-sync` copy, but it is tracked, and no build script runs `forge-sync`. Ignoring it would break a fresh-clone build, so no `.gitignore` line was added.
- `.impeccable/hook.cache.json` (a design-hook cache) appears to be tracked. Ignoring it needs `git rm --cached`.
- `forge/.gitignore` already covers `out/`, `previews/`, `sources/`, `critique/shots*/` and `_jobs`. Nothing is missing.
- `forge/critique/shots-{art4,art4-fixes}/_jobs/run.mjs` and `shots-anim{3,4}/*.mjs` hard-code `/home/mukul/mukul/asset-forge`. They are gitignored one-off evidence scripts and were left as they are.
- `hub/scene.png` and `hub/walk.png` were made at 22:22 today and nothing references them. They look like the main agent's pending looks, so they are not in the script.
- `game/packages/gameplay-base/test/dbg.test.ts` is a real assertion test with a debug name. Consider renaming it.

## Hub artifact: candidates for removal (511/512 files)

Removing these 8 files frees 8 slots, 2.9 MB in total:
`looks/art-map-moved-glow0.2.png`, `looks/art-map-start-glow0.2.png`, `looks/art-preview-glow-0.5.png`, `looks/art-preview-glow-1.0.png`, `looks/demo-c02-default.png`, `looks/demo-c03-guard.png`, `looks/feel-guard-cone.png`, `looks/feel-overview.png`.

The artifact holds no `.glb`/`.glb.json` under `live/forge/out`. The 5 under `live/demo/play/forge` are live.

Not verified: `content/**`, `game/maps/**`, `game/packages/{audio,content-base}/**` and `game/tools/maps/**` (49 files). Prototype pages probably fetch them, so check them before removing.
