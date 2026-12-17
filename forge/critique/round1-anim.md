# Animation and character critique, round 1

Critic: animation and character critic (blunt). Date: 2026-12-17.
Scope: `rigs/humanoid-v1.json`, `characters/{guard,civilian,player}.basic.json`, `clips/` (10 procedural), `clips-imported/` (19 CC0/CMU clips, as of 19:13), `out/guard.basic.glb`, `out/anim/humanoid-v1.glb`, `out/anim/humanoid-v1.imported.glb`, `validate/character.test.mjs`, the previews and the viewer.

Evidence lives in `critique/shots-anim1/`:

- `sticks-procedural-side.png`, `sticks-imported-loco-side.png`, `sticks-imported-sneaks-side.png`, `sticks-front-walk.png`: forward-kinematics stick filmstrips, 8 frames per clip, red = left, 0.5 m ticks on the floor.
- `iso-gamezoom-115px(-x2).png`, `iso-gamezoom-70px(-x2).png`: iso camera (35° elevation, 45° yaw), about 100 px and 55 px figures. Rows are guard, civilian, player. Columns are idle, walk, sneak, sneak_fast, run, crouch_walk and look_around.
- `mesh-strips-guard-side.png`: walk, sneak, sneak_fast and run at 8 phases, side view, with the torch overlay.
- `joints-guard.basic.png`, `joints-player.basic.png`, `joints-guard-wide.png`, `joints-guard-zoom.png`: elbow, knee and hip close-ups.
- `silhouettes.png`: T-pose, idle front, side and back, and iso walk for all 3 characters.

Numbers come from the forge's own FK (`engine/skeleton.mjs`) run over every clip frame, three Blender 5.3.1 headless imports, and one Blender pass over the Quaternius source.

## 1. Verdict: 5 / 10

The plumbing is good: VRM names, a real T-pose, a separate root, exact loops, 0 mm foot slide, byte-stable output, and clips kept free of game units. The motion is not good yet.

- **Bent knees:** every procedural gait walks on bent knees with no push-off.
- **No overlap:** the upper body is pure sine waves locked to the legs, with no overlap or drag.
- **Gaits look alike:** at game zoom, walk, sneak and sneak_fast are the same silhouette.
- **Torch:** the guard holds his torch like a pistol.

The biggest finding is not about motion at all. The "sneak 0.94 vs 0.5" issue is a units bug. The game's true speeds are 2.5 times what `targets/ghost-ledger-characters.json` says, so `jog` and `sneak_fast` were built for speeds the game never uses.

The imported mocap is the most promising material in the folder: the CMU sneaks and jog read correctly. But the Quaternius run and sprint are implausible, and the KayKit arms come out spread.

### True game speeds (the coordinator's extra check)

Source, read only:

- `game/packages/core/src/fixed.ts:7`: `UNITS_PER_TILE = 256`.
- `game/packages/headless/src/level.ts:305`: `TICK_RATE = 20`.
- `game/packages/actions/src/config.ts:6` ("Units per tick at full tilt") and `:43`: `speeds: { sneak: 30, walk: 36, run: 44, crouch: 10 }`.
- `migration/numbers.md:11-17` agrees with all of the above.

So m/s = units per tick × 20 / 256 × metres per tile.

| Gait | Game units per tick | m/s at 1 m per tile (current) | m/s at 1.25 m per tile (migration open question) | What `targets/` says |
|---|---|---|---|---|
| Player crouch | 10 | **0.78** | 0.98 | 0.3125 |
| Player sneak | 30 | **2.34** | 2.93 | 0.9375 |
| Player walk | 36 | **2.81** | 3.52 | 1.125 |
| Player run (= guard chase) | 44 | **3.44** | 4.30 | 1.375 |
| Guard walk / cautious / run | 24 / 12 / 44 | **1.875 / 0.94 / 3.44** | 2.34 / 1.17 / 4.30 | not mapped |
| Civilian walk / run | 20 / 40 | **1.56 / 3.125** | | not mapped |
| Drag a body | 12 | **0.94** | | not mapped |

The import agent's 2.34 m/s is right. The guard agent's 0.94 m/s came from "32 units = 1 m, per second" (`targets/ghost-ledger-characters.json:2`), which is wrong on both counts. The 0.94 m/s value that does exist in the game is the guard's cautious walk and the body drag, not the player's sneak.

The comment at `game/packages/headless/src/play.ts:246` ("12 u/t (sneak)") is stale.

## 2. Findings

| # | Finding | Evidence | Fix | Severity | Size |
|---|---|---|---|---|---|
| N1 | **The game-speed mapping is off by 2.5×.** `targets/ghost-ledger-characters.json` treats game speeds as units per second at 32 units per metre. They are units per tick at 256 units per tile and 20 ticks per second. `jog` (1.4 m/s) and `sneak_fast` (0.94 m/s) were authored for the wrong numbers, and DECISIONS.md's last entry rests on it. At the true speeds, the player walk clip would play at 2.16× (2.81 / 1.3) and the sneak at 4.7×, far outside the 0.8-1.25 band. | The table above. | Generate the targets file from the game's `actions/src/config.ts` and `numbers.md`, with a `metresPerTile` field. Add a test that recomputes the rates and fails outside the band. Re-plan the gait clips after owner question Q1. | critical | S |
| N2 | **Bent-knee "Groucho" gaits with no push-off.** The knee never straightens. Walk knee flexion is at least 17.6° at heel strike (real walking is about 0-5°), idle is 24-31°, and crouch-free run toe-off is folded. The thigh never swings behind vertical: walk minimum -0.7°, run +10.8°, where real gait has about 10-20° of hip extension at toe-off. **Causes:** <br>• constant hip drops (`walk.drop 0.065`, `run.drop 0.11`, `tools/make-clips.mjs:48-61`); <br>• a 30-38° toe roll lifting the ankle at the end of stance; <br>• a hard reach refusal at 99.5% (`engine/skeleton.mjs:118`). <br>The importer's 99% clamp (`tools/retarget-clean.mjs:114`) puts the same 16.2° floor on every imported clip, so mocap loses its straight-leg contacts too. | `sticks-procedural-side.png`: the trailing leg always has its knee under the hip. `mesh-strips-guard-side.png`. The FK table in section 5. | Use a soft two-bone IK, which approaches full reach smoothly (Orange Duck's "simple two joint" page, already in references/02). Let the knee reach 3-5° at contact and the leg reach about 10-15° of extension at toe-off. Cut the static drop to 0.02 m or less, and get extra reach from pelvis yaw. Use the same soft clamp in `retarget-clean.mjs` instead of 0.99. | high | M |
| N3 | **Gait tiers can't be told apart at game zoom.** Head height is 1.49-1.54 m in walk, 1.43-1.45 m in sneak and about the same in sneak_fast: a 4% difference, about 3 px on a 70 px figure. Chest pitch is 2.4° (walk) against 12.8° (sneak), and arm swing 40° against 17°. Only run and crouch_walk differ visibly. | `iso-gamezoom-70px-x2.png`, row 1, columns 2-4. | Sneak: torso 25-35° forward, head forward and level, hands carried in front, height drop of 15% or more. Crouch: 35-45° lean and 40% hip drop (the vendor rule in references/02). Base them on the mocap sneaks (NI1). | high | M |
| N4 | **No overlap, drag or follow-through.** Every upper-body channel is `cos(2πφ)` of the leg phase. The arm extremes land exactly on the contact frames (0 and 16 of 32). The hand is a fixed 6°. Chest pitch varies by only 0.07° over the cycle, so there is no torso dip on the down pose. Shoulder counter-rotation nets 0.2 × hip yaw = 1.2°. The head copies the hip bob with zero lag. From a 35° top-down camera, shoulder counter-rotation and arm swing are the motions that read best, and they are the weakest here. | `make-clips.mjs:98-111`. The metrics: walk `chestPitch` range 0.070°, `headPitch` range 0.002°. | Add phase lags: upper arm 2-3 frames behind the opposite leg, forearm and hand 1-2 frames behind that (the Williams-style drag in the walk references). Counter-rotate the chest 4-6° against the pelvis, add a 1-2° chest dip on the down pose and a small damped head lag. | high | S |
| N5 | **The torch hold reads as aiming a pistol, or as a zombie arm.** The right arm is held out straight in front at about shoulder height (`hold_torch_R`: upper arm X -58°, elbow 22°, `make-clips.mjs:194-200`). The beam aims 11° down, as intended, but at 55-100 px the extended arm plus the dark torch body reads as a gun. A guard who looks like he is aiming is the wrong read for a non-lethal patrol. | `iso-gamezoom-*`, `guard.basic.png`, `mesh-strips-guard-side.png`. | Take the pose from Quaternius `Idle_Torch_Loop`, which is already on disk. Measured in Blender, its upper arm is 30-37° below horizontal, against our near-horizontal arm. Or use an elbow-bent carry at chest height and aim with the wrist. Keep it steady, because the beam doubles as the view-cone cue. | high | S |
| N6 | **Several imported clips fail on plausibility, not on the retarget.** I measured the source in Blender: Quaternius `Walk_Loop` has its upper back 14.6° forward and `Jog_Fwd_Loop` 38-43° forward. The forge copies that faithfully, so the retarget is fine. But: <br>• **run** (Quaternius `Jog_Fwd_Loop`) is measured at 5.37 m/s with a 2.5 m step, so it is not a jog; <br>• **sprint** is 8.27 m/s with a 2.76 m step; <br>• **crouch_walk** has its torso at 74-80° from vertical; <br>• **idle_B** (KayKit) keeps its arms about 40° out from the body, because KayKit bodies are wide; <br>• **look_around** (77_04, `look_around_B` 77_01) and **startled** are long, non-looping takes of 221-273 frames. <br>The renamed `sneak_sidestep` (17_03, facing 93°) is correctly flagged. | `sticks-imported-loco-side.png`, `sticks-front-walk.png` (idle_B row), `clips-imported/index.json`. | Add a plausibility gate in `retarget-clean.mjs`: step length within about 1.25 × leg length for jogs and 1.6 × for sprints, cadence within the references/02 bands, facing within 15°. Apply a per-source arm-adduction offset for KayKit. Keep run and sprint only as stylised extras, never as the default `run`. | high | M |
| N7 | **Blender import gives a porcupine skeleton.** With the default bone heuristic, all 18 bones point straight up (+Z) with roll 0 and odd lengths (foot 0.41 m). With `bone_heuristic='TEMPERANCE'` the arms are right but the feet point down. Blender's default 24 fps scene puts the 30 fps clips on fractional frames (walk ends at frame 25.6). Clips evaluate correctly: the left hand at walk frame 0 matches the forge FK to the millimetre. The meshes import fine: 2,788 vertices, one weight each, T-pose 1.86 m wide. | `scratchpad/.../bl_import.py` and `bl2.py` output (see section 5). | Document in the README: set the scene to 30 fps and use TEMPERANCE. Better: add `tools/blender-rig-helper.py`, which rebuilds bone tails and rolls from `rigs/humanoid-v1.json` after import, for anyone hand-editing clips. Keep identity rests in the glb (owner question Q6). | medium | S |
| N8 | **Engine auto-mapping, as far as the docs say.** <br>**Godot:** SkeletonProfileHumanoid auto-maps "by pattern matching bone names" and recommends common English names. VRM names (`leftUpperArm`) are the profile's own names in lower camel case, so it should map, and `root` and `hips` are the profile's root and scale-base bones. Godot expects +Y from parent joint to child; our identity rests don't follow that, so Overwrite Axis is needed. It is safe here because our rests carry no information. <br>**Unity Humanoid:** needs 15 required bones (we have them), a T-pose (we have it) and body-part names. Auto-map should succeed. I could not confirm that glTFast builds a Humanoid avatar from glTF directly; exporting FBX through Blender is the proven path. <br>**Unreal:** auto-retarget templates cover "Common Biped Skeletons: UE4/UE5 Mannequins, MetaHumans, Stack O Bot". VRM is not listed, so it will error, and someone builds the IK Rig chains by hand once (6 chains, 18 bones). Fuzzy chain mapping then works. | The Godot, Unity and Unreal docs listed under Sources. | Ship a mapping kit in `targets/`: a Godot `BoneMap` resource, a Unity `.ht` human template, and an Unreal IK Rig chain table (Python `auto_map_chains(FUZZY)` after the chains exist). Then one engine import per engine proves it. | medium | S |
| N9 | **The idle is crouchy and sways.** Knees are bent 24-31°, there is 7.3 cm of side-to-side head travel over 4 s, the arms are dead (elbow a constant 8°, arm range 1.6°) and the head is locked. A bored night guard stands on a locked weight leg. | `sticks-front-walk.png` (idle row), `silhouettes.png` (idle side). | Contrapposto: weight leg at 5° or less, free knee 15-20°, sway 3 cm or less, small arm micro-motion. Or start from mocap (Quaternius `Idle_Loop`, already imported). | medium | S |
| N10 | **The procedural sneak is a bent-knee walk that looks up.** Timing is uniform sine (no slow placement or quick swing), the heel strike is only 8°, and the arms hang back (upper arm 4-21° behind vertical). `headUp: -12` gives a world head pitch of 12° nose-up; crouch is 18° up. From an iso camera, a raised brim reads as looking at the ceiling. Sneak guides keep the same contact, down, passing, up poses but reshape and retime them, and drop the body on the passing pose. | Metrics `sneak headPitch -12.0`, `crouch_walk -18.0`; `joints-guard.basic.png` (sneak). | Head level or slightly down in the world. Ease-out swing and ease-in placement (about 60/40 timing per step). Body lowest on passing. Hands forward. The mocap `sneak_slow` (17_04) and `sneak` (139_29) already show all of this. | medium | S |
| N11 | **Rigid segments: notches and poking corners at bent joints.** At an elbow of 70-83° (jog) and a knee of 110-125° (crouch), the boxes overlap with a visible step, the shin or forearm corner pokes out, and the thigh box enters the belt box in crouch. At game zoom this is 1-2 px and invisible; in the viewer and any close-up it reads as an action figure. | `joints-guard-zoom.png`, `joints-guard-wide.png`. | Acceptable for the style. A cheap polish is joint caps: an 8-segment cylinder along the hinge axis at knees and elbows, plus a hip ball, sized to the box. About 150 triangles, well within 1,314 / 2,500. | medium | S |
| N12 | **Value contrast and facing cues by role.** <br>• **Guard:** the uniform (#26303f) sits on a floor of #1b2029 in the viewer. The guard reads by his white brim, pink epaulettes and torch. The brim is a good facing cue. <br>• **Player:** body #10141b; at 55 px they read only as a green ring and belt. The hood point reads as a cat ear from the iso angle. <br>• **Civilian:** the light shirt reads best, but has no facing cue: the head is a faceless skin dome. | `iso-gamezoom-70px.png`, `silhouettes.png`. | Give each role a value band, not just a hue: guard mid-dark with a light cap band, player dark with a rim or outline (the iso post pass already has outlines), civilian light. Give every head a facing cue: a brim, a hair fringe, or a darker face plane. Round the hood point or tilt it back. | medium | S |
| N13 | **Realistic proportions at a small on-screen size.** The figures are about 8 heads tall, so a head is 8-12 px at game zoom. The CC0 sets we borrow motion from (Quaternius, KayKit) use larger heads and hands. The props (`_sheet.png`) share the flat bevel-box look, so the style matches, but the props read as toy diorama and the people as mannequins. | `silhouettes.png`, `_sheet.png`. | Heads and hands at 1.15-1.2×, and role builds (guard broader shoulders, civilian narrower). Every change goes through the spec; the rig does not change. | low | S |
| N14 | **The tests check plumbing, not poses.** `character.test.mjs` checks joints, loops, overlay masks and foot slide. It has no checks on knee or elbow range, hand-in-torso intersection, arm-against-leg phase, or tier height difference, so N2, N3 and N9 passed. | `validate/character.test.mjs:86-255`. | Add one core pose-sanity test: knee range at contact, no straight-leg lock, no elbow hyperextension, hand outside the torso box, and sneak or crouch head height at least X% below walk. | low | S |
| N15 | **The clip set covers about 17% of the game's need.** The inventory's built scope is 83 humanoid clips (`migration/asset-inventory.md` section 2). The forge covers about 14: idle, walk, run, crouch idle and walk, look-around, pickup floor and table, door or use at the waist, startle, a death or knockout, the torch layer, and a cautious walk (sneak_fast at the true 0.94 m/s guard cautious speed). <br>About 11 more are already on disk, unused: <br>• **KayKit:** `Lockpick`, `Lockpicking`, `Throw`, `Use_Item`, `Sit_Chair_Down`/`Idle`/`StandUp`, `Lie_Down`/`Lie_Idle`/`Lie_StandUp` (knockout loop and wake), `Hit_A`/`Hit_B`, `Holding_A`-`C`, `Crouching`, `Crawling`, `Walking_A`-`C`; <br>• **Quaternius:** `Idle_Torch_Loop`, `Idle_Talking_Loop`, `Sitting_*`, `Push_Loop` (a drag proxy), `Fixing_Kneeling`, `Hit_Chest`/`Hit_Head`, `Walk_Formal_Loop`. <br>Missing with no CC0 source: turn-in-place, the peek set, hide enter and exit, all 8 paired takedown sets plus their victims, and body pick-up and stow. | Source action lists read from the glbs in `sources/`. | Next import batch: the on-disk KayKit and Quaternius clips above, taking coverage to about 30%. Plan the paired takedowns as procedural or authored work, since no CC0 library has them. | low (planning) | M |

## 3. Improvements

| # | What | Inspired by | Fit | Effort | Impact |
|---|---|---|---|---|---|
| NI1 | **Mocap as the base, procedural as the fit.** Use the CMU clips that already read right as the default locomotion: jog 35_17 (3.03 m/s, upright, believable), sneak_slow 17_04, sneak 139_29 (hunched, hands forward, careful placement), and the Quaternius walk. Keep the procedural generator for exact-speed variants, overlays and stills. | CMU database; the side-by-side in `sticks-imported-sneaks-side.png` against `sticks-procedural-side.png`. | Fits the "research, don't invent" rule and the retarget pipeline already built. | S | high |
| NI2 | **A secondary-motion pass in `make-clips.mjs`:** per-bone phase lag plus a damped spring on the forearms, hands, head and torch beam. One function, applied to every procedural clip. | Williams' overlapping action and drag (Animator's Survival Kit walk chapter); Animation Mentor's sneak tutorial (same key poses, reshaped and retimed). | Data-only change; the clips stay deterministic. | S | high |
| NI3 | **Role gait signatures, so the walk itself says who it is.** <br>• **Guard patrol:** about 95 spm, a heavy heel, the torch carry and the free hand on the belt or radio. <br>• **Civilian:** a hand on the bag strap, a quicker cadence. <br>• **Player:** a long, low, quiet stride. | Shadow Tactics' "limited, distinct feature-set per character" (Mimimi postmortem) and its readability rule for the iso view. Desperados III uses the same top-down language. | Overlays or variants on the shared rig; no new bones. | M | high |
| NI4 | **Height tiers that read at 55-100 px:** standing 100%, cautious or sneak about 85%, crouch about 60%. The torso lean changes the iso silhouette more than knee bend does. | The vendor stealth guide (crouch hips about 40% lower, in references/02); the measured 4% we have now. | Parameters in the GAITS table, plus the mocap. | S | high |
| NI5 | **A figurine finish:** joint caps, heads and hands at 1.15-1.2×, a facing cue on every head, faceless otherwise. | Hitman GO's figurines in boxed dioramas; Monument Valley's faceless Ida, whose cone hat carries both identity and facing. | Matches the bevel-box props. The faceless choice holds, provided facing stays readable. | S | medium |
| NI6 | **A head-look additive driven by the game's view cone,** so the brim (guard) or hood opening (player) points where the cone points. Faceless heads need the body to show attention. | Shadow Tactics' single readable view cone. | An additive on neck and head; the game sends the yaw. | S | medium |
| NI7 | **A per-engine mapping kit in `targets/`:** Godot BoneMap, Unity `.ht` template, Unreal IK Rig chain table and retarget pose. Also a Blender helper that restores bone tails and rolls. | The Godot, Unity and Unreal docs cited under Sources. | Keeps the rig engine-neutral while removing the hand mapping on each import. | S | medium |
| NI8 | **A speed contract test.** `targets/<game>-characters.json` comes from the game's own config and units, and a test fails when any gait's rate leaves 0.8-1.25. | N1. | Pure Node, no game code needed at runtime. | S | high |
| NI9 | **Torch carry from Quaternius `Idle_Torch_Loop`,** retargeted and masked to the right arm as the new `hold_torch_R`. | Quaternius UAL (CC0), already on disk. | Drop-in, because the overlay system already exists. | S | medium |
| NI10 | **Import the unused on-disk clips** listed in N15: lockpick, throw, sit set, lie, knockout and wake, hits, talking idle, push loop as a drag proxy. | KayKit Character Animations 1.1 and Quaternius UAL (CC0). | Same retarget jobs file. | S | medium (+13% coverage) |

## 4. Owner questions, with recommendations

1. **World scale for 3D: 1 m per tile, or 1.25 m?** At 1 m, the player walks at 2.81 m/s, about the speed a person breaks into a run, so no walk clip will look right. **Recommendation:** 1.25 m per tile, the option already raised in `migration/open-questions-3d.md`. Ratios are kept, the walk becomes 2.25 m/s (brisk but walkable once 1.3 m/s clips play at 1.25×, or with a brisk-walk clip), and the guard walk becomes 2.34 m/s. The alternative is to slow every speed by one factor in the game. That touches tuning, and the game is frozen.
2. **What should the player's "sneak" look like?** The game design says "upright, fast, quiet" at 2.34 m/s. A classic hunched sneak is 0.3-0.6 m/s (all four mocap sneaks). **Recommendation:** keep the game's speed and author the sneak as a low, long, soft quiet stride, a "ninja jog": torso 20-25°, knees bent, arms tucked, a soft heel. Use the slow mocap sneaks for the guard's cautious walk (0.94 m/s at 1 m per tile) and for scripted moments.
3. **Mocap or procedural as the default locomotion?** **Recommendation:** mocap, wherever it passes the plausibility gate (N6). Procedural stays for exact-speed variants, overlays and stills.
4. **Rigid segments or skinned joints?** **Recommendation:** stay rigid and add joint caps. It fits the props and Hitman GO's figurines, needs no weight painting and is invisible at game zoom.
5. **Proportions: realistic or slightly stylised?** **Recommendation:** heads and hands at 1.15-1.2×, with role builds. Readability at 55-100 px wins.
6. **Bone rests: identity, or +Y along the bone?** **Recommendation:** keep identity, since clip maths stays trivial and engine-neutral. Ship the per-engine mapping kit and the Blender helper (NI7) instead.

## 5. Key numbers (FK over every frame)

| Clip | Speed m/s | Knee flexion min-max ° | Thigh min ° (negative = behind) | Hip Y range cm | Chest pitch ° | Head pitch ° (negative = up) | Arm swing range ° |
|---|---|---|---|---|---|---|---|
| walk (procedural) | 1.3 | 17.6-77.1 | -0.7 | 5.0 | 2.4 | 0 | 40.6 |
| sneak (procedural) | 0.5 | 58.4-83.5 | 16.8 | 2.4 | 12.8 | -12 | 16.8 |
| jog (procedural) | 1.4 | 20.9-91.7 | 14.0 | 4.9 | 4.8 | -3 | 52.6 |
| run (procedural) | 3.0 | 26.2-116.6 | 10.8 | 5.9 | 9.5 | -6 | 76.8 |
| crouch_walk (procedural) | 0.31 | 109.9-125.5 | 39.4 | 1.6 | 19.2 | -18 | 8.8 |
| idle (procedural) | 0 | 23.9-31.0 | n/a | 0.8 | -0.8 to 2.4 | 0 | 1.6 |
| walk (Quaternius) | 0.98 | 16.2-88.0 | | 7.5 | 14.6-18.2 | 15-19 down | 33.0 |
| jog (CMU 35_17) | 3.03 | 16.2-92.6 | | 8.7 | 6-12 | 1-3 | 38.6 |
| run (Quaternius jog) | 5.37 | 16.2-129.4 | | 20.7 | 34-48 | 22.6 | 86.3 |
| sneak_slow (CMU 17_04) | 0.34 | 73.4-114.1 | | 6.6 | 41-48 | | 24.5 |

The 16.2° knee minimum on every imported clip is the `retarget-clean.mjs` 0.99 reach clamp (N2).

Blender 5.3.1 import of `out/guard.basic.glb`:

- 1 armature (18 bones), 1 skinned mesh (Armature modifier), 5 `socket_*` empties parented to bones;
- every vertex has exactly one weight;
- T-pose 1.86 m wide and 1.79 m tall;
- default heuristic: every bone points along +Z, roll 0.

`out/anim/humanoid-v1.glb`: 10 actions with 75 F-curves each (the overlay has 12 on 3 bones). `out/anim/humanoid-v1.imported.glb`: 19 `imp_*` actions on the same 18 joints; it imports clean.

## 6. Top 5 changes

1. **Fix the speed units** (N1, NI8). Regenerate `targets/ghost-ledger-characters.json` from the game's units per tick, 256 units per tile and 20 Hz, behind a band test. Settle the world scale (Q1) before authoring any more speed-specific clips; `jog` and `sneak_fast` were made for wrong numbers.
2. **Straighten the legs** (N2). Soft IK, a hip drop of 2 cm or less, a 3-5° knee at contact and real hip extension at toe-off. Use the same soft clamp in `retarget-clean.mjs`, so the mocap keeps its straight-leg contacts.
3. **Make the tiers and roles readable from the iso camera** (N3, N10, NI3, NI4). Sneak and crouch silhouettes built on the CMU sneaks, a 15-40% height drop and role gait signatures, checked at 55 px.
4. **Add life and fix the torch** (N4, N5, NI2, NI9). A phase-lag and spring overlap pass, 4-6° of shoulder counter-rotation, and a torch carry based on Quaternius `Idle_Torch_Loop` instead of the pistol arm.
5. **Gate and extend the imported set** (N6, N15, NI10). A step, cadence and facing plausibility gate, an arm-adduction offset for KayKit, Quaternius run and sprint kept out of the default `run`, and an import of the lockpick, throw, sit, lie, hit and talk clips already on disk.

## Sources

- Godot, Retargeting 3D Skeletons (4.4): https://docs.godotengine.org/en/4.4/tutorials/assets_pipeline/retargeting_3d_skeletons.html (auto-mapping by name pattern matching, T-pose facing +Z, +Y along the bone, Overwrite Axis, Unimportant Positions, Hips as motion_scale). BoneMap class: https://docs.godotengine.org/en/4.2/classes/class_bonemap.html
- Unity, Configuring the Avatar: https://docs.unity3d.com/2019.1/Documentation/Manual/ConfiguringtheAvatar.html (automatic mapping, body-part names, "Character not in T-Pose", Enforce T-Pose, `.ht` human template).
- Unreal, Auto Retargeting: https://dev.epicgames.com/documentation/en-us/unreal-engine/auto-retargeting-in-unreal-engine (templates: Mannequins, MetaHumans, Stack O Bot; an error when no template matches). Retarget operation stack and fuzzy chain mapping: https://dev.epicgames.com/documentation/unreal-engine/retargeting-operation-stack-in-unreal-engine-5-8
- Sneak walk structure: Animation Mentor, https://www.animationmentor.com/blog/tutorial-animating-sneak-walk-cycle-with-personality/ ; Toon Boom and Wacom, https://community.wacom.com/en-au/how-to-animate-a-sneak-walk-cycle ; the "body down on the passing drawing" for sneaks, https://soma.sbcc.edu/users/ajarabo/Animation/walking.htm
- Williams, The Animator's Survival Kit (contents list "The Recipe Sneaks", "The Tip Toe Sneak"): https://www.scribd.com/document/3047517/The-Animators-Survival-Kit (the book's text was not readable online; the principles are cited from the course notes above).
- Shadow Tactics readability (single view cone; distinct feature set per character): https://gamedeveloper.com/design/game-design-deep-dive-dynamic-detection-in-i-shadow-tactics-i- and https://gamedeveloper.com/business/postmortem-mimimi-s-i-shadow-tactics-blades-of-the-shogun-i-
- Hitman GO figurines and dioramas: https://unity3d.com/case-study/hitman-go and https://www.gamedeveloper.com/design/for-square-enix-designing-i-hitman-i-as-a-board-game-just-made-sense
- Quaternius Universal Animation Library: https://quaternius.com/packs/universalanimationlibrary.html ; KayKit Character Animations: https://kaylousberg.itch.io/kaykit-character-animations (action lists read from the glbs in `sources/`).
- CMU motion capture index: `sources/cmu-mocap/cmu-mocap-index-text.txt` (17_03 and 17_04 "walk stealthily", 77_29 and 77_30 "creeping walk", 120_09 "Mickey sneaking walk").
