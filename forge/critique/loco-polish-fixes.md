# Locomotion polish fixes (2026-12-17)

Owner feedback from viewer walk mode (Scenes, Walk, records-vault-full): "works but needs improvement on walk and run, also hand movement is weird". Scope: simple animation, chunky KayKit-like style, browser game.

Previews: `previews/_loco_before.png` and `previews/_loco_after.png`. Each row is one gait on player.basic: six side phases, front at 0 and 0.25, two right-hand close-ups, and two cells at game zoom (about 100 px, iso 35°). Make them with `node renderers/character-shots.mjs loco <out.png> [--char id] [--clips a,b]`.

## Diagnosis (measured on the built player mesh, every frame)

The skin numbers are the gap between the hand or forearm skin and the torso or thigh skin. Negative means the arm is inside the body.

| Clip | Hand to torso | Forearm to torso | Hand to thigh | Wrist bend | Elbow | Notes |
|---|---|---|---|---|---|---|
| walk (1.35 m/s) | +4.4 cm | **-5.1 cm** | **-3.4 cm** | 3-9° | 12-23° | Arms 12° off the body, so the forearms sank into the wider hips. |
| jog (the game "walk" at 2.81 m/s) | **-8.2 cm** | **-11.5 cm** | +6.4 | **90° constant** | 96-118° | The CMU wrist kept a 90° offset, so the hands stuck out sideways like flippers. |
| run | **-8.1 cm** | **-10.1 cm** | +15 | **90° constant** | **127-151°** | The fists folded into the chest. |
| walk_cautious, sneak, every CMU clip | | | | **90°** | | The same CMU wrist fault. |
| idle | +5.7 | -3.7 | -2.2 | | | The arms hung inside the hips. |

- **Hands.** Every clip retargeted from CMU (jog, careful_walk, the sneaks, look_around, search_walk, startled, drag_heavy) came out with a constant ~90° wrist bend. The derived jog, run and walk_cautious clips, and their stops, inherited it.
- **Fingers.** The mitten fingers curled by different amounts (index 12/30 up to little 24/46). That splits the squeezed block into claw-like spikes in close-ups.
- **Arms.** The round-4 bodies are bulkier (torso and pelvis 1.22-1.32x, hips 1.08x, mitten hands), but the clips were authored for slimmer bodies. The old hand-in-torso test only checked the hand centre with 1 cm of slack, so it missed this.
- **Gait.** Walk mode played the game's `player.walk` = the jog at 2.81 m/s, against the run at 3.44 m/s. Both use bent pumping arms, both have a flight phase, and the speeds are 0.6 m/s apart. That is why walk and run looked alike.
- **Playback.** The rate is speed over the gait speed (clamped 0.3-1.8), and cross-fades are phase-matched over 0.25 s. This was not the cause. With the walk at 2.0 m/s, the walk-to-run switch happens at about 2.7 m/s within about 0.2 s.

## Fixes (all at the generator level)

| What | Where |
|---|---|
| **Mitten hand poses.** The four fingers curl by the same angles. relaxed is 30/42 (a loose curl), grip 60/98, fist 80/105. | `tools/make-rig-v2.mjs` -> `rigs/humanoid-v2.json` |
| **CMU wrists replaced.** A relaxed 6° bend, with the hand trailing the forearm by 2 frames (drag). Bend is capped at 20° and twist at 8°. Applied to every `rig: cmu` clip. | `tools/arm-tidy.mjs` `relaxWrists`, called in `tools/retarget-clean.mjs` |
| **Wrist clamp** on derived clips: bend at most 25°, twist at most 12°. | `clampClipWrists` in `tools/derive-clips.mjs` |
| **Arm clearance pass.** Per frame and per side, it finds the smallest outward swing that keeps the hand and forearm skin 2 cm off the torso and 1 cm off the thighs, on each role body separately. The swing turns the shoulder-to-hand line toward the body's outside. A twist of the upper arm is added when the elbow is bent. The correction eases over about n/8 frames, so nothing pops. It is idempotent. | `tools/arm-tidy.mjs` `clearArms`, run by make-clips (base clips), derive-clips (all), make-keyclips (stops) |
| **Run elbow.** The extra fold drops from +40° to +10°. The elbow is now 102-130° (it was 127-151°), so the fists pump beside the chest instead of into it. | `tools/derive-clips.mjs` |
| **A real player walk.** `walk_player` is 2.0 m/s, 26 frames, 138 steps/min, 0.87 m steps, with no flight phase. Near-straight arms swing wide (71° arc); bounce 7.5 cm, hip roll 4°. It has stop clips `walk_player_stop_L/R`. | `tools/make-clips.mjs`, `tools/make-keyclips.mjs` |
| **Gait table kept honest.** `gaits` is still the game's (player.walk is 2.81 m/s on the jog). A new `locomotion.proposed['player.walk']` points at walk_player at 2.0 m/s, with its stops and foot lock, and says why. player.basic lists the new clips. | `tools/make-targets.mjs` -> targets and manifest |
| **Walk mode** uses `locomotion.proposed` when it is present. The HUD says "proposed walk; game walk 2.81 m/s on jog". | `viewer/walk-mode.js` |

## After

| Clip | Hand to torso | Forearm to torso | Hand to thigh | Wrist bend | Elbow |
|---|---|---|---|---|---|
| walk_player (2.0) | +12.2 | +2.6 | +9.5 | 0-12° | 18-38° |
| walk | +10.3 | +2.4 | +6.2 | 3-9° | 12-23° |
| jog | +3.7 | +2.7 | +12.7 | 1-13° | 96-118° |
| run | +4.6 | +2.5 | +6.4 | 1-13° | 102-130° |
| sneak_fast | +9.1 | +2.7 | +6.4 | 3-9° | 75-84° |
| crouch_walk | +10.6 | +2.9 | +3.4 | 5-7° | 55-60° |

- **Walk vs run.** Walk has no flight phase, swings near-straight arms through a 71° arc and leans 4°. Run has 32% flight, pumps bent arms (elbows over 100°) and leans 20°. The speeds are 2.0 vs 3.44 m/s.
- **Arms in the front view.** The arms now stand off the body in the chunky KayKit way, instead of hanging inside the hips.
- **Walk mode, checked headless.** W gives 2.00 m/s on walk_player, Shift gives 3.44 m/s on run, releasing Shift goes back to walk_player, and releasing W plays walk_player_stop_R.

## Tests

- New in `validate/pose.test.mjs`:
  - **Skin clearance**, per role and its own body. Hand and forearm skin stay at least 1.5 cm off the torso and hands at least 0.5 cm off the thighs. It covers every game gait and proposed gait, their stops, and idle, on the arm sides no overlay owns. The fingers are posed as the clip plays them.
  - **Locomotion wrists**: bend at most 25°, twist at most 12°.
  - walk_player is added to the straight-knee and arm-lag checks.
- Targeted (pose, keyclips, speed-band, silhouette, imported, character): 291 pass. `lock` and `lock:check` were clean after my rebuild. `smoke:blender`: 105 files, 0 issues, FK 0.001 mm.
- **Full `npm test`: 909 pass, 4 fail, 1 skipped.** All four failures are out/ drift from another agent's prop work that is in flight: new specs kettle.office, pickup.bottle(.shards), radio.portable and sign.floor, plus edits to dress.lamp.desk and dress.phone.desk, chair.basic and lift.basic. This drift reaches the lock test and the three scene byte tests. None of my inputs (clips, rigs, characters, targets, anim, tools) drift. I did not re-lock their half-done state.
- **Hub.** `export-hub-characters.mjs` and `export-hub-scenes.mjs` ran; viewer files were copied. No new hub files were created, only overwrites.

## Open

- **Owner question:** set the game's walk speed to about 2.0 m/s (one forge line: map `player.walk` to walk_player in `PLAN`, then drop the proposal). Until then the game plays the jog at 2.81.
- The playback-rate floor of 0.3 makes the first 0.1-0.2 s of a start a little slow-motion. A start clip would fix it and is out of the simple scope.
- The mitten mesh itself still shows finger ridges up close. That is the base-body shaping (`bases/ubc-chunky.json` hand squeeze), not animation. At game zoom it does not read.

## Sources (5 searches)

- Walk vs run: a walk keeps one foot down, a run has a flight phase: https://blog.animschool.edu/?p=634, https://www.adobe.com/uk/creativecloud/animation/discover/animation-run-cycle.html
- Walk-run transition about 2.0 m/s, Froude about 0.5 (Kram et al. 1997): https://en.wikipedia.org/wiki/Transition_from_walking_to_running; mixed regime about 1.9-3.0 m/s: https://arxiv.org/html/2501.00720v1
- Hands bend after a BVH retarget when the rest poses differ; copy in world space with a reference T-pose: https://diffeomorphic.blogspot.com/p/bvh-how-it-works.html, https://bitbucket.org/Diffeomorphic/import_daz/issues/1963/bvh-retargetting-still-failing-request-for
- Arms clipping a body: move the arms clear and give them drag and follow-through: https://www.pluralsight.com/blog/tutorials/12-steps-walk-cycle-animation, https://education.siggraph.hosting.acm.org/static/HyperGraph/animation/character_animation/walking/walking_excercise.htm
- KayKit Character Animations (CC0; walk and run included). The pages do not describe the arm pose; the wider arm stance is judged from the pack's look: https://kaylousberg.itch.io/kaykit-character-animations
