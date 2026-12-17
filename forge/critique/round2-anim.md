# Animation and character critique, round 2

Critic: animation and character critic (blunt). Date: 2026-12-17, 19:50-20:10.
Scope: `targets/ghost-ledger-characters.json` (1.0 m per tile, regenerated 19:51), `tools/{make-targets,derive-clips,build-anim}.mjs`, `validate/{speed-band,pose}.test.mjs`, `clips/` (15), `clips-imported/` (21, 5 excluded), `out/anim/*.glb`, `out/{guard,civilian,player}.basic.glb` (polished: smooth shading, cloth shells, 9.0-9.8k triangles), `kits/`, the previews (including `_before_polish_*`).

**In flux while I worked:** the tech fixer rewrote the targets file at 19:51 (now 1.0 m per tile). I judged that file. `out/` matched `forge.lock.json` at 19:55, and the anim library matched every `clips/*.json` in duration and speed.

Evidence is in `critique/shots-anim2/`:

| Shot | What it shows |
|---|---|
| `iso-100px-ph12.png`, `iso-100px-ph40.png`, `iso-55px-ph12.png`, `iso-55px-ph40.png` | Iso camera (35° elevation, 45° yaw). Down-sampled to about 108 px and 60 px figures, then blown up with nearest neighbour. Each role plays the gait the targets file gives it, with its overlay. Two phases. |
| `deform-{guard,civilian,player}-{front,back}.png` | All 12 base clips at 4 phases, front and back three-quarter views. |
| `joints-close.png`, `joints-detail.png`, `joints-knees-elbows.png` | Armpit, shoulder, elbow, knee, belt and hem close-ups. |
| `overlays.png`, `overlays-detail.png` | Torch, belt hand and strap hand on their roles. |

The numbers come from the forge's own forward kinematics (`engine/skeleton.mjs`) over every clip frame. Hand penetration was measured with linear blend skinning of the real glb meshes (scripts in the scratchpad, not in the forge). One Blender 5.3.1 run checked the kit helper.

## 1. Verdict: 6 / 10 (round 1: 5)

The foundations are now right:

- speeds come from the game, and all 10 gaits sit in band at 1.0 m per tile;
- locomotion is built on mocap;
- procedural walks land on a straight knee and push off;
- arms trail the legs and the chest counter-rotates;
- the height tiers read from the iso camera (walk 98%, sneak 85%, crouch 72%);
- the Blender kit helper is proven (0.00 mm drift, re-run today).

The new CC0 bodies with cloth shells also deform well at the knee, elbow and armpit. I found no armpit gap.

What keeps it at 6 is what a player actually sees:

1. **The role signatures are broken.**
   - The civilian's "hold strap" hand is an open palm raised at chest height, 16 cm from the strap. It reads as a wave or an oath.
   - The guard's "hand on belt" hangs 14 cm above the belt and 20 cm in front of him, palm out, like he is offering a handshake.
   - The torch carry still reads as a low-ready pistol at 55-100 px.
   - The hands have no fingers, so every grip is a flat paddle.
2. **Four game gaits are in band but don't look natural** once you work out the cadence the playback rate gives:
   - the player's sneak is a slow-motion bounding lope with a flight phase;
   - player walk and player run are the same jog, a frame apart;
   - the run plays at 147 steps a minute, walking tempo;
   - the guard's cautious walk is a 78-steps-a-minute lunge that bobs 10 cm while staring at the floor.
3. **The tests pass things the eye catches.** The pose test's torso box is sized for the old rig. The real bodies put a hand 5 cm into the chest in `sneak_fast` on all three characters, and nothing fails.

## 2. Re-verification of round 1

| # | Round-1 item | Status now | Evidence |
|---|---|---|---|
| N1 | Speed units off by 2.5× | **Fixed.** The targets are generated from the game, the band test passes and the config-drift test passes. **Doc drift:** README "Game mapping" still says `metresPerTile` 1.25, "owner decision"; DECISIONS.md and the targets file now say 1.0. | `node --test validate/speed-band.test.mjs`: 2/2 pass. `targets/…json` `metresPerTile: 1`. README line 230. |
| N2 | Bent-knee gaits, no push-off | **Fixed for procedural; new regressions in the derived clips.** Walk knee is 4.0° at contact with the thigh 13.4° behind vertical; walk_brisk 4.0° and 16.3°. The importer floor is 3°. But the derived `walk_cautious` (Quaternius keyframed walk) lands on a **36-39° knee**, and `sneak_fast` never straightens past **53°**. | `node validate/pose-metrics.mjs`. |
| N3 | Gait tiers alike at zoom | **Fixed for height.** Walk 98%, sneak 85%, crouch 72-73%; crouch reads clearly in `iso-55px-*.png`. New problem: the player's walk and run are the same clip family (N2-3). | pose-metrics; `iso-55px-ph40.png` row 3, columns 4-5. |
| N4 | No overlap or drag | **Fixed, slightly overdone on walk_brisk.** Arm lag is 2 frames, walk chest pitch range 1.9°, and the chest twists against the pelvis over a 20° range (walk) and **32° (walk_brisk)**. walk_brisk swaggers; about half that would be natural. `walk_cautious` has arm lag 0 and is not in the test's list. | Gait script: chest-vs-hip yaw range; pose-metrics armLag. |
| N5 | Torch reads as a pistol | **Still open.** The upper arm is now 52° below horizontal, but the elbow sits **12 cm in front of the ribs**, the hand **36-41 cm in front** (47 cm in run), and the forearm points down and forward. From the iso camera it is a low-ready pistol. The test checks the upper-arm angle, not the elbow tuck the label promises. | FK: idle+torch hand (-0.30, 1.13, 0.36), elbow z 0.12. `iso-100px-ph12.png` row 1; `overlays-detail.png` cell 2. |
| N6 | Implausible imports | **Fixed:** the gate excludes Quaternius run, sprint, both crouches and `sneak_B`; KayKit `armAdduct` is in. **Open:** `look_around` (221 frames), `look_around_B` (273) and `startled` (222) are still untrimmed long takes. | `clips-imported/index.json`. |
| N7 | Porcupine bones in Blender | **Fixed, verified.** `restore_bone_tails.py --verify`: 18 bones, 15 actions re-keyed, worst drift 0.00 mm, thigh tail (0, 0, -1). | Blender 5.3.1 run at 20:00. |
| N8 | Engine mapping | **Half.** The **Godot** BoneMap keys are right, but `SkeletonProfileHumanoid` marks **LeftShoulder and RightShoulder as required** (17 required bones), and the rig has neither, so the map shows two missing required bones. The **Unreal** script's calls match the 5.5 Python API (`add_retarget_chain(chain, start, end, goal)`, `set_retarget_root`), but it passes `''` for every goal, so the `LeftHandIK`/`LeftFootIK` goals in the JSON are never created and IK retargeting (foot planting) is off. `set_pelvis` does not exist in the 5.5 API; it is harmless here because `set_retarget_root` is tried first. **Unity** `.ht`: the manual confirms only First and Second; the `m_BoneTemplate` layout is still unverified. | Godot `scene/resources/skeleton_profile.cpp`; Unreal `IKRigController` (5.5); Unity Human Template manual. |
| N9 | Crouchy, swaying idle | **Fixed.** Knee range 4-20°, contrapposto. | pose-metrics idle. |
| N10 | Procedural sneak looks up | **Fixed and replaced, but the new one looks down.** `sneak` is CMU 139_29, with the **head 31-53° down** (staring at the floor). No game gait uses it now; fine for scripted moments. | Gait script headPitch. |
| N11 | Rigid-segment notches | **Moot.** The skinned bodies have no notches. The knee at 131° in crouch_walk keeps its volume; the bare civilian elbow pinches slightly at 90° (invisible at zoom). | `joints-knees-elbows.png`. |
| N12 | Value bands, facing cues | **Open.** The player is still black on a dark floor and reads only by the green ring and belt; the hood point still reads as a cat ear. | `iso-55px-ph40.png` row 3. |
| N13 | Proportions | **Changed, not fixed.** The bodies are now the Quaternius "Superhero" build. See N2-9. | `_characters.png`. |
| N14 | Tests check plumbing only | **Half.** `pose.test.mjs` exists and catches knee, contact, lag and tier faults. Its hand-in-torso box (±0.13 × ±0.09 m) is the old rig proxy, not the CC0 body, so it passes the 5 cm hand-in-chest of N2-6. Overlays are checked only at frame 0 of each base clip. | `validate/pose.test.mjs:66-74`. |
| N15 | 17% clip coverage | **Open, about 18%.** Only `drag_body` and `walk_cautious` were added. NI10 (the on-disk lockpick, throw, sit, lie, hit and talk clips) was deferred. | Section 5. |
| NI1 | Mocap base | Done. | `derive-clips.mjs`. |
| NI2 | Secondary-motion pass | Done (procedural clips only). | |
| NI3 | Role gait signatures | **Half, and broken where present** (N2-1). The guard and civilian share one walk; the viewer plays one overlay, while the guard needs two. | `overlays-detail.png`. |
| NI4 | Height tiers | Done. | |
| NI5, NI6 | Figurine finish; head-look additive | Deferred. | |
| NI7 | Engine kits | Half (see N8). | |
| NI8 | Speed contract test | Done, but it checks the rate only, not cadence or stride (N2-2). | |
| NI9 | Torch from `Idle_Torch_Loop` | Half (see N5). | |
| NI10 | Import on-disk clips | Deferred. | |

**Character clip lists are stale.** `guard.basic.json` lists `idle, walk, sneak, run, …`. It does not list `walk_brisk`, `walk_cautious` or `hand_belt_L`, which the targets give the guard. Civilian has no `hold_strap_L` and the player no `drag_body`. So `character.test.mjs`'s floor check never skins those clips on those bodies, the previews never show them, and the viewer tags them "(not used)".

## 3. Speeds at 1.0 m per tile: in band, but are they natural?

Effective cadence = clip cadence × playback rate; the step length is unchanged.

| Gait | m/s | Clip × rate | Effective cadence | Step | Verdict |
|---|---|---|---|---|---|
| player.crouch | 0.78 | crouch_walk × 0.868 | 87 spm | 0.54 m | OK |
| player.sneak | 2.34 | sneak_fast × 0.837 | **121 spm** | **1.17 m**, 24% of frames airborne, knee never under 53° | **Unnatural.** A slow-motion bounding lope: a flight phase at walking tempo. A "quiet" stride should have no flight. |
| player.walk | 2.81 | jog × 0.928 | 145 spm | 1.16 m | OK as a jog |
| player.run | 3.44 | run × 0.818 | **147 spm** | **1.40 m** | **Unnatural.** Walking tempo with a 1.4 m bound. Runners at 3.4 m/s take about 160-170 spm with about 1.2-1.3 m steps. Williams times runs on 8s or faster (180+ spm at 24 fps) [The Animator's Survival Kit, from memory]. |
| guard.walk | 1.875 | walk_brisk × 0.893 | 124 spm | 0.91 m | OK (a power walk) |
| guard.cautious | 0.94 | walk_cautious × 0.872 | **78 spm** | **0.72 m**, hip bob **10.2 cm**, head 15-19° down | **Unnatural.** A slow-motion lunge. A careful walk at 0.94 m/s is about 95-105 spm with 0.55-0.6 m steps and a bob of 5 cm or less, eyes up. |
| guard.run | 3.44 | run × 0.818 | 147 spm | 1.40 m | Same as player.run |
| civilian.walk | 1.56 | walk × 1.157 | 130 spm | 0.72 m | OK |
| civilian.run | 3.13 | jog × 1.031 | 161 spm | 1.16 m | Good |
| player.drag | 0.94 | drag_body × 0.893 | 89 spm | **0.63 m backwards** | Too long a step for hauling a body backwards; 0.4-0.5 m at about 115-125 spm reads as effort. |

Three of the ten mappings sit near the bottom of the band (0.818-0.837). They are legal, but they slow an already slow clip.

## 4. Findings

| # | Finding | Evidence | Fix | Severity | Size |
|---|---|---|---|---|---|
| N2-1 | **The belt and strap overlays don't touch what they name.** `hold_strap_L` puts the left wrist at (0.20, 1.32, 0.19). The strap at that height runs at x ≈ 0.04 on the chest, so the hand is **16 cm** off it, as a raised open palm (a wave or an oath). `hand_belt_L` puts the wrist at y 1.10 and z +0.20, **14 cm above the belt** (y 0.958) and 20 cm out in front, fingers forward (a handshake). These are the role signatures meant to say "civilian" and "guard" at a glance. | `overlays-detail.png` cells 1, 3 and 4; `overlays.png` "civ walk + strap"; `hands.mjs` FK output. | Solve both overlays with arm IK to a socket: `strap_grip` at the strap point near the left pec, and `belt_thumb` at the belt on the left front hip, thumb hooked and fingers down. Add a pose test: the hand is within 4 cm of its target socket with every base clip at 4 phases. | high | S |
| N2-2 | **The band test checks the playback rate, not naturalness.** The player sneak (121 spm, flight, knee ≥ 53°), player and guard run (147 spm, 1.4 m step), guard cautious (78 spm, 0.72 m, 10 cm bob) and drag (0.63 m backward step) all pass. | Section 3; the clip `stride` fields; the gait script (air %, hip bob). | Extend `speed-band.test.mjs` to check effective cadence and step against references/02 bands at the game speed: walks 95-135 spm and step at most 0.45 × height; runs 155-185 spm; a "quiet" gait has a duty factor of 0.5 or more (no flight). Re-derive: **sneak_fast** as grounded running (duty factor ≥ 0.5, about 155 spm, 0.9 m step, mid-stance knee 25-35°); **run** at about 165 spm and a 1.25 m step, authored at 3.44 m/s so it plays at 1.0; **walk_cautious** from CMU 91_18 "careful walk, looking around" (already listed in `sources/INVENTORY.md`, not downloaded) at about 100 spm; **drag_body** at 0.45 m steps. | high | M |
| N2-3 | **Player walk and run are the same clip family.** Both come from CMU 35_17, at 145 against 147 spm. Head 95% against 92%, chest 7-13° against 11-17°, arm swing 39° against 42°. At 55-60 px they can't be told apart, yet walk against run is the noise tier the player must read. | `iso-55px-ph40.png` and `iso-100px-ph12.png`, row 3, columns 4-5. | Make run its own silhouette: about 10-12° more forward lean, pumping bent arms (swing × 1.4, elbows at 80-90°), a higher knee lift and a 165 spm cadence. Keep the jog upright and loose for walk. Check at 55 px. | high | S |
| N2-4 | **The torch carry is still a low-ready pistol** (N5 carried over), and the overlay freezes the arm in the run. Elbow 12 cm forward, hand 36-47 cm forward, an open-palm "grip". In jog and run without the overlay, the torch pumps forward like a drawn weapon. | `iso-100px-*.png` guard row; `overlays.png` "run + torch"; `deform-guard-front.png` jog and run. | Elbow at the ribs (z ≤ 0.03), forearm about level, hand at the sternum line about 25 cm forward, wrist aiming the beam (the Quaternius `Idle_Torch_Loop` read before mirroring). Then sell it with the prop: a short body, a lit lens and the beam cone from `socket_torch_beam`, so the light reads first. In run, make the overlay additive (keep 10-15° of the base swing) instead of masking. Test the elbow tuck, not only the upper-arm angle. | high | S |
| N2-5 | **No fingers: every hand is a flat paddle.** Runners run with open, chopping palms (CMU jog on a hand-only rig), the torch passes through an open hand, and the strap "grip" is a wave. | `deform-civilian-front.png` jog, run and sneak_fast; `joints-detail.png` "sneak_fast arms tucked"; `overlays-detail.png`. | Add a `grip` and a `relaxed` morph target per hand (core glTF `weights` channel, engine-neutral), keyed by overlays and by the jog, run and sneak clips (relaxed curl). Or add the VRM `*Proximal` finger bones, curled as one set. Morph targets keep the rig unchanged. | medium | M |
| N2-6 | **Hands go through the real chest and bag; the test can't see it.** Real-mesh skinning gives: `sneak_fast` right hand **5.1-5.4 cm** inside the torso at frame 8 on all three bodies; civilian `crouch_walk` left hand **7.0 cm** into the hip and bag at frame 4; civilian `sneak` 3.7 cm. `pose.test.mjs` passes because its box is the old rig's torso. The Superhero chest is deeper, and the arms tucked inward by `armIn` 6° cross it. | `handpen.mjs` output; `joints-knees-elbows.png` "civ sneak_fast f8 hand". | Size the hand-in-torso test from the character's own skinned torso, as `character.test` already does for the floor, with a 1 cm tolerance and every overlay at every 2nd frame. For `sneak_fast`, drop `armIn` and add 8-10° of upper-arm abduction, so the tucked arms clear the lats. | medium | S |
| N2-7 | **Cloth shells: no armpit gap and good volume, but three visible artefacts.** <br>• **Ragged hems.** The guard's jacket waist and cuffs and the civilian's sleeves and shirt hem have saw-tooth, torn-looking edges in every pose (the `hem` push did not remove the teeth). <br>• **Rigid armbands on a skinned sleeve.** The guard's pink rings are bound 100% to the upper arm while the sleeve under them blends shoulder weights, so they float, tilt into flat slabs or cut into the sleeve when the arm swings (jog, run, brisk walk). <br>• **The player's belt strap slides.** Weighted to the triangles under it, the back of the belt follows the buttocks and dips into a U in crouch, sneak_fast and run. | `joints-detail.png` (hems, bands, "crouch_idle back/belt"); `joints-close.png`; `deform-player-back.png` crouch rows. | Hems: cut the shell along an edge loop (a straight cut in the bone's frame) before smoothing, not along face boundaries. Armbands: make them a strap ribbon on the shell, like the belts. Belts: give strap vertices the hips/spine weights only (the pelvis is one bone). Add a shell test: skin body and shell per clip and count body vertices that end up outside their garment (poke-through), at 0. | medium | M |
| N2-8 | **Head pitch in the mocap-derived gaits.** `walk_cautious` looks 15-19° down, `sneak` 31-53° down. From the iso camera the brim or hood points at the floor, and the guard investigating should visibly look ahead and around, since the view cone and the head must agree (NI6). | Gait script headPitch. | Use the same head-level correction `derive-clips` applies for `lean`, applied to the source's own pitch: neck and head to within ±5° of level. Then add the NI6 look additive. | medium | S |
| N2-9 | **The Superhero bodies fight the casting.** <br>• Every role, including the office civilian, has bodybuilder lats, delts and a moulded groin that shows through the trousers (the shell follows the body). <br>• On the motion: the broad lats push the mocap arm paths (hands to within 4-7 cm of the midline) into the chest, and the jog's forearms cross the body. <br>• The style still matches (realistic mocap on a realistic body), but the build reads "action figure", not "night-shift guard and clerk". | `overlays-detail.png`; `joints-knees-elbows.png` "civ run crotch"; N2-6. | Prefer a regular or slim UBC build if the owner gets the Standard tier's other builds. Otherwise deflate in the fit: scale chest, deltoid and lat vertices by bone region by 0.85-0.9, and set the trousers' crotch offset to 0.03 or more with Taubin smoothing over 0.12 m. Role builds as NI5 asked: guard broad, civilian slim. | medium | M |
| N2-10 | **Engine kits still fail one official requirement each.** <br>• **Godot:** shoulders are required. <br>• **Unreal:** IK goals are dropped. <br>• **Unity:** the `.ht` layout is unverified. | Section 2, N8. | Add `leftShoulder` and `rightShoulder` to the rig (VRM optional bones, already queued by the tech critic): clips key identity and the bodies take clavicle weights. In `make_ik_rig.py`, call `add_new_goal(goal, end)` and pass the goal into `add_retarget_chain`, plus a Full Body IK solver. Keep the Unity note. | medium | S |
| N2-11 | **Stale character clip lists hide clips from the floor test, the previews and the viewer** (see the note under section 2). The viewer also plays only one overlay, while the guard's walk needs torch plus belt. | `characters/*.json` `clips`; `viewer/character-player.js` (one `overlayAction`). | Generate each character's `clips` from the targets file's gaits and overlays. Let the viewer stack overlays (one action per overlay, masks unioned). | low | S |
| N2-12 | **The mocap and procedural mix shows inside one role.** The guard walks on a clean procedural sine (walk_brisk) and runs on noisy mocap. walk_brisk's 32° chest twist and 8.5 cm bob make the patrol swagger beside the mocap's restraint. | Gait script; `deform-guard-front.png` rows 2 and 4. | Halve the walk_brisk counter-rotation (about 16°) and cap the bob at 5-6 cm. Longer term, derive the guard patrol walk from mocap too (CMU 35_01-16 walks, or 100STYLE FW). | low | S |
| N2-13 | **The long one-shots are untrimmed** (`look_around` 221 frames, `look_around_B` 273, `startled` 222), so the 0.4 s game startle beat can't use them as they are. | `clips-imported/index.json`. | Cut `startled` to the 10-14-frame reaction with a 0.4 s hold, and cut each look_around into left and right sweeps that loop back to idle. | low | S |

## 5. Clip coverage against the game (asset-inventory section 2, read only)

Built scope: 83 humanoid clips. Direct now: idle, walk, run, the cautious walk (without looking), sneak, crouch idle and walk, drag-walk (without the victim pair), use at waist and door open (`door_open_push`), pick up from floor and from desk, look-around, startle (untrimmed), the torch layer, and a partial death (`knocked_down`). That is **about 15 of 83, 18%**, against 17% in round 1. Nothing in the takedown, peek, hide or body groups exists yet.

| Gap | Clips | Free source to fill it | Licence |
|---|---|---|---|
| On disk, unused (NI10 still deferred) | lockpick (KayKit `Lockpick`, `Lockpicking`), throw (`Throw`), use item, sit set (Q `Sitting_*`, K `Sit_Chair_*`), KO lying loop and wake (K `Lie_Down`/`Lie_Idle`/`Lie_StandUp`), hits (K `Hit_A`/`B`, Q `Hit_Chest`/`Head`), radio and talk (Q `Idle_Talking_Loop`), force a door (Q `Push_Loop`), read a document (K `Holding_A`-`C`), kneel to check a body (Q `Fixing_Kneeling`) | already in `sources/` | CC0 |
| turn in place, crouch turn | 3 | CMU 78_01-05 turns (listed in INVENTORY, not downloaded); 100STYLE transitions | CMU terms; CC BY 4.0 |
| cautious walk with looking | 1 | CMU 91_18, 77_25, 77_28 (INVENTORY) | CMU terms |
| quiet fast stride (2.34 m/s, no flight) | 1 | **100STYLE `OnToesCrouched` and `Crouched`**, forward run (FR) | CC BY 4.0 |
| guard investigate | 1-2 | **100STYLE `InTheDark`**, forward walk (FW) and idle (ID) | CC BY 4.0 |
| stand to crouch and crouch to stand | 2 | 100STYLE `Crouched` transitions (TR1-3) | CC BY 4.0 |
| backward drag | 1 | CMU 81_08 drag heavy object; 100STYLE backward walk (BW) | CMU terms; CC BY 4.0 |
| Quaternius UAL 2 (Jan 2026, 130+ clips; the free Standard tier is a part of it) | parkour, hits, combos; the clip list is not published on the page | quaternius.com/packs/universalanimationlibrary2.html | CC0 |
| peek ×3, hide ×2, body pick up, drop and stow, 8 paired takedowns plus victims, caught, listen | about 30 | **No free library has them.** Author them: posed keys plus IK in the forge, with paired clips sharing frame 0 (references/03). | own |

100STYLE: 100 styles, each with forward, backward and sidestep walks and runs, idle and transitions; Xsens, 60 fps BVH, 28 bones. It is CC BY 4.0, not CC0. It is free, but needs a credit line ("The 100STYLE Dataset - Ian Mason"), like the CMU line already in CREDITS.md. See owner question 2.

## 6. Improvements

| # | What | Inspired by | Fit | Effort | Impact |
|---|---|---|---|---|---|
| NI2-1 | **Socket-targeted overlays.** Every hold overlay is solved by arm IK to a named socket on the body (strap grip, belt thumb, torch at the sternum), so a body change never strands a hand in the air. | The forge's own socket system; Shadow Tactics' "distinct feature set per character". | Data plus the existing two-bone IK; still a baked static overlay. | S | high |
| NI2-2 | **Naturalness gate on game gaits.** Effective cadence, step-to-height ratio and duty factor are checked per gait at the game speed, beside the rate band. | Williams' timing (walk on 12s, runs on 8s or faster) [The Animator's Survival Kit, from memory]; references/02 cadence bands. | Pure Node, in `speed-band.test.mjs`. | S | high |
| NI2-3 | **One clip per game gait, authored at the game speed,** so every rate is about 1.0 and nothing plays at 0.82. The targets file already lists the speeds; `derive-clips` gets a `--for-targets` mode. | Unreal's and Unity's own advice to keep playback rate near 1 for foot sync; our own band. | It replaces re-use for re-use's sake. | S | medium |
| NI2-4 | **Hand pose morphs (`grip`, `relaxed`)** on every body, keyed through the glTF `weights` channel. | Quaternius and KayKit hands are posed fists or relaxed curls in their own clips. | Core glTF, no rig change. | M | medium |
| NI2-5 | **Iso readability sheet as a test artefact.** `npm run readability:chars` renders each role's mapped gaits at 55 px and 100 px (this critique's `iso-*` sheets) on every rebuild, for the critic and the owner. | Mimimi on Shadow Gambit: "readability … one of the biggest priorities", "let bigger shapes and colors speak for themselves". | Reuses `character-preview.mjs`. | S | medium |
| NI2-6 | **Cloth-shell sanity test:** zero body poke-through, belts within 1 cm of their rest height on the pelvis, armbands within 5 mm of the sleeve. | Modular outfit packs on UBC (Quaternius Modular Outfits). | Same LBS harness as the floor test. | S | medium |
| NI2-7 | **Import the CC0 on-disk set (NI10) plus the CMU takes INVENTORY lists** (91_18, 78_01-05, 81_08, 77_10). Coverage goes from 18% to about 32% in one retarget batch. | `sources/INVENTORY.md`. | The same jobs file and the same gate. | S | high |
| NI2-8 | **Look-at additive (round 1 NI6), now urgent.** The mocap heads look down; a neck and head additive driven by the view-cone yaw and pitch fixes both the read and the cone agreement. | Shadow Tactics' single readable view cone. | An additive layer on neck and head. | S | medium |

## 7. Owner questions, with recommendations

1. **Player sneak: a "ninja lope" with a flight phase, or a grounded quiet run?** Today it bounds at walking tempo. **Recommendation:** grounded, with no flight and both feet rolling. It is literally quieter, and it separates cleanly from the jog-walk and the run at 55 px.
2. **May the forge use CC BY 4.0 data (100STYLE) with a credit line,** as it already does for CMU? It has the exact missing styles (crouched and on-toes runs, "in the dark" walks, transitions, backward walks). **Recommendation:** yes. The zero-budget rule holds, and the credit goes in CREDITS.md and the game credits.
3. **Body build: keep the free "Superhero" bodies or deflate them in the fit?** **Recommendation:** deflate by region in the fit now (N2-9), and swap to a regular build if one becomes available at no cost.
4. **Fingers: hand morph targets or VRM finger bones?** **Recommendation:** morph targets (`grip`, `relaxed`). No rig change, core glTF, and every engine plays the weights channel.
5. **Guard patrol: one walk shared with the civilian, or a guard-only walk?** **Recommendation:** guard-only (a heavier heel, the torch, a slower 110-115 spm cadence), so the role reads without the colour.

## 8. Top 5 changes

1. **Fix the role signatures** (N2-1, N2-4, NI2-1). Solve the strap hand, belt thumb and torch carry to sockets, with the elbow tucked and the beam leading. Add the hand-to-socket test.
2. **Make every game gait natural at its speed, not just in band** (N2-2, N2-3, NI2-2, NI2-3):
   - a grounded `sneak_fast`;
   - a real run at 165 spm, distinct from the jog-walk;
   - a 100 spm cautious walk with the eyes up (CMU 91_18);
   - shorter drag steps;
   - the cadence, step and duty-factor test.
3. **Test against the real bodies** (N2-6, N2-7, N2-11, NI2-6). Hand and torso penetration from the skinned mesh, shell poke-through, belt drift, generated character clip lists, and the floor test on every mapped clip.
4. **Clean the cloth shells and hands** (N2-5, N2-7, N2-9). Edge-loop hems, strap armbands, pelvis-only belts, `grip`/`relaxed` hand morphs, and deflated Superhero volumes.
5. **Raise coverage to about 32% with the free data already identified** (N2-13, NI2-7, section 5). Import the on-disk KayKit and Quaternius set and the CMU takes INVENTORY lists, trim the long one-shots, add shoulders to the rig for Godot, and decide on 100STYLE (owner question 2).

## Sources

- Godot `SkeletonProfileHumanoid` (required bones include LeftShoulder and RightShoulder): https://raw.githubusercontent.com/godotengine/godot/master/scene/resources/skeleton_profile.cpp
- Unreal 5.5 `IKRigController` Python API (`add_retarget_chain(chain_name, start_bone_name, end_bone_name, goal_name)`, `set_retarget_root`, `add_new_goal`; no `set_pelvis`): https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/IKRigController?application_version=5.5
- Unity Human Template (First = Humanoid bone, Second = model bone; the raw layout is not shown): https://docs.unity3d.com/Manual/class-HumanTemplate.html
- Quaternius Universal Animation Library 2 (CC0, 130+ clips, part of it free): https://quaternius.com/packs/universalanimationlibrary2.html ; UAL 1 and KayKit on-disk clip names from `sources/INVENTORY.md`.
- 100STYLE (CC BY 4.0; 100 styles incl. Crouched, OnToesCrouched, Tiptoe, InTheDark; FW, BW, SW, FR, BR, SR, ID, TR per style; Xsens 60 fps BVH): https://www.ianxmason.com/100style
- Mimimi on readability ("one of the biggest priorities", Desperados III "started to become too noisy", "bigger shapes and colors"): https://www.shadowgambit.com/why-shadow-gambit-the-cursed-crew-looks-so-different-from-desperados-iii-dev-diary-3/
- Williams, The Animator's Survival Kit (walk on 12s, runs on 8s, 6s and 4s; overlapping action): from memory, the book text was not readable online. Round-1 course-note sources still apply.
- Shadow Tactics design deep dive (single readable view cone): https://gamedeveloper.com/design/game-design-deep-dive-dynamic-detection-in-i-shadow-tactics-i-
