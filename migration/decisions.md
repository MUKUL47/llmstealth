# Decisions that constrain a 3D version

Source: DESIGN.md (dates in brackets point to its entries). Only decisions that a 3D rebuild must keep, change on purpose, or that the owner already made about 3D.

## Already decided about 3D

| Decision | Why |
|---|---|
| **2D retired (2026-12-17):** the game is now 3D isometric in the browser (Three.js, fixed camera), built from asset-forge outputs; sim, layers and bus unchanged. Replaces "the 3D viewer is a look test only" (2026-12-16) | Owner: "consider from now that 2D is gone" |
| Forge merged into the repo as `forge/`; it never imports the game, the game reads only `forge/out/` (2026-12-17) | The forge had no version control and is now the only art pipeline |
| Style: chunky, KayKit-like cartoon; animation simple only, no paired takedowns (strike plus the victim's fall, or a cut) (2026-12-17, `forge/DECISIONS.md`) | Readability at game zoom, performance, agent-buildable scope |
| Iso occlusion: walls down level-wide, own-colour caps, role outlines and rims; hidden guards as traces only; route ghost (6 s) slows time; lure forecast is an assist that costs the ghost star; all known cones at once (2026-12-17) | Rendering never hides what the player may know, never reveals what the rules hide (2d-to-3d.md) |
| Performance: render at most about 70% of a 60 fps frame (about 11.5 ms on an AMD 780M); per-view budget 250 / 600 draws; fallback tier 175 / 420 / 6 lights (2026-12-17) | 30% of the frame is kept for gameplay CPU (sim, director, VFX, UI) |
| Difficulty for chapters 2-5 rises semi-exponentially; timing-only routes shrink to none by chapter 4 (2026-12-17) | Later missions make the player create openings (systems/difficulty.md) |
| The 2D game continues; the 3D viewer is a look test only (2026-12-16; superseded 2026-12-17) | Finish and prove the game first |
| The map is data, so a 3D renderer can be added without changing the game (2026-12-15) | Renderer is swappable; the sim never depends on drawing |
| 3D tests exist: orthographic 45 deg view and a first-person view, both on the same sim with only view and input replaced (2026-12-14) | Proved the sim is renderer-independent; first person showed 8-direction movement dithers and dark rooms only dim |
| Isometric judged more confusing than top-down; top-down felt like cheating, so information is taken away instead (2026-12-15, 2026-12-17 option B) | In 3D, occlusion takes the information away for free |
| Migration folder kept on every change for a later 3D plan (2026-12-17) | This folder |
| Zero budget: no paid asset packs, tools, services or subscriptions, now or for the 3D move; free sources only (CC0 packs, Mixamo, Poly Haven) plus our own work (2026-12-17) | The 3D plan is the free-only pipeline in 2d-to-3d.md; about 30-40% of the asset work needs a human eye |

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
| Caught by touch only; escape window; 0.4 s reaction beat, no catch inside it (round 3) | 2026-12-17 | A grab animation; the beat is a readable pose |
| Takedown grab, 4 modes (behind, hiding spot, doorway, reflex in the reaction beat at the cost of the ghost star and half an alarm step); takedowns, drag and hide-body need a clear line (round 3) | 2026-12-17 | Four paired animation sets; a line check by raycast |
| Rewind to the last calm moment (2 s before the incident), 3 charges on Normal, unlimited on Easy, none on Hard; the caught card replays the catch (round 3) | 2026-12-17 | Deterministic replay or snapshots; a replay camera |
| Checkpoints at Safe rooms for missions over 6 minutes, none on Hard (round 3) | 2026-12-17 | 3D levels run longer, so more missions get them |
| Celeste-style assists (detection 50-150%, game speed 70-100%, rewinds keep stars) with an "assisted" stamp (round 3) | 2026-12-17 | Same; 3D may add aim assists |
| Gaits sneak 30 / walk 36 / run 44 (units per tick); each gait has one job; runs on hard floors always draw a guard (round 3) | 2026-12-17 | Keep the ratios when scaling speeds |
| Notices count (half an alarm step per two), the ghost star stays on spots; an always-visible alarm strip; the exit post overrides director orders (round 3) | 2026-12-17 | HUD strip and markers in either view |
| Post guards on a leash; door props; breaker fixers; night-locked doors so the way in is never the way out (levels round 3) | 2026-12-17 | Route and level data carry over |
| Floor noise by surface | 2026-12-17 | Material per floor mesh |
| Guard memory makes guards wary for the mission | 2026-12-17 | Same |
| Door peek, 2 s | 2026-12-17 | Physical peek in 3D |
| Information model option B: characters hidden behind walls, map always known, sound always passes; round 3 adds hidden-guard tracks (footprints, aging ghosts, torchlight under doors), a listen stance, captions for overheard speech; hard removes rings and ghosts | 2026-12-17 | Natural occlusion in 3D; footprints through walls need an assist decision (2d-to-3d.md) |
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
| Figures about half a tile with role silhouettes (hood, cap brim, bag), a real crouch, guards carry a torch (visual only) (art round 3) | 2026-12-17 | Keep the silhouettes as the 3D role rule; decide if the torch lights the player |
| Photo mode and one staged hero scene per chapter before any store work (art round 3) | 2026-12-17 | Hero scenes become the 3D key-art targets |
| Spotted always plays one never-gated cue; small-speaker rule; +12 dB behind a limiter; per-level motifs; call-and-answer radio (audio round 3) | 2026-12-17 | Same in 3D |

## Story and levels

| Decision | Date | 3D impact |
|---|---|---|
| Title Ghost Ledger, Tidewell Group, Halyard Office; locked story and motif | 2026-12-16 | None |
| Every mission unique; mission director with a uniqueness matrix; 10 bible recommendations approved | 2026-12-17 | Each mission needs its own environment kit pieces (costly in 3D) |
| Round 3 plan: 17 missions (plan-only c5-l3 Day Rate revisits Harbour Street by day; Last Signal is c5-l4); one new system per mission, each reused twice; stun and masks merged; door camera, radio jammer, melee cut; one facility clock; engine needs 48 to 33; campaign order Prologue, Open Plan, Dead Hours; Open Plan late evening | 2026-12-17 | Fewer tool animation sets; one revisit kit (daylight) instead of a new XL map |
| LEDGER.md is the truth for money; Lantern never states a finding; every receipt has an uncounted line; a second Office operative becomes the hunter (story round 3) | 2026-12-17 | None (data and text) |
| No separate critic round 4; the Records Vault build gets its own 6-critic loop | 2026-12-17 | None |
| Records Vault: facility time runs 3x (1 facility minute = 20 s); missing the van is still a clear by the gate, no star lost; badges On the count and Before four (low priority); the golden path needs no takedown | 2026-12-17 | In-world clock tells (dial, buzzer, van) carry the schedule; a vehicle exit |
| One data-configured facility clock (E1) with a closed action list replaces bespoke mission timers | 2026-12-17 | Engine-agnostic data; survives as long as the sim does |
| Level design method (golden path, alternates, rhythm, one threat at a time, solver and bots, 60-85% careful bot wins) | 2026-12-17 | Bots and solver need the deterministic sim; navmesh bots in 3D |
| Keep the game original (no names, looks, levels or assets from other games) | 2026-12-14 | Use CC0 or original assets only |
| Before selling: check NPC memory against the "Nemesis system" patent | 2026-12-14 | Legal step for any release |
