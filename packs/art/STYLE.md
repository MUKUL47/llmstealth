# Art pack style guide (clean flat plan; noir as an alternate look)

Source of truth for numbers: `tokens.json`. Never put a hex value in an icon file; use token names. The approved look is `feel/index.html` (owner, 2026-12-16); it reads every number below from `tokens.json` and the icons, so the C04 renderer can be built from the same data.

## Palette
- Plan: `bg` near-black, `floor` slightly lighter, one faint `floor.grid` line per tile. Rooms get a very dark tint (`room.*`), not a fill colour that competes with objects.
- Walls: one solid light-neutral band per edge wall (`wall.band`) with a slightly darker 0.02 rim (`wall.band.edge`), the lightest structural tone, so room shapes read at a glance. Windows: the same band in `glass` with a `glass.line` hair along the grid line. No glow, no hollow outlines.
- Furniture: every prop has a `material` (see Materials); the old neutral `furniture.*` tokens stay only for anything not yet moved.
- Colour is reserved for meaning: roles (`role.*`), interactables (`interactive.*`), vision (`cone.*`), alert states (`state.*`).
- Saturation stays low (about 45-55%); the brightest colours belong to characters and alerts.

## Materials (`tokens.materials`, owner 2026-12-16: props were grayscale, "no soul")
Each prop and solid device names one material; it draws its body in the material's `fill`, outlines in `edge`, and one detail in `detail`. Colours are `mat.*` tokens: dark, low saturation (validator: at most `maxSat` 0.4, and below `nearSatRatio` x the saturation of any meaning colour within `nearHueDeg` 20 deg: player, guard, cones, interactables), so a prop is found by silhouette and warmth, never mistaken for a character, a cone or a usable thing.
- `wood` warm brown: desks, tables, crates. Grain as two hair lines; papers on top in `mat.paper`.
- `fabric` muted teal: sofa, chairs, partitions (office felt). Cushions a step lighter than the frame.
- `metal` steel blue-grey: shelves, racks, cabinets, bins, terminals, radios.
- `plastic` off-white with a near-black dark: printer, water cooler, desk phone, monitors and keyboards.
- `foliage` sage green on a `clay` pot; `glass` cool blue-grey (cooler bottle, table jug); `cardboard` khaki (shelf boxes); `paper` warm white (sheets).
- Read at a glance: sofa = teal block with two arms, back band and three cushions; bin = small steel disc with a lid handle and a pedal tab; shelf = steel frame with khaki boxes in three bays; rack = near-black tall block with four blades and a lit LED column; table = rounded wood slab with a jug and chairs placed around it; desk = square-cornered 2x1 wood with papers (desk.monitor adds monitor and keyboard).
- Props stay under the lightmap, so in the dark they sink to silhouettes; material colour shows where there is light.
- Shades (`materials.<m>.shades`, owner 2026-12-16: "multiple variants to feel it alive"): wood oak / walnut / ash; fabric slate / moss / rust; metal graphite / olive / putty; plastic beige / graphite / white; foliage fern / olive / teal. Each shade is a full fill/edge/detail set (`mat.<m>.<shade>[.edge|.<detail>]`) under the same saturation rules. A shade belongs to its material: a desk stays wood, only its wood changes.

## Variants (`icon.variants`, owner 2026-12-16)
- Every prop (desks, chair, table, sofa, shelf, plant, bin, printer, cooler, crate, partition, cabinet, terminal, server rack) has 4 looks: index 0 is the icon's `prims`, 1..3 are `variants[k-1]` = `{ name, prims }`. A variant changes the drawing only: a material shade plus small details (laptop, mug, paper stacks, lamp, folder, cushions and throws, pot and plant species, box labels, binders, rack blades and LED pattern). `size`, `body`, `material`, `tags` stay the icon's, so collision, sight and the editor palette never depend on the variant.
- Choice: a map entity may set an integer `variant` (wrapped modulo the count); without it the renderer takes FNV-1a 32-bit of the entity id modulo the count (`ArtSymbol.pickVariant(icon, variant, entityId)`), so maps need no edits and the same map always looks the same. `manifest.json` lists `variants` (the count) per icon.
- Validator: a variant has only `name` and `prims`; its prims pass the primitive and token checks, use a colour of the icon's material or one of its shades, and stay inside the icon footprint (no further out than the base drawing, 0.04 slack).
- Keep fixed anchors fixed across variants: the monitor strip of `desk.monitor`, the screen of `terminal.basic`, the LED column of `server.rack` and the printer LED, since emissive layers draw over them.
- Sheet: `feel/variants.html` (`feel/shots/variants-grid.png`).

## Detection arc (`tokens.detect`; meter numbers belong to content/design/DETECTION.md)
- A ring of radius `arc.radius` 0.45 around each observer, `arc.width` 0.065, filling clockwise from 12 o'clock with the meter. Faint track in the observer family (`detect.track`: guards `state.calm`, camera and drone violet), hair ticks at the stage thresholds (1/3, 2/3).
- Stage look (`detect.stages`): curious `state.curious` with an outline `?`; suspicious `state.suspicious`, solid `?`; alerting goes from amber to `state.alert` across its band, outline `!`; spotted `state.alert`, solid `!`, one pulse (none with reduced motion) and the existing alert ring on the character. The glyph sits just above the ring, never over the role mark; colour is never alone.
- While the observer still sees the player the arc is full strength; during the hold the track is dashed (it still remembers); draining dims the arc to `drainAlpha`.
- Off screen: each observer with a meter above 0 that is off screen gets a small badge at the screen edge (`detect.offscreen`, inset 44 px): a mini ring with the same fill and glyph, and an arrow pointing at the observer. Fullest 4 only.
- Spotted (`detect.spotted`): a soft red edge vignette and one word, SPOTTED, in a dark panel; the mock restarts after `holdS` 2.4 s. The cone of a spotting observer turns `cone.alert`.
- Draw order: arcs after labels, before the HUD, so walls never hide a meter.

## Glow rules
- One global knob: `tokens.glow.global` (0..1, default 0.2: a little glow, owner 2026-12-16). Blur = `maxBlur * global * level`. 0 gives the flat plan, 1 the upper limit. At 0.2 the glow is only a faint edge, so legibility comes from stroke and fill, not blur: character outlines use `lines.char` 0.065, vision cones `light.cone` 0.26.
- Levels: `character` 0.65, `interactive` 0.45, `alert` 1.0, `none` 0.
- May glow: characters, interactive things (doors, hide spots, terminals, vents, cameras), alert marks (`?`, `!`).
- Must not glow: walls, floor, furniture bodies, room labels, grid, decoration, dead/knocked-out/hidden characters.
- Room light comes from the lightmap (see Light); `light.pool` 0.12 is only the flat pool of the icon preview page. Vision cones: see Vision cones; no outline, no glow.
- Glow is a single blurred stroke, never a second halo pass.

## Vision cones (`tokens.cone`, owner 2026-12-16: no visible start or end, blurry on every side)
- Peak alpha `light.cone` 0.26 times two profiles (`ArtSymbol.coneRadial`, `coneAngular`), both smoothstep eased:
  - along the cone (u = distance / range): 0 at the observer, up to 1 at `fadeIn` 0.14, flat, then down from `fadeStart` 0.5 to 0 at the range;
  - across: 1 in the middle, down to 0 at the half angle over the last `edgeSoftDeg` 14 degrees. The cone never draws past the gameplay angle or range; the soft edge sits inside it, where detection is already slower (`angleEdge`).
- Clipped like sight: walls, closed doors, open leaves and tall props for every observer. Ground observers (guards, captains, civilians) also get a soft shade behind low props: the cone keeps `lowShadow` 0.6 there (low props hide only a crouched player). Overhead observers (cameras, drones) ignore low props.
- Rendering in the mock: each cone into a `pxPerTile` 24 layer (radial gradient in the clip polygon, conic gradient as an angular alpha mask), the layer blurred `blurPx` 2 like the lightmap, so wall cuts are soft too. `light.coneInnerR` is no longer used.
- Colours unchanged: guards `cone.guard`, cameras and drones `cone.camera`, any observer at full meter `cone.alert`.

## Line weights (tile units)
`hair` 0.02 (grid, detail) / `thin` 0.035 (furniture, doors, devices) / `normal` 0.05 (characters, slats) / `thick` 0.08 (open door leaf) / `wall` 0.125 (wall thickness, same as `scale.wall.thickness`).

## Scale (tokens.scale; 1 tile = 256 engine units)
Drawn size always equals collision size, so what the player touches is what they see.
- Walls sit on tile edges (map schema v3 `edges`), drawn exactly as they collide:
  - Edge wall: a band `scale.wall.thickness` 0.125 tile (32 engine units) centred on the grid line. Every run end, including the ends at a door gap, extends `scale.wall.endExtend` 0.0625 so corners close square and two runs meeting at a grid point overlap. A 1-tile door gap is therefore 0.875 tile (224 units) clear.
  - Drawing (`structure.edge`): one filled band. Fill `wall.band.edge` grown by `bleed` 0.01 (hides anti-alias seams), then an opaque `wall.band` core inset `coreInset` 0.02 (`coreAlpha` 1). Draw every fill first, then every core, so corners and T-junctions join with no seam and no overlap line; a run end at a door gap shows the darker rim as a clean jamb, and the gap itself is plain floor. Outer walls are the same single band. Validator: core lighter than fill, inset at most thickness/5, opaque.
  - Windows (`structure.window`): a stretch of edge wall with the same 0.125 footprint and collision, filled `glass` with a `glass.line` hair along the grid line; drawn before the wall bands so the neighbouring run ends sit over its ends as jambs.
  - Block tiles (`blocks`: pillars, thick outer mass, void): solid `wall.band` over the whole tile; faces that touch floor get a `wall.band.edge` rim `rimWidth` 0.02, so a block reads like a wide edge wall.
  - Doors are edge pieces on a 1-tile gap: `door.basic` / `door.locked` drawn at the gap centre, `scale.door.thickness` 0.125 (same as the wall). Open: the leaf is a `thick` line of length `structure.door.leafLength` 0.95 from the hinge end (local -x), standing across the floor; the swing arc is a dashed hair arc at `arcAlpha` 0.45. An open leaf blocks light and sight like a short wall (`openLeafBlocksLight`).
  - Replaces the old 0.14 face band inside wall tiles (Chapter 3 demo, `shots/old-style.png`); owner 2026-12-16 disliked its hollow double lines.
- Player: drawn diameter 0.7 = collision radius 0.35. The marker circle radius is `scale.player.markerRadius` 0.32 plus half the `char` outline (0.0325), so the outer edge is 0.3525. The facing tick reaches 0.52.
- NPCs (guard, civilian, captain, VIP, operator): diameter 0.6 = collision radius 0.3; `scale.npc.markerRadius` 0.27. Drone footprint `scale.drone.diameter` 0.7 (rotors included).
- The player is deliberately a little larger than NPCs (0.7 vs 0.6) so it is found at a glance without extra colour.
- Props: each prop, device and item icon carries a `body` the engine reads (also copied into `manifest.json`):
  - `solid` (blocks movement), `blocksSight` (blocks guard sight and cones), `box` [w, h] in tiles, unrotated, centred on the icon.
  - `box` = icon `size` minus `scale.prop.inset` 0.04 per side, so a player brushing a prop looks like touching it. Where the drawn icon includes a part that does not block, `base` replaces `size`: no icon uses it now (desk.basic moved to a whole-tile 2x1 footprint like the engine, chair separate).
  - Height tag, one of: `blocks-sight` (tall: partition, shelf, server rack, cabinet), `low` (solid, see over it: desk, table, chair, sofa, crate, plant, printer, cooler, terminal, radio base), `flat` (not solid: wall devices, desk phone, pick-ups). The validator checks tag, flags and box agree.
  - Ceiling light ignores all furniture; only walls, blocks, closed doors and open leaves stop it.
- Pick-up items (keycard, about 0.4x0.28) are smaller than any character and always glow `interactive`.
- Corridors are at least `scale.corridorMin` 1 tile physically (a 0.7 player passes a 0.875 clear gap); the level standard is 2 (see Density).
- Camera: `scale.tilePx` 64 px per tile at 1x is the default zoom; a room of 12x9 tiles is 768x576 px.

## Looks (`tokens.look`, owner 2026-12-16: the flat plan reads better than the dark neon)
- The top-level token groups ARE the default look, `plan`, so a renderer that only reads them draws the plan. `look.preset` names the active look; `look.presets.<name>` is a patch deep-merged over the top-level groups (objects merge, arrays and values replace). `plan` is the empty patch.
- `plan` (default): rooms evenly lit and readable; light is information. Dark floor gets a gentle cool tint (`light.ambient` [188, 196, 220]) plus the dark hatch; light pools are a subtle lift (`wash` 0.14); props keep their material colour everywhere.
- `noir` (alternate): the earlier night look: `ambient` [46, 52, 70], `wash` 0.3, no hatch, dark `wall.fill` bands with a `wall` core.
- The mock's `O` key (gamepad Y) cycles the presets; `?look=noir` picks one in the URL. The validator checks every preset merged over the base.

## Light (gameplay first, mood second)
Light is a game rule the player reads, not decoration. Tokens: `tokens.light`. Presets change only how light looks, never `lightAt`, bands or falloff.
- Base: the whole floor is multiplied by `light.ambient` (plan: a gentle cool tint; noir: near-black blue). Each light adds to two low-resolution maps (`lightmapPxPerTile` 32, blurred `blurPx` 3 for soft shadow edges):
  - mask (near-white `maskTint`), composited with multiply: it decides how dark a place is;
  - wash (the light's colour desaturated by `desat` 0.4 toward `desatTo`, scaled by `wash`), composited with screen: the only source of colour, and never the hue of a cone.
- Dark hatch (`light.darkHatch`): diagonal `hair` lines in `dark.hatch` at `alpha` 0.3, every `spacing` 0.25 tile at 45 deg, exactly over the DARK band. A third map holds gameplay light / `bands.dark` as alpha (same lights, polygons and falloff as `lightAt`, mood lights excluded, sampled not stop-clamped); the hatch is cut out by it, so it shows where light < `bands.dark` and fades in just below that edge. Drawn with the floor texture, under props, so it marks the floor and not the furniture. `alpha` 0 turns it off (noir).
- Falloff: piecewise linear through `falloff` stops [0, 1], [0.45, 0.5], [1, 0] of the light radius. The gameplay level `lightAt` uses the same curve, so what looks lit counts as lit.
- Bands (HUD meter and rules): DARK below `bands.dark` 0.15 (hidden), DIM below `bands.lit` 0.4 (seen up close), LIT otherwise. Sight range = range x (0.3 + 0.7 x light) (design rule, owner 2026-12-16).
- Ceiling lights are cast as visibility polygons against `light.blockers`: edges, blocks, closed doors and open door leaves. Furniture does not cast light shadows.
- Flicker presets (`light.flicker`): `steady`; `screen` (noise, 6 Hz steps); `buzz` (a tired tube's hum); `dying` (steady, then short drops in a 4.3 s cycle). A level light names a preset.
- Mood only, never counted by `lightAt`: screens (`light.mood.screen`), rack LEDs (`light.mood.rackLed`) and the player's own faint glow (`light.mood.playerGlow`). They colour the dark, they never expose the player.
- Never darkened: characters, vision cones, noise rings, doors, walls, interactables and labels draw after the lightmap. Only floors and non-interactive props sit under it.

## Draw order (`tokens.draw.order`)
1. `bg`; 2. `floor.tint` (`room.*`); 3. `floor.texture` (`floors.byRoom` picks the preset), then the dark hatch (needs the lightmap computed first; no layer id of its own); 4. `props.under`: props without the `interactive` tag; 5. `light.multiply` (mask); 6. `light.screen` (wash); 7. `emissive`: monitor strips, rack LEDs, exit sign (drawn bright on top of the dark); 8. `blocks`; 9. `edges`; 10. `doors`; 11. `props.over`: icons tagged `interactive` (`draw.overLightTag`), at `overLightAlpha` 0.85 so they stay findable in the dark; 12. `cones`; 13. `noise` rings; 14. `characters` (with state marks); 15. `labels`; 16. `detect.arcs`; 17. `hud`.

## Floors (`tokens.floors`)
Room tint (`room.*`) plus one texture preset per floor kind; the alpha values are the texture contrast and stay below 0.06 so floors never compete with props. Textures are seeded, so the same map always looks the same. `texPxPerTile` 64.
- `carpet` (offices): fine specks plus a faint diagonal weave, repeat 4 tiles.
- `tile` (corridors, lounge, vault): 2x2 cells per tile, hair grout lines.
- `raised` (server rooms): one panel per tile with corner bolts.
- `concrete` (storage, stairwell, workshop): soft blotches, dark pits, one hairline crack, repeat 4 tiles.
- `restroom` reuses `tile` on a cool teal-grey tint (`room.restroom`); `lobby` reuses `carpet` on a warm stone tint (`room.lobby`). Both stay as dark as the other room tints; the tint alone tells them apart, so the engine needs no new texture preset.

## Labels, HUD meter, noise
- Room labels (`tokens.label`): uppercase, 0.28 tile, `text.dim`, bottom-left of the room inset [0.25, 0.42]; no glow; drawn above characters.
- Light meter (`tokens.hud.lightMeter`, screen pixels): 5 segments 11x10 px, gap 3, lit segments `interactive.use`, off `wall.fill`, then "LIGHT  DARK/DIM/LIT" in 12 px `text.label` (`state.hidden` when hidden), on a `bg` panel at 0.8. UX owns placement in the final HUD.
- Noise ring (`tokens.noise.ring`): hair circle in `state.calm`, alpha 0.5 fading to 0 over 0.9 s while it grows from 0.4 tile at 3 tiles/s. No fill, no glow.

## Density (from the level side)
- Rooms 5 to 14 tiles a side (`density.roomSide`); corridors 2 tiles wide (`density.corridorWidth`); a solid prop every 2 to 3 tiles along any walk line (`density.propEvery`), so cover is never more than a few steps away.
- Tall props split big rooms into sight lanes (partitions between desk rows, shelves in storage); low props give shape and movement blocking without hiding.

## What makes it alive
- Pools of light with readable dark between them (hatched in plan, near-black in noir), and soft shadows cut by walls and door leaves.
- A tired tube buzzing and a dying one blinking; a light switch that turns a whole room dark.
- Monitor strips and rack LEDs flickering in the dark, an exit sign, a printer's blinking LED.
- Guards that pace and look around, a camera that sweeps, a civilian who glances up now and then.
- Noise rings when running; the light meter answering every step.
- Floor texture that changes with the room, and enough props that no stretch of floor is empty.

## Readability
- Furniture is lighter than the floor and outlined; characters are dark-filled circles with a bright outline, so they always pop.
- Role colours: player green, guard red, civilian lavender, captain orange, VIP pink, operator gold; none shares a hue with amber (interactable) or cyan (tech). Drone silver `role.drone` is the machine colour. Cameras are violet (`device.camera`, `cone.camera`), moved off amber/orange so a camera cone never reads as a guard cone; drone cones reuse the violet machine-vision cone.
- Role = outline colour + one mark: guard square, civilian dot, player arrow. Every character has a facing tick at +x.
- Crouch (player icon state `crouch`, drawn while the crouch button is held): the body shrinks to radius 0.235 with a dark under-stroke under the role outline (a clear edge at the smaller size), a faint role-colour hair ring stays at the 0.33 footprint (collision is unchanged), the facing tick shortens to 0.38. Hidden (DARK) still fades it to the hidden alpha. Crouching hides from ground observers behind low props only; cameras and drones still see over them (DETECTION.md, Stance and vantage).
- State is data (`states.json`): suspicious `?`, alert `!` + ring, knocked out grey with x, dead dim with red x, hidden faint dashed, disguised wears another role colour with a dashed ring in the true colour. State marks stay upright when the body turns.
- Icons are drawn at +x facing, in tile units; the instance rotation turns them.
- Anything interactive uses amber (`interactive.use`), locked is red, tech is cyan, hide spots pale blue. Do not reuse these colours for decoration.

## Icon ids for the editor palette
Props: `desk.basic` (2x1 desk, papers, no chair), `desk.monitor` (2x1 desk, monitor on the back edge, no chair: place `chair.basic` beside it), `bin.waste` (0.45 round lidded bin), `table.basic` (separate conference table, not an alias), `chair.basic`, `crate.small`, `plant.pot`, `phone.desk`, `cabinet.hide`. Devices: `terminal.basic`, `server.rack`, `keycard.reader`, `light.switch`, `lamp.ceiling`, `fuse.box`, `alarm.panel`, `radio.base`, `camera.cctv`. Items: `keycard.basic` (pick-up card, tech cyan), `document.basic` (cheque stub book: paper body, amber binding strip and outline, dashed perforation, a stub and two text lines), `note.readable` (sticky note: paper square with a folded corner, a tape strip and three text lines, amber outline). Items are flat, non-solid and glow `interactive`. Structure: `door.basic`, `door.locked` (edge pieces), `stairs.basic`, `vent.floor` and `vent.wall` (grille with diagonal slats). Markers: `player.spawn` (dashed player outline). Characters: `player.basic`, `guard.basic`, `civilian.basic`, `drone.basic` (rotor quad, silver, circle family).

## Editor-only markers (tag `editor-only`)
- `lamp.ceiling` and `player.spawn` are drawn in the editor and in debug overlays only, never in play. In play a ceiling lamp is shown by its own light pool; drawing a fixture on top would add a fake landmark and clutter the pools. The lamp marker is flat (not solid, no sight block), small (0.6 tile), neutral grey with a dim warm centre and no glow, so a grid of lamps stays quiet under the editor's light preview. The editor may tint the centre disc with the instance's `light.color`.
- The renderer skips any icon tagged `editor-only` when it draws play.

## Do / don't
- Do add a new asset as one data file; reuse existing token names; keep detail to 3-8 primitives.
- Do keep icons legible at 1 tile (about 40-56 px).
- Don't use hex, gradients or images in icons; don't add glow to a prim just because it looks nice; don't invent a colour: add a token.
- Don't copy names, shapes or levels from existing games.

## Feel mock on engine maps (`feel/index.html?map=<name>`)
- Serve the project root, open `/packs/art/feel/?map=harbour-full` (or `harbour-4`). Without `?map` the hand-made layout loads. A map or asset that cannot be fetched shows the reason and the serve command on screen.
- Reads map schema v3 floor 0: rooms (label, rect) with the zone of the same id for the kind (tint `room.<kind>`, texture `floors.byRoom`); edges (`blocks: "move"` = glass: collides, light and sight pass); entities by asset from game/packages/content-base/src/assets (with `extends`), icon = `editor.palette.icon`.
- Placement as the engine view: characters on the tile centre; edge solids (doors, partitions) on their grid line; tile props centred on their footprint, w/h swapped at 90/270. Lamps become light pools (radius units / 256, colour token, intensity / 100, flicker, on, group); `switch.group` on a switch toggles its group with E. Editor-only icons are not drawn; `player.spawn` sets the start.
- Guards follow their map routes (pause ticks / 20 s, face, pingpong or loop) over the tile grid, so legs go round walls and tile solids. A guard with `role.kind` captain uses the captain observer numbers and the `role.captain` colour. Civilians stand and glance.
- Detection mirrors content/design/detection.json v2 (close-range curve, motion table, vantage, crouch, vigilance).
