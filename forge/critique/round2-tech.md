# asset-forge critique, round 2: tech and engine-agnosticism

Critic: blunt tech critic, 2026-12-17, 19:40-19:55. Scope: everything under `asset-forge/` after the round-1 core, art and animation fixes, plus the CC0 character pipeline, the imported-clip pipeline, the targets, `kits/`, the readability contract and the lockfile.

**In flux while I worked.** The character polish agent edited the following during this review: `characters/{civilian,guard,player}.basic.json` (19:42-19:46), `engine/character.mjs` and the character glbs (rebuilt at 19:47). Findings that touch them are marked **(flux)**. At 19:47 `npm run lock:check` turned red because of that rebuild: three characters had changed since the lock. That is expected mid-edit, so it is not counted as a defect.

Scripts and evidence are in `/tmp/claude-1000/s/849064033906/scratchpad/forge-critic-tech2/`:
- `fork/`: a scratch copy of the forge.
- `breaker1.mjs`: the round-1 bad specs, run again.
- `breaker2.mjs`: bad readability-contract fields.
- `vbreak.mjs`: bad glTF fed to the validator.
- `fk_expect.mjs` and `blender_fk.py`: forge FK compared with Blender's evaluation of every action. Results are in `blender_fk.json`.
- `glbclip.mjs`: glb channel data compared with the clip JSON.
- `det.mjs`: Blender rebuilds, run twice.

## 1. Verdict

**Score: 7/10** (round 1: 6/10).

The props core is now a real pipeline:
- Checks run in the build, and 14 of the 17 round-1 bad specs are refused before anything is written. Each refusal names its part path.
- The pure-Node validator caught 12 of 14 hand-made corrupt files.
- Names are engine-safe.
- Doors have pivots and a state table.
- Collision sidecars exist.
- Blender is held (`snap list`: `classic,held`).
- The animation library is byte-identical across two Blender runs. Blender's own evaluation of all 15 clips matches the forge's FK to **0.000 mm**.
- The Godot BoneMap and the Blender kit are correct in format, and the Blender kit runs (0.00 mm drift).

It is not 8 or higher for these reasons:

1. **The scale is still undecided, and the docs contradict each other.** The manifest says `snap.grid: 1` on every asset. The targets are built at 1.25 m per tile. README:231 and the targets note call 1.25 an "owner decision", while DECISIONS.md says OPEN.
2. **The forge broke its only consumer.** Pivot and cut nodes put the geometry in child nodes. The game's hand-written parser reads only the root mesh, so 30 of 69 assets would lose between 11% and 99% of their triangles on the next `forge-sync`, including 95% of `door.vault`.
3. **The lock pins bytes, not truth.**
   - The manifest-only data is not pinned: `states`, `materialStates`, the sidecars and the imported library.
   - Neither are the inputs to Blender outputs.
   - A tampered state table and a 9 m collider pass every test.
   - A clip edit that never reaches the library passes every test.
4. **Third-party credit stops at `clips/*.json`.** No shipped glb or manifest entry carries a licence or the CMU credit line.
5. **The imported library is unmanaged output.** It is not in the manifest, the lock or the tests, it has unsafe names, and it is still exported to the hub.

## 2. Round-1 re-verification

| id | status | evidence |
|---|---|---|
| T1-1 moving parts | **fixed** | `door.basic` has a `leaf` pivot and `states {closed, open, propped, locked}`. A typo'd pivot is refused: `state open moves unknown pivot "leef"` (breaker2). But see T2-2: the game can't read child nodes. |
| T1-2 inside out | **fixed** | `bad.insideout` is refused: `$.parts[1] (lathe): inside out (signed volume -1.78e-1 m³)`. |
| T1-3 invalid glTF exit 0 | **fixed** | `bad.degenerate` is refused: `zero size (surface area 1.0e-12 m²)`. `bad.negr` is refused by the validator in the build. |
| T1-4 checks only in tests | **fixed** | `bad.overbudget` (`1212 triangles over budget 20`), `bad.overlap` and `bad.hugerepeat` (`about 1140012 triangles … over the hard ceiling of 200000`) are all refused before geometry is made. |
| T1-5 sockets | **fixed** | `bad.dupsocket` and `bad.farsocket` (`socket "tip" at [0,9,0] is outside …`) are refused. |
| T1-6 ignored fields | **fixed** | `field "radius" has no effect on box; use size`. |
| T1-7 v1 smooth via style | **fixed** | `bad.v1smooth` builds flat (exit 0 is correct now). |
| T1-8 provenance | **half** | Props carry `specVersion`, `inputs{spec,palette,style}` and `engine`, and `forge.lock.json` exists. Character and library entries have **no** `inputs` or `engine` fields. The lock pins only `.glb` files (T2-3). |
| T1-9 dotted names | **fixed for shipped files** | `PENDING = []`, so VFX are clean. Still dotted: `anim/humanoid-v1.imported.glb` (scene and skin `humanoid-v1.imported`) and the 9 retired glbs (T2-5, T2-12). |
| T1-10 socket roll | **half** | Documented. There is no per-socket `up` in `schema/spec.schema.json`. |
| T1-11 game units in clips | **fixed** | `grep unitsPerMetre\|gameSpeed clips/ schema/` finds nothing. The torch is the `hold_torch_R` overlay with a 3-bone mask. |
| T1-12 retarget-ready rig | **mostly fixed** | The rig has VRM 1.0 names, a T-pose (arms at y 1.45) and quaternion tracks. There are **no shoulder or toe bones**, and Godot marks the shoulders *required* (T2-10). |
| T1-13 Blender drift | **fixed** | `snap list blender`: `5.3.1 8106 … classic,held`. The lock records `blender: 5.3.1`. |
| T1-14 game loader | **not fixed, now worse** | `game/apps/web/src/iso/forge.ts:70` still reads `gltf.nodes[scenes[0].nodes[0]].mesh` only. `forge-map.json` keeps `yScale 0.6` and per-asset `rotY`. See T2-2. |
| T1-15 errors without location | **fixed** | `bad.duppath`: `$.parts[1] (sweep): path[0] repeats the next point`. Unknown palettes list the ones that exist. |
| T1-16 silent schema subset | **half** | The checker is strict now. `spec.palette` and `spec.style` still have no `pattern`: `bad.paltraverse` still reaches `../styles/lowpoly-flat` on disk. |
| T1-17 components | not done | Deferred. |
| T1-18 size, LODs, out-web | not done | Deferred. The hub copy is now 13 MB because each model is stored twice, as `.glb` and as base64 (T2-14). |
| T1-19 collision | **half** | `<id>.physics.json` sidecars use the OMI shape vocabulary. Their references are never checked (T2-8). |
| T1-20 UVs | not done | `grep -c TEXCOORD engine/gltf.mjs` = 0. |
| TI-1 Khronos validator | **half** | The pure-Node validator is strong: 12 of 14 `vbreak.mjs` cases caught, including NaN keys, non-increasing input, IBM count, weight sums and node loops. It misses IBM against rig rest and an unresolved texture index. The Khronos binary is still not installed. |
| TI-2 pivots and state table | done | — |
| TI-3 parameterised components | not done | — |
| TI-4 content-addressed builds | **half** | There is a lock and an `--accept` step, but no incremental skip, and Blender outputs have no input hash. |
| TI-5 VRM naming and T-pose | done | Shoulders and toes are missing. |
| TI-6 one library per rig | done | `out/anim/humanoid-v1.glb`: 15 clips, skin only, no mesh. |
| TI-7 out-web | not done | — |
| TI-8 engine adapters | not done | `kits/` covers retargeting only, not collision or socket naming. |
| TI-9 second importer | substitute | The Blender smoke test: 86 of 86 clean, but it skips the animation libraries (T2-11). |
| TI-10 geometry lint | **half** | Signed volume, yes. `bad.hidden` (a decal buried inside a box, facing backwards) still builds with exit 0, and the `bad.bowtie` extrude also builds with exit 0 (T2-13). |
| TI-11 kit conventions | done | `snap {grid: 1, pivot: tile, edge or vertex}` on every asset. |
| TI-12 forge lint | **half** | All part problems are listed in one run. Fit and contract problems only show after the parts pass. |

Count: 13 fixed, 9 half, 7 not done, 3 done as a substitute or with gaps, out of 32.

## 3. New findings

Severity: High / Med / Low. Size: S (under 2 h), M (half a day), L (more).

| id | finding | evidence | fix | sev | size |
|---|---|---|---|---|---|
| T2-1 | **The world scale disagrees with itself.** Props and kits are on a 1 m grid. The character targets use 1.25 m per tile. The docs disagree on whether that was decided. | `out/manifest.json`: every asset has `snap.grid: 1`. `door.frame` is 1 m wide, `door.leaf` 0.77 m, walls 1 m. `targets/ghost-ledger-characters.json`: `metresPerTile: 1.25`, note "Owner decision 2026-12-17". README:231 says "1.25, owner decision". DECISIONS.md last line says "OPEN (scale) … Built at 1.25 for now". | Pick one number and write it into the manifest `conventions` (`metresPerTile`). Make the speed-band test assert that it equals every asset's `snap.grid`. Recommendation: **1.0** (see §4). | High | S |
| T2-2 | **Pivot and cut nodes break the game bridge.** The forge now puts geometry in child nodes (`leaf`, `<node>_upper`). The game's parser takes only `scenes[0].nodes[0].mesh`. The game's copy is still pre-round-1, so the next `forge-sync` silently drops geometry. | A script over `out/`: **30 of 69 assets** have triangles outside the root mesh. Examples: door.vault 95%, van.doors 99%, fuse.box 99%, locker.taped 82%, every wall 49-86%. The game's copy `public/forge/door.vault.glb` is sha `378a81…` (1 mesh, 5 nodes); the lock pins `43518b…`. `forge.ts:54-85` `parseGlb`. | Game side (the game is frozen, so this is flagged only): use Three's `GLTFLoader`, which is already vendored. Forge side: add a *consumer contract* test. A minimal scene-graph walker must reach every triangle the manifest counts, and `forge-sync` should refuse to copy files that fail it. | High | S (forge) / M (game) |
| T2-3 | **The lock pins only `.glb` bytes.** The manifest (states, materialStates, sockets, cut, signal, proxy), the `*.physics.json` sidecars, `vfx-manifest.json` and the imported library are not pinned. Blender outputs have no input hashes, so the sources can drift away from what was built. | In `fork/`, I set `door.basic` `states.open.leaf.rotation` to identity and the collider `size` to `[9,9,9]`; the full suite showed **no new failures**. I added +0.2 to every `leftUpperArm` key of `clips/walk.json` without rebuilding: `character`, `lock`, `speed-band` and `pose` tests **70 of 70 pass**. **(flux)** At 19:45, `guard.basic` and `player.basic` could not be rebuilt from the tree at all (`8382 triangles over budget 5000`), while `lock:check` was green. `engine/lock.mjs` `shippedFiles` lists only `e.file`. | Pin every file under `out/`: manifests, sidecars and the imported library. Give character and library entries `inputs`: the sha256 of the character spec, the base JSON, the base's source file, the rig, every clip JSON and `build_character.py`. A cheap test then recomputes those hashes and fails on drift without starting Blender. | Med-High | S |
| T2-4 | **Licences and credit stop at `clips/`.** Every clip JSON carries its source and, for CMU, the NSF credit line. No shipped artefact does. The game and the hub viewer receive files with no licence data. | `out/anim/humanoid-v1.glb` and `.imported.glb`: `asset` = `{generator, version}` only. A grep of their JSON finds no "cmu", "CC0" or "Quaternius". The manifest `animationLibraries[].clips[]` has no `source`. Character entries have no `base` or licence. `sources/SOURCES.md` is complete but prose only. | Write glTF `asset.copyright` in the core spec field, for example "Contains CMU mocap (mocap.cs.cmu.edu, NSF EIA-0196217); Quaternius UAL/UBC (CC0)". Add per-clip and per-character `provenance: {library, spdx, file, sha256, take}` to the manifest, plus an `out/CREDITS.md` generated from it. The game's credits screen reads that file. | Med | S |
| T2-5 | **The imported library is unmanaged output.** It is built by `tools/retarget-library.mjs` and exported to the hub, but it is not in the manifest, the lock, `npm test` or the Blender smoke test. It also fails the forge's own name rule. | `out/anim/humanoid-v1.imported.glb`: `FORGE_NAME_UNSAFE /scenes/0/name "humanoid-v1.imported"` and `/skins/0/name`. `export-hub-characters.mjs:27`: "not in the manifest". | Either list it under `animationLibraries` with `imported: true` and treat it like the main library, or keep it out of `out/` (for example `previews/`) and out of the hub. | Med | S |
| T2-6 | **The imported clips key different channels.** 7 of the 14 key `root.translation` and the other 7 don't. Engines that don't reset unkeyed channels when switching clips keep a stale root (Blender does; so do Godot without a RESET track and a Three mixer that crossfades). | `blender_fk.py`: after `imp_knocked_down`, `imp_walk` is off by **75.7 mm** (rightFoot, f0) and the sneaks by 15 mm. The glb data itself matches the JSON to 1.6e-7 (`glbclip.mjs`), so the cause is the channel sets. The main library is uniform (all base clips: 18 rotations plus `hips.t`), and its error is **0.000 mm**. | Every base clip keys the same set: all rotations plus `root.t` and `hips.t`, constant where unused. Ship a `bind` (RESET) clip in each library. Add a test that all base clips in a library have identical channel targets. | Med | S |
| T2-7 | **Clips marked in-place have root motion.** Engines treat in-place clips as stationary, so the body pops away from its capsule and snaps back. | `clips-imported/knocked_down.json`: `rootMotion.mode "in-place"`, root z -1.050 m by the end. `look_around`: root z +0.204, x ±0.15. `startled`: z -0.10. | Validator rule: `in-place` means the root's translation range is under 1 cm. Otherwise set `mode: "root"` and record the total `delta`, or bake the travel out. | Med | S |
| T2-8 | **The readability and collision contract has unchecked references.** | breaker2, build exit 0 and no test fails for: `iso.standIn: "pool.nope"` (no such VFX); `proxy.id: "nope.rack"` and `proxy.id` set to the asset itself; `colliders[].node: "nope"` (written into `door.basic.physics.json` as-is); a collider 5 m wide placed 10 m outside a 1 m crate; `materialStates.locked {lit.ok → lit.ok}` (a no-op). Refused correctly: an unknown state or pivot, `cut.at` above the asset, an unknown cap slot, `signal` with no visible `sig.*` face. | In `buildAsset` or the CLI: `standIn` must be an id in the VFX manifest; `proxy.id` must be a built asset other than itself; collider `node` must be a pivot or the root; collider bounds must sit inside the footprint plus a margin; reject no-op swaps. | Med | S |
| T2-9 | **Targets and character clip lists disagree (flux).** The targets play clips that the characters don't list, and nothing checks per-character availability. | The targets map `guard.walk` to `walk_brisk` with `hand_belt_L`, and `guard.cautious` to `walk_cautious`. The manifest `guard.basic.clips` = idle, walk, sneak, run, crouch_idle, crouch_walk, look_around, hold_torch_R. `civilian.walk` uses `walk_brisk` and `hold_strap_L`, but civilian lists neither. `speed-band.test.mjs` reads only `clips/*.json`, never `out/anim` or `characters`. | The test also asserts that each gait's clip and overlays are in `targets.characters[role]`'s clip list and in the built library's animations. | Med | S |
| T2-10 | **The engine kits have format gaps.** | **Godot:** `SkeletonProfileHumanoid` marks `LeftShoulder` and `RightShoulder` as `required = true` (skeleton_profile.cpp), and the rig has neither, so the BoneMap editor flags missing required bones. The `.tres` format itself (`bone_map/<Profile> = &"bone"`, an inline `SkeletonProfileHumanoid` sub-resource) is right. **Unreal:** `make_ik_rig.py` passes `''` as the goal although the chain JSON names `LeftHandIK` and the others. If neither `set_retarget_root` nor `set_pelvis` exists (UE 5.6 moved pelvis settings into op profiles), the pelvis is silently never set. **Unity:** the body bone names match `HumanBodyBones`, but the `.ht` YAML layout could not be confirmed online. Unity has no built-in glTF importer, and a glTFast prefab has no Model Importer Avatar tab to load an `.ht` into [memory; unverified]. | Add VRM `leftShoulder`/`rightShoulder` (and toes) to `humanoid-v1` before more clips are made. Unreal: create goals and raise an error when no pelvis setter is found. Unity: ship a small editor script that builds the avatar with `HumanDescription` and `AvatarBuilder.BuildHumanAvatar` from the same map, and mark the `.ht` as "FBX route only". | Med | S |
| T2-11 | **The Blender smoke test skips the animation libraries and changes the lock.** | `validate/blender-smoke.mjs` builds its entries from `assets + characters + effects` only, so 86 files are imported and neither library is. Sockets on bones are skipped (`if s.get('bone'): continue`). It rewrites `forge.lock.json` on every run, pass or fail. There is no pose check. | Add `animationLibraries` and evaluate each action at 3 frames against forge FK: `blender_fk.py` does exactly this, and the main library scores 0.000 mm. Check bone sockets after the bind pose. Write the Blender version to a separate `tools.lock` or only with `--accept`. | Low-Med | S |
| T2-12 | **Retired files make `validate:gltf` fail.** | `out/` holds 9 glbs that no manifest lists (`*.open`, `light.switch.off`, `fuse.box.cut`), and `specs/` holds 9 `{retired}` stubs. `npm run validate:gltf` exits **1**: "95 files, 9 with errors or warnings" (dotted names). | The owner OKs the deletion. Also make the build remove `out/` files that no manifest lists. | Low | S |
| T2-13 | **Two geometry cases still pass the build.** | `bad.bowtie` (a self-intersecting extrude profile) builds with exit 0, 28 triangles, and only the test "glb reads back and matches its spec" catches it. `bad.hidden` still builds with exit 0. `spec.palette` has no `pattern`. | A segment-intersection check on extrude profiles in `lint.mjs`; `pattern: ^[a-z][a-z0-9-]*$` on palette and style. | Low | S |
| T2-14 | **The hub export is three scripts that depend on run order and have no integrity check.** | `export-hub.mjs` keeps the characters "from what the character exporter last wrote". The wrappers carry no sha. Assets that no longer exist are never removed. At 19:41, `civilian.basic.glb.json` on the hub did not match `out/` (flux), and nothing noticed. Each model is stored twice (`.glb` and `.glb.json`), 13 MB in all. | One `export-hub.mjs` that reads the lock, writes `{sha256, glbBase64}` and removes orphans. Don't copy the raw `.glb` if the server can't serve it. | Low | S |
| T2-15 | **The targets tool hard-codes the owner's machine.** | `tools/make-targets.mjs:12` defaults to `/home/mukul/mukul/llm-stealth/game`. `speed-band.test.mjs` skips on the same absolute path. It reads TypeScript with regexes: `civBlock` slices from the first `civilian: {` (spec.ts:157), so a civilian without `walkSpeed` would silently read the guard's. | Use a `FORGE_GAME_DIR` environment variable with a relative default. Bound each block at its closing brace and raise an error if the expected keys are missing. | Low | S |
| T2-16 | **The validator misses the bind pose.** | `vbreak.mjs`: shifting the inverse bind matrix by 0.3 m was MISSED, and so was `baseColorTexture` with no `textures` array. | Check that `inverse(IBM[j])` equals the joint's rest world matrix within 1e-4; add UNRESOLVED_REFERENCE for textures. | Low | S |
| T2-17 | **The character footprint and collider don't fit the game.** | `civilian.basic.footprint.w = 2.1`, the T-pose arm span. The capsule radius is 0.25. The game's mover radius is 90 units, 0.35 tile (`gameplay-base/src/mover.ts:56`). | Footprint from the A-pose or idle bounds. Capsule radius from the targets (90/256 × metresPerTile), written by `make-targets`. | Low | S |
| T2-18 | **The foot lock makes "0 mm slide" true by construction.** The gate never looks at the slide before the lock, which is the real retarget-quality number. | `clips-imported/index.json`: `slideMmBeforeLock` is 312/290 mm for `sneak` (139_29), 227 mm for the Quaternius walk, 318 mm for sneak_B. All read `slideMm 0` after the lock. | Add `slideMmBeforeLock > 60 mm` (scaled by speed) to the plausibility gate as a warning, and report it in the manifest. | Low-Med | S |

## 4. Scale: one number for the forge

All 10 gaits were regenerated in `fork/` with `tools/make-targets.mjs --metres-per-tile X`:

| m/tile | player walk | rates in band (0.8-1.25×) with today's clips | door gap compared with the 1 m door asset | game mover radius (90 u) |
|---|---|---|---|---|
| 0.8 | 2.25 m/s | **0 of 10** (0.60-0.74×) | 0.8 m, too narrow for the 1 m frame | 0.28 m |
| **1.0** | 2.81 m/s | **8 of 10**; civilian walk and run at 0.744× | 1.0 m, the same as the asset | **0.35 m** (human) |
| 1.25 | 3.52 m/s | 10 of 10 | 1.25 m, so every prop and kit is 20% too small | 0.44 m (wide) |

**Recommendation: 1.0 m per tile, forge-wide.**
- Every prop, wall, floor and door already sits on `snap.grid: 1`, and the cut, signal and readability checks are all tuned in those metres. At 1.25, all 69 assets need rescaling, or the grid stops matching.
- One tile is one metre, so the game's units convert with a single divide by 256. No scale factor leaks into the 3D port.
- The mover radius comes out at a human 0.35 m.
- Only two plan lines change, with no new clips:
  - `civilian.walk`: from `walk_brisk` to `walk` (1.5625 / 1.35 = **1.157×**);
  - `civilian.run`: from `run` to `jog` (3.125 / 3.031 = **1.031×**).
- The player's 2.81 m/s walk is still brisk (it plays the jog at 0.93×). That is game tuning. The game can slow its walk later; the forge should not bend the world scale to hide it.

## 5. Improvements

| id | improvement | real tool or pipeline | fixes | effort | impact |
|---|---|---|---|---|---|
| TI2-1 | **Consumer contract test.** A second loader walks the scene graph (nodes, TRS, children, skins) and must reach every triangle, socket and joint the manifest lists. Run it in `npm test` and before `forge-sync`. | `@gltf-transform/core` `NodeIO` (dev-only), or Three's `GLTFLoader` in Node, already vendored by the game | T2-2 | S | High |
| TI2-2 | **SPDX provenance in the outputs.** glTF `asset.copyright`, manifest `provenance.spdx` (`CC0-1.0`, `LicenseRef-CMU-Mocap`), and an `out/CREDITS.md` generated from them. Lint it with REUSE. | glTF 2.0 `asset.copyright`; SPDX licence list; FSFE `reuse lint` | T2-4 | S | High |
| TI2-3 | **Action keys for every output**, Bazel-style: hash all inputs, Blender scripts and source archives included. The lock pins the manifests and sidecars too, and the build skips outputs whose key is unchanged. | Bazel or Nix action caching; `forge.lock.json` v2 | T2-3, T1-8, TI-4 | S | High |
| TI2-4 | **Uniform clip channels plus a bind clip, with explicit root motion.** Every base clip keys the same channels, each library has a `bind` clip, and `rootMotion.mode` is checked against the root's travel. | Godot `RESET` track convention; Unity "Bake Into Pose" and Unreal "Enable Root Motion" semantics | T2-6, T2-7 | S | Med |
| TI2-5 | **Shoulder (and toe) bones, then a real Godot import.** Import every glb with the BoneMap, headless. | VRM 1.0 `leftShoulder`; Godot 4 `godot --headless --import` | T2-10, TI-9 | S (owner installs Godot) | Med |
| TI2-6 | **Unity avatar without `.ht`:** an editor script builds the avatar from `kits/unity/humanoid-v1.json` on glTFast import. Or route through VRM: the VRM Add-on for Blender exports VRM 1.0, which UniVRM imports as a Humanoid. | `AvatarBuilder.BuildHumanAvatar` and `HumanDescription`; glTFast; VRM-Addon-for-Blender (saturday06); UniVRM | T2-10 | M | Med |
| TI2-7 | **out-web for the hub and the game bridge:** weld, dedup, quantise and meshopt into `out-web/`. The hub wrappers are made from those smaller files. `out/` stays core-only. | `gltf-transform optimize`; meshoptimizer `gltfpack` | T1-18, T2-14 | M | Med |
| TI2-8 | **Khronos glTF-Validator** as a second opinion next to the Node validator, one run per round. | `gltf-validator` (npm, or the native binary) | TI-1, T2-16 | S | Med |

## 6. Owner questions

1. **Scale: 1.0 m per tile for both the props and the characters?** Recommendation: yes (§4). It is one command plus two plan lines. It also settles the README and DECISIONS contradiction.
2. **May the game bridge switch to Three's GLTFLoader before the next forge sync, even with the game frozen?** Recommendation: yes. It is a small, contained change. Without it, the doors, walls and vault lose most of their geometry in the iso view (T2-2).
3. **May an agent delete the 9 retired glbs in `out/` and the 9 `{retired}` specs?** Recommendation: yes. They make `npm run validate:gltf` fail.
4. **Install Godot 4 (free, about 100 MB, CPU) and the Khronos glTF-Validator?** Recommendation: yes. They are the only way to prove the Godot kit and the "agnostic" claim beyond Blender.
5. **Add shoulder (and toe) bones to humanoid-v1 now?** Recommendation: yes, before more clips. Godot requires shoulders, and later costs a re-key of every clip.
6. **Put the CMU acknowledgement in the game's credits and in the glb `copyright` field?** Recommendation: yes. CMU asks for it, and it costs one line per file.

## 7. Top 5 changes

1. **Fix the scale at 1.0 m per tile (T2-1)** and record it in the manifest `conventions`, with a test that ties it to `snap.grid` and the targets.
2. **Add a consumer contract test, then change the bridge to GLTFLoader (T2-2, TI2-1).** No `forge-sync` until a scene-graph loader sees every triangle.
3. **Make the lock pin everything (T2-3, T2-5, TI2-3):** manifests, sidecars, the imported library, and input hashes for Blender outputs, so the sources can't drift away from what was built.
4. **Carry licences into the outputs (T2-4, TI2-2):** glb `asset.copyright`, manifest SPDX provenance, and a generated CREDITS file.
5. **Clean up the clip contract and the contract references (T2-6, T2-7, T2-8, T2-9):** uniform channels plus a bind clip, honest root motion, VFX, proxy and collider references that are checked, and target clips that each character actually has.

## Commands run

- `npm test`: 422 tests, 421 pass, 1 skipped (`FORGE_BLENDER_TEST`), 1.7 s.
- `npm run lock:check`: clean at 19:40. Red at 19:47 after the polish agent rebuilt three characters **(flux)**.
- `node validate/blender-smoke.mjs` (in `fork/`): `blender 5.3.1: 86 files imported, 0 with issues`, 5.9 s.
- `blender_fk.py`: 29 actions in both libraries plus 4 characters (at most 4 influences, weight sums 1, no unweighted vertices).
- `det.mjs`, two runs: the library and `guard.blocky` are byte-identical to the lock; `civilian.basic` was stable across the two runs (flux, so not compared with the lock); guard and player did not rebuild (flux).
- `kits/blender/restore_bone_tails.py --verify`: library 15 actions, 0.00 mm drift; `guard.basic` 0.00 mm.
- Web sources: Godot `scene/resources/skeleton_profile.cpp` (required bones); Epic Python API pages for `IKRigController.add_retarget_chain` and `set_retarget_root`, and the 5.6 op-profile refactor note on `RetargetRootSettings`; Unity Manual `class-HumanTemplate` (First/Second only; the YAML layout is unconfirmed); Unity `AvatarBuilder.BuildHumanAvatar`.
