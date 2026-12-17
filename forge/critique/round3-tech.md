# asset-forge critique, round 3: tech, scenes and runtime performance

Critic: blunt tech critic, 2026-12-17, 20:38-21:30. Scope:
- every T2 and TI2 item;
- scenes (`scenes/`, `schema/scene.schema.json`, `engine/scene-cli.mjs`, `validate/scene.test.mjs`, `scene_smoke.py`, `viewer/scene-player.js`);
- scene runtime cost;
- baked `COLOR_0` and the `lowpoly-soft` auto-bevel;
- hand-pose morph targets and sparse accessors;
- the lock after three agents edited it;
- the viewer's NaN bounds.

Scripts and evidence are in `/tmp/claude-1000/s/849064033906/scratchpad/forge-critic-tech3/`:
- `fork/`: a scratch copy of the forge.
- `scenestats.mjs`: draw calls, bytes and bounds per mesh.
- `nan2.mjs` and `nan3.mjs`: trace the NaN to its line in GLTFLoader.
- `propnan.mjs`: NaN transforms in every prop.
- `repack.mjs` and `rvn-fixed.glb`: the scene with the pivot key renamed.
- `bench.html` and `runbench.mjs`: headless Chromium, Three r187, the game camera, six variants.
- `tamper.sh`: lock tampers.
- `scenebreak.mjs`: bad scene specs.
- `sparsebreak.mjs`: bad morph and sparse data.
- `bl_vc.py`: Blender's vertex-colour wiring and light import.

The draft budget check is in the forge at `critique/round3-tech/scene-budget.mjs`.

## 1. Verdict

**Score: 7/10**, the same as round 2 (round 1: 6, round 2: 7).

Most of the round-2 list really is fixed:
- **Lock v2.** All three round-2 tampers fail `lock:check` again after three agents edited the tree. A style edit names 138 outputs to rebuild.
- **Clips.** The channel sets are uniform: Blender plays both libraries back to back at 0.000 and 0.001 mm.
- **Credits and contracts.** Credits reach every third-party glb, the scene included. Root motion is honest, and the contract references are checked in the build.
- **Validator.** It reads sparse accessors and caught 6 of my 10 morph breakers.
- **Runs.** `npm test`: 571 tests, 570 pass, 1 skipped (`FORGE_BLENDER_TEST`). The Blender smoke test imported 89 files with 0 issues.

It does not go up, for three reasons:

1. **The forge's own extras break the loader the forge recommends.**
   - Three r187's `GLTFLoader` reads `extras.pivot` as its own pivot field (`validate/vendor/GLTFLoader.js:4390-4409`). The forge writes the pivot's *name* there, a string.
   - Every hinged node therefore gets a NaN position. That is **12 props, with 12-86% of their triangles**, and every door, vault slab, cabinet door and locker door in the scene.
   - This is the real cause of the viewer's "NaN bounds" and its black frame. The viewer patch hides the symptom, and those doors are still invisible.
   - The consumer test (TI2-1) passes on all of these files, because it counts triangles and never checks a transform.
2. **The first scene is about 3 times over any sane draw-call budget, and nothing measures it.**
   - 788 draw calls in the main pass, from 192 unique primitives.
   - Six shadow-casting punctual lights (five of them cube maps) take it to 4,760 calls and 1.16M triangles a frame.
   - The three characters are never culled, so they make up about 80% of the shadow triangles.
3. **Scenes sit outside the forge's own contracts.**
   - They are outside the lock. A stale scene *skips* its byte test instead of failing.
   - The scene drops the hand poses and turns sparse morphs into 3.2 MB of dense data.
   - The build accepts racks placed outside the window or floating, and patrols through walls.

## 2. Round-2 re-verification

| id | status | evidence |
|---|---|---|
| T2-1 scale | **fixed** | The manifest has `conventions.metresPerTile: 1`. The speed-band tests pass. |
| T2-2 child nodes vs the game | **half** | The forge-side consumer test exists, but it cannot see transforms (T3-1). The game loader switch is still waiting for the owner, and with today's pivot key, switching would hide every door. |
| T2-3 lock pins bytes only | **fixed (round-2 scope)** | `tamper.sh`: door state table, exit 2 (`manifest.json: bytes changed`); 9 m collider, exit 2; `walk.json` arm edit, exit 2 (`rebuild anim/humanoid-v1.glb, manifest.json, CREDITS.md`). A `lowpoly-soft` edit names 138 outputs; a `bases/` edit names the characters. **New gap: scenes (T3-4).** |
| T2-4 licences | **fixed** | `asset.copyright` is on the characters, the libraries **and the scene** (the CMU NSF line plus Quaternius CC0). |
| T2-5 imported library | **fixed** | In the manifest and the lock; `validate:gltf` covers it (89 files, 0 issues). |
| T2-6 channel sets | **fixed** | Smoke test: FK worst 0.000 mm over 16 clips and 0.001 mm over 36; back to back 0.000 and 0.001 mm. |
| T2-7 in-place with travel | **fixed** | `clips-imported/knocked_down.json` has `"mode":"root"`. |
| T2-8 unchecked references | **fixed** | `build-guards` tests (standIn, proxy, collider node and bounds, no-op swaps). |
| T2-9 clip lists | **fixed** | Hard test; `npm test` todo 0. |
| T2-10 engine kits | **half** | Unreal goals are generated, not run. The Unity `.ht` is marked unverified. **Still no shoulder or toe bones** (the rig has 18 bones, none of them shoulders), and Godot needs shoulders. |
| T2-11 smoke skips libraries | **fixed** | 89 files, both libraries evaluated, and the smoke test no longer writes the lock. |
| T2-12 retired files | **fixed (by skipping)** | `validate:gltf` exits 0 and lists 9 skipped files; the files are still on disk. |
| T2-13 bowtie, palette pattern | **fixed** | Test 13, "a self-crossing extrude profile is refused (T2-13)". |
| T2-14 hub export | **half** | Unchanged from the fix log: three scripts, orphans kept, two copies of each file. |
| T2-15 hard-coded game path | **fixed** | `FORGE_GAME_DIR` with a relative default. |
| T2-16 IBM and texture refs | **fixed** | Validator rules plus tests. |
| T2-17 character footprint | **not fixed** | All four characters still have `footprint.w 2.1`, the T-pose span. The manifest has no capsule; only the targets carry `colliderRadius`. |
| T2-18 slide before the lock | **fixed** | `gate.warnings` are printed (walk 227 mm, sneak 312 mm, ...). |
| TI2-1 consumer test | **half** | Exists, but checks only triangles and names. `ok 81 - consumer: cabinet.hide.glb loads through GLTFLoader` passes while 60% of its triangles have a NaN world matrix. |
| TI2-2 SPDX provenance | done | No `reuse lint` (not installed). |
| TI2-3 action keys | **mostly done** | Lock v2 has `files`, `inputs` and `actions`. No incremental skip; scenes not covered. |
| TI2-4 channels, bind clip, root motion | **half** | No `bind` or RESET clip. |
| TI2-5 shoulders, Godot import | not done | — |
| TI2-6 Unity avatar script | not done | — |
| TI2-7 out-web | not done | Needed more now (TI3-3). |
| TI2-8 Khronos validator | not done | Owner install. |

Count:
- T2 items (18): 14 fixed, 3 half (T2-2, T2-10, T2-14), 1 not fixed (T2-17).
- TI2 items (8): 1 done (TI2-2), 1 mostly done (TI2-3), 2 half (TI2-1, TI2-4), 4 not done.

## 3. New findings

Severity: High / Med / Low. Size: S (under 2 h), M (half a day), L (more).

| id | finding | evidence | fix | sev | size |
|---|---|---|---|---|---|
| T3-1 | **`extras.pivot` collides with Three's own pivot field, so hinged parts get NaN transforms in Three r187 (the forge viewer's and the game's version).** This is the cause of the scene's NaN bounds and the black frame. The viewer now skips those meshes, which hides the doors instead of fixing them. | `engine/gltf.mjs:108` writes `extras: { pivot: n.name }`. `GLTFLoader.js:4392`: `if (node.userData.pivot !== undefined && children.length > 0) { node.pivot = new Vector3().fromArray(pivot); node.position.x -= pivot[0] ...`, and with the string `"leaf"` this gives NaN (traced in `nan3.mjs`). In the scene: `door_ante_w-leaf`, `door_vault-slab`, `door_cage-leaf`, `cabinet_passage-door_l/r` and `locker_ante-door` all have position NaN. Props (`propnan.mjs`), triangles under a NaN matrix: gate.chain 86%, door.vault 73%, van.doors 71%, cabinet.hide 60%, locker.taped 56%, door.basic 41%, shutter.roll 41%, lift.basic 36%, locker.hide 31%, fuse.box 25%, light.switch 16%, server.rack.hi 12%. With the key renamed (`repack.mjs`), there are 0 NaN nodes, and draw calls drop from 5,962 to 4,760, because NaN bounding spheres are never culled. Blender is unaffected (0 NaN objects). | Move every forge extra under one namespace: `extras.forge = { pivot, node, id, socket, ... }`. Plain keys like `pivot`, `id` and `vfx` can be taken by loaders. Add to the consumer test: every node's world matrix must be finite and equal the forge's own TRS within 1e-5. Add a validator rule, `FORGE_EXTRAS_RESERVED` (keys that Three or Blender read: `pivot`, and `targetNames` must match the target count). Update `viewer/index.html:112-120` and `tools/readability/room.html:67`. Make the viewer's NaN skip a visible error, not a silent skip. | **High** | S |
| T3-2 | **The scene has no performance contract, and it is over by about 3x in the main pass and about 8x with shadows.** | `scenestats.mjs`: 241 mesh nodes, 788 primitives drawn per pass from 192 unique primitives, 75 materials, 71,544 triangles. Walls: 341 draws (54 copies of the 1 m segment at 4 primitives each, plus 25 `_upper` nodes at 5). Floors: 173 draws, one per tile. **Walls and floors are 65% of the draws.** Three r187 measurements in headless Chromium, game camera, SwiftShader (ms are relative only), `bench.html`: as shipped, 5,962 calls, 1.205M triangles, 46 ms. Pivot fixed: 4,760 calls, 1.16M triangles, 29 ms. Torch spot as the only shadow: 845 calls, 103k triangles, 5.2 ms. Static meshes merged per material plus the spot only: **165 calls**, 124k triangles, **3.2 ms**. Merged per material with all point shadows: 1,980 calls but **1.9M triangles**, because one bounding box over the whole room defeats per-face shadow culling. The skinned characters have `frustumCulled = false` (`scene-player.js`), so 36 primitives draw in all 31 shadow passes: about 1,100 draws and about 0.93M of the 1.16M triangles. | TI3-1 (budget check), TI3-2 (merge by room cell), T3-3 (shadow flags), and character bounds in place of `frustumCulled = false`. | **High** | M |
| T3-3 | **The file does not say which lights cast shadows, and each engine guesses differently.** | `bl_vc.py`: Blender imports all 7 lights with `use_shadow True`. Godot's `GLTFLight` has no shadow property (class docs: color, intensity, type, cone angles, range), so imported lights get Light3D's default, which is off. Three leaves `castShadow` off; the forge viewer turns it on for every punctual light at 512². KHR_lights_punctual has no shadow field. | Scene spec `lights[].castShadow` (default false for point lights), written as `extras.forge.shadow` on the light. The budget allows at most 2 shadow lights, and point lights count as 6 passes each. The viewer and the kits read the flag. | Med | S |
| T3-4 | **Scenes are outside the lock, and a stale scene passes `npm test`.** | `tamper.sh`, all with `lock:check` exit **0**: rack moved in `scenes/records-vault-night.json`; a BIN byte flipped in `out/scenes/records-vault-night.glb`; `scenes.json` triangles set to 1; ambient in `scenes/lighting/night.json` set to 99; `engine/scene-cli.mjs` edited. `forge.lock.json` lists only `schema/scene.schema.json` among its scene-related paths. In `validate/scene.test.mjs`, a spec edit or any rebuilt prop turns "rebuild is byte-identical" into **SKIP** and the suite stays green. Only the byte flip fails the scene test. | Lock v2 pins `out/scenes/*`, plus `scenes/**`, `scenes/lighting/*` and `scene-cli.mjs` as inputs with action keys. A stale scene **fails** unless `FORGE_ALLOW_STALE=1` is set locally. | Med | S |
| T3-5 | **The scene drops the hand poses and turns the sparse morphs dense.** | `scene-cli.mjs:105-116` copies sparse accessors densely: morph data is 224 KB sparse in `civilian.basic.glb` and **3,235 KB** in the scene, 57% of its 5.5 MB. The scene loop has `rotation 55, translation 7, scale 1` channels and **no `weights`**, so every character keeps the default relaxed hands: no torch grip, no strap grip, no fists. Only `character-player.js` applies `extras.hands`, and `scene-player.js` doesn't. | Keep accessors sparse, rotating only the sparse values for placement. Write a STEP `weights` channel per character from each clip's `extras.hands` (Three, Blender and Godot all animate morph weights). Test that the guard's right-hand grip weight is 1 while `hold_torch_R` plays. | Med | S |
| T3-6 | **Scene placement checks are thin.** | `scenebreak.mjs`. **Built**: a rack outside the 13x11 window (x 12); two racks on the same spot; a rack floating at y 3; a patrol waypoint inside the vault (through the wall); a 1e6 cd point light; 40 extra shadow lights; 200 extra racks (124k triangles). **Refused correctly**: unknown asset, state, clip or socket; speed 9 m/s; a duplicate id; spot inner ≥ outer. The "inside the window" check covers only patrols, and only in the test. | In the build: placements inside `source.window`; y = `floorTop` unless the placement says `mount`; collider overlap from the existing `*.physics.json`; patrol segments tested against wall and prop colliders in 2D; intensity ranges per light type; the TI3-1 budget as a refusal. | Med | S |
| T3-7 | **Baked `COLOR_0` is not shown in Godot by default.** The README says an engine that ignores vertex colours "still gets the right flat colours, only unshaded". That is true, but Godot is a target. | Godot docs and forums: glTF vertex colours are imported but shown only when the material enables *Vertex Color > Use As Albedo*. Blender, measured: a Color Attribute node into a Mix node into Base Color on every material. Three: `GLTFLoader` sets `vertexColors`. Unity glTFast and Unreal Interchange: not verified (memory: the glTFast shaders apply vertex colour; Unreal needs a Vertex Color node in the material). | A Godot post-import script in `kits/godot/` that sets `vertex_color_use_as_albedo` (and the shadow flags from T3-3). A README table of what each engine keeps by default. | Med | S |
| T3-8 | **`COLOR_0` costs 25% of the prop bytes; the bevel costs 22% more triangles; the chamfer highlight is clipped where the camera looks.** | 68 props: `COLOR_0` is 751 KB of 2,960 KB, stored as VEC3 float. With `shade` removed: 2,262 KB. Bevel on vs off: 44,262 vs 36,194 triangles (+8,068, +22%), within the class caps. Determinism is fine (hash jitter, values rounded to 1e-4; 166 "deterministic" tests pass). `edge: 1.18` times k ≥ 0.85 is clamped to 1, so the lighter chamfer vanishes over roughly the top quarter of each asset: the tops the iso camera sees. | Store `COLOR_0` as normalized `UNSIGNED_BYTE` VEC4 (allowed by core glTF): about 250 KB, saving about 500 KB. Leave headroom for the edge tint: cap the gradient top at 0.85 and fold the rest into the base colour, or let the edge tint lighten the base colour instead of `COLOR_0`. | Low-Med | S |
| T3-9 | **The validator misses mesh-level morph rules.** | `sparsebreak.mjs` caught 6 of 10: NaN values, non-increasing indices, count 0, wrong min/max, values out of range, and an out-of-range index (reported as `..._NON_INCREASING`; Khronos uses `ACCESSOR_SPARSE_INDEX_OOB`). **Missed:** `mesh.weights` length ≠ target count (Khronos `MESH_INVALID_WEIGHTS_COUNT`); primitives with unequal target counts (`MESH_PRIMITIVES_UNEQUAL_TARGETS_COUNT`); one primitive's target missing `NORMAL`; `extras.targetNames` length wrong. The placeholder `sparse.count: 1` with zero values on non-hand primitives is valid and cheap. | Add the two Khronos codes, a rule that the target attribute sets match across primitives, and `FORGE_TARGET_NAMES` (length and uniqueness). Split the OOB code. | Low-Med | S |
| T3-10 | **`validate:gltf` skips scenes, and the plain validator fails them.** | `node validate/gltf-validate.mjs out/scenes/*.glb`: 6 errors (`FORGE_BONE_TRANSLATION_TRACK` on `guard_sable-root/hips` and the others) and 1 warning. Only `validateScene` reads scene names in scene terms. The npm script's glob leaves out `out/scenes/`. | The validator detects a scene (`asset.generator` ends in "scene", or `extras.forge.scene`) and applies the scene reading. Add `out/scenes/*.glb` to the npm script. | Low | S |
| T3-11 | **Characters have no usable bounds.** T2-17 is still open, and the scene viewer turns off culling for skinned meshes because their bind-pose bounds are stale. That turns off culling in all 31 shadow passes too (T3-2). | Manifest `footprint.w 2.1` on all four characters; `scene-player.js`: `if (o.isSkinnedMesh) o.frustumCulled = false`. | Write `extras.forge.bounds` (the union over every clip the character plays) on each skinned mesh node, plus a capsule from the targets. The viewer sets `geometry.boundingSphere` from it; Godot sets `custom_aabb`. | Low-Med | S |

## 4. Scene performance contract (proposal)

The game camera is orthographic at a fixed zoom, so screen-space LOD buys little. Draw calls and shadow passes are what cost. The numbers below are a starting point for a low-end laptop iGPU at 60 fps in WebGL; re-measure in the game once the loader switch lands.

| metric (per scene window, about 13x11 tiles) | budget | records-vault-night today | after TI3-2 plus shadow flags (bench) |
|---|---|---|---|
| main-pass draw calls | ≤ 250 | 788 | 165 total |
| draw calls including shadows | ≤ 600 | 4,760 (Three) / 4,423 (estimate) | 165 |
| main-pass triangles | ≤ 150k | 71.5k | 72k |
| triangles including shadows | ≤ 400k | 1.16M | 124k |
| materials | ≤ 48 | 75 | 75 (TI3-4 brings this to about 10) |
| shadow-casting lights | ≤ 2 | 6 (viewer) / 7 (Blender) | 1 |
| shadow passes (point 6, spot 1, sun 1 per cascade) | ≤ 8 | 31 | 1 |

**Whether glTF and the engines keep each lever:**

| lever | in glTF | Three r187 | Blender 5.3 | Godot 4 | Unity (glTFast) | verdict |
|---|---|---|---|---|---|---|
| **merge static meshes per room cell and material** | core | kept | kept | kept | kept | **do it** (TI3-2) |
| shared meshes (what the scene has today) | core | geometry shared, still one draw per node | linked data | shared resource, one draw per instance [memory] | SRP batcher helps CPU only [memory] | keep, but it does not cut draws |
| `EXT_mesh_gpu_instancing` | the spec says files "should specify it in `extensionsRequired`" (no non-instanced fallback) | supported (`InstancedMesh`) [memory] | imported as objects sharing mesh data (manual) | unverified; memory says unsupported | supported [memory] | **out-web only**, since it breaks the forge's never-required rule (TI3-3) |
| light shadow flag | no field; `extras` only | app sets `castShadow` | imports every light with shadows on (measured) | `GLTFLight` has no shadow property, so off | — | `extras.forge.shadow` plus kit scripts (T3-3) |
| LOD | `MSFT_lod` (optional) | not read by `GLTFLoader` [memory] | — | generates mesh LODs on import [memory] | — | **skip for now**; the `proxy` / `form: play` tier is already the far LOD |
| one material per asset via `COLOR_0` | core | kept | kept (Mix node) | needs Use As Albedo (T3-7) | [memory] kept | do it after T3-7 (TI3-4) |

**Budget check built:** `critique/round3-tech/scene-budget.mjs` (draft, not wired into the build).
- It reads the glb alone and counts main-pass draws, triangles and materials.
- It estimates shadow passes by culling casters per light the way Three does: the range sphere, the cube faces against the bounding sphere, the spot frustum, and skinned meshes unculled.
- Calibration: `--shadows viewer` estimates **4,423 calls and 1.17M triangles**, against 4,760 and 1.16M measured in Three r187, so within about 10%.
- Today it exits 1 (main draws 788, materials 75, and with shadows 31 passes).
- `--shadows extras` reads the proposed per-light flag. `--budget file.json` overrides the numbers.
- Wire it into `scene-cli` as a refusal, and write the figures into `scenes.json`.

## 5. Improvements

| id | improvement | real practice | fixes | effort | impact |
|---|---|---|---|---|---|
| TI3-1 | **A scene performance budget in the build**: the checker above, with numbers in `scenes.json`, refusal above the budget, and `--allow-over` for a debugging scene. | Unity and Unreal per-platform draw-call budgets; the meshoptimizer docs on reducing draw calls | T3-2, T3-6 | S | High |
| TI3-2 | **Static batching in the scene builder, core glTF only.** Merge static kit and props per room cell (for example 4x4 m) and per material. Keep separate: pivots, cut `_upper` nodes, `sig.*` signals, interactables and anything named in the spec. Record `extras.forge.instances` (the index ranges for each placement id) so gameplay can still find a crate. Chunking matters: merging the whole room raised shadow triangles to 1.9M. | gltfpack's default "meshes on non-animated nodes can be merged" with `-kn` (keep named nodes); glTF-Transform `flatten` → `dedup` → `join({ keepNamed: true })`, which skips skinned and instanced nodes | T3-2 | M | High |
| TI3-3 | **`out-web/` with instancing and compression** for the Three game and the hub: `gltfpack -mi` (`EXT_mesh_gpu_instancing`) plus meshopt plus quantisation, `-ke` to keep extras and `-kn` named nodes. `out/` stays core and never-required. | meshoptimizer `gltfpack` (`-mi`, `-kn`, `-km`, `-ke`); glTF-Transform `instance()`; the EXT_mesh_gpu_instancing README ("should specify it in `extensionsRequired`") | TI2-7, T2-14, T3-5 | M (owner OK for a free install) | Med-High |
| TI3-4 | **One lit material per asset, colour in `COLOR_0`**: base colour times shade, baked into normalized-byte vertex colour, so each static asset is one primitive. Swap slots (`materialStates`) and emissive, transparent and decal slots stay separate primitives. About 192 primitives become about 70, and 75 materials about 10. | glTF-Transform `palette()` (the texture form of the same idea); KayKit's gradient atlas | T3-2, T3-8 | M | Med |
| TI3-5 | **Engine import scripts that read the forge extras**: in Godot, an `EditorScenePostImport` that sets `vertex_color_use_as_albedo`, the light `shadow_enabled` from `extras.forge.shadow`, and `custom_aabb` from `extras.forge.bounds`; the same three in a small Three helper used by the viewer and the game. | Godot glTF extras import as metadata [memory]; GLTFLight class docs | T3-3, T3-7, T3-11 | S | Med |
| TI3-6 | **Namespaced extras and a transform-aware consumer test**: all forge keys under `extras.forge`, and the consumer test compares every node's world matrix in GLTFLoader with the forge's TRS. One rule closes this whole class of bug. | glTF 2.0 spec: `extras` is application-specific, so share it carefully; Three's `userData.pivot` (r18x) is the proof | T3-1 | S | High |

Not recommended: LODs in the file (fixed iso zoom; Three ignores `MSFT_lod`), or a decimation pass on props (the triangles are not the problem, at 71.5k).

## 6. Owner questions

1. **Rename the forge extras to `extras.forge.*` now? This changes the contract for the viewer, the readability room and later the game.** Recommendation: yes, before any `forge-sync` and before the GLTFLoader switch. Without it, the switch the forge asked for hides every door.
2. **Shadow policy: only the guard torch (spot) and at most one more light cast shadows, and lamps stay unshadowed?** Recommendation: yes. Point-light shadows cost 6 passes each, and the stylised night reads through the light pools, not lamp shadows.
3. **Accept the starting budget (250 main draws, 600 with shadows, 400k triangles, 2 shadow lights) until it is measured in the game?** Recommendation: yes, and re-measure on the owner's slowest machine once the iso view loads scenes.
4. **Allow installing gltfpack or glTF-Transform (free, MIT) for an `out-web/` variant with instancing and meshopt?** Recommendation: yes, after TI3-2. It roughly halves the bytes and is the only place `EXT_mesh_gpu_instancing` fits.
5. **Move static kit colour into `COLOR_0` with one material per asset (TI3-4)?** Recommendation: yes, for walls, floors and trims first. Keep per-slot materials where `materialStates` swap them.

## 7. Top 5

1. **T3-1 / TI3-6:** namespace the extras and give the consumer test world matrices. Twelve props and every scene door are invisible in the forge's own target loader today.
2. **T3-2 / TI3-1 / TI3-2:** a budget in the scene build, then static merging by room cell. The bench goes from 4,760 to 165 calls.
3. **T3-3 / T3-11:** a shadow flag per light (≤ 2 casters), and bounds for skinned meshes in place of `frustumCulled = false`.
4. **T3-4:** put scenes into lock v2 and make a stale scene fail, not skip.
5. **T3-5:** keep morphs sparse and animate hand-pose weights in the scene loop. That saves 3 MB and brings back the torch and strap grips.

## Commands run

- `npm test`: 571 tests, 570 pass, 1 skipped (`FORGE_BLENDER_TEST`), 3.3 s.
- `npm run lock:check`: `out/ matches forge.lock.json` (0.27 s).
- `npm run validate:gltf`: 89 files, 0 issues (9 retired files skipped). On `out/scenes`: 6 errors and 1 warning (T3-10).
- `npm run smoke:blender`: Blender 5.3.1, 89 files imported, 0 issues. Main library FK 0.000 mm over 16 clips; imported library 0.001 mm over 36. 11 s.
- `npm run smoke:scenes`: 1 scene, 0 issues (318 objects, 7 lights, 2 cameras, 1 armature with 54 bones, 3 skinned meshes, 1 action). It checks counts only, not transforms, shadows or vertex-colour wiring.
- One headless Chromium run (SwiftShader, about 1 minute, closed). One extra short Blender run (`bl_vc.py`).
- Web (6 reads):
  - the Khronos EXT_mesh_gpu_instancing README;
  - meshoptimizer.org/gltf (gltfpack flags);
  - a search on Godot vertex colours (docs: Use As Albedo);
  - Godot GLTFLight class docs (no shadow property);
  - a search on glTF-Transform `join`, `instance` and `palette` (keepNamed, skips instanced and skinned nodes);
  - Blender glTF manual (EXT_mesh_gpu_instancing import as shared-mesh objects).
- Items marked [memory] were not verified this round.
