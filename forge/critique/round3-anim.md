# Animation and character critique, round 3

Critic: animation and character critic (blunt). Date: 2026-12-17, 20:38-21:10.
Scope: `clips/` (16), `clips-imported/` (46 jobs), `out/anim/*.glb`, `out/{guard,civilian,player}.basic.glb`, `targets/ghost-ledger-characters.json`, `validate/{speed-band,pose,scene}.test.mjs`, `engine/scene-cli.mjs` (patrol baking), `viewer/{character-player,scene-player}.js`, `out/scenes/records-vault-night.glb` (built 20:36), `kits/`, `previews/_r2c_*.png`.

Evidence in `critique/shots-anim3/`:

| File | What it shows |
|---|---|
| `scene-guard-gamecam-2x.png` | The guard through the scene's own `game` camera (ortho, 35°/45°, about 95 px tall), cropped and blown up 2× nearest, at 8 moments: idle facing the wall (1.0 s), mid-spin (1.6), spin plus fade (1.93), corner (6.2), look_around (11.5), the turn out (13.9, 14.1), corner (16.67). |
| `scene-guard-close.png` | The same 8 moments from a close orbit. |
| `scene-player-archivist.png`, `scene-player-archivist-gamecam-2x.png` | Crouched player and archivist, close and at game zoom. |
| `gaits-55px-8phases.png`, `gaits-100px-8phases.png` | 9 game gaits × 8 phases at the iso angle, at 55 px (3×) and 100 px (2×). |
| `cloth-all-clips-{guard,civilian,player}.png` | Every base clip at 2 phases, front and back three-quarter views, with the game overlays. |
| `hands-close.png` | Torch, belt, strap, relaxed, run fist, sneak_fast and crouch hands. |
| `faces-close.png` | Heads at 0.42 m, front and three-quarter views. |
| `scene-footslide.mjs`, `guard-rows.tsv` | My FK over the baked scene animation: per-frame root speed, yaw rate, ankle heights and planted-foot slide (planted = ankle below 9.7 cm). |

The numbers come from the forge's `validate/pose-metrics.mjs`, my FK over the scene glb (node TRS sampled at 30 fps), and silhouette IoU on the 55 px renders. I used one headless Chromium twice, in turn, after the art critic's run had finished. No Blender.

## 1. Verdict: 6.5 / 10 (round 1: 5, round 2: 6)

**The clips themselves are now good, about 7.5.** The round-2 gait list is fixed and it shows in the numbers:

| Clip | Effective cadence | Step | Flight | Notes |
|---|---|---|---|---|
| sneak_fast | 164 spm | 0.86 m | none | head level |
| run | 164 spm | 1.26 m | | 12° lean |
| walk_cautious | 100 spm | 0.56 m | | 5.3 cm bob, head level |
| drag_body | 124 spm | 0.45 m | | |

- Five of ten gaits play at a rate of 1.00.
- The strap grip reads as a grip.
- The eyes are back.
- On a straight patrol leg the guard's planted feet slide only **1.4 cm in 3.3 s**, so the root speed matches the clip.

**In the scene it drops to about 5.** The scene is the first time anyone sees the characters *behave*, and it shows a skater:

- **4.4 m of planted-foot skating per 21.3 s loop**, all of it at transitions:
  - the guard spins 180° on the spot in 0.6 s (**300°/s**) with both feet glued;
  - he goes from 0 to 1.0 m/s in one frame;
  - the walk restarts at phase 0 at every waypoint, so the legs cross-fade between two different steps at each corner (slide up to **2.5 m/s**).
- The hand poses the fixer built exist **only in the viewer**. The scene and every engine get open relaxed hands, so the torch is held in an open palm.
- The role overlays (strap, belt) are **not used in the scene**, and the archivist's left forearm goes through his bag.
- During look_around the head sweeps **±60°**, but the view cone and the torch stay fixed. At the head's far point it looks within about 30° of the crouched player 1.7 m away, the very player the scene says is hidden.

Coverage of the game's list is about **33% direct (27 of 83)** and about 22% of the stealth-specific subset. Still none of turn-in-place, stand/crouch transitions, peek, hide, body handling or takedowns exists.

## 2. Re-verification of round 2

| # | Round-2 item | Status | Evidence |
|---|---|---|---|
| N2-1 | Strap and belt hands off target | **Fixed in the clip library.** The strap is a real grip on the strap. The belt hand is within 4 cm (test) but reads as "palm resting on the hip", not a hooked thumb: fingers spread over the trouser front. **Not in the scene:** the scene uses neither overlay (section 3). | `hands-close.png` civ_strap and guard_belt; `pose.test.mjs:141` passes. |
| N2-2 | Band test blind to naturalness | **Fixed.** Cadence per kind, step ≤ 0.5/0.75 × height, no flight on quiet gaits. pose-metrics: sneak_fast 164 spm, 0.86 m, 0% flight; run 164 spm, 1.26 m; walk_cautious 100 spm, 0.56 m, bob 5.3 cm, head -1.9..1.3°; drag 124 spm, 0.45 m. **New nit:** sneak_fast's knee never opens past **59°** (59-100° all cycle). It is a permanent deep-knee shuffle, legal but tiring to watch; 35-45° at mid-stance would still be grounded. | `node validate/pose-metrics.mjs`; `speed-band.test.mjs` 15/15 pass. |
| N2-3 | Player walk = run | **Half.** Run now has 12° more lean, fists and +8 spm. At 55 px the two silhouettes still overlap: best-phase IoU **0.54**, the highest of any player pair (sneak_fast vs jog 0.30, crouch vs sneak 0.27). Mean height 46.5 against 44.5 px. Speed (2.81 against 3.44 m/s) does most of the telling, not the pose. | `gaits-55px-8phases.png` rows 3-4; `sil.py` in the scratchpad. |
| N2-4 | Torch reads as a pistol | **Fixed in the clip:** elbow at the ribs, fist at the sternum line, beam 25° down; the test checks the tuck. **Scene:** the fist is not a fist (N3-3). | `hands-close.png` guard_torch; `scene-guard-gamecam-2x.png` t = 13.9 and 14.1. |
| N2-5 | No fingers | **Fixed in the viewer only.** `handL/R_{relaxed,grip,fist,point}` morphs exist and clips carry `extras.hands`, but `out/anim/humanoid-v1.glb` has **no `weights` channels** (243 rotation and 26 translation channels, 0 weights), and the scene glb sets `relaxed = 1` statically on all three bodies. No engine kit reads `extras.hands`. | glb channel count; scene `meshes[40-42].weights`. |
| N2-6 | Hands in chest, test blind | **Fixed for the torso** (a real-body profile, 1 cm). **Not covered: the bag.** In plain idle the civilian's left forearm enters the bag lid and the hand comes out in front. The scene plays exactly that clip (archivist, idle, no strap). | `hands-close.png` civ_relaxed; `cloth-all-clips-civilian.png` idle and walk_cautious columns. |
| N2-7 | Ragged hems, armbands, belt | **Mostly fixed.** The guard and player waist hems are straight, the armbands sit on the sleeve, and the player belt holds in a crouch. **Still ragged:** the sleeve **cuffs** (saw teeth on the guard torch cuff and the player run cuff at 0.75 m) and the hoodie hem over the belt in crouch. The civilian shirt's back notches remain (fixer-acknowledged). | `hands-close.png` guard_torch, player_run_fist, player_crouch_hands. |
| N2-8 | Mocap heads look down | **Fixed for walk_cautious** (-1.9..1.3°). `sneak` is still at 31-53° down; no game gait uses it. | pose-metrics headPitch. |
| N2-9 | Superhero build | **Half.** It is slimmer, and the crotch and chest are loosened, but the deltoids still read as bulky. The crouched player's arms hang to the floor (gorilla read in close-up). The faces are all one face (N3-9). | `scene-player-archivist.png` left. |
| N2-10 | Engine kits | **Godot: open** (still 18 bones; `SkeletonProfileHumanoid` requires LeftShoulder and RightShoulder). **Unreal: half.** `make_ik_rig.py` now calls `add_new_goal(goal, end)` and passes the goal into `add_retarget_chain`, which matches Epic's Python API. It adds **no solver**, so if the forge rig is the retarget *target*, the IK goals do nothing. Epic's example `add_solver(unreal.IKRigFBIKSolver)` is reported broken in 5.7.4. Not run in an editor. **Unity: open** (`.ht` layout unverified). | `kits/unreal/make_ik_rig.py:21-29`; Epic IKRigController docs; UE forum 5.7.4. |
| N2-11 | Stale clip lists, one overlay | **Fixed.** A hard test; the viewer takes comma-separated overlays. | `speed-band.test.mjs` "every gait clip and overlay is in its character's clip list". |
| N2-12 | Procedural walk swaggers | **Half.** The twist is halved in `walk_guard`, but the hip bob is **8.8 cm** (asked: 5-6) and the thigh reaches -31.8° behind vertical, a long back-reach at 133 spm. | pose-metrics walk_guard. |
| N2-13 | Untrimmed one-shots | **Open.** imp `look_around` 221 frames, `look_around_B` 273, `startled` 222. | `out/anim/humanoid-v1.imported.glb` frame counts. |
| NI2-1 | Socket overlays | Done (library). | |
| NI2-2 | Naturalness gate | Done. | |
| NI2-3 | Rates near 1.0 | **Mostly.** 5/10 at 1.00. player.crouch is 0.868, player.walk 0.928, civilian.walk 1.157. The scene patrol plays walk_cautious at **1.066** because the spec says 1.0 m/s, not the game's 0.9375. | targets; `scenes.json` `rate`. |
| NI2-4 | Hand morphs | Viewer only (see N2-5). | |
| NI2-5 | Readability sheet | Done (`renderers/character-shots.mjs lineup`). | |
| NI2-6 | Shell test | **Not done.** No poke-through, belt-drift or armband test exists. | `grep` of `validate/`. |
| NI2-7 | Import on-disk set | **Done** (26 jobs; 36 imported clips pass the gate). | `clips-imported/index.json`. |
| NI2-8 | Look-at additive | **Not done, and the scene now shows why it matters** (N3-5). | |

## 3. The characters in records-vault-night

The guard's loop (21.3 s), from the baked glb:

| t (s) | Beat | Root | What the feet do |
|---|---|---|---|
| 0-1.4 | idle at (23, 8) facing 270°, **nose to the corridor's dead-end wall** | still | fine |
| 1.4-2.0 | turn to 90° | **180° in 0.6 s, 300°/s**, feet planted | both feet skate round the axis, 0.62 m in total |
| 1.85-2.2 | idle to walk cross-fade; root jumps **0 to 1.0 m/s in one frame** | | 0.76 m, peak **2.46 m/s** |
| 2.2-6.0 | walk east | 1.0 m/s | **1.4 cm** slide: clean |
| 6.0-6.4 | corner of 64°: yaw keyed over 0.4 s (161°/s) on a sharp V path; the walk restarts at clip time 0 | | 0.30 m, peak 1.49 m/s |
| 9.2 | arrives: 1.0 to 0 m/s in one frame, then turns 64° on the spot in 0.6 s | | 0.28 m + 0.41 m |
| 9.8-13.6 | look_around (150 frames, fits the 5 s pause exactly); head ±60° about the root | still | fine (2 cm) |
| 13.6-14.4 | 111° spin in 0.6 s (186°/s), then 0 to 1 m/s | | **1.11 m**, peak 2.2 m/s |
| 16.4-16.9 | corner of 64° + phase reset | | 0.35 m, peak 1.18 m/s |
| 21.0-0.2 | arrives at the start, then the loop seam | | 0.37 + 0.22 m, peak 2.75 m/s |

The question "slide or pivot?" has two answers:

- **At pauses, he pivots on the spot as a turntable.** The root yaw is keyed and nothing steps.
- **At corners, he turns while walking along a sharp V.** The yaw is spread over 0.4 s, which would be acceptable, but each path leg is a new segment that starts the walk at phase 0. The 0.3 s cross-fade then blends two different steps, and the planted foot skates.

The cone VFX is attached to `root`, so the floor cone whips 180° in 0.6 s as well. It is the brightest thing in the frame.

**Patrol speed against the clip rate:** the spec says 1.0 m/s, so walk_cautious plays at 1.066 (107 spm). The rate is within band and the legs track the root. The game's cautious speed is 0.9375 m/s, so the scene could have used rate 1.0. The scene should read speeds from the targets file.

**look_around:** the procedural clip is a good, readable sweep: the head goes ±60° and the body stays still. But:

1. the torch beam and the floor cone stay locked forward while the head scans;
2. at the head's left extreme it points within about 30° of the crouched player at 1.7 m (heading 149° against the player at about 178°);

so the scene contradicts its own note ("out of the guard's cone").

**Crouched player idle:** kneeling on one knee, 73% height, breathing. It reads as crouched at game zoom (the green belt is the only thing visible behind the vault door frame at t = 11.5). Up close the arms hang straight to the floor with relaxed hands. There is no weight on a hand and no glance toward the guard, so it reads as "waiting", not "hiding". A ready crouch (one hand on the floor or knee, head turned toward the threat) is the Mark of the Ninja and Shadow Tactics read.

**Archivist "working late at the cage desk":** he stands 0.6 m from the desk in plain idle for 21 s, with his left forearm in his bag. The sit set (`imp_sit_chair_down/idle/up`, `sit_idle`) is already imported, but the scene can only use the base library.

## 4. Findings

| # | Finding | Evidence | Fix | Severity | Size |
|---|---|---|---|---|---|
| N3-1 | **Patrol pivots are turntable spins.** At each pause the root yaw is keyed (`min(0.6, pause/3)` s) under an idle clip with locked feet: 180° in 0.6 s (300°/s), 111° in 0.6 s, 64° in 0.6 s. That is 2.1 m of the loop's 4.4 m of skate. | Section 3; `guard-rows.tsv` t = 1.4-2.0 and 13.6-14.2; `scene-guard-gamecam-2x.png` t = 1.6 and 1.93. | Turn in place with steps: author `turn_90_L/R` and `turn_180` (root rotation baked in the clip, 2-3 steps, about 0.8-1.0 s for 90°) and let the scheduler pick by angle, playing at rate 1 and taking the yaw from the clip, not from keys. For angles under 30°, rotate the root under a weight-shift with foot IK locking the planted foot. The cheapest first step: a procedural "step turn" in `make-clips.mjs` that lifts each foot once per 45°. | high | M |
| N3-2 | **Starts, stops and corners pop and skate.** The root goes 0 → 1 m/s in one frame at each departure and back at each arrival, while the legs cross-fade for 0.3 s. Every path leg restarts the walk at clip time 0, so at a corner two different steps are blended. That is 2.3 m of skate with peaks of 2.2-2.75 m/s. | `engine/scene-cli.mjs:644-677` (`segPose` uses `t - s.start`; posKeys are linear); `guard-rows.tsv` t = 1.85-2.2, 6.0-6.45, 16.4-16.95, 21.0-21.3. | (1) Carry the walk phase across waypoints: one walk segment per run of legs between pauses, with the clip time continuous. (2) Ease the root: accelerate over about 0.4 s (half a step) and decelerate to stop on a foot contact, or author `walk_start`/`walk_stop` clips. (3) Round corners: a fillet of radius about 0.4 m on the path, with yaw following the tangent. (4) Add a scene test: planted-foot slide ≤ 3 cm/s in every 0.1 s window, using the same FK as `scene-footslide.mjs`. | high | M |
| N3-3 | **Hand poses never leave the viewer.** The library glb has 0 `weights` channels, and the scene sets `handR_relaxed = 1` statically, so the guard's "torch grip" is an open palm in the scene and in every engine. The kits don't mention `extras.hands`. | glb channel scan; scene `meshes[40-42].weights`. | Bake the hand pose as a glTF `weights` channel on the character mesh node in the scene's single animation (scene-cli already bakes per frame). For engines, add a per-clip `weights` track in each character's own glb (a "hands" animation per clip), plus a kit note: Godot blend-shape track, Unity `SkinnedMeshRenderer.SetBlendShapeWeight`, Unreal morph-target curve. Add a test: a clip with `hands` ≠ relaxed produces a non-default weight in the scene. | high | S |
| N3-4 | **The scene drops the role signatures.** guard_sable has `hold_torch_R` only (no `hand_belt_L`); the archivist plays bare idle (no `hold_strap_L`), so his left forearm passes through the bag lid. The roles the critics fought for in rounds 1-2 don't appear in the demo. | `scenes/records-vault-night.json` characters; `hands-close.png` civ_relaxed; `scene-player-archivist.png`. | Default each scene character's overlays from the targets file for the clip it plays (idle → the role's idle overlays). Extend the real-body hand test to rigid attachments (bag, radio pouch): the hand and forearm stay outside them, with 1 cm tolerance. | high | S |
| N3-5 | **The head, cone and torch disagree in look_around.** The head sweeps ±60° about the root; the floor cone (attached to `root`) and the torch beam stay forward. At the far point the head looks within about 30° of the "hidden" player 1.7 m away. | `guard-rows.tsv` head_yaw − yaw from -65 to +59 during t = 9.8-13.6; `scene-guard-gamecam-2x.png` t = 11.5. | Attach the cone to a `gaze` socket under the head (yaw only, pitch flattened). Have the torch overlay take 60-70% of the chest/head yaw so the beam sweeps with the look. This is round 1's NI6 and round 2's NI2-8, now visible. In Shadow Tactics and Desperados III the readable cone *is* the gaze; the body that carries it must agree. | high | S |
| N3-6 | **The scene has no clip for what the characters are doing.** The guard idles facing a dead-end wall for 1.4 s. The archivist "works late" standing. The player's crouch is passive (arms hanging, head forward, not toward the threat). | `scene-guard-gamecam-2x.png` t = 1.0; `scene-player-archivist*.png`. | The scene may use the imported library (`imp_sit_chair_idle` plus a seated-typing additive, or the KayKit sit set); face the guard's post toward the corridor (faceY 90 at the first waypoint, so there is no 180°). Add a `crouch_alert` variant: one hand on the knee, head yawed 30-45° toward the nearest guard (the look additive again). | medium | S |
| N3-7 | **Player walk and run still overlap at game zoom** (N2-3 carried over). 55 px best-phase IoU 0.54; heights 46.5 against 44.5 px; both are CMU-derived jog family shapes. | `gaits-55px-8phases.png` rows 3-4. | Push the run further: about 18-20° trunk lean (now about 12°), arms pumped to 90° with elbows behind the back at the extreme, knee lift +10°; or make walk a true brisk walk (the owner's 2.81 m/s is a jog, so ask whether the game walk speed can drop). Gate it: the IoU of each pair of player gaits ≤ 0.45 in the readability sheet. | medium | S |
| N3-8 | **sneak_fast is a permanent deep-knee shuffle.** The knee never opens past 59°. At 164 spm and 86% height it reads as a crouch-run in every frame; there is no stance extension at all. | pose-metrics: knee min-max 59.3-100.4. | Let the stance knee open to about 35-40° at mid-stance (still no flight), keeping the 86% head height with more hip flexion and trunk lean. Mark of the Ninja's and Shadow Tactics' quick sneaks keep a springy stance. | low | S |
| N3-9 | **Faces: one face for everyone, eyes glancing sideways.** Guard, civilian and player share the same CC0 head and skin tone. At a frontal view both irises sit about 15-20° to the character's left (a "side-eye"). The player's mask is a moulded face shell (nose and lips sculpted in cloth) with a jagged top edge; the eyebrows are flat cut decals. | `faces-close.png`. | Recentre the iris classification (the iris centroid on the UV texture, not the texel class edge), or add an `eyes` look target. Per-role face variants: the CC0 base has shape keys or morph regions to shift the jaw, nose and brow, and skin tones from a palette slot. Make the mask a loose cloth shell (shrinkwrap offset 6-8 mm, smoothed, a straight top cut along an edge loop). Faces only matter in close-ups and dialogue, so this is low priority for the iso game. | low | M |
| N3-10 | **Cloth leftovers:** ragged sleeve cuffs (guard and player), a ragged hoodie hem above the belt in crouch, the civilian shirt's back notches. The bag is fully rigid to the hip (no lag in jog and run). | `hands-close.png`; `cloth-all-clips-civilian.png` jog and run columns. | Cut the cuffs like the waist hems (`straightHem` on sleeves). Give the bag one spring bone or a baked 2-frame lag on the hip yaw. Add the NI2-6 shell test. | low | S |
| N3-11 | **The viewer switches clips with a hard cut.** `character-player.js rebuild()` stops every action, resets to rest, and starts the new clip at the *old clip's time* modulo the new duration, so walk → run snaps and lands on an unrelated phase. The scene's 0.3 s nlerp cross-fade is fine as a baseline, but it is not phase-matched. | `viewer/character-player.js:154-165`; `engine/scene-cli.mjs:676-688`. | Viewer: `crossFadeTo(next, 0.25)` with normalised-time sync (`next.time = prev.time / prevDur × nextDur`) for locomotion. Scene: sync by foot-contact phase (the clips already know their contacts) and, longer term, inertialization (Bollo, GDC 2018), which removes the double evaluation and the mush. | medium | S |
| N3-12 | **The scene ignores the targets file.** Patrol `speed: 1.0` plays walk_cautious at 1.066; the game's cautious is 0.9375 m/s (rate 1.0). No scene test checks foot slide or turn rate. | `scenes.json` rate 1.066; `validate/scene.test.mjs` (6 tests, none on motion). | A patrol names a gait (`guard.cautious`), not a clip and speed, and scene-cli reads speed, clip and overlays from the targets file. Scene tests: foot slide (N3-2), turn rate ≤ the clip's or ≤ 180°/s for keyed turns, and the head/cone agreement (N3-5). | medium | S |
| N3-13 | **Engine kits** (N2-10 carried over): Godot shoulders missing; Unreal adds goals but no IK solver, and nothing has run in an editor; Unity `.ht` is unverified. | Section 2. | Rig v2 with shoulders (owner-approved) before more clips are imported; every import now adds to the re-retarget cost. Unreal: add an FBIK solver with a version check and connect the goals (`connect_goal_to_solver`), or document "forge rig as source only". | medium | M |

## 5. Clip coverage (asset-inventory.md section 2, read only)

I counted against the 83 built-scope clips. A clip counts as "direct" if a built clip (`clips/`) or an imported clip that passes the gate does the job, at least at placeholder quality.

| Group | Need | Direct now | Missing |
|---|---|---|---|
| Shared locomotion | 6 | 4 (idle, walk, run, cautious walk) | turn L, turn R |
| Player | 36 | 11 (sneak, crouch idle and walk, drag, use at waist, pick up floor and desk, door open, throw, read, lockpick) | stand↔crouch ×2, crouch turn, use high, door close, peek ×3, force door (push_door excluded), hide ×2, body ×3, takedowns ×8, aim/pistol/dart ×3, caught, listen |
| Victim and body | 11 | 3 (KO loop, wake, death via knocked_down) | 6 paired victims, dragged pose, dead pose (KayKit `Death_*_Pose` not imported), guard grab |
| Guard | 20 | 8 (look-around, startle (untrimmed), radio, search walk, kneel check, post stand, sit, torch) | point and shout, yank, fidgets ×4, sigh, gesture talk, door-slam stagger (hit_a adaptable), wedge, clipboard, vending |
| Civilian | 10 | 1 (sit down/up) | seated typing, hoover, panic run (jog adaptable), cower, back off, phone, mug, smoking, vehicle |
| **Total** | **83** | **27, about 33%** (round 2: 18%) | 56 |
| Stealth-specific subset | 42 | about 9-10, **about 22%** | |

Sources that close the gap, all free:

| Gap | Source | Licence | Notes |
|---|---|---|---|
| turn L/R, crouch turn | CMU 78_01-05 (INVENTORY, not downloaded); 100STYLE `SW`/`SR` sidesteps plus `TR*` (contents unspecified, check before relying on them) | CMU terms; CC BY 4.0 (owner-approved) | Otherwise author procedural step-turns (N3-1); turns are the cheapest thing to hand-key. |
| stand↔crouch, quiet crouch locomotion | **100STYLE `Crouched`, `OnToesCrouched`** (FW, BW, SW, ID, TR) | CC BY 4.0 | 60 fps BVH with `Frame_Cuts.csv` for trims. Credit "The 100STYLE Dataset - Ian Mason". |
| guard investigate, careful walk with looking | **100STYLE `InTheDark`**, `Tiptoe`; CMU 91_18 (done), 77_25/28 | CC BY 4.0; CMU | |
| backward drag | 100STYLE `BW` (any heavy style, e.g. `Heavyset`); CMU 81_08 (imported, excluded for speed 0.09 m/s; it needs a speed re-measure, not a rejection) | CC BY 4.0; CMU | |
| dead pose, more deaths, hits, sit-typing base, interact high | KayKit Rig_Medium (already on disk: `Death_A/B_Pose`, `Interact`, `Sit_*`); Quaternius UAL 2 Standard (CC0, about 70% of 130+ clips free; the clip list is not published, so check the zip) | CC0 | One retarget batch. |
| aim, fire pistol | Quaternius UAL 1 (pistol aim/shoot/reload, per the game inventory) | CC0 | It is on disk and simply not imported. |
| peek ×3, hide ×2, body ×3, 8 paired takedowns + victims, caught, listen | **No free library has them** (confirmed again: Q, K, CMU and 100STYLE contain no cover, peek or paired takedowns) | own | Author in the forge: posed keys plus IK, with paired clips sharing frame 0. |

With the on-disk KayKit and UAL 1 leftovers plus 100STYLE Crouched, OnToesCrouched and InTheDark plus authored turns, direct coverage reaches about **45%**. Everything beyond that is the hand-authored stealth core.

## 6. Improvements

| # | What | Inspired by | Fit | Effort | Impact |
|---|---|---|---|---|---|
| NI3-1 | **Locomotion scheduler instead of a keyframed root:** the patrol becomes walk segments with continuous phase, eased start and stop landing on a contact, filleted corners, and turn clips chosen by angle (90/180). Root yaw comes from the turn clip. | GDC locomotion talks: Paragon's distance matching and orientation warping (Delayen; Epic's Pose Warping docs); Simon Clavet, "Motion Matching", GDC 2016. A data-only subset fits a baker. | Pure Node in `scene-cli.mjs`; the game can reuse the same rules. | M | high |
| NI3-2 | **Turn-in-place set:** `turn_90_L/R`, `turn_180`, crouch variants, authored as 2-3 steps with the root rotation in the clip. | Williams, *The Animator's Survival Kit* (the turn leads with the eyes, then the head, then the body, then the feet; from memory); Shadow Tactics and Desperados III guards turn to face a noise with a readable head-first turn. | `make-clips.mjs` style plus the leg IK the forge already has. | S | high |
| NI3-3 | **Gaze socket and look additive:** the cone hangs on the head's yaw, the torch arm follows 60-70% of it, and look_around plus investigate drive it. | Shadow Tactics: the single readable view cone; NI6 from rounds 1-2. | One socket plus one additive; the scene and the game share it. | S | high |
| NI3-4 | **Hands as real glTF weights:** per-clip weight tracks in the character glb and a weights channel in scenes, plus kit notes per engine. | Quaternius and KayKit ship hand poses inside their clips (bones), which is why they survive import. | Core glTF. | S | high |
| NI3-5 | **Motion tests on the scene:** planted-foot slide ≤ 3 cm/s per 0.1 s window, keyed turn rate ≤ 180°/s unless a turn clip plays, head/cone yaw within 10°, the hand outside rigid attachments. | This critique's FK (`critique/shots-anim3/scene-footslide.mjs`). | `validate/scene.test.mjs`. | S | high |
| NI3-6 | **Phase-matched cross-fades in the viewer and the scene,** then inertialization as the upgrade. | David Bollo, "Inertialization: High-Performance Animation Transitions in Gears of War", GDC 2018. | Three's `crossFadeTo` and normalised time for the viewer; contact-phase sync in scene-cli. | S | medium |
| NI3-7 | **Role idles in the scene:** each character's idle overlays come from the targets file; the archivist sits (imported sit set) with a typing additive; the player gets a `crouch_alert`. | Mark of the Ninja's and Shadow Tactics' "every NPC is doing something legible"; the forge's own targets. | Spec defaults. | S | medium |
| NI3-8 | **Rig v2 now (shoulders, optional toes):** before the import count grows further, since each retarget batch is cheaper now than later. It unblocks Godot's required profile and gives turns and crouch a toe pivot. | VRM humanoid optional bones; Godot `SkeletonProfileHumanoid`. | One rig bump plus a re-run of the retarget jobs. | M | medium |

## 7. Owner questions, with recommendations

1. **How fast should a guard turn?** Snapping is fine on a 2D map; in 3D it is the most visible artefact. **Recommendation:** about 180°/s for an alerted turn, about 120°/s relaxed, and anything over 45° plays a stepping turn clip. The game's facing logic and the scene then share one number.
2. **May the scene use the imported library (sit, kneel, radio)?** Today it can only use the 16 base clips. **Recommendation:** yes; the archivist sits and the guard can radio at the vault door.
3. **The player walk is 2.81 m/s, a jog.** Should the game's walk speed drop to about 1.9-2.1 m/s so walk and run are different gaits? **Recommendation:** yes if the level timings allow; otherwise accept a jog-walk and push the run's shape (N3-7).
4. **Rig v2 (shoulders) now, before more imports?** **Recommendation:** yes. Every imported clip adds to the re-retarget cost, and Godot's required bones block a clean import.
5. **Faces: one shared face, or per-role variants?** **Recommendation:** variants are cheap through morphs and skin palette slots, but schedule them after the motion fixes; at 55-100 px nobody sees a face.

## 8. Top 5

1. **Stop the skating** (N3-1, N3-2, NI3-1, NI3-2). Continuous walk phase across waypoints, eased starts and stops, filleted corners, and stepping turn clips in place of the turntable spins. That removes about 4.4 m of skate per loop.
2. **Make the gaze agree** (N3-5, NI3-3). A cone on a gaze socket, a torch that follows the look, and the look additive. The scene then stops showing the guard looking at the player he "can't see".
3. **Get the hands and roles into the scene and the engines** (N3-3, N3-4, NI3-4, NI3-7). Bake weights channels, default overlays from the targets file, a sitting archivist, and no forearm through the bag.
4. **Motion tests on the scene** (N3-12, NI3-5, NI3-6). Foot slide, turn rate, head/cone agreement, speeds from the targets file, phase-matched cross-fades in the viewer.
5. **Coverage to about 45% for free** (section 5, N3-13). Rig v2 first, then 100STYLE Crouched, OnToesCrouched and InTheDark, the KayKit and UAL 1 leftovers (dead poses, pistol), trimmed one-shots, and authored turns.

## Sources

- Epic, IKRigController Python API (`add_new_goal`, `add_retarget_chain`, `add_solver`): https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/IKRigController ; Python IK Rig guide: https://dev.epicgames.com/documentation/en-us/unreal-engine/using-python-to-create-and-edit-ik-rigs-in-unreal-engine
- UE forum, `add_solver(unreal.IKRigFBIKSolver)` failing in 5.7.4: https://forums.unrealengine.com/t/how-to-add-ikrigfullbodyiksolver/2716946
- Godot `SkeletonProfileHumanoid` (LeftShoulder and RightShoulder required): https://raw.githubusercontent.com/godotengine/godot/master/scene/resources/skeleton_profile.cpp (round 2 check, still applies)
- 100STYLE (CC BY 4.0; FW/BW/SW/FR/BR/SR/ID/TR1-3; styles Crouched, OnToesCrouched, Tiptoe, InTheDark, Heavyset, Old; 60 fps BVH; Frame_Cuts.csv): https://www.ianxmason.com/100style/
- Quaternius Universal Animation Library 2 (CC0, 130+ clips, part free): https://quaternius.com/packs/universalanimationlibrary2.html
- David Bollo, "Inertialization: High-Performance Animation Transitions in Gears of War", GDC 2018: https://gdcvault.com/play/1025165/Inertialization-High-Performance-Animation-Transitions
- Epic, Pose Warping (orientation warping, from Paragon's locomotion work): https://dev.epicgames.com/documentation/unreal-engine/pose-warping-in-unreal-engine
- Williams, *The Animator's Survival Kit*: turns and timing, from memory.
- Shadow Tactics design deep dive (one readable view cone): https://gamedeveloper.com/design/game-design-deep-dive-dynamic-detection-in-i-shadow-tactics-i-
