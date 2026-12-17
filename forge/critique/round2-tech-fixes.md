# Round 2 tech fixes

Fix log for `critique/round2-tech.md`. Owner rule: go with the critic's recommendations. Limits while the owner is away: no game repo edits, no installs, no deletes, shoulder bones left to the next character or animation pass.

**State at hand-off:** `npm test` 531 pass, 1 skipped (`FORGE_BLENDER_TEST`), 1 todo (T2-9 character clip lists). `npm run validate:gltf` exits 0 (88 files, 9 retired skipped). Blender smoke: 88 files imported. Both libraries match the forge FK to 0.001 mm, and so does back-to-back playback.

`lock:check` was green when I wrote the lock. The character polish agent then edited `backends/blender/build_character.py`, and the lock now reports it, naming the 12 character outputs to rebuild. This is the T2-3 behaviour working, not a defect. The character pass relocks after its rebuild.

In the same smoke run, `player.basic.glb` had 10,330 triangles against 9,918 in the manifest. The character agent was rebuilding it at that moment (20:00:50); a later `npm test` passed with the glb and the manifest in agreement.

## Fixed

| id | what changed |
|---|---|
| T2-1 | **1.0 m per tile forge-wide.** `tools/make-targets.mjs --metres-per-tile 1.0` regenerated the targets. Civilian walk now plays `walk` (1.157×) and civilian run plays `jog` (1.031×). All 10 gaits are in band, 0.818-1.157×. The manifest `conventions.metresPerTile: 1` is in the schema as a const. `speed-band.test.mjs` asserts that the targets, the conventions and every `snap.grid` agree. The README no longer says 1.25 anywhere (the 0.8-1.25 band is unrelated). |
| T2-3 / TI2-3 | **Lock v2** (`engine/lock.mjs`). `files` pins every glb, both manifests, every physics sidecar, `CREDITS.md` and the imported library. `inputs` pins specs (retired ones too), palettes, styles, schemas, targets, characters, bases with their source `.gltf`, `.bin` and hair files, rigs, `clips/`, `clips-imported/`, the retarget jobs with their BVH and glb takes, and the engine, Blender and retarget code. `actions` holds one key per output. In a scratch copy, the critic's three tampers were all caught: the door state table, the 9 m collider and the `walk.json` arm edit. The drift message names what to rebuild. A check takes 0.2 s. |
| T2-11 (lock) | `blender-smoke.mjs` no longer writes the lock. It reports a Blender version mismatch, and only `npm run lock` records the version. |
| T2-4 / TI2-2 | `engine/provenance.mjs` adds three things. (1) glTF `asset.copyright` in every glb with third-party data: the three base-body characters and both libraries. It names the library, the SPDX id and the URL, plus the CMU NSF line where CMU takes are used. (2) Manifest `provenance`: a list per character and a record per library clip, `{origin, library, spdx, file, sha256, take}`, with spdx `CC0-1.0` or `LicenseRef-CMU-Mocap`. (3) `out/CREDITS.md`, generated on every build, carries each credit line and where it is used. It is copied to the hub. `tools/stamp-provenance.mjs` brought the existing Blender outputs up to date without a rebuild. `reuse lint` was not used (not installed). |
| T2-5 | The imported library is now an `animationLibraries` entry with `imported: true`. It is in the lock and the CREDITS, and has its own test file, `validate/imported.test.mjs`. Scene and skin are named `humanoid-v1_imported`, with no dot. The builders and `build-anim.mjs` key libraries by file, so a rig can have both. `character.test.mjs` skips it, because it has its own tests. |
| T2-6 / TI2-4 (channels) | Every base clip in both libraries keys all 18 rotations plus `root.t` and `hips.t`, constant where unused (`engine/character.mjs keysTranslation`, also used by `retarget-library.mjs`). Both libraries were rebuilt (Blender, one process each). A test asserts the identical channel sets. The Blender smoke plays the base clips back to back without a reset: the worst error is 0.000-0.001 mm, against 75.7 mm before. |
| T2-7 | The clip schema gains `rootMotion.mode: "root"` with a `delta`. `retarget-clean.mjs` marks any clip whose root spans 1 cm or more. Tracks are unchanged, which was checked byte-for-byte against a backup. `knocked_down` (delta [-0.25, 0, -1.05]), `look_around`, `look_around_B`, `startled`, `pickup_floor` and `pickup_table` are now `root`. The library extras and the manifest carry `rootMotion` and `delta`. A test holds both `clips/` and `clips-imported/` to the rule. |
| T2-8 | `engine/lint.mjs checkContract` runs in the build, so the build now refuses: a `standIn` that is not in `vfx/`; a `proxy.id` that is missing or is the asset itself; a collider node that is neither the root nor a pivot (cut nodes excluded); a collider more than 0.25 m outside the footprint, with the pivot chain applied in the rest pose; and a material swapped for itself. All 69 specs pass. The breaker cases are in `build-guards.test.mjs`. |
| T2-11 | The smoke test now imports both libraries. It evaluates every action at 3 frames from the rest pose and compares it with the forge FK (1 mm tolerance), then plays the base clips back to back to catch pose leaks. Bone sockets are checked at their rest world position. The scene runs at 30 fps during import. |
| T2-12 | `validate:gltf` skips any glb whose spec is a `{retired}` stub and lists what it skipped. It now also covers `out/anim/`. Exit code 0. No files were deleted. |
| T2-13 | Extrude profiles are checked for self-crossing (`selfCrossing` in the preflight, so the bowtie is refused). `spec.palette` and `spec.style` have the pattern `^[a-z][a-z0-9-]*$`. |
| T2-15 | `make-targets.mjs`: `FORGE_GAME_DIR`, or `--game`, with the relative default `../llm-stealth/game`. Each game block is cut at its own closing brace, so a missing key can't be read from the next block. The speed-band test skips on that path instead of a hard-coded one. |
| T2-16 | The validator adds `FORGE_IBM_NOT_REST` (IBM × joint rest world = identity within 1e-4) and `UNRESOLVED_REFERENCE` for texture indices. Both are in `gltf.test.mjs`. |
| T2-18 | The plausibility gate writes `gate.warnings` when the feet slid more than 60 mm before the lock (scaled above 1.35 m/s). The imported test prints them: walk 227 mm, sneak 312 mm, sneak_sidestep 259 mm, sneak_slow 134 mm. |
| T2-10 (Unreal, Unity) | `make_ik_rig.py`, generated by `make-kits.mjs`, adds goals (`add_new_goal(goal, end bone)`) and raises an error when neither `set_retarget_root` nor `set_pelvis` exists, or when a goal or chain is refused. Not yet run in an editor. The README marks the Unity `.ht` as **unverified, FBX route only**. |
| TI2-1 | `validate/consumer.test.mjs` runs Three r187's `GLTFLoader`, copied from `llm-stealth/packs/art3d/vendor` into `validate/vendor/` with its MIT licence and its imports pointed at `viewer/vendor`. All 69 props, 4 characters and 13 VFX reach exactly the manifest's triangles through the scene graph. Every named node, socket and cut node is found, and the skinned joints and the clips with their durations match. The diagnostic reports that 43 files would lose geometry under a root-mesh-only loader: 30 props and all 13 VFX. |

## Half

| id | what is done / what is left |
|---|---|
| T2-2 | The forge side is done (TI2-1). The game loader switch to GLTFLoader, and `forge-sync` refusing failed files, wait for the owner (the game is frozen). |
| T2-9 | Each gait's clip and overlays must be in the built main library: done, a hard test. Each character's own clip list: a `todo` test, because characters are the polish agent's files. Missing: guard `walk_brisk`, `hand_belt_L`, `walk_cautious`; civilian `hold_strap_L`; player `drag_body`. |
| T2-14 | The hub wrappers carry `{sha256, glbBase64}`. The character exporter takes every library from the manifest and copies `CREDITS.md`. Still left: three scripts, orphans not removed (deleting is blocked), each model stored twice. |
| T2-17 | The targets now hold `colliderRadius` (the game's mover radius, 90/256 × 1.0 = 0.35 m). Character footprint and capsule radius live in `characters/*.json`, which is the polish agent's area. |
| TI2-4 | Uniform channels and honest root motion are done. A `bind`/RESET clip per library is not: a T-pose clip in `clips/` would trip the knee-floor and pose tests. Godot builds RESET on import, and Three and Blender can restore the rest from the skeleton. |
| T1-8 | Character and library entries now carry `provenance` and are covered by lock inputs and action keys. They still have no per-entry `inputs`/`engine` fields like the props. |

## Deferred

| id | reason |
|---|---|
| T2-10 / TI2-5 (shoulders, toes) | The character polish agent is editing characters; this goes to the next character or animation fixer. |
| TI2-6 | Unity avatar builder script: needs Unity to verify. |
| TI2-7 | out-web (gltf-transform or gltfpack): needs installs. |
| TI2-8, TI-9 | Khronos validator and Godot import: owner questions (installs). |
| Incremental build skip | The action keys exist; skipping unchanged outputs is not wired in yet. |

## Contract changes (for consumers and the migration scribe)

- `out/manifest.json`:
  - `conventions.metresPerTile: 1`;
  - `characters[].provenance[]`;
  - `animationLibraries[]` keyed by file, with `imported`, `provenance` (library ids) and `clips[].provenance`, plus `clips[].rootMotion: "root"` and `delta` for one-shots that travel;
  - the imported library is listed.
- glb `asset.copyright` on third-party content. New file: `out/CREDITS.md`.
- Every base clip keys `root.translation` and `hips.translation`. The main library's bytes changed, but no pose changed (FK identical).
- Clip schema: `rootMotion.mode` is `in-place` or `root`, plus `delta`.
- Targets: `metresPerTile: 1` and `colliderRadius`. Civilian walk plays `walk`, civilian run plays `jog`.
- `forge.lock.json` is version 2: `files`, `inputs` and `actions`. The smoke test is read-only.
- The build refuses unresolved `standIn`, `proxy` and collider references, out-of-footprint colliders, no-op swaps and bowtie profiles.
- Validator: `FORGE_IBM_NOT_REST`, texture `UNRESOLVED_REFERENCE`. `validate:gltf` skips retired files and covers `out/anim/`.
- The imported scene and skin are named `humanoid-v1_imported`.

## Side effect to flag

- `schema/character.schema.json` was rewritten by a Python load-and-dump that changed nothing in it. Its content is identical, but its whitespace layout changed (19,542 bytes, was 18,726). No backup of the old layout exists.
