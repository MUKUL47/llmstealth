# 02 Locomotion: walk, sneak, run, crouch

Markers: **[verified]** read this session; **[memory]** known convention, not re-read; **[derived]** arithmetic from verified numbers.

## Rules we adopt

1. **Key poses per step: contact → down → passing → up → next contact** (Williams' "contact method": 4 poses per step, 8 per cycle, each step starts and ends on contact). Author these as keys and interpolate; don't hand-key every frame. [verified via course notes citing Williams]
2. **Lowest hips on the "down" pose (just after contact, weight absorbed), highest on passing/up.** Biomechanics puts the centre-of-mass peak at mid-stance (≈ passing); animators put "up" just after passing on push-off. Either reads correctly; be consistent across clips. [verified: COM sinusoid; pose timing [memory]]
3. **Hip bob: about 5 cm peak-to-peak vertical for a natural walk, two bobs per cycle (one per step).** Lateral sway is also about 5 cm peak-to-peak but one sway per cycle. Stylised low-poly may exaggerate up to about 1.5× for readability from an iso camera; sneak and crouch bob less (feet stay low). [verified 5 cm; scaling advice is ours]
4. **Stance/swing split: walk ≈ 60 % stance / 40 % swing; run < 50 % stance (flight phase exists).** The forge's walk/sneak at 58 % and run at 38 % are in range. [verified walk; run [memory]]
5. **Speed = cadence × step length; cycle = 2 steps.** Every locomotion clip stores `speed`, `period`, `cycle`, `step`, `cadence` (the forge already does this — keep it). [verified definitions]
6. **No foot sliding, in-place clips:** a planted foot moves backwards in clip space at exactly the clip's authored speed for the whole stance phase. At runtime, playback rate = game speed ÷ authored speed. Keep that ratio near 1; outside a band (we use 0.8–1.25, our choice) blend to the next clip (walk ↔ sneak ↔ run) instead of stretching. Production games also use stride warping (scale stride length instead of rate) and foot-phase matching when switching clips. [verified technique; band is ours]
7. **Phase-match transitions:** all cyclic gait clips start on left-foot contact at frame 0 so a cross-fade between walk/sneak/run at the same normalised time keeps feet in phase (Gears of War 4 talk matches foot phase on transitions). [verified idea; frame-0 rule is ours]
8. **Loops close exactly:** last keyframe equals first, and glTF holds the last value after the end, so store frames 0..N with N ≡ 0 (i.e. the cycle is N/fps seconds and the frame N pose equals frame 0). A mismatched last frame is the most common Mixamo loop complaint. [verified complaint; glTF clamp rule verified]
9. **Root motion mode is data, not baked in:** ship in-place clips plus `rootMotion.speed` (current approach). If root-motion clips are added later, the root bone carries XZ translation and Y rotation only; hips keep the bob. That matches Unity (root = body projected on ground plane; Bake Into Pose Y for most clips) and Unreal (root bone animated, locked at extraction). [verified]
10. **Foot IK is a runtime layer, not authored:** use analytic two-bone IK (law of cosines) per leg with the knee bend plane from a forward reference vector; clamp target distance to `[eps, upper+lower−eps]` so the knee never fully straightens (avoids popping and NaNs). Clips should therefore keep knees very slightly bent (2–5°, our choice) at full extension. [verified method]
11. **Crouch:** lower the hips about 40 % of standing hip height (vendor figure), torso pitched forward, knees out; crouch-walk speed slowest tier. [verified as vendor/indicative]
12. **Sneak is slower than walk, not a walk with bent knees:** vendor guidance puts stealth walk at 30–50 % of walk speed. The forge's sneak (0.94 m/s) is 83 % of its walk (1.125 m/s) — flag to the clips agent. [verified as vendor/indicative]
13. **Arm swing opposes legs** (left arm forward with right leg), largest in run, small and held close in sneak, near zero in crouch. [memory, standard animation practice]

## Numbers

| Quantity | Value | Source |
|---|---|---|
| Natural walk speed | 1.30–1.46 m/s | PMC8217618 table |
| Walk cadence | ≈ 100–120 steps/min (118 spm → step 0.67 m, stride 1.35 m) | PMC1866234 table |
| Walk cycle at 30 fps | 30–36 frames (1.0–1.2 s per 2 steps) | [derived] from cadence |
| Walk stance / swing | ≈ 60 % / 40 % of cycle | AAPM&R normal gait |
| Vertical COM excursion, walk | ≈ 5 cm peak-to-peak | Lin et al. 2014; OUHSC gait page |
| Mediolateral COM excursion | ≈ 5 cm peak-to-peak | Lin et al. 2014 |
| Jog / run cadence | 150–165 easy jog; 160–180 moderate; 170–190 fast | Nike running guide |
| Run cycle at 30 fps | ≈ 20–24 frames (cadence 150–180) | [derived] |
| Sneak speed | 30–50 % of walk | mocaponline (vendor) |
| Crouch height reduction | ≈ 40 % | mocaponline (vendor) |
| Cover idle → peek transition | ≤ 4–6 frames at 30 fps | mocaponline (vendor) |
| Williams step timing | step "on 12s" (12 frames/step at 24 fps) cited by one course; another quotes 8-frame steps; book not checked | Monmouth / blog [unverified] |
| Mixamo default fps | 30 | lecture2-3d3 |

### Forge clips vs references (as of 2026-12-17)

| Clip | Speed | Cadence | Stance | Verdict |
|---|---|---|---|---|
| walk | 1.125 m/s | 120 | 58 % | cadence fine; slower than real walk (game-scaled, fine if map scale matches) |
| sneak | 0.94 m/s | 100 | 58 % | too fast vs 30–50 % guidance; suggest 0.45–0.55 m/s at 70–80 spm |
| run | 1.375 m/s | 150 | 38 % | very slow for a run (real jog ≥ 2.5 m/s [memory]); OK only if game speeds demand it |
| crouch_walk | 0.31 m/s | 75 | 70 % | consistent with slowest tier |

## CC0 animation sets (for clip lists, not assets)

- **Quaternius Universal Animation Library** (CC0): 120+ clips on one humanoid rig; locomotion in 8 directions, jog, sprint, push, crawl, swim, sit, deaths, combat, emotes; shipped both with full root motion and with root motion disabled. Library 2 (Jan 2026): 130+ clips incl. parkour. Clip names and lengths were not listed on the pages read. [verified]
- **KayKit Character Animations** (CC0): split per rig (Rig_Medium, Rig_Large); movement category lists walking, running, jumping, crawling, sneaking, dodging, crouching; naming style `Name_A/_B/_C`. Exact clip names not listed on pages read. [verified]
- Takeaway: both ship in-place + root-motion variants and variant suffixes; adopt `walk`, `walk_B` style variants rather than new names.

## Sources

- https://courses.cs.washington.edu/courses/cse490j/09wi/490j_assignment4/index.html : contact/down/passing/up, 8 poses per cycle.
- https://animation.monmouth.edu/instruct/?p=351 : 12-frame step layout (contacts 1, 13, 25).
- https://pmc.ncbi.nlm.nih.gov/articles/PMC8217618/table/T3 : speed 1.30–1.46 m/s, stance/swing times.
- https://pmc.ncbi.nlm.nih.gov/articles/PMC1866234/table/T1 : 118 spm, stride 1.35 m, step 0.67 m.
- https://now.aapmr.org/biomechanics-normal-gait/ : 60/40 stance/swing.
- https://www.doi.org/10.1016/j.jbiomech.2014.02.002 (Lin, Gfoehler, Pandy 2014) and https://ouhsc.edu/bserdac/dthompso/web/gait/knmatics/gait.htm : ≈ 5 cm COM excursion; pelvic rotation contributes little.
- https://www.nike.com/a/what-is-cadence-running : running cadence bands.
- https://history.siggraph.org/wp-content/uploads/2022/09/2017-Talks-Bollo_High-Performance-Animation-in-Gears-of-War-4.pdf : foot-phase matching between transitions.
- https://history.siggraph.org/wp-content/uploads/2022/06/2021-Talks-Heuvel_The-Right-Foot-in-the-Wrong-Place.pdf : stride scaling to slow without sliding.
- https://theorangeduck.com/page/simple-two-joint : analytic two-joint IK, clamp, bend axis.
- https://docs.unity.com/en-us/engine/current/manual/animation-section/animation-mecanim/avatar-creationand-setup/root-motion : root vs body transform, Bake Into Pose, Feet-based Y.
- https://mocaponline.com/blogs/mocap-news/stealth-game-animation-design : sneak speed %, crouch 40 %, peek transition frames (vendor blog, indicative).
- https://quaternius.com/packs/universalanimationlibrary.html , https://kaylousberg.itch.io/kaykit-character-animations : CC0 set contents.
- https://lecture2-3d3.pages.dev/en/docs/blender/mixamo-loop-animation/ : Mixamo 30 fps default.
