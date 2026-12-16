# Art pack style guide (calm flat plan, neon hint)

Source of truth for numbers: `tokens.json`. Never put a hex value in an icon file; use token names.

## Palette
- Plan: `bg` near-black, `floor` slightly lighter, one faint `floor.grid` line per tile. Rooms get a very dark tint (`room.*`), not a fill colour that competes with objects.
- Walls: flat `wall.fill` with a hair `wall` outline. No glow.
- Furniture: `furniture.fill` + `furniture.line`, neutral grey-blue. Wood is allowed as an accent only on small parts.
- Colour is reserved for meaning: roles (`role.*`), interactables (`interactive.*`), vision (`cone.*`), alert states (`state.*`).
- Saturation stays low (about 45-55%); the brightest colours belong to characters and alerts.

## Glow rules
- One global knob: `tokens.glow.global` (0..1, default 0.2: a little glow, owner 2026-12-16). Blur = `maxBlur * global * level`. 0 gives the flat plan, 1 the upper limit. At 0.2 the glow is only a faint edge, so legibility comes from stroke and fill, not blur: character outlines use `lines.char` 0.065, vision cones `light.cone` 0.26.
- Levels: `character` 0.65, `interactive` 0.45, `alert` 1.0, `none` 0.
- May glow: characters, interactive things (doors, hide spots, terminals, vents, cameras), alert marks (`?`, `!`).
- Must not glow: walls, floor, furniture bodies, room labels, grid, decoration, dead/knocked-out/hidden characters.
- Room light pools: radial gradient at `light.pool` alpha (0.12). Vision cones (guards and cameras) are a soft translucent fill at `light.cone`, fading toward the far end: no outline, no glow.
- Glow is a single blurred stroke, never a second halo pass.

## Line weights (tile units)
`hair` 0.02 (grid, detail) / `thin` 0.035 (furniture, doors, devices) / `normal` 0.05 (characters, slats) / `thick` 0.08 (open door leaf) / `wall` 0.2 (wall thickness).

## Readability
- Furniture is lighter than the floor and outlined; characters are dark-filled circles with a bright outline, so they always pop.
- Role colours: player green, guard red, civilian lavender, captain orange, VIP pink, operator gold; none shares a hue with amber (interactable) or cyan (tech). Drone silver `role.drone` is the machine colour. Cameras are violet (`device.camera`, `cone.camera`), moved off amber/orange so a camera cone never reads as a guard cone; drone cones reuse the violet machine-vision cone.
- Role = outline colour + one mark: guard square, civilian dot, player arrow. Every character has a facing tick at +x.
- State is data (`states.json`): suspicious `?`, alert `!` + ring, knocked out grey with x, dead dim with red x, hidden faint dashed, disguised wears another role colour with a dashed ring in the true colour. State marks stay upright when the body turns.
- Icons are drawn at +x facing, in tile units; the instance rotation turns them.
- Anything interactive uses amber (`interactive.use`), locked is red, tech is cyan, hide spots pale blue. Do not reuse these colours for decoration.

## Icon ids for the editor palette
Props: `desk.basic`, `table.basic` (separate conference table, not an alias), `chair.basic`, `crate.small`, `plant.pot`, `phone.desk`, `cabinet.hide`. Devices: `terminal.basic`, `server.rack`, `keycard.reader`, `light.switch`, `fuse.box`, `alarm.panel`, `radio.base`, `camera.cctv`. Structure: `door.basic`, `door.locked`, `stairs.basic`, `vent.floor` and `vent.wall` (grille with diagonal slats). Characters: `player.basic`, `guard.basic`, `civilian.basic`, `drone.basic` (rotor quad, silver, circle family).

## Do / don't
- Do add a new asset as one data file; reuse existing token names; keep detail to 3-8 primitives.
- Do keep icons legible at 1 tile (about 40-56 px).
- Don't use hex, gradients or images in icons; don't add glow to a prim just because it looks nice; don't invent a colour: add a token.
- Don't copy names, shapes or levels from existing games.
