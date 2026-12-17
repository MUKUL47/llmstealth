# Decisions that constrain a 3D version

Source: DESIGN.md (dates in brackets point to its entries). Only decisions that a 3D rebuild must keep, change on purpose, or that the owner already made about 3D.

## Already decided about 3D

| Decision | Why |
|---|---|
| The 2D game continues; the 3D viewer is a look test only (2026-12-16) | Finish and prove the game first |
| The map is data, so a 3D renderer can be added without changing the game (2026-12-15) | Renderer is swappable; the sim never depends on drawing |
| 3D tests exist: orthographic 45 deg view and a first-person view, both on the same sim with only view and input replaced (2026-12-14) | Proved the sim is renderer-independent; first person showed 8-direction movement dithers and dark rooms only dim |
| Isometric judged more confusing than top-down; top-down felt like cheating, so information is taken away instead (2026-12-15, 2026-12-17 option B) | In 3D, occlusion takes the information away for free |
| Migration folder kept on every change for a later 3D plan (2026-12-17) | This folder |

## Core architecture

| Decision | Why | 3D impact |
|---|---|---|
| Everything is an event on one bus; layers only listen and emit | Layers can be switched off and tested | Keep: the 3D view and audio are listeners |
| ECS core; entity types are data assets, not code | Sandbox and editor, scale | Keep; 3D adds a mesh and animation set per asset |
| Integer, 20 Hz, seeded deterministic sim; state hash tests | Replays, rewind, bots, solver, server verification | Keep the sim separate from 3D float physics, or lose rewind-by-replay |
| Rewind by command-log replay, not snapshots (2026-12-17) | Some state lives outside the entity store | Same constraint in 3D |
| LLM as director, never a per-NPC brain, never frame by frame; local only, never cloud | Latency, cost, control | Unchanged by 3D |
| Validator and brakes before every director order | No dead ends, no runaway chains | Unchanged |
| Readable state machine plus stimulus table; no behaviour trees or GOAP (2026-12-16) | The director is the planner | 3D engines push behaviour trees; keep the design, the implementation can differ |

## Mechanics (owner rules)

| Decision | Date | 3D impact |
|---|---|---|
| Detection is never instant; per-observer meter | 2026-12-16 | Needs a 3D meter display |
| Sight range = range x (0.3 + 0.7 x light); light bands DARK/DIM/LIT on a HUD meter | 2026-12-16 | Gameplay light grid separate from rendering; light meter HUD |
| Tall props block sight; low props block a crouched player from ground observers only; overhead observers ignore low props | 2026-12-16 | Real 3D geometry will not match the tag rule; keep the tag rule (see 2d-to-3d.md) |
| Crouch in; crouch is the slow silent gait; sneak is a fast quiet upright gait | 2026-12-16, 2026-12-17 | Animations for both |
| Freezing in a lit cone is risky (3 s at 3 m) | 2026-12-16 | Same |
| Caught by touch only; escape window; 0.4 s reaction beat | 2026-12-17 | A grab animation; the beat is a readable pose |
| Takedown grab, 3 modes (behind, hiding spot, doorway) | 2026-12-17 | Three paired animation sets |
| Rewind 10 s on Easy and Normal | 2026-12-17 | Deterministic replay or snapshots |
| Floor noise by surface | 2026-12-17 | Material per floor mesh |
| Guard memory makes guards wary for the mission | 2026-12-17 | Same |
| Door peek, 2 s | 2026-12-17 | Physical peek in 3D |
| Information model option B: characters hidden behind walls, map always known, sound always passes | 2026-12-17 | Natural occlusion in 3D; keep the map screen and sound pulses |
| Distractions are a core system with one event shape | 2026-12-16 | Same |
| Alarm tiers calm, alert, lockdown | 2026-12-17 | Lockdown doors and alarm lights as assets |
| Player run speed equals guard chase speed | 2026-12-17 | Keep the ratio when scaling speeds |
| Guards don't open doors by default | 2026-12-17 | Level design rule |
| Disguises from chapter 2 | 2026-12-17 | Outfit swap assets from chapter 2 |
| Drones, not dogs | 2026-12-16 | No quadruped rig needed |
| Kills cost only the ghost and non-lethal bonuses | 2026-12-16 | Same |

## Look and sound

| Decision | Date | 3D impact |
|---|---|---|
| Colour reserved for meaning; interactables distinct by shape and hue; amber and red mean danger only | 2026-12-16, 2026-12-17 | 3D style must keep it (emissive accents, outlines) |
| Every prop has 3-4 visual variants | 2026-12-16 | Variant meshes or material swaps |
| Every object has a gameplay purpose or is clearly cosmetic | 2026-12-16 | Same rule for 3D set dressing |
| Rooms vary in shape (L, T, U, alcoves, stalls, angled, curved) | 2026-12-16, 2026-12-17 | Wall kit needs angled and curved pieces |
| No sun-style shadows indoors; lamp shadows only from gameplay light | 2026-12-17 | Rendered shadows must match the gameplay light grid |
| Dark is about a third of lit on screen | 2026-12-17 | Readable darkness in 3D needs care |
| Sound is a core pillar; every mechanic ships with a sound and a visual cue | 2026-12-17 | Audio budget |
| Voices are wordless murmurs; no TTS, no real speech | 2026-12-17 | No voice acting budget |
| Colour-blind palette (Okabe-Ito) | 2026-12-17 | Same |

## Story and levels

| Decision | Date | 3D impact |
|---|---|---|
| Title Ghost Ledger, Tidewell Group, Halyard Office; locked story and motif | 2026-12-16 | None |
| Every mission unique; mission director with a uniqueness matrix; 10 bible recommendations approved | 2026-12-17 | Each mission needs its own environment kit pieces (costly in 3D) |
| Level design method (golden path, alternates, rhythm, one threat at a time, solver and bots, 60-85% careful bot wins) | 2026-12-17 | Bots and solver need the deterministic sim; navmesh bots in 3D |
| Keep the game original (no names, looks, levels or assets from other games) | 2026-12-14 | Use CC0 or original assets only |
| Before selling: check NPC memory against the "Nemesis system" patent | 2026-12-14 | Legal step for any release |
