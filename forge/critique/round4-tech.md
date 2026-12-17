# asset-forge critique, round 4 (final): tech, budgets, sizes, converter, readiness for the 3D move

Critic: blunt tech critic, 2026-12-17, 21:30-21:45. Scope:
- every T3 and TI3 item, re-verified;
- the performance contract on all three scenes, file sizes, the converter, the motion seams, the lock, rig v2 and the kits;
- whether the owner can start moving the game to 3D.

Evidence and scripts are in `/tmp/claude-1000/s/849064033906/scratchpad/forge-critic-tech4/`:
- `fork/`: a scratch copy of the forge (no `sources/`, `previews/`, `critique/`).
- `bench.html`, `runbench.mjs`, `bench.out`: Three r187 in headless Chromium (SwiftShader), 1600x900, all three scenes with the forge's own `scene-player.js`.
- `bytes.mjs`: bytes per attribute, gzip and brotli sizes, and a quantised estimate.
- `worst.mjs`: per-guard worst frames for planted-foot slide, yaw rate and the loop seam.
- `tamper.sh`: 18 lock tampers in the fork, run against a fresh lock.
- `scenebreak.mjs`: 18 bad scene specs.
- `npmtest.log`, `lock.log`, `val.log`, `smokeb.log`, `smokes.log`: the runs.

## 1. Verdict

**Score: 7.5/10** (round 1: 6, round 2: 7, round 3: 7).

Round 3's big problems are really fixed, with numbers:
- **Draws.** `records-vault-night` went from 4,760 draws to **337**, measured in Three. The build's estimator says 320, so it is within 5%.
- **Doors.** Pivots load with finite matrices through GLTFLoader, and the consumer test now checks world matrices.
- **Shadows and lock.** Shadows are opt-in per light, and the CLI refuses a scene over budget. The lock catches every scene tamper (9 of 9).
- **Runs.** `validate:gltf` is clean on 109 files, scenes included. Blender imports 104 files and 3 scenes with 0 issues.
- **Converter.** The map converter is deterministic, and a fresh conversion matches the checked-in specs byte for byte.

It does not reach 8, for four reasons:

1. **The tree is red, and it was handed over red.**
   - `npm test`: 707 tests, 703 pass, **3 fail**, 1 skipped.
   - `lock:check`: **exit 2**. The two full scenes are not in the lock, and `scenes.json` has drifted.
   - Both full scenes ship with a failing motion test.
2. **The loop seam teleports a guard.**
   - In `c1-l2-full`, `guard_pike` moves at **42.7 m/s for the last 0.25 s** of the 83.7 s loop: a 7-10 m slide, with the planted foot dragged at 43.7 m/s and the body turning at 451°/s.
   - `guard_teague` in `records-vault-full` turns at 219°/s at its seam.
   - The test sees this, but the build still writes the file.
3. **The level budget measures the wrong thing.**
   - The `level` tier adds up the whole level: 2,500 and 5,000 draws, which are easy to meet.
   - The game sees one camera view. Measured from the game camera, the full scenes draw **685 and 921 calls**, which is over the `room` budget of 600 that was meant for exactly that view.
   - The moon's shadow box is fitted to the whole level window, so its pass draws the whole level (383-493 casters) from any view, at half the texel density of the room scene.
4. **Half-finished contracts.**
   - Characters and animation libraries still write plain extras: `socket`, `slot`, `rig`, `loop`, `speed`, `rootMotion`, `mask`, `hands`. Those are the very keys the game's locomotion code will read next.
   - `COLOR_0` is still float32.
   - The spec can raise `shadowLights`, which the README says is "never raised".

## 2. Round-3 re-verification

| id | status | evidence (round 4) |
|---|---|---|
| T3-1 pivot NaN | **fixed** | 0 plain `extras.pivot` in 118 files. `consumer.test` "finite transforms and bounds through GLTFLoader" passes on every asset and scene. **Namespace half:** 8 character glbs and 4 animation libraries still carry plain keys (`nodes.socket` 13 files, `materials.slot` 7, `scenes.rig/kind/id` 8, `animations.loop/fps/speed/rootMotion/mask/hands/turn/delta`). The 9 retired `*.open.glb` files are still on disk with plain `id/footprint/palette`. |
| T3-2 no budget | **fixed (room)** | Three r187 at the game camera: night scene **337 calls, 95.6k triangles** (estimator: 320 and 88k). Main pass without shadows: 204 calls. Was 4,760 calls and 1.16M triangles. See T4-3 for levels. |
| T3-3 shadow flag | **fixed, one hole** | `extras.forge.shadow` per light; the player reads it; 2 casting lights in every scene. Three more lamps with `castShadow` are refused at the CLI (`shadowLights 5 > 2; shadowPasses 20 > 8`). **But** `"budget": { "shadowLights": 9, ... }` in the spec builds 5 shadow lights, 20 passes and 988 draws without complaint (T4-6). |
| T3-4 scenes outside the lock | **fixed (mechanism), stale today** | Fork with a fresh lock: night spec, night glb byte, `scenes.json`, `lights/night.json`, `scene-cli.mjs`, `scene-budget.mjs`, the full glb byte, the full spec and the rig: **all exit 2.** Not inputs: `scenes/mapping/map-mapping.json`, `tools/map-to-scene.mjs`, the `*.report.json` files, `kits/**`, and the game's map files (all exit 0). In the real tree, `lock:check` exits 2 today: `c1-l2-full.glb` and `records-vault-full.glb` are "new, not in the lock" (T4-1). |
| T3-5 morph bloat, hands lost | **fixed by removal** | Hand poses are finger bone keys and no morph targets ship. No `morph` bytes in any scene (`bytes.mjs`). |
| T3-6 thin placement checks | **fixed** | 13 of 14 round-3 breakers are refused: outside the window, the same spot, floating, a patrol through blockers, speed, unknown clip, state or socket, 1e6 cd, the cone angles, a duplicate id. "40 extra point lights" still builds: **non-shadow light count has no limit** (T4-5). A wall at `rotY: 45` builds (that is fine, but the converter could use it, T4-8). |
| T3-7 Godot vertex colour | **half** | `kits/godot/forge_import.gd` exists and sets `vertex_color_use_as_albedo`, shadows, `custom_aabb` and the cut group. It has never run. The forum evidence on Godot's default is contradictory (one report has the flag on when the scene is instanced, others see flat or black colours), so the script is the right hedge. |
| T3-8 COLOR_0 size | **not fixed** | Still `VEC3/VEC4` float (5126): **2.88 MB** in `records-vault-full`, 2.80 MB in `c1-l2-full`, 0.57 MB at night. |
| T3-9 morph validator rules | **not fixed (moot)** | 0 of the Khronos codes (`MESH_INVALID_WEIGHTS_COUNT`, `..._UNEQUAL_TARGETS_COUNT`, `ACCESSOR_SPARSE_INDEX_OOB`). No morphs ship, so this is Low until one does. |
| T3-10 validator skips scenes | **fixed** | `validate:gltf` covers `out/scenes/*.glb`: 109 files, 0 issues. |
| T3-11 character bounds | **fixed** | 11 skinned nodes carry `extras.forge.bounds`; the player culls with a sphere that follows the hips. The estimator agrees with Three within 5-7%. T2-17 is still open: the manifest `footprint.w` is 2.1 (the T-pose span) on all four characters, and there is no capsule. |
| TI3-1 budget in the build | done | Refuses at the CLI. `buildScene()` itself returns `report.errors` and writes nothing, so a caller that ignores the report gets a scene over budget (the tests read it). |
| TI3-2 merge per cell | done | 66, 244 and 336 merged nodes from 667, 3,383 and 3,904 parts. |
| TI3-3 out-web | not done | See TI4-2. |
| TI3-4 one material through COLOR_0 | done (scene level) | 47, 55 and 46 materials. |
| TI3-5 engine import scripts | half | Godot only, never run. Unity has no shadow or vertex-colour script. |
| TI3-6 namespace plus transform test | done for props, kit, VFX and scenes | characters and libraries: T4-4. |

Count:
- T3 items (11): 8 fixed (T3-6 with a light-count hole), 1 half (T3-7), 2 not fixed (T3-8, and T3-9, moot).
- TI3 items (6): 4 done (TI3-1, TI3-2, TI3-4, TI3-6), 1 half (TI3-5), 1 not done (TI3-3).

## 3. Findings

Severity: High / Med / Low. Size: S (under 2 h), M (half a day), L (more).

| id | finding | evidence | fix | sev | size |
|---|---|---|---|---|---|
| T4-1 | **The tree is red: 3 failing tests and a stale lock.** The map-to-scene round shipped without `npm run lock`, with both full scenes failing their own motion test. | `npm test`: `not ok 523 out/ and its inputs match forge.lock.json`, `not ok 651 c1-l2-full: guard_pike: root turns at 451.1 deg/s`, `not ok 661 records-vault-full: guard_sable: planted foot slides 1.628 m/s`. `lock:check` exit 2 (65 lines). | Fix T4-2, rebuild, `npm run lock`. Gate: no hand-off unless `npm test` and `lock:check` exit 0. | **High** | S |
| T4-2 | **Loop seam: the scene loop is not a whole multiple of every patrol, so the 0.3 s end fade drags guards across the map.** | `worst.mjs`. `c1-l2-full` `guard_pike`, t 83.50-83.63 s: root speed 10.7 → 42.7 m/s, foot slide 43.7 m/s, yaw rate 451°/s. `records-vault-full` `guard_teague`, t 40.77-40.90 s: yaw rate 219°/s. The first and last frames match (seam jump 0.000 m), so a frame-equality test passes. The jump happens *inside* the fade. | Pick the scene loop first (the longest patrol), then stretch each other patrol's pauses so that a whole number of its periods fills the loop exactly. Refuse the build when any root moves faster than 1.5x the patrol speed or turns faster than the cap anywhere, including the fade. Alternative: one glTF animation per character. Three plays several at once, but a Godot import gives one AnimationPlayer and needs an AnimationTree for that, so padding is better. | **High** (hub demo) / Low (the game, which drives guards itself) | S |
| T4-3 | **The level tier budgets the whole file, not the view, and the moon's shadow covers the whole level.** | Three, game camera: `records-vault-full` **685 calls, 296k triangles**; `c1-l2-full` **921 calls, 309k triangles**. Room budget: 600. Overview: 1,012 and 1,320 calls (estimator: 945 and 1,256). Moon pass: 383 and 493 casters from any camera. `scene-player.js:62-68` fits the shadow box to `reach = hypot(w, d)/2 + 2`: 19.5 m for a 30x18 level, so a 1024² map gives about 26 texels/m against about 49 in the room scene. | Add a **view check** to `scene-budget.mjs`: put the game camera on each room's centre (the spec has `rooms`), cull, and hold the worst view to the room tier (250 main, 600 total). Keep the whole-file numbers as `level` limits on memory and triangles only. In the player and the game, fit the directional shadow camera to the view frustum's ground footprint (one cascade), not the window. | **High** | M |
| T4-4 | **The namespace is still half done.** Characters and animation libraries keep plain extras, and the game's character runtime will read exactly those. | `scenes.rig`, `materials.slot` and `nodes.socket` on `civilian.basic`, `guard.basic`, `guard.blocky` and `player.basic`; `animations.loop/fps/frames/layer/speed/rootMotion/direction/hands/mask/turn/delta` on `humanoid-v2(.imported).glb`. Readers carry `userData.forge?.x ?? userData.x` fallbacks. | Move them under `extras.forge`, bump `manifestVersion` to 3, and extend `FORGE_EXTRAS_RESERVED` to refuse any non-`forge` top-level extras key. Do it **before** the game writes its locomotion loader. | Med | S |
| T4-5 | **Non-shadow lights have no limit.** | `c1-l2-full` has 26 lights (23 point), `records-vault-full` 18. The "40 extra point lights" breaker builds. Three's forward renderer shades every light on every lit fragment (light counts are compiled into each program; there is no culling), so fill-rate cost grows with the level's lamp count. Not measurable on SwiftShader (noise: 7.0 vs 12.0 ms with point lights off). | Budget `pointLights` per view (for example ≤ 8 lit in the game view), or bake lamps as the existing `pool.light.*` stand-ins plus N real lights nearest the camera (game side). Measure on the 780M. | Med | S |
| T4-6 | **The spec can raise the shadow-light cap.** | `"budget": { "tier": "room", "shadowLights": 9, "shadowPasses": 40, "totalDraws": 5000 }` builds 5 shadow lights, 20 passes and 988 draws. The README says "never raised". | Ignore or refuse overrides of `shadowLights` and `shadowPasses`. | Low | S |
| T4-7 | **`scenes.json` inputs depend on build order.** | `glbCache` is module-wide, so a scene's `inputs` holds every glb loaded earlier in the same process. Building `c1-l2-full` alone drops 10+ inputs (`civilian.basic`, `door.vault`, `floor.stacks`, ...) compared with building all three together. The glbs are identical; `scenes.json` is not. That alone turns `lock:check` red after a single-scene rebuild. | Record the inputs per scene (a set filled in `buildScene`), not the cache. | Med | S |
| T4-8 | **Converter: no diagonal or curved walls; the game's map is not an input to anything.** | `c1-l2` has `segments ops-glass-diag` (288,64 → 320,96 units: one tile diagonal, 1.41 m, glass) and `arcs ring-nw` and `ring-se` (r = 1 tile, a quarter circle each, 6 pieces). All are reported as unmapped. `records-vault-full` has 0 unmapped. The mapping table, the converter and the game's design and map files are not lock inputs: a mapping seed edit passes `lock:check`; only `map-to-scene.test` (c1-l3 only, and only when the game repo sits next door) fails. `c1-l3.design.json` is uncommitted in the game repo, so the checked-in scene follows an uncommitted file. | (a) A `segment` placement: `{ asset, from: [x, z], to: [x, z] }` gives one node with X scale = length / 1 m and `rotY = atan2`. Use a scale-safe piece: `wall.glass` (no bevelled ends), or a new `wall.panel` built per length. The rule is chord ≥ 0.25 m, so the 6-piece arcs are 0.26 m chords. Uniform-scale-only engines are not hurt, because glTF node scale is core. (b) Write `source.sha256` for the design and map files into the spec, and make the mapping table and the converter lock inputs. (c) Add the "is the current conversion" test for `c1-l2-full`. | Med | M |
| T4-9 | **Foot slide at stops is a phase-order bug, not missing data.** | Pike at t 68.0-68.2 s: root speed falls 0.71 → 0.28 m/s while the planted foot slides 1.6-2.3 m/s. Sable at 12.6 s and Teague at 38.8 s have the same shape. The slide is 3x the root speed, so it comes from the walk→idle cross-fade starting while the root still moves: the idle's planted foot is carried along, and the blend mixes a foot sliding backwards with a static one. | During the decel, keep the distance-driven walk clock, which already plants feet. Choose the stop point so the root stops on the next heel-strike from the contract's `contacts` (move the stop by up to half a stride; the pause absorbs it). Start the 0.3 s idle fade only after root speed = 0. Expected: slide below 0.3 m/s. | Med (hub) / Low (game) | S |
| T4-10 | **Scenes are 15-16 MB, and 75% of that is float data that core glTF lets you shrink.** | `bytes.mjs`, `records-vault-full` (15.46 MB): animation rotation 4.07 MB (float VEC4, 229 channels × 1,229 keys), POSITION 3.04, NORMAL 3.04, COLOR_0 2.88 (float), indices 1.25 (already u16). The merged cells bake world-space copies, so geometry repeats. The files compress well: **gzip-9 2.73 MB, brotli-9 1.42 MB.** `c1-l2-full`: 16.17 MB, 3.03 MB gzip, 1.62 MB brotli. Hub wrappers: base64 **20.6 and 21.6 MB**, which gzip to 2.9 and 3.3 MB. | TI4-1 (core-legal quantisation in `out/`), TI4-2 (optional `out-web/`), TI4-3 (a set file without the baked loop). | Med | S-M |
| T4-11 | **Scene nodes lose the game's entity ids.** | Placement `door_lockers` comes from map entity `door-lockers` (`-` becomes `_`). Only the report maps ref to placement; the glb carries `extras.forge.instance` only. | Write `extras.forge.ref` = the original map entity id on each placement root, so the game can bind a door node to its sim entity with no table. | Med (blocks the game's use of scene files) | S |
| T4-12 | **The kits can't be verified beyond static checks; the Blender kit is fine.** | Static cross-check: Unity `.ht` (39 pairs), Godot `BoneMap` (40) and Unreal chains (18) name only bones that exist in `rigs/humanoid-v2.json` and in all four character glbs (40 joints each). Unity's required humanoid bones are all mapped; the thumb shift (Metacarpal → Unity "Thumb Proximal") matches VRM 1.0. Blender `restore_bone_tails.humanoid-v2.py --verify`: `guard.basic` 40 bones, drift 0.00 mm; `anim/humanoid-v2.glb` 19 actions re-keyed, drift 0.00 mm. Godot: `get_meta("extras")` on imported meshes is confirmed by a 4.4 forum report; node and light extras are not. `cast_shadow`, `custom_aabb`, `shadow_enabled` and `vertex_color_use_as_albedo` are real 4.x properties. Unreal: the `IKRigController` calls look right but are guarded by `hasattr`; never run. **The scene glbs rename joints `<id>-hips`, so the BoneMap applies to character glbs only**, and the README does not say so. | One line in the README. If the owner picks Godot, a 10-minute editor run of `forge_import.gd` on `records-vault-night.glb` settles it. Don't spend more forge time here until an engine is chosen. | Low | S |
| T4-13 | **Character footprint and capsule are still wrong** (T2-17, three rounds). | `footprint.w 2.1` on all four characters; no capsule. | `footprint` from the idle pose, plus `capsule { radius, height }` from the targets' `colliderRadius`. | Low | S |

## 4. Improvements

| id | improvement | fixes | effort | impact |
|---|---|---|---|---|
| TI4-1 | **Core-legal quantisation in `out/`** (no extension, no `extensionsRequired`): `COLOR_0` as normalized `UNSIGNED_BYTE` VEC4; `WEIGHTS_0` as normalized `UNSIGNED_BYTE`; animation `rotation` outputs as normalized `SHORT`. glTF 2.0 core allows all three. Estimate for `records-vault-full`: COLOR 2.88 → 0.96 and rotations 4.07 → 2.04, so the file goes from **15.5 to about 11.5 MB (-26%)** and the night scene from 4.0 to about 3.0 MB. POSITION and NORMAL stay float (ints there need `KHR_mesh_quantization`, a *required* extension). The game's own `parseGlb` handles only 5126, 5125 and 5123 and must learn 5121 and 5122, or switch to GLTFLoader first (G1). | T3-8, T4-10 | S | Med |
| TI4-2 | **Optional `out-web/` for the browser and the hub**: `gltfpack -cc -kn -km -ke` on `out/` (meshopt plus `KHR_mesh_quantization`). Three r187 reads both (`setMeshoptDecoder`); Unity glTFast reads both. Godot's built-in importer support is **not confirmed** (no source found either way), which is why `out/` stays core. A fallback buffer (`-cf`) can keep `EXT_meshopt_compression` optional, but quantisation stays required. Expect roughly 1-2 MB per full scene before HTTP compression. Needs the owner's OK for a free install (MIT). | T4-10, TI3-3 | M | Med |
| TI4-3 | **A `set` export for the game**: the scene without characters, the baked loop, patrol VFX and preview cameras, keeping statics, pivots, sockets, lights, `rooms`, `occluders` and `extras.forge.ref`. That drops 4-5.5 MB of rotation keys and the skinned meshes, and the game spawns the dynamic actors from its own sim. The full scene stays the hub's diorama. | T4-10, T4-11 | S | **High** (it is what the game loads) |
| TI4-4 | **Stream by chunk if a level outgrows 3 MB compressed**: the merged cells already exist (4 m, `extras.forge.merged.cell`). Emit `out/scenes/<id>/<room>.glb` plus an index; each is standard glTF. Not needed at today's 1.4-1.6 MB brotli. | T4-10 | M | Low now |
| TI4-5 | **The hub without base64**: a `.gltf` with an embedded data-URI buffer is *standard* glTF that GLTFLoader opens directly. It costs the same bytes as today's wrapper but needs no custom unwrap (the game's `forge.ts` and the viewer both carry one). After TI4-1, about 15 MB. | T4-10, T2-14 | S | Low-Med |
| TI4-6 | **A per-view budget telemetry in the game** (renderer.info calls, triangles, light count in the debug HUD, with the room-tier numbers as red lines). It closes the loop on the owner's 41 fps report with real 780M numbers. | T4-3, T4-5 | S | Med |

## 5. Readiness checklist for the 3D move

**Answer: yes, start now, with props, kit and static sets in the existing Three iso view. Characters come second, and their work is on the game side.** GLTFLoader r187 is the loader the forge already proves itself against: finite world matrices, bounds against the manifest, every asset and scene loaded in `consumer.test`. The forge is no longer what holds back the static half.

### Forge side: blockers before the game depends on it (about 1 day)

| # | item | size | blocks |
|---|---|---|---|
| F1 | Green tree: fix T4-2 and T4-7, rebuild, `npm run lock`; `npm test` and `lock:check` exit 0 | S | everything (a game sync should pin a green lock) |
| F2 | T4-4: characters and libraries under `extras.forge`, manifest 3 | S | the game's character loader |
| F3 | TI4-3 plus T4-11: the `set` export with `extras.forge.ref` | S | the game's level loading |
| F4 | T4-3: view budget plus a moon fitted to the view | M | the 60 fps promise on whole levels |
| F5 | TI4-1: core quantisation (`COLOR_0` u8, rotations i16) | S | nice-to-have; do it before G1 freezes the parser, or after G1 |

**Not blockers:** diagonal and arc walls (T4-8a: c1-l2 only, 3 items, and the box look covers them meanwhile); the Godot, Unity and Unreal kits (no engine chosen; the web game is Three); foot slide at stops (T4-9: the game's runtime must stop on a contact anyway); `out-web` (TI4-2); the character capsule (T4-13; the game sim owns collision).

### Game side (`game/apps/web/src/iso/`)

| # | work | today | size |
|---|---|---|---|
| G1 | **Loader switch:** vendor `GLTFLoader.js` (plus `SkeletonUtils.js` for skinned clones) for r187 next to `vendor/three.module.js`, and replace `forge.ts` `parseGlb`. Today it reads the root node's mesh only, POSITION, NORMAL and indices only, and component types 5126, 5125 and 5123 only. Keep the base64 path for the hub. | 184-line custom parser | S (2-4 h) |
| G2 | **Hierarchy:** doors swing on the `extras.forge.pivot` node (today: socket math on a flattened mesh); `materialStates` swaps; `_upper` cut nodes for the cut-away. **COLOR_0** comes free with GLTFLoader (`vertexColors`). Without it the chunky gradient is lost, and `vc-*` scene materials render **white**. | not handled | M |
| G3 | **Re-sync:** `public/forge/manifest.json` is `manifestVersion` 1 from 18:41, before the rename and the chunky restyle, with 5 models. Run `game/tools/forge-sync.mjs` against a green forge lock, and widen `forge-map.json` beyond 5 sprites. | stale | S |
| G4 | **Level sets:** load `<level>.set.glb` (F3) for statics, and bind dynamic nodes (doors, switches, lamps) to sim entities by `extras.forge.ref`. Alternative: build the level from per-asset glbs at runtime and port the forge's cell merge (more code, more draws). | boxes plus 5 models | M-L |
| G5 | **Budget tiers in the game:** per-view HUD (TI4-6); directional shadow fitted to the view; at most 2 shadow casters; point lights capped per view, the rest drawn as `pool.light.*` stand-ins. Read `extras.forge.shadow` and `castShadow` as the scene player does. | ad-hoc shadow proxy for `> 3000` triangle models | M |
| G6 | **Characters:** SkinnedMesh per role from `out/<character>.glb`, clips from `out/anim/humanoid-v2(.imported).glb` by name, and a locomotion runtime driven by the sim: playback rate = speed / clip speed within 0.8-1.25, the 0.25 s gait cross-fade that keeps phase, stepping turn clips over 45°, the 0.4 s and 0.45 s eases, stopping on a heel-strike contact, and overlay masks (`hold_torch_R`). The data is all in the manifest `locomotion`; the reference logic is in `viewer/character-player.js` and `scene-cli.mjs` (patrol bake). Cull with `extras.forge.bounds`. | characters are not forge models (`kind !== "char"`) | **L** (2-4 days) |
| G7 | **Stealth view:** port the room cut-away (`cutFor`), role silhouettes (GreaterDepth copy) and the wall-clipped cone (`viewer/scene-vision.js` is engine-free). | 2D-derived | M |

Order: F1 → G1 → G3 → G2 → F3 plus G4 → G5 (with F4) → F2 → G6 → G7. The first playable 3D-static build is F1 + G1-G3: **about 1.5 days**. Whole levels at budget take about 3 days more, characters another 2-4.

## 6. Owner questions

1. **Gate hand-offs on a green tree** (`npm test` and `lock:check` exit 0) from now on? Recommendation: yes. Round 3 ended red.
2. **Does the game load a forge `set` file per level (TI4-3, G4), or keep building levels from single assets at runtime?** Recommendation: the set file. It brings the merge, cut rooms, occluders and lights already budgeted, and the sim keeps ownership of anything that moves.
3. **Make the game-camera view the budget unit for levels** (≤ 600 total draws in the worst room view, at most 8 lit point lights) instead of whole-file totals? Recommendation: yes, and re-measure on the 780M with the HUD (TI4-6).
4. **Core quantisation in `out/` now (TI4-1, about -26%), with `out-web` (gltfpack, free install) only after the game is on GLTFLoader?** Recommendation: yes to both, in that order.
5. **Engine choice for a later standalone 3D build (Godot, Unity or Unreal)?** Until it is chosen, stop investing in the unverified kits. Recommendation: decide before round 5; if Godot, one 10-minute editor run of `forge_import.gd` closes T3-7 and T4-12.

## 7. Top 5

1. **T4-1 / T4-2:** turn the tree green, and fix the loop seam that slides `guard_pike` 7-10 m in 0.25 s. Then lock.
2. **T4-3 / T4-5:** budget the game camera's view, not the level file; fit the moon to the view; cap lit point lights. The full scenes draw 685-921 calls from the game camera today.
3. **TI4-3 / T4-11:** a `set` export with `extras.forge.ref`, so the game can load a level and bind its doors.
4. **G1-G3:** the game's GLTFLoader switch and re-sync. Its parser drops COLOR_0, pivots and child nodes, and its forge copy is manifest v1.
5. **T4-4 / TI4-1:** finish `extras.forge` on characters and libraries before the game's locomotion code reads them, and quantise `COLOR_0` and rotations (-26% bytes, core glTF).

## Commands run

- `npm test`: 707 tests, 703 pass, **3 fail** (lock, `c1-l2-full` motion, `records-vault-full` motion), 1 skipped (`FORGE_BLENDER_TEST`), 8.6 s.
- `npm run lock:check`: **exit 2** (full scenes not pinned; `scenes.json` changed; 60+ new inputs).
- `npm run validate:gltf`: 109 files, 0 with errors or warnings (9 retired files skipped).
- `npm run smoke:blender`: Blender 5.3.1, 104 files, 0 issues; FK worst 0.001 mm over 19 and 49 clips.
- `npm run smoke:scenes`: 3 scenes, 0 issues (`c1-l2-full` 1,450 objects and 26 lights; `records-vault-full` 1,203 objects and 17 lights; night 303 objects and 8 lights).
- Fork, scene determinism: rebuilding all three scenes gives byte-identical glbs. Building `c1-l2-full` alone changes `scenes.json` (T4-7).
- Fork, converter: run twice per map in separate processes, it is byte-identical. It matches the checked-in specs except `label` (a CLI argument).
- Fork: `tamper.sh` (18 cases), `scenebreak.mjs` (18 cases), the shadow-override case.
- Blender (one at a time): `restore_bone_tails.humanoid-v2.py --verify` on `guard.basic.glb` and `anim/humanoid-v2.glb`, both 0.00 mm drift.
- One headless Chromium run (SwiftShader, about 2 minutes, closed). Its ms figures are relative and noisy; draws and triangles are exact.
- Web (4 searches):
  - Godot glTF vertex colours as albedo: no authoritative answer, and the forum reports conflict.
  - Godot 4.4 extras as metadata: forum confirmation that `mesh.get_meta("extras")` works.
  - gltfpack `-cf`, `-noq` and `KHR_mesh_quantization`: [meshoptimizer gltf README](https://raw.githubusercontent.com/zeux/meshoptimizer/master/gltf/README.md), [Debian gltfpack manpage](https://manpages.debian.org/testing/gltfpack/gltfpack.1).
  - Godot meshopt and quantisation support: not found either way.

  Sources: [forum.godotengine.org/t/vertex-color-import-problem/110003](https://forum.godotengine.org/t/vertex-color-import-problem/110003), [forum.godotengine.org/t/gltf-import-how-does-one-get-metadata-extras/105711](https://forum.godotengine.org/t/gltf-import-how-does-one-get-metadata-extras/105711), [Unity glTFast features](https://docs.unity3d.com/Packages/com.unity.cloud.gltfast@6.8/manual/features.html).
- Core-glTF legality of normalized `UNSIGNED_BYTE` `COLOR_0`, normalized `UNSIGNED_BYTE` weights and normalized `SHORT` rotation outputs is from memory of the glTF 2.0 spec's accessor tables, not re-read this round.
