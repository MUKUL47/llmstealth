# Round 3 tech, performance and scene fixes (2026-12-17)

Fixer for `critique/round3-tech.md` (T3-n, TI3-n), the scene items in `round3-art.md` and `round3-anim.md`, and the owner's 41 fps report. Goal: a steady 60 fps on an AMD 780M iGPU. Owner questions were answered with the critic's recommendations.

## For the map-to-scene agent (whole levels)

- **Flag:** `"budget": { "tier": "level" }` in the scene spec. Limits: 2500 main draws, 5000 with shadow passes, 1.2M main triangles, 3M with shadows, 96 materials, **2 shadow lights (never raised)**. Numeric fields next to `tier` override single limits (`"budget": { "tier": "level", "mainDraws": 3000 }`). Without the flag a scene gets the `room` tier and a whole level is refused (exit 1; `--allow-over` writes it anyway for measuring).
- **Merge** is on by default (`"merge": { "enabled": true, "cell": 4 }`). Static pieces merge per 4 m cell, material, cut rooms and shadow flag, so each cell is one small node that Three (and any engine) frustum-culls on its own; this scales with level area. `"merge": false` on a placement keeps it separate.
- **Rooms:** give `rooms: [{ id, rects: [{ x, z, w, d }], label }]` and `focus` for cut-away by room; cut nodes get `extras.forge.cutFor`.
- Dry run on your specs, today: `records-vault-full` builds at 524 main draws, 945 with shadows, 404k triangles with shadows, 55 materials, 15.5 MB, which is inside `level` and over `room`. `c1-l2-full` is refused: `character guard_marrow: the patrol runs through switch_ops at 22.50, 2.95` (patrols are checked against blockers, padded 0.12 m). Neither spec sets `budget` yet. Until they are built, `npm test` fails "exported and listed" for both.

## Before and after (records-vault-night)

Measured in headless Chromium (SwiftShader, CPU) at 1600x900 from the game camera, 3 loop times, with `renderer.info`. The iGPU will be far faster in absolute terms; the ratio is what carries over.

| | Before (round 3) | After |
|---|---|---|
| Draw calls per frame (all passes) | 4797-4932 | 341-363 |
| Triangles per frame (all passes) | about 1.17M | 98k-109k |
| Frame time (SwiftShader) | 20-25 ms | 1.9-2.4 ms |
| Shadow-casting lights | 6 (every punctual light, 512²) | 2 (moon 1024² fitted to the window, torch spot 512²) |
| Materials | 75 | 47 |
| File | 5.67 MB | 4.03 MB |
| Build estimator | none | 174 main draws, 320 with shadows, 50.6k main triangles, 88k with shadows |

Stills: `previews/_r3_scene_before.png`, `previews/_scene_records-vault-night.png`, `previews/_scene_records-vault-night.close.png`.

## Done

| ID | What changed | Proof |
|---|---|---|
| T3-2, TI3-1 | `engine/scene-budget.mjs`: estimates main and shadow draws, triangles, materials and shadow passes from the glb (skinned meshes culled per light by their bounds). The build refuses a scene over budget. Tiers `room` and `level` are described above. Figures and limits are in `scenes.json` `budget`. It also runs as a CLI. | `scene.test` "inside its performance budget" |
| TI3-2 | Static merge per cell, material, cut rooms and shadow flag (66 merged nodes from 667 parts). Pivots that move between states, state-swapped and `sig_*` slots, glowing and transparent materials stay separate nodes. Empty leaves and kit roots are dropped. | `scenes.json` `budget.merged` |
| TI3-4 (scene level) | Opaque untextured slots become a shared white `vc-<finish>` material, with the base colour baked into `COLOR_0`. This holds in merged cells and also in props kept as their own nodes, which brought materials from 79 to 47. | same |
| T3-3 | Shadows are opt-in per light through `extras.forge.shadow` (spec or preset `castShadow`): the moon (night preset) and the guard torch. Placements can set `castShadow: false`. The README has a per-engine default table. | README "Scene performance and stealth contract" |
| T3-11 | Each skinned mesh has `extras.forge.bounds` (`min`/`max` over the loop, `cullCenter` hips, `cullRadius`, padded 0.35 m). The viewer keeps `frustumCulled` on and moves a sphere with the hips each frame. | `viewer/scene-player.js` |
| T3-4 | `forge.lock.json` pins `scenes/<id>.glb` and `scenes/scenes.json`, with action keys over every input the scene read (spec, light preset, scene code, schema, validator, palette, every out/ glb). A stale scene now **fails** the byte test; `FORGE_ALLOW_STALE=1` turns that into a skip. | `npm run lock:check`, `scene.test` |
| T3-5 | Sparse accessors stay sparse. The weights channel is baked when a mesh has hand morphs. The character fixer then moved hand poses into finger bone keys, so today no morphs ship. The test checks both cases. | `scene.test` "hand-pose morphs" |
| T3-6 | Placements must be inside `source.window`. Y is 0 unless `on` (stacked on an earlier placement) or `mount`. Tall footprints may not overlap. Lights are capped at 5000 cd and 120000 lx. Patrols are checked against the window and blockers. Doors whose front faces away from the camera are linted (A3-8). | build refusals |
| T3-10 | `gltf-validate` reads scenes in scene terms (joint names from `extras.forge.joint`, KHR_lights_punctual allowed when not required), and `validate:gltf` now includes `out/scenes/*.glb`. | `npm run validate:gltf`: 107 files clean |
| TI3-5, T3-7 | `kits/godot/forge_import.gd` (EditorScenePostImport, Godot 4.4+ "import extras as metadata") sets vertex colour as albedo on every StandardMaterial3D, light `shadow_enabled` from `extras.forge.shadow`, mesh cast flags, character `custom_aabb` from bounds, and the `forge_cut` group for cut-away nodes. **Not run in a Godot editor.** | file |
| Art: cut by focus room | Spec `rooms` and `focus` (anteroom). A cut node gets `cutFor` = the rooms whose floor it hides, found by sweeping the footprint along the camera's ground direction by height / tan(elevation). The player has `setFocus(id)`, and the viewer has room chips. | `scene.test` "cut-away rooms" |
| Art: silhouettes | Characters carry `extras.forge.outline` (palette `role.*` colour). The player draws a flat copy with `depthFunc: GreaterDepth`, after the set and before the bodies, so the hidden part of a body shows in its role colour. | `scene-player.js` |
| Art: cones clipped by walls | Scene extras `occluders` (walls, closed doors and sight blockers as 2D boxes). Effects with `clip: "walls"` carry `clipFan` (cone) or `clipBeam` (torch). The player rebuilds the cone each frame as a 48-ray fan with a fill and an outline (`viewer/scene-vision.js`, engine-free) and shortens the beam at the first wall. | close still: the cone stops at the cage partition |
| Anim N3-5, NI3-3: cone and torch on the head | `aim: "gaze"`. The build bakes `<id>-gaze` (the floor under the head, head yaw) and `<id>-torch_beam-aim` nodes from FK, so the cone, the beam and the torch spot turn with the head. | `scene.test` head lead ≤ 75° (58.9° in look_around) |
| Anim N3-1, N3-2, NI3-1: patrol | Runs go between pause waypoints. Corners are filleted at speed / turn rate (at least 0.4 m). Accel is 0.4 s and decel 0.45 s; the arc speed is capped by the turn rate. The walk clock is driven by distance and starts on the contact phase that matches the idle's foot. Turns at pauses use smoothstep yaw at ≤ 120°/s (180 with `alert`), or the library's `turn_90_*` clip, slowed until its own peak stays under the cap. All numbers come from the character's manifest `locomotion` (character fixer). | `scene.test` motion; `scenes.json` `motion` |
| Anim NI3-5: tests | `validate/scene-motion.mjs` runs FK over the baked loop with the independent glb reader. Worst root yaw rate: 300 → 120.4°/s (cap 120). Worst planted-foot slide (0.1 s windows): 2.14 → 1.39 m/s. | `node validate/scene-motion.mjs out/scenes/records-vault-night.glb` |
| Viewer | The NaN skip in the scene bounds is gone (pivots render after the `extras.forge` rename); a non-finite transform now throws, naming the node. `loadSeq` and the FPS counter are kept. **V3-14**: `sceneFrame(0)` now runs in `load`, `loadVfx` and `loadCharacter` (and so in `viewerPose`), so the studio look returns before the first frame after a scene. The hub export copies `scene-vision.js`. | stills; not separately rendered after a scene |

## Not done or half

- **TI3-3 `out-web/` with `EXT_mesh_gpu_instancing`**: skipped. It needs `gltfpack` (an install). Merging already cut draws 14x.
- **Foot slide at starts and stops** is 1.39 m/s at worst, in the 0.1 s windows where idle and walk blend. The test bound is 1.5 m/s. Matching the start phase cut starts from 2.95 to about 0.65. Stops are still about 1.2, and the faster 0.4/0.45 s ramps from the contract made them a little worse than 0.5 s. Turning in place on the root drags a planted foot at about 0.3 m/s, because only 90° turns have stepping clips. A real fix needs stop clips or foot IK in the bake.
- **Silhouettes** add one draw per skinned primitive (about 35); the estimator does not count them.
- Materials sit at 47 of 48. Characters take about 35 of those (character fixer's slots).
- **Godot script** and **per-engine shadow table**: from docs and memory, never run in Godot, Unity or Unreal.

## Run

`node engine/scene-cli.mjs records-vault-night`, `node --test validate/scene.test.mjs`, `npm run smoke:scenes` (Blender 5.3.1: 303 objects, 8 lights, 3 skinned meshes, 0 issues), `npm run lock`, `npm run lock:check` (clean). Full `npm test`: 682 of 685 pass, 1 skip; the 2 failures are the unbuilt level specs above. Hub: `node tools/export-hub-scenes.mjs` and `node tools/export-hub.mjs /home/mukul/mukul/llm-stealth/hub/live/forge/`.
