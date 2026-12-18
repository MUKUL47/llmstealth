# Loop 2, fixer C: click, feedback, controls (2026-12-18)

Items C1-C11 from `team/critique/loop2/FIXLIST.md`. The evidence is in `team/critique/loop2/fixC/`:
- `before-after.csv`: every number, before and after;
- `metrics-final.json`;
- `motion/<scenario>/`: sheet, crop, telemetry CSV and meta, built by the capture's own `build.py`;
- `stills/`: JPEGs plus `stills-log.json` with the DOM readouts;
- `scripts/`: `fixc.mjs`, `stills.mjs`, `metrics.py`, `build.py`, `lib.mjs`, `probe.mjs`.

## How it was verified

- **GPU:** the real 780M through ANGLE GL, with the `3d-perf.md` flags. Headless Chromium 1228, one at a time.
- **Page:** `demo.html?view=iso&level=c1-l3&seed=7` on its own vite (port 8911, HMR and watch off). Vite was stopped by its own pid. Each Chromium was closed by its script.
- **Scenarios re-run:** the round 2 scenarios a1, a3, a4, c, f, k_*, e5 and l.
- **Free play:** all 5 n free-play tries, using each try's own waypoints from `capture/motion/n_*/meta.json` and the capture's click rule, from the real spawn with no teleports.
- **One new scenario:** `k_click_floor_behind_van`. The round 2 "behind the van" click (10.5, 18.5) lands on the van's own footprint, so this click is on open floor the van hides on screen.
- **Tests:** `test/loop2-fixc.test.ts` has 18 tests. With `feel-controls`, `pick`, `camera-clamp` and `anim-driver` that makes 54 tests, all passing. Full `pnpm typecheck` is clean. The full `pnpm test` was not run.

## Results

| Item | Before | After | Evidence |
|---|---|---|---|
| C1 guard contact in free play | 4 of 5 tries at 0.66 tiles | **0 of 5**. Closest guard before any chase: 1.78 to 2.95 tiles | `motion/n_try*`, `metrics-final.json` |
| C1 catches | 5 of 5 | 4 of 5, all by sight in Lowell's lit desk room after 15-43 s. try5 is not caught in 60 s | same |
| C2 fallback | Walks 15+ tiles the wrong way | Only ≤2 tiles from the click and ≤1.5× the straight line, else no move and a cross. Locked door: stops at it with "Locked: opens 03:55" | `stills/65`, tests |
| C3 false "Can't reach" | e5 and k behind the van show the cross while he walks | None in e5 or any k click. A click on the van roof goes to the floor in front. Floor hidden behind the van is reached round it | `k_*`, `e5` |
| C4 noise ring | None | A faint ring per step, sized by the sim's hearing rule: walk 1.56 tiles on hard floor, 0.94 on carpet; run 4.0. Plus a "Close call" cue | `stills/60`, `61`; `k_click_floor_behind_van` |
| C5 settle after a run stop (c) | ≥0.8 s, still moving | **217 ms / 41 px**, no reversal | `motion/c_run_shift_D` |
| C5 stop at the clamp (f) | 2.0 s with a reversal | 0 ms / 1 px | `motion/f_stop_from_run` |
| C5 sideways slide (k_dblclick_run) | 204 px | **10 px** | `motion/k_dblclick_run` |
| C6 120 ms tap | 0.249 tiles, then a 416 ms stop clip | **0.000 tiles**, no stop clip. Clips: `turn_180` (a3), `turn_90_R` (a4). Lands at 0° error | `motion/a3`, `a4` |
| C6 held 180° (a1) | 83 ms backwards slide at 156-180° | First move at 157 ms. Body vs travel max 36° | `motion/a1` |
| C7 controls | 21 rows, "Mouse aim and face", RMB steer and Space walk | F1 comes from one binding table: 6 basics, then a "More" section. RMB is "stop" in 3D, and RMB steer is 2D only. No aim row | `stills/33`, test |
| C8 strip and sneak hint | Rotating strip with no click or run. Sneak hint at CURIOUS | Static strip "Click move · Shift run · C crouch (toggle) · E use" for the first minute. Sneak hint only after the first SUSPICIOUS | `stills/02` |
| C9 bark | "Who's there? I can see you. I can't see you." | One bark per stage change per guard, with a 3 s gap. Sight claims are dropped below alert. A line that claims both keeps neither | `bark-gate.ts`, test |
| C10 arrow and lock | Straight line through the lit room; a padlock icon only | The arrow follows the weighted route's exit from the screen, and its label is the route length. Tag "opens 03:55" over the door | `stills/62`, `64` |
| C11 | Subdue offered on a chasing guard; captions on; 2-row timeline | No Subdue on an alerted, spotting or chasing guard (h: only shutter prompts). Captions off by default. Timeline is 1 row, 262 × 32 px | `stills-log.json` |

## What changed (apps/web)

### New modules

- **`iso/route-danger.ts`:** danger grid costs.
  - Guard body plus a 1-tile ring: ×20.
  - Cone tiles: ×10, using the sim's sight step.
  - Lit tiles: ×1.5, using the meter's dim band from the light field.
  - Also holds `bodyAhead`.
- **`iso/noise-ring.ts`:** footstep rings plus the near-miss tracker (peak 0.34, clear 0.02).
- **`bark-gate.ts`:** one bark per stage change, the 3 s gap and the contradiction filter.
- **`controls-table.ts`:** the single source for the F1 list, the shell's control table and the first-minute strip.

### `iso/click-path.ts`

- A* is weighted by tile cost.
- Shortcuts that would cut through more danger than the tile path are refused.
- The fallback follows the 2-tile and 1.5× rule.
- Closed doors count as targets:
  - when no open route exists, or
  - when the open way round is over 8 tiles and over 2.5× the way through the door. In c1-l3 the stacks' passage door had a 30-tile way round through Lowell's room.

### `demo.ts`

- **Re-plans:** every 0.5 s while a walk runs, plus a body check on an order's first tick. Re-clicking used to walk him a step closer each time, which caused the last contacts.
- **"Guard in the way":** the walk stops and shows this note.
- **Input:** RMB stops the walk. A tap-turn gate (`TapTurn` in `facing-rule.ts`, 130 ms).
- **HUD:** noise rings, the near-miss cue, the lock tags and the route arrow.
- **Rules:** the one-row clock strip, the first-minute strip, the sneak hint rule, captions off on first boot and the Subdue gate.
- **3D zoom:** the 2D rig's idle zoom-out (0.9× after 1.5 s standing) is skipped in 3D, because it read as camera drift after a stop. The Tab overview zoom still eases.
- **Turn snap:** heading changes of ≥75° in one tick snap, as reversals already did, so a 90° tap reaches the anim driver whole and plays its turn clip.

### Other files

- **`iso/follow-camera.ts`:**
  - At a stop, the look-ahead is held and the follow tightens to 0.07 s.
  - At the level clamp, a moving camera only moves along the travel line, which removes the sideways slide.
  - At a stop, the camera stays put.
- **`iso/anim-driver.ts`, `anim-chars.ts`:**
  - No stop clip after a move under 0.5 tile.
  - Player turn clip at most 0.2 s, and only from 80°.
- **`iso/pick.ts`:** `frontFloor`. A click on a wall or prop top resolves to the open floor in front of it, toward the camera.
- **`iso/move-marker.ts`:** an amber "near" ring for partial routes, text notes, and the cross only when nothing is reachable.

## For the coordinator

- **Tiny hook in Fixer D's file `iso/iso-renderer.ts`:** the follow block now passes the level clamp to `followCam.update`. That is about 4 lines and does not touch render or material code.
- **Sneak is not merged into crouch.** It needs a sim change: crouch is a stance, while sneak is a gait with its own speed and noise in `detection.json`. Sneak moved to the "More" section of F1. Sim owner's call.
- **The contradicting Lowell line is story content.** It is in `content/story/characters/g-lowell.json`, suspicious stage: "Who's there? I can see you. I can't see you." The client filter hides it, but the story owner should fix the line.
- **Captions default in the packages.** The shell's own default (`soundCaptions: true`) in packages is unchanged. The client flips it to off once per browser. The sim or shell owner may want to change the package default.
- **Hold latency.** A held reversal now starts moving at about 157 ms (target ≤150), because the first 130 ms is the tap window. Fine for feel? Owner call.
- **Free-play catches are now all by sight.** The tries still walk into Lowell's lit room. That is a level and route-choice matter, not contact.
- **Not verified in a browser:** the door stop with no open way round. c1-l3 has none; the unit test covers it.
- **Decisions to record** (main agent, in software-learnings 13 and DESIGN.md):
  - danger-weighted A*;
  - door-vs-detour rule (8 tiles and 2.5×);
  - camera edge rule (move along the travel line, hold at a stop);
  - no idle zoom in 3D;
  - tap window 130 ms;
  - turn snap from 75°;
  - one binding table feeding F1, the shell and the strip.
