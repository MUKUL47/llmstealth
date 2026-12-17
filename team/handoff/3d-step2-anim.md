# 3D switch, step 2: animation driver (handoff)

Status 2026-12-17: the iso view (F3 or `?view=iso`) draws skinned forge characters, and the animation driver runs them. That covers the player, the guards and the civilians, on c1-l3 in headless Chromium (SwiftShader). The 2D view and layer 0 are untouched, and the sim does not depend on any of this.

Shots (SwiftShader, about 5 fps):
- `3d-step2-guards.png`, `3d-step2-walk.png`: guards on the set, the van driver (civilian) and the player.
- `3d-step2-run.png`: the player runs toward the camera.
- `3d-step2-crouch.png`: the player crouch-walks away from the camera.

## Files

- `game/apps/web/src/iso/anim-driver.ts`: the pure driver. It imports nothing from Three or the sim.
  - `tablesFromManifest(manifest, characterId)` reads `locomotion.gaits`, `stops`, `turnClips`, `turnRate` and `idle`, plus every clip on the character's rig: duration, loop, fps, `turn`, and events. The `from` markers are dropped.
  - `new AnimDriver(tables, role).update(input, dt, posDt?)` returns an `AnimCommand`: clip, time, rate, loop, fade, serial, overlays, facingDeg, visible, events, gait and down.
  - Exports `pickTurnClip`, `pickStopClip`, `gaitRate`, `easeFacing` and `modelYaw`.
- `game/apps/web/src/iso/anim-view.ts`: `EntityView` to driver input.
  - `crouch`/`hiddenCrouch` mean crouched; `ko`/`dead` mean down; `alert` means alerted; `suspicious` means searching.
  - A takedown hold of at least 0.7 counts as a strike, and the player is carrying while any entity has a `carrier`.
- `game/apps/web/src/iso/anim-chars.ts`: the `CharacterAnimation` wiring.
  - Hangs off `IsoRenderer.addUpdater` and puts a `SkeletonUtils.clone` of the role's character glb under each `characterNode`. The capsule stand-in (`userData.body`) is hidden.
  - One `AnimationMixer` and one `AnimDriver` per character. Clips are shared from `anim/humanoid-v2.glb` and `.imported.glb`.
  - `window.__isoAnim()` lists the current clip, gait and rate for each character, for checks.
- `game/apps/web/src/demo.ts`: about 10 lines that load the wiring through a dynamic import once the iso view is ready, so the 2D game never fetches it. The player's `caught` flag comes from `caughtAt`.
- `game/tools/forge-sync.mjs` also copies the manifest's characters and animation libraries, with the same sha256 check, and keeps them in the copied manifest. It has been re-run, so `public/forge/` now holds the 4 character glbs and `anim/`.
- Vendor typings: `SkeletonUtils.d.ts`, plus `AnimationMixer`, `AnimationClip`, `LoopOnce` and `LoopRepeat` in `three.module.d.ts`.
- Tests: `game/apps/web/test/anim-driver.test.ts`, 13 tests. `vitest.config.ts` and `tsconfig.test.json` now include `apps/web/test`.

## Rules the driver applies

- **Gait choice:** the role's gait nearest the speed, with 0.1 m/s hysteresis.
  - Player: sneak, walk or run. Crouched uses crouch; carrying uses drag.
  - Guard: cautious, walk or run.
  - Civilian: walk or run.
- **Rate:** speed / gait speed × table rate, clamped to 0.25-2.5. A gait change keeps the normalised phase and cross-fades over 0.25 s.
- **Speed:** estimated from the interpolated position over real time (`posDt`), not the renderer's clamped `dt`. Holding still for 0.05 s snaps the speed to 0, so a halt keeps the cruise speed for the stop check.
- **Stop clip:** on a halt from at least 0.6 × the gait speed, play the stop of the heel strike nearest the current gait frame, either way round. It starts at once with a 0.1 s fade; it does not wait for the strike as walk-mode does, because the sim has already stopped.
- **Turn clip:** a facing change of at least 90° from a standstill plays a turn clip, standing only (not crouched or carrying). The bands are ≤112° for the 90 clip, ≤157° for the 135, and 180 above that, on the signed side. The clip plays at 1.5x when alerted.
  - While it plays, the model holds its facing and the root shows the turn. At the end the body takes the clip's yaw, with a 0 fade.
  - Moving cuts it, and the body keeps the share of the turn it got through.
  - The brief said 90°; the forge contract says to step from 45°. The threshold is `turnClipMinDeg`.
- **Facing:** eased to the sim facing at no more than 120°/s, 180°/s when alerted, or the gait's turn rate (run and cautious are 180). Above the cap it slows over the last few degrees.
- **One-shots**, by priority. Each ends back on the right loop, and events fire once:
  - down: `imp_knocked_down`, then `imp_lie_idle`;
  - caught: holds its last frame;
  - hide in/out, stun, body pick-up/drop;
  - strike (`impact`), use_high (`use`);
  - peek in, hold, out;
  - crouch in/out, from a standstill only.
- **Loops:** role idle with its overlays, crouch idle, listen, the drag pose held (rate 0) when carrying while still, peek hold. The player's standing idle is `idle`, not the manifest's `crouch_idle`.
- **Overlays:** the base clip runs without the overlay's mask bones, and the overlay owns them. This is the forge's `character-player.js` recipe.

## Verified (one headless Chromium run, c1-l3, `?showall`)

- **Guards:** `walk_guard` on patrol at rate 0.92-1.0, `walk_cautious_stop_R` and `walk_guard_stop_L` on halts, and `idle` with the torch and belt overlays.
- **Van driver:** idle with `hold_strap_L`, and `turn_90_L` when it turned.
- **Player:**
  - S gives jog (`player.walk`) at 0.91;
  - Shift gives `run` at about 0.95;
  - C held gives `crouch_in`, then `crouch_idle`;
  - C+W gives `crouch_walk` at 0.86;
  - letting go gives idle.
  - The facing looks right in the shots: running toward the camera faces it, crouch-walking up-screen shows the back.
- The rates sit under 1 because the sim runs slightly behind real time at 5 fps. Rate follows the measured speed, so the feet still match.
- `pnpm typecheck` is clean. Driver tests: 13/13 pass. The full `pnpm test` result is in the report.

## Known gaps and notes

- **Root travel is stripped (`root.position` tracks removed),** because the sim owns where a body stands. As a result:
  - Stop clips slide the feet back by their stop distance (0.2-0.8 m) over about 1 s.
  - Strike, hide and crouch steps play in place.
  - The fix is a sim-side deceleration, or in-place stop variants from the forge.
- **Hiding in a container:** the player leaves the view while `Hidden` is set, so the character node goes away and `hide_in`/`hide_out` never play.
  - The demo needs to keep the player in the view with a hide flag, the target container and its socket.
  - The driver is ready for it (`flags.hidden`, `visible: false`).
- **Not in the view yet:** `peek` (with a side), `listen`, `use_high` and `stunned`.
  - Pass them through `CharacterAnimation`'s `extra(id, role)` when the sim or demo exposes them. Only `caught` is wired.
- **Strike timing:** the strike starts at 70% of the takedown hold, which is an estimate. It should start `impact` (0.3 s) before the hold ends, which needs the hold length in the view.
- **Second player figure:** the iso renderer draws the player twice, as the view entity `-1` and the sim entity (id 79 on c1-l3, `player.*` sprite). Both get a skinned player in the same spot. This predates step 2, in the renderer or the demo view.
- **Crouch:** it is a hold, not a toggle, in a fresh profile (headless run), unlike the DESIGN note "crouch is a toggle by default".
- **Roles:** captains use the guard body; VIPs and operators use the civilian body; drones keep the stand-in.
- **Fading:** each instance gets its own material copies, so it can fade alone with `alpha`. The 2D role tint (crouch and hidden colours) does not apply to the forge model.
- **Cost:** the frame is unprofiled. Each character runs one mixer with 1-3 actions; masked clips are cached by clip and overlay set.

## Forge gaps

1. In-place (or root-split) stop clips, or a stop distance the game can feed back into the sim. Without them, stops slide once root travel is stripped.
2. Crouch turns and crouch peeks: still missing (see round4-anim-fixes, "Not done").
3. A drag idle clip: the game holds `drag_body` at rate 0.
4. A standing player idle in `locomotion.idle.player`: the manifest says `crouch_idle`, which reads as crouched.
5. Clip `turn` signs are the only source for the turn yaw; `turn_180` is +180 and `turn_180_R` is -180. Exactly 180° picks the left clip.
