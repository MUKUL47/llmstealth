# 2D to 3D translation map

Source: every file in migration/systems, art-direction.md, ux.md; DESIGN.md 3D and first-person tests (2026-12-14), the first-person mockups (2026-12-15), the round 3 art, UX, gameplay and audio entries and "Budget" (2026-12-17); `hub/looks.json` and `hub/looks/dh-*.png` (the isometric look comparison, 2026-12-17); `team/research/asset-packs.md` and `team/research/open-3d-tools.md` (2026-12-17). Direction, camera, occlusion and performance sections: DESIGN.md 2026-12-17 ("2D retired", "Forge merges into this repo", "Performance headroom", the iso occlusion entry with the owner's 4 answers, "Walk mode feedback"), `forge/DECISIONS.md` round 4 entries, `forge/README.md` ("Scene performance and stealth contract", "Viewer"), `team/research/iso-occlusion.md`.

## Direction now (owner, 2026-12-17)

- **2D is retired.** The owner: "consider from now that 2D is gone". The target is a **3D isometric game in the browser (Three.js), fixed camera** (DESIGN.md, "2D retired"). The first-person and third-person columns below are kept as history and as options for a later rebuild; they are no longer the plan.
- **Forge outputs are the art.** The asset forge (`forge/`, merged into this repo on 2026-12-17) builds every prop, kit piece, character, clip and effect from JSON specs as glTF plus a manifest. The game reads only `forge/out/` through `game/tools/forge-sync.mjs`; the forge never imports the game (DESIGN.md, "Forge merges into this repo").
- **The sim and the bus are unchanged.** The deterministic 20 Hz sim, the layers and the event bus stay as they are; only the presentation layer changes. 2D sprite and art-pack work has stopped (DESIGN.md, "2D retired").
- Browser first: file size and compression, load order, performance tiers and simple clips only are the forge's priorities; engine kits (Godot, Unity) stay standard but untested and are frozen until an engine is chosen (`forge/DECISIONS.md`, owner entry and tech critic round 4).
- Readiness (tech critic round 4, `forge/DECISIONS.md`): a static 3D build is about 1.5 days away. Game-side sizes: loader 2-4 h, hinges and vertex colour 0.5 day, manifest re-sync under 2 h, level loading 0.5 day or more, characters with a locomotion runtime 2-4 days. Port c1-l3 first (art critic round 4).
- Still open (DESIGN.md): whether `prototype/index.html` (layer 0) stays as a headless or debug control.

## Camera and occlusion rules (3D iso view)

Source: `team/research/iso-occlusion.md` (18 sources), DESIGN.md iso occlusion entry and owner answers (2026-12-17), `forge/DECISIONS.md` art fixer round 4.

**The rule:** rendering never hides what the player may know, and never reveals what the rules hide.

Occlusion (how walls get out of the way):

- **Walls down level-wide** is the default cut policy. Walls, doors and tall props on every room are cut to a low band at 0.9 m (`cut.low`); the room in focus drops to a 0.3 m stub. A "walls up" toggle stays. Room floor visible from the game camera went 0.33 -> 0.73 on the full Records Vault and 0.20 -> 0.63 on the full Dead Hours (`forge/DECISIONS.md`, art fixer round 4).
- **Own-colour caps:** a cut wall's cap uses the cut solid's own colour, shaded darker, never black; the coping on top of a wall is one step darker than the wall face (same source).
- **Role outlines and rims:** visible characters get a role-colour hull outline and a small value lift; a body hidden behind a wall shows as a role-colour rim with dither, not a solid fill. X-ray only behind occluders of 1.2 m or more, and always the whole outline (iso-occlusion.md section 4; critic A4-8).
- The player always gets the x-ray rim; guards get it only while they are **known**.
- Dither only on the remaining full-height walls; roof or upper-floor lift from c2-l1 (iso-occlusion.md).

Information (what the player is shown):

- **The "known" rule (owner answer 1):** a guard the character can't see draws only as traces (footstep pulse, last-seen ghost, torchlight under the door), even though walls cut low let the camera see into his room. Each guard needs a per-guard "known" flag (in line of sight, revealed by a peek, or behind an open door) that picks visible, x-ray or traces only. The forge viewer still shows everyone; that is a look test, not the rule.
- **All known cones at once (owner answer 4)**, crisp, clipped by walls, with the detection wedge filling. Fallback if the chapter 4-5 levels get crowded: nearest 3 plus the hovered guard (iso-occlusion.md).
- Off-screen markers for known guards; sound rings as today.
- **Route ghost (owner answer 2):** hold a key to draw each known guard's next 6 s routine as a dotted floor path with an end-facing tick. **Time slows while the key is held.** Built by copying the sim state and stepping it headless with the director off, labelled "routine"; it obeys the known rule.
- **Lure forecast (owner answer 3), from chapter 2:** while aiming a lure, show which known guard reacts, his walk, and his facing on arrival. It is an **assist**: on for Easy and Normal, off on Hard, and using it costs the ghost star. Not doing: timeline scrub or Shadow-Mode-style queues.

## Camera spike: walk-mode follow camera

Source: `forge/DECISIONS.md` "walk mode landed" (2026-12-17), `forge/README.md` "Viewer". Walk mode in the forge viewer is the spike for the game's 3D camera and controls step; it has no game logic (no detection, guards keep their baked loop).

- Camera: the game's fixed iso camera with a damped follow, **0.22 s lag, 1.6 m look-ahead, zoom 1-2.6x** (mouse wheel). The cut-away follows the player's room and holds the last room while the player stands in a doorway.
- Controls: WASD relative to the camera, click to move, Shift to run, C steps stand / sneak / crouch, E opens or shuts doors and hides in lockers, Esc leaves.
- Gait speeds, playback rates, turn rates, eases, turn clips and stop clips come from the forge manifest; collision is a 0.28 m circle against the physics boxes between 0.25 and 1.2 m high.
- Found so far: reversing from a standstill takes about 1.6 s under the 120 deg/s turn contract and feels slow; guards aren't solid; cones ignore door state; crouched turns have no clip; about a 0.3 m snap onto a locker's use spot.
- Owner feedback (DESIGN.md, 2026-12-17): it works, but walk and run need improvement and the hand movement looks weird. A locomotion polish pass is running in the forge.

## Performance budget (3D iso, browser)

Source: DESIGN.md "Performance headroom" (2026-12-17), `forge/README.md` "Scene performance and stealth contract", `forge/DECISIONS.md` tech fixer round 4.

- **70% frame rule (owner):** render takes at most about 70% of a 60 fps frame, about **11.5 ms on the owner's laptop GPU (AMD 780M)**, measured on full levels. The other 30% is kept for gameplay CPU (sim, LLM director, VFX, UI).
- **Per-view budget**, measured from the game camera at its target and at each room centre (worst view counts; the moon's shadow pass counts only the focus room plus 4 m): 250 main draws, 600 with shadows, 150k / 400k triangles, at most 2 shadow lights, and 8 lit non-shadow lights (the per-object light limit in Unity URP Forward and Godot Mobile).
- **Lower fallback tier** if the measured frame is over: about 175 main draws, 420 with shadows, 6 lit lights.
- Status: not yet measured on the 780M; walk mode's FPS readout gives the first real number. The two full levels are still over the per-view limit (386/678 and 602/1190 against 250/600) and are set to report-only until the cut-away layout settles (tech fixer round 4).
- File size: core glTF uses normalised vertex colour and quantised rotations (about 26% smaller); full scenes about 13 MB each. A meshopt web copy waits for an owner install OK.

## Translation of every 2D-specific choice

| 2D choice | Why it exists in 2D | 3D translation |
|---|---|---|
| Top-down camera following the player, 12 m tall view | See the plan and the guards | Third-person shoulder camera or first-person view; keep a map screen |
| Tab overview of the whole level | Plan routes | Map screen with plan, pins, exits; optional tactical pre-mission view |
| Vision cones drawn on the floor | Show where guards look | No cones; head direction, body language, optional flashlights, meter over the head; optional "show cones" decal assist |
| Cones drawn only where the guard really sees (dark cut off) | Honest reach | Not needed if no cones; if the assist exists, keep the honest cut |
| Guards hidden behind walls and doors (option B) | Take information away | Natural occlusion |
| Last-seen ghost (round 3: keeps his last cone dashed, ages as it fades) | Memory of a hidden guard | Faded silhouette or marker in place |
| Footprints of unseen guards (round 3: prints with heading, in the guard colour, through walls) | Track a guard the view hides, without showing him | No natural equivalent: a first- or third-person player can't see the floor behind a wall. Options: drop it (sound and the map carry it), or keep it as a stylised assist (faint prints visible through walls, like an "instinct" view), or real prints only on the player's side of the wall (wet floor, dust) as level dressing |
| Torchlight moving under closed doors (round 3) | Hint a guard behind a door | Natural: the guard's real torch leaks through the door gap and under the door. Needs door gaps in the kit, a dynamic shadowed spotlight per guard, and enough darkness on the player's side to see it |
| Guard torch drawn at the cone's root (visual only) | Show where the cone starts and where he looks | A real torch; decide whether its light counts in the gameplay light grid (it would light the player) |
| Cone rim, dashed dark-range arc, wedge that fills with the meter | Read reach and danger at a glance | No cone by default; the meter over the head; the optional "show cones" decal keeps the same three parts |
| LAST SEEN mark where a guard thinks the player is (`suspect`) | Show the chase's belief | World-space marker or ghost of the player (a genre standard) |
| Figures about half a tile with role silhouettes (hood, cap brim, bag) | Read roles at 24 px | Rigged characters; keep the silhouettes as the role rule (hooded player, peaked cap and torch for guards, bag and strap for civilians) |
| Footstep pulses through walls | Hear without seeing | 3D audio (HRTF) plus optional x-ray pulse |
| Peek: 2 s reveal behind a closed door | Look before opening | Crack the door and look through the gap; or lean; or a keyhole/under-door view |
| Noise rings at the hearing reach | Show what is heard | Optional ripple decal; HUD loudness meter; honest audio |
| Light meter and DARK/DIM/LIT | Light is a rule | Keep the HUD meter (genre standard) |
| Dark overlay ("night" style) | Show hidden areas | Real darkness with a minimum ambient; readability tuning |
| Lamp icons editor-only | Plan view has no ceilings | Visible light fixtures |
| Walls as 0.125 m bands on a 1 m grid | Clean plan | Modular walls about 3 m tall on a grid; angled and curved pieces |
| Tile grid and tile paths | Simple pathing and data | Navmesh; the grid can stay as the level-data and sim grid |
| Disc collision | Simple top-down | Capsules |
| Tall vs low prop tags | 2D has no height | Real heights; keep the tags for sight and cover rules |
| Crouch behind a low prop hides from ground eyes | Rule without height | Keep the rule; model cover props about 1.0 m or more tall, crouch about 1.0 m |
| Overhead vantage for cameras and drones | Rule without height | Natural: they sit high |
| Characters as top-down figures with turning heads | Readable from above | Rigged humanoids with head IK |
| Walk cycle as a scale pulse | Top-down feet are invisible | Full locomotion animations |
| Detection arc over the head | Per-guard meter | World-space ring or bar (third person); screen-edge and crosshair indicators (first person) |
| Off-screen meter badges | Guards outside the view | Directional indicators |
| Speech bubbles | Words with wordless murmurs | Third person: world-space bubbles; first person: subtitles with speaker and direction |
| Prompt card beside the object | Point at a thing | World-space prompt or near-crosshair prompt; outline highlight |
| Interact by facing cone | No aim from above | First person: crosshair ray; third person: facing cone |
| Throw along the sight line, flat | No height | Physics arc with preview |
| Door swing arc | Show door state | Animated doors |
| Stairs and lifts as portal icons; floors drawn one at a time | One floor visible at a time | Real stair flights, landings, lift cars; several floors visible at once |
| Sound "below on screen" muffled highs | Fake elevation | Real elevation |
| Room labels as floor stencils | Wayfinding | Signs on doors and walls |
| Tab: a full-screen zoomed-out level with in-world labels (round 3) | Plan routes without a separate map | Map screen with the floor plan, labels and pins |
| Photo mode (F2: freeze, hide HUD, pan and zoom over the top-down plan) | Store stills and hero scenes from the gameplay view | A free-fly photo camera; standard in 3D. The 2D photo mode is a top-down diagram, so its stills do not carry over as 3D key art |
| Noise rings and last-seen ghosts removed on hard | Harder information | Same switch: no ripple decals or ghost markers on hard |
| Listen stance (hold still 1 s: room dips, guards rise; audio only) | Reward stillness with information | Carries over unchanged; stronger in first person |
| Glow as two translucent strokes (not a blur, for 1440p speed) | Canvas performance | Bloom on emissive materials |
| Contact shadows non-directional | Ground things | Ambient occlusion |
| 8-direction keyboard movement | Simple | Analog camera-relative movement (sim must accept heading plus speed) |
| Walk to cursor | Top-down convenience | Drop (first person) or optional click-to-move (third person) |
| Camera lean toward the cursor | See ahead | Free look |
| Integer 20 Hz deterministic sim | Replay, rewind, bots | Keep as a separate layer under the 3D view, or switch to snapshots |

## What gets easier in 3D

- Hiding information: occlusion is free; peeking, listening at doors and leaning feel natural. Torchlight under a door, a 2D trick in round 3, is simply true in 3D.
- Immersion and tension: darkness, sound, a guard walking past at eye level.
- Vertical spaces: stairs, vents, balconies, rooftops (chapters 2, 5) read naturally.
- Positional audio and elevation.
- Overhead observers: cameras and drones simply look down.
- Light as mood: real light, emissives and fog.

## What gets harder

- Readability: the 2D game's biggest strength (see every rule at a glance) is gone; the player must learn guard routes by watching, listening and the map screen. The round 3 hidden-guard tracks (footprints through walls) have no physical 3D equivalent and need an assist or a cut.
- Fairness of detection: players can't see the cone; the meter, head direction and sound must carry it.
- Darkness vs visibility: dark must hide the player from guards without blinding the player.
- Cover by tags vs real geometry: rays will see over low props unless the rule stays tag-based.
- Art cost: every prop, character, animation and environment needs a model; 2D icons were code-drawn.
- Animation cost: paired takedowns, drags, door interactions, NPC reactions.
- Level building: 3D blockout, lighting and dressing take several times the 2D effort; vertical levels multiply it.
- Camera: third-person cameras in tight offices clip walls; first person needs FOV and motion settings.
- Crowds (chapter 4): 20+ animated guests are a performance and art budget item.
- Determinism: 3D physics is float and non-deterministic; rewind, replays and solver bots need the separate sim.
- Throw aiming and movement skill raise the difficulty for some players.

## What becomes impossible (or must change)

- "See everything, puzzle style" (the version 1 visibility brief) cannot exist in first person; it only partly exists in third person through the map screen.
- The tactical "read the whole board" planning style of the 2D game; the closest substitute is a pre-mission plan view or a camera-feed terminal.
- The 2D look itself (flat plan diagram) as a 3D style; a 3D style must be chosen.
- Exact parity between rendered light and gameplay light, unless the renderer is driven from the light grid.

## First person vs third person, per system

| System | First person | Third person |
|---|---|---|
| Detection readability | Hardest: nothing behind you; rely on edge meters, stingers panned to the observer, sound | Close to 2D: camera shows around you; meters over heads |
| Peek | Natural (lean, crack the door) | Camera to the gap; also corner peeks from the camera (risk: camera sees round corners for free) |
| Hiding in containers | Strong (view through slats) | Good (camera behind the locker) |
| Cover and crouch | Must show the player's own exposure (light meter, a "visible" icon) | Body visible: you see if you stick out |
| Takedowns | Arms-only animations; simpler to make, less readable | Full-body paired animations; more readable, more costly |
| Dragging bodies | Arms-only; hard to see the body | Full-body drag; clear |
| Throwing | Easy to aim with a crosshair | Needs an aim mode |
| Hearing | Essential and immersive | Important |
| Map screen | Used often | Used less |
| Player character art | Arms, hands and gadgets only; full body only for mirrors, cutscenes, shadows | Full hero character with high polish and many animations |
| Motion sickness | Head bob, FOV and sensitivity settings needed | Less of a concern |
| Closest to the 2D game's fairness | Further | Closer |
| Asset cost for the player | Lower (arms rig) | Higher (full body) |
| Animation cost for NPC reactions | Same | Same |

Rough rule: third person keeps more of the 2D game's design intact (fairness, readability, takedown clarity); first person is cheaper for the player character and more immersive but needs stronger audio and HUD support.

## Isometric option (fixed camera)

Between today's top-down 2D and a free-camera 3D game there is a middle option: the same sim and map data under a fixed, tilted camera. Compared on Dead Hours (2026-12-17, `hub/looks/`):

| Look | Image | What it is |
|---|---|---|
| Today | `dh-today.png` | the current top-down view (photo mode) |
| Fake isometric | `dh-iso-2d.png` | the same map drawn on the 2D canvas with simple wall heights, game colours and room labels; no 3D assets |
| Fixed-camera 3D | `dh-iso-3d.png` | Three.js low-poly boxes, orthographic camera at 35 deg, walls cut low near the camera; real light pools and torch cones |

Earlier verdict (owner, 2026-12-15): isometric read as more confusing than top-down, mainly because tall walls hid the floor. Both new mocks cut walls low near the camera, which is what made isometric readable here; that rule must hold in any iso build.

**Decided 2026-12-17:** the owner retired 2D, and this fixed-camera, stylised low-poly option is now the target (see "Direction now" above). The forge style is chunky, KayKit-like cartoon (see art-direction.md).

Recommendation on record (research before the decision): if the game moves to 3D, the cheapest move that keeps the design is a **fixed-camera, stylised low-poly** look (orthographic or near-orthographic, cut-away walls). Why:

- The design survives almost whole: the plan-view readability, honest cones as floor decals, footprints and torchlight under doors, the Tab overview, peek reveals and the option-B information model all still work from above.
- Characters are seen small and from one angle, so S-tier variants on one shared body and library animation hold up; no first-person arms set and no close third-person hero polish.
- Input stays as today (8-direction and click-to-move); no camera collision in tight offices.
- The deterministic sim, bots, solver, rewind and par are untouched; only the renderer changes.
- Light stays readable gameplay: a fixed camera makes the "dark is a third of lit" rule easy to tune.

Rough cost tiers (planning assumptions, not quotes; artist-days of modelling and animation unless stated):

| Tier | Look | Rough cost | What it needs |
|---|---|---|---|
| 0 | Today, top-down 2D | none | already built |
| 1 | Fake isometric on the 2D canvas | renderer code only (agent work), no modelled assets | wall heights and cut-away, sorted drawing, a new prop look per icon; same data |
| 2 | Fixed-camera 3D, stylised low-poly | about 150-250 artist-days for the campaign (owner's estimate, `asset-packs.md`); free CC0 packs and clip libraries save about 30-50 of them; about 60-70% reachable by an agent scripting Blender, about 30-40% needs a human eye | the inventory's props, kits and characters at low poly, one shared rig, library plus custom stealth clips, VFX in code |
| 3 | Free-camera 3D (first or third person) | about 515-1055 artist-days in the inventory (adds lighting, dressing, UI, audio and VFX), more for a third-person hero | everything above at closer view, a hero body or an arms rig, full paired takedowns, camera and navmesh work, the 2D-to-3D translations in the tables above |

## Free-only 3D pipeline

Budget rule (owner, 2026-12-17): zero money for this game, now and for the 3D move. No paid asset packs, tools, services or subscriptions; free sources only plus our own work. So option A of `team/research/asset-packs.md` is the plan; its Synty, Unity-store and subscription options are out.

Tools (all free, run on the owner's laptop: AMD RX 6800M class, 12 GB, no CUDA, so most AI 3D models do not run locally):

- **Blender with Python (`bpy`) scripts**, optionally driven live through an MCP server: the agent models low-poly hard-surface props and modular kits, UVs them to one palette atlas, fits a Rigify rig with automatic weights, retargets clips and batch-exports glTF. Geometry Nodes for repeated kit parts (wall runs, shelving, cable trays).
- **Free and CC0 sources:** Kenney (furniture, factory, industrial), Quaternius (Universal Animation Library 1 and 2, modular people, furniture, city kit; UAL 1 and a SciFi kit already in `packs/art3d`), KayKit free tiers (furniture bits, 161 character animations), Poly Haven (props, textures, HDRI; some already in `packs/art3d`), Mixamo (free, royalty-free clips and auto-rig; not open source, no raw redistribution), single CC0 models from Poly Pizza (check each licence; many are CC-BY). A self-hosted asset search server with MCP can find CC0 parts.
- **Webcam mocap:** FreeMoCap (AGPL tool, the recorded motion is ours) for stealth moves the libraries lack; needs cleanup.
- **Organic props:** Stable Fast 3D on CPU (its remesher gives the nearest to game topology), then a scripted decimate and repaint. Blockout reference only otherwise.
- **VFX:** engine code (shaders, particles, decals).

Ceiling per asset kind (share of our inventory reachable at shipping quality without paying anyone, from `open-3d-tools.md` section 6):

| Asset kind | Agent + CC0 | Free AI adds | Needs a human | Why |
|---|---|---|---|---|
| Props (about 182 kinds) | 65-70% | about 10% | 20-25% | boxes, desks, racks, lockers, doors script well; organic and hero story props need an eye |
| Room kits (22) | 75-85% | 0-5% | 15-20% | grid walls and floors are code-shaped; readability from the camera and set pieces are judged by a person |
| Characters (72) | 45-55% (the S variants on CC0 bases) | 5-10% | 35-45% | base bodies and hero characters need deforming topology and appealing faces |
| Rig (one skeleton) | 70% | 5-10% | 20% | weight fixes at shoulders, hips, hands |
| Stealth animation (about 134 clips) | about 60% (scripted simple clips plus retargeted CC0 and Mixamo libraries) | 5-15% (webcam mocap) | 25-30% | paired takedowns, drag body, hide, and the timing that sells stealth |
| VFX (about 43) | 80-90% | 0% | 10-20% | code; a person tunes the feel |

Whole inventory: about 60-70% reachable by agent, CC0 and free tools; about 30-40% needs human artist time (the hero and base characters, the paired stealth set, rig weights, a final style pass). Mixing packs needs one palette atlas, a shared shading pass and a scale check; budget about 10-20 days of integration. Free sources save about 30-50 of the 150-250 days (about 20%).

Rejected on licence or cost:

| Tool | Reason |
|---|---|
| Hunyuan3D-2 / 2.1, HY-Motion (Tencent) | community licences exclude the EU, UK and South Korea and bar using outputs outside the territory; also too large for this GPU |
| Text-to-motion trained on HumanML3D / AMASS / SMPL (MoMask, MDM, T2M-GPT, MotionGPT) | code is MIT but the data and body-model licences are research or non-commercial; reference only, never shipping data |
| Cascadeur | free plan is non-commercial and exports only its own format |
| Pixal3D | licence unclear (MIT on GitHub, a custom licence on the model card) |
| Synty packs and the Synty Pass, Unity-store stealth animation packs | paid (zero budget); the Pass also forbids new work after cancelling |
| TRELLIS.2, most image-to-3D | MIT but need NVIDIA 24 GB+; not runnable here (free online demos only) |
