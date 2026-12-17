# Animation and character critique, round 4 (final)

Critic: animation and character critic (blunt). Date: 2026-12-17.
Scope: `clips/` (19), `clips-imported/` (49 in the library), `out/anim/humanoid-v2*.glb`, the three role bodies, `targets/ghost-ledger-characters.json` (`locomotion`), `engine/scene-cli.mjs` (patrol scheduler), `validate/scene-motion.mjs`, the three built scenes (`records-vault-night`, `records-vault-full`, `c1-l2-full`) and `kits/*/humanoid-v2.*`.

**Owner scope decision (received during this round):** keep animation simple. That means walk, run, sneak, crouch, idle, turns, a simple hide enter and exit, a simple peek, a simple drag and short reactions. There are no paired takedowns and no synced choreography. A takedown is a single-character strike plus the victim's fall, or a cut. Sections 5 and 7 use this scope.

Evidence in `critique/shots-anim4/`:

| File | What it shows |
|---|---|
| `faces-4views.png` | The three heads front, three-quarter, profile and from the game's 35° elevation. |
| `bodies-front-side.png` | Full bodies, front and side, orthographic-like (for heads tall). |
| `role-clips-{guard,civilian,player}.png` | Each role in every clip it plays, base and imported, at about 100 px on the iso angle, 1.5×, two phases. |
| `turns-8phases.png` | turn_90_R and turn_180 at 8 phases, close. |
| `deform-close.png` | Shoulders, elbows and hips in extreme poses (run pump, crouch, pistol aim, kneel, sit, drag, sneak_fast). |
| `night-guard-175turn.png` | records-vault-night t = 0.4-2.4 s: the 175° left turn at the post, done without a clip. |
| `full-sable-stop.png`, `c1l2-pike-stop.png` | Stops in the full scenes, frame by frame (silhouette mode, behind walls). |
| `c1l2-pike-seam.png` | The c1-l2-full loop seam: guard_pike crosses the archive room in 0.3 s. |
| `full-gamecam.png` | records-vault-full through its game camera at 3 times. |
| `scene-events.mjs` | My FK pass over any scene, on the forge's `sceneMotion`. It lists every 0.1 s window with planted-foot slide over 0.3 m/s or yaw over 125°/s, plus skate totals and the loop seam. |
| `shots.mjs` | The one-Chromium shot script. |

I used one headless Chromium twice (characters, then scenes). Both runs were closed, and nothing else was running at the time. I did not use Blender. I made 3 web reads.

## 1. Verdict: 7 / 10 (round 1: 5, round 2: 6, round 3: 6.5)

**Clips: about 8. Characters: about 6. Guards in full levels: about 6.5.**

What got better is real:
- **The turntable spin is gone** at most posts. Turns over 45° play stepping turn clips, and the head leads by 24.5° on 90° turns and 40° on 180° turns, the right "eyes, head, body, feet" order.
- **Starts are clean.** The start matches the idle's foot phase, and the worst start slide is 0.46 m/s, down from 2.46.
- **Corners are filleted.** Their slide (0.3-0.7 m/s) is the same as the heel-and-toe roll on a straight leg.
- **The cone, beam and torch follow the head.**
- **Finger poses reach the scene.** The guard's right index is curled 55° in the baked scene.
- **Rig v2 meets every bone Godot's humanoid profile requires.**
- Role reads (cap and yoke, lavender and strap, green hood) hold in **every one of the 36 role/clip cells** at game zoom, lying poses included.

What still keeps this from 8:
1. **c1-l2-full has a teleport at the loop seam.** guard_pike slides **7.5 m in 0.3 s** (peak 40 m/s) and spins 90° at the same time. He crosses the archive room through two shelving rows (`c1l2-pike-seam.png`). This is the "loop seam" the owner was told about, and it is far worse than a seam: the scene fades a shorter patrol loop toward its own frame 0 over 0.3 s.
2. **Stops still skate.** The trailing foot slides forward to meet the lead foot while it is still planted (`full-sable-stop.png`). In the 0.1 s windows the slide reaches 1.35 m/s in night, 1.52 (sable) and **1.87** (teague) in records-vault-full, and **2.26** (pike) in c1-l2-full. Both full scenes fail the forge's own `scene.test` motion test (2 of 30 fail).
3. **Left turns over 135° have no clip.** `turn_180` measures as -180 (the `angle()` wrap), so the scheduler only finds it for right turns. The flagship scene opens with a 175° **left** turn as a 2.2 s turntable: both feet glued, 0.36 m/s slide for 1 s (`night-guard-175turn.png`). That is round 3's N3-1 again, in the first second of the demo.
4. **The faces have a beak.** The Taubin-softened lower face merges nose and lips into one forward wedge with no mouth. In profile and three-quarter view it reads as a bird or a plague mask (`faces-4views.png`). Button eyes on a sculpted adult muzzle is the worst of both styles.
5. **"Chunky" is about 5.2-5.5 heads tall** (`bodies-front-side.png`). KayKit-style is about 3. It reads as a big-headed adult with long thin legs. That trade was deliberate (leg length keeps every clip in the speed band) and defensible, but the owner should know it is not KayKit proportions.
6. **The scenes still don't play the game's gaits.** Every patrol is `walk_cautious` at 1.0 m/s (rate 1.066). The game's patrol walk is `guard.walk`, 1.875 m/s on `walk_guard`, and its cautious gait is 0.9375 m/s. The full-level scenes show guards at investigate pace all the time. Round 3's N3-12 is half done: turn rates and eases come from the manifest, the speed and the gait do not.

## 2. Re-verification of round 3

| # | Item | Status | Evidence |
|---|---|---|---|
| N3-1 | Turntable pivots | **Mostly fixed.** 90° turns (both sides) and right 180° turns step. **Open: left 135-180° turns** are a turntable (night t = 0.4-2.6, 175°, 0.36 m/s foot slide). Turns of 90-135° play `turn_90_*` and key the remaining 45° over the clip, which drags the planted foot at 0.35-0.40 m/s (records-vault-full t = 29.0-29.4). Turns under 45° turn the root at ≤ 120°/s, which is acceptable. | `scene-events.mjs`; `night-guard-175turn.png`; `scene-cli.mjs:1155` (sign filter) and `:196` (`angle()` maps +180 to -180). |
| N3-2 | Starts, stops, corners | **Starts fixed** (peak 0.46 m/s, was 2.46). **Corners fixed** (0.3-0.7 m/s, the same as heel-and-toe roll on a straight leg: 0.35-0.42 m/s at a steady 1.0 m/s). **Stops open:** 1.35 / 1.52 / 1.87 / 2.26 m/s. The idle is blended in by `smooth(speed / v)` while the walk clock is still advancing, so the trailing planted foot is pulled to the idle's stance. **New: loop seams** (N4-1). | `full-sable-stop.png` t = 12.4-12.7: the right foot stays at y 0.08-0.09 m and moves 0.32 m in z. |
| N3-3 | Hands never leave the viewer | **Fixed**, as finger bone keys. The night scene has finger rotation channels; the right index proximal is at 55° flex (q z 0.46). It reaches every engine with no weights channel. | glb channel scan. |
| N3-4 | Scene drops role signatures | **Fixed for overlays:** every guard plays torch and belt, and every civilian plays the strap. **The bag is half fixed:** the satchel test covers the base clips the civilian plays, but not the imported sit set. In `imp_sit_chair_idle` the left hand and forearm rest inside the bag lid. | `deform-close.png` "civ sit idle". |
| N3-5 | Head, cone and torch disagree | **Fixed.** The gaze node bakes the head yaw (gap 0.00°). Head lead reaches 58.9° in look_around, and the cone and beam follow it. | `validate/scene-motion.mjs`. |
| N3-6 | No clip for what characters do | **Open.** The archivist still stands in idle for the whole loop. guard_lowell "at his desk post" stands too, and the van driver stands. The player crouch is still passive (arm hanging to the floor, head forward); no `crouch_alert`. The sit set is imported and unused. | `scenes.json` character clip lists; `role-clips-player.png` crouch_idle. |
| N3-7 | Player walk vs run | **Half.** Best-phase IoU 0.82 → 0.74 at 55 px; the test gates at ≤ 0.76 (pass). The real fix is the game walk speed, still an open owner question (section 6). | `silhouette.test.mjs` passes. |
| N3-8 | sneak_fast deep-knee shuffle | **Half.** The contact knee is 54.5° (was 59°), and the range is 54.5-96.8°: it is still never extended. At 2.34 m/s it reads as a crouch-run, which may be what the owner wants. Low priority. | `pose-metrics`. |
| N3-9 | Faces: one face, side-eye | **The side-eye is fixed.** There are still one face and one skin tone for all three. **New: the beak** (N4-4). | `faces-4views.png`. |
| N3-10 | Cloth leftovers | **Mostly passable at game zoom.** No candy-wrapping at the shoulders in run pump, pistol aim or kneel. The crouch-back hoodie is flat. The bag is still rigid. I did not re-measure the cuffs; no fix was listed. | `deform-close.png`. |
| N3-11 | Viewer hard cut | **Fixed** (0.25 s phase-kept cross-fade). The scene uses a distance-matched walk clock. | `viewer/character-player.js`. |
| N3-12 | Scene ignores targets | **Half.** Turn cap, eases, fillets and contacts come from the manifest. Patrol speed and gait still come from the spec (`walk_cautious`, 1.0 m/s, rate 1.066 everywhere). | `scenes.json` rate column. |
| N3-13 | Engine kits | **Godot: fixed on paper.** Every bone `SkeletonProfileHumanoid` marks required is mapped: Hips, Spine, Head, both Shoulder/UpperArm/LowerArm/Hand, and both UpperLeg/LowerLeg/Foot. Chest, Neck, fingers and toes are optional. Not run in Godot. **Unity:** the thumb shift (Metacarpal → Thumb Proximal) matches `HumanBodyBones`, which has no metacarpal. The `.ht` layout is unverified. **Unreal:** there is still no IK solver; the file is marked UNVERIFIED. | Godot `skeleton_profile.cpp` (master); Unity HumanBodyBones docs. |
| NI3-1 | Locomotion scheduler | **Done** (runs, fillets, eases, contact-phase starts, turn clips by angle). It lives only in the baker, so see NI4-1. | |
| NI3-2 | Turn set | **Done except a left 180 and crouch turns.** | |
| NI3-3 | Gaze socket | **Done.** | |
| NI3-4 | Hands in engines | **Done, as bone keys** (better than my weights proposal). | |
| NI3-5 | Scene motion tests | **Done**, and they catch the full-scene failures. The 1.5 m/s slide bound is loose, and the test reports a seam teleport as "slide 43.67". Give the seam its own named check. | `scene.test` 28/30. |
| NI3-6 | Phase-matched fades | **Done** (viewer; scene distance-matched). | |
| NI3-7 | Role idles in scenes | **Data done, scenes not:** nobody sits, types or radios. | |
| NI3-8 | Rig v2 | **Done.** 40 bones; legs identical to v1; all 55 jobs re-run. | |

## 3. Findings

| # | Finding | Evidence | Fix | Severity | Size |
|---|---|---|---|---|---|
| N4-1 | **The loop seam teleports.** When a character's patrol loop is shorter than the scene loop, the baker fades its pose toward `pose(t - duration)` over the last 0.3 s. That is a lerp between two places in the patrol. guard_pike slides 7.5 m through shelving in 0.3 s (40 m/s, 423°/s). guard_teague pops 207°/s at the records-vault-full seam. | `c1l2-pike-seam.png`; `scene-events.mjs out/scenes/c1-l2-full.glb guard_pike` t = 83.4-83.7; `scene-cli.mjs:903-907`. | Make every character's schedule end exactly at the scene duration: stretch the last pause of each shorter patrol by (scene − own loop), so the loop closes in an idle. If the gap is long, add a look_around. Add a named test: root displacement across the seam ≤ walk speed × 1 frame. | high | S |
| N4-2 | **Stops skate 1.35-2.26 m/s**, and both full scenes fail the forge's own test. The trailing planted foot is pulled into the idle stance while it is still on the floor. | `full-sable-stop.png`, `c1l2-pike-stop.png`; scene.test 2 fails. | Pick the cheapest that holds. (a) **Stop clips** `walk_stop_L/R` (0.5 s): the last step brings the trailing foot up *in the air*, then plants it. Choose the side by the contact phase the run ends on (the clock already knows). (b) **Foot lock in the bake:** while an ankle is below contact height, hold its world XZ and solve the leg with the two-bone IK the forge already has. Release it when the clip lifts the foot. (b) also fixes N4-3's keyed remainders and is what the game runtime will need anyway. | high | S-M |
| N4-3 | **Turn gaps.** There is no left 180 (the `angle()` wrap makes `turn_180` match only negative turns). 90-135° turns play a 90° clip plus 45° of keyed yaw under planted feet. | `night-guard-175turn.png`; `scene-cli.mjs:196,1155`. | Author `turn_180_R` by mirroring (`turn_180` is +180 by construction), store `turn` from the authored rootMotion rather than the wrapped measure, and add `turn_135_L/R`. Rule: the remaining keyed yaw ≤ 20°, or foot lock (N4-2b). | medium | S |
| N4-4 | **The faces have a beak and no mouth.** Smoothing merged nose and lips into one wedge that juts about 3-4 cm past the cheeks. Button eyes on a sculpted adult muzzle. At 55-100 px it is invisible; in any close-up, menu portrait or 3D dialogue camera it is the first thing seen. | `faces-4views.png` profile and 3/4 columns. | Flatten the face below the eyes: scale the head's forward axis by about 0.55 for vertices under the eye line and in front of the cheek plane, then re-smooth. Add a small round nose nub (a 12-16-sided sphere, 2.5 cm) and an optional 1-pixel-wide dark mouth line as a decal or a thin dark strip. KayKit and Quaternius chibi faces are nearly flat with a nub or no nose. A face-profile test: no front vertex below the eyes more than 1.5 cm in front of the eye plane. | medium | S |
| N4-5 | **"Chunky" is a big-headed adult**: 5.2-5.5 heads tall, long thin legs, mitten-sized hands. Next to the chunky props (art round 3), the bodies look lankier than the world. | `bodies-front-side.png`; `_characters.png`. | Without touching leg length: thicken the thighs and calves by 1.2-1.3 (bulk via `slim`), shorten the neck about 3 cm, give the boots a 1.15 sole and toe-box scale, square the torso by 1.1 in X. Target about 4.5 heads read through mass, not head size. If the owner wants real KayKit 3-head proportions, that is shorter legs plus every clip re-retargeted and re-gated at the new leg length: about a day of reruns, but it changes stride and step-sound timing. Owner question 2. | medium | S (mass) / M (true chunky) |
| N4-6 | **Scenes play the wrong gait** (N3-12 rest). Patrols are `walk_cautious` at 1.0 m/s (rate 1.066). The game's patrol is `guard.walk`, 1.875 m/s, with a 0.9 m corner radius. Nobody has seen that gait round a 1 m corridor corner in 3D yet, and with the 0.12 m blocker padding the fillet may not fit. | `scenes.json` rate 1.066 on every guard; targets `guard.walk.cornerRadius 0.9`. | The patrol names a gait (`"gait": "guard.walk"` or `guard.cautious`), and the baker reads speed, clip, overlays and corner radius from targets. Then build records-vault-full with `guard.walk` and watch the corridor corners. If the fillet clips the blockers, the scheduler must slow into the corner (speed = r × cap) instead of failing the build. | medium | S |
| N4-7 | **Imported clips break the role read up close.** dead_b lifts a leg about 40° off the floor (a KayKit lying pose on our longer legs). read_document mimes with no paper. imp_sit_chair_idle puts the left hand into the bag. kneel_check drops the torch to the floor line. | `role-clips-civilian.png` dead_b, read_document; `deform-close.png` sit and kneel. | Add a lying-pose gate: every bone below the hips within 0.25 m of the floor in `dead_*`, `lie_*` and the end of `knocked_down`. Give `read_document` a `prop` socket (the forge already has `document.basic`). Run the satchel test over every imported clip a civilian may play. Torch overlay rule: kneel and sit clips use a torch-down variant. | low | S |
| N4-8 | **The motion test is loose and blind to the seam.** The 1.5 m/s bound passes a visible stop shuffle, and a 40 m/s teleport is reported as "slide 43.67". | `validate/scene-motion.mjs`. | Bounds: stop slide ≤ 0.5 m/s once N4-2 lands. A separate seam check (N4-1). Total planted skate per metre walked, ≤ 0.1 m/m: today night 4.1 m / 14.2 m (0.29, mostly roll noise from the ankle-height plant rule). Measure the plant at the ball of the foot, or add toe bones (v2 has none). | low | S |
| N4-9 | **Nobody in the levels does anything but stand or patrol** (N3-6 rest). The archivist, the desk guard Lowell and the van driver stand in idle. The player crouch hangs an arm to the floor. | `scenes.json`; `role-clips-player.png`. | The scene may use the imported library: Lowell `imp_sit_chair_idle`, the archivist sit plus a typing additive, the driver `imp_talk_radio` as a phone. A `crouch_alert` player idle (one hand on the knee, head 30° toward the nearest guard). | low | S |

## 4. Improvements

| # | What | Inspired by | Fit | Effort | Impact |
|---|---|---|---|---|---|
| NI4-1 | **Extract the scheduler as a runtime module.** The game will not play baked scenes; it drives clips live in Three r187. The rules that now live only inside `scene-cli.mjs` (fillets, eases, contact-phase starts, distance-matched clock, turn-clip choice, foot lock) should be one engine-free JS module, `runtime/locomotion.mjs`, that both the baker and the game call. Otherwise the game re-invents them and reintroduces the round-3 skating. | Epic's Lyra/Paragon split between animation data and a locomotion layer (distance matching, orientation warping); Clavet, "Motion Matching", GDC 2016. | Pure JS; the game is TS/Three. | M | high |
| NI4-2 | **Foot lock as a post-pass** (N4-2b), shared by the baker and the runtime. | Two-bone IK the forge already uses in `make-clips.mjs`. | | S | high |
| NI4-3 | **Mirror tool:** generate any `_L` clip from its `_R` (and back) across the VRM name pairs, with `turn` and `rootMotion` negated. Halves the authoring count for turns, peeks and hide entries. | Standard mirror-pose tools in every DCC. | `tools/make-clips.mjs`. | S | medium |
| NI4-4 | **Simple-clip authoring format:** a clip is 3-6 key poses (bone Euler offsets from an existing clip's frame) plus foot and hand IK targets and per-key ease. The forge builds, tests (foot slide, hand-to-socket reach, satchel and body shells) and exports it like any other clip. This is how the whole simple stealth set (section 5) gets made. | The forge's own procedural clips (turns, look_around); Williams' key-pose-first method. | | S | high |
| NI4-5 | **A face nub and mouth slot,** so an expression swap (a neutral line, an "o" for startled) is a texture or vertex-colour change, not a sculpt. | KayKit and Quaternius chibi faces. | Palette slot. | S | low |

## 5. Readiness for the 3D move

**Yes, start now with the locomotion core in Three. Fix the three "must fix first" items in the first week, while the game's 3D view is being wired up.** The clip library and the locomotion contract are solid. Everything still open is either a baker bug that only the demo scenes show (N4-1) or a rule the game runtime needs anyway (N4-2, N4-3).

### Coverage (`migration/asset-inventory.md` section 2, read only)

| Scope | Need | Direct now | % |
|---|---|---|---|
| Full inventory (83 clips, incl. 8 paired takedown sets) | 83 | **about 33** (round 3: 27). New: turn L, turn R, turn 180, dead poses, pistol aim and fire (also used as the dart gun) | **about 40%** |
| **Owner's simple scope** (paired takedowns collapsed to one strike plus a fall; 4 fidgets to 1; vehicle and hoover cut to a fade) | **about 63** | **about 37** | **about 59%** |

What is in the simple scope and covered: the shared locomotion (6/6); sneak, crouch idle and walk, drag, use at waist, pick up from floor and desk, door open, throw, aim, fire, lockpick (12); victim fall, KO loop, dead pose, wake up (4); look-around, startle, radio, search walk, kneel check, post stand, sit, torch, stagger (hit_a), yank (use_item), vending (use_item) (11); sit down and up, panic run (jog), back off (`walk_backwards`) (4).

### Must fix first (before the 3D move ships characters to the owner)

1. **Foot lock or stop clips** (N4-2). The game runtime needs this anyway; the full scenes then pass their test.
2. **Loop seam** (N4-1). Baker only, and an S fix, but it is the most visible bug in the demo.
3. **Left 180 and 135 turns** (N4-3) by mirroring.
4. **Scenes and runtime read gaits from targets** (N4-6), plus one check of `guard.walk` round a 1 m corridor corner.
5. **The face beak** (N4-4). It is cheap, and any close camera will show it.

### Can wait

Chunky mass (N4-5, owner call), imported-clip polish (N4-7), test tightening (N4-8), role idles in scenes (N4-9), sneak_fast knee, per-role faces, bag lag, a Unity or Unreal editor run (the target is Three; Godot only if the engine changes).

### The simple stealth clips: what to author, and how in the forge

All of these are authored as key poses with IK (NI4-4), mirrored where they have sides (NI4-3), and gated by the same tests. Estimates are forge-agent effort per clip, including tests.

| Clip | Simple version | How |
|---|---|---|
| stand → crouch, crouch → stand | 0.35 s, hips drop 40%, one knee forward | Keys: the frame 0 of idle and of crouch_idle, eased (ease-in-out with a 2-frame settle). Foot IK pins both feet. The reverse is a second clip with its own ease, not a reversed one. 0.25 d for the pair. |
| crouch turn L/R 90 | 2 shuffle steps | Copy turn_90's foot timing onto the crouch hip height (the turn's root yaw curve plus crouch_idle's spine and leg pose, with foot IK to the turn's foot targets). Mirror for R. 0.25 d. |
| peek (in, hold, out) | One lean clip: 0.3 s lean out, a hold loop, then the same keys backwards with a different ease | Spine and chest roll 20-25° toward the side, head counter-rolled to level, feet pinned. Standing and crouched variants, mirrored. The game picks the side. 0.5 d for 4 clips. |
| hide enter, exit (locker or container) | 0.6 s step in, turn 180, duck; the exit is a step out | The turn_180 foot pattern plus a forward root delta to the container's `socket_hide` (props already have sockets); a 2-frame fade or door close covers the inside. 0.5 d. |
| body pick up, drop, stow | Kneel (kneel_check frame) → grab under the arms → stand into `drag_body`. Drop = the reverse. Stow = the hide-enter arm motion | Hand IK to the victim's `socket_drag` (chest), and the victim's root parented to the player's drag socket while dragged. No synced choreography: the victim plays one pose loop. 0.5 d. |
| dragged pose loop (victim) | Lying, arms up over the head, heels dragging | lie_idle with arms keyed overhead, no leg motion; the root follows the dragger. 0.25 d. |
| takedown (strike) | One-character 0.6 s strike from behind: a half step, an arm chop or a shove to the neck | Keys: a wind-up at 0.15 s and the hit at 0.3 s (an impact event in `extras`), then recover. The victim plays `knocked_down` from the hit event; the game places it 0.7 m ahead. No pairing, no sync beyond the event time. A "kill" variant is the same clip with `death_a` on the victim, or a cut. 0.25 d. |
| caught | Hands up and a flinch, 0.8 s | Arms to shoulder height, palms out, head down 10°, then hold. 0.25 d. |
| listen | Idle plus a head tilt of 15° and a slow lean | An additive head and chest layer over idle (the gaze socket follows). 0.1 d. |
| use high | Reach to 1.6-1.8 m | `interact` with hand IK to the target socket height. 0.25 d. |
| door close | A pull back | `door_open_push` mirrored in time, with the hand IK target on the handle. 0.25 d. |
| point and shout | 1 s arm point, chest turned | Keys over idle; the gaze leads the point. 0.25 d. |
| cower | Crouch with arms over the head | crouch_idle plus arm keys. 0.1 d. |
| seated typing, phone | Sit idle plus a hands additive | Finger keys (already in the rig) over `imp_sit_chair_idle`; the phone is `talk_radio` with a phone socket. 0.25 d. |

That is about 20 clips and roughly 4-5 agent-days, including tests. **Run, crouch and drag already exist; hide, peek and the body moves are small key-pose clips.** They won't take forever.

## 6. Owner questions, with recommendations

1. **Game walk speed (2.81 m/s is a jog).** Can the player walk drop to about 2.0 m/s? **Recommendation:** yes if the level timings allow. Walk and run then become different gaits, the walk plays a true walk clip, and the IoU target (≤ 0.6) becomes reachable. If not, accept a jog-walk; the run's lean and arm pump already separate them by speed and shape at about 0.74 IoU.
2. **Chunky: mass or true KayKit proportions?** **Recommendation:** mass only (thicker legs, boots, torso; shorter neck), which is about a 4.5-head read for an S fix with no clip changes. True 3-head bodies mean shorter legs and a re-run of every retarget, and the stride changes.
3. **Takedown in 3D: strike plus fall, or a cut?** **Recommendation:** the strike plus fall (one 0.6 s clip plus the existing `knocked_down`). It shows cause and effect at iso zoom, and a cut hides the guard's fall, which other guards need to "see".
4. **May scenes use the imported library (sit, radio)?** Asked in round 3 and still unused. **Recommendation:** yes. It is what makes a level look inhabited.

## 7. Top 5

1. **Fix the c1-l2 seam teleport** (N4-1): end every patrol schedule on the scene duration with a stretched pause, plus a named seam test.
2. **Stop the stop-shuffle** with foot lock (N4-2, NI4-2), shared by the baker and the game runtime. Both full scenes then pass.
3. **Extract the locomotion scheduler as a runtime module** (NI4-1) so the 3D game inherits it instead of re-inventing it.
4. **Finish the turn set and gaits:** a mirrored left 180 and 135° turns (N4-3), and patrols that name a game gait from targets (N4-6).
5. **Author the simple stealth set** (section 5, about 20 key-pose clips, 4-5 agent-days), and flatten the face beak (N4-4) before anyone sees a close-up.

## Sources

- Godot `SkeletonProfileHumanoid`: required bones Hips, Spine, Head, both Shoulder/UpperArm/LowerArm/Hand, UpperLeg/LowerLeg/Foot; Chest, Neck, fingers and toes are optional. https://raw.githubusercontent.com/godotengine/godot/master/scene/resources/skeleton_profile.cpp
- Unity `HumanBodyBones` (thumb Proximal/Intermediate/Distal, no metacarpal): https://docs.unity.com/en-us/engine/current/script-reference/unityengine/humanbodybones
- From round 3, still applicable: Epic IKRigController Python API; Bollo, "Inertialization", GDC 2018; Clavet, "Motion Matching", GDC 2016; Williams, *The Animator's Survival Kit* (key poses first, the head leads the turn; from memory).
