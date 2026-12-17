# references/ index

Researched 2026-12-17 for asset-forge (stylised low-poly, fixed iso camera, engine-agnostic glTF). Each file has **Rules we adopt**, **Numbers** and **Sources** (URL + what was taken). Facts and numbers only; no assets or long text copied.

Markers used everywhere: **[verified]** read on the cited page this session · **[memory]** standard convention not re-read, check before relying on it · **[community]/[vendor]** forum or vendor figure, indicative · **[ours]** our design choice · **DRAFT** unratified spec.

| File | Covers | Read before |
|---|---|---|
| [01-humanoid-rig.md](01-humanoid-rig.md) | VRM / Unity / Godot / Mixamo / Unreal bone names, required bones, root bone, rest pose, name map | touching `rigs/`, characters, retargeting |
| [02-locomotion.md](02-locomotion.md) | key poses, gait numbers, hip bob, cadence, foot sliding, phase matching, two-bone IK, CC0 clip sets, forge clip check | any clip in `clips/` |
| [03-stealth-actions.md](03-stealth-actions.md) | stealth clip list, peek timing, paired takedown / drag alignment, sync points | interaction and takedown clips, prop sockets |
| [04-lowpoly-look.md](04-lowpoly-look.md) | linear colour, COLOR_0 AO, metallic default, flat normals, inverted-hull outline, tri budgets, silhouette | materials, styles, palettes, Blender export |
| [05-gltf-engine-agnostic.md](05-gltf-engine-agnostic.md) | core-only rules, skin/animation rules, loops, names, sockets, Unity/Godot/Unreal importer behaviour, validator codes | the glTF writer, `validate/`, Blender backend |
| [06-vfx-data.md](06-vfx-data.md) | generic emitter + decal fields, curves and gradients, Godot defaults | `vfx/` |
| [07-physics-hints.md](07-physics-hints.md) | collision shape vocabulary, body fields, OMI/KHR/glTF 2.1 status | collision sidecars |
| [08-scenes-lights-cameras.md](08-scenes-lights-cameras.md) | KHR_lights_punctual units and limits, glTF cameras, engine import of lights and cameras | `scenes/`, `engine/scene-cli.mjs` |

## Top rules for agents working now

1. Colours in glTF (`baseColorFactor`, `COLOR_0`) are **linear**: convert palette sRGB hex first; and set `metallicFactor: 0` explicitly (default is 1). (04)
2. Skins: ≤ 4 influences, weights sum to 1, skinned mesh node at scene root with identity transform, bones never scaled, only `root`/`hips` translate in clips. (05, 01)
3. Keep VRM bone names and the `root` bone at the origin; resolve the rest-pose question (Unity and Godot expect a T-pose). (01)
4. Locomotion clips start on left-foot contact at frame 0, close the loop exactly, store speed/cadence, and keep playback rate near 1 (blend clips beyond 0.8–1.25). Sneak should be 30–50 % of walk speed. (02)
5. Paired clips share fps, length and frame 0; the victim root is the origin and the attacker carries the alignment offset; contact moments are named sync events. Sockets are `socket_<name>` child nodes. (03, 05)

## Not researched / open

- Unreal Niagara module mapping; Unreal Interchange unit and socket handling for glTF (only community reports).
- Exact Quaternius / KayKit clip names and lengths (not listed on their pages; would need downloading the CC0 packs).
- Williams' exact walk timing chart (secondary sources disagree).
- VRM 1.0's own T-pose and initial-pose rules (main VRM spec page not read).
