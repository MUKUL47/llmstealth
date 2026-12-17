# Player walk 1.75 m/s: tuning check (2026-12-17)

Status: **blocked on an owner choice. Nothing in game/ or forge/ was changed.** 1.75 m/s cannot be set alone without breaking the speed rules the tests assert, and every coherent set moves at least one shipped level out of its band.

## Conversion (from the code)

- `game/packages/core/src/fixed.ts`: `UNITS_PER_TILE = 256`.
- `content/design/detection.json`: `tickRate: 20`.
- The forge scale is 1 tile = 1 m (`forge/tools/make-targets.mjs`, metresPerTile).
- So m/s = units per tick x 20 / 256 = units per tick x 0.078125.
- Walk today: `DEFAULT_ACTIONS_CONFIG.move.speeds.walk = 36`, so 36 x 0.078125 = **2.8125 m/s**.
- 1.75 m/s = 22.4 u/t. Speeds must be integers: **22 u/t is 1.719 m/s** (23 is 1.797 m/s).

Speed ladder today (u/t, m/s): crouch 10 (0.78), guard cautious 12 (0.94), civilian walk 20 (1.56), guard walk 24 (1.875), sneak 30 (2.34), walk 36 (2.81), run 44 (3.44) = guard chase 44.

## Why 22 alone breaks the rules

The rules the code and tests hold:

| Rule | Where |
|---|---|
| crouch < sneak < walk < run | brief; `hearing.ts` classifies noise by `stance` speed bands |
| sneak - guard walk >= 6 (the stalk into take-down reach closes) | `combat.test.ts:412`, `escape.test.ts:147` |
| crouch < guard walk | `escape.test.ts:148` |
| walk clearly faster than sneak (critic G3-5: walk 31 vs sneak 30 was "a louder sneak"; today +20%) | `actions/src/config.ts` comment |
| run = guard chase speed | `config.ts` comment |

- Walk 22 alone puts walk under sneak (30) and under a patrolling guard (24).
- `stance` would also class the walk as "sneak" noise (22 <= sneakSpeed 30), so the walk would get quieter as well as slower.
- With guards unchanged, the **lowest walk the rules allow is 36**: sneak >= 24 + 6 = 30, and walk >= 1.2 x 30 = 36. 2.81 m/s is already the floor.
- With walk 22, all rules hold only if sneak <= 18 and guard walk <= 12 (0.94 m/s).

## Soak (Normal, 40 seeds per style, c1-soak setup; one level at a time)

Trials ran in memory only (a scratch copy of `tools/maps/c1-soak.mjs` that overrides the speeds before each run). No source file was edited.

- Before: today's config.
- Walk-only: walk 22, everything else unchanged. This breaks the rules, so it is shown for reference only.
- Set A: walk 22, sneak 20, guard walk 14. It keeps sneak - guard = 6 but lets walk be only +10% over sneak.
- Set B: walk 22, sneak 18, guard walk 12, guard cautious 6. It keeps every rule.
- A and B also move the `stance` bands and the motion keys (30 to the new sneak, 36 to 22) and `lowPropMaxSpeed` to 22.

Win % (median ghost win seconds in brackets):

| Level (band) | Style | Before | Walk-only | Set A | Set B |
|---|---|---|---|---|---|
| P harbour-4b (ghost 30-90, reckless 0-40) | ghost | 67.5 (68) | 42.5 (104) | 47.5 (97) | 72.5 (77) |
| | normal | 72.5 | 12.5 | 42.5 | 60.0 |
| | reckless | 0 | 0 | 0 | **65.0** |
| c1-l1 (ghost/normal 80-100) | all | 100 / 100 / 100 (26) | 100 (43) | 100 (43) | 100 (43) |
| c1-l2 (50-85 / 15-50 / 0-10) | ghost | 72.5 (90) | **37.5** (131) | 70.0 (87) | 70.0 (86) |
| | normal | 40.0 | **0** | **0** | **5.0** |
| | reckless | 2.5 | 2.5 | **60.0** | **50.0** |
| | lever | 87.5 (75) | 70.0 | 95.0 | 97.5 |
| c1-l3 (50-90 / 15-50 / 0-10) | ghost | **35.0** (284) | **12.5** | **35.0** | 77.5 (289) |
| | normal | **10.0** | **12.5** | **5.0** | **0** |
| | reckless | 0 | 0 | 0 | 0 |
| | lever | 100 (**1.95 s**) | 100 | 100 | 100 |

Bold means out of band or suspicious.

## Findings unrelated to the walk (present before any change)

- c1-l3 is already out of band today: ghost 35% against a band of 50-90, and normal 10% against 15-50. The sidecar soak block still says 60 / 30. Some engine change since that soak moved it; the 10-seed soak-band test for c1-l3 may be red.
- c1-l3 `lever` style wins 100% in **1.95 s** (39 ticks). That looks like an objective or lever wiring bug, not a real route, and it would also set par through `--write`.
- On harbour-4b, normal wins 72.5% today against a sidecar figure of 7.5%. The band has no normal entry, so nothing flags it.

## Proposals for the owner

1. **Set B plus a level retune round.** This is the only set that keeps every rule. Guards patrol at 0.94 m/s, a believable night stroll, and run is 2x walk, so the two gaits read differently.
   - It costs a retune of c1-l2 (normal collapses to 5% and reckless rises to 50%) and of the prologue (reckless 65%).
   - c1-l3 ghost happens to land in band (77.5%).
   - The guard clips need rates re-checked: `walk_guard` at 0.94 m/s.
   - The c1-l3 clock step timings were authored against 24 u/t patrols.
   - A guard walking 12 is half today's speed. Each patrol loop doubles in length, so the clock checks and handovers need a pass.
2. **Keep the sim and solve the look in 3D only.** Keep walk 36 and put more difference between the walk and run clips. The other way is to drop the 1 m per tile scale (at 0.75 m per tile the walk is 2.11 m/s), but that moves every forge asset off snap.grid 1, so it is not small.
3. **Relax the rules a little** (Set A: walk only +10% over sneak). It still breaks c1-l2 (normal 0%, reckless 60%) and repeats the critic G3-5 complaint. Not recommended.

When the owner picks a set, the follow-up is mechanical:

- `actions/src/config.ts` speeds, `npc/src/spec.ts` guard walkSpeed and cautiousSpeed, and `detection.json` stance, motion.bySpeed and lowPropMaxSpeed.
- Tests that pin the number: `actions.test.ts:43,93` and `bots.test.ts:78`.
- In make-targets, map `player.walk` to `walk_player` (22 u/t = 1.719 m/s, rate 0.859), drop `locomotion.proposed`, and make walk-mode read `gaits['player.walk']`.
- Then `npm run lock`, `npm run lock:check`, re-soak 40 seeds with `--write`, and re-band.
