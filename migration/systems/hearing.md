# Hearing (noise, surfaces, occlusion)

Source: `content/design/DETECTION.md` (Hearing), `detection.json` `hearing`, `game/packages/senses/src/hearing.ts`, `game/packages/npc/src/footsteps.ts`. Owner rules: DESIGN.md 2026-12-16 freeze ruling, 2026-12-17 surfaces, noise rings and gameplay round 3 (walk 36, runs on hard floors); 2026-12-18 "Loop 2 sim fix" (walk reach floor, `speed-set-b-retune.md` §10.2) and "Loop 2 fixer C" (noise ring, `loop2-fixC.md`).

## Noise

**Speed set B (applied 2026-12-18):** footstep noise is classed by the player's speed against the stance bands, and set B lowered sneak and walk (systems/movement-stances.md). The bands moved with the speeds (sneak 18, walk 22 u/t in `detection.json` `stance`, plus the fallback bands in `senses/src/hearing.ts`); the footstep reaches and levels below are unchanged.

Any system can emit a noise at a point with a reach (radius) and a level (0..100). If it leaves them out, the source table fills them in.

| Source | Reach | Level | Notes |
|---|---|---|---|
| footstep, crouch | 0 | 0 | silent |
| footstep, sneak | 0.6 m | 8 | one step per 1.25 m |
| footstep, walk | 1.56 m; floor 1.25 m after the surface factor (carpet 1.25, was 0.94) | 10 | one step per 0.75 m; since critic round 3 it carries past takedown reach (1.25 m), so stalking a guard is the sneak's job; since loop 2 that holds on **every** floor |
| footstep, run | 4 m | 33 | one step per 1.0 m; on a hard floor (tile, raised, metal) a heard run step always sends the guard to look, however faint, and breaks any director order he is on |
| door open / close | 2.5 m / 3 m | 15 / 20 | from the middle of the door |
| subdue / kill | 1.5 m / 2 m | 20 / 30 | |
| body dropped | 2 m | 25 | detection.json and the combat config now agree (fixed in round 3) |
| dart gun | 1.5 m | 15 | |
| pistol | 12 m | 100 | always investigated, NPC shots count too |
| alarm | 16 m | 100 | always investigated |
| forcing a stuck door | 5 m | 10 | 3 s shoulder; progress is kept between bursts |
| door slammed on a chaser | as door close | | a chaser within 2.5 m of a door the player shuts is held 1 s (a second beat that can break the chase) |
| distractions | see lures-distractions.md | | |

Each step's level is scaled by stride / 0.75 m so noise per metre travelled stays constant.

**Hearing floor (loop 2, 2026-12-18).** A noise source may carry a `minRadius`: a floor on its reach applied **after** the surface factor (reach = max(radius x surface factor, minRadius); validated as 0..radius). Only the walk step has one: 1.25 m, the take-down reach. Why: on carpet (x0.6) a standing walk reached only 0.94 m, so a walking player could stalk a guard to take-down reach unheard, which made sneak pointless there. Raising the carpet factor instead was rejected: it would also stretch every carpet run (2.4 -> 3.2 m) and shift the reckless soak bands. The design check (`validate-detection.mjs`) fails if a walk falls below take-down reach on any surface, or a sneak reaches it on any surface (sneak peaks at 0.84 m on raised and metal; crouch is silent). The noise event carries the final reach, so anything drawn from it (the noise ring) needs no extra rule.

**Noise ring (3D view, loop 2).** Each player footstep draws a faint floor ring at the reach a guard would hear it: the event's final reach (surface factor and floor applied) times the listener's range, before walls. Walk 1.56 m on hard floor and 1.25 m on carpet; run 4 m. A ring is honest by construction because it reads the sim's own number. Hidden on hard (numbers.md "Light and art scale").

## Surfaces (footstep reach multiplier)

| Surface | Factor | Zone kinds |
|---|---|---|
| carpet | 0.6 | office, lounge |
| tile | 1.0 | corridor, storage (default) |
| raised floor | 1.4 | server |
| metal | 1.4 | stairwell |

A zone may name its own surface; otherwise its kind decides.

## Occlusion (damping)

The straight line from the noise to the listener is walked like a sight ray. Each crossing subtracts from the reach:

| Crossing | Subtracts |
|---|---|
| wall edge | 2 m |
| solid block (per metre of block) | 2 m |
| window | 1 m |
| curtain (sight-only edge) | 0.5 m |
| closed door | 1.5 m |
| open door | 0.25 m |

Through an exact corner the cheaper side counts.

## Who hears

Hearing radius = reach x the listener's factor: guard and captain 1.0, civilian 0.8, drone 0.5, camera 0 (cameras are deaf). Heard when distance <= hearing radius - damping. Heard level = max(1, level x (reach - distance) / hearing radius). Listeners must be active, alive, on the same floor. Noises made by NPCs are ignored unless the source is marked `fromNpc` (gunshots, alarm). NPC footsteps are "audience: player": only the player hears them.

## Effect on the meter

- Heard level at or above the listener's investigate threshold (guard 10, captain 8, drone 10, civilian 15), or a source that is always investigated: the meter jumps straight to suspicious and the guard goes to look at the source point (not at where the player is now).
- Fainter: +0.4% meter per level point, capped at suspicious.
- Every heard sound restarts the hold. A full meter is left alone. Hearing never spots.

Worked cases (detection.json examples): run 3.5 m away on open floor: level 4 (+1.6%). Walk 3.5 m: not heard. Walk 0.5 m: level 6. Walk at takedown reach (1.25 m): level 2. Sneak 1 m: not heard. Run 1.5 m: open floor investigates, through 1 wall level 4, through 3 walls not heard. Pistol 6 m through 2 walls: investigates. Pistol next to a camera: not heard.

## What the player sees (2D)

- Noise rings drawn at the gameplay hearing radius (what looks heard is heard), clipped by walls: each ring carries the real reach along 32 rays.
- Guard footsteps get no ring (guards don't hear each other). Off-screen they give an edge ping.
- Hard mode draws no noise rings at all.
- Unseen guards leave footprint pairs in the guard colour showing heading, and their torchlight moves under closed doors on their side (art round 3; see player-view.md).
- Heard-but-unseen guards show a faint footstep pulse through walls: position only, no cone, facing or name; runs pulse bigger.
- Sound captions for non-speech sounds (door, coin, alarm) with a direction, on by default.

## 3D translation

| 2D concept | 3D version |
|---|---|
| Noise rings on the floor | Optional ripple decal or a HUD noise meter (how loud you are now), plus true 3D positional audio. Keep the "rings are honest" rule if any ring is shown. |
| Listen stance (audio round 3: hold still 1 s, the room dips 6 dB and guard sounds rise 6 dB) | Same, and natural in first person; no x-ray. |
| Damping along a 2D line | Same rule on the navigation/occlusion graph: count walls and doors crossed on the straight line (or a portal path). Keep it gameplay logic, separate from the audio engine's own occlusion, but drive the audio filter from the same number (this is already done in 2D: audio muffles by the sim's damping). |
| Footstep pulse through walls | A brief x-ray silhouette or ripple at the guard's position, or a HUD direction marker. |
| Same floor only | Multi-floor hearing through stair cores and vents is planned (c2-l1). In 3D, vertical sound is natural; the rule still needs data (stair cores as sound portals). |
| Surfaces by zone kind | Physical material per floor mesh; footstep sound and reach both read it. |
