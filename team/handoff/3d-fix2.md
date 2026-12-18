# 3D fix round 2 (game, iso view): handoff

Status 2026-12-18: the iso view on c1-l3 gets back most of the 2D map information, thicker cones with a range arc, route ghosts tied to their guards, and speech bubbles beside the head. The forge's 1.70 m characters are synced in and the `?charscale` toggle is gone. All edits are in game/apps/web. No package, map, sim, test-suite or forge files were edited.

## Shots (`team/critique/3d-r1/`, SwiftShader, 1600x900, seed 7)

| File | What it shows |
|---|---|
| `fix2-before-desk.png`, `fix2-before-route.png`, `fix2-before-corridor.png`, `fix2-before-overview.png` | Before this round. The overview shot is the same zoom as the default, because the wheel was already at its minimum. |
| `fix2-scale.png` | The player crouched by the security desk, with the van in the same frame, at the game camera (the coordinator's scale shot). Z was held so the lit room would not end the run. |
| `fix2-after-route.png` | Z held: each guard's path in its own tint, with a ring at his feet and a leader to the path. The label sits at a path end 3 m or more from the player. |
| `fix2-after-desk.png` | A caught frame from an earlier run, kept because it shows the room labels and the item badges up close. |
| `fix2-after-lock.png` | The padlock badge over the locked yard gate, plus doc, switch and objective badges. |
| `fix2-after-start.png`, `fix2-after-corridor.png`, `fix2-after-zoomed.png` | Start, the yard, and the wheel zoomed in (label alpha 0.25). |

## 1. 2D information brought back (`iso/map-info.ts`, new `MapInfoView`)

Wired in demo.ts next to the stealth view. `window.__isoInfo` lists the labels, item badges, locks and the label alpha.

- **Room labels:**
  - They use the 2D `placeLabels` and are painted flat on the floor (depth-tested, so a desk standing on one hides it).
  - Size is 0.6 m, falling back to the 2D 0.28 m where a room is too small.
  - Placed by the room's north edge, not the 2D south inset: in 3D the south edge is the camera side, where the cut wall hides it.
  - Colour is `hud.textDim`. The room holding the current objective draws white, as the 2D `drawObjectiveLabel` does.
  - Alpha by wheel zoom: 0.9 at 1x, down to 0.25 at 2.6x (`labelAlpha`).
  - All 10 c1-l3 rooms are placed.
- **Item and objective badges:**
  - The pack's own badge shapes (`tokens.interactive.badge`), drawn by the pack drawer onto a sprite, so they match 2D.
  - Each sits 0.45 m over the model's measured top (`IsoRenderer.topOf`, a Box3 per node, cached). It is not depth-tested.
  - Same class rules as 2D `drawBadge`:
    - no badge on doors or thrown coins;
    - no objective badge on the current objective, which keeps its ring and the host pin.
  - Quiet alpha is raised from 0.55 to 0.8 so it reads over 3D.
  - On c1-l3: exit, 2 switches, 5 docs and the optional memo.
- **Door lock:** a padlock badge (the 2D padlock, larger, on a dark disc) at 1.45 m over every shut locked door, on c1-l3 ids 5, 10 and 13. The set's own "locked" material state still applies under it.
- **LAST SEEN:** the marker carries a "LAST SEEN" text sprite, as in 2D.

Deliberately left out, compared with render-canvas2d:
- The door swing arc and the blue open-door colour: the 3D leaf swings, and the set has an "open" material state.
- The guard facing dot: the 3D body shows facing.
- Item halos, lift plates and pings: the current objective keeps its pulsing ring.
- Coin glint, side faces, wear trim, motes, the dark fog and the 2D light map: the set lighting covers these.
- The "seen by" arcs (`drawArcs`, `drawSeenBy`): the stage icons and the meter wedge carry this in 3D.
- Peek cones: not ported (already open from step 3).
- Exit chevrons: the exit glow plus the exit badge stand in.

## 2. Cones (`stealth-view.ts`)

- The 1 px `LineLoop` rim is replaced by a flat ribbon 0.075 m wide (about 4 px at zoom 1, `ribbon()`).
- **Range arc:** a dashed ribbon (0.06 m, dashes 0.28/0.16) at full range, where walls don't cut it (`arcRuns`, `dashes` over the unlit `conePolygon`). A cone shortened by darkness still shows how far it would reach in light. Civilians get no arc, as in 2D.
- **Fill:** 0.42 + 0.15 × meter, up from 0.30. Civilians stay at 0.26.
- All known cones still draw at once, and the wall clipping is unchanged.

## 3. Route ghost tied to its guard

- One tint per guard in sight, stable by id order (`routeTints`). The tints avoid the player green, the cone amber and the role red.
- Each path gets:
  - a ring at the guard's feet;
  - a dense dotted leader from the guard to where the forecast path picks up (the forecast is a moment old);
  - dots and the end tick in the guard's tint.
- **Label:** smaller, and placed at the path end nearest the player that is at least 3 m from him; otherwise below and in front of his feet. It is never over his head (W5).

## 4. Other S items

- **P5, speech bubbles (demo.ts placeBubbles, demo.html CSS):** in the iso view a bubble sits beside the head at 1.6 m, on the side away from where the speaker looks, with a side tail. The 2D placement is unchanged.
- **Stage icon (? and !)** height is lowered from 2.15 to 2.0 m for the 1.70 m bodies.
- **Not done:**
  - P1 camera clamp, no void: the rotated ortho view needs a proper fit, which is more than S.
  - W8 ghost look (forge VFX).
  - W6 draws (still about 630 in the desk room, against 632 before).

## Coordinator items

1. **forge-sync:** run (93 models, set c1-l3, 6 VFX, 4 characters, 2 animation libraries), no errors.
2. **`?charscale` removed:** `ISO_DEV.charScale`, the model scale in anim-chars.ts, and the now-unused `scaleGaits` in anim-driver.ts.
3. **Rates in the browser:**
   - player walk (sneak gait) 1.016;
   - idle 1.0 for the player, guards and civilian.
   - The run sample was empty: the player had stepped into a hide spot. Guards were idle at the sample moments.
4. **Van:** at the default camera the new van reads as a real van next to a 1.70 m player (`fix2-scale.png`, `fix2-after-zoomed.png`). No clipping shows at the game angle. The 0.5 m overhang at each end can't be told apart from the yard edge in these shots, and the rear-doors prop inside it is not visible. The map pass still owns the 5x2 slot.

## Tests and checks

- **New:** `apps/web/test/map-info.test.ts` (8): lock-state mapping, item badge class rules, label alpha by zoom, ribbon width and segments, arc runs, dashes, stable route tints, and label spot off the player.
- **Targeted run:** apps/web/test gives 43/43. Web `tsc --noEmit` is clean.
- **Browser:** my own vite on 8857 with HMR and watch off (`scratchpad/fix2/vite.fix2.config.mjs`), restarted after each edit. vite and Chromium were stopped by their own pids or `browser.close()`.
- The vendor three stub gained `Box3`.

## Notes for the migration scribe

- New 3D overlay layer: floor room labels (north-edge placement, zoom fade), item badges, door padlocks, the LAST SEEN text.
- The cone rim is a ribbon, with a full-range dashed arc.
- Route ghost: per-guard tints, a start ring and a leader.
- Iso speech bubbles sit beside the head.
- The `?charscale` toggle is gone.
