# Difficulty

Source: `detection.json` (difficulty, caught), `scoring.json` (difficulty multiplier), `game/packages/shell/src/screens/settings.ts`, `team/missions/CAMPAIGN-BIBLE.md` section 3. Owner rules: DESIGN.md 2026-12-16 (owner answers), 2026-12-17 (rewind, prologue difficulty kept, round 3 gameplay, UX and levels).

## Modes (default Normal)

| | Easy | Normal | Hard |
|---|---|---|---|
| Detection fill | x0.75 | x1.0 | x1.3 |
| Rewind when caught (to the last calm moment) | unlimited, stars kept | 3 charges; costs the ghost star | none |
| Checkpoints (missions over 6 min) | yes | yes | none |
| Noise rings and last-seen ghosts / LAST SEEN mark | shown | shown | removed |
| Show all guards through walls | always on | setting | setting |
| Score multiplier | x0.8 | x1.0 | x1.25 |
| Sight-grace catch (off switch only) | 3 s | 1.5 s | 0 |

Star goals are the same on every mode; one best-stars record plus a "hard clear" badge. Difficulty is picked on a one-time card at the first new contract.

Assists (UX round 3, Celeste-style, any difficulty): detection speed 50-150%, game speed 70-100%, rewinds keep stars; an "assisted" stamp on the receipt, nothing else. The gameplay critic's wider per-difficulty knobs (reaction beat 0.6/0.4/0.25 s, check-in rate, search radius, a hard route variant) were an owner question and are not built.

## Level difficulty targets (bot soak, Normal)

Every level is soaked with three bot styles (ghost = careful, normal, reckless), 40 runs each.

| Chapter | Ghost bot wins | Normal bot wins | Reckless bot wins |
|---|---|---|---|
| 1 (bible round 3: c1-l1 90-100 / 70-90 / under 30; c1-l2 60-75 / 25-40 / under 10; c1-l3 under 8 reckless) | 60-75% | 25-40% | under 10% |
| 2 | 65-80% | 30-45% | under 8% |
| 3 | 60-75% | 25-40% | under 5% |
| 4 | 60-75% | 25-40% | under 5% |
| 5 | 60-70% | 25-35% | under 3% |

Each non-breather level's ghost win time is at least 1.2x the last non-breather's (Dead Hours needs about 112 s against the prologue's 93 s). Breathers (c1-l1, c2-l1, c4-l1) sit lower on purpose; c5-l3 Day Rate sits a little lower (mastery). The prologue's difficulty is fixed as a tutorial opener (owner); the ramp starts at Dead Hours.

Soak-band tests (levels round 3): each built sidecar carries a `band` block checked in the test suite (prologue ghost 30-90 / reckless 0-40, normal exempt; Open Plan ghost and normal 80-100, reckless exempt; Dead Hours ghost 50-85 / normal 15-50 / reckless 0-10, a 10-seed test with one seed of slack either side of the bible band), plus behaviour-over-time tests (guards reach their waypoints, lure windows last as long as designed).

Level guardrail: every level has at least 2 scripted winning routes with different entries; each must win 17 of 20 seeds with every wait shifted +-0.5 s (route-slack test).

## Difficulty direction for chapters 2-5 (owner, 2026-12-17)

Source: DESIGN.md "Difficulty direction for chapters 2-5" and the iso occlusion owner answers (2026-12-17).

- Difficulty rises semi-exponentially across the campaign.
- Today a mission can be beaten by timing alone (wait for the guard to turn, slip behind him, move on). Later missions must stop allowing that and force the player to *make* an opening: distract a guard first, move or hide bodies, kill or redirect light, use the sandbox's props.
- The ghost and no-subdue rating stays: a perfect run (never seen, nobody subdued) is the hardest and best-scored way through.
- The sandbox is the means: every prop is a plug-and-play forge asset with sockets and states, so new opening-makers are data, not engine work.
- To do when the game unfreezes: the mission director revises CAMPAIGN-BIBLE.md section 3a with per-chapter targets for "timing-only routes" (shrinking to none by chapter 4) and the minimum number of tools a ghost route needs.
- The lure forecast (from chapter 2) supports this curve as an assist: on for Easy and Normal, off on Hard; using it costs the ghost star.

## 3D translation

Same knobs. 3D adds aim and movement skill, so Easy may need extra assists (aim assist, slower guard turns, stronger audio cues).
