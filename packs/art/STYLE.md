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
- Engine (critic round 2 A14): cones draw after the light and before blocks, walls, doors and items, so a wall always sits on top of a cone. Each cone goes into one scratch canvas at `pxPerTile` 24 (radial gradient in the clip quads, a soft near core, a conic-gradient angular mask), then back with smoothing; no rim except on the alert cone.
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
- `plan` (default): rooms evenly lit and readable; light is information. Dark floor gets a gentle cool tint (`light.ambient` [188, 196, 220]) plus the dark style (`light.dark`, default `fog`); light pools are a subtle lift (`wash` 0.14); props keep their material colour where there is light.
- `noir` (alternate): the earlier night look: `ambient` [46, 52, 70], `wash` 0.3, dark style `none` (its ambient is already near black), dark `wall.fill` bands with a `wall` core.
- The mock's `O` key (gamepad Y) cycles the presets; `?look=noir` picks one in the URL. The validator checks every preset merged over the base.

## Light (gameplay first, mood second)
Light is a game rule the player reads, not decoration. Tokens: `tokens.light`. Presets change only how light looks, never `lightAt`, bands or falloff.
- Base: the whole floor is multiplied by `light.ambient` (plan: a gentle cool tint; noir: near-black blue). Each light adds to two low-resolution maps (`lightmapPxPerTile` 32, blurred `blurPx` 3 for soft shadow edges):
  - mask (near-white `maskTint`), composited with multiply: it decides how dark a place is;
  - wash (the light's colour desaturated by `desat` 0.4 toward `desatTo`, scaled by `wash`), composited with screen: the only source of colour, and never the hue of a cone.
- Dark areas (`light.dark`, owner 2026-12-16: "the diagonal lines in closed dark areas: not a fan"). A third map holds gameplay light / `bands.dark` as alpha (same lights, polygons and falloff as `lightAt`, mood lights excluded, sampled not stop-clamped), blurred by the style's `softPx` (lightmap pixels): that blur is the soft edge. The style is filled over the map and cut out by this map, so it shows only where light < `bands.dark` and fades in just below that edge. `light.dark.style` picks one of `light.dark.styles`:
  - `night` (default since critic round 2, owner Q2: dark about half as bright as lit): `dark.night` near-black at `alpha` 0.4, `softPx` 9, over `ambient` [186,192,214]. The validator requires lit/dark luma >= `litRatioMin` 2 for every room tint.
  - `fog` (default until round 2): `dark.fog` cool navy at `alpha` 0.5, `softPx` 9. Chosen because the hidden zone reads as its own place (cool, the `state.hidden` family) while props stay readable enough to plan a route; the warm light pools and the cool dark make the rule legible without any pattern.
  - `shade`: `dark.shade` near-black at 0.45, `softPx` 7. Plain deep darkness; props sink to silhouettes.
  - `grain`: desaturate by `desat` 0.7 (saturation blend), `dark.shade` at 0.38, then a fine `dark.grain` dot (one jittered 1 px dot per `spacing` 0.125 tile, `dotAlpha` 0.22).
  - `hatch`: the old diagonal `hair` lines in `dark.hatch`; kept only as an option (cheap), never a default.
  - `none`: nothing (noir).
  - `layer`: `props` = drawn after the lightmap, over floors and low props (walls, doors, interactables, cones and characters draw after it); `floor` = under the props, with the floor texture (hatch only).
  - Mock: `L` cycles the styles live, `?dark=<style>` picks one in the URL. Sheet: `feel/shots/dark-options.png`.
- Falloff: piecewise linear through `falloff` stops [0, 1], [0.45, 0.5], [1, 0] of the light radius. The gameplay level `lightAt` uses the same curve, so what looks lit counts as lit.
- Bands (HUD meter and rules): DARK below `bands.dark` 0.15 (hidden), DIM below `bands.lit` 0.4 (seen up close), LIT otherwise. Sight range = range x (0.3 + 0.7 x light) (design rule, owner 2026-12-16).
- Ceiling lights are cast as visibility polygons against `light.blockers`: edges, blocks, closed doors and open door leaves. Furniture does not cast light shadows.
- Flicker presets (`light.flicker`): `steady`; `screen` (noise, 6 Hz steps); `buzz` (a tired tube's hum); `dying` (steady, then short drops in a 4.3 s cycle). A level light names a preset.
- Mood only, never counted by `lightAt`: screens (`light.mood.screen`), rack LEDs (`light.mood.rackLed`) and the player's own faint glow (`light.mood.playerGlow`). They colour the dark, they never expose the player.
- Never darkened: characters, vision cones, noise rings, doors, walls, interactables and labels draw after the lightmap. Only floors and non-interactive props sit under it.

## Shadows (`tokens.shadow`, owner 2026-12-17)
Two kinds. Contact shadows are polish and carry no meaning. Lamp shadows (later) are gameplay and must match the sim.

### Contact shadows (`shadow.contact`), drawn now
A small, soft darkening at the foot of props, along both sides of walls, and under characters, so things sit on the floor instead of looking like stickers.
- Not directional: no offset, no angle (the validator rejects either). Indoors at night with many lamps there is no sun to cast from.
- Colour `shadow.ink` (near-black; `bg` was too close to the floor tints to read). Shape: the prop's collision `body.box` (already rotated) grown by `spread`, rounded, blurred by `blur` (tiles; canvas blur sigma = blur x pxPerTile). The box sits `scale.prop.inset` 0.04 inside the drawn icon, so `spread` must exceed 0.04 (validator) or the shadow hides under the prop; a tight blur keeps the darkest part at the foot.
- Height class from the icon tags (`heightTag`): `flat` (floor items, wall devices, pick-ups) alpha 0, nothing drawn; `low` (desk, chair, table, sofa, crate, plant, printer, cooler, terminal, radio) alpha 0.3, spread 0.1, blur 0.05; `tall` (`blocks-sight`: cabinet, shelf, server rack, partition, later vending machines) alpha 0.35, spread 0.13, blur 0.07.
- Wall foot (`wallFoot`): an ambient-occlusion band on both faces of every wall run and window, `width` 0.1 tile beyond the face, alpha 0.28, blur 0.06. It grows across the wall only. Door gaps are excluded: the clear span of every door gap (between the jambs, from `endExtend` to 1 - `endExtend`) is cleared after the blur, so a doorway is plain floor.
- Classes combine by max, never by stacking: each class is one filled path (touching desks do not double up), and wall foot, low and tall take the per-pixel maximum.
- Light reduces it (`litReduce` 0.3): shown alpha = alpha x (1 - 0.3 x light), light = gameplay light 0..1 (same lights, polygons and falloff as `lightAt`, steady intensity so flicker never makes shadows pulse; mood lights excluded). In the dark the shadow is also crushed by the lightmap multiply and the fog, so the drawn darkening is about 10-15% at a prop's foot there, never a dark patch.
- Characters (`character`): a round radial shadow, radius 1.12 x the marker radius (crouch radius when crouched), flat to `core` 0.45 then to 0, alpha 0.32 x (1 - litReduce x light at the character); the drone x0.5 (it hovers). Bodies on the floor get none.
- Strength cap: every alpha is at most `maxAlpha` 0.35, and the validator keeps `maxAlpha` below the active DARK style alpha (fog 0.5), so a shadow is always weaker than the hidden-area marking and nobody reads it as a place to hide.
- Draw order: `shadow.contact` after `floor.texture` (and a floor-layer dark style), before `props.under`, so it sits under every prop and under the lightmap.
- Cost: baked once per map into a map-sized layer at `pxPerTile` 32; the light reduction is rebaked only when a switch group or a door changes the light. Per frame: one drawImage plus one small radial gradient per visible character.
- Mock: `H` toggles on/off, `?shadow=0` starts off. Sheets: `feel/shots/shadow-<scene>-sheet.png` (open-plan, corridor, server, harbour-full; off left, on right).

### How render ports it (render-canvas2d)
1. On floor load (and on look change), build the shadow layer: for each entity with an icon, class = `heightTag` lookup on its tags; skip `flat`. Fill its `body.box` (tiles, rotated with the instance, as collision) grown by `spread` into one path per class; blur per class; read back and take the max with the wall-foot pass (wall edge rects from the same edge geometry the walls draw, grown by `width` across, door gap clear spans cleared after the blur). Write `bg` RGB with that alpha.
2. Rebake the lit copy when lights change (switch, door, a light turned on or off): the shadow layer, then `destination-out` the gameplay light map (render-api `CastLight` polygons, falloff stops, intensity without flicker, blurred `light.blurPx`) at `litReduce`.
3. Each frame, between `floor.texture` and `props.under`: draw the lit copy over the floor, then one radial gradient per visible character using the senses light level at its position.
4. Props moved at run time (thrown items) are flat and need no rebake; a moved solid prop needs a rebake.

### Lamp shadows (`shadow.lamp`), later, not drawn yet
A shadow cast by a lamp says "less light here". It must only ever show light the sim really counts, so a shadow that looks dark IS dark (same rule as Light: what looks lit counts as lit).
- Source: the senses light, not a separate art light. `senses.lightAt(world, floor, x, y)` returns permille 0..1000 from every on, non-mood light, blocked by `sightBlocked` (walls, closed doors and tall solids per the occupancy grid), lamp position snapped to its tile centre, the same falloff table.
- Render builds a light grid from it: sample `lightAt` at `gridPx` points per tile (2 or 4; centre of each cell) over the visible floor, store 0..1, rebuild only on light change (switch, door, lamp state, a tall prop moved). Upload as a low-resolution image, bilinear, blurred by `light.blurPx`.
- Draw: replace the art light mask with this grid where lamp shadows are on: multiply the floor and low props by `ambient + (1 - ambient) x grid`. Tall props then shadow exactly where the sim says, because the sim already stops light at tall solids. Nothing else may darken the floor in a lamp's direction.
- Today the art lightmap ignores furniture while the sim stops light at tall props, so behind a shelf the sim can be darker than it looks. Lamp shadows from the grid close that gap; until then contact shadows stay non-directional and weak.
- Low props do not stop light in the sim, so they cast no lamp shadow; only their contact shadow shows.
- Validator, when added: lamp shadows have no own alpha or colour; they come only from the grid, and the HUD light band must agree with the grid at the player position.

## Draw order (`tokens.draw.order`)
1. `bg`; 2. `floor.tint` (`room.*`); 3. `floor.texture` (`floors.byRoom` picks the preset), then a `floor`-layer dark style (hatch; needs the lightmap computed first; no layer id of its own), then `labels` (floor stencils), then `shadow.contact` (see Shadows); 4. `props.under`: props without the `interactive` tag, then `decals` (bottle shards); 5. `light.multiply` (mask); 6. `light.screen` (wash), then a `props`-layer dark style (fog, shade, grain); 7. `emissive`: monitor strips, rack LEDs, exit sign (drawn bright on top of the dark); 8. `blocks`; 9. `edges`; 10. `doors`; 11. `props.over`: icons tagged `interactive` (`draw.overLightTag`), each as halo, lift plate, ping, then the icon at `overLightAlpha` 1 (see Interactables); 12. `cones`; 13. `noise` rings, then `fx.ground` (dust, landing puffs, device pulses) and `bodies` (down poses, drag grips); 14. `characters` (with state marks), then `fx.air` (thrown items and their shadows, pickup pops, unlock flash, the spotting observer's ring); 15. the prompt brackets of the faced target; 16. `detect.arcs`; 17. `hud` (the prompt card is a DOM overlay above it).

## Interactables (`tokens.interactive`; owner 2026-12-16 "a keycard on a table is not distinguishable"; critic F20 2026-12-17 "every interactable is the same glowing amber square")
Anything the player can use gets one treatment layer that props never use. Each purpose has its own class: a silhouette (the icon itself plus a small badge) and a hue. Amber and red belong to danger only (cones, alert, guards).
- Classes (`classes`, first match wins; `dynamic` ones come from the mission, before any tag):

| class | how it matches | colour | badge | emphasis |
|---|---|---|---|---|
| objective | items of the current mission step; the exits once the step is `escape` | `interactive.objective` #fbf8f0 near-white | filled diamond | current |
| optional | items of an unfinished optional step | `interactive.objective` | outlined diamond | quiet |
| exit | the level's exits (`design.json` `exits`) | `exit` #c8f5d2 pale green | door with an arrow out, plus an EXIT stencil unless an exit-sign lamp sits within 2.5 tiles | normal |
| key | tags access, key: keycard, reader | `interactive.key` #4fe3e8 cyan | notched card | normal |
| switch | tags light, power, alarm, hackable: light switch, fuse box, alarm panel, terminal | `interactive.tech` #6a8cff blue | toggle pill | normal |
| lure | tags throwable, noise: coin, printer, phone, radio | `interactive.lure` #75f0b3 mint | sound waves | normal |
| doc | tags readable, document, note | `interactive.doc` #c9d3e0 paper grey | folded sheet | quiet |
| hide | tag hide: cabinets | `interactive.hide` | none | fixture |
| use | anything else interactive: doors, stairs, vents | `interactive.use` #408abf steel blue | none | fixture |

- Icons carry the class silhouette and colour: keycard is a card with a cut corner and a chip; the note is a sheet with a folded corner (no amber tape); the switch is a plate with a toggle lever. Server racks, monitors and rack LEDs no longer use interactive colours (`light.server`, `state.calm`): 30 racks must not look like 30 keys.
- Emphasis (`emphasis`): only `current` may breathe and ping, and every other level's halo alpha stays under half of it (validator).
  - `current`: halo 0.42 tile at 0.75, breath, ping, lift plate, badge at full alpha. One call to action on screen.
  - `normal`: halo 0.18 at 0.28, static, lift plate, badge 0.9.
  - `quiet` (notes, optional items): no halo, lift plate, icon at 0.8, badge 0.55. Six notes in a room read as paper, not as six targets.
  - `fixture`: halo 0.1 at 0.14, no badge.
- Badge (`badge`): `shapes.<class>` prims in tile units, `$c` = the class colour; drawn upright (never rotated with the item) on a `plate` disc r 0.15 at 0.85, offset [0.22, -0.26] scaled by the item radius, so it never covers the item. Overview zoom scales badges by `scale.overview.badgeScale` 1.6 and items by `itemScale` 1.25.
- Target rack (F24): a rack that is the current objective draws its LEDs steady in `interactive.objective`.
- Halo, lift and ping drawing are unchanged: radial gradient in the class colour flat to `haloCore` then 0, `haloBlend` screen, drawn after the lightmap; lift plate `bg` 0.8 with a soft edge; ping ring every 3.6 s for 1.1 s growing 0.45 tile; phase from the entity id. Reduced motion: no breath, no ping.
- The prompt card name and the faced-target brackets: name in the target's class colour (doors: `interactive.use`, locked `interactive.locked`); brackets `hud.text`.
- Validator (`checkClasses`): every class colour stays at delta E >= `cvd.dangerMinDE` 18 from `cone.guard`, `cone.alert`, `state.suspicious`, `state.alert`, `role.guard` under normal vision and full protan, deutan and tritan (Machado 2009, CIE76, same method as QA), in every detection palette; >= `softMinDE` 10 from player, camera, civilian and the wall band; classes differ by >= `classMinDE` 15 for normal vision; contrast >= 4.5 on the floor and >= 3 on a lit floor (#3f3424, QA sample); one badge per class; no two meanings share a hex.
- Why within-class hue is not checked under colour blindness: a search over the whole hue wheel finds no 7 colours that stay 10 apart under all three dichromacies and also clear the danger colours. Shape carries the class; hue keeps the family off danger.
- Sheets: `feel/shots/r1-art-before-*.png` and `r1-art-after-*.png` (c1-l1, c1-l2, harbour-full), with `-protan`, `-deutan`, `-tritan` simulations.

## Action prompts in the feel mock (`tokens.interactive.prompt`; rules and card from packs/ui/PROMPTS.md)
- Target: the nearest interactable within its `interactable.range` (map asset, else `reachTiles` 1.3) and within `facingDeg` 60 of the player's facing, or stood on (`standOn` 0.45). E (pad bottom face) runs that target's first verb; the card shows exactly that, so a button on the card always does something.
- Card: a copy of the UX card look (`packs/ui/prompts`): name in caps in the target's class colour + state word, keycap glyph (pad: neutral dot diamond), verb label from `packs/ui/data/verbs.json` (state labels for switches), tag "3.0 s" for verbs of 30 ticks or more, 16-segment hold ring that fills over the verb's ticks. A locked door shows a greyed row with a lock icon and the reason, no button. Placed right / top / left / bottom of the object (`gapPx` 14), kept on screen and off the player, keeps its side.
- Brackets: four `bracket.color` corners (`px` 2 screen px, `len` 0.14, `pad` 0.07 tile) around the faced target, shown with the card.
- Verbs the mock cannot simulate (read, hide, hack, use) run their ring, then say so in a toast; take removes the item; doors and switches work.
- Sheet: `feel/shots/prompt.png`.

## Floors (`tokens.floors`; critic F21 2026-12-17 "rooms read as a floor-plan printout")
Room tint (`room.*`) plus one texture preset per floor kind, then wear and a wall trim. Every texture alpha stays at or below `maxAlpha` 0.09 (validator), so floors give material and place but never compete with cones, rings, prompts or props. Textures are seeded, so the same map always looks the same. `texPxPerTile` 64.
- `carpet` (offices, lobby): dark tuft rows every 6 px (`rowAlpha` 0.07), a diagonal weave every 4 px (0.03), lint specks; repeat 4 tiles.
- `tile` (corridors, lounge, vault, restroom): 2x2 cells per tile, each cell a slightly different shade (`cellShade` 0.025), dark grout, a faint lit bevel on the top-left of each cell; repeat 4 tiles so the shading does not visibly repeat.
- `raised` (server rooms): one plate per tile with corner bolts; one plate in five is a perforated airflow panel (5x5 holes); repeat 5 tiles.
- `concrete` (storage, stairwell, workshop): soft blotches, pits, two hairline cracks, a saw-cut joint every 4 tiles.
- Wear (`wear`): a radial darkening of `alpha` 0.1 within `doorR` 0.9 tile of every door gap, and a soft darker lane (`pathAlpha` 0.05, 60 % of the width) down every corridor. Colour `floor.wear` (black).
- Trim (`trim`): a skirting band `width` 0.05 tile in `wall.trim` (alpha 0.9) along both faces of every wall run, with a `wall.band.edge` hair at its outer edge (0.5). Drawn with the floor, under props and the lightmap.
- `restroom` reuses `tile` on a cool teal-grey tint; `lobby` reuses `carpet` on a warm stone tint.
- Lamp pools: `light.office` #e3a95a (warmer), `light.wash` 0.17 and `pool` 0.13 (crisper lift).
- Metal props a step lighter (`mat.metal` #313c4c, edge #8698b0), so racks and shelves separate from the server floor.
- Characters at overview: `scale.overview.charScale` 1.15, applied in proportion to how far the camera has zoomed out (0 at play zoom, full at the Z overview fit).

## Labels, HUD meter, noise
- Room labels (`tokens.label`, owner 2026-12-17: names on top of the map "make no sense") are floor stencils: uppercase, 0.28 tile, `text.dim` at `stencil.alpha` 0.55 (0.9 in the Z overview), no glow, drawn with the floor under every prop and under the lightmap, so a name never sits on an object, a character or a prompt. One per zone: the pieces of an L-room share one name, with any " (n)" suffix dropped. Placement: the biggest piece of the zone first, the free spot nearest its bottom-left inset [0.25, 0.42], on a `step` 0.25 grid, at least `pad` 0.3 from the room edge, clear of every prop's icon box grown by `clear` 0.12, of door gaps (0.9 around the gap centre) and of the spawn. No free spot: no name. No "(lights off)" suffix: the dark shows it.
- HUD (`tokens.hud`, screen pixels, the packs/ui kit): panels `hud.panel` at 0.92 with a 1 px `hud.line` border, radius 10, padding 12, row 24, margin 16; text 14 px (16 for the objective), caps labels at 650 weight with 1.1 px tracking. Text colours `hud.text` / `hud.textDim`; the validator checks every HUD text and stage colour for 4.5:1 on the panel composited over a wall band. Panels hug their content (rows are measured first).
  - Top left: OBJECTIVE, the objective with a ring (open) or a check (done), KEYS with one cyan chip per key in the inventory, then the map line.
  - Bottom left: stage row (glyph, stage word from `hud.stageWords`, 3 pips from `detect.stages.<id>.pips`), light row (5 segments 12x12, LIGHT, band word, hint, CROUCHED chip), and in the mock a mono tuning line while seen.
  - Top right: controls. UX owns final placement.
- Noise ring (`tokens.noise.ring`): hair circle in `state.calm`; grows from `r0` 0.3 to the sound's own radius (hearing `sources` / distraction `soundRadius`), ease out, over `lifeBase` 0.4 s + `lifePerTile` 0.12 s per tile, alpha 0.5 x `alphaByLevel` (level 0: 0.3, 25: 0.55, 100: 1), fading to 0. Silent sources (crouch steps) draw nothing. No fill, no glow.

## Density (from the level side)
- Rooms 5 to 14 tiles a side (`density.roomSide`); corridors 2 tiles wide (`density.corridorWidth`); a solid prop every 2 to 3 tiles along any walk line (`density.propEvery`), so cover is never more than a few steps away.
- Tall props split big rooms into sight lanes (partitions between desk rows, shelves in storage); low props give shape and movement blocking without hiding.

## What makes it alive
- Pools of light with readable dark between them (cool fog in plan, near-black in noir), and soft shadows cut by walls and door leaves.
- A tired tube buzzing and a dying one blinking; a light switch that turns a whole room dark.
- Monitor strips and rack LEDs flickering in the dark, an exit sign, a printer's blinking LED.
- Guards that pace and look around, a camera that sweeps, a civilian who glances up now and then.
- Noise rings when running; the light meter answering every step.
- Floor texture that changes with the room, and enough props that no stretch of floor is empty.

## Readability
- Furniture is lighter than the floor and outlined; characters are dark-filled circles with a bright outline, so they always pop.
- Role colours: player green, guard red, civilian lavender, captain orange, VIP pink, operator gold. Interactables are a cool family (cyan, blue, mint, paper, white), off the warm danger family. Drone silver `role.drone` is the machine colour. Cameras are violet (`device.camera`, `cone.camera`), moved off amber/orange so a camera cone never reads as a guard cone; drone cones reuse the violet machine-vision cone.
- Role = outline colour + one mark: guard square, civilian dot, player arrow. Every character has a facing tick at +x.
- Crouch (player icon state `crouch`, drawn while the crouch button is held): the body shrinks to radius 0.235 with a dark under-stroke under the role outline (a clear edge at the smaller size), a faint role-colour hair ring stays at the 0.33 footprint (collision is unchanged), the facing tick shortens to 0.38. Hidden (DARK) still fades it to the hidden alpha. Crouching hides from ground observers behind low props only; cameras and drones still see over them (DETECTION.md, Stance and vantage).
- State is data (`states.json`): suspicious `?`, alert `!` + ring, knocked out grey with x, dead dim with red x, hidden faint dashed, disguised wears another role colour with a dashed ring in the true colour. State marks stay upright when the body turns.
- Icons are drawn at +x facing, in tile units; the instance rotation turns them.
- Interactables use their class colour (see Interactables); locked doors are magenta `interactive.locked` #c95ce8 (no longer the guard red); hide spots pale blue. Do not reuse these colours for decoration.

## Icon ids for the editor palette
Props: `desk.basic` (2x1 desk, papers, no chair), `desk.monitor` (2x1 desk, monitor on the back edge, no chair: place `chair.basic` beside it), `bin.waste` (0.45 round lidded bin), `table.basic` (separate conference table, not an alias), `chair.basic`, `crate.small`, `plant.pot`, `phone.desk`, `cabinet.hide`. Devices: `terminal.basic`, `server.rack`, `keycard.reader`, `light.switch`, `lamp.ceiling`, `fuse.box`, `alarm.panel`, `radio.base`, `camera.cctv`. Items: `keycard.basic` (pick-up card with a cut corner, key cyan), `coin.basic` (thrown coin, a pickup once landed), `bottle.basic` (thrown, never on the floor: it breaks into shards), `document.basic` (cheque stub book: paper body, paper-grey binding strip and outline, dashed perforation, a stub and two text lines), `note.readable` (paper sheet with a folded corner and three text lines, paper-grey outline). Items are flat, non-solid and glow `interactive`. Structure: `door.basic`, `door.locked` (edge pieces), `stairs.basic`, `lift.basic` (closed lift doors, 2x2, not interactive and never glowing: use it for a lift that is not a way out, critic F23), `vent.floor` and `vent.wall` (grille with diagonal slats). Markers: `player.spawn` (dashed player outline). Characters: `player.basic`, `guard.basic`, `civilian.basic`, `drone.basic` (rotor quad, silver, circle family).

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
- Keys: E use (the prompt card says what), L cycles the dark style, O the look, Z the overview, H contact shadows on/off, Tab where to go, M sound on/off.
- Story levels (`?map=c1-l1`, any level listed in content/story/campaign.json): the objective comes from the level, never the mock. Step text from `content/story/levels/<level>.json` (`objectivesText`, `optionalText` with `{count}` filled), steps, order (`requires`), items and exits from `game/tools/maps/<level>.design.json` (`mission.objectives`, `exits`, `notes`). A steal step is done when its entity (or, with `count`, the entities `<item>-<n>`) is taken; escape is done by using an exit (`exits[0]` is the marked one) once the steps it requires are done, else the toast says what is still missing. Reading a note shows its sidecar text.
- Objective panel (top left): OBJECTIVE and the level title; the current step leads in title size with an open ring, done steps keep a tick in `hud.objective.color`, later steps wait dim with a small ring; OPTIONAL steps below with "n of m"; then KEYS. On a clean exit: CLEAN EXIT with the time and optional counts, then the level restarts.
- Restart (caught, spotted, clean exit) rebuilds the run from the level data kept at load, so it equals a fresh load (doors, switches, items, inventory, objective, bodies, decals, meters, routes, caches). Listeners, the frame loop and the one audio instance are created once per page; a restart clears the audio run state (loops, stage holds, caught music, voice gate). A catch plays only the caught cue, once per run, never the spotted stinger on the same frame.
- Briefing (`hud.objective.briefingS` 3 s): a card in the prompt-card look, centred: title, location, the story's 2-4 briefing lines, then the first objective. Any key closes it early. `?brief=0` skips it (shots).
- World marker: a near-white (`hud.objective.color` = `interactive.objective`) diamond with a dot, `diamondPx` 8, over the current target (the nearest untaken item of the step, or the marked exit), shown within `nearTiles` 4 or for `whereS` 3 s after Tab; off screen it waits at the screen edge with the distance in tiles. It bobs `bobPx` 3 (not with reduced motion).
- Sound: the mock imports the game's own audio package (`game/packages/audio/dist/index.js`, built with `npx tsc -b packages/audio`; plain ESM, no bundler needed) and `content/audio/sounds.json`, and emits engine event names with sim-unit positions: `noise` (source `footstep.<gait>`), `door_opened`/`door_closed`/`door_locked`/`door_unlocked`, `item_picked` (kind `key` for access items), `lights_switched`, `thrown`, `landed` (broke, item), `device_started`/`device_stopped`, `sight`/`notice`/`~stage` (to alerting)/`spot`, `caught`, `objective_done`, `exit_reached`, `exit_denied`, `mission_won`, `interact` (read). The listener gives the player position, zone kind and id at a point, and occlusion by walls and closed doors. Guards get numeric ids and `AUDIO.npcMoved` every frame (boots, one per stride), and a `state` event per detection stage (curious, investigate, search, chase) for barks. With audio, noise rings come from the audio `onCue` (`reachTiles`, dashed when `muffled`; stingers and UI draw none; a crouched step draws none); without audio they fall back to the hearing table. A bark's `sounds[id].caption` shows in a small HUD-look chip 1.05 tile above the guard (above the detection ring and glyph) for 2.2 s. A restart calls `AUDIO.reset()`. The first key or click starts sound (browser rule), M mutes. Served from packs/art alone it stays silent and says so on M. `?interact=0` draws without the interactable layer (before/after shots), `?dark=<style>` picks the dark style.
- Full floor after this pass: `feel/shots/full-after.png`.

## Motion and feedback (polish pass, owner 2026-12-17: "polish 2D like anything")
Feature freeze: nothing here changes a rule. Every number is a token (`motion`, `fx`, `camera`, `noise.ring`, `hud`); the feel mock implements all of it and the validator checks ranges. Reduced motion (`prefers-reduced-motion`, or `?reduced=1` in the mock) is listed per effect. Shots: `feel/shots/polish-*.png` (sequences numbered `-01..`, contact sheets `*-sheet.png`).

### Characters (`tokens.motion`)
- Angles: `rot` is the head (facing tick, role mark and the vision cone all follow it); `body` is the torso. The icon is drawn at the head angle; two shoulder arcs (`shoulders`: span 56 deg, centred +-90 deg from the body, at 0.72 of the marker radius, `normal` line, role colour 0.85) show the body angle. They sit inside the outline, so drawn size stays collision size.
- Turning: eased and capped. Each frame `turn = clamp(diff x (1 - e^(-rate dt)), +-maxDegS dt)`. Player 720 deg/s, rate 16. NPC body 220 deg/s, rate 7. NPC head 320 deg/s, rate 11, never more than `headMaxDeg` 70 from the body; walking, the head drifts `headScanDeg` 16 either side at `headScanHz` 0.16, so a patrol cone sweeps the corridor.
- Stride: the phase advances by distance actually moved (`stride.tiles` 0.75 = hearing `strideUnits`, one footfall per stride, pi per stride), so feet never skate and a step's visual matches its noise. Gait weight `w` = speed / walk speed (crouch speed when crouched), `r` = run blend between walk and run speed.
- Walk: scale pulse `1 + bob x w x |sin phase|` (bob 0.035; a top-down step reads as rising toward the camera), shoulder sway `swayDeg` 7 x w x sin phase. Feet: two role-colour dots (r 0.045, alpha 0.8) under the body at +-0.38 R across, swinging `footAlong` 1.05 R x w x sin phase front and back, opposite each other; only the part past the outline shows.
- Run: bob 0.05, sway 10, the whole figure leans `lean` 0.05 tile forward and stretches 5% along the body (squashed 3% across). Crouch: bob 0.012, sway 3, feet 1.2 R, no lean. Idle: breathing scale +-0.018 at 0.24 Hz, seeded per character.
- Alert pose (from stage `alerting`): x1.05 scale, shoulders swing forward to +-64 deg (hands up to the radio / weapon) and take the stage colour.
- Dust: on run footfalls only, a `state.calm` dot at the landing foot, 0.25 alpha, growing and fading over 0.6 s.
- Down (knocked out, dead): a lying body, torso capsule 0.6 x 0.3 plus a 0.13 head at +0.31, `char.fill` with the state colour outline (states.json `role`), the true role as one hair across the shoulders at 0.5, the state overlay (x) on the head, upright.
- Drag: the body trails `trail` 0.95 tile behind on a rope (follow rate 6), head toward the player; two hair grip lines from the player's hands (shoulders at +-125 deg) to the body's shoulders; the player leans 0.03 and takes shorter strides (`strideScale` 0.6). Drag speed belongs to combat.
- Reduced motion: no bob, breathing, sway, lean, stretch, feet or dust; shoulders and head-look stay (they are information).

### Feedback beats (`tokens.fx`)
- Stage pop: each stage up scales the detection ring by `1 + 0.22 sin(pi u)` and the glyph by `1 + 0.35 sin(pi u)` over 0.2 s. Reduced: glyph change only.
- Spotted: edge tint flashes to 0.42 and decays over 0.35 s to the steady `detect.spotted.vignetteAlpha`; an expanding `state.alert` ring on the spotting observer (0.5 s, to 1.6x the arc); camera shake 0.05 tile. The SPOTTED word sits in a HUD panel. Reduced: steady tint, no ring, no shake.
- Caught (an alerted guard within touch: player radius + NPC radius + `touchPad` 0.1): the world freezes 0.3 s (hit-stop), then an iris of `bg` at 0.92 closes on the player over 0.7 s (ease in-out) to 1.3 tiles with a red rim, then CAUGHT; restart after 1.4 s more. Reduced: the iris is at its end size at once.
- Noise rings: see Labels, HUD meter, noise. Emitted for footsteps per stride (sneak, walk, run from the hearing table; crouch none), doors (`door.open` / `door.close` at the gap centre), throw landings and device pulses (the stimulus `soundRadius` and `loudness`).
- Door swing: gameplay open/closed flips at once; the leaf turns about the hinge over 0.22 s (ease out), length 1 to 0.95, the dashed arc fading in with it. Reduced: no swing.
- Unlock: a locked door with its key in the inventory offers Unlock; using it shows a `interactive.tech` flash (0.5 alpha, first third) and a ring growing 0.7 tile over 0.45 s, then the door swings open.
- Light switch on: the group's lamps stutter through `lightOn.steps` (0, 0.75, 0.08, 0.55, 0.15, then 1 by 0.26 s) as a multiplier on their preset; gameplay light uses the same value, so what looks lit is lit. Reduced: straight on. Switching off is instant.
- Throw: after the 0.3 s wind-up the item flies its ticks in a straight line; height `h = min(0.7, 0.1 x tiles) x 4u(1-u)`; the item draws `h x 0.55` tile up the screen, scaled `1 + 0.4 h`, spinning; its `bg` shadow (r 0.1, 0.5 alpha) stays on the floor and shrinks as it rises. Landing: a puff of 7 motes (0.38 s) in `state.calm` (glass edge for a bottle) and the noise ring; a coin becomes a `coin.basic` pickup with the usual halo and ping. Reduced: no spin.
- Bottle shards: a permanent decal of 9 thin `mat.glass.edge` slivers (0.05..0.12 tile) within 0.32 tile, seeded, drawn under the lightmap like the floor.
- Device on (printer, phone, radio per distractions.json devices): each pulse is an `interactive.use` ring from the icon radius growing 0.6 tile over 0.7 s, plus the stimulus noise ring.
- Pickup taken: the item rises 0.15 tile, grows 1.45x and fades over 0.3 s, with a ring in its tone and 6 short sparks. Reduced: fade only.

### Camera (`tokens.camera`)
- Follow: exponential approach, `followRate` 11 per s. Look-ahead: up to `lookAheadTiles` 1.3 along the velocity, scaled by speed / run speed, approached at `lookAheadRate` 3 per s; standing still re-centres. Overview Z: zoom and centre tween together over `zoomS` 0.45 s (ease in-out). Shake only on spotted (0.05 tile) and shot (0.1 tile, engine), decaying over 0.28 s, two sines at 24 Hz and 1.37x. Reduced: no look-ahead, no shake, zoom snaps.

### Mock keys for the beats
T throw a coin, B a bottle (the mouse aims, else the facing), J starts or stops the nearest printer, phone or radio, K plays the caught beat. `?demo=poses` lays out a knocked-out guard, a dead civilian and the player dragging a body.

## Colour blindness (QA ACCESSIBILITY.md V5, V7, V8, V1, V11)
- Detection palettes (`palettes.sets`): `default` (the token colours) and `cbSafe` (Okabe-Ito: curious #56b4e9, suspicious and the guard cone #f0e442, alert and the alert cone #d55e00), the same values as `game/packages/shell/src/palette.ts`. A set is a patch over `colors`; the validator runs the class checks under every set and requires the cbSafe guard and alert cones to differ by delta E 30 under every dichromacy. Mock: `?palette=cbSafe`.
- Alert cone cue (`cone.alertCue`, V5): an alert cone also gets a crisp `thin` outline at 0.85 and a static 45 degree `hair` hatch every 0.3 tile at 0.14, clipped to the cone, so it reads without hue. Static and faint: no flashing stripes (XAG 118).
- V7: locked doors moved to magenta; interactables off the cone amber; the light meter's lit pips are `hud.text`, not amber.
- V1: empty pips (`hud.pips.off`, `hud.lightMeter.off`) are `hud.pipOff` #6b778c, 4.0:1 on the panel (validator: 3:1 for non-text marks).
- V11: noise rings start at 0.45 alpha (was 0.3).
- Simulation: `tools/cvd.js` (Machado 2009, severity 1, linear RGB; CIE76). Screenshots are converted with the same matrices: `feel/shots/*-protan.png`, `-deutan.png`, `-tritan.png`.
- Round 2 (A15): cbSafe also moves the roles: player `role.player` #cc79a7 (reddish purple), guard `role.guard` #d55e00. Player vs guard and player vs both cones keep delta E >= `palettes.roleMinDE` 30 under every dichromacy (validator and a render test). Blue failed: too close to the interactable tones.
- Known limits (default palette): under deuteranopia the player green and the guard red both turn olive (delta E 19), and under tritanopia the player is close to the exit and switch tones; shape carries them (player arrow, guard square, items small and badged). The room label stencils stay quiet on purpose (owner 2026-12-17); V12 is not changed.

## Render requests (2026-12-17)
- Camera lean and idle zoom (`camera`): `leanTiles` 2 (the most the view leans toward the cursor), `leanShare` 0.35 (of the half-screen the player may drift from centre), `idleZoom` 0.9 (zoom factor after standing still), `idleS` 1.5 s (still time before it starts). Validator: lean 0..3, share 0..0.5, idleZoom 0.75..1, idleS 0.5..5.
- Void (`structure.void`): the mass outside shaped rooms is `void` #07090d with a `wall.band.edge` rim of 0.02 where it meets floor. Validator: within 1.3:1 of the floor (mass, not a feature).
- Peek (`peek`): `radius` 3 tiles around the peeked door, `tint` `peek.tint` #9fc3e6 at `tintAlpha` 0.12 over the revealed area, `boost` 0.35 light added inside it (never full bright), `s` 2 s. Validator: radius 1..6, tintAlpha <= 0.25, boost 0..0.6.

## Critic round 2 (2026-12-17)
- Figures (owner Q1): player, guard and civilian are top-down people, facing +x: shoulders capsule, head (`part: "head"` prims turn with the look direction, the body with movement), arms swing from the shoulders in render. Guard: square shoulders, radio, peaked cap. Civilian: bag strap. The ring tokens are gone.
- Player states: `hidden` (in the dark: `role.player.hidden` grey-green, thin line, no glow), `hiddenCrouch` (outline only), `crouch`, normal. Lit vs hidden reads by fill and glow, not only the HUD.
- Camera (owner Q3): zoom = screen height / `camera.tilesTall` 12, never below `minTilePx` 40; the same view at 720p and 1080p. Panels push the camera only when the player would be under one. Holding Tab eases out to the whole level and back (reduced motion: snaps).
- Light: the mask and each pool are blurred once and cached; flicker only changes draw alpha. A switched-off lamp shrinks its pool over `light.off.s` 0.2 s and leaves tick marks. Doors leak a strip of light into the dark side. A few dust motes drift in lamp pools; EXIT signs breathe (both off with reduced motion).
- Beats (`fx`): spotted vignette and shake (no shake with reduced motion), takedown lunge then squash then a lying figure with a ko/dead head, a draining wake ring on a knocked-out body, drag rope with grips, coin arc with a ground shadow and a landing puff, pickup pop, unlock flash.
- Structure: void and blocks are `mass` with a 45 degree `mass.hatch`; glass is a solid pale band with a hair centre line and two glints; trim never draws on the void side; tall props get a darker south face (`props3d`); contact shadows drop 0.05 tile.
- Stairs and exits: dark body, `exit.tread` treads lighter toward the top, an exit-green arrow.
- Floors: office/lounge/lobby rug and server cold-aisle stripe (`floors.accent`), baked into the floor texture. Room labels: stencil alpha 0.7; the room holding the current objective is redrawn above the light; "(...)" editor notes are stripped.
- Detection: a dotted eye line from each observer past curious that sees the player. Sound rings start at the figure's edge and follow the audio's `reachRadii` (cut by walls) with a faint full-circle spill.

## Critic round 3 (2026-12-17)

- Figures: about half a tile, dark `char.fill` body with a bright role rim, one silhouette per role: hooded teardrop head (player), cap brim (`char.brim`, guards and captain), shoulder strap and bag (civilians). Collision is unchanged. Crouch is a real smaller shape (about 0.6 of the standing area, test in round3-art.test.ts) and `hiddenCrouch` is never brighter than `hidden`.
- KO and dead bodies are drawn in the same capsule language as the standing figure (rim on ink core, role hair, guard brim, a cross on the head).
- Guards carry a torch (`torch` token) at the cone's apex. Visual only: the sim's cone is unchanged. Cones get a crisp rim line, a dashed arc where the dark range ends, and a wedge that fills toward the player as the meter rises. Civilians draw a fainter `cone.civilian`, never the guard amber.
- Unseen guards leave tracks, never their figure: footprint pairs with heading in `role.guard`, a "last seen" ghost that keeps its last cone dashed and fades, and torchlight under closed doors on his side. Hard mode removes rings and ghosts.
- Exits: stairs glow from under (`exit` pool) with two chevrons climbing; stairs are never dimmed as inactive solids. Locked doors carry a padlock.
- Vignette is edge only (centre 60% clear). The red spotted flash uses it.
- Glow is two wide translucent strokes of the same path, not `shadowBlur`: shadowBlur made 1440p GPU-bound (33 fps); only text keeps it.
- Dust motes rise slowly through lamp pools with a soft halo. Noise rings are never thinner than 2 CSS px.
- Photo mode: F2 freezes the run, hides HUD and detection arcs (`Frame.photo`), WASD/arrows pan, the wheel zooms. Hero scenes per chapter live in `feel/hero.json` (`?level=<id>&hero=<chapter>`); stills in `feel/shots/`.

## Records Vault props and clock-driven visuals (c1-l3, 2026-12-17)
- Props (icons + content-base assets, same ids): `door.vault` (2-wide edge door; states `locked`, `open`, `frame`; dial on the +y face), `shutter.roll` (edge door, stretched to its `solid.w`; down = slatted curtain, up = drum housing on -y), `gate.chain` (edge door; locked = chain + padlock), `vehicle.van` (4x3, cab +x, a hide container) with `van.doors` (the exit, 1x3 at its rear), `console.override`, `desk.security` (3x1), `shelf.tall` (3x1 records stack, 4 looks), `locker.row` (4 looks), `locker.hide`, `locker.taped` (Haskett's 14: tape X and a "14" plate, read), `vending.machine` (glass strip in `light.vending`, its own buzzing light, 4 looks), `dock.plate` (flat, khaki hazard edge), `partition.mesh` (edge prop drawn see-through with a cross-hatch). Zone kinds `stacks`, `yard`, `vehicle` have tints and concrete floors.
- A door whose icon has a `locked` state keeps its own look when locked (the vault keeps its dial); the padlock still draws.
- Heavy doors (`tokens.fx.clock`, render-canvas2d clockfx.ts): the vault slab swings about its -x hinge over `vault.swingS` 1.6 s; the shutter curtain shortens into its drum over `shutter.rollS` 0.9 s and throws a line of dust when it lands; the gate cross-fades. Reduced motion: no swing, no dust.
- Time lock: while a clock step that unlocks, opens, locks or closes a door is inside its warning lead, the host sets `EntityView.countdown` (1 -> 0). The dial's 12 ticks fill in `exit` green and its pointer creeps, then races; unlocked but shut, all ticks lit. A shutter with a countdown blinks its floor line in `interactive.locked`.
- Clock lights (`WorldView.clockLights`, from `clock_step` looked up in the level clock by the page): `light_pulse` flares each lamp of the circuit twice over `pulse.s` with a ring; `light_ramp` and a step's `lights` strike the lamps like fluorescent tubes (ends glow, stutter, catch, then fade while the sim's light ramps). Drawn in the emissive layer, so never counted as gameplay light.
- Van: idles with an engine shake and exhaust puffs from the rear; once disabled or removed it drives off along its facing over `van.leaveS` 4 s (ease in, fades at the end). The page keeps a removed vehicle's last view for the leave.
- Clock strip HUD (demo.html `#clock-strip`): an ink time stamp (paper text) then the next steps as small caps labels with bold times, divided by paper-edge rules; a step inside its warning gets an accent underline and a pulsing time (no pulse with reduced motion). One HUD text group, ranked after the alarm and before captions; at most the time + 3 steps.
- Hero: `feel/hero.json` `c1-l3` (vault opening at 04:00, Sable at the dial). Stills: `feel/shots/hero-c1-l3-vault-opening-1920.png`, `c1-l3-dial-countdown.png`, `c1-l3-shutter-down-van.png`, `c1-l3-overview-art-swap.png`, `c1-l3-props-sheet.png`, `c1-l3-clock-strip.png` (the others taken on a copy of the map; the hero still was retaken from the live build in round 4).
- Round-4 art fixes (2026-12-17):
  - Vault (`door.vault`, A4-2): a 0.45-tile slab across the wall line (mostly on the vault side) with a steel bevel, 4 bolt pins and a hinge pod; a 0.56-tile dial face on the anteroom side whose 12 ticks always show (unlit `mat.metal.edge`, lit `exit`). Opening is a held beat (`fx.clock.vault`): the sim holds 80 ms at the unlock (host hit-stop), the dial flashes `hud.text` for `stopS`, the latch bolts draw back over `boltS`, dust drops off the slab, then the slab swings slow-to-fast over `swingS` with a solid fan filling behind it. A door weight scale: plain 0.125, vault 0.45.
  - Tubes strike in sequence down the room (`strike.stagger` s per lamp, reading order), not at random.
  - `fuse.box`: a wall box hung on its tile's -y wall, lever and a status LED in `exit`; state `cut` throws the lever down and kills the LED. Prompt name: the level note's first sentence ("Stacks breaker").
  - Wire mesh: a 0.16-tile band, steel frame on both faces, diamond weave at 35%, posts at each end and every tile.
  - `exit.street`: kerb, pavement and road; its chevrons run +x. An exit sign belongs to the nearest stair or street exit within 4 tiles and burns `interactive.locked` while that exit is disabled.
  - Yard dressing (mood only, no collision): `canopy.dock` (shade, lit roof edge, posts), `marking.bays` (worn bay lines, wheel stops, numbers).
  - Three or more lamps in one row on one switch group draw as a run of tube fixtures (emissive; the light stays the sim's).
  - Van leave: fades only past 85% of `leaveTiles` 20, headlights ahead while it pulls away; a disabled van door exit is not drawn.
  - Crouch (lit or dim) uses state `crouch`: the crouch shape in `role.player.crouch`, darker than standing, never brighter.
  - Vending: a 3x4 product grid behind the glass.
  - Clock strip: the warned time keeps full ink; the underline pulses. A 12-segment seconds sweep under the stamp fills each facility minute (`--sweep`).
  - Photo mode: `.` steps one tick while frozen; render time freezes with the sim, so a mid-swing frame stays mid-swing. Hero steps may end with `frames <ms>` (live frames under the hero camera, then freeze); stills come from the live build only.
