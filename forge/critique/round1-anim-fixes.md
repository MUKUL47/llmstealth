# asset-forge animation fixes, round 1

Fix log for `critique/round1-anim.md`. Owner rule: go with the critic's recommendations. World scale is 1.25 m per tile, and the player's sneak is a fast, quiet stride at the game's speed.

Evidence is in `critique/shots-anim1-fixes/`:

- `iso-100px.png` and `iso-65px.png`: rows are guard, player and civilian; columns are idle, walk, walk_brisk, walk_cautious, sneak_fast, jog, run, crouch_walk and drag_body.
- `side-guard.png`: 6 phases each of walk, walk_brisk (with the torch), sneak_fast, run, crouch_walk and drag_body.

Run `node validate/pose-metrics.mjs` for the numbers.

## Read first: the world scale points the other way

A bigger tile makes every game speed faster in m/s, because m/s = units per tick × 20 / 256 × metres per tile. At 1.25 m per tile:

| Gait | m/s |
|---|---|
| Player walk | 3.52 |
| Player sneak | 2.93 |
| Player run | 4.30 |
| Player crouch | 0.98 |
| Guard walk | 2.34 |
| Guard cautious, and body drag | 1.17 |
| Civilian walk | 1.95 |
| Civilian run | 3.91 |

That matches the critic's own table (its 1.25 m column). It does not match the critic's Q1 prose, which says "the walk becomes 2.25 m/s"; that figure needs 0.8 m per tile.

Humans switch from walking to running at about 2.0 m/s (Froude number about 0.5). So at 1.25 m per tile, the player's "walk" can only be animated as a jog, and it plays the CMU jog at 1.16×.

I built everything at 1.25 m per tile, as instructed. `metresPerTile` is one field in the targets file: `node tools/make-targets.mjs --metres-per-tile 0.8` regenerates it, and the band test then shows which clips need a new fit.

The prop and wall kit is on a 1 m grid. Whichever scale is chosen, props and characters must agree on it in the 3D build.

## Fixed

- **N1 / NI8: speeds come from the game.**
  - `tools/make-targets.mjs` reads, read only, `UNITS_PER_TILE`, `TICK_RATE`, the player's `move.speeds`, the guard and civilian walk, cautious and run speeds, and `drag.speed`. It writes `targets/ghost-ledger-characters.json` (clip, clip speed, rate and overlays per gait).
  - `validate/speed-band.test.mjs` recomputes every rate from the raw units and fails outside 0.8-1.25×. It also fails when the game config has changed since the file was written.
  - All 10 game gaits are in band:

    | Gait | Clip | Rate |
    |---|---|---|
    | Player crouch | crouch_walk | 1.085 |
    | Player sneak | sneak_fast | 1.046 |
    | Player walk | jog | 1.16 |
    | Player run | run | 1.023 |
    | Player drag | drag_body | 1.116 |
    | Guard walk | walk_brisk | 1.116 |
    | Guard cautious | walk_cautious | 1.09 |
    | Guard run | run | 1.023 |
    | Civilian walk | walk_brisk | 0.93 |
    | Civilian run | run | 0.93 |

  - `jog` and `sneak_fast` are re-authored for these speeds; the clip names are kept so character specs still resolve.
- **NI1 / Q3: mocap is the base for locomotion.** `tools/derive-clips.mjs` promotes retargeted mocap into `clips/` and fits it to speed: it retimes the cadence, warps the stride (Heuvel, SIGGRAPH 2021), lowers the hips, leans the torso and tucks the arms, then re-locks the feet with the importer's IK.

  | Clip | Source | Fit |
  |---|---|---|
  | `jog` | CMU 35_17 | as recorded, 3.03 m/s |
  | `run` | the same jog | 20 frames, stride ×1.205: 4.2 m/s, 180 spm, 1.4 m step (stride frequency ≈ 75 + 3.0 × v, PubMed 31079578) |
  | `sneak_fast` | the jog | 25 frames, hips 17 cm lower, 22° lean, arms tucked: 2.8 m/s, head at 85% of standing |
  | `sneak` | CMU 139_29 | 0.6 m/s |
  | `walk_cautious` | Quaternius Walk_Loop | stride ×1.1: 1.075 m/s |

  All have 0 mm foot slide.
- **N2: straight knee at contact and push-off.**
  - `engine/skeleton.mjs` exports `KNEE_MIN_DEG = 3` and `REACH`. `solveLeg` refuses anything straighter. The old 0.995 limit meant a knee floor of about 11.5°.
  - The importer uses the same floor; its 0.99 clamp gave a 16.2° floor on every imported clip, and the imported minimum is now 3.0°. Its IK pole is now the thigh's forward axis, which stays stable on a straight leg.
  - Procedural gaits drop the hips only where a foot needs more reach (the inverted pendulum), and the static drop is 5 mm. A `back` offset places stance behind the hips.
  - Results: walk knee 4.0° at heel strike, thigh 13.4° behind vertical at toe-off; walk_brisk 4.0° and 16.3°. The toe roll now eases in (power 1.4).
  - I used a reach-limited hip height, not the critic's soft-IK effector clamp, because a soft clamp moves the ankle and slides the foot.
- **N4 / NI2: secondary motion on the procedural clips.**
  - Arms trail the opposite leg by 2-3 frames. Forearms follow on a damped spring (2.6 Hz, ζ 0.55), and hand flex lags the swing.
  - The chest counter-rotates 2-6° against the pelvis, one frame late: the pelvis leads and the thorax comes last (Lamoth et al. 2002; counter-rotation grows with speed). It dips 1-2° on the down pose.
  - The head has a spring nod. Measured: arm lag 2 frames, walk chest pitch range 1.9°.
- **N9: idle.** Contrapposto: the weight leg knee is 4°, the free knee 20°, the pelvis drops 4° on the free side, sway is 2 cm, and there is arm and head drift.
- **N10: sneak.** The procedural bent-knee sneak is gone; `sneak` is now the CMU 139_29 mocap. Crouch heads look level or slightly down (`headUp` +6). The crouch walk uses slow placement timing (`slowPlace`).
- **N3 / NI4: height tiers**, from head-top height as a share of standing:

  | Gait | Head height |
  |---|---|
  | walk | 98% |
  | walk_brisk | 97% |
  | sneak_fast | 85% |
  | sneak | 85% |
  | crouch_walk | 72% |
  | crouch_idle | 73% |

  Crouch is a 40 cm hip drop with a 42° chest. The tiers read clearly in `iso-65px.png`.
- **N6: plausibility gate in `retarget-clean.mjs`.** It checks step length per leg length, cadence bands, facing within 15° (`allowFacing` for the sidestep) and chest lean under 60°. Clips that fail are marked `excluded` and left out of the imported library:
  - Quaternius run (2.72 leg lengths per step, 129 spm) and sprint;
  - both Quaternius crouches (chest about 78°);
  - CMU sneak_B (33 spm, facing 23° off its travel).

  KayKit `idle_B` is reworked with a 30° `armAdduct`: arm abduction is now 13-16°, against 19-20° for the Quaternius idle.
- **N7: Blender skeleton.** `kits/blender/restore_bone_tails.py` sets 30 fps and takes bone tails and zero roll from the rig. It re-keys every action from sampled matrices and handles Blender 4.4+ layered actions. Checked on `out/anim/humanoid-v1.glb`: 15 actions, 0.00 mm drift, thighs now point down.
- **N14: pose test.** `validate/pose.test.mjs` checks:
  - the knee floor and fold;
  - contact knee and hip extension on the procedural walks;
  - arm extremes off the contact frames, and the chest dip;
  - the height tiers;
  - hands outside the torso, with every overlay;
  - the torch carry.
- **Hub.** `tools/export-hub-characters.mjs` also wraps `out/anim/<rig>.imported.glb` as `.glb.json`, beside the main library, where the viewer looks for it. It is exported.

## Half

- **N5 / NI9: torch.** The new `hold_torch_R` takes the arm from Quaternius `Idle_Torch_Loop`, which carries the torch in the left hand; it is mirrored to the right.
  - The elbow is tucked further, so the upper arm is 52° below horizontal and the hand sits at 1.17 m, 0.38 m in front.
  - The wrist aims the beam 25° down at the floor ahead.
  - At 55-100 px the long dark torch body still reads as a pointed object, though now lowered rather than aimed. Finishing it needs a prop change (shorter barrel, lit lens or glow on the `torch_beam` socket), which belongs to the body and art agents.
- **NI3: role gait signatures.**
  - Guard: brisk walk plus torch plus `hand_belt_L`.
  - Civilian: brisk walk plus `hold_strap_L`.
  - Player: the quiet stride.

  Guard and civilian still share one walk cycle (no per-role cadence), and the viewer and `targets` play one overlay at a time. The targets file lists both overlays for the guard walk: the engine must layer two masks.
- **N8 / NI7: engine kits.** `kits/` holds a Godot `BoneMap` (`bone_map/` keys checked against Godot's `bone_map.cpp`), a Unity `.ht` (YAML layout from memory; the manual confirms only First = Humanoid bone, Second = model bone), an Unreal chain table with `make_ik_rig.py`, and the Blender helper. They are documented in the README. None is proven in Godot, Unity or Unreal: none is installed here.
- **N6 long takes:** `look_around` and `startled` (221-273 frames, not looping) are not trimmed.

## Deferred

- N11 joint caps, N12 role value bands and facing cues, N13 and NI5 proportions and figurine finish: these are body and art work, and the CC0-body swap changes the question.
- N15 / NI10: importing the unused KayKit and Quaternius clips.
- NI6: head-look additive driven by the view cone.

## Contract changes

1. **No rig change.** humanoid-v1 bone names, hierarchy and rest are unchanged.
2. **Clips in `clips/` (15):**

   | Kind | Clips |
   |---|---|
   | Kept names, new content | `idle`, `walk`, `sneak`, `sneak_fast`, `jog`, `run`, `crouch_idle`, `crouch_walk`, `look_around`, `hold_torch_R` |
   | New | `walk_brisk`, `walk_cautious`, `drag_body`, `hand_belt_L`, `hold_strap_L` |

   Suggested character `clips` lists for the body agent, which only change the viewer's "(not used)" tags:

   | Character | Clips |
   |---|---|
   | guard | idle, walk, walk_brisk, walk_cautious, run, crouch_idle, crouch_walk, look_around, hold_torch_R, hand_belt_L |
   | civilian | idle, walk, walk_brisk, run, look_around, hold_strap_L |
   | player | idle, walk, sneak, sneak_fast, jog, run, crouch_idle, crouch_walk, drag_body |

3. **`rootMotion.direction` may be `-z`** (`drag_body`). The schema enum is now `+z | -z`. Engines move the entity backwards while the body faces +Z. The foot-slide test and the viewer floor follow the sign.
4. **`solveLeg` limits:** it refuses targets that need a knee straighter than 3° (it used to refuse at about 11.5°). `KNEE_MIN_DEG` and `REACH` are exported.
5. **Torch aim:** the overlay points the right hand's −X axis 25° down. The torch prop and `socket_torch_beam` must keep the beam along the hand's −X, as `guard.basic` does now.
6. **Imported library:** `imp_run`, `imp_sprint`, `imp_crouch_idle`, `imp_crouch_walk` and `imp_sneak_B` are gone (gate). `torch_idle` is a source for the overlay only.
7. **`node tools/build-anim.mjs`** rebuilds only `out/anim/<rig>.glb` and its manifest entry; `backends/blender/cli.mjs` still rebuilds bodies and library together. Run `npm run lock` after either.
8. **Targets file** fields changed: `metresPerTile`, `unitsPerTile`, `ticksPerSecond`, `band`, `sources`, and per gait `unitsPerTick`, `speed`, `clip`, `clipSpeed`, `rate` and `overlays`. Gaits are keyed `player.walk`, `guard.cautious` and so on. `unitsPerMetre` is gone.

## Sources (this round)

- Walk-run transition about 2.0 m/s, Froude number about 0.5: https://en.wikipedia.org/wiki/Transition_from_walking_to_running ; https://pubmed.ncbi.nlm.nih.gov/16286854/
- Running stride frequency against speed: https://pubmed.ncbi.nlm.nih.gov/31079578/ ; Nike cadence guide (references/02).
- Thorax and pelvis counter-rotation (pelvis leads, thorax last, opposition grows with speed): https://pubmed.ncbi.nlm.nih.gov/11840116/ ; https://link.springer.com/article/10.1007/s00586-008-0703-0
- Godot BoneMap property format: https://raw.githubusercontent.com/godotengine/godot/master/scene/resources/bone_map.cpp ; https://docs.godotengine.org/en/4.3/classes/class_bonemap.html
- Unity Human Template (First and Second): https://docs.unity3d.com/2022.3/Documentation/Manual/class-HumanTemplate.html
- Unreal IK Rig Python (`add_retarget_chain`, chain mapping): https://dev.epicgames.com/documentation/unreal-engine/using-python-to-create-and-edit-ik-retargeter-assets-in-unreal-engine
- Stride warping: Heuvel, "The Right Foot in the Wrong Place", SIGGRAPH 2021 (references/02). Two-joint IK clamp: theorangeduck.com/page/simple-two-joint (references/02).
