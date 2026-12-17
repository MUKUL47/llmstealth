# 2D to 3D translation map

Source: every file in migration/systems, art-direction.md, ux.md; DESIGN.md 3D and first-person tests (2026-12-14), the first-person mockups (2026-12-15), and the round 3 art, UX, gameplay and audio entries (2026-12-17).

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
