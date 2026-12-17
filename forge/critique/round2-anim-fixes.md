# Round 2 character and animation fixes

Fixer: character + animation, round 2. Covers `critique/round2-anim.md`, plus the character items in `round2-visual.md` (V2-6..V2-11, VI2-5) and `round2-art.md` (A2-2, A2-3, AI2-1). Line-ups at game zoom: `previews/_r2c_before.png` and `previews/_r2c_after.png`. Faces: `previews/_r2c_faces.png`.

## Fixed

- **Eyes (regression)**: the eyes were solid black. Each eye face is now classed by the CC0 `T_Eye_Brown.png` texel under its UV into sclera, iris or pupil, using the palette slots `char.eye.*`. Eyes are no longer decimated (768 triangles).
- **N2-1 / NI2-1 role signatures on sockets**: `solveArm` (two-bone IK, `engine/skeleton.mjs`) solves each overlay to a body socket:
  - civilian `strap_grip` (left hand grips the strap at the chest);
  - guard `belt_thumb` (left thumb in the belt);
  - guard `torch_carry` (right fist at the sternum line).
  - Test: within 4 cm over idle and over the game base clips, at four phases.
- **N2-4 torch reads as a pistol**: the elbow is tucked at the ribs (z ≤ 0.03), the forearm about level, the fist about 25 cm out, and the beam 25° down. The torch is now a short body with a wider head and lens on the hand's thumb axis. A new test replaces the old one.
- **Hand poses**: morph targets `handL/R_{relaxed,grip,fist,point}` are baked from finger curls on the source finger bones (`base.hands`). Clip `extras.hands` picks the pose, and the viewer applies it. The default is relaxed. Strap uses grip, torch grip, run fist, sneak_fast fist, drag grip.
- **N2-2 / N2-3 gaits**:
  - `sneak_fast`: a procedural grounded quiet run. 164 spm, 0.86 m steps, 0% flight, 87% of standing height, head level (-2°).
  - `run`: 164 spm, 1.26 m steps, lean 12°, fist hands. It now differs from the jog (156 spm).
  - `walk_cautious`: CMU 91_18 window 18–26 s, 100 spm, 0.56 m steps, head level, hip bob 5 cm (the take's lunge is flattened by `bobScale`).
  - `walk_guard`: a guard-only patrol walk. 133 spm, 0.84 m steps, half the hip twist.
  - `drag_body`: shorter steps (0.45 m at 124 spm).
  - All rates stay in 0.8–1.25 at 1.0 m per tile.
- **Naturalness test** (`validate/speed-band.test.mjs`):
  - effective spm per kind: walk 90–140, crouch 70–130, jog 140–175, run 155–185;
  - step length ≤ 0.5 × height for walks and ≤ 0.75 × height for runs;
  - quiet gaits never have both feet off the floor.
  - Targets carry `kind` and `quiet`. `validate/pose-metrics.mjs` now prints spm, step, flight, hip bob and head pitch.
- **N2-6 pose test on real bodies**: the torso profile is read from each built character glb (vertices mostly on the hips, spine or chest), so a hand more than 1 cm inside fails. It covers every listed base clip and each overlay set over its game clips and over idle.
- **N2-11 / T2-9 clip lists current**: `make-targets` appends missing gait clips and overlays to each character's `clips`. The todo test is now a hard test.
- **N2-7 floor-test every mapped clip**: already covered. The skinned floor check runs every base clip in the library, and every mapped clip is now in the library (hard test).
- **V2 / A2-2 / A2-3 / AI2-1 value and role mass**:
  - guard: rose cap crown and shoulder boards on a navy uniform, with a dark navy brim (not near-white);
  - civilian: muted lavender shirt;
  - player: lifted grey (`char.thief`, one value step above the floors) with a subtle green hood crown.
  - All colours are new palette slots added after `thief.dark`.
- **Cloth**:
  - `base.slim` slims the chest and arms per role;
  - `loosen` zones at the crotch, seat, chest and belly hide anatomy;
  - hems are cut straight before and after Shrinkwrap (clean guard and player hems);
  - rounded shoes with dark soles;
  - a flared lathe cap crown (not a tin can);
  - armbands are ray-cast straps (no floating or cutting in);
  - the player belt is weighted to the pelvis only (no sag in a crouch).
- **Unreal IK goals**: verified as present (done by the tech fixer).

## Half done

- **Civilian shirt hem**: still shows small notches at the back in close-up. The guard and player hems are clean. It is not visible at game zoom.
- **Coverage (NI2-3)**: 26 new retarget jobs were added:
  - CMU: careful/search walks, drag;
  - KayKit: lockpick, throw, use item, sit, lie, hit, read, crawl;
  - Quaternius UAL: radio talk, push door, kneel check, hit, sit.
  - The imported library now has 36 clips (46 jobs, with excluded ones logged and their reasons).
  - Still excluded: crawl (facing -71°), push_door (facing -21°), drag_heavy (speed 0.09 m/s), and walk_backwards (in-place source, rejected on purpose).
  - `sources/INVENTORY.md` coverage has not been recounted.

## Deferred

- **Shoulder bones (TI2-5)**: the rig is still 18 bones. It needs a rig version bump plus a retarget of every clip, which did not fit this round.
- **100STYLE styles**: not fetched this round.
- Remaining medium N2 items not listed above.

## Contract changes (all additive)

- **Character glbs**: morph targets with sparse accessors, `mesh.weights` defaults, and `extras.targetNames`.
- **Clip schema**: `hands {left, right}`. The manifest's animation library clips carry `hands`.
- **Base schema**: `mesh.texture {path, classes}` and `hands {default, poses}`.
- **Character schema**:
  - `base.slim`;
  - clothes `straightHem` and `loosen[]`;
  - hood `crown`;
  - straps `bones`.
- **New sockets**:
  - civilian `strap_grip`;
  - guard `belt_thumb` and `torch_carry`;
  - the guard `torch_grip` and `torch_beam` were moved to the new torch.
- **Targets**:
  - `guard.walk` is now `walk_guard` with overlays `hold_torch_R` and `hand_belt_L`;
  - each gait has `kind` and `quiet`.
- **Viewer**: `viewer/character-player.js` reads sparse accessors and morphs, and takes comma-separated overlays. `viewer/index.html` was not touched.
- **Validators**:
  - `validate/glb-read.mjs` and `validate/gltf-validate.mjs` now read and validate sparse accessors (in-range rising indices, finite values, min/max) instead of warning;
  - checked: no character glb has NaN or empty positions, morph targets included.
- **Side effect**: `tools/retarget-jobs.json` was rewritten with `json.dump` indent 1, so its layout changed (content is additive).
- **New tool**: `renderers/character-shots.mjs` (`lineup`, `faces`, `holds`, `cloth`).
