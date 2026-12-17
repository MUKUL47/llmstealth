# 3D switch, steps 3 and 4: stealth view and camera (handoff)

Status 2026-12-17: the iso view (F3 or `?view=iso`) on c1-l3 follows the owner's 4 occlusion rules, draws the 3D versions of the 2D stealth overlays, and has the walk-mode follow camera, wheel zoom and click-to-move. The 2D view (F3 back) and layer 0 are untouched. The sim (game/packages) is not edited.

Shots (SwiftShader, 1600x900, about 2-3 fps):
- `3d-step3-known-cone.png`: three known guards with role-colour outlines and their wall-clipped cones, the player outlined in green.
- `3d-step3-hidden-traces.png` (camera pinned with `?isocam=15,12`): after the player walks back to the yard, no guard is drawn, although the cut walls show the desk and the vending corner. Only traces are left: three last-seen ghosts with dashed cones, and a heard pulse with footprints where the hidden roamer walks.
- `3d-step3-route-ghost.png`: Z held. The label reads "ROUTINE next 6 s, if nothing changes", and the cage guard's dotted path ends in a facing tick.
- `3d-step3-camera-follow.png`: a click-to-move walk with the camera following at 1.8x zoom. The player behind the van shows the x-ray rim.

## New modules (game/apps/web/src/iso/)

- **`stealth-view.ts`:**
  - `stealthLayers(view, knowledge, floor)`: a pure function. It returns the figures, the hidden characters, the known cones, and the traces (ghosts, heard steps, torches under doors).
  - `gateNodes(nodes, layers, knowledge)` hides any character node that the rule hides.
  - The `StealthView` class hangs off `addUpdater`. It draws:
    - outlines;
    - every known cone at once, clipped by the sim's sight segments, with an outline and a detection wedge (the cone filled out from the eye to the meter);
    - stage icons over guards (? curious or suspicious, ! alerting or spotted);
    - heard pulses with footprints facing along the guard's own previous step;
    - last-seen ghosts;
    - torchlight under closed doors;
    - the player's noise rings;
    - exit glow;
    - the LAST SEEN marker;
    - route-ghost paths.
  - `window.__isoStealth` lists the last frame's figures, hidden characters, cones and trace counts, for checks.
- **`route-ghost.ts`:**
  - `ReplayFork` keeps one spare run, replayed from a fresh start with the rewinder's command log, under a time budget per frame. It drops the spare when a rewind cuts the log.
  - `ForecastJob` and `forecastRoutes` step a fork 120 ticks (6 s) with the player stopped and record the guards they are given. The work is sliced across frames.
  - `HeldTimeScale` eases the clock to 0.3x while the key is held and back to 1 on release.
  - `RouteGhost` ties these together.
  - `lureForecastEnabled(difficulty, override?)` and `LureForecastHook`: the rule-3 hook and setting.
- **`follow-camera.ts`:** a port of walk-mode's `smoothDamp`: 0.22 s lag, 0.45 s look-ahead capped at 1.6 m, and wheel zoom from 1x to 2.6x. A jump of more than 6 tiles (rewind or restart) cuts instead of panning.
- **`pick.ts`:** the screen-to-floor ray of the fixed ortho camera, without Three, returning the point and its tile. `projectFloor` is its inverse.
- **`vfx.ts`:** a loader for the forge VFX glbs (additive blend, no depth write, own materials per instance), a `Pool`, and plain fallback shapes.

## How the 4 rules are met

1. **Traces only for unseen guards.** The "known" flag is the client's existing `PlayerView` visibility (option B: line of sight, peek, open door, same room, near). Nothing new is invented. `demo.ts` passes `known = pv.showAll || visibleNow.has(id)` and `character = isCharacter(...)`.
   - The frame already drops those guards (`applyPlayerView`). The stealth view also gates the nodes, so no other path can draw one through the cut walls.
   - During the caught replay, the frame's own list is used, so the catcher shows.
2. **Route ghost.** Hold Z, in the iso view only. Known guards (guard or captain roles in `visibleNow`) get a dotted path for the next 6 s, and time eases to 0.3x through `stepper.advance(dt * scale)`.
   - The fork never touches the live run: it is a separate start fed the same log, the same mechanism as rewind.
   - The sim keeps WeakMap state outside the ECS, so no snapshot or clone exists.
   - The demo session has no LLM director, so "director off" holds by construction. The label still says "routine".
   - A guard who leaves sight drops out of the drawn forecast.
3. **Lure forecast.** Only the hook and the setting exist. It is on for easy and normal and off on hard, and `?lureforecast=0/1` overrides that.
   - `lureForecast.use()` marks it used.
   - The debrief voids the ghost star once it is used.
   - Nothing calls `use()` yet.
4. **All known cones at once,** clipped by walls, each with its detection wedge.

## Hook edits to shared files (small)

- **`iso-renderer.ts`:**
  - `followCam` (a `FollowCamera`) replaces the old 8/s ease. The camera zoom is the rig zoom times the follow zoom.
  - `unproject` now uses `pickFloor` and returns `{ x, y, tx, ty }`.
  - `setOwnOverlays(false)` turns off the renderer's own cones, ghost capsules and heard rings while the stealth view draws them.
- **`view.ts`:** `zoom(deltaY)` was added, and `toWorld` returns the tile too.
- **`demo.ts`:**
  - a lazy import of the stealth view after `whenReady`;
  - Z key state, plus `routeFrame()` feeding the stepper's time scale;
  - the `RouteGhost` built in `boot()` from the same `start` the rewinder uses;
  - the lure hook in `showDebrief`;
  - a wheel listener (iso view, not photo mode);
  - left-click to move: a target walked with `steerIntent`, cancelled by any move key, steering, Q, arrival (0.5 tiles) or a 10 s timeout.
  - Existing hotkeys are unchanged. Z, the left mouse button and the wheel were unbound in play.
- **`vendor/three.module.d.ts`:** loose stubs for Sprite, SpriteMaterial, ConeGeometry, SkinnedMesh, LineLoop, LineBasicMaterial, CanvasTexture, Raycaster, Plane, MeshNormalMaterial, GreaterDepth and BackSide.
- **`game/tools/forge-sync.mjs` and `forge-map.json`:** a new `vfx` list. forge-sync copies `out/vfx/<id>.glb` to `public/forge/vfx/` and has been re-run. There is no sha256 check, because the forge manifest has none for VFX.

## Tests and checks

New tests (vitest, 14 in all):
- `apps/web/test/stealth-view.test.ts`: a hidden guard gives traces only (no figure, no cone; ghost, pulse and torch kept); all known cones show; node gating works.
- `apps/web/test/route-ghost.test.ts`:
  - the forecast is deterministic;
  - it equals what the live run then does with the player still;
  - the live state hash is unchanged;
  - a log cut drops the spare;
  - the time scale settles at 0.3, and the sim steps about 0.3 x 40 ticks over 2 s held, in whole ticks.
- `apps/web/test/pick.test.ts`: a tile centre's screen spot picks that tile; the result matches a Three.js raycast to 1e-6; project inverts pick.

Results:
- Targeted run: 30/30, including anim-driver and set-scene.
- `pnpm typecheck` is clean.
- Not run: the full `pnpm test`.
- One sim tick on harbour-4 costs about 0.27 ms in Node. The replay budget is a share of the frame: about 1 ms idle and 4 ms held at 60 fps, more on slow frames.

## Gaps and notes

- **Replay cost grows with run length.** Each forecast consumes the spare, and the next spare replays from tick 0. After one press, a refresh comes when a new spare catches up, which takes about T/600 s held at 60 fps. Keeping a spare warm costs one extra sim tick per live tick in the iso view. A real fix is a world snapshot in the sim (packages), which is not done here.
- **X-ray rim:** applied to the player and to every drawn (known) character, behind any nearer geometry. The critic's A4-8 refinement (only behind occluders of 1.2 m or more, or the whole body once any part is hidden) is not done.
- **Second player figure:** the sim's own player entity (79 on c1-l3) is still drawn under the view's `-1` (noted in step 2), so both get outlines. It is invisible in the shots, since they overlap.
- **Not ported:**
  - forge-style torch beam meshes (the renderer's 2 spot lights remain);
  - off-screen markers in 3D (the 2D DOM arrows still show);
  - peek-specific visuals;
  - alarm beacon VFX;
  - footprints from VFX animations (placed statically instead).
- **Cone fill is subtle** on lit floors (opacity 0.3 + 0.15 × meter); outlines are 1 px WebGL lines. The art critic should judge.
- **No hint text** for Z, click-to-move or the wheel: the keys strip and the settings table come from `input` bindings in packages. They need a `routeGhost` client binding there (and a pad button) plus a shell setting for the lure forecast.
- **Route ghost is iso-only.** Nothing is drawn in 2D, and the key is ignored there.

## Forge needs

1. VFX entries (file and sha256) in `out/manifest.json`, so forge-sync can verify `vfx/*.glb`.
2. A ghost VFX tuned for night floors: authored at 0.2 body opacity, the game multiplies it by 2.2.
3. A dashed floor-path or route material (the research's "S" item); the game uses instanced dots for now.
4. A thicker cone rim (critic A4-5), or a ribbon variant of `cone.view.guard`, since WebGL lines are 1 px.
5. An `entityId` on character placements, if sets ever carry characters (unchanged from step 1).
