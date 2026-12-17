# Difficulty

Source: `detection.json` (difficulty, caught), `scoring.json` (difficulty multiplier), `game/packages/shell/src/screens/settings.ts`, `team/missions/CAMPAIGN-BIBLE.md` section 3. Owner rules: DESIGN.md 2026-12-16 (owner answers), 2026-12-17 (rewind, prologue difficulty kept).

## Modes (default Normal)

| | Easy | Normal | Hard |
|---|---|---|---|
| Detection fill | x0.75 | x1.0 | x1.3 |
| Rewind when caught | free | costs the ghost star | none |
| Show all guards through walls | always on | setting | setting |
| Score multiplier | x0.8 | x1.0 | x1.25 |
| Sight-grace catch (off switch only) | 3 s | 1.5 s | 0 |

Star goals are the same on every mode; one best-stars record plus a "hard clear" badge. Difficulty is picked on a one-time card at the first new contract.

## Level difficulty targets (bot soak, Normal)

Every level is soaked with three bot styles (ghost = careful, normal, reckless), 40 runs each.

| Chapter | Ghost bot wins | Normal bot wins | Reckless bot wins |
|---|---|---|---|
| 1 | 70-85% | 35-50% | under 10% |
| 2 | 65-80% | 30-45% | under 8% |
| 3 | 60-75% | 25-40% | under 5% |
| 4 | 60-75% | 25-40% | under 5% |
| 5 | 60-70% | 25-35% | under 3% |

Each level's ghost win time is at least 1.2x the previous level's in the same chapter. Breathers (c1-l1, c2-l1, c4-l1) sit lower on purpose. The prologue's difficulty is fixed as a tutorial opener (owner); the ramp starts at Dead Hours.

Level guardrail: every level has at least 2 scripted winning routes with different entries; each must win 17 of 20 seeds with every wait shifted +-0.5 s (route-slack test).

## 3D translation

Same knobs. 3D adds aim and movement skill, so Easy may need extra assists (aim assist, slower guard turns, stronger audio cues).
