# Speed set B and retune, first slice (2026-12-18)

Status: speed set B is applied in the sim, detection and forge. c1-l3 is retuned and inside its test band. The three bugs are fixed or decided. The prologue, c1-l1 and c1-l2 are **not retuned yet** (next slice). The soak method is a per-style copy of `tools/maps/c1-soak.mjs` (env `STYLE=`, optional `OLD=1` puts the old speeds back in memory), kept in the scratchpad only.

## 1. Speed set B (whole units per tick; m/s = u/t x 20 / 256 at 1 m per tile)

| Gait | Before | Now |
|---|---|---|
| player crouch | 10 (0.78) | 10 (0.78) |
| player sneak | 30 (2.34) | **18 (1.41)** |
| player walk | 36 (2.81) | **22 (1.72)** |
| player run | 44 (3.44) | 44 (3.44), 2x walk |
| guard patrol walk | 24 (1.88) | **12 (0.94)** |
| guard cautious | 12 (0.94) | **6 (0.47)** |
| guard run, civilian walk 20 / run 40, drone 28, drag 12 | | unchanged |

- Order holds: crouch 10 < guard walk 12 < sneak 18 < civilian walk 20 < walk 22 < run 44. Sneak minus guard walk is 6, as the take-down tests need. Civilians (1.56 m/s) walk a little under the player.
- Files:
  - `game/packages/actions/src/config.ts`;
  - `game/packages/npc/src/spec.ts` (walkSpeed, cautiousSpeed);
  - `game/packages/senses/src/hearing.ts` (fallback bands).
- `content/design/detection.json`:
  - `stance` is sneak 18 and walk 22, so each gait still classifies.
  - `lowPropMaxSpeed` is 22.
- **Decision (motion table):** `motion.bySpeed` is now `[18, 420], [22, 703]` and the camera `motionOverride` is `[18, 390], [22, 611]`.
  - The values were scaled by new speed / old speed, so sight fill **per tile travelled** is unchanged.
  - Moving only the keys (the handoff's trial method) made a 3-tile sneak across a lit cone end "spotted". That broke the validator's rule that sneaking ends below walking.
  - With the scaled values, every crossing result is as before. Per tick, a walker is now spotted more slowly, but he also covers fewer tiles.
  - The example expectations for walking at speed 22 were recomputed; the validator passes.
  - `DETECTION.md` is updated.
- Tests changed where the number is the point:
  - `actions.test.ts`: speeds;
  - `hearing.test.ts`: the walk helper speed 31 becomes 22;
  - `avoid.test.ts` and `brain.test.ts`: two tick budgets doubled for half-speed guards (the passing ones are left as they were);
  - `round1.test.ts`: 200 ticks so a walking guard still takes more than 5 strides.

## 2. Forge

- `tools/make-targets.mjs`:
  - `player.walk` now plays `walk_player` at rate 0.859 (1.72 m/s).
  - The `proposed` entry and its plumbing are gone.
  - The notes are updated.
- `viewer/walk-mode.js` reads `gaits['player.walk']` only.
- **Three clips were re-authored at the set B speeds.** Rates of 0.5-0.6 fail the 0.8-1.25 band; that is foot slide.
  - `walk_guard`: 0.9375 m/s, 35 frames, 103 spm, 0.55 m steps.
  - `sneak_fast`: 1.406 m/s, 28 frames, 129 spm. Its gait kind is now `walk`: at 1.41 m/s its cadence is a walk's, and it still never leaves the floor.
  - `walk_cautious`: 0.469 m/s, 40 frames, 90 spm, 0.31 m steps (a searching creep). It is re-derived from the same CMU take.
  - Their stop clips were regenerated.
- Every gait now plays at a rate between 0.86 and 1.16. `npm run lock` and `lock:check` are clean, and the speed-band and pose tests pass 21/21.
- **The scenes were rebuilt** (`node engine/scene-cli.mjs`): c1-l2-full, records-vault-full and records-vault-night all bake `guard.walk`, and the c1-l3 map changed.
- Not done: `game/tools/forge-sync.mjs`, which copies the forge output into `apps/web/public/forge`. Another agent owns the 3D view, so run it when that is safe.
- Owner check: the guard walk and sneak clips have a new cadence. Judge their look in the demo.

## 3. Bugs

1. **c1-l3 lever "win" in 1.95 s: a bot bug, not level wiring.**
   - The lever bot had to wait for 03:55:30 at locker 12, which is shut off at the start.
   - With no hiding place it got an empty path. `follow()` read that as "arrived" and forced the use of the console from the spawn.
   - The interact took the nearest usable thing, the van doors. The runner counted `exit_reached` as a win, though the mission refused it (`objective_blocked`).
   - Fixes in `packages/bots/src`:
     - `bot.ts`: no forced use while a lever is still waiting, and a hiding place out of reach falls back to the others.
     - `run.ts`: an exit counts as a win only if no `objective_blocked` follows within 3 ticks, or when `mission_won` arrives. Every win ends 3 ticks after the exit, and a win is timed at the exit tick.
   - Lever now plays for real: 30%, median 354 s.
   - Side finding: the same-seed test showed that `mission_won` arrived in one of two identical runs and not the other. Some state leaks between sessions in the same process. The bots no longer depend on it. Worth a look (missions or play-profile module state).
2. **c1-l3 out of band before the change: the record is stale.**
   - With the old speeds restored in memory, ghost is 35% (26 of 40 caught by Sable in the anteroom, at (28,3)).
   - The 60/30 in the sidecar came from an earlier engine. Without git I could not say which change moved it. The clock and brain files changed after the map was last written.
   - Set B and the retune below replace that record.
3. **Prologue normal 72.5% against a recorded 7.5%: the record is wrong, and the level lets a lesson be skipped.**
   - Today's normal bot does not "walk the lane into Kestle" as the band note says. It takes the keycard and crosses behind the corridor patroller without peeking. It goes through the hall door, takes the book and reaches the stair in about 30 s. Old speeds give 72.5%, set B 65%.
   - The bible makes P an "owner keeper" with no normal target, so the band gets a written `normal: "n/a: owner keeper ..."`. The band test requires every style to be named, so the missing entry would have failed it.
   - **Owner question:** bible 3c says neither lesson (peek, light switch) can be skipped, and a careless player can skip the peek. Should the prologue force it, for example a longer patroller turnaround at the west door?

## 4. c1-l3 retune (40 seeds per style, one style at a time)

Win % (median win time). Test band 50-90 / 15-50 / 0-10; bible aim 60-75 / 25-40 / under 8.

| Style | Old speeds | Set B, no retune | Set B, retuned |
|---|---|---|---|
| ghost | 35.0 | 77.5 (290 s) | **82.5 (280 s)** |
| normal | 10.0 | **0** | **25.0 (255 s)** |
| reckless | 0 | 0 | **0** |
| lever | 100 (bug) | 5.0 | **30.0 (354 s)** |

Seeds 1-10, as the band test runs them: ghost 80, normal 50 (on the band's upper edge), reckless 0. The band test passes. Par is now 340 s (ghost 279.55 x 1.2). The 1.2x ghost-time rule holds against c1-l2 (about 90 s).

Changes (data only):
- **Clock (lever 1):**
  - `passage-check`: 03:58:30 for 40 s becomes **03:57:40 for 50 s**. Teague is at the passage cabinet by about 03:59:30 and walks back about 04:00:30, as before. The seconds count from the step, so a half-speed walk had eaten his whole stay.
  - `sable-sign`: 04:00:06 for 13 s at one spot becomes **04:00:08 for 10 s, at one of 3 seeded spots**: the dial wall (32,5), the ledger shelf end (33,4) and the south shelf (31,7), facing away.
  - This is the level's real difficulty lever, and it is sharp. With one spot, normal went 0% to 75-90% between 11 and 12 s. One facility second either side of 04:00:08 swings ghost between 52.5% and 97.5%.
  - The seeded spot gives the per-run variety that the timing alone cannot.
  - The story beats keep their order: roll call, 03:55 shift, passage check, 03:59:30 watch, 04:00 lock, sign, 04:00:45 sign-out (Sable now walks out on that cue), cab 04:05, van 04:10.
- **Patrols (lever 2):**
  - Sable's cage pause is 380 ticks, now 150. This keeps his loop near its old rhythm at 0.94 m/s.
  - Lowell's anteroom chair is 400/400 ticks facing west/east (was 600/200).
  - Teague's 120-tick archway look had no effect and was reverted.
- Lights, doors and guard counts are unchanged. The map changed through `tools/maps/c1-l3-gen.mjs`, regenerated into `maps/c1-l3.json`, and the forge scenes were rebuilt from it.
- Still off the aim: ghost 82.5 is 7.5 points over the bible's 60-75, though inside the test band. Lowering it needs a ghost-only pressure point. One candidate is a seeded third Sable path past cabinet-ante. Proposal for the next round.

## 5. Left (next slice)

Set B results, 40 seeds, before retune (from the walk-speed check plus today's prologue run):
- **Prologue**: ghost 82.5, normal 65, **reckless 65** against a band of 0-40. Half-speed guards cannot close on a runner. The band test fails.
- **c1-l2**: normal 5 (band 15-50) and reckless 50 (band 0-10). Both are out; the band test fails.
- **c1-l1**: 100/100/100, exempt.
- Then re-soak each with `--write` and re-band.
- For DESIGN.md and migration/ (main agent and scribe):
  - the set B table above;
  - the motion-table scaling decision;
  - the walk_guard, sneak_fast and walk_cautious re-authoring;
  - the c1-l3 clock and patrol numbers;
  - the prologue owner question.

## 6. Guard on a chair (3D critic) and the new level check

- c1-l3: Lowell's desk chair moved from his post tile (16,10) to (17,10). His anteroom chair moved from (28,7) to (28,8), because both of his posts sat on chairs. No clip seats a guard, so in 3D he stood on the chair.
- The chairs do not block movement, and a re-soak shows the same result: ghost 82.5, normal 25.
- The forge scenes were rebuilt and relocked.
- New check `game/packages/headless/test/post-tiles.test.ts`:
  - It flags every patrol stop (waypoint with a pause) and every clock or objective `guard_post` spot and seeded option that lands on a tile footprint of a prop, device or structure. That includes walk-through chairs; doors, edges, characters and items are left out.
  - All 4 levels pass. The c1-l3 chairs were the only hits.

## 7. Full `pnpm test` (one run, 2026-12-18): 21 failed, 1813 passed

All 21 come from set B timing or are older failures. None comes from the bot or detection changes:
- Expected, next slice: the band tests for c1-l2 (ghost, reckless) and harbour-4b (reckless). c1-l1 "declares a band for every style" was already failing (it has no reckless entry; add an "n/a: exempt" reason).
- Scripted routes tuned to the old speeds:
  - route-slack for harbour-4b, harbour-4, c1-l1, c1-l2 and c1-l3 route-loud;
  - c1-l3 route-loud seed 1 ("no path from 12,1 to 14,0");
  - c1-harbour-4b peek-corridor;
  - c1-l1 scripted 3-star run;
  - play-harbour4 (5 tests, including the pinned play golden hash).
  - Their waits and routes need re-timing per level.
- c1-l3, found by the retune:
  - **Teague no longer finishes his late loop before the passage check.** At 0.94 m/s his nook check (40 s) plus a 61 s loop do not fit between 03:55 and 03:57:40. Shorten r-teague-late or move the nook check; this is a design call for the next slice.
  - In the "Lowell returns with the lights" test, Lowell's walk-back budget is now 400 ticks and that step passes. The later step, where Lowell is back in his chair within 1600 ticks, still fails, and doubling that budget did not fix it. Check whether Teague still fixes the breaker on the late shift.
- facility-clock test 5: the r-marrow loop budget was doubled for half-speed guards (2 x 1800 + 600 ticks). It passes now.

## 8. Slice 2 (2026-12-18): re-timed tests, level retunes, c1-l3 calls

### 8.1 Soaks at set B (40 seeds, written with `--write`)

Bible 3c aims are ghost / normal / reckless.

| Level | Ghost | Normal | Reckless | Lever | Ghost median | Par | Aim |
|---|---|---|---|---|---|---|---|
| Prologue (harbour-4b) | 70 | 45 | **2.5** | - | 124 s | 150 s | reckless 0; ghost/normal owner keeper |
| c1-l1 | exempt | exempt | exempt | - | - | - | exempt |
| c1-l2 | 82.5 | 20 | 5 | 92.5 | 109 s | 125 s | 60-75 / 25-40 / 0-10 |
| c1-l3 | **75** | 22.5 | 2.5 | 22.5 | 280 s | 340 s | 60-75 / 25-40 / under 8 |

- **Prologue.** The corridor guard now starts at (10,10), was (12,10), in `maps/harbour-4b.json`, with a `changes` entry in the sidecar. Reckless dropped from 65 to 2.5 because the guard now meets a runner in the corridor. The normal band reads "n/a: owner keeper". The peek route was left as it is (open owner question).
- **c1-l2.**
  - Pike's start moved from (12,16) to (16,16) in `tools/maps/c1-l2-gen.mjs`, then regenerated.
  - Reckless fell from 50 to 5, and normal rose from 5 to 20.
  - Tried and reverted (no gain): shorter onObjective posts, Pike 30 s and Marrow 35 s.
  - Ghost 82.5 and normal 20 are inside the test band but outside the aim. The next lever is a ghost-only pressure point near the ops cabinet.
- **c1-l1.** Its band now has the reckless entry `"n/a: exempt (campaign bible 3c, c1-l1): a tutorial breather …"`.
- **c1-l3 ghost.** It went from 82.5 to 75, the top of the aim, as a side effect of the Teague loop change below. Normal fell from 25 to 22.5, slightly under its 25-40 aim. I stopped there instead of pushing ghost lower, because every remaining lever (sable-sign seconds, Sable's cage pause) also cuts normal.
- **The 1.2x ghost-time rule is broken at set B.** Ghost medians are prologue 124 s, c1-l2 109 s and c1-l3 280 s, so c1-l2 is shorter than the prologue. This needs a call; it is not a timing fix.

### 8.2 c1-l3 design calls

- **Teague's late loop now finishes before the passage check.**
  - `r-teague-late` now starts at the nook: `wp(6,1,60,270), wp(6,4), wp(1,4), wp(1,1,30,270), wp(1,0), wp(13,0,40,0), wp(12,4), wp(6,4)`.
  - The shift's nook check is 20 s, was 40.
  - `passage-check` is 03:58:15 for 43 s, was 03:57:40 for 50 s. Teague is still at the passage cabinet by about 03:59:30.
  - He finishes the loop by tick 3300, so "every guard reaches every waypoint" passes.
- **"Lowell returns with the lights" passes.** Its walk-back budget is `cut + 400`.
- **route-loud cannot win as scripted. This is a design call, not timing.**
  - The route subdues Teague at the nook, so he is reported missing at the next roll call.
  - A missing guard who is still down holds the alert (critic round 4 G4-3, `guardMissing` in `world-rules/src/facility.ts`).
  - The 04:00 `lock` step is `holdOnAlert`, so the vault never opens and Sable never walks to it.
  - Data changes made so far: the takedown wait went from 20 to 1, because a 20-tick wait gets her caught at the new speed, and the passage tile step gets `keys: [""]`, like the golden and clever routes. The route still fails on "guard-sable never entered 31,4,33,6".
  - Options:
    - (a) The route takes Teague after 04:00. That needs a new plan.
    - (b) The `lock` step stops holding on a missing-guard alert.
    - (c) A loud route that knocks out no one.
  - The test `c1-l3 routes > route-loud` and route-slack c1-l3 route-loud stay red until this is decided.

### 8.3 Scripted routes and play tests re-timed (waits and watch timings only; no check weakened)

- `c1-l1.test.ts` scripted 3-star run: a second "cleaner in [12,5,20,10]" watch after chip-1.
- c1-l1 route-loud: the first watch is now "cleaner in [16,5,18,7]" (her stop at (17,6)), was [12,5,20,10]. At set B she walked back into the player on the corridor.
- c1-l2 route-quiet: the Marrow watch box is [12,6,13,8], was [12,6,14,8]. Its "early" slack variant went from 0/20 to 20/20.
- Prologue (harbour-4b) route-peek-corridor: the storage-room wait is 140, was 75.
- harbour-4 route-keycard: the wait at the manager door before leaving is 420, was 180.
- `play-harbour4.test.ts`:
  - coin test: 80-tick crouch before the throw, and 480 after it (was 240);
  - corridor-guard loop: 1400 ticks (was 700), and the comment now gives the (10,10) start;
  - play golden re-pinned to `ac5f858ba0a04fe4`.
- Route slack, every variant at 17/20 or better: prologue (harbour-4b) 3/3, harbour-4 3/3, c1-l1 3/3, c1-l2 3/3. c1-l3 golden and clever pass; c1-l3 route-loud fails (see 8.2).

### 8.4 For the forge agent, DESIGN.md and migration/

- These map changes need a forge scene rebuild: c1-l3 Teague's late route; c1-l2 Pike's start (16,16); prologue (harbour-4b) corridor guard start (10,10).
- `pnpm typecheck` fails with 50 TS2823 errors (import attributes) in `packages/content-base/src/index.ts`. That package was not touched in this slice. `tsc -p tsconfig.test.json` is clean.
- The demo walkthroughs in `packages/headless/src/walkthrough.ts` mirror the sidecar routes: prologue storage wait 140, harbour-4 office wait 420. The play golden is re-pinned to `e1b9c514a920a6af`.
- The route-slack test timeout is 900 s, was 300 s. In the full parallel run, c1-l3 golden needed 464 s at set B; run alone, every variant wins at least 19 of 20 seeds.

### 8.5 Full `pnpm test` (one run): 6 failed, 1852 passed (was 21 failed)

- Fixed after the run and rechecked with targeted runs:
  - harbour-4b "demo walkthrough is the sidecar's peek route" (walkthrough wait);
  - route-slack c1-l3 golden (timeout only).
- Open, design call (8.2): c1-l3 route-loud, in both its route test and route-slack.
- Not from this slice:
  - `packages/headless/test/zz-clockdbg.test.ts`, "dbg: c1-l3 probe (scratch, safe to delete)", dated 2026-12-17. Not deleted (no deletes allowed in this slice); the owner or the main agent should remove it.
  - `render-canvas2d` lightmap "no light polygon on harbour-4 crosses a blocking segment" hit its 5 s timeout under full-run load.

## 9. Slice 3 (2026-12-18): the owner's delegated calls

### 9.1 c1-l3 loud route, option (b): the time lock ignores alerts

- **The rule is set at the clock schema, not per level.** `packages/schema/src/clock.ts` adds `MACHINE_DOS`: open, close, lock, unlock, enable, disable, spawn, remove, light_ramp, cut_zone, light_pulse.
  - `holdOnAlert` on one of these steps is now a load error: "is a machine step and cannot hold on alert: alerts change guards, not the timer".
  - Guard steps keep it: guard_post, swap_routes, roll_call, check, cue and raise_tier.
- c1-l3 data: the `lock` step loses `holdOnAlert`, and its note says why. `sable-sign`, `sign-out` and `lowell-desk` still hold, so under an alert the vault opens at 04:00 but Sable does not walk in to sign.
- `facility-clock.test.ts`:
  - G4-3 now holds a guard step (`watch`) and checks that the lock still fires on time through the alert.
  - A new test checks that the schema rejects `holdOnAlert` on open, unlock and light_pulse.
- **route-loud is re-planned** (the old plan could not reach 17/20):
  - Teague is taken from behind at his 12,11 post. The player waits until Lowell at the desk also faces south, drags Teague along the dark row y=8 (out of the desk's sight through the glass) and stows him in the nook.
  - He is missed at the 2100 roll call. Then the stair locks, Lowell is posted at the vault, and nobody checks the cabinets.
  - The player waits in the passage cabinet. Lowell is taken when he faces the vault while Sable is in his cage, and stowed in cabinet-ante.
  - Then the ledger, a wait behind the vault's south wall while Sable looks in, and the exit by the passage, the stacks and the ramp to the yard gate after 04:10.
  - The old nook ambush lost every seed where Teague came along row 0 and opened the cabinet from 7,0. That side is outside the cabinet's ambush reach.
- Test helper `c1-helpers.ts`: a watch can carry `and` (several guards on the same tick) and `{gone: id}` (the van has left). Existing watches are unchanged.
- Results:
  - `c1-l3 routes > route-loud` passes;
  - route-slack c1-l3 passes for every route (base 19/20);
  - `c1-l3.test.ts` and `facility-clock.test.ts` pass.
- **Re-soak** at 40 seeds per style, one process, styles in sequence, `--write`: ghost 75 / normal 22.5 / reckless 2.5 / lever 22.5, par 340 s. This is the same as 8.1, and the bands hold. No bot run trips a missing-guard alert before 04:00, so the soak does not exercise the change.
- Not touched (apps/web is out of scope): the comment at `apps/web/src/demo.ts:2780` still says the vault stays shut while the count is short. It is now stale.

### 9.2 1.2x ghost-time rule: the prologue is exempt

- New test `packages/headless/test/ghost-time.test.ts`. It is the first test of this rule; the bible said it was not enforced.
  - It reads the campaign order and each sidecar's `soak.ghostMedianWinSeconds`.
  - From c1-l1 on, each level must be at least 1.2x the last counted level. c1-l1 is 26 s, c1-l2 109 s and c1-l3 280 s, so it passes.
  - A level opts out only with a written `"ghostTimeRule": "n/a: ..."`.
- `tools/maps/harbour-4b.design.json` gets `ghostTimeRule`: "n/a: exempt (owner call 2026-12-18): the prologue is a tutorial, slow by nature …".
- `team/missions/CAMPAIGN-BIBLE.md` §3a and §3c now state the exemption, the opt-out field and the test.

### 9.3 Full `pnpm test` (one run): 1 failed, 1901 passed, 8 skipped

- The only failure is the old scratch `packages/headless/test/zz-clockdbg.test.ts` ("safe to delete", see 8.5). It is not deleted, because no deletes are allowed.
- `noise.alerting` warnings in vite: not from this slice. No senses or hearing code was touched.
- For DESIGN.md, migration/ and software-learnings (main agent and scribe): the machine-step rule, the new route-loud plan and the ghost-time test.

## 10. Loop 2 sim fixes S1-S3 (2026-12-18)

Source: `team/critique/loop2/FIXLIST.md` (S1-S3), evidence in `team/critique/loop2/gameplay.md` (findings 5 and 9).

### 10.1 S1: the chase runs at about 90% of the run

- **Where it lives.** Guard speeds are in `GUARD_SPEC` (`packages/npc/src/spec.ts`), beside walk 12 and cautious 6. The chase used `runSpeed` 44, which equals the player's run.
- **Change.** A new `chaseSpeed: 40` (91% of 44, 3.1 m/s). The chase state and the close-range lunge use it (`brain.ts`). Hurried orders still use `runSpeed` 44.
- **A chase bug found while measuring.** A chase re-plans every 5 ticks, and each path starts at the chaser's own tile. When he was already past that tile's centre, he walked back to it first. At 40 u/t the phase lined up so that he rocked in place for 1 s, lost sight and dropped the chase. At 44 the phase mostly hid it. Fix in `pickGoal`: in a chase, the start tile is dropped from a fresh path when the guard is already past its centre, heading for the next tile. The next tile is an open neighbour step, so the straight line stays on open floor.
- **Measured** with a headless scenario: open lit floor, guard facing the player, the player standing until spotted, then running in a straight line. Script: `npc` dist with the real senses plugin and `detection.json`. The chase-to-catch window is the time from the guard's `chase` state to `caught`.

| Case | Before (chase 44) | After (chase 40 + re-plan fix) |
|---|---|---|
| Spotted at 2 tiles, stands still (critic clip h) | 0.80 s | 0.85 s |
| Spotted at 3 tiles, stands still | 1.10 s | 1.20 s |
| Spotted at 2 tiles, runs 4 tiles into a dead end | 2.0 s | 2.25 s |
| Spotted at 3 tiles, runs 4 tiles into a dead end | 2.3 s | 2.6 s |
| Spotted at 2 tiles, runs 8 tiles into a dead end | 3.2-3.6 s | 3.65 s |
| Spotted at 2 tiles, keeps running on open floor | gap held at about 3.3-3.7 tiles; caught at the map edge | gap grows 0.3 tiles/s; `lost_track` after 6.2 s, never caught |
| Spotted at 3 tiles, keeps running on open floor | gap held at about 4.3-4.7 tiles | `lost_track` after 4.5 s, never caught |

- **Reading it.** A player who runs now has at least 2 s and can lose the guard on open floor. A player who stands still after the spot still has only 0.85 s at 2 tiles. Speed cannot fix that case: the critic's other suggestion, a 0.6 s grab wind-up with a tell, is a separate design call and is not built.
- New test: `packages/npc/test/with-senses.test.ts` "a player who runs from a chase opens a gap and is never caught on open floor": from 1 s to 4 s after the chase starts, the gap must grow by more than 0.75 tiles (measured 1.78 at chase 40, 0.31 at 44).
- `brain.test.ts` reads `chaseSpeed` where it read `runSpeed` for the chase.
- Docs: `content/design/detection.json` `units.speed` note and `DETECTION.md` gaits line.
- **Stale in DESIGN.md (main agent):** the 2026-12-17 entries "the guard chase speed must be at least the player run speed, or running must carry a real cost" and "run 44 ... equal to the guard chase speed". Running still carries a cost: a run step is loud and is investigated on hard floors, and motion fills the meter fastest.

### 10.2 S2: a standing walk is heard at take-down reach on every floor

- **Change.** A footstep source may set `minRadius`, a floor on its reach after the surface factor (`senses/src/hearing.ts`, `config.ts`, validated as 0..radius). `footstep.walk` gets `minRadius: 320` (1.25 tiles, the take-down reach) in `content/design/detection.json`.
- Walk reach by floor: carpet 240 → **320** units (0.94 → 1.25 tiles); tile 400; raised and metal 560 (unchanged).
- Sneak stays under reach on every floor: at most 215 units (raised and metal); crouch is silent. Run is unchanged (carpet 614).
- I chose this over raising carpet to 800, because 800 would also make every carpet run carry 3.2 tiles (was 2.4), which shifts the reckless bands.
- `validate-detection.mjs` now fails if a walk falls below take-down reach on any surface, or a sneak reaches it on any surface. It mirrors combat's `takedown.reach` (320) as a constant.
- Tests: `senses/test/escape.test.ts`: "at the takedown reach a walk is heard on every surface, a sneak on none", and the office footstep radius is now 320.
- The noise event already carries the final radius, so a noise ring drawn from it (fix list C4) shows 1.25 tiles on carpet with no extra work.

### 10.3 Soaks after S1 + S2 (40 seeds per style, one process, styles in sequence, `--write`)

| Level | Ghost | Normal | Reckless | Lever | Ghost median | Par | Test band (ghost / normal / reckless) |
|---|---|---|---|---|---|---|---|
| Prologue (harbour-4b) | 70 (70) | 45 (45) | **0** (2.5) | - | 124.2 s | 150 s | 30-90 / owner keeper / 0-40: holds |
| c1-l2 | 82.5 (82.5) | 17.5 (20) | 2.5 (5) | 92.5 (92.5) | 109.45 s | 125 s | 50-85 / 15-50 / 0-10: holds |
| c1-l3 | 75 (75) | **25** (22.5) | 5 (2.5) | 27.5 (22.5) | 279.9 s | 340 s | 50-90 / 15-50 / 0-10: holds |

Numbers in brackets are §9.1. Every band holds, so the change is kept.
- Against the bible 3c aims: the prologue's reckless reaches its aim of 0; c1-l3's normal is now inside its 25-40 aim; c1-l2's normal (17.5) is still under its 25-40 aim, as it was before (20), and sits 2.5 points above the test band's floor.
- The soak tool's own verdict for c1-l2 is "normal too hard", the same as before this slice.

### 10.4 S3: the ghost-time chain skips breathers; c1-l1 re-soaked at set B

- `tools/maps/c1-l1.design.json` gets `"breather": "campaign bible 3 (play order): ..."`. The bible's play order calls Open Plan the low-threat breather.
- `packages/headless/test/ghost-time.test.ts`:
  - It skips a level whose sidecar has a written `breather` reason, as well as a `ghostTimeRule` "n/a: ..." opt-out.
  - It checks that c1-l1 is marked a breather, and that at least 2 non-breather levels are chained.
  - The chain is now c1-l2 109 s → c1-l3 280 s (2.6x).
  - Later breathers (c2-l1, c4-l1) need the same field when their sidecars are written.
- **c1-l1 re-soak** (40 seeds, set B): ghost 100, normal 100, reckless 100. Ghost median 42.65 s, was 26.15 s at the old speeds.
  - Par is 55 s, was 35 s, written by the tool's rule (median x 1.2, rounded up to 5 s).
  - The bands (80-100, 80-100, reckless exempt) hold, so `bandNote` is unchanged.
- `CAMPAIGN-BIBLE.md` §3c: the breather field, the new c1-l1 median and the chain. Migration contradiction #14 is resolved by this; the scribe should update `migration/README.md` and `systems/difficulty.md`.

### 10.5 Full `pnpm test` (one run): 2 failed, 1914 passed, 8 skipped

- The soak-band tests (10 seeds) for the prologue, c1-l1, c1-l2 and c1-l3 pass. So do npc, senses, ghost-time and route-slack.
- Not from this slice:
  - `apps/web/test/feel-controls.test.ts` "an unreachable click walks to the nearest reachable tile and says so": `planRoute` returns undefined. That is the game fixer's click-to-move work in apps/web (fix list C2), running at the same time.
  - The old scratch `packages/headless/test/zz-clockdbg.test.ts` (see 8.5).
- For DESIGN.md, migration/ and software-learnings (main agent and scribe):
  - the chase speed and the chase re-plan fix;
  - the walk's `minRadius`;
  - the `breather` sidecar field;
  - the c1-l1 set-B soak and par;
  - migration contradiction #14, now resolved.
