# Loop 1, fixer A: feel and controls (2026-12-18)

Items A1-A7 from `team/critique/loop1/FIXLIST.md`. Evidence is in `team/critique/loop1/fixA/`:
- `motion/<scenario>/`: the same sheets, crops, telemetry CSVs and summary as the round-1 capture;
- `motion/latency-and-turn-summary.json`;
- `click-routes.json`.

## How it was verified

- **GPU:** real GPU, the 780M through ANGLE GL (the `team/handoff/3d-perf.md` flags).
- **Page:** `demo.html?view=iso&level=c1-l3&seed=7` on its own vite (port 8897, HMR and watch off).
- **Scripts:** the capture's own scripts were re-run unchanged: scenarios a1-a4, b, e (up, down, left, right), e5, e7, e8 and f, h.
- **New scenarios** in `k_*`:
  - click-to-move with a long enough recording to see arrival;
  - a click behind the van;
  - a click on an unreachable spot;
  - a double-click run;
  - zoom out (`j_zoom_out_in`);
  - a run (`c`).
- **Cleanup:** vite and Chromium were stopped by their own pids.

## Before / after

| Item | Measure | Before (capture/) | After (fixA/) | Target |
|---|---|---|---|---|
| A1 | e8 (cursor above, S held): sim facing on the move heading | 1,068 ms | 32 ms | 0 ms off while keys held |
| A1 | e8: moving with the body >45° off travel | 1,567 ms (max 180°) | 83 ms (one sim tick, then turned) | ≤100 ms per change |
| A2 | a1, 180° held: key → visible facing within 5° | 1,581 ms | **139 ms** | ≤200 ms |
| A2 | a2, 90° held | 731 ms | **106 ms** | ≤120 ms |
| A2 | c run, h ramp, b square (first turn) | 1,312 / 830 / 511 ms | 89 / 92 / 76 ms | |
| A2 | Walking backwards (body >45° off travel): a1 / b square | 1,083 / 1,150 ms | 83 / 117 ms (4 turns) | ≤100 ms per change |
| A2 | Sim TURN_STEP | 24°/tick | 180°/tick (a snap; the renderer eases) | ≥90 |
| A3 | a3 tap 180°: final facing | 153° (108° off), never landed | within 5° at 180 ms | ±5° |
| A3 | a4 tap 90°: final facing | −87° (42° off) | within 5° at 66 ms | ±5° |
| A4 | `sneak_fast` at the start (a1, a2, b, e5-e8, h) | ~400 ms on every start | 0 frames; `walk_player` from the first frame | 0 |
| A4 | h: clip blips during slow-mo | 3 `sneak_fast` blips | none | |
| A4 | f, stop from a run | `walk_player` → `walk_player_stop_R` (750 ms) | `run_stop_L`, 416 ms incl. fade | run_stop, ≤400 ms |
| A5 | Click behind the van (e_click_up / k_click_behind_obstacle) | 2.9 tiles short, 1.4 s grinding a wall | arrives (0.11 tiles off) at 7.0 s by going round the van, 0 frames under 1 t/s | arrive, 0 s grind |
| A5 | Clicks down / left / right | 1.04 / 0.41 / 0.35 tiles off, no marker | arrive 0.09-0.15 tiles off in 2.2-2.9 s, with ring and dotted path | |
| A5 | Unreachable click (on the van) | slides and stops, no word | red cross + "Can't reach" at the click; amber ring at the nearest reachable tile; arrives there in 2.3 s | |
| A5 | Double-click | n/a | runs the route (arrives in 1.4 s, `run` → `run_stop`) | |
| A6 | h: slow-mo + camera nudge | 3 (stages 1, 2, 4 at 1.75 / 2.67 / 3.57 s), ~70 px nudge each | 1 (stage 4, spotted), nudge 0.4 tiles (~20 px) | once per spot |
| A7 | c run right: player's screen x while moving | 518 → 657 px (drifts toward the edge he runs at) | 572 → 533 px (camera ahead of him) | leads |
| A7 | Zoom range | 1.0-2.6 (default was the widest) | 0.7-2.6; 0.7 reached and renders | about 0.7 |

## What changed

**A1 facing rule** (`apps/web/src/facing-rule.ts`, demo.ts):
- Any move input (keys, stick, click route, RMB steer) faces the travel direction.
- The mouse never sets facing. Standing still, the pad's right stick still may.
- `MOUSE_STILL_TICKS` is gone.

**A2 turn rate:**
- `TURN_STEP` moved to facing-rule.ts as 180.
- The player's visual turn uses `turnFacing` (anim-driver.ts): 1,440°/s, with an exponential close over the last 15°.
- Guards keep the manifest rates. Their sim turn is their own (brain.ts), so the cones are unchanged.

**A3 tap:**
- The snap plus the fast visual turn land a tap on its heading.
- A standing turn of ≥90° plays the authored `turn_*` clip, sped up to fit 0.35 s (`turnClipMaxS`, player only).
- A tap still moves him about 0.1 tiles. A true turn-in-place tap would need a hold-back on every reversal (about 100 ms of added latency), so I did not add one.

**A4 gait from the sim:**
- The anim driver takes `moveIntent` and `simGait` (from `ActorAction.mode`) through the player's `extra` flags in demo.ts (`playerAnimFlags`).
- Speed now only sets the clip rate.
- With a move intent held, a still spell under 0.3 s (a hit-stop) keeps the gait.
- Stop clips play at a rate that fits 0.4 s.

**A5 click-to-move** (`apps/web/src/iso/click-path.ts`, `move-marker.ts`, demo.ts `orderWalk`):
- **Search:** A* on the sim's Occupancy walk rules: blocks, tile solids, edge walls, closed doors, angled walls, and no corner cutting.
  - Character discs are ignored, because they move.
  - An unreachable click ends at the nearest reachable tile.
- **Smoothing:** string pulling with a body-wide line check.
- **Route ends** are pulled off closed tile sides by the body radius (0.36).
- **Following:**
  - It turns at a bend early only when the line to the next point is clear for the body. That removed the van-corner grind.
  - A stall (less than 0.3 tiles of progress in 1.2 s) ends the order with the cross.
- **Marker:** an SVG layer over the canvas, with:
  - a ring that pops once and stays until arrival;
  - a dotted path;
  - a red cross and "Can't reach" for 1.4 s.
- **Run order:** a double-click (≤320 ms, ≤24 px) runs.
- **Why not reuse the npc PathFinder:** `@llmstealth/npc` is not a dependency of `apps/web`, and adding it needs an install. So the search is new, but the walk rules are the sim's Occupancy (canStep's rule set).

**A6 spotted beat** (spot-fx.ts):
- Slow-mo and the camera nudge fire only on the first crossing into "spotted". The beat re-arms once that guard falls back to curious or lower.
- Stage ups 1-3 keep only the icon pop and the edge cue.
- The nudge is now 0.4 tiles.

**A7 camera** (follow-camera.ts):
- Look-ahead 1.2 s of velocity, capped at 2.5 tiles, smoothing 0.4 (critically damped).
- `ZOOM_MIN` 0.7. The level clamp in iso-renderer still applies.

**Debug hook:** `__demo.route()` returns the walk order, for checks.

## Sim and determinism

- **No sim package was touched.** `TURN_STEP` and the move and facing logic live in the web client and only change which commands are sent.
- **No soak run.** The bots soak sends its own face commands (packages/bots) and never runs demo.ts. Guard detection does not read the player's turn rate. So the c1-l3 bands cannot move from this change.
- Not touched: the clock and events files, and iso-renderer, stealth-view, set-scene, look.ts and vfx. Fixer B owns those.
- A one-line comment change in `iso/view.ts` (the zoom range text) is the only edit outside my files.

## Tests

- **New:** `apps/web/test/feel-controls.test.ts`, 13 tests:
  - the facing rule;
  - turn-rate targets with one sim tick counted;
  - the tap landing;
  - the standing turn clip;
  - the gait from the sim gait, with no `sneak_fast` on start;
  - run_stop ≤0.4 s;
  - A* round a wall;
  - an unreachable click and a wall click.
- **Updated:** `spot-fx.test.ts`, which adds the h sequence firing once and re-arming after calming.
- **Results:**
  - all 91 web tests (14 files) pass;
  - `tsc -p apps/web/tsconfig.json --noEmit` is clean;
  - `pnpm typecheck` fails only on `import.meta.env` in `iso/dev-toggles.ts:37` and `iso/perf-probe.ts:15`. Those files are not mine; another agent recently changed them.

## Open

- **The marker is a flat overlay.** A click target behind a tall prop (the van) draws its ring over the prop's roof. Depth-tested markers would need iso-renderer, which is fixer B's area.
- **Unreachable fallback** picks the floor tile nearest the floor pick point. Clicking a vehicle's roof can therefore route to its far side.
- **Not done:** tap-to-turn without moving (see A3), and the crouched turn clips (crouched turns use the fast yaw only).
- **Vite log noise:** `senses.hearing` emits `noise.alerting: not declared` event-check errors. That comes from the other agent's sim work, not this round.
