# 07 Rigid-body and collision hints as data

Describe only; the forge doesn't simulate. Markers: **[verified]** read this session; **[memory]** not re-read; **DRAFT** = not ratified.

## Rules we adopt

1. **Collision lives in a sidecar (`<id>.physics.json`) or the forge manifest, not as a glTF extension in the main file.** Every candidate extension is a draft or proposal (table below). [verified statuses]
2. **Shape vocabulary = OMI_physics_shape's:** `box {size:[w,h,d]}` (full size, not half), `sphere {radius}`, `capsule {radius, height}` with **height = total tip-to-tip, ≥ 2 × radius**, aligned to local +Y, `cylinder {radius, height}` (discouraged: some engines approximate it), `convex {mesh}`, `trimesh {mesh}`. Metres. Default values if omitted: box [1,1,1], sphere r 0.5, capsule r 0.5 h 2.0. Convex/trimesh reference a single-primitive mesh; keep convex hulls low-vertex. Trimesh only for static level geometry. [verified]
3. **Shape placement = a node transform** (translation + rotation; no scale — scaling is discouraged in OMI and KHR treats negative scale as absolute). Compound colliders = several child nodes, each with one shape. Put collision nodes as `col_<name>` children of the asset root (empty nodes, no mesh), so they also exist in the glb for engines that want them. [verified]
4. **Body description:** `motion: "static" | "kinematic" | "dynamic"`, optional `mass` (kg; omit → engine computes from volume), `centerOfMass`, `trigger: true` for non-solid volumes (sight cones, noise zones, hide spots). Matches the KHR draft fields (`motion.isKinematic`, `mass`, `centerOfMass`, `trigger`) and OMI (`motion`, `collider`, `trigger` as separate properties). [verified]
5. **Characters: one capsule at the root**, radius ≈ shoulder half-width, height = character height, base at the floor (node at y = height/2). Props: box first, convex only when a box is clearly wrong. [ours]
6. **Optional friction/restitution** use the KHR draft names: `staticFriction`, `dynamicFriction`, `restitution`. Omit and engines use their defaults. [verified names]
7. **Godot shortcut:** an optional Godot export profile may rename collision meshes with `-colonly` (static trimesh) or `-convcolonly` (convex); keep it optional. [verified]
8. **Capsule height convention differs per engine:** OMI and Godot 4 use total height; Unreal capsules use half-height [memory]. Exporters convert; the sidecar always stores total height. [OMI verified, others memory]

## Status table

| Spec | Status (Dec 2026) | Notes |
|---|---|---|
| OMI_physics_shape | OMI Group Stage 1 proposal (**DRAFT**) | Shapes in document-level array; node references by index. Implemented in Godot (PR 78967). |
| OMI_physics_body | OMI Group Stage 1 proposal (**DRAFT**) | `motion`, `collider`, `trigger` per node; supersedes OMI_collider. |
| KHR_physics_rigid_bodies | Khronos **DRAFT** | `motion`, `collider`, `trigger`, `joint`; top-level `physicsMaterials`, `collisionFilters`, `physicsJoints`. Babylon.js loader warns of possible renames. |
| KHR_implicit_shapes | Khronos **DRAFT**, to be superseded | glTF 2.1 puts a top-level `shapes` array (box, sphere, capsule, cylinder, plane) in core. |
| glTF 2.1 core `shapes` | Announced June 2026, **not released** | For bounding volumes; physics colliders left to future extensions. |

## Sources

- https://omigroup.github.io/gltf-extensions/OMI_physics_shape : shape types, fields, defaults, capsule height rule, scaling caveat, status.
- https://omigroup.github.io/gltf-extensions/OMI_physics_body : motion/collider/trigger structure and status.
- https://github.com/eoineoineoin/glTF_Physics/blob/master/extensions/2.0/Khronos/KHR_physics_rigid_bodies/README.md : KHR draft fields, compound shapes via child nodes, scale rules, defaults.
- https://www.khronos.org/blog/introducing-gltf-2.1-with-complex-scenes : 2.1 core shapes, release status.
- https://docs.godotengine.org/en/4.8/classes/class_gltfphysicsshape.html : Godot's shape types.
- https://docs.godotengine.org/en/stable/tutorials/assets_pipeline/importing_3d_scenes/node_type_customization.html : `-col`/`-colonly`/`-convcolonly`/`-rigid` suffixes.
