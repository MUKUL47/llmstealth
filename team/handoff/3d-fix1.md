# 3D fix round 1 (game, iso view): handoff

Status 2026-12-18: the six game-side fixes from `team/critique/3d-r1/REPORT.md` are in game/apps/web, with small edits in game/packages/input and game/packages/shell. No changes in forge/, the c1-l3 map files, game/packages/senses or the sim speed config.

Shots, from one headless Chromium run on SwiftShader at 1600x900 on c1-l3 with seed 7, all in `team/critique/3d-r1/`:

| File | What it shows |
|---|---|
| `fix1-hints.png` | The start: one solid player with a green outline and no see-through blob. The key strip carries Z, Left click and Wheel. |
| `fix1-crouch-walk.png` | Crouched after a single C press (toggle): one figure playing one clip |
| `fix1-default-desk.png` | The player in the desk lamp pool at (17.5, 11.5). The meter reads LIGHT LIT, sim 433. |
| `fix1-xray-occluded.png` | The x-ray rim on, with the player behind the 2.8 m border wall |
| `fix1-walls-1.1.png`, `fix1-cam-45.png`, `fix1-charscale-0.885.png` | Defaults (left) next to each toggle (right). The sim ran on between the shots, so the guards stand in different places. |

## 1. Player drawn once (B1)

- **Cause:** `headless/play.ts` spawns the player with an asset, so `session.assetOf(player)` is set and `boot()` puts the player in `spawned`. The frame built a view for every spawned entity, which included the sim player (id 79). It then added the player view `-1` on top, so every renderer drew two players.
  - In 2D the two discs overlapped exactly.
  - In 3D the result was two skinned bodies, with one body's x-ray rim showing through the other.
- **Fix:** `apps/web/src/frame-entities.ts` `drawnSpawned()` leaves the sim player out, and demo.ts uses it in the frame loop. `-1` stays the only player view.
- **Checked:** `__isoAnim()` lists one player (`-1`) and the civilian. During crouch-walk one figure plays `crouch_idle` or `crouch_walk`.

## 2. X-ray rim only when occluded (B3)

- **New `iso/occlusion.ts` `OcclusionProbe`:**
  - It bakes the set's triangles that reach 1.2 m or higher into a 1 m grid. On c1-l3 that is 38.5k triangles, built in about 30 ms on first use.
  - Each body gets 9 rays toward the camera: 3 heights by 3 side offsets.
  - Only a hit at 1.2 m or higher on a visible mesh counts, so cut walls, desks and the floor lip never count.
  - A moved node (door leaf, van) is re-baked.
  - Cost in Node is 2-10 µs per call.
- `IsoRenderer.occluded(x, y)` calls `prepare()` once per frame.
- StealthView shows the rim parts only when the probe says the body is occluded. The hull outline is unchanged.
- With no set bound, the renderer returns undefined and the old always-on rim stays.
- `__isoStealth.xray` lists the ids with the rim on.
- **Result:** with walls-down, little stands 1.2 m or taller, so the rim now shows rarely:
  - behind the map-border walls and the van;
  - in 2 stacks tiles.
  - Not in the desk room.

## 3. Hints (B5)

- **Input:**
  - new `CLIENT_BINDINGS.routeGhost` (Z) and `walkTo` (mouse 0);
  - `controlRows` gained 3 rows: "Guard routes, next 6 s (hold, 3D)", "Walk to a spot (3D)" and "Zoom (3D)" with the `mouse.wheel` glyph;
  - shell `glyphs.ts` names `mouse.wheel` as "Wheel".
- **demo.ts:** in the 3D view, with keys (not the pad), the strip shows the 3 rows for the first 60 s. Each row drops once used.
  - F1 lists them only in the 3D view.
  - The 2D strip is unchanged.
  - `ROUTE_KEY` now reads the binding.

## 4. Light meter (B6): the cause is mostly in the sim

- **The sim's lit map is right for its rules.** The critic's spot in shot 02 is behind the service lift (`lift-service`, tile 18,11). In `lightAt`, `sightBlocked` stops `lamp-desk` there: sim light is 0 at (18.5, 11.5), (18.5, 12.5) and (19.5, 11.5), against 433 at (17.5, 11.5) and 312 at (17.5, 12.5).
- **The 3D lamp disagrees for two reasons:**
  - its range was about twice the sim radius: forge `range` 6.4 m against a sim radius of 820 units, which is 3.2 tiles;
  - set lamps cast no shadows (shadow budget), so they light the floor behind the lift.
- **Fixed in the game:** `ForgeSet.fitLight()`, called at bind time, sets each bound lamp's range to the slant distance from the lamp to the floor ring at the sim radius: `hypot(radius, height)`, which is 4.0 m for the desk lamp. It rescales the intensity so the floor right under the lamp keeps the forge's brightness. The 3D pool now ends where the sim's light ends.
- **Not fixed:** the shadow behind tall sight blockers. Options:
  - bake lamp occlusion into the set's floor vertex colour (forge);
  - give the focus room's lamp a single spot-light shadow (draws).
  - Either way it is a forge or perf decision, so nothing in senses was edited.
- **Forge should author** each lamp's `range` from the sim radius, so the game's fit becomes a no-op.

## 5. Crouch is a toggle (DESIGN 2026-12-17)

- **Cause:** shell `defaultSettings().access.crouchMode` was `"hold"`. The demo's toggle code existed but was never on by default.
- **Fix:** the default is now `"toggle"`. The toggle logic moved to `apps/web/src/gait-toggles.ts` `pressToggles()`, with the behaviour unchanged.
- **Existing saves keep their stored `"hold"`.** The owner's browser probably has one, so set Settings > Crouch > Toggle once, or clear the save. There is no save migration, on purpose: that would override a real choice.
- **Checked live on a fresh profile:** press C, then still crouched 1 s after release, then press again to stand.

## 6. Owner comparison toggles (dev builds only, `iso/dev-toggles.ts`)

| Toggle | What it does |
|---|---|
| `?walls=1.1` | Keeps the set's low-band upper wall meshes drawn, with clipped double-sided material copies at the given height (`renderer.localClippingEnabled`). It costs about 160 more draws in the desk room (775 against about 610). |
| `?cam=45` | Camera elevation in degrees. The pick ray follows (`IsoCam.elevDeg`). |
| `?charscale=0.885` | Scales each skinned character. `scaleGaits()` multiplies every gait speed by the same factor, so cadence rises and the feet don't slide. The brief said "divide"; dividing the speeds would slow the cycle and make the slide worse. It defaults to 1 and is meant to go once the forge's 1.70 m characters land. |

Built games ignore all three.

## Tests and checks

- **New tests:**
  - `apps/web/test/player-once.test.ts` (1);
  - `apps/web/test/crouch-toggle.test.ts` (4: the default, press/hold/press, cancelling, hold mode).
- **Updated:** `packages/shell/test/shell.test.ts` now expects the `"toggle"` default.
- **Targeted run:** apps/web/test, shell and input give 83/83.
- **Typecheck:** `tsc -b` and `apps/web` are clean. `pnpm typecheck` fails only in `tsc -p tsconfig.test.json`, on `content-base/src/index.ts` import attributes (TS2823). That is pre-existing: the file and the configs are unchanged since HEAD.
- **Browser:** the first two runs were cut short because other agents' map edits made vite reload the page. The third run used a scratch config with HMR and watch off (`/tmp/.../scratchpad/vite.verify.config.mjs`) on port 8853. vite and Chromium were stopped by their own pids.

## Not done or open

- **forge-sync was not re-run.** forge/out has new character and anim glbs (player, guard, civilian, guard.blocky, humanoid-v2), but `node engine/cli.mjs --check` reports 69 lock differences: the forge is mid-rebuild.
- Rim heights are not scaled with `?charscale`. That is minor.
- `?walls=1.1` leaves an open wall top, with the inner faces drawn. A real 1.1 m cut is the forge's `cut.low` (S5).
- **Stray file:** an empty `game/apps/web/node_modules/.vite-verify.config.mjs` was created by mistake. It is safe to delete and is not tracked.
- **For the migration scribe:** the systems that changed are the player-view x-ray rule, the light fit, the default crouch mode, the hint flow, and the dev toggles.
