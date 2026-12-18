# Open questions for a 3D version

**Answered 2026-12-17 (DESIGN.md "2D retired", iso occlusion owner answers):** camera and view (Q1: fixed isometric camera, neither first nor third person), engine (Q2: the browser, Three.js on the existing TypeScript sim), the sim (Q3: kept unchanged), style (Q4: stylised low-poly, chunky cartoon, from the forge), and the information model in iso (Q7: see 2d-to-3d.md "Camera and occlusion rules"). Takedowns are simple (strike plus fall, or a cut), not paired. The text below is kept as the record of the options. Still open: Q6 world scale and speeds (player walk at about 2 m/s is recommended by the forge animation critic and waits for the game unfreeze), Q5 first-release scope, Q8-Q16, and whether `prototype/index.html` stays as a headless or debug control.

Each question lists the options and trade-offs so the owner can decide before budgeting. Sources: 2d-to-3d.md, asset-inventory.md, decisions.md, DESIGN.md 3D tests (2026-12-14, 2026-12-15).

## 1. First person or third person?

| | First person | Third person |
|---|---|---|
| Keeps the 2D game's fairness and readability | less (no view behind you) | more (camera sees the player and the room) |
| Player art cost | low (arms rig) | high (hero body, about 33 full-body clips) |
| Takedowns and drags | arms-only, cheaper, less readable | paired full-body, costly, very readable |
| Immersion and tension | highest | high |
| Peek and listen at doors | natural | needs camera rules so it doesn't see round corners for free |
| HUD and audio load | heavier (edge indicators, strong 3D audio) | lighter |
| Motion sickness settings | needed | fewer |

Possible middle: third person by default with a first-person peek or aim mode. Earlier test (2026-12-14): first person exposed jittery 8-direction movement and dark rooms that only dim; both need fixes either way.

## 2. Which engine?

Options: stay on the web (Three.js or Babylon on top of the existing TypeScript sim, reusing all game logic and tests; the 3D prototypes already do this), Godot (free, lighter, would need the sim rewritten or run as a separate process), Unity or Unreal (best tooling and asset stores, highest rewrite cost, licence terms). Key trade-off: keeping the TypeScript sim (deterministic, tested, bots and solver) versus engine-native gameplay.

## 3. Keep the deterministic integer sim under the 3D view?

Keeping it preserves rewind by replay, bot tests, the level solver, par measurement and future server checks. Cost: 3D physics (ragdolls, thrown objects) becomes cosmetic only, and the view must interpolate 20 Hz state. Dropping it means rewind by snapshots, new bots on a navmesh, and losing exact reproducibility.

## 4. Art style and fidelity?

Stylised low-poly (cheapest; CC0 kits exist; closest to the flat plan's clarity), stylised hand-painted (middle), realistic PBR (2-3x the cost; darkness readability is hardest). The colour-for-meaning rule must survive any choice. Since the zero-budget rule (2026-12-17) only free sources count, which favours stylised low-poly. Camera: a fixed isometric camera (see 2d-to-3d.md "Isometric option") is the research recommendation and the cheapest 3D tier; not decided by the owner.

## 5. Scope for a first 3D release?

All 17 missions need about 22 environment kits and 72 character assets (asset-inventory.md). A first 3D slice could be the prologue plus chapter 1 (one office building, 6 kits, 12 characters) or chapters 1-2 (one building, about 7 kits, about 27 characters). Chapters 3-5 add crowds, outdoor weather and towers.

## 6. World scale and speeds

**Answered for speeds (2026-12-17, speed set B):** the world stays 1 m per tile and the speeds come down (walk 1.72 m/s; systems/movement-stances.md); the level soak retune is in progress. **Answered for character scale (3D critic round 1, 2026-12-18):** characters 1.70 m, door leaf 0.90 x 2.20 m, van 5x2 tiles, main corridors at least 2 tiles (map pass still to do), camera 50 deg (2d-to-3d.md). Third-person cameras also need wider corridors than the 2 m standard.

## 7. How much information does the player get?

**Answered for the iso game (owner, 2026-12-17):** hidden guards as traces only, all known cones, route ghost (6 s, time slows), lure forecast as an assist (2d-to-3d.md). The paragraph below stays for a first- or third-person rebuild.


The 2D game hides guards behind walls but always shows the map and passes sound (option B, plus an optional Show all guards). In 3D: is there a map with guard markers, a see-through outline ("instinct"-style) assist, cones as an assist, camera-feed terminals? Each assist changes the difficulty curve and the level design.

## 8. Cover by tags or by real geometry?

Real line-of-sight rays will see over 0.75 m desks. Keep the tag rule (low prop hides a crouched player from ground eyes) and model cover props at least 1.0 m, or switch to height-based rays and re-tune every level.

## 9. Gameplay light vs rendered light

**Answered for the iso game (2026-12-18):** keep the gameplay light grid and drive the render from it: lamp ranges from the sim radius, a baked top-down occlusion mask, and a two-value night grade split at the meter's dark band (systems/power-lights.md). For a first- or third-person rebuild the question below still stands.


Keep the gameplay light grid and drive rendered lights from it (exact parity, limited mood) or measure light from the renderer (pretty, but harder to keep fair and deterministic).

## 10. Crowds (chapter 4)

20+ guests with group behaviour, social stations and disguises. Options: cut crowd size, use cheaper LODs and shared animation, or redesign chapter 4 as small receptions.

## 11. Movement model

**Partly answered for the iso game (loop 1, 2026-12-18):** the body faces travel, the mouse never sets facing, the player's turn is a fast snap with measured latency targets, and click-to-move uses A* on the sim's walk rules (systems/movement-stances.md). Still open for a rebuild: analog heading input in the sim, and lean, vault, climb or mantle.

**Loop 2 (2026-12-18):** click routes cost danger and stop for guards; a 130 ms tap turns in place; the chase is escapable on open floor (systems/movement-stances.md). New open points:
- **Grab wind-up with a tell.** A player who freezes when spotted at 2 m is caught in 0.85 s; speed cannot fix that. The critic proposed a 0.6 s grab wind-up with a readable tell; the owner asked to weigh it with the c1-l3 map pass. In 3D it needs a guard reach/grab animation with a clear anticipation pose.
- **Sneak vs crouch.** The critics asked to merge sneak into crouch; sneak is a gait with its own speed and noise, crouch a stance, so merging is a sim change (sim owner's call). Sneak now sits under "More" in F1.
- **Hold latency.** A held reversal first moves at about 157 ms (target 150) because of the 130 ms tap window. Owner call on feel.


Analog, camera-relative movement and free aim need the sim to take a heading and speed rather than 8 directions; sneak by half-tilt already exists for pads. Also: does the player get lean, vault, climb, mantle? Each adds animations and level rules.

## 12. Audio realism

Keep the 101 synthesised sounds (free, consistent with 2D) or record foley (realistic, budget a sound designer). Wordless murmurs stay or real voice acting enters the budget.

## 13. The LLM director in 3D

Unchanged in design; the open point is performance: a local model running beside a 3D renderer on the player's machine competes for GPU memory. Options: the tiny trained net (74.7% match), a small local model on CPU, or no director on low-end hardware.

## 14. Platform and price

Browser (free, wide reach, limits on asset size and GPU), desktop store (paid, larger assets), console (gamepad-first, certification). Affects texture budgets and the engine choice.

## 15. Hidden-guard tracks and the guard torch (new after art round 3)

The 2D game now shows unseen guards through footprints, an aging last-seen ghost and torchlight under doors. In 3D the torchlight is physical, but footprints through walls are not. Options: drop the footprints (sound and the map carry it), keep them as an "instinct"-style assist, or keep them only on the hard-off list like noise rings. Related: does the guard's torch light the player (part of the gameplay light grid, a moving lamp) or stay cosmetic? Cosmetic is fairer and cheaper; gameplay is more readable in 3D.

## 16. Legal

Before selling: check guard memory against the "Nemesis system" patent; keep every asset CC0 or original; no look-alikes of named stealth games.
