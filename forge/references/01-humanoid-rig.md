# 01 Humanoid rig conventions

Scope: bone names, hierarchy, rest pose, root bone and root motion, so `rigs/humanoid-v1.json` stays retargetable to VRM, Unity Humanoid, Godot SkeletonProfileHumanoid, Mixamo and Unreal.

Markers: **[verified]** = read on the cited page this session. **[memory]** = known convention not re-read this session; check before relying on it.

## Rules we adopt

1. **Bone names follow VRM 1.0 humanoid names** (`hips`, `spine`, `chest`, `upperChest`, `neck`, `head`, `leftShoulder`, `leftUpperArm`, `leftLowerArm`, `leftHand`, `leftUpperLeg`, `leftLowerLeg`, `leftFoot`, `leftToes`, and the `right*` mirrors). The current rig already does this (`humanoid: "vrm-1.0"`). Keep it: VRM is an open spec, and Godot/Unity auto-mappers match these plain English names. [verified]
2. **The 15 required bones must always exist**: hips, spine, head, and upper/lower/end bone of each arm and leg (UpperArm, LowerArm, Hand, UpperLeg, LowerLeg, Foot per side). Unity Humanoid needs "at least 15 bones"; VRM lists exactly these 15 as required. [verified]
3. **Optional bones may be added later without breaking clips**: chest, upperChest (needs chest), neck, shoulders, toes, eyes, jaw, fingers. A missing optional parent makes lookups climb to the grandparent (VRM). Do not add `upperChest` unless needed: VRChat warns it causes IK trouble. [verified]
4. **Legs parent to `hips`, not to `spine`**. Arms go chest (or upperChest) → [shoulder] → upperArm. [verified, VRM hierarchy]
5. **Keep a separate `root` bone at the origin (0,0,0), identity rotation, above `hips`.** Unreal root motion needs a root bone at the origin with no rotation; Mixamo-style rigs with hips as root break root motion in Unreal. VRM treats the node above hips as a non-humanoid origin, so `root` is harmless there. Godot's humanoid profile names `Root` (root_bone) and `Hips` (scale_base_bone) as the two special bones. [verified]
6. **Only `root` and `hips` carry translation tracks in clips.** Godot's importer removes position tracks on other bones ("Unimportant Positions") and divides hips/root positions by hips height ("motion_scale"). Other bones animate rotation only, so bone length never changes per character. [verified]
7. **Model faces +Z, +Y up, metres, right-handed.** glTF, Godot's humanoid profile and VRM all agree. Character's left is +X. [verified]
8. **Rest pose: export a T-pose, or ship one.** Unity Humanoid requires a T-pose ("Character not in T-Pose", fixable with Enforce T-Pose); Godot's reference pose is a T-pose (Fix Silhouette exists for A-pose models but is unreliable). The current rig rests with arms down. Either change the rest to a T-pose before characters multiply, or add a `tpose` clip of one frame that engines can use as the mapping pose. Decision belongs to the main agent; flag it. [verified for Unity/Godot; VRM's own T-pose rule is [memory]]
9. **Bone axis convention is engine-specific; don't fight it, document it.** The forge uses identity rest rotations (bone axes = model axes). Godot prefers +Y along the bone (parent → child) and +X bending like a contracting muscle, and its "Overwrite Axis" option rewrites rests on import. Blender's glTF export uses the edit-bone orientation as rest. Keep identity rests in the spec (simplest, engine-neutral), and expect Godot to re-axis on import. [verified]
10. **No scale on joints, ever.** VRM requires positive scale on humanoid bones; animated glTF nodes must use TRS, not `matrix`. Keep scale at 1 on every bone and never animate it. [verified]
11. **Bone names unique within the file**, even though glTF does not require unique names. Unity glTFast needs unique names (`OriginalUnique`) for animation target lookup. [verified]
12. **Keep a retarget map in the rig file** (VRM name → Mixamo name → Unreal Manny name), not separate rigs. See the table below. [names partly [memory]]

## Numbers

| Item | Value | Source |
|---|---|---|
| Required humanoid bones (VRM, Unity) | 15 | VRM humanoid.md, Unity manual |
| Optional finger bones (VRM) | 30 (15 per hand) | VRM humanoid.md |
| Mixamo default fps | 30 fps (Blender default 24, so mismatch plays slow) | lecture2-3d3 Mixamo loop page |
| Root bone for Unreal root motion | at (0,0,0), no rotation | UE 4.27 Root Motion doc |
| Max skin influences per vertex | 4 per JOINTS_n/WEIGHTS_n set; Unreal Interchange truncates to 4 | glTF spec; UE forum bug report |

### Name map (for retarget tables)

| VRM / forge | Mixamo (`mixamorig:` prefix) | Unreal Manny (UE5) |
|---|---|---|
| root | (none; Hips is the root) | root |
| hips | Hips | pelvis |
| spine | Spine | spine_01 |
| chest | Spine1 [memory] | spine_02/03 [memory] |
| upperChest | Spine2 | spine_04/05 [memory] |
| neck | Neck | neck_01 |
| head | Head | head |
| leftShoulder | LeftShoulder [memory] | clavicle_l |
| leftUpperArm | LeftArm [memory] | upperarm_l |
| leftLowerArm | LeftForeArm [memory] | lowerarm_l |
| leftHand | LeftHand | hand_l |
| leftUpperLeg | LeftUpLeg | thigh_l |
| leftLowerLeg | LeftLeg | calf_l |
| leftFoot | LeftFoot | foot_l |
| leftToes | LeftToeBase | ball_l |

Mixamo names Hips, Spine, Spine2, Neck, Head, RightUpLeg, RightLeg, RightFoot, RightToeBase are [verified] via Cascadeur's mapping table; the rest of the Mixamo column and the whole Unreal column are [memory].

## Sources

- https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_vrm-1.0/humanoid.md : required vs optional bone list, hierarchy, legs under hips, positive-scale rule, missing-parent lookup rule.
- https://docs.unity3d.com/Manual/ConfiguringtheAvatar.html and https://docs.unity3d.com/2017.4/Documentation/Manual/ConfiguringtheAvatar.html : "at least 15 bones", T-pose required, Enforce T-Pose, name bones after body parts.
- https://docs.unity.com/en-us/engine/current/manual/animation-section/animation-mecanim/avatar-creationand-setup/root-motion : Body Transform vs Root Transform, Bake Into Pose rules (used in 02-locomotion).
- https://docs.godotengine.org/en/stable/tutorials/assets_pipeline/retargeting_3d_skeletons.html : T-pose facing +Z, Y-up; +Y along bone; Root/Hips special bones; motion_scale; Overwrite Axis, Fix Silhouette; Blender rest = edit-bone orientation.
- https://docs.unrealengine.com/4.27/AnimatingObjects/SkeletalMeshAnimation/RootMotion : root bone at origin, no rotation; Root Motion Root Lock.
- https://forums.unrealengine.com/t/retargeting-mixamo-in-place-animation-to-epic-skeleton/81321/26 and Adobe Mixamo community threads : Mixamo uses hips as root; extra origin root is common practice (community, indicative).
- https://cascadeur.com/help/getting_started/import_fbxdae/using_mixamo_rig_in_cascadeur : Mixamo joint names.
- https://creators.vrchat.com/avatars/rig-requirements : upperChest IK warning.
- https://docs.unity3d.com/Packages/com.unity.cloud.gltfast@6.0/api/GLTFast.NameImportMethod.html : unique names needed for animation targets.
