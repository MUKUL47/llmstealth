# asset-forge critique, round 2: art, style and game fit

Critic: blunt art, style and game-fit critic, round 2, 2026-12-17. Scope: everything in round 1, plus the three polished characters (`guard.basic`, `civilian.basic`, `player.basic`), the VFX placed in a room, door states, the signal layer, the cut-away kit, brightness, and the 1.0 m tile scale. Judged against `llm-stealth/migration/art-direction.md`.

Evidence: shots in `critique/shots-art2/` (01-20). They come from an extended copy of the readability room in the scratch folder (`/tmp/claude-1000/s/849064033906/scratchpad/forge-critic-art2/site/room2.html` and `shoot.mjs`). It uses the game camera (orthographic, 35° down, 45° around, 12 tiles at ZOOM 0.85, so 1 m is about 76 px at 1080p) and the same night preset, with four differences from `tools/readability/room.html`:

- characters are skinned and posed through `viewer/character-player.js` with real clips and overlays;
- VFX play through `viewer/vfx-player.js` at a fixed time, with their manifest lights;
- emissive is drawn at 1.0, as glTF defines it (the forge room uses 2.5);
- there are new `doors`, `signals`, `corridor` and `decals` scenes.

I read `npm run readability` (`tools/readability/shoot.mjs`) and its committed outputs, but did not run it, because it rewrites `previews/`, which is outside `critique/`.

## 1. Verdict

**Score: 6/10** (round 1: 5/10).

The round-1 fixes on the props are real and you can see them:

- wall faces are dark with a light cap (shot 20: before and after);
- every interactable has a class-hue badge;
- hides have a sloped lid, a trim and a floor badge;
- metallic is 0 on every live asset;
- the kit hides `upper` nodes instead of being squashed;
- pickups are read-scaled;
- the taped locker carries its X and "14" on the lid (shot 13).

The prop set now looks like it was built for this camera.

The round-2 test bed shows the next layer of problems, and three of them are serious:

1. **The floor kit's top sits at +0.022 m, but every other asset sits on y = 0.** The note, coin and keycard sink into the floor tile. Every floor-decal VFX is buried: footprints, the warm light pool, the cone fill, the exit glow quad and the takedown ring (shots 13c, 19, 15). The lamp stand-in pool from round 1 never shows.
2. **The characters break the value rules.**
   - The player is the darkest object in the frame, darker than every floor (body luminance 0.006-0.014 against floors at 0.034-0.055).
   - The civilian's beige shirt is the brightest figure (0.22, about ten times the floor).
   - The guard's near-white cap brim reads as a blindfold, in the objective's white.
   - Role colour covers about 1-3% of each figure.
3. **Cut-away erases what the camera needs.** Every stub's cap is `cut.cap` `#0b0e14`, the background colour. Cut walls lose the plan's light line. Cut racks, lockers, hides and the taped locker all become identical black plinths, and the hide trim, the lid identity and the switch LED all go with the `upper` node (shots 05, 09, 11).

On fit: the characters match the props in scale. A 1.82 m figure stands against a 0.77 m desk and a 2.07 m leaf, and a guard and a civilian pass each other in a 2-tile corridor (shot 16). They are smoother and more realistic than the faceted props, but at game zoom that clash is acceptable. **1.0 m per tile is right** (see "Scale" below).

## 2. Re-verification of round 1

Status, with evidence from this round's shots:

| id | status | evidence |
|---|---|---|
| A1-1 signal layer | **Half** | Class-hue slots and badges exist (09b). But at true emissive (1.0, not the room's 2.5) the keycard's cyan is about 8×5 px and the coin about 8 px at game zoom. The switch on and off badges are identical from above (09b). The printer, vending machine, van, vault and lift have no signal (A2-14). |
| A1-2 hide silhouettes | **Half** | When standing, `cabinet.hide` and `locker.hide` show the sloped lid and the grey-blue trim (13, 15), and floor badges are present (15). When cut, the trim goes and they are the same black plinth as a rack (05, 11). |
| A1-3 props dark on dark floor | **Half** | Light edges on low props work (bins, printer, desk: 15). Tall `metal.dark` props (racks, `server.rack.hi`) are still black slabs (03, 05), and their cut caps are background black. |
| A1-4 wall colours inverted | **Fixed** | `wall.face` L 0.051 with `wall.cap` L 0.436 (20). Lit inner faces are still the largest bright area under warm light, but that is the light, not the palette. The cut stub loses the light line (A2-4). |
| A1-5 cut-ready kit | **Fixed** (mechanism) | `cut.nodes` hide cleanly with no squash (05, 07). The problem is now what the stub looks like (A2-4), and `server.rack.hi` has no cut (A2-5). |
| A1-6 wall controls float | **Fixed** | Floor badges show for the switch and fuse box with walls cut (09b). The on/off state does not reach the badge (A2-7). |
| A1-7 ceiling lamps | **Half** | `iso.hide` and `standIn` work, but the `pool.light.warm` stand-in is buried under the floor tile (19), and its light (intensity 2, unitless) adds nothing (12). |
| A1-8 floors | **Half** | Floors are lifted, tinted and given plank and tile lines (16, 19). There are no room-name stencils. |
| A1-9 metallic | **Fixed** | Every live `out/*.glb` has metallic 0. Only the stale per-state files still carry 0.3-0.4 (A1-18). |
| A1-10 hi-poly in play | **Half** | `proxy` notes only. The game's forge-map still points at `server.rack.hi`, which has no cut, so it stands as an uncut 2.3 m black tower in the forge's own `_readability_office-close-cut.png`. |
| A1-11 item scale | **Fixed** (size) | The coin, card and can are at least 0.2 m. They now sink into the floor (A2-1). |
| A1-12 top identity | **Fixed** standing, **lost** when cut | The X and "14" read well on the lid (13), but they sit on the `upper` node, so the cut removes them. |
| A1-13 colour budget | **Fixed** | The crate and desk edges are calmer. The can is neutral with a mint lid (09b). |
| A1-14 states | **Half** | Door locked and propped exist. Locked shows only as a 2-3 px magenta floor strip, with no padlock (06b). The vault's `unlocked` state can't be seen (A2-7). There is no gate lock and no clock-locked look. `locker.hide` is hollow. |
| A1-15 seams | **Not fixed** | Faint vertical lines at 1 m steps on the back wall (04). Deferred. |
| A1-16 variants, dressing | **Half** | Palette `variants` exist but no instance can pick one. No dressing pack, so rooms are still sparse (03). |
| A1-17 preview lighting | **Half, and it flatters** | The readability room exists, but it inflates emissive 2.5×, forces every BLEND VFX to additive, lights rooms with its own 18-30 point lights, puts pickups on tables only, and draws the guard unskinned in T-pose (`_readability_archive-night-cut.png`). See A2-12. |
| A1-18 stale files | **Not fixed** | 9 `out/*.open/.off/.cut.glb` are still present, now with the old metallic values too. |
| A1-19 stylisation rules | **Fixed** | README "Stylisation rules". |
| AI-1 signal layer | Half | As A1-1. |
| AI-2 cut-ready poché | Half | The nodes work, but the poché colour is wrong for a dark scene (A2-4). |
| AI-3 readability harness | Half | Runs, but flatters (A2-12). No characters and no floor-level items. |
| AI-4 palette looks | Half | Data only, no per-instance `look`. |
| AI-5 value lint | Fixed for props | It doesn't cover the character slots (`thief` 0.014, `uniform.dark` 0.013 pass unchecked). |
| AI-6 top identity | Half | Lost on cut. |
| AI-7 dressing pack | Not done | |
| AI-8 material state table | Fixed | `materialStates` (door locked, switch off). |
| AI-9 medium tier | Half | Proxy note only. |

## 3. Findings

Severity: High / Med / Low. Size: S (under 2 h), M (half a day), L (more).

| id | finding | evidence | fix | sev | size |
|---|---|---|---|---|---|
| A2-1 | **The floor kit's top is at +0.022 m, while every asset and VFX assumes the floor is y = 0.** Flat pickups (keycard, coin and note, all 0.022 tall) are coplanar with or under the tile top. Floor decals at 0.004-0.02 are invisible: footprints, the warm pool, the cone fill and rim, the exit glow and the takedown ring. The README says "Assets sit on y = 0" and "floors 0.02 m thick", and both hold separately, but together they bury things. | Manifest: every `floor.*` spans y 0 → 0.022. Shot 13c: the note on the floor shows only its tape (top); lifted 22 mm, it reads (bottom). Shot 19: the same six VFX at y 0.004 (top-right row) and 0.03 (bottom-left row); the pool, footprints, cone and exit glow vanish in the top row. Shot 15: the guard footprints placed in the office are invisible. Shot 12: no lamp pool. | Move every floor slab down to y -0.022 → 0, so its top is the world floor (one spec change per floor, or an engine rule for class `kit`/`floor`). Add a test that places every flat item and every `anchor: floor` VFX on every floor kind and checks the top is above the floor top. Write `floorTop: 0` into manifest `conventions`. | High | S |
| A2-2 | **The player reads as a hole in the floor.** The body is `thief` L 0.014 and `thief.dark` L 0.006, darker than every floor (0.034-0.055), so the art direction's "dark body with a bright role rim" is missing its rim. The green is a face-ring on the hood front and a belt: from behind or above at 35° the ring is hidden. At game zoom the green is about 7-16 px on a figure of about 110 px. | Rendered torso luminance about 0.00 at night against a floor of 0.02-0.05 (15). With viewer light, player 0.0056 against floor 0.035 (16). Role-hue pixels at 3.0 halfH (16): 39-90 for the player. Shots 03 and 04: the player is the darkest shape on the office floor. Silhouette 11: the player merges with the desk. | Lift the `thief` body to about L 0.06-0.08, the floor value plus one step, and keep it desaturated. Add a role-green mass visible from above: the hood crown and the shoulder yoke (about 15-25% of the top-down area), not only the front ring. The game's outline pass can then add the rim. Add character slots to the value lint. | High | M |
| A2-3 | **The value order across characters is wrong, and so are the role colours.** The civilian's shirt (`civ.shirt` L 0.237) is the brightest figure in the room, about ten times the floor, while the guard (`uniform` 0.029, `uniform.dark` 0.013) sits under the floor. Role hue is only the guard's armbands, the civilian's bag and the player's ring and belt: about 1-3% of each figure. The guard's `char.brim` `#e6ebf2` (L 0.83) is near-white, the objective's colour family, and from the camera it reads as a white band across the eyes. | Shots 05, 15 and 16: the civilian draws the eye first, and the guard's brim reads as a blindfold. Palette table: `char.brim` L 0.827 against `sig.objective` L 0.939. Role pixels (16): guard 262, civilian 338 in boxes of about 27-33k px. | Put the role colour on a large, top-visible mass: the guard's cap crown and shoulders in a desaturated rose, the civilian's shirt in a muted lavender (Shadow Gambit's faction-colour rule, see AI2-1). Bring the civilian shirt down to about L 0.10-0.12 so no figure outshines an interactable. Make the guard's brim dark (`uniform.dark`) with a rose cap band, because white is reserved for the objective. | High | S-M |
| A2-4 | **Cut stubs throw away the plan line and the props' identity.** `cut.cap` is `#0b0e14`, exactly the background. Seen from above, the cap is the stub's most visible face, so cut walls read as dark trenches, not the 2D plan's light wall band. Round 1's goal was "a cut wall still draws the plan's light line". For tall props the signal trim, lid identity (taped X and "14"), rack LEDs and switch LED all live on `upper`, so a cut rack, locker, hide and taped locker are four identical black plinths. | Shots 05, 07, 09 and 11. Shot 11 (silhouette, all cut): racks, hides and lockers are indistinguishable blocks. Shot 16: with viewer light the stubs show black tops. Shot 09b: the cut locker row shows no trim. | Walls: cap the stub in `wall.cap` (light), and keep the dark poché only as a thin inner line if wanted. On a dark scene the poché should invert, the way a plan's black poché sits on white paper. Tall props: a "cut-safe" rule. The signal part and one identity cue either sit below `cut.at` (a kick-plate strip at 0.1-0.25 m in the class hue) or are copied onto the stub cap as a decal, and a lint checks that every interactive asset still has a `sig.*` face after cutting. | High | M |
| A2-5 | **`server.rack.hi` has no `cut`, no light edge and no signal, and the game maps `server.rack` to it.** It stands at full height in every cut room. | `_readability_office-close-cut.png` (the forge's own shot): the black tower at the bottom right. Manifest: no `cut` on `server.rack.hi`. | Give it the same `cut` as `server.rack`, or block it from the forge-map in play (photo mode only), as round 1 recommended. | Med | S |
| A2-6 | **The objective marker floats 1.35 m up, so at 35° it lands about 1 m of screen-space away from its item.** In shot 15 the diamond sits over the coin and the player's feet, and the document it marks is lower down. The halo is too faint to tie them together. | Shots 04 and 15. The VFX manifest puts `marker.objective` light and diamond at 1.35 m. | Add a floor ring under the item plus a thin stem up to the diamond, the way `marker.last_seen` already works. Or lower the diamond to about 0.6 m. Either way the anchor reads at the base. | Med | S |
| A2-7 | **States don't read from above.** Locked and closed doors differ only by a 2-3 px floor strip; the leaf and frame top are identical. Art direction: "locked doors carry a padlock". The vault's `unlocked` state turns a 6-spoke wheel 90°, which looks the same, and moves the pointer; the 12 lit dial ticks the art direction asks for are not modelled. `gate.chain` has no locked state (art direction: "locked = chain and padlock"). The `light.switch` off state changes only the wall LED, which the cut hides; the floor badge stays blue. | Shot 06b: closed against locked, and vault closed against unlocked, side by side. 09b: two identical switch badges. Spec `door.vault` states. | Door locked: tint the leaf's top edge and the floor badge magenta through `materialStates`, and add a padlock as a separate `door.basic.padlock` attachment asset placed by the game, which avoids the hidden-node problem. Vault: a ring of 12 tick parts with `materialStates` `unlocked: tick → lit.exit`, plus a pointer the camera can see. Gate: a `locked` state (chain node visible). Switch off: badge → `lit.off`. | Med | M |
| A2-8 | **VFX light intensities have no units.** `pool.light.warm` is 2, the torch 3, the beacon 4 and the objective 0.6. Read as glTF `KHR_lights_punctual` candela (which is how Three treats them), they light nothing, and the room only looks lit because the harness adds its own point lights at 18-30. Every engine will guess. | Shot 12: the office lit by forge lights only is black apart from emissives. `out/vfx-manifest.json` `runtime.light`. | State the units (candela for point and spot, as `KHR_lights_punctual` does) and re-tune the values to the art direction's "dark about a third of lit". Ship a `night` light preset (ambient, moon, pool and torch values) as data, so every engine reproduces the same night. | Med | S |
| A2-9 | **The view cone is an unclipped fan.** It runs through walls into the next room (shot 05: across the server floor). The art direction says "clipped by walls, full only where the guard really sees". The manifest only says "rebuild or mask the fan". | Shots 03 and 05. `cone.view.guard` bindings note. | Document one engine-neutral recipe in the manifest, Shadow Tactics' own method: a depth texture from the guard's eye, then a full-screen or decal pass that colours the cone through a stencil mask. Ship the fan with a mask-ready material tag (`extras.vfx.occlusion: "shadowmap"`). An alternative is a ray fan (N vertices on the arc) whose radii the game sets each frame. | Med | M |
| A2-10 | **`burst.takedown` still reads as floor tiles or cobbles** (carried from round 1). | Shots 04, 05 and 15: six grey hexagons beside the table. | Rounded dust blobs that rise and fade, in a warm grey, with no ring at rest. | Low | S |
| A2-11 | **The hidden-guard ghost is a pale pill, a different shape language from the new human guard, and brighter than the real guard.** | Shot 05: the ghost (right) reads louder than the guard (top). | Build the ghost from the guard's own silhouette (the guard mesh, flat unlit grey-blue at about 35%), or keep the pill but at the guard's value. | Low | S |
| A2-12 | **The readability harness flatters the assets.** `room.html` sets `emissiveIntensity = 2.5` on every prop, forces every BLEND VFX to additive, lights scenes with its own point lights, places pickups only on furniture, draws characters unskinned (the guard in T-pose) and leaves the camera-left wall up so it hides the cooler. Its pass rules can't catch A2-1, A2-2 or A2-4. | `tools/readability/room.html` `mat()` and `put()`. `_readability_archive-night-cut.png` (T-posed guard). | Emissive 1.0, VFX through `vfx-player.js`, characters through `character-player.js` in idle, sneak and crouch, pickups on the floor, the forge's own light preset (A2-8). Add pass rules: a figure-to-floor contrast floor, the role-hue pixel share, and a `sig.*` face present after cut. The scratch `room2.html` does all of this and can be lifted as it is. | Med | S |
| A2-13 | **The player's hood tip reads as cat ears from the iso camera.** | Shots 15 and 16: two points on the head from behind. | Teardrop hood: one soft point falling **back** along the neck, as in the art direction ("hooded teardrop head"), not up. | Low | S |
| A2-14 | **The signal layer has gaps.** No signal on `printer.basic` (a lure per the art direction: "coin, printer, phone, radio"), `vending.machine` (tagged `lure`), `vehicle.van` (tagged `hide`), `door.vault` (the objective door; locked look), `lift.basic` or `stair.flight` (use). | Manifest `signal` column: 18 assets have one, and these 6 don't. | Add the class signal to each, and extend the lint: a tag of `lure`, `hide` or `exit` implies the matching signal. | Med | S |

Checked and fine:

- **Scale against props:** the characters are 1.81-1.86 m, against a 0.77 m desk, a 2.07 m leaf and 1.9-2.1 m hides. Shoulder width fits a 0.775 m door (16).
- **Torch beam:** `cone.torch.beam` reads well. It comes from the torch socket, is warm and has a soft edge (05, 15).
- **Exit glow, sound ring and last-seen marker:** all read at game zoom, in the right hues (03).
- **Civilian silhouette cue:** the bag and strap read when moving (16).
- **Door open and propped:** both read standing and as stubs (06b, 07).

## Scale: is 1.0 m per tile right?

Yes, keep it.

- **Rooms:** the 4 maps' rooms come out at real sizes: a 6×4 manager's office (24 m²), a 14×6 open plan, a 10×9 server hall, a 14×9 stacks.
- **Corridors:** game corridors are 2 tiles, which gives 1.875 m clear. A guard and a civilian pass each other (shot 16).
- **Passages:** the 1-tile passages (c1-l3 `passage`, `server-3`) are 0.875 m clear, tight but believable for an aisle. A crouched player fits (16).
- **Doors:** a door gap of 0.875 m with 0.775 m clear is a little under the usual 0.8-0.85 m minimum [memory]. It is fine stylised.

The real cost is the wall: 2.8 m on a 1 m grid hides 4 tiles behind every wall at 35°, so cut-away is mandatory. That makes A2-4 the important consequence of the scale, not the tile size itself. At 1.25 m the props would float in oversized rooms, and the round-1 animation critique already showed the gait mismatch.

## 4. Improvements

| id | what | inspired by | fit with this forge | effort | impact |
|---|---|---|---|---|---|
| AI2-1 | **Faction colour masses on characters.** Each role owns one big, top-visible colour area (guard cap crown and shoulders, civilian shirt, player hood crown and yoke), desaturated to the art direction's role hue, with the rest of the body in neutral values one step above the floor. | Shadow Gambit dev diary #3: readability first, "bigger shapes and colors" over detail, and a faction read from one consistent colour (red robes). Kenney Mini Characters (CC0): small colour-blocked figures. | Palette and slot changes on the cloth shells that already exist. Add a role-hue pixel-share check to the readability room. | S-M | High |
| AI2-2 | **Cut-safe signal and identity rule.** Every interactive or story asset keeps a `sig.*` face and one identity cue on its stub after cut (a kick-plate strip below `cut.at`, or a decal on the cap). Wall stubs get the light cap. | The Sims cutaway decor problem (round 1). Architectural plan poché, inverted for a dark scene. | A lint over the built mesh: hide `cut.nodes`, then check that the interactive asset still has a `sig.*` face. | S | High |
| AI2-3 | **Floor-level contract and a placement test.** `conventions.floorTop = 0`, `decalLift = 0.003`. A test places every flat asset and floor VFX on every floor kind. | Engine decal practice (offset decals off the receiving surface) [memory]. | One convention, one test. It stops A2-1 from coming back. | S | High |
| AI2-4 | **An occlusion recipe for the view cone.** The manifest names the method (a depth map from the guard's eye plus a stencil colour pass) and its inputs (eye socket, range, FOV). | Shadow Tactics developers: the view cone is "shadow mapping… stencil buffer" (quoted on the Unreal forum). A Godot community shader reproduces it. | Data and docs only. The game or engine owns the pass. | S | Med |
| AI2-5 | **States designed for the top view.** Every state change has a top-visible delta: leaf-edge tint, badge colour, dial ticks, padlock attachment. | Hitman GO's board read from above (round 1 source). The art direction's clock-dial visuals. | Uses `materialStates` and pivots that already exist, plus one padlock attachment asset. | M | Med |
| AI2-6 | **An honest readability room as the standard test bed.** Characters posed in idle, sneak and crouch; VFX at true values; forge light preset; pickups on the floor; silhouette and greyscale passes; figure-to-floor contrast and role-share numbers in `_readability_sizes.json`. | Round 1 AI-3 and references rule 9. Shadow Gambit: props added "without compromising on readability". | Lift the scratch `room2.html` (about 260 lines; it reuses the viewer modules). | S | High |
| AI2-7 | **Dressing pack** (carried from AI-7): desk lamp as a warm pool source, wall clock, mug, paper stack, binder, exit sign, extinguisher, notice board, room-name floor stencils. Rooms still look empty in shot 03. | Kenney Furniture Kit (CC0) as the checklist. | All within the `item` budget. | M | Med |
| AI2-8 | **A night light preset as data** (with A2-8): ambient, moon, pool, torch and screen-emissive values with units, which the viewer, the readability room and the game iso view all read. | The art direction's "dark about a third of lit, cool tint, warm pools". | One JSON file, read by three consumers. | S | Med |

Not adopted: the Quaternius Modular Character Outfits pack (CC0, made for the Universal Base Characters). It is fantasy-themed, so it doesn't fit office night staff, and the forge's own cloth shells already work.

## 5. Owner questions

1. **Move the floor tiles' top to y = 0 (the slab below the floor)?** Recommendation: yes. Today it buries every floor decal and flat pickup (A2-1).
2. **The player: keep the all-black thief, or give the hood crown and shoulders a visible green mass, with the body lifted one step above the floor?** Recommendation: the green mass and the lift, plus a game-side outline. Today the player is the hardest thing on screen to find (A2-2).
3. **The guard's white cap brim: change it to dark with a rose band?** Recommendation: yes. White is the objective's colour, and from above it reads as a blindfold (A2-3).
4. **The civilian: tone the shirt down and make it the lavender role mass?** Recommendation: yes. Today the civilian outshines the player and every interactable (A2-3).
5. **Cut wall tops light (the plan's wall line) instead of black poché?** Recommendation: light. Tall props keep a dark cap, with their signal and identity copied onto the stub (A2-4).
6. **Delete the 9 stale per-state files?** Recommendation: yes. They are now wrong too (old metallic values) (A1-18).
7. **Keep 1.0 m per tile?** Recommendation: yes (see "Scale").
8. **Try a 45-50° camera in the iso bridge?** Recommendation: a quick game-side test. Shot 18 at 50° shows more floor and more of the head-tops, but the player still reads as a dark hole, so A2-2 comes first.

## 6. Top 5 changes

1. **Fix the floor height contract (A2-1, AI2-3).** Floor top at y = 0, a decal lift rule, and a placement test. This is the smallest change with the biggest effect: footprints, the pool, the cone, the exit glow and the flat pickups all come back.
2. **Make the characters readable from the camera (A2-2, A2-3, A2-13, AI2-1).** Role colour as a large top-visible mass, the player and guard lifted above floor value, the civilian toned down, the guard's brim dark with a rose band, a teardrop hood, and character slots added to the value lint.
3. **Cut-safe kit (A2-4, A2-5, AI2-2).** Light caps on wall stubs, signal and identity that survive the cut, and `server.rack.hi` cut or kept out of play.
4. **States and signals that read from above (A2-7, A2-14, A2-6, AI2-5).** Locked-door leaf tint plus a padlock attachment, vault ticks, gate lock, switch-off badge, signals on the printer, vending machine, van, vault, lift and stairs, and an objective marker anchored at the floor.
5. **An honest harness and light contract (A2-8, A2-12, A2-9, AI2-6, AI2-8).** True emissive, posed characters, VFX through the player, forge lights with units, a night preset as data, and the view-cone occlusion recipe.

## Shots

- `01`-`05`: office with characters and VFX, at game zoom and close, standing and all cut.
- `06`, `06b`, `07`: door states, standing and cut.
- `08`, `09`, `09b`: the signal row, standing and cut, with a 3× crop.
- `10`, `16`: corridor scale at night and in viewer light.
- `11`: silhouette, all cut.
- `12`: forge lights only.
- `13`, `14`, `13c`: a pickup sunk in the floor against the same pickup lifted.
- `15`: close office; the footprints are missing.
- `17`: greyscale at game zoom.
- `18`: 50° camera.
- `19`: floor decals sunk against lifted.
- `20`: office night before and after round 1.

## Sources (read 2026-12-17)

- Shadow Gambit dev diary #3 (Mimimi, after Desperados III): https://www.shadowgambit.com/why-shadow-gambit-the-cursed-crew-looks-so-different-from-desperados-iii-dev-diary-3/ (readability first; "reduce the clutter and noise"; "bigger shapes and colors"; faction read from one consistent colour).
- Shadow Tactics view cone by shadow mapping and stencil, developer quote: https://forums.unrealengine.com/t/shadow-tactics-view-cone-recreation-in-ue-possible/150452 ; Shadow Tactics dynamic detection: https://gamedeveloper.com/design/game-design-deep-dive-dynamic-detection-in-i-shadow-tactics-i- ; community reimplementation: https://godotshaders.com/shader/【shadow-mapping】shadowtactics-desperado-commando-enemy-fov/
- Showing characters through walls with stencils and outlines: https://www.gdquest.com/library/silhouette_2d , https://godotshaders.com/?p=12854
- KayKit Adventurers (CC0, single gradient atlas, 1024 px down to 128): https://kaylousberg.itch.io/kaykit-adventurers
- Kenney Mini Characters (CC0, animated low-poly people): https://kenney.nl/assets/mini-characters
- Quaternius Universal Base Characters and Modular Character Outfits - Fantasy (CC0): https://quaternius.com/packs/universalbasecharacters.html , https://quaternius.com/packs/modularcharacteroutfitsfantasy.html
- Monument Valley, a lone figure against a clean level as a "single striking design object": https://gamedeveloper.com/design/making-the-impossible-possible-in-i-monument-valley-i-
- Round-1 sources (Hitman GO, the Sims cutaway, Kenney Furniture Kit) as listed in `round1-art.md`.

Not verified: the real-world minimum door clear width and decal offset practice ([memory]). No developer source was found for how Desperados III draws characters behind buildings.
