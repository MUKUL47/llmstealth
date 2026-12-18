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
| Game unfrozen for the 3D switch, c1-l3 first: loader, animation driver, stealth view, camera and controls, then a demo; steps 1-4 done (2026-12-17). The 2D view stays as a debug view by default | Owner: "start it, don't wait" |
| **Speed set B (2026-12-17):** world stays 1 m per tile; player walk 1.72, sneak 1.41, run 3.44 m/s; guard walk 0.94, cautious 0.47 m/s; hearing bands follow; every level re-soaked 2026-12-18 (supersedes the 1.75 m/s entry) | Walk and run must read apart in 3D; the sim needs whole units per tick; keeps sneak >= guard walk + 6 u/t and walk clearly above sneak |
| Difficulty curve for chapters 2-5 written: one forced opening per mission from c2-l1, a 32-entry opener catalogue, timing-only measure (`ghost-timing` bot, E48) (2026-12-17, CAMPAIGN-BIBLE 3a) | systems/difficulty.md |
| The 3D "known" flag is the existing player-view visibility, not a new rule; the route ghost replays a spare run from the command log because the sim has no snapshot (2026-12-17, 3D steps 3-4) | Keeps option B exact and the live run untouched |
| Owner's first 3D play (2026-12-17): "the amount of improvement it needs is massive"; player models too big against the rest. A 3D critic round 1 runs scale first, then a ranked fix list | Demo checkpoint before more features |
| **Scale (3D critic round 1, 2026-12-18):** 1 m per tile everywhere; characters 1.70 m; door leaf 0.90 x 2.20 m; van 5.0 x 2.1 x 2.45 m on 5x2 tiles; main corridors at least 2 tiles | The player read big: oversized heads, 2D-era narrow passages, a squeezed van and a low camera |
| **Speed set B applied (2026-12-18):** the sight-by-motion table is scaled with the speeds so fill per tile travelled is unchanged; every built level re-soaked; scripted routes re-timed without weakening any check | Moving only the speed keys broke "sneak ends below walk" |
| **Owner's bold moves (2026-12-18):** camera about 50 deg (wall-cut trial dropped); two-value night (warm lit; dark approved as "one flat blue", superseded by the owner's own "why blueish" feedback: one slate hue with shading inside it); unseen rooms as a hatched blueprint | Critic round 2; the grade is keyed to the sim's light band so the view can't disagree with the meter |
| **Owner's 3D verdict and loop (2026-12-18):** no new development until a 3-4 round critic and fix loop (UX, Art, Performance, Gameplay and feel critics; motion judged from recordings on the real GPU; one game fixer at a time); then, after any major implementation, 1-2 critic and fix loops | "characters take forever to rotate", "movement absolutely garbage", "too many things going on" |
| **Clock hold rule (main agent on the owner's delegation, 2026-12-18):** only guard steps may wait out an alert; machine steps (doors, devices, spawns, lights) always fire on time and the schema rejects `holdOnAlert` on them. c1-l3: the vault opens at 04:00 through any alert, Sable does not sign under one | "A timer is a machine; alerts change guard behaviour, not the clock." It made c1-l3's loud route winnable |
| **1.2x ghost-time rule (same delegation; settled again 2026-12-18):** enforced by a test between non-breather missions only; breathers are skipped by the chain (a written `breather` field in the sidecar; c1-l1 has one); the prologue is exempt with a written opt-out | The prologue is a tutorial, slow by nature; breathers sit lower on purpose (campaign bible) |
| **Facing rule (loop 1):** the body faces travel for every move input; the mouse never sets facing; the player's sim turn is a 180 deg snap with a fast eased view turn; a tap turn in place since loop 2 (below) | No strafe or backpedal clips |
| **Click-to-move is A* on the sim's walk rules (loop 1)** with a client-side search, not the NPC path finder | The web app cannot depend on the NPC package without an install |
| **Lamp stubs (forge, 2026-12-18):** each pool lamp shows a small glowing ceiling stub that fades over characters; since loop 2 a 0.22 m dark-ringed amber pendant on a rod at lower emission | The full fixture floats over cut walls; pools had no visible source; the first stub read as a lemon coin |
| **Movers are never merged into static cells (`merge: false`)** | A moving prop inside merged geometry is fragile (the van could not drive off) |
| **Graphics tiers are low and native only (loop 1; settled 2026-12-18)** | A non-integer render scale was the blur; a middle tier must cut shading. The old "medium" measured 9.39 against 10.65 ms native, but the saving is not worth the blur |
| **Escapable chase (loop 2 sim fix, main agent, owner delegated, 2026-12-18):** guard chase 3.12 m/s, 91% of the player run (was equal); a chase re-plan never walks back to a passed tile centre | A runner must have a real way out: on open floor he gains 0.3 m/s and is lost in 4.5-6.2 s. Running keeps its cost (loud, investigated on hard floors, fastest sight fill) |
| **Walk heard at take-down reach on every floor (loop 2):** a reach floor (`minRadius`) of 1.25 m after the surface factor | Stalking is the sneak's job; raising carpet instead would stretch every carpet run and shift the reckless bands |
| **Click-to-move routes cost danger (loop 2):** guard body and ring x20, seen cone x10, lit x1.5; re-check every 0.5 s; "Guard in the way" stop; fallback only within 2 tiles and 1.5x the straight line; a closed door is the target when the way round is over 8 tiles and 2.5x | Click-to-move walked into guards (4 of 5 free-play tries) and fell back 15 tiles the wrong way |
| **Camera edge rule (loop 2):** at a stop the camera holds (look-ahead held, 0.07 s follow); at the clamp it moves only along the travel line; no idle zoom in 3D | The camera kept moving after a stop and slid sideways at the clamp |
| **Tap turn and turn snap (loop 2):** a 130 ms tap window turns in place from 60 deg; heading changes of 75 deg or more snap | A tap moved 0.25 tile and played a stop clip; the 90 deg turn clip never played |
| **One binding table (loop 2):** F1, the shell's controls and the first-minute strip come from one table (6 basics, then More); right mouse stops in 3D, steer is 2D only; sneak stays its own gait | Lists drifted (21 rows, a mouse-aim row that did nothing) |
| **Bark gate (loop 2):** one bark per stage change per guard within 3 s unless it escalates; no sight claim below alert | A guard said "I can see you. I can't see you." in one line |
| **Captions off by default in the 3D client (loop 2)** | Screen noise; the packages' default is still on |
| **c1-l3 map pass right after critic round 4, before new features (owner, 2026-12-18):** fair first-time routes (ramp not face-on into Lowell's cone; the lit desk room not the only way), 5x2 van slot, 2-tile corridors, spawn about (7,22); weigh a grab wind-up with a tell | After contact was fixed, 4 of 5 free-play tries were still caught by sight in Lowell's lit room |
| `cat.unlockAll = true` stays during development and playtesting (owner, 2026-12-18) | Revisit before any public build |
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
| Player run speed equals guard chase speed (superseded 2026-12-18 by loop 2: chase is 91% of the run) | 2026-12-17 | Keep chase at about 0.9x run when scaling speeds |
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
