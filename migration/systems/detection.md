# Detection (sight, light, stance, meter, reaction beat)

Source: `content/design/DETECTION.md`, `content/design/detection.json`, `game/packages/senses/src/vision.ts`, `light.ts`, `config.ts`; NPC side in `game/packages/npc/src/spec.ts`. Owner rules in DESIGN.md (2026-12-16 and 2026-12-17 entries, including the round 3 gameplay and art entries).

## Core rule

Detection is never instant. Every observer that can see the player has its own meter (0 to 100%). It fills while the player is in its vision, at a speed set by how exposed the player is, and drains when the player is out of sight. A full meter is "spotted". Meters of different observers never add up; the HUD shows the highest.

## In sight: three gates, checked every 0.05 s

1. **Range.** Distance to the player is at most `range x (0.3 + 0.7 x light)`, where light is 0..1 at the player's centre. Full dark = 30% of the range.
2. **Cone.** The player is within the observer's half-angle of its facing (head direction for guards; the head turns up to 70 degrees from the body).
3. **Line of sight.** Three rays from the eye: to the player's centre and both shoulders. Walls, closed doors, open door leaves and tall props block every ray. Low props block a ray only when a ground observer looks at a crouched player. Zero clear rays = not in sight.

| Observer | Vantage | Range | Cone half-angle | Time to full (reference) | Hold, then drain | Lose track after | On full |
|---|---|---|---|---|---|---|---|
| guard | ground | 6 m | 31 deg | 0.6 s | 2 s, then 35%/s | 1 s | spot, chase; can catch |
| captain | ground | 6.5 m | 34 deg | 0.52 s | 3 s, then 25%/s | 1.5 s | spot; questions disguises from 4 m; can catch |
| camera | overhead | 7.5 m | 23 deg | 0.67 s | 0.5 s, then 50%/s | 2 s | spot + camera call to operator; cannot catch |
| drone | overhead | 5 m | 40 deg | 0.55 s | 1 s, then 40%/s | 3 s | spot, hovers, calls guards; cannot catch |
| civilian | ground | 5 m | 51 deg | 0.9 s | 1.5 s, then 50%/s | 2 s | witness: flees to a guard and reports; never a spot |

Reference = lit, near, cone centre, motion x1.0 (between sneak and the round-3 walk, which now reads x1.15), fully visible, calm, average vigilance, Normal.

## Fill speed

Per tick: base fill x light x distance x angle x motion x cover x disguise x vigilance x awareness x difficulty, multiplied in that fixed order and truncated after each step (integer maths; any engine that replays must keep the order). Capped so full never comes faster than 0.6 s (`minTicksToSpot`, 12 ticks). This is the meter's floor, not the reaction beat: after a spot the guard freezes for a separate 0.4 s beat (below). DETECTION.md and detection.json now agree on both.

| Factor | Rule |
|---|---|
| Light | 0.25 in full dark rising linearly to 1.0 at full light. Screens and LEDs never count. |
| Distance | The larger of two curves. Close: x3.0 at contact, x2.6 at 1 m, x2.2 at 2 m, x0.65 at 3 m, gone by 4 m. Range: x1.0 up to 30% of the light-shortened reach, falling to x0.25 at the edge. |
| Angle | x1.0 at the cone centre, down to x0.4 at the edge (camera 0.7, drone 0.6, captain 0.45). |
| Motion | By player speed: still or crouch (0 to 0.78 m/s) x0.255, sneak (1.41 m/s) x0.42, walk (1.72 m/s) x0.703, run (3.44 m/s) x1.6, linear between. Speed set B (2026-12-18) scaled the sneak and walk factors by new speed / old speed (were x0.70 at 2.34, x1.15 at 2.81), so fill per tile travelled is unchanged: per tick a walker fills more slowly, but he also covers fewer tiles. Cameras: still x0.15, sneak x0.39, walk x0.611, run x1.5 (freezing works against cameras). |
| Cover | Clear rays 1/2/3 = x0.45/0.75/1.0. A low prop on the centre ray within 1.5 m of the player, not running, ground observer: x0.7. |
| Disguise | No disguise x1.0. Valid outfit: 0 beyond the check distance, x0.13 within 2 m of a guard, x0.3 within 4 m of a captain. A suspicious act (running, wrong zone, dragging a body, gadget use, a seen takedown) ignores the disguise. Disguises play from chapter 2. |
| Vigilance | 0.7 + 0.006 x trait (trait 0..100, default 50 = x1.0). |
| Awareness | calm x1.0, wary x1.5, searching x2.0. |
| Difficulty | Easy x0.75, Normal x1.0, Hard x1.3. |

Design anchors: still in a lit cone 3 m from a guard is spotted in 3.0 s. Walking at the edge of range: 2.45 s. Walking 1.5 m from a guard: the 0.6 s cap. Crouched behind a table facing a guard: never. Crouched behind a table under a camera: 5 s. Slow gaits fill at most 85% of walking's fill per metre travelled (a validator enforces it), so creeping is a little safer per metre, never worse.

## Stance and vantage

- Ground observers (guard, captain, civilian): low props (desk, table, chair, sofa, crate) hide a crouched player completely; standing behind one only slows the fill (x0.7).
- Overhead observers (camera, drone): low props never block or slow. Tall props, walls and doors still block.
- Crouching in the open hides nothing; it only slows you.

## Stages

| Meter | Stage | Pips | Icon | Observer does |
|---|---|---|---|---|
| 0 | unaware | 0 | none | routine |
| > 0 | curious | 0 | ? outline | stops at 10%, turns toward the last seen point, short bark. Camera: sweep pauses |
| >= 33.3% | suspicious | 1 | ? solid | walks to the last seen point, looks around. Camera: tracks. Drone: flies there. Civilian: stares, backs off |
| >= 66.7% | alerting | 2 | ! outline | faces you, walks at you, hand on radio. Camera: red blink. Civilian: starts to flee |
| 100% | spotted | 3 | ! solid | `spot` (or `disguise_blown`, or `witness` for civilians); chase and radio call |

## Drain, memory, lost track

- Out of sight the meter holds (guard 2 s), then drains. Back in sight resets the hold.
- Every tick with fill stores the last seen point and the player's heading.
- Full is latched while in sight. After the lose-track time out of sight (guard 1 s) it drops to 66.7% (alerting), awareness becomes searching, `lost_track` fires and the guard searches the last seen point. A refill to full is a new spot.
- Hearing raises the meter only up to suspicious; it never spots.

## Reaction beat and catching (critic rounds 2 and 3, owner rules)

- Every spot opens with a frozen 0.4 s beat: the guard freezes facing the target before any chase. Nobody catches inside the beat.
- A takedown started inside the beat is a **reflex takedown**: any facing, the short 0.6 s / 1 s hold, and it costs the ghost star and half an alarm step (see actions.md).
- Only a chasing guard catches, and only by touch (collision discs touching plus 6 cm slack). A calm guard you bump turns and spots you with his own eyes; he does not catch.
- The sight-grace catch (3 / 1.5 / 0 s by difficulty) is kept in data only as an off switch; touch-only is live.
- Hiding in a container while hunted works, unless an observer had the player in sight on the tick they hid (`hide_seen`): that guard opens the container.
- Knocked-out or carried observers are blind; their meter clears.
- Spots within 5 s of the last counted one count once (two guards seeing you together = one spot).
- **Notices (critic round 3).** Each time an observer's meter reaches suspicious on the player is a `noticed` (one per observer per 5 s). Every second counted notice is half an alarm step (`alarm_nudge`). The debrief shows "Noticed N" (no live counter) and a won run with none earns the "never noticed" badge. The ghost star still depends on spots, not notices.
- **Last known position.** After losing track the observer emits `suspect` (where he thinks the player is); the HUD draws a LAST SEEN mark there until `suspect_clear` (he sees the player again or his meter empties). Not drawn on hard.
- A radio call after a spot gives every guard within 12 m (walls ignored) the last seen point, awareness searching, and a meter of at least 33.4%.

## What the player sees (2D)

An arc ring over each observer's head (0.45 m radius), filling clockwise with the meter, tick marks at 1/3 and 2/3, stage glyph above. Since art round 3 the cone itself also reads the meter: a crisp rim, a dashed arc where the dark range ends, and a wedge inside it that fills toward the player as the meter rises; guards carry a visible torch where the cone starts (visual only). Civilian cones are a faint lilac, never the guard amber. During the hold the track is dashed ("it still remembers"); draining dims it. Off-screen observers with a meter above 0 get an edge badge (fullest 4). The HUD shows the highest stage as 3 pips plus the light band word (DARK below 0.15, DIM below 0.4, LIT).

## 3D translation

| 2D concept | 3D version |
|---|---|
| Vision cone drawn on the floor | No visible cone by default. The guard's view is a frustum test plus 3 raycasts. Show intent with the head (head look controller), the guard's torch (the 2D build already draws it at the cone's root; in 3D it is a real spotlight that should match the gameplay cone's half-angle), and the meter. A "show cones" assist can project a decal on the floor, keeping the 2D rim, dark-range arc and filling wedge. |
| Three rays to centre and shoulders | Keep: rays to head, chest and both shoulders (4 in 3D, or 3 at chest height). Use the same blocking classes, not raw geometry, or crouch cover breaks (see below). |
| Low-prop cover by tag | Real geometry would leak: a 0.75 m desk does not hide a crouched 1.0 m head from a 1.7 m eye. Either keep the tag rule (low props block a crouched target for ground eyes) or set cover props to at least 1.0 m and crouch height to about 0.9 m. Recommended: keep the tag rule, and model cover props tall enough to look right. |
| Overhead vantage | Natural in 3D: cameras sit high and look down past low props. |
| Light at the player's centre | Sample the gameplay light grid at the player's chest, not the rendered image. Keep the light meter on the HUD. |
| Arc over the head | World-space ring or bar over the head (third person) or screen-edge indicator plus a centre-screen arc (first person). |
| LAST SEEN mark at the suspected position | World-space marker or faint silhouette of the player where the guard thinks they are (common in 3D stealth). |
| Off-screen badges | Directional indicators around the crosshair or screen edge, as in most 3D stealth games. |
| Head turn 70 deg | Head IK on the rig; the cone follows the head bone. |

First person: the player can't see who is behind them, so the screen-edge meters and sound carry more weight. Third person: the camera already shows behind, close to the 2D reading.
