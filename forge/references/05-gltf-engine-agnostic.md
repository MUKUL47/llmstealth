# 05 Engine-agnostic glTF practice

Markers: **[verified]** read this session; **[memory]** not re-read; **[community]** forum report.

## Rules we adopt

1. **Core glTF 2.0 only; `extensionsUsed` empty for meshes and clips.** Physics hints go in a sidecar (see 07). glTF 2.1 was announced (Khronos blog, June 2026) as backward-compatible but is not released; don't target it yet. [verified]
2. **Units and axes:** metres, radians, right-handed, +Y up, asset front faces +Z. [verified]
3. **Animated nodes use TRS, never `matrix`.** Rotations are unit quaternions (XYZW); validator error `ROTATION_NON_UNIT`. [verified]
4. **Skinning:** `JOINTS_0`/`WEIGHTS_0` are VEC4 → max 4 influences per vertex. Weights ≥ 0, one non-zero weight per joint per vertex, float weights sum ≈ 1 (validator threshold 2e-7 × non-zero count); unused slots weight 0 and joint index 0. Renormalise after quantising. `inverseBindMatrices` are float MAT4 with last row [0,0,0,1], in the same order as `skin.joints`. Unreal Interchange truncates to 4 influences anyway, so never use `JOINTS_1`. [verified]
5. **Skinned mesh node sits at the scene root with identity transform.** Its own transform is ignored by spec; validator flags `NODE_SKINNED_MESH_LOCAL_TRANSFORMS` (warning) and `NODE_SKINNED_MESH_NON_ROOT` (info). All joints share one common root (`root` bone). [verified]
6. **One glTF animation per clip, named exactly like the clip** (`walk`, `sneak`). Inside one animation, each node+path target appears once (`ANIMATION_DUPLICATE_TARGETS` error). Input times: float32 seconds, ≥ 0, strictly increasing, with min/max set (`ACCESSOR_ANIMATION_INPUT_NON_INCREASING`). Default interpolation LINEAR; rotation LINEAR is slerp. [verified]
7. **Looping is not in glTF.** The spec doesn't define playback, loops or auto-start. Carry `loop` in the forge manifest **and** in `animation.extras`. For Godot, a clip name that starts or ends with `loop`/`cycle` imports with the loop flag set; offer an optional export flag that appends `-loop` to looping clip names. [verified]
8. **Accessor `min`/`max` must match the data exactly** (`ACCESSOR_MIN_MISMATCH`/`MAX_MISMATCH` are errors); POSITION always needs min/max. NaN/Inf are forbidden. Set `bufferView.target` for vertex/index views (validator hint). [verified]
9. **Unique node names, ASCII, no spaces or `:`** — glTF doesn't require uniqueness, but glTFast's `OriginalUnique` mode renames duplicates and animation lookup depends on names; Mixamo's `mixamorig:` colon is a known retarget annoyance. [verified for glTFast; colon advice is ours]
10. **Sockets/attach points are plain child nodes of a bone** (glTF allows non-skinned nodes and meshes under joints, e.g. a sword in a hand). Name them `socket_<name>` (e.g. `socket_hand_R`, `socket_torch`). Godot: BoneAttachment equivalent; Unity: child Transform; Unreal: the `SOCKET_` prefix is documented for static meshes (FBX) and not confirmed for glTF skeletal import, so Unreal users will add sockets from the manifest. Keep the socket list in the manifest too. [verified spec; Unreal part community]
11. **Don't rely on Godot name suffixes in the main file** (`-col`, `-colonly`, `-convcolonly`, `-rigid`, `-noimp`, `-navmesh`, `-occ`, `-vcol`, `-alpha`). They are Godot-only; offer them as an optional Godot export profile. `-vcol` sets vertex-colour albedo on import, which matters for COLOR_0-coloured models. [verified]
12. **Unity:** glTFast imports animations for the Legacy system natively; Mecanim clips import but aren't assigned or playable without extra work. Humanoid retarget needs the avatar mapping + T-pose (see 01). [verified]
13. **Unreal Interchange glTF is buggy for skinned meshes** (import offset applied twice to skinned meshes, some bones not imported, skinned glTF splitting into several skeletal meshes in 5.8 presets). Test one character end-to-end before promising Unreal; keep FBX export out of scope unless asked. [community, Dec 2026 reports]
14. **Run the Khronos glTF-Validator (or copy its checks)** on every output; zero errors, zero warnings, infos allowed. [verified codes]

## Numbers

| Item | Value | Source |
|---|---|---|
| Influences per JOINTS/WEIGHTS set | 4 | glTF spec |
| Normalised weight sums | 255 (ubyte) / 65535 (ushort) before normalisation | glTF spec |
| Float weight tolerance | 2e-7 × non-zero weights | glTF spec impl. note |
| Slerp fallback to lerp | when dot ≈ 1 (threshold ~1e-6 suggested) | glTF spec |
| TANGENT.w | ±1.0 | glTF spec |
| GLB v2 size limit | 4 GiB (v3 in 2.1 lifts it) | Khronos 2.1 blog |

## Validator codes worth copying into validate/

Errors: `ACCESSOR_MIN_MISMATCH`, `ACCESSOR_MAX_MISMATCH`, `ACCESSOR_WEIGHTS_NON_NORMALIZED`, `ACCESSOR_JOINTS_INDEX_OOB`, `ACCESSOR_ANIMATION_INPUT_NON_INCREASING`, `ANIMATION_DUPLICATE_TARGETS`, `ROTATION_NON_UNIT`, `ACCESSOR_VECTOR3_NON_UNIT` (normals).
Warnings: `NODE_SKINNED_MESH_LOCAL_TRANSFORMS`, `MESH_PRIMITIVE_GENERATED_TANGENT_SPACE`.
Info/hints: `NODE_SKINNED_MESH_NON_ROOT`, `UNUSED_OBJECT`, `NODE_EMPTY` (expected for sockets), `BUFFER_VIEW_TARGET_MISSING`.

## Sources

- https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html and https://raw.githubusercontent.com/KhronosGroup/glTF/main/specification/2.0/Specification.adoc : axes, units, TRS, skins, weights, animation rules, implementation notes.
- https://github.com/KhronosGroup/glTF-Validator/blob/main/ISSUES.md : issue codes and severities.
- https://www.khronos.org/blog/introducing-gltf-2.1-with-complex-scenes : 2.1 status and contents.
- https://docs.godotengine.org/en/stable/tutorials/assets_pipeline/importing_3d_scenes/node_type_customization.html : Godot suffixes and `loop`/`cycle` clip names.
- https://docs.unity3d.com/Packages/com.unity.cloud.gltfast@6.8/manual/features.html and https://docs.unity3d.com/Packages/com.unity.cloud.gltfast@6.0/api/GLTFast.NameImportMethod.html : Legacy vs Mecanim, name uniqueness.
- https://forums.unrealengine.com/t/interchange-gltf-importer-truncates-skeletal-mesh-bone-influences-to-4-per-vertex/2745391 , https://forums.unrealengine.com/t/interchange-gltf-skinned-mesh-gets-import-offset-applied-twice-bones-only-once/2875623 , https://forums.unrealengine.com/t/ue-5-8-gltf-skinned-gltf-splits-into-several-skeletal-meshes-the-shipped-gltf-pipeline-preset-ships-do-not-combine-regression-from-5-7/2740512 : Unreal Interchange glTF issues (community).
- https://forums.unrealengine.com/t/import-sockets-on-a-skeletal-mesh/373779 : SOCKET_ prefix not read for skeletal meshes (FBX case, community).
