# Art direction

Source: `packs/art/STYLE.md`, `packs/art/tokens.json` (colours, light, cone, fx, motion, palettes), `packs/art/manifest.json` (39 icons), `packs/art/states.json`, `packs/art/feel/index.html` (approved feel target), `team/art/VISUAL-REFERENCES.md`. Owner looks: DESIGN.md 2026-12-16 (flat plan default, materials, variants, interactables stand out) and 2026-12-17 (art round 1 and 2, shadows). 3D look tests: `prototype/game3d/`, `prototype/game3d-fpv/`, `prototype/style-3d/`, `packs/art3d/` (look tests only; owner: no move to 3D yet).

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

- Drawn size equals collision size: player 0.7 m across, NPCs 0.6 m, walls 0.125 m bands on grid lines, doors 0.875 m clear.
- The player is slightly bigger than NPCs so it is found at a glance.
- Tall props (partition, shelf, rack, cabinet) block sight; low props (desk, table, chair, sofa, crate, plant, printer, cooler, terminal) block movement only; flat items block nothing. The art tags must agree with the collision data (validator).
- Every object has a gameplay purpose (cover, hide, lure, light, key, info, block sight, route) or is clearly cosmetic.
- Key interactables stand out from props at a glance; each shows an action prompt when near.
- Rooms vary in shape: L, T, U, alcoves, stalls, corridors that widen and narrow, angled and round walls.
- HUD text contrast at least 4.5:1.
- Room names are floor stencils under props.
- Characters are top-down figures with turning heads (head up to 70 deg from the body; the cone follows the head); hidden is grey-green or outline only; KO is a grey X, dead a red X.
- Walk cycles are driven by distance moved (no foot skating); a step shows as a scale pulse.

## Effects list (2D) and 3D equivalents

| Effect | 2D | 3D equivalent |
|---|---|---|
| Vision cone | soft translucent fan clipped by walls, drawn under walls; full only where the guard really sees (dark stretches undrawn) | no cone by default; head direction, optional flashlight beam, optional floor decal assist |
| Detection arc and ? ! glyphs | ring over the head, stage pop (0.2 s) | world-space ring or bar over the head; screen-edge indicators |
| Spotted | red flash 0.35 s, guard ring burst, edge vignette 2.5 s, shake | same as screen effects; a short camera nudge toward the guard |
| Caught | freeze 0.3 s, iris close 0.7 s, CAUGHT, hold 1.4 s | slow-mo freeze, guard's hand grab, fade to the caught card |
| Noise rings | drawn at the hearing reach, clipped by walls | optional ground ripple; HUD noise meter |
| Footstep pulse through walls | faint pulse at a heard guard | x-ray pulse or sound direction marker |
| Last-seen ghost | faint marker fading 20 s | faded silhouette in place |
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
| Takedown | lunge, squash, puff of 6 | paired animation, dust |
| Run dust | small puffs | footstep dust or none |
| Screen shake | spotted 0.05, shot 0.1 | camera shake (respect reduced motion) |
| Peek | 3 m reveal area, tint 0.12, 2 s | look through the door gap |
| Ambient motes | 5 drifting motes | dust particles in light beams |
| Rewind | ui cue | desaturate and scrub effect |
| Overview (Tab) | eases out to the whole level | map screen |

## 3D look tests already made

- Orthographic 45 deg view with Quaternius Modular SciFi MegaKit, Universal Base Characters and Universal Animation Library (all CC0): same sim, view only. Gaps: base characters in underwear (suits as a one-colour repaint), bald heads, no sofa or desk in the kit.
- First person test: head-height camera, pointer lock, exposure meter, guard markers hidden behind walls, edge arrows, minimap on M.
- `packs/art3d`: Poly Haven office props (metal desk, drawer cabinet, bookshelf, school chair, laptop, desk lamp, notepads, binder, potted plant), floor/wall/door textures, a night office HDRI, KayKit rogue character, Quaternius animation library (46 clips).

## 3D style questions

The 2D look is a diagram, not a 3D style. A 3D version needs its own direction (see open-questions-3d.md): stylised low-poly (cheapest, closest to the flat plan's clarity) versus realistic PBR (most expensive). The rules that must survive either way: colour reserved for meaning, interactables stand out by shape and hue, light is readable gameplay, props never mistaken for people or usable things.
