# 2D to 3D translation map

Source: every file in migration/systems, art-direction.md, ux.md; DESIGN.md 3D and first-person tests (2026-12-14) and the first-person mockups (2026-12-15).

## Translation of every 2D-specific choice

| 2D choice | Why it exists in 2D | 3D translation |
|---|---|---|
| Top-down camera following the player, 12 m tall view | See the plan and the guards | Third-person shoulder camera or first-person view; keep a map screen |
| Tab overview of the whole level | Plan routes | Map screen with plan, pins, exits; optional tactical pre-mission view |
| Vision cones drawn on the floor | Show where guards look | No cones; head direction, body language, optional flashlights, meter over the head; optional "show cones" decal assist |
| Cones drawn only where the guard really sees (dark cut off) | Honest reach | Not needed if no cones; if the assist exists, keep the honest cut |
| Guards hidden behind walls and doors (option B) | Take information away | Natural occlusion |
| Last-seen ghost | Memory of a hidden guard | Faded silhouette or marker in place |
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
| Contact shadows non-directional | Ground things | Ambient occlusion |
| 8-direction keyboard movement | Simple | Analog camera-relative movement (sim must accept heading plus speed) |
| Walk to cursor | Top-down convenience | Drop (first person) or optional click-to-move (third person) |
| Camera lean toward the cursor | See ahead | Free look |
| Integer 20 Hz deterministic sim | Replay, rewind, bots | Keep as a separate layer under the 3D view, or switch to snapshots |

## What gets easier in 3D

- Hiding information: occlusion is free; peeking, listening at doors and leaning feel natural.
- Immersion and tension: darkness, sound, a guard walking past at eye level.
- Vertical spaces: stairs, vents, balconies, rooftops (chapters 2, 5) read naturally.
- Positional audio and elevation.
- Overhead observers: cameras and drones simply look down.
- Light as mood: real light, emissives and fog.

## What gets harder

- Readability: the 2D game's biggest strength (see every rule at a glance) is gone; the player must learn guard routes by watching, listening and the map screen.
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
