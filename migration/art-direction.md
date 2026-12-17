# Art direction

Source: `packs/art/STYLE.md`, `packs/art/tokens.json` (colours, light, cone, fx, motion, palettes), `packs/art/manifest.json` (53 icons), `packs/art/states.json`, `packs/art/feel/index.html` (approved feel target), `team/art/VISUAL-REFERENCES.md`. Owner looks: DESIGN.md 2026-12-16 (flat plan default, materials, variants, interactables stand out) and 2026-12-17 (art rounds 1, 2 and 3, shadows); `packs/art/STYLE.md` "Critic round 3"; `packs/art/feel/hero.json`. 3D look tests: `prototype/game3d/`, `prototype/game3d-fpv/`, `prototype/style-3d/`, `packs/art3d/` (look tests then). Since 2026-12-17 2D is retired and the forge (`forge/`) is the art; see "3D look now".

## Look in one paragraph

A clean flat floor plan seen from above, at night. Near-black background, slightly lighter floors with a quiet per-material texture, light neutral wall bands, dark low-saturation furniture with material colour (wood, fabric, metal, plastic, foliage) and 4 variants each, so rooms feel lived in. Colour is reserved for meaning: people, vision, danger, and the things you can use. Light is gameplay information first and mood second: dark areas are about a third of lit brightness with a cool tint, warm pools under lamps. A little glow (0.2) only on characters, interactables and alert marks. Rejected: dark neon (kept as an alternate preset), Kenney sprites, all-3D tilted camera, chunky tokens.

## Palette (default)

| Meaning | Colour | Hex |
|---|---|---|
| background | near-black | #0b0e14 |
| floor | slightly lighter | #141922 |
| wall band | light neutral | #a9b1be (edge #5a6374) |
| glass | blue-grey | #7f97ad |
| player | green | #6fcf7a |
| guard | rose-red | #d9677a |
| captain | orange | #d98e52 |
| civilian | lavender | #a99be0 |
| VIP | pink | #e07bb0 |
| operator | ochre | #d1b45a |
| drone | silver | #c9d4e6 |
| guard cone / suspicious | amber | #e0a24a |
| alert cone / alert | red | #ec5b6f |
| camera and drone vision | violet | #b987e6 |
| calm / KO / dead / hidden | grey / grey / dark grey / grey-blue | #7f8a99 / #7d8794 / #4c525c / #8fb4d9 |

Colour-blind safe palette (Okabe-Ito): curious #56b4e9, suspicious and guard cone #f0e442, alert #d55e00, player #cc79a7, guard #d55e00; roles at least delta E 30 apart under every dichromacy. Shape always carries meaning too (? and ! glyphs, badges).

Materials (dark, saturation at most 0.4): wood #4d3b2c (oak, walnut, ash), fabric teal #2c4f4a (slate, moss, rust), metal #313c4c (graphite, olive, putty), plastic #8a8c86 (beige, graphite, white), foliage #44633a (fern, olive, teal), plus clay, glass, cardboard, paper.

## Interactable classes (shape plus hue; amber and red are for danger only)

| Class | Matches | Colour | Badge | Emphasis |
|---|---|---|---|---|
| objective | current mission items; exits once escaping | near-white #fbf8f0 | filled diamond | breathes and pings (the only one) |
| optional | unfinished optional items | near-white | outlined diamond | quiet |
| exit | level exits | pale green #c8f5d2 | door with an arrow, EXIT stencil | normal |
| key | keycards, readers | cyan #4fe3e8 | notched card | normal |
| switch / tech | light switch, fuse box, alarm panel, terminal | blue #6a8cff | toggle pill | normal |
| lure | coin, printer, phone, radio | mint #75f0b3 | sound waves | normal |
| doc | notes, documents | paper grey #c9d3e0 | folded sheet | quiet |
| hide | cabinets | grey-blue #8fb4d9 | none | fixture |
| use | doors, stairs, vents | steel blue #408abf | none | fixture |
| locked door | | magenta #c95ce8 | lock | |

## Readability rules

- Characters since art round 3: bigger, bolder figures, about half a tile across, dark `char.fill` body with a bright role rim, one silhouette per role: hooded teardrop head (player), cap brim (guards and captain), shoulder strap and bag (civilians). Collision is unchanged (player 0.7 m, NPCs 0.6 m). Walls 0.125 m bands on grid lines, doors 0.875 m clear.
- Crouch is a real smaller shape (0.59 of the standing area) and never reads brighter in the dark than standing.
- KO and dead bodies use the same capsule language as the standing figure (rim on ink core, role hair, guard brim, a cross on the head).
- Guards carry a visible torch at the cone's root (visual only).
- Tall props (partition, shelf, rack, cabinet) block sight; low props (desk, table, chair, sofa, crate, plant, printer, cooler, terminal) block movement only; flat items block nothing. The art tags must agree with the collision data (validator).
- Every object has a gameplay purpose (cover, hide, lure, light, key, info, block sight, route) or is clearly cosmetic.
- Key interactables stand out from props at a glance; each shows an action prompt when near.
- Rooms vary in shape: L, T, U, alcoves, stalls, corridors that widen and narrow, angled and round walls.
- HUD text contrast at least 4.5:1.
- Room names are floor stencils under props.
- Characters are top-down figures with turning heads (head up to 70 deg from the body; the cone follows the head); hidden is grey-green or outline only.
- Exits are stairs glowing from under with two climbing chevrons; never dimmed as inactive. Locked doors carry a padlock.
- Office lamps are warm white.
- Walk cycles are driven by distance moved (no foot skating); a step shows as a scale pulse.

## Effects list (2D) and 3D equivalents

| Effect | 2D | 3D equivalent |
|---|---|---|
| Vision cone | translucent fan clipped by walls, drawn under walls; full only where the guard really sees; since round 3 a crisp rim, a dashed arc where the dark range ends, a wedge filling toward the player as the meter rises; civilians a faint lilac cone | no cone by default; head direction, the guard's torch beam, optional floor decal assist with the same rim, arc and wedge |
| Guard torch | drawn at the cone's root, visual only | real spotlight on the guard (see power-lights.md for the gameplay question) |
| Hidden-guard tracks | footprint pairs with heading in the guard colour; torchlight moving under closed doors; the guard never drawn | 2D-only (footprints) and natural (light under the door gap); see 2d-to-3d.md |
| Detection arc and ? ! glyphs | ring over the head, stage pop (0.2 s) | world-space ring or bar over the head; screen-edge indicators |
| Spotted | red flash 0.35 s on an edge-only vignette (centre 60% clear), guard ring burst, shake | same as screen effects; a short camera nudge toward the guard |
| Caught | freeze 0.3 s, iris close 0.7 s, CAUGHT, hold 1.4 s | slow-mo freeze, guard's hand grab, fade to the caught card |
| Noise rings | drawn at the hearing reach, clipped by walls | optional ground ripple; HUD noise meter |
| Footstep pulse through walls | faint pulse at a heard guard | x-ray pulse or sound direction marker |
| Last-seen ghost | faint marker keeping his last cone dashed, aging as it fades over 20 s; removed on hard | faded silhouette in place |
| LAST SEEN mark (player) | where a guard thinks you are | world-space marker |
| Light on / off | tube flicker steps over 0.34 s; switch off 0.2 s | real light flicker, emissive tube, sound |
| Dark areas | "night" overlay, cool tint | real darkness with a minimum ambient |
| Contact shadows | non-directional, weak | ambient occlusion, natural |
| Emissive | monitor strips, rack LEDs, exit sign | emissive materials, small point lights (mood only) |
| Objective halo and ping | breathing halo, ping ring every 3.6 s | world-space marker, outline glow on the item |
| Door swing | dashed arc, leaf swings 0.22 s | animated door |
| Throw | coin arc with apex and ground shadow, puff of 7 dots on landing | physics arc, small dust puff, landing sound |
| Bottle shards | 9 thin lines, permanent | shard meshes and a decal |
| Pickup | pop 0.3 s with 6 sparks | glint and a short pickup animation |
| Unlock | cyan ring 0.45 s | reader LED turns green, door clack |
| Takedown | four beats: grab, struggle, hit-stop, drop (round 3); puff of 6 | paired animation in the same beats, a short hit-stop, dust |
| Run dust | small puffs | footstep dust or none |
| Screen shake | spotted 0.05, shot 0.1 | camera shake (respect reduced motion) |
| Peek | 3 m reveal area, tint 0.12, 2 s | look through the door gap |
| Ambient motes | 5 drifting motes | dust particles in light beams |
| Rewind | ui cue | desaturate and scrub effect |
| Overview (Tab) | eases out to a full-screen zoomed-out level with in-world labels, nothing over it | map screen |
| Photo mode (F2) | freezes the run, hides HUD and arcs, pan and zoom | free camera, HUD off |
| Glow | two wide translucent strokes of the same path, not a blur (blur made 1440p GPU-bound; now 51-60 fps) | bloom on emissives |
| Exit | glow from under the stairs, two climbing chevrons | emissive exit sign and a light pool on the stairs |

## Records Vault props and clock visuals (c1-l3)

New props, each an icon plus a content asset of the same id: `door.vault` (2-wide edge door with a dial; states locked, open, frame), `shutter.roll` (edge door stretched to its width; down a slatted curtain, up a drum housing), `gate.chain` (edge door; locked = chain and padlock), `vehicle.van` (4 x 3, cab forward, a hide container) with `van.doors` (the exit at its rear: a hide spot beats an exit, so one entity can't be both), `console.override`, `desk.security`, `shelf.tall` (records stack, 4 looks), `locker.row` (4 looks), `locker.hide`, `locker.taped` (Haskett's 14: tape X and a "14" plate, readable), `vending.machine` (glass strip with its own buzzing light, 4 looks), `dock.plate` (flat, hazard edge), `partition.mesh` (drawn see-through with a cross-hatch; solid). New zone kinds stacks, yard and vehicle with tints and concrete floors. A door with its own locked look keeps it (the vault keeps its dial); the padlock still draws. The stacks breaker is still a note stand-in.

Clock-driven visuals (the renderer acts on `clock_step` by step id):

| Visual | 2D | 3D equivalent |
|---|---|---|
| Time-lock dial | during the step's warning lead the dial's 12 ticks fill in exit green and the pointer creeps, then races; all lit once unlocked | a real dial prop with a moving pointer and lit ticks; a key in-world tell of the clock |
| Vault door | slab swings about its hinge over 1.6 s at 04:00 | animated heavy door |
| Roll shutter | curtain rolls into its drum over 0.9 s, a line of dust on landing; blinks its floor line during a countdown | animated shutter, dust particles |
| Chain gate | cross-fades open | chain drops, gate swings |
| Lights on a clock step | tubes strike on (ends glow, stutter, catch); a light pulse flares each lamp twice with a ring; drawn as emissive, never counted as gameplay light | real tube strike-on flicker driven by the sim's light ramp |
| Van | idles with engine shake and exhaust puffs; drives off along its facing over 4 s when disabled or removed | vehicle idle and drive-off animation, exhaust particles, headlights |
| Clock time card | ink time stamp, then the next steps in small caps with bold times between paper-edge rules; accent underline and pulsing time inside a warning (no pulse with reduced motion) | same HUD card; a watch or wall clock in world |

Reduced motion: no swing and no dust. 60 fps at 1080p with the new art.

## Hero scenes (art round 3)

One staged hero scene per chapter before any store work, in `packs/art/feel/hero.json` (opened with `?level=<id>&hero=<chapter>`; the run is staged by steps, then photo mode opens on a set camera). Chapter 1: Dead Hours, lights cut in the server hall, Marrow's torch on his way to the switch, the player crouched at the rack row. Also staged: c1-l3, the vault opening at 04:00 with Sable at the dial. These are the natural first 3D key-art targets.

## 3D look tests already made

- Orthographic 45 deg view with Quaternius Modular SciFi MegaKit, Universal Base Characters and Universal Animation Library (all CC0): same sim, view only. Gaps: base characters in underwear (suits as a one-colour repaint), bald heads, no sofa or desk in the kit.
- First person test: head-height camera, pointer lock, exposure meter, guard markers hidden behind walls, edge arrows, minimap on M.
- `packs/art3d`: Poly Haven office props (metal desk, drawer cabinet, bookshelf, school chair, laptop, desk lamp, notepads, binder, potted plant), floor/wall/door textures, a night office HDRI, KayKit rogue character, Quaternius animation library (46 clips).

## 3D look now (forge, 2026-12-17)

Source: DESIGN.md "2D retired" (2026-12-17); `forge/DECISIONS.md` style switch, round 3 fixers and round 4 critics and fixers; `forge/README.md` "Finish: style chunky". 2D is retired: the target is a fixed-camera 3D isometric view in the browser, and the forge's outputs are the art. The 2D paragraph above is kept as the record of the rules the 3D look inherits.

- **Style: chunky, KayKit-like cartoon** (owner, 2026-12-17). Chunky shapes, bigger bevels, fewer small parts, flat colour blocks, a simple toon-leaning light. Readability at game zoom and performance win over close-up detail.
- **Characters:** chunky by proportion and mass, not true 3-head bodies (those break every retarget): head about 1.9x with a round skull, button eyes, a round nose nub, a mouth line and box brows, mitten hands with finger bones kept, thicker limbs and torso, legs unchanged; about 4.7 heads tall; 3.4-3.7k triangles. Role colour visible from above: guard rose cap crown and shoulder boards, civilian muted lavender, player green hood crown.
- **Night:** one night preset (ambient 6 lx, lamps x1.5, a vault fill light) with night brightness targets instead of daylight ones. Floors are the lightest big surface; walls are green-grey and never brighter than floors. Lamps sit at least 1 m off walls. A warm palette pass; the server room uses dark neutral metal and a light at 0.6x.
- **Walls down:** camera-side walls, doors and tall props cut to 0.9 m on every room, the focus room to a 0.3 m stub; cut caps in the solid's own colour, shaded darker; wall coping one step darker than the face (see 2d-to-3d.md "Camera and occlusion rules").
- **Outlines and rims:** a role-colour hull outline on visible characters with a body value lift; behind walls a role-colour rim with dither, not a solid fill. Guards only get the rim while known.
- **Ambient occlusion:** baked at scene build into the merged static meshes' vertex colour (voxel grid, 12 hemisphere rays, 0.6 m), because the occlusion that matters is between objects, not inside one prop. Bloom exists as an option, off by default (too slow on software rendering).
- Every state colour needs an up-facing face so it reads from the iso camera; door states read from the camera side; the floor view cone and the torch beam are both kept.
- Scores (round 4 critics): visual 6.0/10 (about 60% of KayKit), art 7/10 ("start the 3D port with c1-l3").

## 3D style questions

Answered 2026-12-17: stylised low-poly, chunky cartoon, fixed iso camera (above). Earlier framing: the 2D look is a diagram, not a 3D style; a 3D version needed its own direction: stylised low-poly (cheapest, closest to the flat plan's clarity) versus realistic PBR (most expensive). The rules that must survive either way: colour reserved for meaning, interactables stand out by shape and hue, light is readable gameplay, props never mistaken for people or usable things.
