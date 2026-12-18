# 3D fix round 4 (game, iso view): framing, spotted beat, van, rod, HUD, ghosts, route label

Status 2026-12-18: the 8 items from the round-4 brief (from `team/critique/3d-r2/REPORT.md`) are done or traced, all in game/apps/web. No package, map, sim, forge or test-suite files were edited. Items 4 and 6 were started after `3d-fix3.md` landed.

## 1. Camera clamp (`iso/camera-clamp.ts`, used in `IsoRenderer.draw`)

- The follow target (after its damping and look-ahead) is clamped so the floor point under each **screen edge midpoint** stays over the map bounds plus 0.75 tiles.
- Corners are left out on purpose. On a 45° view they reach about twice as far along the map diagonals, so demanding them as well would pin every frame to the map centre. Small corner triangles of void remain.
- After the clamp the player is pulled back into the safe part of the screen (|x| ≤ 0.7, |y| ≤ 0.6 of the half view). Seeing him wins over hiding void, so at a map corner he sits off-centre.
- A minimum zoom keeps a small level from showing void at max zoom-out. c1-l3 needs none (floor 0.6 against zoom 1).
- **Opening shot:** the camera now starts at (8.1, 17.9), not on the player at (7.5, 20.5). The left third of void is gone, and the frame holds the van, the yard and the corridor mouth.
- Photo mode and the `?isocam` pin are not clamped.
- `__isoCam()` returns the last camera (target, half sizes, zoom).

## 2. Spotted beat (`iso/spot-fx.ts`, wired in demo.ts)

Shadow Tactics slows the game and turns the view to the spotter; Mark of the Ninja makes "you are seen" explicit. Each **stage up** of an observer (the sim's `stage` event) starts:

- **Slow-down:** 0.25 s of real time. The sim runs at 0.3× for the first third, then eases back to 1.
  - A cooldown of 0.8 s stops a meter that climbs several stages from chaining slow-downs. "spotted" always slows.
  - It goes through `stepper.advance`, the same path as the Z route-ghost slow scale, so input is never held.
- **Camera nudge:** a sine bump of up to 1.4 tiles toward the spotter over 0.6 s. It is added to the follow target before the clamp, and is off with reduced motion.
- **Edge cue:** a disc with "!" and a pointer on the screen edge, toward each spotter who is off screen. It fades over 2 s, amber while curious or suspicious, red from alerting.
  - The objective arrow is a bare chevron, so the two don't read alike.
  - It is hidden in photo mode, with Tab held, in the caught replay and with the shell open.
- **Bigger "!":** stage icons are 0.85 m for "!" and 0.6 m for "?" (were 0.5 m), raised so they clear the head. A stage up pops the icon: a 0.4 s overshoot to about 1.6× that settles back.
- Iso view only. The 2D view keeps its own spot ring and red frame.
- **Harness hooks:** `__demo.spot()` reports the live cues, scale and nudge. `__demo.holdFx(true)` stops the beat's clock, so a SwiftShader screenshot (1-3 fps) can catch the moment.

## 3. The first D press and the "hologram on the van"

**Cause: neither the hide spot nor the hide visual.** The player never hides (`action` stays empty, and he is never `Hidden`).

- The spawn (7.5, 20.5) sits 0.5 tiles from the van's sim footprint (tiles 8-11 by 18-20).
- D is screen-right, which is map (+x, −y). The sim slides him along the van's west face to (7.65, 17.8), just behind it as the camera sees it.
- The van is 2.45 m tall, so the occlusion probe turned his x-ray rim on, and he showed as a green see-through figure over the van's roof. In dark spots the green comes from the body lift's hood colour (3d-fix3).

**3D fix (`merged-cut.ts`, `IsoRenderer.cutVehicle`):**

- A vehicle drops to a 0.9 m stub while the player stands in its screen shadow, like the cut walls. The probe ignores a cut van, so the x-ray stays off.
- The forge merges the van into the static cells: its own node holds only sockets. That is why the old per-prop cut never touched it.
- `MergedInstance` edits the van's vertex range in the merged cell meshes, found through `extras.forge.merged.instances`.
- **Side effect, fixed:** the van's drive-off move only moved that socket node, so with merged sets the van would never have left. `cutVehicle` now shifts the vertex range by the entity's move too. This was not seen live, because the van leaves at 04:10.
- **For the map owner (not edited):** the spawn is right against the van, so most first moves bump it. Moving the spawn 1.5-2 tiles south, for example to (7, 22), would make the first step read cleanly. The REPORT gives the same advice.
- **For the forge (not edited):** placements that move (vehicles) should opt out of the static merge (`"merge": false`). The game workaround works, but a moving prop in merged cells is fragile.

## 4. The "torch beam" rod

**Cause: not a torch.** Hiding mesh groups one by one found it: it is the ramp's **roll-shutter curtain** (`door_ramp_shutter-curtain`). Opened, it rolls up into a 3.8 m strip at 2.33-2.40 m. With every wall cut to 0.9 m, that strip floats over the desk room as a thin dark bar, and in the close caught replay it lines up with Lowell's torch hand.

- **Fix (`IsoRenderer.hideFloating`):** a door's mesh whose lowest point is above 1.5 m hides while the door's own cut parts are hidden, and comes back with them.
- The desk room no longer shows the bar. Compare `fix4-spotted.png` with 3d-r2 `04-desk.png`.
- No material or blending change was needed.

## 5. Start HUD

- **Key strip:** in the 3D view the 3 extra rows (Z, Left click, Wheel) now **follow** the 4 basics instead of joining them. The start strip is 4 short items in 2 rows, 360x57 px (was a single row of about 1,050 px).
  - In the 3D start strip, labels drop ", next 6 s", and "use, open, take" becomes "use". F1 still shows the full table with full words.
  - CSS `#keys.short.iso`: max-width 24rem.
- **Prompt card (3D):** placed by `hud-place.ts` `placeCard`.
  - It goes over the model's top (forge footprint height for set props, so the merged van gets its 2.45 m).
  - If that covers the player's screen box (feet to 1.9 m, ±36 px), it tries below the target, then the side away from him, then the other side. It stays on screen.
  - The van card now sits over the van, clear of the player (`fix4-hud-start.png`).
  - The 2D placement is unchanged.
- Neither ever covers the player: the strip sits bottom-right, and the clamp's safe zone keeps him above it.

## 6. Last-seen ghosts (`iso/ghost-look.ts`)

- The forge ghost VFX is re-skinned at pool creation as:
  - a desaturated slate (#9aa6b8) stipple: a 2x2 checker discard, so it is see-through with no sorting;
  - a hard edge outline (EdgesGeometry, 50°);
  - a "LAST SEEN" tag over the head.
- It no longer reads as a pale person standing there (`fix4-ghost.png`).
- **Note for the owner:** the guard ghost's "LAST SEEN" tag shares its words with the red marker of where guards last saw the player (map-info). If that confuses, the ghost tag could become "WAS HERE".

## 7. Floor grid: forge-side, not changed

The yard and corridor floors carry their tile grid as a `floor.grid` slot. The set merges it with the floor slab into the vertex-colour cells, so the game can't tell grid triangles from floor triangles without guessing colours.

**For the forge:** keep `floor.grid` unmerged (its own material), or bake the grid out. The game can then fade it near the cursor or the route ghost. The game's own fallback floor shader (levels with no set) still draws its tile pattern.

## 8. Route label with no guard in sight

`stealth-view.ts` `routeLabel()`: with Z held and no known guard path, the label says "no guards in view", not the ROUTINE caption over nothing.

## Shots (`team/critique/3d-r2/`)

| File | What it shows |
|---|---|
| `fix4-opening.png` | The first gameplay frame, clamped: no left-third void, and the compact strip |
| `fix4-hud-start.png` | After the first D press: the van cut to a stub, the player whole behind it with no x-ray, the card over the van |
| `fix4-spotted.png` | A spotted moment frozen in the beat: the big popped "!", with the desk room free of the rod |
| `fix4-edge-cue.png` | An edge cue for an off-screen spotter. **Staged:** the view is pinned with `?isocam=14,22` while Teague's stage-ups fire near the desk. |
| `fix4-ghost.png` | Last-seen ghosts: stipple, outline, LAST SEEN tag |

**The look in these shots is not mine.** It is another agent's work-in-progress night look and cones: blueprint unseen rooms, warm lit pools, hatched cones.

## Tests and checks

- **New:**
  - `apps/web/test/camera-clamp.test.ts` (5): no clamp mid-level; the spawn edges stay over the level; the player stays in the safe zone at all 4 corners and the spawn; continuity; a small level is centred and gets a zoom floor.
  - `apps/web/test/spot-fx.test.ts` (7): stage up versus down or repeat; the slow-down shape and cooldown; the nudge and reduced motion; the pop and cue lifetime with tracking; edge-cue placement; the route label; card placement.
- **Targeted run:** the 2 new files give 12/12. apps/web/test gives 73/73. Web `tsc --noEmit` is clean.
- **Vendor stub:** `three.module.d.ts` gained `EdgesGeometry` and `LineSegments`.
- **Browser:** my own vite on 8874 with HMR and watch off (`scratchpad/fix4/vite.fix4.config.mjs`), restarted after each edit, and one headless Chromium at a time. Both were stopped by pid or `browser.close()`. One probe run was killed by its timeout; its Chromium exited with it (checked).
- SwiftShader runs at 1-3 fps, so the 0.25 s slow-down and the 0.6 s nudge were checked through `__demo.spot()` values and the unit tests, not by eye.

## Notes for the migration scribe

- **Iso camera:** edge-midpoint map clamp with a 0.75-tile margin, a player safe zone of 0.7 × 0.6 of the half view, and a zoom floor for small levels.
- **Spotted beat** per stage up:
  - a slow-down of 0.25 s at 0.3×, with a 0.8 s cooldown;
  - a 1.4-tile camera nudge over 0.6 s;
  - an off-screen edge cue for 2 s (amber, then red from alerting);
  - the "!" at 0.85 m with a 0.4 s pop.
- Vehicles cut to 0.9 m when the player is behind them.
- Door parts floating above cut walls hide.
- **Start key strip:** basics first, then the 3D hints, in short words.
- **3D prompt card:** over the target, never on the player.
- **Guard last-seen ghost:** a slate stipple, an outline and a "LAST SEEN" tag.
- **Route label:** "no guards in view" when there is no path.
