# asset-forge

A spec-driven generator for 3D props, from stylised low-poly to high-detail (5k-20k triangles). An agent (or a person) writes a small JSON spec, the forge builds the mesh deterministically and writes a standard glTF 2.0 binary (`.glb`) plus an engine-neutral manifest. It knows no game and no engine: games bring a palette, and they read `out/`.

The spec format is the product. The builder, the preview renderer and any later backend (Blender) are replaceable implementations of it.

## Requirements

Node 20 or later. No npm packages: the core and the tests use Node built-ins only. The preview renderer needs a Chromium and `playwright-core` (paths below).

## Run

```sh
node engine/cli.mjs                 # build every spec in specs/ into out/ (or: npm run build)
node engine/cli.mjs door.vault      # build one asset
node --test validate/*.test.mjs     # validate out/ against the specs (or: npm test)
node engine/cli.mjs --accept        # pin out/ hashes in forge.lock.json after an intended change (or: npm run lock)
node engine/cli.mjs --check         # exit 2 if out/ differs from forge.lock.json (or: npm run lock:check)
node validate/gltf-validate.mjs out/*.glb   # glTF validator alone (or: npm run validate:gltf; skips retired files)
node validate/blender-smoke.mjs     # import every shipped .glb into Blender headless, FK-check both animation libraries (or: npm run smoke:blender)
node renderers/preview.mjs          # write previews/<id>.png (or: npm run preview)
npm run readability                 # test room at the game camera: previews/_readability_*.png (night, cut, silhouette) and _readability_sizes.json
python3 -m http.server              # then open http://localhost:8000/viewer/ to rotate the assets
```

**The build refuses broken assets.** Before any geometry is made it checks each part (zero-size or degenerate parts and decals, inside-out closed parts by signed volume, fields that do nothing on that part type, repeated path or profile points) and the triangle estimate against a hard ceiling of 200,000 that no spec or style can raise. After building it checks the budget, the style's class cap, the footprint and fill, duplicate sockets, sockets more than 1 m to the side or 0.25 m above or below the footprint without a `note`, and runs the glTF validator. Every message names the spec id and the part path (`$.parts[29].parts[0].parts[6] "handle-plate" (bevelBox): ...`). A refused asset is not written; the rest are. Exit codes: 0 built, 1 one or more refused, 2 bad usage or (with `--check`) lock drift.

**glTF validator.** `validate/gltf-validate.mjs` copies the Khronos glTF-Validator's key rules in pure Node (GLB container and alignment, buffer views, accessor bounds and min/max, attribute formats, index range, unit normals and quaternions, node graph, skins and weights, animation samplers) with the Khronos issue codes, plus this project's own `FORGE_` rules: engine-safe and unique names, explicit `metallicFactor` (0 for non-metal slots), linear colours matching the palette, at most 4 influences, skinned mesh at the scene root with no transform, no bone scale, translation tracks only on `root` and `hips`, looping character clips that end on their first pose. The build runs it on every asset and `validate/gltf.test.mjs` runs it on everything shipped; errors and warnings both fail. If the official validator is installed, `FORGE_GLTF_VALIDATOR=/path/to/gltf_validator node validate/gltf-validate.mjs ...` runs it too.

**Lock and provenance.** `forge.lock.json` (version 2, `engine/lock.mjs`) pins three things, and `npm test` and `npm run lock:check` fail when any of them drifts:

- `files`: the sha256 of every shipped file in out/: every .glb the manifests list (props, characters, both animation libraries, effects), `manifest.json`, `vfx-manifest.json`, every `*.physics.json` sidecar and `CREDITS.md`. A tampered state table, collider or clip list fails.
- `inputs`: the sha256 of every file a build reads: specs (retired stubs too), palettes, styles, schemas, targets, characters, bases and their source meshes (`.gltf` plus its `.bin`, hair extras), rigs, `clips/` and `clips-imported/`, the retarget jobs and the source takes they name (BVH, glb), and the code that makes bytes (`engine/`, `backends/blender/`, the retarget and library tools). A clip edited without rebuilding the library fails, without starting Blender.
- `actions`: per output, one sha256 over its inputs' hashes (a Bazel-style action key). Drift messages name the outputs a changed input feeds (`clips/walk.json: input changed since the lock; rebuild anim/humanoid-v1.glb, manifest.json, CREDITS.md`).

Each prop manifest entry also records `specVersion`, `inputs` (sha256 of the parsed spec, palette and style with sorted keys) and `engine` (forge and Node versions), and the .glb generator is `asset-forge <version>`. Blender is a snap that refreshes itself: `npm run lock` records the Blender version, `blender-smoke.mjs` only reports a mismatch and never writes the lock, and holding the snap (`sudo snap refresh --hold blender`) keeps character bytes stable.

**Consumer contract.** `validate/consumer.test.mjs` loads every shipped .glb through Three.js r187's `GLTFLoader` (vendored in `validate/vendor/`, MIT) and checks that the scene graph reaches every triangle the manifest counts, every node (pivots, cut `_upper` nodes, sockets), every skinned joint and every clip. Geometry lives in child nodes, so a loader that reads only `scenes[0].nodes[0].mesh` loses most of a door or wall; the test's diagnostic lists how much per file. Load forge files with a real glTF loader.

The preview uses one headless Chromium with software WebGL and closes it when done. Override its paths with `FORGE_CHROME` (Chromium binary) and `FORGE_PLAYWRIGHT` (path to `playwright-core/index.mjs`).

## Layout

| Path | What it is |
|---|---|
| `schema/` | JSON Schemas: `spec`, `palette`, `style`, `manifest` |
| `specs/<id>.json` | one asset per file; the file name is the id |
| `palettes/<name>.json` | flat colours by slot, one small palette per game |
| `styles/<name>.json` | style preset: default segment count, bevel, decal lift, roughness, metallic |
| `engine/` | pure JS core: spec check, geometry, glTF writer, CLI. No Three.js |
| `validate/` | `node --test` suite with its own independent `.glb` reader; `gltf-validate.mjs` (glTF validator), `blender-smoke.mjs` (Blender import smoke) |
| `forge.lock.json` | pinned sha256 of every shipped file, plus forge, Node and Blender versions |
| `renderers/` | preview backends behind one interface; `three-preview/` is the first |
| `viewer/` | static rotatable viewer for `out/` (no build step; vendored Three.js with its licence) |
| `rigs/`, `characters/`, `clips/`, `bases/` | shared skeletons, character specs, animation clips, CC0 base bodies and how they fit the rig (see Characters) |
| `backends/blender/` | character backend: Node CLI plus the Blender Python script |
| `out/` | `<id>.glb` and `manifest.json` (generated); `vfx/<id>.glb` and `vfx-manifest.json` for effects |
| `vfx/<id>.json` | one effect per file (see VFX below) |
| `scenes/<id>.json`, `scenes/lighting/` | scenes: placed assets, characters with patrols, effects, lights, cameras (see Scenes); lighting presets |
| `previews/` | `<id>.png`: 35° isometric view on the left, front view on the right; pink markers are sockets |

## Conventions (every output follows these)

- **Format:** glTF 2.0 binary, core features only: no `extensionsUsed`, no textures. Props built in a style with `shade` (`lowpoly-soft`, `detailed-smooth`) carry baked shading in `COLOR_0` (VEC3 float, linear, 0-1), which glTF multiplies into `baseColorFactor`; an engine that ignores vertex colours still gets the right flat colours, only unshaded. Characters carry none. A root node per asset; pivots (`leaf`, `wheel`) and cut-away parts (`<node>_upper`) are child nodes with their own meshes, so read the whole scene graph, not only the root's mesh. One primitive per palette slot per mesh.
- **Extras namespace (manifest 2, 2026-12-17):** every forge key in glTF `extras` on props, kit pieces and effects sits under `extras.forge` (`forge.id`, `forge.footprint`, `forge.palette` on the root, `forge.socket`, `forge.pivot`, `forge.slot`; effects `forge.vfx`, `forge.category`, `forge.layer`, `forge.material`, `forge.loop`, `forge.duration`). Loaders claim plain keys: Three r187's GLTFLoader reads `userData.pivot` as its own pivot vector, so a plain `extras.pivot: "leaf"` turned every door leaf's position into NaN. The validator refuses a plain `extras.pivot` (`FORGE_EXTRAS_RESERVED`), and `validate/consumer.test.mjs` compares every node's world matrix after GLTFLoader with the file's own TRS and every asset's loaded bounds with the manifest.
- **Units:** metres, and **1 tile = 1 m** forge-wide (`conventions.metresPerTile: 1` in the manifest). Every prop's `snap.grid` and the character targets use the same number; `validate/speed-band.test.mjs` fails if they disagree.
- **Axes:** right-handed, **+Y up, +Z front** (the side a player normally faces or uses). This is glTF's own convention, so Blender, Godot, Unity (glTFast), Unreal (glTF importer) and web engines convert it the same way on import.
- **Origin:** the centre of the footprint at floor level. Assets sit on y = 0 and are centred in X and Z.
- **Floor level** (`conventions.floorTop = 0`, `conventions.decalLift = 0.005`): the walkable surface is y = 0. Floor kit slabs lie below it (y -0.02 to 0, decals up to 0.004), so pickups on y = 0 and floor effects at y ≥ 0.005 always show. `validate/look.test.mjs` checks every item and every floor-anchored effect against every floor kind.
- **Materials:** one per palette slot, named after the slot with `.` replaced by `_` (`steel`, `steel_edge`, ...) and carrying `extras.forge.slot` with the dotted slot name, with `baseColorFactor` (linear), an explicit `metallicFactor` (0 unless the slot is metal), `roughnessFactor`, and `emissiveFactor` for glowing slots. A game can swap colours at load time by `extras.forge.slot` or by the sanitised name.
- **Names:** node, mesh, scene, material, skin and animation names use only `A-Z a-z 0-9 _ -`, and node, material and animation names are unique. Godot replaces `. : @ / " %` in node names with `_` (`String.validate_node_name`) and Unreal object names forbid `.`, so a dotted name would not survive import. Ids and slot names keep their dots in specs, palettes, the manifest and `extras`. Migration (2026-12-17): node `door.vault` became `door_vault` and material `steel.edge` became `steel_edge`; a game that looked up dotted names should use `extras.forge.id` / `extras.forge.slot` or replace `.` with `_`.
- **Shading:** flat by default: every face has its own vertices and normal, so the hard low-poly look survives any importer's normal settings. Parts marked `shading: "smooth"` share vertices and carry averaged normals within the part, keeping hard edges where faces meet at more than `creaseDeg`. Both are plain `NORMAL` attributes; importers should keep the file's normals rather than recompute them.
- **Sockets:** child nodes named `socket_<name>` with `extras.forge.socket = "<name>"`, a translation and a rotation. The socket's +Z points along its `facing`. Roll: for horizontal facings the socket's +Y is world up; for `+y` its +Y points to world −Z (the back), for `-y` to world +Z (the front). Socket names are unique per asset.
- **Determinism:** the same spec, palette and style give the same bytes. Coordinates are rounded to 0.01 mm and nothing reads the clock or a random source. The test suite rebuilds every asset and compares bytes, and `forge.lock.json` pins every shipped file's hash, so no engine change moves an output without an explicit `--accept`. A specVersion 1 spec never picks up a style's smooth shading. Determinism also depends on V8's `Math.sin/cos/pow`; the lock records the Node version.

## Spec format

See `schema/spec.schema.json` for the full definition. In outline:

```json
{
  "specVersion": 1,
  "id": "locker.taped",
  "label": "Taped locker with a number plate",
  "tags": ["furniture", "locker"],
  "palette": "llm-stealth",
  "style": "lowpoly-flat",
  "footprint": { "w": 1.0, "d": 1.0, "h": 2.0, "fill": 0.7 },
  "budget": { "triangles": 500 },
  "sockets": [{ "name": "plate", "at": [0, 1.3, 0.455], "facing": "+z" }],
  "parts": [
    { "type": "bevelBox", "size": [0.9, 1.84, 0.86], "bevel": 0.02, "at": [0, 0.98, -0.02], "slot": "putty" },
    { "type": "decal", "size": [0.07, 1.8], "at": [0, 0.98, 0.44], "rot": [0, 0, 24], "mirror": "x", "layer": 1, "slot": "paper" }
  ]
}
```

- `footprint`: the box the mesh must fit (w along X, d along Z, h up), and must fill to at least `fill` (default 0.7) in each dimension.
- `budget.triangles`: hard cap, checked by the build. It may not exceed the style's cap for the spec's `class` (`styles/*.json` `budgets`), and nothing may exceed 200,000.
- `sockets`: named attach points (hinges, use spots, exhausts). `facing` is one of `+x -x +y -y +z -z`.

**Parts.** Every part takes `at` (position of its centre, in metres), `rot` (degrees about X, then Y, then Z), `slot` (palette slot, inherited from the enclosing group) and three modifiers:

- `repeat: { count, step: [x,y,z] }`: copies along a line.
- `radial: { count, axis, center, startDeg }`: copies around an axis (dial ticks, wheel spokes).
- `mirror: "x" | "y" | "z"`: adds a mirrored copy across the parent's plane through its origin.

| Type | Fields | Notes |
|---|---|---|
| `group` | `parts` | transform and slot apply to all children |
| `box` | `size [w,h,d]` | |
| `bevelBox` | `size`, `bevel` | chamfered edges; default bevel from the style |
| `cylinder` | `radius`, `height`, `axis`, `segments` | axis default `y` |
| `torus` | `radius`, `tube`, `axis`, `segments`, `tubeSegments` | axis default `z` (ring faces front) |
| `extrude` | `profile [[x,y]...]`, `depth` | outline in the XY plane, extruded along Z, centred; concave outlines are fine |
| `decal` | `size [w,h]`, `layer` | one-sided quad facing +Z, lifted off the surface by the style's `decalOffset` × (1 + layer); for tape, seams, labels, windows |
| `digits` | `text`, `height`, `stroke` | seven-segment numbers as decals (0-9 and `-`) |
| `bolt` | `radius`, `length`, `axis`, `segments` | short cylinder, axis default `z`, 6 sides |
| `handle` | `length`, `thickness`, `standoff` | grip along local Y standing off the surface along +Z |

No booleans: details are separate parts or decals, which keeps the output predictable and the triangle count low.

### specVersion 2: detail

`specVersion: 2` unlocks the fields below; the schema rejects them in a version 1 spec, so version 1 output never moves. Examples: `specs/server.rack.hi.json`, `specs/chair.office.hi.json` (style `detailed-smooth`).

| Field | Where | What it does |
|---|---|---|
| `detail` | spec | `low` / `medium` / `high` multiplies every segment count (round parts, fillets, tubes, path smoothing) by 1 / 2 / 3 |
| `shading` | spec, group, part | `flat` or `smooth`; inherited like `slot`, defaulting to the style's `shading`, else flat |
| `creaseDeg` | part (or style) | smooth parts keep a hard edge above this angle; default 40 |
| `bevelSegments` | `bevelBox`, `cylinder` | 1 is a chamfer; 2+ rounds the edges into a true fillet. A `cylinder` with `bevel` gets rounded rims |
| `along: { path, count, pathSegments, closed, align }` | any part | copies spaced evenly by arc length along a curve; with `align` (default) local X/Y/Z follow the path's normal/binormal/tangent, so a ring with axis `z` threads onto it |
| `shape: "circle"` | `decal` | an ellipse with `segments` sides (LEDs, perforations, vent holes) |
| `rounded: true` | `handle` | one round bar with arc bends instead of three boxes |

| New type | Fields | Notes |
|---|---|---|
| `lathe` | `profile [[r,y]...]`, `segments`, `axis`, `closed` | revolves an outline about the axis (default `y`). Walk the outline with the outside on your right: bottom centre outward, up the side, back in at the top; points with r = 0 close the poles |
| `sweep` | `path [[x,y,z]...]`, `radius` or `profile [[x,y]...]`, `segments`, `pathSegments`, `closed`, `caps` | a cross-section (circle, or any closed outline) carried along a path; `pathSegments` smooths the path with Catmull-Rom; frames are parallel-transported so the tube does not twist. Cables, tubes, frames, chair legs, curved panels |

## VFX (effects as data)

A second spec kind for visual effects: guard view cones, torch beams, light pools, footprints, sound rings, markers, exit glow, door-crack light, impact dust, falling dust, ghosts, alarm beacons. Built by its own small pipeline; props are untouched.

```sh
node engine/vfx-cli.mjs              # build vfx/*.json into out/vfx/<id>.glb and out/vfx-manifest.json (or: npm run build:vfx)
node --test validate/vfx.test.mjs    # schema, rules, sizes, alpha modes, animations, determinism
node renderers/vfx-sheet.mjs         # previews/_vfx_sheet.png, every effect at mid-life (or: npm run preview:vfx)
node tools/export-hub-vfx.mjs        # copy into the game hub (embedded .gltf, viewer included; --wrap: old .glb.json wrappers)
```

**The contract: the mesh plus the manifest's runtime params is the whole effect.**

- **The `.glb` carries what core glTF can:** small meshes (cones, discs, rings, sectors, dashed arcs, quads, polygons, octahedra, blobs, capsules), a root node and scene named after the id with `_` for `.` (`cone.torch.beam` → `cone_torch_beam`; the dotted id stays in the root's `extras.forge.vfx`, and manifest ids are unchanged), one node per layer (copies get their own nodes), materials named after the spec's material keys, and node animations (translation, rotation, scale) when the motion fits. A plain glTF viewer plays those.
- **Colour lives in `emissiveFactor`;** `baseColorFactor` is black (times the optional `lit`) with alpha = opacity. Core glTF has no unlit material (`KHR_materials_unlit` is an extension, and its own README says to give a lit fallback), so an emissive-only material looks the same under any scene light. Engines may swap in their own unlit or particle shader by material name; `extras.forge.vfx` gives `blend` (`alpha` or `additive`) and `depthWrite` (false for blended materials).
- **Lights** in `runtime.light` are candela (`unit`), range in metres. **Occlusion** (`runtime.occlusion`, on `cone.view.guard`) names the method (`shadowmap`: depth from the eye socket, then colour the fan only where the floor is visible; or `rayfan`) and its inputs; the engine owns the pass.
- **Transparency** uses core `alphaMode: "BLEND"` whenever opacity is under 1 or the layer has a `fade`. A fade is an alpha ramp in core `COLOR_0` (RGBA, RGB = 1), which glTF multiplies into the base colour, alpha included. Materials are double-sided by default.
- **`out/vfx-manifest.json` carries what glTF can't**, per effect under `runtime`: `duration` and `loop`; `anchor` (`floor`, `world`, `overhead`, `socket:<name>`); `playGltfAnimation`; `curves` (opacity, emissive, scale, visible as `[[t, value]...]` keyframes, `linear`/`step`/`smooth`); `colorOverLife` (`[[t, "#hex", alpha]...]`); `particles` (template layer, burst `count` or `rate`, emitter `point`/`line`/`disc`, `lifetime` and `speed` ranges, `direction`, `spreadDeg`, `gravity`, `drag`, `sizeOverLife`, `opacityOverLife` over life 0..1); `bindings` (game inputs such as a detection meter or torch distance mapped to a property); `states` (named colour sets per material, for example alert or colour-blind); `light` (a real point or spot light to add); `screen` (edge flash); `scaleBy` (the game value the mesh is sized for); `reducedMotion` (`static`, `hide`, `fade-only`, `same`).
- **Curve values multiply** the authored value (1 = as built), the way Unity's colour and size over lifetime modules multiply the start values. Particle fields follow the common subset of Unity's Shuriken modules and Godot's `ParticleProcessMaterial` (lifetime, speed, spread, gravity, damping as `drag`, emission shape, scale and colour ramps).
- **An engine implements each runtime field once,** generically; nothing is per effect. `viewer/vfx-player.js` is a 150-line Three.js reference for curves and the glTF animation.
- **Axes and units** as for props (metres, +Y up, +Z front); times in seconds. The origin is the anchor point; `size` is the rest-pose box (`zMin`, `yMin` let a beam or a wall-mounted beacon start at the origin) and `boundsAnimated` in the manifest covers every pose.

Spec outline (`schema/vfx.schema.json`; example `vfx/ring.sound.pulse.json`):

```json
{
  "vfxVersion": 1, "id": "ring.sound.pulse", "category": "decal",
  "size": { "w": 2, "d": 2, "h": 0.03 }, "budget": { "triangles": 180 },
  "materials": { "ring": { "color": "#dfe6f0", "opacity": 0.8 } },
  "layers": [{ "name": "ring", "shape": "disc", "material": "ring", "radius": 1, "innerRadius": 0.95, "segments": 40, "at": [0, 0.02, 0] }],
  "animations": [{ "name": "pulse", "duration": 0.9, "loop": false,
    "tracks": [{ "layer": "ring", "path": "scale", "keys": [[0, [0.1, 1, 0.1]], [0.9, [1, 1, 1]]] }] }],
  "runtime": { "duration": 0.9, "loop": false, "anchor": "floor", "playGltfAnimation": "pulse",
    "scaleBy": { "param": "hearingReach", "unit": 1, "axes": "xz" },
    "curves": [{ "target": "ring", "property": "opacity", "keys": [[0, 1], [0.9, 0]] }] }
}
```

Layer shapes: `disc` (`radius`, `innerRadius` for a ring, `angleDeg` for a sector centred on +Z, `segments`, `rings`, `dashes`), `cone` (along +Z: `length`, `radius`, `radiusStart`, `segments`, `rings`; open, no caps), `quad` (`size`, `plane` `xz` on the floor or `xy` upright), `polygon` (`points`, `plane`; concave is fine), `octahedron`, `blob` (20-triangle icosahedron), `capsule`. `fade: { along: radial | length | u | v, from, to, power }`. `copies: { radial | repeat, step, jitter }` (jitter is a hash of the copy index, so builds stay byte-identical). Animation keys: translation is an offset added to the layer's `at`, rotation is Euler degrees (under 180 per key), scale is absolute and never 0; tracks with `target: "copies"` move every copy in its own frame (radial copies face outward).

Validation (`validate/vfx.test.mjs`): schema plus rules the schema can't say (key times rising and inside the duration, opacity and emissive 0..1, scale 0.001..20, particle counts and ranges, targets that exist), triangle budget, rest bounds inside the declared box and the box not much bigger, floor decals above the floor, `alphaMode` matching opacity and vertex alpha, every material glowing, winding against normals, glTF animation samplers (min/max on input, unit quaternions, no zero scale), hashes and byte-identical rebuilds.

The viewer lists the effects under VFX, plays the glTF animation and (toggle "VFX runtime params") the manifest's curves; one-shot effects replay. `#vfx:<id>` opens one.

## Scenes (sets of assets, 2026-12-17)

```sh
node engine/scene-cli.mjs [ids...]        # scenes/<id>.json -> out/scenes/<id>.glb and out/scenes/scenes.json
node --test validate/scene.test.mjs       # schema, validator, GLTFLoader load, patrol bounds, byte-stable rebuild (in npm test)
node validate/scene-smoke.mjs [ids...]    # Blender import: triangles, names, lights by type, cameras, joint trees, the loop
node renderers/scene-still.mjs [ids...]   # previews/_scene_<id>.png (game camera) and _scene_<id>.close.png (orbit)
node tools/export-hub-scenes.mjs          # after tools/export-hub.mjs: embedded .gltf, the scene player, GLTFLoader
```

A scene places built assets together the way a game will show them. It reads only `out/` (manifests and .glb files), so re-running the export picks up rebuilt props, characters and effects. The viewer lists scenes under **Scenes** (`#scene:<id>`): the loop plays, **Game camera** shows the file's iso camera, a drag or **Orbit** hands back the orbit camera.

**Format** (`schema/scene.schema.json`, `sceneVersion: 1`; example `scenes/records-vault-night.json`). Units are metres, seconds and degrees, +Y up. Scene x and z are the game map's tile axes at 1 m per tile, so a tile's centre is `(tx + 0.5, 0, ty + 0.5)`. `rotY` turns about +Y by the right-hand rule (90 turns the +Z front to +X).

| Field | What it holds |
|---|---|
| `placements[]` | `{ id, asset, at, rotY, state, materialState, cut, form }`, or `run: { from: [x, z], to: [x, z] }` (edge pieces every metre along an axis, turned to the run) or `fill: { x, z, w, d }` (one copy per tile). `state` picks a manifest `states` pose, `materialState` a colour swap, `cut: true` drops the asset's `cut.nodes` (the camera-side cut-away: stub and cap stay). |
| `form` | `full` (as built), `play` (the asset's `proxy`), `iso` (play, plus `iso.hide` assets give way to their `iso.standIn` effect: `lamp.ceiling` becomes `pool.light.warm`). Scene default, per placement override; default `iso`. |
| `characters[]` | `{ id, character, at, rotY, clip, overlays, patrol }`. `patrol: { clip, speed, path: [{ at: [x, z], pause, clip, faceY }] }` is a closed loop at `speed` m/s; the clip plays at `speed / clip speed`, which must stay within 0.8-1.25x. Pauses play their own clip (default `idle`) and turn to `faceY`. Overlays (`hold_torch_R`) replace their mask bones throughout. |
| `vfx[]` | `{ id, vfx, at, rotY, scale, state, attach: { to, socket } }`: an effect in the scene, or hung on a character's `root` (floor, follows the patrol) or a socket (`torch_beam`). `state` is a runtime colour set (`alert`). |
| `lights[]` | `{ id, type: point | spot | directional, color, intensity, range, at, aim, innerConeDeg, outerConeDeg, attach, for }`. **Photometric units as KHR_lights_punctual: point and spot in candela, directional in lux.** Lights face `aim`; `attach` hangs one on a character socket. |
| `lighting.preset` | `scenes/lighting/<name>.json`: background, exposure, tone mapping, ambient (`sky`, `ground`, `illuminance` in lux) and preset lights (the `night` moon, 0.5-0.8 lx). This is a minimal light contract until the art direction's own lands; it is data, so swapping it changes no code. |
| `cameras[]` | First is the default. `iso`: the game's fixed camera, orthographic, `elevationDeg` down, `yawDeg` from +Z toward +X, `distance` back from `target`, `ymag` metres to the top edge, `aspect`. `perspective`: `at`, `target`, `yfovDeg`. |

**Export** (`out/scenes/<id>.glb`, one glTF scene):

- Assets are copied in with their nodes: root, sockets, pivots and `_upper` cut nodes, renamed `<instance>-<node>` (names must be unique scene-wide), the original name in `extras.node`, the asset id in the root's `extras.id`. Meshes are stored once per asset and shared by every instance; materials once per palette slot. Effects keep their layer nodes, and their materials get the effect id (`cone_view_guard-fill`, original name in `extras.material`).
- Each character keeps its skinned mesh at the scene root with no transform and its own joint tree (`<id>-root` ... `<id>-rightFoot`, the bone name in `extras.joint`). Its placement is the `root` joint's rest transform; vertices and inverse bind matrices are moved to match, so the bind pose stays the rest pose the file shows.
- **One looping animation named after the scene** (`records_vault_night`, 30 fps keys) carries everything that moves: every character's clips from the rig's shared library (`out/anim/<rig>.glb`) with 0.3 s crossfades, the patrol on the `root` joint (path transform times the clip's own root key), and each looping effect. Shorter loops are faded into their own continuation over the last 0.3 s, so the last frame equals the first. Play that one animation, looped, and the whole scene moves; no engine has to run several animations at once.
- **Lights are `KHR_lights_punctual`**, the one extension in any forge output, because core glTF has no lights. It is in `extensionsUsed` and never in `extensionsRequired`, so a loader without it still opens the scene, unlit. Ambient is not in glTF; it is in `scenes[0].extras.lighting`.
- **Cameras are core glTF cameras** on nodes named `camera-<id>`: the iso camera as `orthographic` (`xmag` = `ymag` × aspect), others `perspective`.
- `out/scenes/scenes.json` lists each scene: triangles (instances counted), nodes, lights with units, cameras, the loop, characters with clips and playback rate, the assets, effects and clips used, and the sha256 of every input, so `validate/scene.test.mjs` fails the byte check (and says which file changed) when `out/` moved since the export; `FORGE_ALLOW_STALE=1` turns that into a skip while a props or character rebuild is in flight. `forge.lock.json` pins each scene glb and `scenes.json` with the same inputs as action keys, so `npm run lock:check` reports a stale scene.
- Checks: the forge validator with two rules read in scene terms (the extension is allowed when it is KHR_lights_punctual alone; translation tracks are allowed on joints whose `extras.joint` is root or hips), plus light, camera and joint-track rules of its own.

**Importing elsewhere.** Godot 4 maps the lights to OmniLight3D, SpotLight3D and DirectionalLight3D and turns intensity into its unitless energy; Unity glTFast imports lights and cameras (not under Entities); Unreal's own importer does not document lights or cameras, glTFRuntime loads both. Blender gathers every skin into one armature and the loop into one action. Sources: `references/08-scenes-lights-cameras.md`.

### Scene performance and stealth contract (tech round 3, 2026-12-17)

Target: a steady 60 fps on an AMD 780M iGPU (the owner measured 41 fps on the round-3 scene).

- **Budget, checked at build** (`engine/scene-budget.mjs`, also a CLI: `node engine/scene-budget.mjs out/scenes/<id>.glb`). A scene over budget is not written (exit 1; `--allow-over` writes it anyway for measuring). Tiers, set in the spec as `"budget": { "tier": "room" | "level", ...overrides }`:

  | Tier | Main-pass draws | Draws incl. shadow passes | Main triangles | Triangles incl. shadows | Materials | Shadow lights |
  |---|---|---|---|---|---|---|
  | `room` (default) | 250 | 600 | 150k | 400k | 48 | 2 |
  | `level` (whole maps; counts the whole level, the camera sees a part) | 2500 | 5000 | 1.2M | 3M | 96 | 2 |

  Numeric fields next to `tier` override single limits. The shadow-light (2) and shadow-pass (8) caps are never raised: a value above them refuses the build.

  **Per game view** (round 4): every scene is also measured from its game camera, once at the camera target and once per room centre (ortho frustum cull; the moon's shadow pass counts only the room in focus + 4 m). Limits for the worst view: 250 main draws, 600 with shadows, 150k / 400k triangles, and 8 lit non-shadow lights (the per-object additional-light limit in Unity URP Forward and in Godot Mobile). The `level` tier drops the whole-file draw and triangle limits. `"views": "report"` in a spec's budget records and lints the view figures instead of refusing; the two full levels use it until their draws come down.

  **Frame target (owner decision, round 4):** render takes at most about 70% of a 60 fps frame, **about 11.5 ms on the AMD 780M on full levels**. The other 30% is kept for gameplay CPU (sim, LLM director, VFX, UI). The per-view limits above are not yet measured against 11.5 ms on the 780M. If the game's per-view HUD shows them over, the fallback is a 70% view tier: about 175 main draws, 420 with shadows, and 6 lit lights.
- **Static merge** (`"merge": { "enabled": true, "cell": 4 }`, on by default): static primitives are baked to world space and merged per 4 m cell, material, cut rooms and shadow flag, so a cell outside the view is frustum-culled as a whole; this scales to whole levels (cell count grows with area, each cell stays small). Kept as their own nodes: sockets, pivots that move between states, state-swapped and `sig_*` slots, glowing and transparent materials. Opaque untextured slots are rewritten to a shared white `vc-<finish>` material with the base colour in `COLOR_0` (one material per metallic/roughness finish), in merged cells and in kept static props alike. A placement can opt out with `"merge": false`; the map converter sets it on every mover (vehicles, doors, the shutter, the yard gate) through the mapping's `merge: false` (loop 1), so an engine can move or cut them as nodes.
- **Shadows are opt-in per light**: the light's `extras.forge.shadow` (from `castShadow: true` in the spec or the lighting preset). The night preset's moon and Guard Sable's torch cast; lamps do not. A placement can stop casting with `"castShadow": false` (node `extras.forge.castShadow`).

  | Engine | Default without the script | What to do |
  |---|---|---|
  | Three.js (`viewer/scene-player.js`) | lights never cast | read `extras.forge.shadow` per light (the player does; moon 1024² ortho fitted to the window, spot 512²) |
  | Godot 4 | imported lights have shadows off | `kits/godot/forge_import.gd` turns them on per `extras.forge.shadow`, also sets vertex colour as albedo, mesh cast flags, character `custom_aabb` and the `forge_cut` group |
  | Unity (glTFast) | lights import with shadows off | enable shadows on the lights whose extras say so (no kit script yet) |
  | Blender | every light casts | turn off shadows on lights without `extras.forge.shadow` |
- **Characters are culled, not exempt**: `extras.forge.bounds` on each skinned mesh gives `min`/`max` (the box the loop moves through), `cullCenter` (the hips joint) and `cullRadius` (the body's reach from the hips, padded 0.35 m). The viewer keeps `frustumCulled` on and moves a sphere of that radius with the hips each frame.
- **Cut-away by room**: `rooms: [{ id, rects: [{ x, z, w, d }], label }]` and `focus` in the spec. A placement's `cut` nodes get `extras.forge.cutFor` = the rooms whose floor they hide from the game camera; the player hides them while one of those rooms is in focus (`setFocus(id)`; the viewer has room chips). **Walls down** (round 4, the default `cutPolicy`): nodes with `extras.forge.cutBand: "low"` (the part of a cut piece above `cut.low`, 0.9 m) hide always, so every camera-side wall and tall prop stands at 0.9 m level-wide and the focus room drops to the 0.3 m stub; `setCutMode('walls-up')` keeps only the focus cut. Scene extras carry `rooms`, `focus`, `cutPolicy` and `ao`. Placements may carry `scale` (single placements only), used for angled and curved wall chords. Merged statics get baked ambient occlusion in `COLOR_0` (`engine/scene-ao.mjs`; `merge.ao: false` skips it).
- **Sight**: scene extras `occluders` (2D boxes `{ c, h, rotY, top }` for walls, closed doors and sight blockers). An effect with `"clip": "walls"` gets `extras.forge.clipFan` (view cone: range, half angle) or `clipBeam` (torch: length); the player rebuilds the cone each frame as a ray fan against the occluders (`viewer/scene-vision.js`, engine-free) and shortens the beam at the first wall.
- **Head-driven cone and torch**: effects and lights can attach with `aim: "gaze"`; the build bakes `<id>-gaze` (floor under the head, head yaw) and `<id>-<socket>-aim` (socket position, head yaw) nodes, so cone, beam and torch light turn with the head, not the hips.
- **Patrol motion**: runs between pause waypoints with corners filleted at speed / turn rate (at least 0.4 m), speed eased in over 0.4 s and out over 0.45 s (all read from the character's manifest `locomotion`, with these as fallbacks), the walk clock driven by distance and started on a contact phase that matches the idle's foot, turns at pauses capped at 120 deg/s (180 with `"alert": true`), played by the library's turn clip when one matches and slowed to stay under the cap. `scenes.json` lists each turn and run under `motion`; `validate/scene-motion.mjs` measures yaw rate, planted-foot slide and head-to-cone gap from the baked loop.
- **Silhouettes**: characters carry `extras.forge.outline` (role colour from the palette `role.*` slots); the player draws a flat role-coloured copy where walls hide the body.
- **Lamp occlusion** (2026-12-18, `engine/scene-lightmask.mjs`). Lamps cast no real-time shadow, so the build bakes where each static point light is blocked. No extra shadow light is used. Blockers are placements that stand on the floor and either reach 1.8 m or carry the `blocks-sight` tag. Doors, shutters, gates, glass, mesh partitions, exits and dressing items are left out, so a doorway always passes light. Each blocker's footprint comes from its physics boxes, or its bounds if it has none. The result ships two ways in the scene and in `<id>.set.glb`:
  - **Mask texture:** scene `extras.forge.lightMask` = `{ texture, origin: [x, z], size: [w, d], texelsPerMetre, pixels, layers, channels: "rgb", blockHeight, blockers, rule }`. `texture` is a core glTF texture index: a PNG in the BIN chunk, linear filter, clamp, no colour space, read with flipY off. The image stacks `layers` bands top to bottom. In layer `k`, texel row `v` (0 at the top) covers world z = `origin[1] + v / texelsPerMetre`, and column `u` covers world x = `origin[0] + u / texelsPerMetre`. A value of 255 means the lamp reaches the floor there; 0 means it is blocked.
  - **Per light:** a light node's `extras.forge.lightMask` = `{ layer, channel, polygon, darkShare }`. Lamps whose ranges overlap never share a layer and channel; this is Unity's shadowmask channel rule. `polygon` is the lamp's visibility polygon in world XZ, lit inside. It is for CPU checks such as a light meter, or for engines that rasterise their own mask.
  - **What an engine does:** multiply each masked point light's direct light by its channel of its layer, sampled at the shaded point's world XZ. Do this for every lit material, characters included. Leave ambient, the moon, torches and lights without the extra alone. Three.js: `createLightMask` in `viewer/scene-player.js` patches `lights_fragment_begin` through `onBeforeCompile`. Each frame it maps Three's point-light index (visible point lights in scene order, shadow casters first) to a channel. Godot or Unity: a `light()` / custom-function term with the same lookup, or a projected decal per lamp built from its `polygon`.
- **Lamp stubs** (2026-12-18, loop 1 art #7). In the iso form a ceiling lamp (`iso.hide`) still draws its floor pool, and now also a small visible source: the asset named by its `iso.stub` (`lamp.stub`: a 0.22 m dark `metal.dark` ring round a small `lit.lamp` #c89048 lens at emissive 0.55, lens top at 2.475 m, just above the lamp's point light at 2.4 m, on a 0.24 m dark drop rod; loop 2 art #1: smaller and darker so it reads as a hanging fitting, not a lemon floor coin). A lamp placement's `materialState` (`server`, `vault`, `exit`; written by map-to-scene from `lamps.materialStates`) swaps the lens to that meaning colour, on the full fixture too. Stubs never move, so the scene merges them (they stay out of the AO bake and cast no shadow). Contract, in the scene `.glb` and `<id>.set.glb`:
  - **`lamp-stubs-<material>` nodes** (`extras.forge.role: "lamp.stubs"`): one mesh node per material, every stub in the scene. `merged.instances` = `{ <lamp>: [firstIndex, indexCount] }`, the same shape as the static merge (cell `["lamp.stub"]`). `fadeOverCharacters: true`, `castShadow: false`.
  - **`lamp-stub-<lamp>` nodes** (`role: "lamp.stub"`, no mesh): one per lamp, at the stub's centre. `lamp` (the placement instance, the key into `merged.instances`), `entity` (the map entity id; not `entityId`, so the stub stays out of the set's `entities` list), `light` (its point light id), `materialState` if any, `radius` (m, 0.11; was 0.16 before loop 2), `fadeOverCharacters: true`, `meshes` (the lamp-stubs node names that hold its ranges).
  - Scene `extras.forge.lampStubs` = `{ meshes, lamps, rule, contract }`.
  - **What an engine does:** each frame, project each stub's centre and radius to the screen. Where that disc overlaps a character's screen box, fade that lamp's index ranges toward about 25% opacity over about 0.15 s, and restore them when clear. The stub hangs at 2.4 m, so at the 50° camera it is always nearer the camera than the character it covers. Ways to fade one range in a merged mesh: a per-vertex alpha written over the range (Three: a COLOR_0 alpha or an extra attribute plus a dithered discard, as RTS and iso games fade occluders), or split ranges into draw groups. A 3D rebuild that wants one object per lamp can cut each range out at load. A full-form scene (first or third person) draws the real `lamp.ceiling` fixture instead and has no stubs.

**`records-vault-night`**: a 13 x 11 tile window (x 22-35, z 1-12) of c1-l3 at night: the vault corridor, the supervisor's cage with a monitor desk and a side desk (an archivist works there), the dark service passage with a hiding cabinet, the anteroom with the time-lock vault door and a hiding locker, and the vault with two stacks, two south-facing server-rack rows (`server.rack.hi`, drawn as its play proxy) and the ledger under the objective marker. Guard Sable patrols corridor to anteroom with `walk_cautious` at 1.0 m/s (0.93x) plus `hold_torch_R`, looks around facing the vault door, and carries the floor view cone (5 m) and the torch beam with a 90 cd spot. The player crouches by the locker. Ceiling lamps are their floor light pools plus 24-32 cd point lights; south and east walls, the anteroom's east wall and the south stack are cut. The departures from the map are listed in the scene's `source.note`.

### Whole maps: `tools/map-to-scene.mjs`

```sh
node tools/map-to-scene.mjs <game>/tools/maps/c1-l3.design.json --id records-vault-full [--label "..."] [--mapping file] [--dry]
node --test validate/map-to-scene.test.mjs   # deterministic, every c1-l3 item mapped, the checked-in scene is current
```

Converts a game map design file and the tile map it names (`design.map`) into `scenes/<id>.json`, plus `scenes/mapping/<id>.report.json`. Generated scenes are not edited by hand: change the mapping or the converter and re-run. The same inputs give the same bytes (no clock, no `Math.random`; dressing picks use a seeded stream per item name, so adding one item never reshuffles the others).

**The mapping table** (`scenes/mapping/map-mapping.json`) holds everything game-specific; the converter has no game ids in it:

| Key | What it holds |
|---|---|
| `units` | game units per tile (light radii) and sim ticks per second (route pauses) |
| `overrideKeys` | which entity override means route, edge span, solid on/off, light on, radius, colour, intensity |
| `floors` | zone kind -> `floor.*` (unknown kinds get `default` and are reported) |
| `walls` | the kit pieces and each vertex piece's arms at rotY 0 (`wall.corner`: E,S; `wall.t`: W,E,S; `wall.end`: E) |
| `assets` | game asset -> `{ kind: prop / edge / lamp / spawn, forge, footprint, blocks, rotY, orient, faceAwayFrom, states, merge }` |
| `characters` | game character or spawn -> forge character, role, idle clip, overlays, patrol clip and speed, pause clip, attached effects and lights |
| `pauses`, `lamps`, `objective`, `exits`, `cameras` | route pause scaling, lamp light colours and scales, the objective marker and glow, the exit glow, the game camera |
| `dressing` | scatter pools per parent (`desk`, `shelf`) and fill rate; wall and ground pools with a density per zone kind; the seed |

**What it does:**

- **Walls.** Block tiles are solid mass; every floor tile side that faces mass or the map's edge is a wall, plus the map's `edges` (`blocks: "move"` edges become `wall.glass`). Each grid point on a wall gets one vertex piece chosen by its arms: two in a line `wall.straight`, two at a right angle `wall.corner`, three `wall.t`, four `wall.cross`, one `wall.end`, turned to match; arms reach the edge midpoints, so neighbours meet half way. Door gaps are gaps in the graph, so runs end in `wall.end`. The cut-away is left to `rooms` (the map's rooms) and the scene exporter's cut by focus.
- **Floors.** Each tile takes the floor of its zone kind; tiles are merged into `fill` rectangles row by row.
- **Entities.** Tile props sit on their footprint's centre (anchored top-left, w and h swapped at 90/270) turned `mapping rotY - rot`; `orient: "back-to-wall"` turns lockers, cabinets, vending machines and wall boxes so their back is on a wall when the map's rot leaves it open. Edge entities (doors, gates, shutters, partitions) sit on their grid line, spanning `solid.w` when overridden, front to +Z on a horizontal line and +X on a vertical one (toward the game camera), flipped away from `faceAwayFrom` zone kinds. States come from the overrides (`locked`, `open`, else `closed`) when the forge asset has them. Lamps are `lamp.ceiling` (its floor pool in iso) plus a point light from the map's radius, colour token and intensity; lamps that are off get neither. With `lamps.rangeFrom: "simRadius"` the light's `range` is the slant distance from the lamp to the sim radius on the floor, and its intensity is rescaled so the floor under the lamp keeps the brightness of the old `max(minRange, radius x rangeScale)` range.
- **People.** Guards and civilians walk their map routes (the design's `guards[].route`, else the entity's route override): waypoints are tile centres, legs between them are a shortest path on the tile grid (walls, glass, closed doors and solid props block; diagonals only across open corners), turning points become path points, pauses are scaled (ticks / 20 x 0.25, 1.5-6 s) and face the map's heading. A route on one tile is a post: the character stands there facing its first heading. Guards carry the torch overlay, the view cone and the torch beam; only the first guard's torch casts shadows (the 2-shadow-light contract: moon plus one torch). The player spawn becomes the player character. Anyone standing on a tall prop's tile moves to the nearest free tile.
- **Objective and exits.** `design.objective.entity` gets `marker.objective` and a small glow light; each `design.exits` entity gets `glow.exit`.
- **Dressing.** Every `scatter_*` socket of a desk, table or shelf takes a pool item at `fill` odds, `on` the parent when the socket is its top, else `mount`. Free floor tiles along north and west walls (the ones the game camera faces) take wall pieces, and free tiles along any wall take boxes and cable runs, at the zone kind's density. Patrol tiles, door mouths, prop tiles and character tiles stay clear.
- **Floor marks** (loop 2 art #4, `dressing.decals`). A dark `decal.contact.edge` band (0.25 m) on every walled tile side (`decal.contact.side`, one decal layer up, on east and west sides, so bands never share a plane at a corner); a `decal.contact.pad` scaled to each standing prop's footprint plus 0.12 m; then seeded decals per zone kind on free tiles (`decal.scuff`, `decal.patch`, `decal.drain`, and bay lines that run on up to 4 tiles: `decal.tape.run` pieces ending in a `decal.tape` T bar). Decals are flat `kit` pieces tagged `decal` (not `floor`), at the floor's finish, so they merge into the floor's vertex-colour buckets: +2 main draws on records-vault-full, +4 on c1-l2-full.
- **Floor value field** (scene build, `engine/scene-floor.mjs`). Floor tiles in the merged statics take a smooth value-noise field (2.5 m cells, ±8%) read at each vertex, so floors break up with no edges and no grid; decals are left out of it.
- **Cameras.** `game` (the game's iso camera on the player), `overview` (the whole map at the game angle), `close_objective` and `close_guard` (perspective, above the walls).
- **Report.** `unmapped` lists every map item the table does not cover (entities, zone kinds, edge kinds, extra floors, diagonal `segments` and curved `arcs`, which need a scaled wall piece); `mapped` lists each entity with what it became; `adjusted` lists turned props and moved characters; plus wall, floor and dressing counts.

**`records-vault-full`**: the whole of c1-l3 (36 x 26 tiles), converted. **`c1-l2-full`**: the whole of c1-l2 (30 x 18); its one diagonal glass segment and two curved wall arcs are reported as unmapped.

## How an agent adds an asset

1. Pick an id (`kind.variant`, lower case; `.hi` for high-detail variants) and create `specs/<id>.json` with `"$schema": "../schema/spec.schema.json"`.
2. Set the footprint from the game's design (tiles × 1 m) and a triangle budget (small props about 200-500, doors about 800-1200, vehicles about 1000-1500; high-detail props 5k-20k).
3. Build the shape from parts, using only slots that exist in the palette. Use `repeat`, `radial` and `mirror` instead of copying parts.
4. Declare a socket for every point the game will use: hinges, use spots, attach points.
5. Run `node engine/cli.mjs <id>`, then `node --test validate/*.test.mjs`, then `node renderers/preview.mjs <id>` and look at `previews/<id>.png`.
6. Fix and repeat until the tests pass and the preview reads well from the isometric view.

A new game adds its own `palettes/<game>.json` (and a style if it wants a different look) and points its specs at them. Nothing in `engine/` changes.

## How a game consumes `out/`

- Read `out/manifest.json` (schema: `schema/manifest.schema.json`). Each entry has the id, file, footprint, bounds, triangle count, sockets with their transforms, palette, material names, tags and a sha256.
- Map the game's own ids or entity kinds to manifest ids in the game's code or data. The forge never imports from a game.
- Load the `.glb` with the engine's standard glTF importer. Place it with its origin on the tile's floor centre; rotate it about Y for the game's facing.
- Find sockets by node name `socket_<name>` (or read them from the manifest) to hang doors on hinges, put interaction points, attach effects.
- Copy `out/` into the game (or fetch it from a release) and check the sha256 values to know when an asset changed.

## Viewer

`viewer/index.html` is a static page that reads `../out/manifest.json` and each `.glb` with the same small parser as the preview. Drag to rotate, wheel to zoom, double-click to reset; turntable spin, wireframe and socket markers (with an arrow along each socket's +Z) are toggles. The side panel shows triangles, size, footprint, file size, sockets, materials and tags. `#<id>` in the URL opens one asset.

Characters (`#char:<id>`) load with their rig's animation library: a clip picker, an overlay picker (`hold_torch_R`), play/pause, a playback rate slider, a bones toggle (SkeletonHelper) and a floor that scrolls at the clip's speed, so planted feet visibly stick. `window.viewerPose({ id, clip, overlay, time, ... })` renders a pose to a PNG for `renderers/character-preview.mjs`.

**Walk mode** (`viewer/walk-mode.js`, the **Walk** button on a scene): the scene's player walks the level under the game's iso camera, which follows with damping and a small look-ahead (wheel zooms closer) while the cut-away follows the player's room. WASD (camera-relative) or click to move, Shift runs, C steps stand / sneak / crouch, E opens or shuts the nearest door or hides in a locker or cabinet, Esc leaves. Speeds, playback rates, turn rates, eases, turn clips and stop clips come from the manifest's `locomotion`; collision is a 0.28 m circle against the `*.physics.json` boxes between 0.25 and 1.2 m high. A look and feel test only: no detection, and guards keep their baked loop.

All paths are relative: copy `viewer/` and `out/` side by side into any static folder and serve it over HTTP (browsers do not let `file://` pages fetch).

## Renderers

`renderers/preview.mjs --backend <name>` loads `renderers/<name>/render.mjs`, which exports `renderPreviews({ root, entries, outDir })` and returns the PNG paths it wrote. `entries` are manifest entries.

`three-preview` is the first backend: Three.js r187 (MIT, vendored with its licence in `renderers/three-preview/vendor/`) in one headless Chromium. It reads the `.glb` with a 30-line parser of its own. Three.js is used only here; the core does not depend on it.

## Characters (Blender backend)

```sh
node tools/make-clips.mjs                  # procedural clips/*.json (gait tables + leg IK + secondary motion, pure JS)
node tools/derive-clips.mjs                # mocap-based clips/*.json from clips-imported/ (retime, stride warp, re-lock)
# make-clips, derive-clips and make-keyclips run tools/arm-tidy.mjs: arms swung clear of the built role bodies (build characters first)
node tools/make-targets.mjs                # targets/ghost-ledger-characters.json from the game config (read only)
node tools/build-anim.mjs                  # only out/anim/<rig>.glb through Blender (bodies untouched)
node backends/blender/cli.mjs [ids...]     # out/anim/<rig>.glb and out/<id>.glb through Blender, headless, CPU
node validate/pose-metrics.mjs [dir]       # knee at contact, thigh extension, head height tier, chest, arm lag per clip
node renderers/character-shots.mjs loco <png> [--clips a,b]   # gait sheet: side phases, front, hand close-ups, game zoom
node tools/make-kits.mjs                   # kits/: Godot, Unity, Unreal and Blender mapping files from the rig
node renderers/character-preview.mjs       # previews/<id>.png (iso, mid-walk) and previews/<id>.poses.png
npm run lock                               # after a deliberate rebuild
node tools/export-hub-characters.mjs       # after tools/export-hub.mjs, for the hub copy (every animation library, CREDITS.md)
```

- **Rig** `rigs/humanoid-v1.json`: VRM 1.0 humanBone names (`hips, spine, chest, neck, head, leftUpperArm, leftLowerArm, leftHand, leftUpperLeg, leftLowerLeg, leftFoot` and the `right*` mirrors) under a separate `root` bone at the origin. The rest pose is the VRM T-pose (facing +Z, arms along X, feet on y = 0) and every joint's rest rotation is identity, so clip rotations mean the same on every bone. `footContacts` gives the heel and toe sole points.
- **Character spec** `characters/<id>.json` (`schema/character.schema.json`, `kind: "character"`): `segments` maps a bone to parts from the prop primitive set, written relative to the joint in the T-pose; each segment is bound 100% to its bone (no weight painting, nothing deforms). `mirrorSides` copies `left*` segments to `right*`. `outfit` maps role slots (`cloth`, `trim`, `skin`...) to palette slots, so a variant is a new outfit map. `attachments` are named role props (cap, torch, radio) on a bone; `sockets` are `socket_<name>` child nodes of a bone. `collider` (default radius 0.25, rig height) goes to `out/<id>.physics.json` as an OMI capsule.
- **Base bodies** (`bases/<name>.json`, `schema/base.schema.json`): a character spec with `base` instead of `segments` wears an artist-made CC0 skinned body. Today: `ubc-superhero-male`, Quaternius Universal Base Characters (Standard, CC0, `sources/quaternius-chars/`). Blender imports the source glTF, decimates each mesh to its triangle target (Decimate, Collapse, Symmetry X, Triangulate: both sides stay identical), then **fits it onto our rig**: each source bone gets an affine map (its head onto our joint, its direction and length onto our bone; torso bones move only in height so the spine's curve stays), and every vertex moves by its own skin weights over those maps, which is Blender's "apply pose as rest pose" done in numbers. Weights move to our bones through `boneMap` (fingers to the hand, `ball` to the foot, clavicles to the chest), keep the 4 largest, renormalised. The foot map puts the source sole's heel and toe on the rig's `footContacts`, so the mesh rolls on the points the clips plant. Our rig, clips and checks are unchanged: no rig proportion moved and no clip was regenerated. A character colours the body with `base.regions` (first match on the bone carrying most of the face's weight plus optional `yMin/yMax/zMin/zMax/absXMin/absXMax`, rest pose), other base meshes by `outfit[role]` (eyes, brows), adds hairstyles from `base.extras`, and keeps rigid `attachments` (cap, hood, boots, belt, bag, torch, radio). Thin bands drawn as regions break up into triangles after decimation; draw them as rigid attachments instead. A **hood** (`base.hood`) is its own grid round the head: rows from the crown to a hem on the shoulders, columns round the head, and the face opening as a gap in each row's columns, so its edge is a clean grid edge. Each point sits `offset` outside the outermost body or garment surface on its ray from `centre`, the radii are smoothed as an upper envelope (`drape`) so the cloth bridges the neck, `bumps` shape the peak, weights come from the surface under each point (smoothed along the cloth), the opening gets a dark `lining` and a thin `trim`, and body faces deep inside are removed. Built from body faces instead, the hood's opening turned into a saw-tooth and folded at the ears.
- **Shading and detail**: base bodies, clothes and straps shade smooth (rigid parts stay flat unless a part says `shading: "smooth"`); the glTF importer merges UV-seam vertices first, so smooth normals have no seams. A base mesh's `keep` spares detail where it reads: two Decimate passes on one vertex group (the listed source bones and their children), the first collapsing the rest of the body with the group inverted, the second the group alone, so exactly `keep.triangles` stay on the face and hands (3,600 of 7,500).
- **Clothes** (`base.clothes`): each garment is a separate skinned shell, the way modular outfit packs sit on a base body. The body faces it `covers` (matched like regions, first garment wins) are copied, Taubin-smoothed so the muscle shape goes (open edges smooth only along themselves, which turns the saw-tooth into a hem line), and kept at least `offset` outside the body smoothed the same way (Blender Shrinkwrap, nearest surface point, Outside mode). `folds` add ripples along a bone, `hem` pushes the open edges out. Shell vertices keep the body's skin weights. Body faces fully under one garment, beyond `keepRing` rings from its edge, are removed, which pays for the shells and leaves nothing to poke through.
- **Straps** (`base.straps`): a ribbon where the plane through `from`, `to` and the front axis cuts the outer surface (body and clothes), ray-cast from outside, smoothed taut, laid across the surface and weighted by the triangle under each point. The civilian's bag strap and the guard's and thief's belts are straps.
- **Characters now**: `guard.basic` (a lighter warm-grey jacket and trousers, belt, a dark navy peaked cap with a red band and a long forward brim as the facing cue, torch, radio; loop 1 removed the rose yoke and cap), `civilian.basic` (short-sleeved shirt and trousers, parted hair, rounded bag on a skinned strap), `player.basic` (warm dark-brown hoodie and trousers, a near-black cloth hood with a short forward visor, a 4 cm green edge trim and a dark lining (loop 1: the hood is no longer the role green; loop 2: darker than the hoodie and a wider trim), the face showing above a dark cloth mask, a dark belt with 3 cm green piping, pouch), all on `ubc-superhero-male`, 9,000-9,800 triangles each against 10,000. `guard.blocky` is the earlier rigid-box guard, kept to compare. `node backends/blender/cli.mjs --no-library <ids>` rebuilds characters without touching `out/anim`.
- **Clips** `clips/<name>.json` (`schema/clip.schema.json`): 30 fps, linear keys, quaternion rotations per bone, translation only on `root`/`hips`, `loop` closes exactly (frame `frames` = frame 0), in place with `rootMotion.speed` in m/s and the stride maths written out. `rootMotion.mode` is `in-place` only when the root spans under 1 cm; a one-shot whose root travels (a fall) says `root` and gives its `delta`, and the engine applies or bakes it. In every library, every base clip keys the same channels: all rotations plus `root` and `hips` translation (constant where unused), so an engine that keeps unkeyed channels when it switches clips never inherits a stale pose. `layer: "overlay"` clips own only their `mask` bones (`hold_torch_R`): play them over any base clip and drop the base clip's tracks for those bones. Game speeds never go in clips; `targets/<game>-characters.json` maps a game's gaits to clips and playback rates.
- **Outputs**: one animation library per rig, `out/anim/<rig>.glb` (skeleton plus one glTF animation per clip, `extras` carry `loop`, `layer`, `mask`, `speed`), and per character `out/<id>.glb` with the skinned mesh at the scene root, the `root` joint tree, sockets and no clips. Engines bind library clips to any character on the rig by joint name. Both are byte-stable run to run on the same Blender (a JSON-only post-pass rounds node transforms to 1e-6); the manifest also keeps a `structureHash` that ignores float noise, and `FORGE_BLENDER_TEST=1 node --test validate/character.test.mjs` rebuilds and compares.
- **Clip set** (`clips/`, 16): locomotion `walk` 1.35, `walk_guard` 1.875 (guard patrol, 133 steps/min), `walk_brisk` 2.1, `walk_cautious` 0.94 (CMU 91_18 careful walk, 100 steps/min, head level), `sneak` 0.6, `sneak_fast` 2.34 (procedural grounded quiet run: no flight phase, 87% height), `jog` 3.03, `run` 3.44 (164 steps/min), `crouch_walk` 0.9 and `drag_body` 0.94 m/s (direction `-z`: walks backwards facing +Z); stills `idle`, `crouch_idle`, `look_around`; overlays `hold_torch_R`, `hand_belt_L` (guard), `hold_strap_L` (civilian). `jog`, `run`, `sneak` and `walk_cautious` are mocap (CMU 35_17, 139_29, 91_18) fitted by `tools/derive-clips.mjs` (`headLevel`, `bobScale` and stride options); the rest are procedural. `rootMotion.direction` is `+z` or `-z`; engines move the entity that way at `speed` while the body faces +Z.
- **Role overlays are solved to body sockets** (`engine/skeleton.mjs` `solveArm`, two-bone arm IK): `hold_strap_L` puts the left grip point on the civilian's `strap_grip`, `hand_belt_L` the thumb on the guard's `belt_thumb`, `hold_torch_R` the fist on the guard's `torch_carry` at the sternum line with the elbow tucked and the beam 25 degrees down. The grip point is `[+-0.075, -0.035, 0]` in the hand bone.
- **Hand poses and eyes**: each base body carries glTF morph targets `handL_<pose>` and `handR_<pose>` (relaxed, grip, fist, point; `base.hands` gives the finger curls on the source finger bones, baked before the fingers fold onto the hand bone). Default weights select `relaxed`. A clip's `extras.hands` (`{left, right}`) names the pose to show; an overlay's hand wins over its base clip's (`viewer/character-player.js` `applyHands`). Morph accessors are sparse. Eyes keep the CC0 `T_Eye_Brown.png` look without a texture: each eye face is classed by the texel under it into sclera, iris and pupil materials (`mesh.texture.classes`).
- **Bodies and cloth**: `base.slim` scales each source bone's flesh toward its axis before the fit (slimmer chests and arms per role). Garments take `loosen` zones (crotch, seat, chest: the cloth stands off instead of showing anatomy), and open edges are cut straight across their bone before and after Shrinkwrap (`straightHem`, default on). Straps take `bones` to weight them to the pelvis only (no belt sag in a crouch). The hood takes a `crown` slot (the player's top-visible green).
- **Legs:** no knee goes straighter than `KNEE_MIN_DEG` (3°, `engine/skeleton.mjs`); procedural gaits lower the hips only where a foot would need more reach, so knees are about 4° at heel strike and the trailing thigh extends 13-16° at toe-off. The importer uses the same floor (it was a 16° floor from a 0.99 reach clamp).
- **Secondary motion** (procedural): arms trail the opposite leg by 2-3 frames, forearms and hands follow on a damped spring, the chest counter-rotates 2-6° against the pelvis a frame late and dips on the down pose, and the head settles on a spring. The idle is contrapposto (weight leg about 4°, free knee about 20°, sway under 3 cm).
- **Game mapping** (`targets/ghost-ledger-characters.json`, generated): m/s = units per tick × 20 / 256 × `metresPerTile` (1.0, the forge-wide scale; DECISIONS.md 2026-12-17). Every game gait names a clip, a rate, its overlays and a `kind` (walk, crouch, jog, run; `quiet` gaits keep a foot down); `make-targets` also appends any missing gait clip or overlay to each character's `clips` list; `validate/speed-band.test.mjs` recomputes the rates from the raw units and fails outside 0.8-1.25x, fails when a gait's clip or overlay is missing from the built library or its character's clip list, fails when the game config changed since the file was written, and checks naturalness at the game speed: effective steps per minute (walk 90-140, crouch 70-130, jog 140-175, run 155-185), step length (at most 0.5 of body height walking, 0.75 running) and no flight phase on quiet gaits (`validate/pose-metrics.mjs` prints spm, step, flight, hip bob and head pitch per clip). `colliderRadius` is the game's mover radius at this scale (0.35 m). The game folder defaults to `../llm-stealth/game` beside the forge; `FORGE_GAME_DIR` or `--game` overrides it.
- **Pose sanity** (`validate/pose.test.mjs`): knee floor and fold, near-straight contact and hip extension on the procedural walks, arm extremes off the contact frames, height tiers (sneaks at most 87% of standing head height, crouches at most 75%), each character's hands outside its own torso (the torso profile is read from its built glb, 1 cm tolerance, every listed base clip and every overlay over its game base clips and idle), role overlays within 4 cm of their socket at four phases, and the torch carry's tucked elbow, level forearm, fist position and beam.
- **Checks** (`validate/character.test.mjs`, own FK): joints equal the rig and rest at its heads, inverse binds are pure translations, a rigid character's vertices have one joint at weight 1 and a base body's have at most 4 non-negative weights summing to 1 (and really blend), overlays touch only their mask, each clip lasts frames/fps and loops, and in every base clip each planted heel or toe point drifts under 2 cm when the entity moves at the clip's speed (measured: 0.0 mm; a 7% speed error shows 5.3 cm and fails). For base bodies the skinned mesh is also posed with linear blend skinning at 12 frames of every base clip: it never sinks more than 3 cm below the floor, and whenever a rig sole point is planted the lowest vertex is within 3 cm of it (measured: 0.0 mm lowest, at most 9.6 mm above the floor on planted frames, in run).

### Imported clips (retargeted from free libraries)

```sh
blender -b --factory-startup --python tools/retarget.py -- tools/retarget-jobs.json clips-imported/raw [names...]
node tools/retarget-clean.mjs [names...]   # clips-imported/<name>.json + index.json (provenance, slide numbers)
node tools/retarget-library.mjs            # out/anim/<rig>.imported.glb (clips named imp_<name>; the viewer adds them to the picker)
node tools/retarget-preview.mjs [names...] # previews/imported/<name>.png, four stills per clip
```

- **Sources** (`sources/SOURCES.md`, licences read on each primary page): Quaternius Universal Animation Library Standard (CC0), KayKit Character Animations 1.1 (CC0), 48 CMU mocap takes in Hahne's BVH conversion (CMU: free for all uses, not to be resold as data; acknowledgement in each clip). Never Mixamo, AMASS or SMPL. `sources/INVENTORY.md` maps every clip the game needs to a source and gives the real coverage.
- **Retarget** (`tools/retarget.py`): each forge bone takes its source bone's world rotation relative to the source T-pose (CMU: Hahne's added frame 1), with a per-bone offset so a source that is not exactly in T-pose keeps its own shape; hips travel is scaled by leg length. `tools/retarget-clean.mjs` then keeps one straight gait cycle (mocap), removes the travel (in place, speed measured and stored), spreads the loop mismatch so the last frame meets the first, starts on left-foot contact, and locks planted feet with the two-bone IK from `engine/skeleton.mjs` (a near-flat foot is laid flat; a toe strike pins its toe). One-shots carry the hips' low-passed ground travel on `root`.
- **Plausibility gate** (`tools/retarget-clean.mjs`): step length against leg length (walks 1.0, jogs 1.35, faster runs 1.8), cadence bands, facing within 15° of travel (unless the job sets `allowFacing`) and mean chest lean under 60°. Failures stay on disk but are marked `excluded` in `index.json` and left out of the imported library: Quaternius `run` (2.5 m steps) and `sprint`, both Quaternius crouches (chest about 78° from vertical), CMU `sneak_B` (33 spm, body 23° off its travel). KayKit sources take `armAdduct` (30°) so their arms hang by our narrower body.
- **Format:** the clip schema; provenance (library, licence, original clip, leg scale, slide before and after the lock) is in `clips-imported/index.json` and the clip's `references`. The gate also warns (`gate.warnings`) when the feet slid more than 60 mm before the lock (scaled up above 1.35 m/s): the lock makes "0 mm" true by construction, so the slide it removed is the real retarget quality.
- **Managed output:** `out/anim/<rig>.imported.glb` is listed under `animationLibraries` with `imported: true` (scene and skin `<rig>_imported`, clips `imp_<name>`), pinned by the lock, credited, and tested by `validate/imported.test.mjs` (safe names, exactly the clips that passed the gate, uniform channels, root motion, provenance). They are not in `clips/`, so the main library and its tests are untouched until a clip is promoted.

### Rig v2, chunky bodies and the locomotion contract (round 3, 2026-12-17)

- **Rig `humanoid-v2`** (`rigs/humanoid-v2.json`, generated by `tools/make-rig-v2.mjs`; 40 bones): adds VRM `leftShoulder`/`rightShoulder` (Godot's SkeletonProfileHumanoid requires them) and two joints per finger (`*ThumbMetacarpal/Proximal`, `*IndexProximal/Intermediate`, ... `*Little*`), each with a `curl` axis. Legs, hips height and `footContacts` are identical to v1, so strides, speeds and foot locks carry over; the torso is shorter and the arms sit lower (chunky proportions). Every character and both libraries (`out/anim/humanoid-v2.glb`, `humanoid-v2.imported.glb`) use it; v1 files stay on disk and leave the manifest.
- **Hand poses are bone keys now.** `rig.hands.poses` (relaxed, grip, fist, point: two curl angles per finger) are keyed into every clip's finger joints when the library is built (`engine/character.mjs` `fingerFill`), from the clip's `hands`. They play in any engine and in scenes with no extra code; overlay masks include the hand's fingers, so an overlay's grip wins. No hand morphs on v2 bodies.
- **Chunky bodies** (`bases/ubc-chunky.json`): the same CC0 Quaternius body reshaped per bone (`proportions`: head 1.70 (was 1.9 until loop 1; the head-attached caps, eyes, hoods, sockets and `headShape` were scaled with it), hands 1.3; `soften`: Taubin smoothing of the face) with leg length kept, so every clip still fits. Bulk comes from `slim` above 1 (max 1.4). Button eyes (black discs with a glint) replace the textured eyes. Garment regions are cut along their plane bounds (`build_character.py` `split_planes`), so yokes and hems are straight.
- **Turn clips:** `turn_90_L`, `turn_90_R`, `turn_180`: stepping turns in place, head leading, authored at 120°/s; the root bone carries the yaw and `rootMotion.turn` (manifest clip `turn`) says how much to add to the entity's facing at the end. Play at 1.5x for an alerted 180°/s.
- **Locomotion contract** (`targets/<game>-characters.json` `locomotion`, copied into each manifest character): turn rates (120 relaxed / 180 alerted), turns over 45° play a turn clip, `minCornerRadius` 0.4 m and a per-gait `cornerRadius` (speed / turn rate) for filleted patrol corners, eased `accel` 0.4 s / `decel` 0.45 s with playback rate scaled by speed, and role idle overlays. Looping gaits list heel-strike frames (`contacts`) so a stop lands on one. Each character names its `gaze` socket (head bone, between the eyes) for the view cone.
- **55 px silhouettes without a browser:** `validate/silhouette.mjs` skins a built body in JS and rasterises it through the iso camera; `node validate/silhouette.mjs player.basic 55` prints best-phase IoU for each gait pair, and `silhouette.test.mjs` holds the player walk/run pair at 0.76 or less.
- **Viewer:** a base clip change cross-fades over 0.25 s and keeps the gait phase (`setClip(name, { fade })`; renderers pass `fade: false`).
- **Draw merge** (2026-12-18, `engine/char-merge.mjs`, run by the Blender backend after export). Every matte slot (roughness 0.6 or more, not emissive) becomes one primitive, `char_body`. A glossy slot (the eye glint, steel) and each emissive slot (the torch lens) stay as their own primitives. The result is 2 primitives for the player and the civilian and 3 for the guards, down from 9-14. The manifest gives `primitives`, `materials` (glTF names) and `slots` (every palette slot used).
  - `char_body` contract: `baseColorFactor` is white. COLOR_0 (float VEC3, linear) holds each slot's palette colour. `extras.forge.tint` is the area-weighted mean colour. `extras.forge.slots` = `[{ slot, first, count }]` gives each slot's index range.
  - **Body value lift:** anything that set `emissive = material.color x lift` must use `emissive = COLOR_0 x lift` per vertex on a vertex-coloured material. In Three.js that is `liftBody` in `viewer/scene-player.js`: emissive is set to the lift scalar, and one shader line multiplies it by `vColor`. An engine that can only take one colour uses `tint x lift`. The role-colour hull and the x-ray rim are unchanged: they read only the geometry.

### Engine mapping kits (`kits/`, generated by `tools/make-kits.mjs`)

Forge bones rest with identity rotations, so no engine can guess their axes; these files do the one-time mapping.

| Engine | File | How to use |
|---|---|---|
| Godot 4 | `kits/godot/humanoid-v1.bonemap.tres` | Import dock > Skeleton3D > Retarget > Bone Map: load it (profile `SkeletonProfileHumanoid`, keys `bone_map/<ProfileBone>` as in Godot's `bone_map.cpp`). Keep Overwrite Axis on; it is safe because the rests carry no information. |
| Unity | `kits/unity/humanoid-v1.ht` | **Unverified**: never loaded into Unity, and its YAML layout is from memory (the manual documents only First/Second). FBX route only: Avatar > Configure > Mapping > Load, First = Humanoid bone, Second = model bone; if Unity refuses it, map once by hand and save over it. A glTFast import has no Model Importer Avatar tab to load it into; building the avatar with `AvatarBuilder.BuildHumanAvatar` from `kits/unity/humanoid-v1.json` is the planned route (critique round 2, TI2-6). |
| Unreal 5 | `kits/unreal/humanoid-v1.chains.json`, `make_ik_rig.py` | `py kits/unreal/make_ik_rig.py <mesh> <new IK rig>` in the editor builds the IK Rig: retarget root `hips`, 7 chains named like the UE5 Mannequin's so fuzzy chain mapping pairs them, and IK goals `LeftHandIK`, `RightHandIK`, `LeftFootIK`, `RightFootIK` on the chain end bones. It stops with an error if this Unreal has neither `set_retarget_root` nor `set_pelvis` (5.6 moved pelvis settings into op profiles) or a goal or chain is refused. Pose the arms to Manny's A-pose once in the retarget pose. Not yet run in an editor. |
| All (rig v2) | `kits/godot/humanoid-v2.bonemap.tres`, `kits/unity/humanoid-v2.ht`, `kits/unreal/humanoid-v2.chains.json` + `make_ik_rig.humanoid-v2.py`, `kits/blender/restore_bone_tails.humanoid-v2.py` | Same use as the v1 rows. Godot gets shoulders and fingers under the VRM 1.0 names its profile uses. Unity names fingers with spaces and its thumb runs Proximal/Intermediate/Distal for VRM's Metacarpal/Proximal/Distal (`unityName` in the generator); **unverified** in a Unity editor. Unreal adds `LeftClavicle`/`RightClavicle` chains; the whole script, and especially the IK goals, is **unverified** (no Unreal here); goals only matter if the IK Rig also solves IK. |
| Blender | `kits/blender/restore_bone_tails.py` | After importing a forge glb: sets 30 fps, gives every bone its tail and zero roll from the rig file, and re-keys every action from sampled armature-space matrices so the motion is unchanged (`blender -b --python kits/blender/restore_bone_tails.py -- file.glb --verify` checked 15 actions at 0.00 mm). Blender 4.4+ layered actions are handled. |

### References for the character work

`references/01-humanoid-rig.md` (VRM names, `root` bone, T-pose, translation only on root/hips), `02-locomotion.md` (left-foot contact at frame 0, exact loops, ~60% stance walk and < 50% run, ~5 cm hip bob twice per cycle, sneak 30-50% of walk, crouch hips ~40% lower, two-bone IK), `04-lowpoly-look.md` (linear colours, metallicFactor 0), `05-gltf-engine-agnostic.md` (skin rules, loop in extras, unique names). Also read for this work: the VRM 1.0 humanoid and T-pose pages (github.com/vrm-c/vrm-specification, VRMC_vrm-1.0 humanoid.md and tpose.md); gait tables PMC1866234 and PMC8217618; Patoz et al. 2022 (duty factor); en.wikipedia.org/wiki/Walk_cycle and the SIGGRAPH HyperGraph walking notes; Heuvel, "The Right Foot in the Wrong Place" (SIGGRAPH 2021). Base bodies: Blender manual, Decimate modifier (https://docs.blender.org/manual/en/latest/modeling/modifiers/generate/decimate.html: Collapse ratio, Symmetry, Triangulate) and the armature "Apply Pose as Rest Pose" workflow the fit reproduces; Quaternius pack page for the licence. Character polish (owner review, 2026-12-17): Blender manual sources on projects.blender.org/blender/blender-manual (docs.blender.org refused automated reads): `modeling/modifiers/generate/decimate.rst` (Collapse "Vertex Group: controls what parts of the mesh are decimated", Factor; the direction was then measured: the group is collapsed, inverted it is spared), `modeling/modifiers/deform/shrinkwrap.rst` (Nearest Surface Point; Outside: "the vertex is not moved if it is already outside the target"; Offset), `scene_layout/object/editing/shading.rst` (Shade Auto Smooth: sharpness by the angle between faces); Quaternius Modular Character Outfits (quaternius.com/packs/modularcharacteroutfitsfantasy.html, CC0): outfits are separate modular parts made for the Universal Base Characters. Taubin, "A signal processing approach to fair surface design" (SIGGRAPH 1995), lambda 0.5 / mu -0.53 [memory]. Thief hood (owner review, 2026-12-17, "looks like a submarine diver"): Quaternius Modular Character Outfits (quaternius.itch.io/modular-character-outfits-fantasy: outfits as separate modular parts on the Universal Base Characters, CC0); KayKit Adventurers (kaylousberg.itch.io/kaykit-adventurers, CC0; the listing did not confirm a hooded rogue, so no shape was taken from it); Klei forum, "Decoding the perfect visual feedback of Mark of the Ninja" (forums.kleientertainment.com/forums/topic/171871: in shadow the character is a monochrome silhouette, so the shape must read without its colour); creativebloq.com, "How to design instantly recognisable characters using strong silhouettes" (read in grayscale first); Shadow Tactics fan analysis of Aiko (vigaroeentertainment.blogspot.com/2024/10/shadow-tactics-analysis-aiko.html: the face stays readable; nothing found on her hood itself).

## Licence notes

`renderers/three-preview/vendor/`, `viewer/vendor/` and `validate/vendor/` (GLTFLoader for the consumer test) hold Three.js, MIT licence (`LICENSE_three_MIT`). `sources/` and the clips and bodies made from them come from the libraries listed in `sources/SOURCES.md` (CC0, and CMU's free-for-all-uses terms). Everything else is original to this project. Colours in `palettes/llm-stealth.json` come from that game's art tokens.

Licences travel with the outputs (`engine/provenance.mjs`):

- every .glb holding third-party data carries glTF `asset.copyright` naming each library, its SPDX id and its page, plus the CMU acknowledgement where CMU takes are inside;
- the manifest gives each character a `provenance` list and each library clip a `provenance` record: `{ origin: forge | third-party, library, spdx, file, sha256, take }`, with `spdx` `CC0-1.0` or `LicenseRef-CMU-Mocap`;
- `out/CREDITS.md` is generated from the manifest on every build, carries each library's credit line (CMU's word for word) and lists where each is used. A game's credits screen can show it as is. `node tools/stamp-provenance.mjs` brings Blender outputs built before this up to date without starting Blender.

## Moving parts, states, kits and collision (props, 2026-12-17)

- **Names:** node, mesh and material names write `_` for `.` (Godot and Unreal rename dotted names). Dotted ids stay in `extras.forge.id` on the root; each material carries `extras.forge.slot` (its palette slot). Match by extras or by the sanitised name (`steel.edge` → `steel_edge`).
- **Pivots:** a group with `"pivot": "<name>"` becomes its own glTF child node (origin at the group's `at`, rest rotation its `rot`, its own mesh). Pivots may nest (the vault `slab` holds `wheel` and `pointer`); `mirror`/`repeat`/`radial`/`along` are refused on a pivot group, so write left and right leaves as two groups.
- **States:** spec `states: { <state>: { <pivot>: { at, rot, scale } } }` plus `state` (the default, which is the pose written in the file). The manifest lists `nodes` (rest transforms, with `parent`) and `states[state][node] = { translation, rotation, scale? }` for every pivot. Engines snap or tween between them (Godot AnimationPlayer tracks, Unity Animator, plain lerp/slerp). Colour-only states are material swaps: dim `lit_*` emissive for lights off, tint the `lit_ok` reader LED for locked. `variantOf` is only for real silhouette changes (broken, destroyed).
- **Snap:** `snap: { grid: 1, pivot: tile | edge | vertex }`. `tile`: origin on a tile centre (props, floors, blocks). `edge`: origin on a tile-edge midpoint, the piece running along X (doors, gates, shutters, partitions, `wall.straight`, `wall.window`, `wall.glass`, `skirting.straight`). `vertex`: origin on a grid point (`wall.corner`, `wall.t`, `wall.cross`, `wall.end`), arms reaching the edge midpoints so neighbouring points meet half way. Origins stay at the footprint centre so pieces rotate in place (centred-origin rule from modular-kit practice).
- **Wall kit:** 1 m grid, 0.125 m thick on the grid line, 2.8 m high, dark `wall.face` faces with a light `wall.cap` top band (art round 1: the 2D plan's light wall band is the wall seen from above). A run end at a door gap uses `wall.end` (extended 0.0625 m with a dark jamb face), leaving a 0.875 m gap for `door.basic`/`door.frame` (0.775 m clear). Diagonal and arc chords: scale `wall.straight` or `wall.glass` along X. Floors: `floor.<room kind>`, 1 x 1 m, 0.02 m thick.
- **Wall-mounted and ceiling props** (`light.switch`, `fuse.box`, `lamp.ceiling`) keep a tile-deep footprint so they place on a tile centre like any prop; the back sits on the wall face at z = -0.4375, the lamp hangs from 2.8 m.
- **Checked references:** the build refuses an `iso.standIn` that is not an effect in `vfx/`, a `proxy.id` that is not another asset in `specs/`, a collider on a node that is neither the root nor a pivot, a collider reaching more than 0.25 m outside the footprint (rest pose), a material swap to the same slot, and a self-crossing extrude outline.
- **Collision sidecar:** `out/<id>.physics.json`, OMI_physics_shape vocabulary (`box` full size, `cylinder`, `capsule` total height), each shape on a `node` (`root` or a pivot, so a door leaf's box follows the leaf). Default: one box per node around its mesh; items, decals, flat and ceiling pieces get none. Passable structures (doors, gates, shutters, stairs, exits, canopy) list `colliders` in the spec instead. Not a glTF extension: every physics extension is still a draft.
- **Budgets:** `styles/<style>.json` `budgets` caps triangles per `class` (lowpoly-flat: kit 300, item 200, prop 800, structure 1500, vehicle 1500; detailed-smooth: hero 20000).
- **Hub copy:** `node tools/export-hub.mjs [dir]` copies `out/` props, their physics sidecars and `viewer/` into the hub, writes each model as a standard embedded `.gltf` (`--wrap`: the old `<file>.glb.json` wrapper, `{ sha256, glbBase64 }`), and points the hub manifest at them. `tools/export-hub-characters.mjs` does the same for characters and every animation library (the imported one included) and copies `CREDITS.md`.
- **Contact sheet:** `node renderers/preview.mjs && node renderers/sheet.mjs` writes `previews/_sheet.png`.
- **Targets:** `targets/ghost-ledger.json` lists what Ghost Ledger's 4 playable maps place, with footprints, states, priority and the forge id for each.

## Finish: style `lowpoly-soft` (art and visual round 2, 2026-12-17)

Every prop spec uses `styles/lowpoly-soft.json`: `lowpoly-flat` plus three style fields, so the finish reaches every asset at once (`lowpoly-flat` still builds the old bytes).

- **`autoBevel: { max, ratio, min }`:** every `box` becomes a chamfered box with bevel `min(max, ratio × smallest side)`; under `min` it stays square, and `"bevel": 0` on a part opts out.
- **`bevelNormals: "weighted"`:** chamfer corners take the normal of the big face whose plane they lie on, so big faces stay flat and the chamfer blends between its two faces: the soft edge highlight of KayKit's bevelled, smooth-shaded kits, without bending the big faces.
- **`shade`:** the baked `COLOR_0`: a height gradient over `footprint.h` from `gradient[0]` × a cool `shadeTint` at the base to `gradient[1]` × a warm `lightTint` at the top (warm light, cool shadow), floor contact on faces that don't face up (`contact` over `contactReach`), darkening where a vertex touches another part (`touch` within `touchReach`), a per-part value jitter (`jitter`, a hash of the asset id and the part, so copies and floor tiles differ) and a lighter chamfer (`edge`). Glowing slots and cut caps stay at 1; floors take only the jitter.
- **Room kit** (`node tools/make-room-kit.mjs` writes the wall and floor specs): walls carry a skirting, a two-tone wainscot (`wall.panel`), a chair rail, an overhanging coping and a mid panel seam; `wall.window` has a proud frame and a deep sill. Floors are one seamless slab per tile (loop 1: grout, joints and pits drew a 1 m grid over every merged floor), a square frustum whose sides are undercut so no seam lines show between tiles; the room reads by its floor colour. Learned from Kenney Building Kit (coping, plinth, proud frames) and KayKit Dungeon (trims, tile and plank variants). `node tools/format-spec.mjs <files>` prints specs in the house layout.
- **Look check** (`validate/look.test.mjs`): `COLOR_0` on every shaded primitive, at most one saturated non-glowing accent slot per asset (Kenney Building Kit's one red door, KayKit City's one accent per building), and the brightness spread under `lights/neutral.json`: HSV value p10-p90 over each asset's visible surface from the game camera (`validate/look.mjs` mirrors Three's lighting and ACES fit). Every standing prop must reach 0.10 and the prop mean 0.33; the packs' whole-scene store shots measure 0.60-0.69.
- **Light presets as data** (`lights/night.json`, `lights/neutral.json`, `schema/lights.schema.json`): ambient, moon, exposure and emissive scale, with units (point and spot in candela, as `KHR_lights_punctual`). Effects ship their own lights in `out/vfx-manifest.json` `runtime.light` with `unit: "candela"` (lamp pool 30 cd at 2.4 m since art round 3, torch 40, alarm 30, exit glow 2, objective 1.5).
- **Readability room** (`npm run readability`, `tools/readability/room.html`, lifted from the art critic's round-2 room): characters skinned and posed through `viewer/character-player.js`, effects through `viewer/vfx-player.js` with their own lights, emissive at 1.0, lights from the presets, lamps placed as `lamp.ceiling` (their `pool.light.warm` stand-in brings the light), pickups on the floor; scenes `office`, `archive`, `doors`, `signals`, `decals`, `corridor`. Each shot also records the frame's value p10-p90 (`previews/<prefix>stats.json`).

## Finish: style `chunky` (art round 3, 2026-12-17, owner: KayKit-style cartoon)

Every prop and kit spec now uses `styles/chunky.json` (the default for new specs; `tools/make-room-kit.mjs` and `tools/make-dressing.mjs` write it). `lowpoly-soft` stays for old bytes and is no longer used.

- **Chunk** (`style.chunk`): box, cylinder, torus and decal parts whose largest side is under `dropBelow` (3.5 cm) are left out, and box sides between `thinFrom` and `minThickness` (1.1-3 cm) grow to 3 cm across X and Z only (never in height, so nothing sinks into a floor or shelf). Signal (`sig.*`), glowing and `cut.keep` slots are never dropped; a part opts out with `"chunk": false` (floor slabs do, to keep the top at y = 0).
- **Bigger chamfers** (`autoBevel` up to 5 cm, 22% of the smallest side) and a **softer baked gradient** (0.72 to 1.0, light contact darkening, 4% jitter): KayKit's one soft ramp instead of a shaded render.
- **Kit walls** (`shade.wall`): the face is split at the rail and darkens from the rail (0.935 m) to the coping, so a 2.8 m back wall never outshines the floor. Trims are chunkier (16 cm skirting, 7 cm rail, 10 cm coping), the panel seam is gone, wall footprints are 0.2 m deep.
- **Palette**: brighter, warmer prop colours (wood, cardboard, paper, plastics, fabric, olive, putty), floors one step lighter (luminance 0.094-0.108) and every wall face and trim at or under the darkest floor (`validate/night.test.mjs`). Signals still reach 2.5:1 on every floor and wall face (`sig.use`, `sig.switch`, `sig.locked` lifted for that). Slots that characters share (`metal`, `steel.edge`, `plastic.dark`, `rubber`, `lit.torch`) are unchanged.
- **Hero features**: lit product window and header on the vending machine, a big monitor with screen rows and a mug, a bright bottle and cup stack on the cooler, a paper wad on the bin, LED dot rows in three colours on the rack, proud van wheels with hubcaps.
- **Set dressing** (`specs/dress.*.json`, tag `dressing`, written by `tools/make-dressing.mjs`): paper stack, binder row, mug, desk lamp (with a `light` socket), desk phone, archive box, box stack, clipboard, small plant, cable run, exit sign, wall clock, notice board, extinguisher, wall vent. Wall pieces sit on the wall face at the tile's -Z edge like `light.switch`. Furniture carries `scatter_<n>` sockets (`facing: +y`) on desk, table and shelf tops where a scene may put one small `dress.*` item.
- **One night** (`lights/night.json`, `lightsVersion` 2, `schema/lights.schema.json`): `ambient` (hemisphere, lux) and `lights[]` (KHR_lights_punctual vocabulary with `at`/`aim`) for the viewer, the readability room and scenes (`engine/scene-cli.mjs` reads `lights/<preset>.json`; `scenes/lighting/night.json` is retired). Ambient 6 lx, moon 0.8 lx, lamp pool 30 cd. `targets` hold the night goals at the game camera: brightness spread 0.5, unlit floor at least 0.25 of a pool-lit floor, character contrast 0.25. `validate/night.test.mjs` checks the floor ratio, the wall-floor order, the wall gradient and a reference room's spread (0.42 today, asserted at 0.40 with the gap to 0.5 printed).

## Readability contract (art round 1, 2026-12-17)

Fields below are in the spec, copied into `out/manifest.json`, and defined in `schema/spec.schema.json` and `schema/manifest.schema.json`. They name no engine: each is node names, palette slots or plain numbers.

- **`signal`** (`objective`, `key`, `switch`, `lure`, `doc`, `hide`, `use`, `locked`, `exit`): the interactable class from the game's art direction. The asset carries the palette slot `sig.<signal>` (material `sig_<signal>`, emissive) on a face that is visible from above, and, when it has a `cut`, also on the part that stays (a floor badge). Every asset tagged `interactive` has one. The build refuses a `signal` without its slot.
- **`cut: { at, nodes }`**: cut-away without squashing. The spec says `"cut": { "at": 0.3 }`; the build splits every node at that height (world, rest pose) and moves what is above into a child node `<node>_upper` (`upper` for the root). Hide every node in `cut.nodes` to show the asset cut; nothing outside them rises above `at`. Each cut solid gets a flat cap on the stub, enclosed while the upper part shows: by default (`cap: "own"`, round 4) in the solid's own slot shaded darker, never the background; walls cap in `wall.cap`, the coping tone. `cut.low` (0.9 m on walls, doors and tall props) splits each cut node again into `<node>_low`, listed in the manifest's `cut.low.nodes` (the walls-down band). Upper nodes have an identity transform, so states and sockets are unchanged. Visual only: the physics sidecar keeps the full shapes. Walls, doors, gates, shutters and tall props cut at 0.3 m; shelves at 0.45-0.5 m, over their lowest row of boxes. Stairs never cut (their treads are the floor).
- **`iso: { hide, standIn, note }`**: leave the asset out of a top-down or isometric view. `standIn` names a VFX id to draw on the floor instead (`lamp.ceiling` → `pool.light.warm`; `canopy.dock` has none).
- **`materialStates: { <state>: { <material>: { slot, baseColor, emissive?, metallic, roughness } } }`**: colour-only state changes with their linear factors, so a game swaps the material without reading the palette. `door.basic` `locked` turns the reader LED (`lit_ok`) and the floor badge (`sig_use`) to locked magenta; `light.switch` `off` and `fuse.box` `cut` dim the LED; transforms for the same state, if any, are in `states`.
- **`proxy: { id, use: "play", note }`**: the lighter asset to draw instead in play (`server.rack.hi` → `server.rack`, `chair.office.hi` → `chair.basic`).
- **Palette `variants`**: named recolours by slot (`colourblind`, the Okabe-Ito set for the signal hues; furniture looks `wood.oak|walnut|ash`, `fabric.slate|moss|rust`, `metal.graphite|olive|putty`, `plastic.beige|graphite|white`, `foliage.fern|olive`, from the game's material tokens). Built files use the base slots; swap colours by `extras.forge.slot`.

Rules (`validate/readability.test.mjs`, part of `npm test`):

- metallicFactor 0 in every palette slot (the game has no environment map, so metal faces go dark; use a lower roughness for the metal look);
- floors at least 1.5:1 on the night background (`#0b0e14`, WCAG contrast with the 0.05 flare term) and at least 0.015 apart from each other in OKLab;
- `wall.face` dark (luminance at most 0.08), `wall.cap` (the coping) one step lighter than it, 1.25-1.8:1 (loop 1, reversing round 4's darker coping), `cut.cap` darker than every floor;
- signal slots emissive and at least 2.5:1 on every floor and on wall faces;
- material slots calm: saturation at most 0.45, edge accents at most 0.35 (meaning slots exempt);
- every non-kit, non-flat prop has a slot at least 2:1 on the brightest floor (a light edge on dark props);
- **pickups are read-scaled to at least 0.2 m on their longest side** (the coin is 0.2 m across, the can 0.2 m tall, the keycard 0.2 m) and wall controls get a floor badge (`light.switch` plate 0.13 x 0.2 m);
- tall kit, structures and props (over 1.6 m) have a `cut`, `iso.hide` or a `proxy`.

Stylisation rules, so later agents don't "fix" them one at a time: vehicles are compressed to the game footprint (`vehicle.van` 3.94 m for a 4 x 3 tile footprint); stair flights are at most 45° so they fit 3 tiles.

**Cut-safe kit (art round 2, A2-4):** walls cap their stub in `wall.cap` (spec `cut.cap`), so a cut wall still draws the plan's light line; tall props keep the dark `cut.cap`. A part marked `"stub": true` stays on the stub above `cut.at` (the taped locker's X and "14" on its cap, the lift's call strip). `cut.keep` lists slots that must survive the cut; the build refuses the asset otherwise. The manifest's `cut` gains `cap` and `stub` (the slots still drawn when every cut node is hidden), and the readability lint checks that every signal and identity cue is in `stub`. `server.rack.hi` has a cut too.

**States from above (A2-7, A2-14):** `door.basic` `locked` turns its floor badge and a leaf top-edge strip magenta and has a `lock` socket where the game hangs `lock.padlock` (a separate attachment, since core glTF has no visibility flag); `gate.chain` has a `locked` state (badge magenta, padlock socket `lock`); `door.vault` `unlocked` and `open` turn its 12 dial ticks and a lintel status bar from vault violet to exit green and its badge from locked to use; `light.switch` `off` dims its floor badge (`lit.off`). Signals added: `printer.basic` and `vending.machine` lure, `vehicle.van` hide, `door.vault` locked, `lift.basic` and `stair.flight` use.

Hide spots read by shape: hides (`locker.hide`, `cabinet.hide`) have a sloped lid with the `sig.hide` trim; racks, lockers and vending machines stay flat-topped. Tall story props carry an identity cue on the lid (`locker.taped`: tape X and "14").
