# Detection meter (v2, C09)

Owner rule: detection is never instant. Every observer that can see the player has its own meter. It fills while the player is in its vision, at a speed set by how exposed the player is, and drains when the player is out of sight. Full meter = spotted (the 3rd pip in SCORING.md).

Numbers live in `detection.json`; `node validate-detection.mjs` checks the data and recomputes every worked example with the reference integer formula below (`--print` shows each factor). All numbers are tunable; the engine reads them, never hard-codes them.

## Units (integer only, 20 Hz)

- Meter: 0..1,000,000 per observer (`meterMax`). Display 0..100% is `meter / 10000`. A million keeps truncation error under 0.5% even for the slowest fills.
- Factors: permille, 1000 = x1.0. Light: permille 0..1000. Distances: units (256 per tile). Speed: units per tick. Angles: cosine permille, computed from `DIR_X/DIR_Y` (scale 1024) and a dot product, so no trig.
- Fill per tick: `baseFill` of the observer kind, multiplied by each factor in this fixed order, truncating after each step: light, distance, angle, motion, cover, disguise, vigilance, awareness, difficulty. Then capped at `meterMax / minTicksToSpot` (83333 per tick: 12 ticks = 0.6 s), so even the worst case is never instant. This is the fastest a meter can fill to spotted; it is not the reaction beat. After a spot, the guard's reaction beat (npc `reaction.beatTicks`, 8 ticks = 0.4 s) freezes him facing you before any chase or catch.
- Every engine must use the same order and truncation (`trunc(rate * f / 1000)`), or replays drift.

## In sight (a yes/no gate before any fill)

All three must hold, checked every tick:

1. **Range.** `d <= reach`, where `reach = range * (300 + 700 * light / 1000) / 1000` (the owner's light rule; full dark = 30% range).
2. **Cone.** `cos >= cosHalf`, where `cos = dot(facing, toPlayer) * 1000 / (1024 * d)`.
3. **Line of sight.** Three rays from the observer's eye: to the player's centre and to both shoulders (the player radius, perpendicular to the sight line). Walls, closed doors and tall props (partitions, shelves, racks, cabinets) block a ray for every observer. Low props (desks, tables, chairs, sofas, crates) block a ray only when a **ground** observer looks at a **crouched** player (see Stance and vantage). Zero rays clear = not in sight.

Out of sight = no fill, and the drain rules apply.

## Exposure factors

| Factor | Rule | Default |
|---|---|---|
| Light | `lerp(250, 1000, light)` on the continuous value at the player's centre. Bands (DARK < 150, DIM < 400, LIT) are only for the HUD. Screens and LEDs never count | dark corner 0.25..0.36, lit 1.0 |
| Distance | The larger of two curves. Close (owner, 2026-12-16: the closer, the much faster): by absolute distance, contact 4.0, 1 tile 3.0, 2 tiles 1.5, gone by 3 tiles. Range: by `d / reach`, 1.0 up to 30% of reach, falling linearly to 0.25 at the edge of reach. Touching an alerted guard is a catch on its own (Caught rule) | 1.5 tiles 2.25, far edge 0.25 |
| Angle | Centrality `c = (cos - cosHalf) / (1000 - cosHalf)`, then `lerp(angleEdge, 1000, c)`. Peripheral vision is slower | guard edge 0.4, camera 0.7 |
| Motion | Table by speed (`motion.bySpeed`): still and crouch (0..10 u/t) 0.255, sneak (18) 0.42, walk (22) 0.703, run (44) 1.6, linear between, so analog tilt is smooth. Speed set B (2026-12-17) slowed sneak 30 to 18 and walk 36 to 22; their values were scaled by the same ratio so fill per tile travelled, and every crossing result, stays as tuned. Fill **per tile travelled** at crouch and sneak is at most 85% of walk's (`stance.slowPerTileMax`, checked by the validator, which also refuses anything above 100%): slow gaits are only a little safer than walking per tile, never worse. Freezing is risky (owner, 2026-12-16): still in a lit cone 3 tiles from a guard is spotted in 3 s | camera: 0.15 up to 10, sneak 0.39, walk 0.611, run 1.5 (scaled the same way) |
| Cover | By clear rays: 1 = 0.45, 2 = 0.75, 3 = 1.0. Low prop (desk, sofa, table, crate) on the centre ray within 1.5 tiles of the player: x0.7, only when not running and only for ground observers. Cameras and drones look down: no low-prop cover | |
| Disguise | No disguise: 1.0. Valid outfit and no suspicious act: 0 beyond the check distance, `near` inside it (lowered with the close-range ramp so a disguised pass still takes about 2 s). A suspicious act (running, restricted zone for that outfit, dragging a body, using a gadget, a seen take-down) ignores the disguise | guard 0.13 within 2 tiles; captain 0.3 within 4 tiles; camera, drone, civilian: 0 |
| Vigilance | `700 + 6 * vigilance` (trait 0..100, default 50 = 1.0) | 0.7..1.3 |
| Awareness | calm 1.0, wary 1.5 (body found, matches the layer-1 wary rule), searching 2.0 (lost track, or answering a call) | |
| Difficulty | easy 0.75, normal 1.0, hard 1.3 | |

**Low props (owner rule, 2026-12-16):** standing behind one, you are still visible and the fill only slows (x0.7). Crouched behind one, a ground observer's rays through it are blocked, so full cover hides you. Set `cover.lowProp` to 1000 to turn the standing slowdown off.

## Stance and vantage (owner rule, 2026-12-16)

**Gaits** (`stance.*`, critic round 3 G3-5: each gait has a job): crouch 10 u/t (0.8 tiles/s), silent and under low cover; sneak 18 u/t (1.4 tiles/s), upright and quiet enough to stalk into take-down reach; walk 22 u/t (1.7 tiles/s), normal noise; run 44 u/t (3.4 tiles/s), loud. A guard chases at 40 u/t (about 90% of the run, npc `GUARD_SPEC.chaseSpeed`, loop 2 S1), so a fleeing runner opens a gap of about 0.3 tiles/s and can break line of sight; a hurried order still runs at 44.

**Crouch.** A held button (key C, pad left bumper or left stick press). Crouched = slow movement (`stance.crouchSpeed`) and a low profile. Release = stand. Crouched you cannot run: crouch wins over run and over sneak.

**Sneak.** A held button (keys Left Alt or V) or a half-tilted stick on a pad (no pad button): upright, no low profile, `stance.sneakSpeed`. It is the quiet way to close on a walking guard; crouch is the slow, silent one.

**Vantage per observer kind.**

| Vantage | Kinds | Low props | Tall props, walls, closed doors |
|---|---|---|---|
| ground | guard, captain, civilian | block every ray they cross when the player crouches (anywhere between eye and player); standing behind one gives the x0.7 cover | block |
| overhead | camera, drone | never block, never slow (`lowCover` false) | block |

- Crouching in the open hides nothing; it only slows you, and the motion table makes that worth it.
- Partial cover works per ray: crouched at a table's end with one shoulder out leaves 1 ray (0.45) times the low-prop cover (0.7).
- Crouch never makes you easier to see: the x0.7 low-prop cover still applies when crouched, on top of the blocked rays.
- Engine: the target's stance comes from the `stance` component (`{ crouched }`), set by the move action. Data: `observers.<kind>.vantage`, `stance.*`; examples give `crouched` and `lowRays` (how many of the clear rays cross a low prop).

## Observer kinds

| Kind | Vantage | Range | Cone half | Reference fill | Hold, then drain | On full |
|---|---|---|---|---|---|---|
| guard | ground | 6 tiles | 31 deg (cos 853) | 0.6 s | 2 s, then 0.35/s | `spot`, alert, radio call; can catch |
| captain | ground | 6.5 tiles | 34 deg | 0.52 s | 3 s, then 0.25/s | `spot`; questions disguises from 4 tiles; can catch |
| camera | overhead | 7.5 tiles | 23 deg | 0.67 s | 0.5 s, then 0.5/s | `spot` and a camera call (operator, or the alarm if the level wires it); cannot catch |
| drone | overhead | 5 tiles | 40 deg | 0.55 s | 1 s, then 0.4/s | `spot`, hovers and tracks, calls the nearest guards; cannot catch |
| civilian | ground | 5 tiles | 51 deg | 0.9 s | 1.5 s, then 0.5/s | `witness`: flees to the nearest guard or phone and reports; not a spot (SCORING.md), an alarm only if they reach a phone |

Reference fill = time to full for a lit (1.0), near, cone-centre, walking, fully visible, calm, vigilance 50, normal-mode player. A docked or switched-off observer has `active = false` and never fills.

**Faster spotting (owner, 2026-12-16: "takes forever"):** every `baseFill` is doubled and close range ramps steeply (Distance), so walking or running into a cone fills twice as fast as v1. Difficulty stays a multiplier on top (easy 0.75, normal 1.0, hard 1.3), and the 0.6 s floor (`minTicksToSpot`, 12 ticks) still holds, so the worst cases now meet it. Freezing is no longer a safe answer (owner, 2026-12-16, "be riskier"): still and crouch read 0.255, so a frozen player in a lit cone at 3 tiles is spotted in 3 s; hide out of sight or behind cover instead.

**Cameras vs guards:** cameras do not turn toward a noise or a glimpse; at curious their sweep pauses, from suspicious they track you. A uniform lens edge (0.7) and a strong still bonus (0.15) reward freezing in front of a camera; motion reads more on a feed than a still shape. Cameras drain fast and cannot catch. They see disguises as staff (0 fill) unless the outfit is wrong for the zone.

## Stages and pips

| Meter | Stage | Pips | Icon | What the observer does |
|---|---|---|---|---|
| 0 | unaware | 0 | none | routine |
| > 0 | curious | 0 | ? (outline) | stops its route at 10%, turns toward the last seen point (which raises centrality: looking at you speeds the fill), says a short bark. Camera: sweep pauses |
| >= 33.3% | suspicious | 1 | ? (solid) | walks to the last seen point and looks around (`notice`). Camera: tracks the player. Drone: flies to the point. Civilian: stares, backs off |
| >= 66.7% | alerting | 2 | ! (outline) | faces you, walks straight at you, hand on radio. Camera: red blink light. Civilian: starts to flee |
| 100% | spotted | 3 | ! (solid) | `spot` event (or `disguise_blown` if disguised, or `witness` for civilians); alert state, radio call |

Stage ids and thresholds are data. Behaviour per stage belongs to the NPC chapter (C10); this file only fixes the meter, the stage it reports and the events at each threshold (`sight` on first fill, `notice` at suspicious, `spot` at full).

## Drain, memory and lost track

- **Hold.** When sight is lost, the meter holds for `holdTicks` (guard 2 s), then drains at `drainPerTick`. Back in sight resets the hold.
- **Disguise at distance** counts as no fill, so the meter drains with no hold.
- **Memory.** Each tick with fill > 0 stores the last seen point, tick and the player's movement direction. It is kept until the observer returns to routine; suspicious and higher observers go to it. Behaviour may keep investigating after the meter drains (behaviour ends on its own timer).
- **Full is latched.** At full the meter stays full while the player is in sight. After `loseTrackTicks` out of sight (guard 1 s, captain 1.5 s, camera and civilian 2 s, drone 3 s), it drops to `afterLoseTrack` (guard 66.7%, alerting) with awareness = searching, and drains from there. Seeing you again then refills fast (x2), but a refill to full is a new spot.
- Hearing raises this meter only up to suspicious (see Hearing); it never spots. Turning toward a sound is what then lets the sight meter fill.

## Several observers

- Each observer keeps its own meter; meters never add up. The HUD shows the highest.
- A radio call after a spot gives every guard in call range the last seen point, awareness searching, and raises their meter to at least 33.4% (suspicious), so they come to look but still need their own sight to spot you.
- Each observer that reaches full emits its own `spot`. For scoring, spots within `spotMergeTicks` (5 s) of the previous counted spot count once, so two guards seeing you together is one spot.

## Caught rule (consistent with SCORING.md)

The meter decides spotted; a touch decides caught. Only guards and captains catch.

- Escape window (owner F2, 2026-12-17, `caught.touchOnly` true): after a spot, only an alerted guard's or captain's touch catches. Sight alone never does, so a spotted player can still break line of sight and run.
- Out of sight for `loseTrackTicks` (guard 1 s) emits `lost_track` and the guard searches the last seen point. Hiding in a container while hunted works unless an observer had the player in sight on the tick they hid (`hide_seen`).
- `graceTicks` (easy 60, normal 30, hard 0) and `sightGapResetTicks` (10) are kept only for the off switch: with `touchOnly` false, being in an alerted guard's sight for `graceTicks` in a row also catches, and a 10-tick sight gap resets the count.

## Worked examples (guard unless named, normal mode)

| Case | Light | Distance | Cone | Motion | Other | Fill per tick | Time to spotted |
|---|---|---|---|---|---|---|---|
| Dark corner, edge of cone | 0.10 (DARK) | 2.0 of 2.2 tiles reach | near the edge | still | | 7877 | 6.35 s |
| Lit, close, running across the centre | 0.90 | 2 tiles | centre | run | | 83333 (cap) | 0.65 s |
| Dim, slow sneak behind a desk | 0.30 (DIM) | 2.5 tiles | halfway | 12 u/t, standing | low prop | 8566 | 5.85 s |
| Peek round a partition | 0.70 | 3 tiles | centre | walk | 1 of 3 rays clear | 21723 | 2.35 s |
| Wary guard, hard mode | 1.0 | 3.5 tiles | centre | walk | vigilance 70, wary | 83333 (cap) | 0.65 s |
| Camera, standing still | 0.80 | 4 tiles | near centre | still | | 6002 | 8.35 s |
| Disguised, walking past a guard | 1.0 | 1.5 tiles | centre | walk | valid outfit | 29899 | 1.7 s |
| Full dark, 2.5 tiles ahead | 0.0 | past the 1.8 tile reach | centre | walk | | 0 | never (not in sight) |
| Crouched behind a table, guard | 1.0 | 3 tiles | centre | still, crouched | table on all 3 rays | 0 | never (0 rays) |
| Crouched behind a table, camera | 1.0 | 3 tiles | centre | still, crouched | overhead ignores the table | 10046 | 5.0 s |
| Standing behind a table, guard | 1.0 | 3 tiles | centre | still | low prop x0.7 | 11691 | 4.3 s |
| Crouched at a table's end, guard | 1.0 | 3 tiles | centre | still, crouched | 2 of 3 rays cross the table | 5261 | 9.55 s |
| Crouch-walking in the open, guard | 0.70 | 3 tiles | centre | crouch 10 u/t | | 10704 | 4.7 s |
| Walking near a guard | 1.0 | 1.5 tiles | centre | walk | | 83333 (cap) | 0.65 s |
| Walking at the edge of its range | 1.0 | 6 tiles | centre | walk | | 23957 | 2.1 s |
| Frozen right in front of a guard | 1.0 | 0.5 tile | centre | still | | 59499 | 0.85 s |
| Frozen in the open, 3 tiles (owner rule) | 1.0 | 3 tiles | centre | still | | 16702 | 3.0 s |

Time to spotted counts whole ticks (`ceil(meterMax / fill)` at 20 Hz).

**Slow is a little safer for the same crossing** (`routes` in detection.json, checked by the validator). Crossing 3 tiles of a calm guard's lit (0.70) view, 3 tiles out at the cone centre, in the open:

| Gait | Speed | Ticks in view | Meter at the end | Stage |
|---|---|---|---|---|
| crouch | 10 u/t | 77 (3.85 s) | 82.4% | alerting |
| sneak | 30 u/t | 26 (1.3 s) | 76.4% | alerting |
| walk | 36 u/t | 22 (1.1 s) | 100% | spotted |
| run | 44 u/t | 18 (0.9 s) | 100% | spotted |

In v1 the slow gaits filled more per tile than walking, so a long sneak through a guard's view was a trap. Today crouch fills 80% and sneak 73% of walk's per tile. The validator refuses any motion table where crouch or sneak fills more than 85% of walk's per tile (`stance.slowPerTileMax`); v2 had 70%, raised when the owner made freezing riskier.

Sequence (a fixed 125000 fill per tick, the v1 cap, kept as a drain check): running 6 ticks (0.3 s) takes the meter to 75% (alerting), then hiding for 3.5 s (2 s hold + 1.5 s drain) leaves 22.5% (curious). The guard walks to where it last saw you.

What this gives in play: walking into a lit cone is dangerous within a second, and a short dash across one gets you a "!" outline, not a fail. Creeping or crouching through a guard's view is a little slower to notice than walking the same stretch, and freezing in view is not safe. Behind furniture, crouch to vanish from guards, but cameras and drones still see you. Lights, cover and distance matter most, then pace.

## Hearing (C09)

Numbers in `detection.json` `hearing`; the validator recomputes `hearing.examples` with the reference `hear()`.

**Noise.** Any package emits `noise {x, y, level 0..100, radius (units), source, actor, floor?, tick}`. `radius` is the source's own reach before damping. When an emitter leaves out radius or level, `hearing.sources[source]` fills them in. Doors are heard from World Rules' `door_opened` / `door_closed` (position = the middle of the door edge), so nobody emits `noise` for doors.

| Source | Radius | Level | Notes |
|---|---|---|---|
| footstep.crouch | 0 | 0 | silent, never emitted |
| footstep.sneak | 0.6 tile | 8 | silent at the 1.25-tile take-down reach |
| footstep.walk | 1.56 tiles | 10 | short range on purpose (owner: "that's design"), but heard at take-down reach on hard floors |
| footstep.run | 4 tiles | 33 | on tile, raised or metal floors (`investigateFromSurface`) a heard run step always sends the guard to look |
| door.open / door.close | 2.5 / 3 tiles | 15 / 20 | |
| subdue / kill | 1.5 / 2 tiles | 20 / 30 | combat's numbers |
| body.drop | 2 tiles | 25 | |
| dart_gun / pistol | 1.5 / 12 tiles | 15 / 100 | pistol: NPC shots count too, always investigated |
| alarm | 16 tiles | 100 | always investigated |

**Footsteps.** Senses emits the player's own: one `noise` per stride of real distance moved (`strideByGait`: crouch and sneak 1.25 tiles, walk 0.75, run 1; each step's level is scaled by stride / `strideUnits` so noise per tile stays the same), gait from `stance.crouched` and the `action` component's `mode` (by id), or by speed when there is none (up to sneakSpeed sneak, up to walkSpeed walk, else run).

**Damping.** The straight line from the noise to the observer is walked over the grid like a sight ray; each crossing subtracts from the reach: wall edge 2 tiles, block tile 2 tiles (per tile), window 1 tile, curtain (sight-only edge) 0.5 tile, closed door 1.5 tiles, open door 0.25 tile. Through an exact corner the cheaper way counts.

**Who hears.** `hr = radius * rangePermille / 1000` per kind: guard and captain 1.0, civilian 0.8, drone 0.5, camera 0 (cameras never hear). Footstep reach is then scaled by the floor under the player (`surfaces`: carpet 0.6, tile 1.0, raised and metal 1.4; offices and lounges are carpet, server rooms raised, stairwells metal). A footstep source may set `minRadius`, a floor on its reach after the surface factor: the walk has 320 (1.25 tiles, the take-down reach), so a standing walk is heard at take-down reach on carpet too (loop 2 S2), while a sneak stays under it on every floor. Heard when `d <= hr - damping`. Heard level = `max(1, level * (reach - d) / hr)`. Noises made by NPCs are ignored unless the source has `fromNpc` (gunshots, alarm). The observer must be active, on the same floor and not down.

**Meter.** Heard level >= the kind's `investigateLevel` (guard 10, captain 8, drone 10, civilian 15), or a source with `investigateAlways`, raises the meter straight to suspicious (`maxStage`) and the `heard` event carries `investigate: true`. A fainter sound adds `level * meterPerLevel` (4000 = 0.4% per level), capped at suspicious; reaching the cap also sets `investigate`. Each heard sound restarts the observer's hold, then the normal drain applies. A latched (full) meter is left alone. Hearing never spots.

| Case | Result |
|---|---|
| Run, 3.5 tiles, open floor | level 4, +1.6% |
| Walk, 3.5 tiles | not heard |
| Walk, 0.5 tile | level 6, +2.4% |
| Walk, 1.25 tiles (take-down reach) | level 2, +0.8% |
| Sneak, 1.25 tiles / 1 tile | not heard |
| Run, 0.5 tile | level 28, investigate |
| Run, 1.5 tiles, open / 1 wall / 3 walls | level 20 investigate / level 4 / not heard |
| Door closed 1 tile away behind a closed door | level 3 |
| Kill 1 tile away through an open door | level 11, investigate |
| Pistol 6 tiles through 2 walls | level 16, investigate |
| Pistol next to a camera | not heard |
| Run, 2 tiles from a drone | level 1, +0.4% |

## For the art and UX directors

- **Arc over each observer.** A ring around the observer's head, about 0.45 tile radius, filling clockwise from 12 o'clock as `meter / meterMax`, with tick marks at 1/3 and 2/3. Colour by stage: curious pale, suspicious `state.suspicious`, alerting deepening toward `state.alert`, spotted `state.alert` with one pulse. Cameras and drones use their violet family for the empty track. Icon in the ring centre: ? outline, ? solid, ! outline, ! solid (never colour alone).
- **Draining** dims the arc; during the hold the arc keeps its fill with a dashed track, so the player sees "it still remembers".
- **Off-screen indicator.** An arrow at the screen edge for every observer off screen whose meter is above 0, carrying a mini arc and stage icon; nearest or fullest 4 only. Same for observers behind the player's own view cone if the view hides them later.
- **HUD detection state** (UI.md 3-pip meter): shows the highest meter's stage, pips 0..3 per the stage table, plus the light band word (DARK, DIM, LIT).
- Reduced motion: no pulse, the solid "!" alone marks spotted.

## Open for later

- Observer flashlights (the light value would be taken with the observer's own light added).
- Hearing by awareness (a wary or searching guard hears further) and noise-maker gadgets.
