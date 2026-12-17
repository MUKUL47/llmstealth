# Scoring and stars (proposal v1)

Data lives in `scoring.json`; check it with `node validate-scoring.mjs`. Everything below is a proposal until the owner answers the questions at the end.

## Principles

- Ghost and non-lethal play score more; lethal play is never blocked and never fails a level. A kill only removes bonuses and adds no extra penalty (except civilians).
- Stars are clear yes/no goals, shown on the briefing before the level. Score is a number for leaderboards.
- Score and stars are a pure function of a run's counters, which come only from sim events and state (tick numbers at 20 Hz, no wall clock). The same replay always gives the same result.
- New rule = one entry in `scoring.json`; star ids equal `STAR_KINDS` in `level.ts` (the validator cross-checks).

## Terms (exact)

- **Spotted**: a guard, captain, camera or drone reaches full detection of the player (the 3rd pip, a `spot` event; meter and merge rule in DETECTION.md, spots within 5 s of the last counted one count once), or a disguise is blown (`disguise_blown`). Suspicion below full, hearing a noise, investigating, or a civilian merely seeing you do not count. A civilian who raises a call/alarm counts through `alarm_raised`. Seen while a valid disguise holds = not a spot. Cameras count: a camera or its operator confirming you is a spot, same as a guard.
- **Alarm**: one `alarm_raised` event (alarm panel, camera call, guard call that sets the level alarm). Lockdown start counts as one alarm.
- **Kill**: the player directly causes the death of a guard, captain, camera operator or drone (gun, melee, thrown or placed gadget as the damage source). Indirect chains do not count (a guard dies because a door the player opened crushed him is the level's fault; a guard shot by another guard counts for nobody). An objective target the level lets you eliminate is not a kill for the non-lethal and ghost stars (so "target dealt with, no other kills" works).
- **Accident**: a non-lethal tool (taser, dart, take-down) never kills. If a future gadget can kill by accident, the kill rule above decides: direct damage source = player counts.
- **Civilian harmed**: a civilian knocked out, tased, shot or killed by the player. Killing also counts as `civiliansKilled`.
- **Body found**: an NPC sees a knocked-out or dead body; each body counts once. A body hidden and never found costs nothing.
- **Time**: ticks from tick 0 to the completing tick. Pause and briefing add no ticks. Par is `parTimeSeconds * 20` ticks.
- **Optional objective**: an objective with the optional flag; `allOptional` needs all of them and at least one must exist.

## Points

| Row | Rule | Points |
|---|---|---|
| base | level completed | +1000 |
| ghost | not spotted, no alarm, no body found, no kills | +1000 |
| nonlethal | zero kills | +800 |
| time | unspotted runs only (critic round 3 L3-10): linear, full at or under par, 0 at 2x par; par shows after the first clear | up to +800 |
| noalarm | zero alarms | +600 |
| optional | each optional objective done | +200 each |
| pen_body | each body found | -100, max 3 |
| pen_spot | each spot | -50, max 4 |
| pen_alarm | each alarm | -150, max 3 |
| pen_civilian | each civilian harmed | -300, max 3 |
| pen_civilian_kill | each civilian killed (on top of harmed) | -300, max 3 |

Total is floored at 0, multiplied by difficulty (easy x0.8, normal x1.0, hard x1.25), rounded down, integers only. Kills carry no penalty of their own: a lethal fast run still scores about 2300 to 2800. A perfect ghost run with all optionals is about 4600 (normal) and 5750 (hard). Max per level is therefore reached only by ghost play.

## Stars

Up to 3 per level: star 1 is finishing (implicit, not in the level file). The level file lists exactly 2 more (`stars[]`, kinds `ghost`, `nonLethal`, `time {seconds}`, `noAlarm`, `allOptional`). Each is independent yes/no, checked at completion only. Ghost implies non-lethal and no alarm.

## Worked examples (par 180 s, stars = nonLethal + ghost)

| Run | Points | Stars |
|---|---|---|
| Ghost, 150 s, 2/2 optional (normal) | 4600 | 3 |
| Messy non-lethal: 3 spots, 1 alarm, 1 body found, 1 civilian knocked out, 270 s, 1/2 optional (normal) | 1700 | 2 |
| Lethal fast: 2 kills, 1 spot, 1 body found, 120 s (hard) | 2812 | 1 |

## Events the engine must emit (for tech)

Frozen set already has `spot`, `body_found`, `disguise_blown`. Scoring also needs `alarm_raised`, `npc_killed` (with source id), `npc_knocked_out`, `civilian_harmed`, `objective_done`. Proposed schema additions: `noAlarm` param `allow` (C3-L3 "no alarm after the first"), `nonLethal`/`ghost` flag for target capture (C4 "non-lethal capture"), `time` already has `seconds`.

## Recommendations for the owner

**What counts as caught (roadmap Q9).** A) An alerted guard that touches you, or keeps full sight for a grace time, ends the level. B) Same, plus hard has no grace and easy has 3 s. C) Caught is only touch (never sight); sight just raises the alarm. Recommend B: grace 3 s easy, 1.5 s normal, 0 hard (a plain per-difficulty override already in the level schema).

**Do knocked-out guards wake (Q7).** A) Never wake. B) Wake after about 90 s unless hidden or locked away; dart sleeps longer (about 180 s). C) Wake after 60 s, all sources equal. Recommend B: it gives hiding bodies a point, creates mild pressure, and a woken guard enters search, not a spot.

**Stars per difficulty (Q2).** A) One best-stars record per level, any difficulty. B) Stars kept separately per difficulty. C) One stars record plus a separate "hard clear" badge; leaderboards keyed by difficulty. Recommend C: simple UI, hard still rewarded (x1.25 and badge); star goals are identical on all modes.

**How kills hit score (Q5).** A) Kills only remove the ghost, nonlethal and the star (as proposed). B) Also a small penalty per kill. C) Kills free, only civilians penalised. Recommend A (already in the table), with civilians penalised as shown.

**Spot as a penalty or only a ghost loss.** A) Small per-spot penalty (-50, as proposed). B) Only ghost loss. Recommend A so a spotted run still ranks above a caught-and-sloppy one.

## For the UX director

Results screen needs: the 3 star goals as yes/no rows with check or cross plus word (not thresholds: `starThresholds` in `results.json` does not apply, stars are goals); the score as rows `id, met, points, max` including penalty rows (negative, shown in a separate group) and optional x count; the difficulty multiplier as a labelled line before the total; the counters behind the rows (spots, alarms, bodies found, civilians, time vs par, optionals x/y); best score per difficulty. Briefing/pre-level screen shows the same 2 star goals. HUD should show live: timer, spots, alarms, so the player sees the rows forming.

## Proposed next slice

Gadget list with rules (data, `content/design/gadgets.json`): for each of the 15 gadgets id, group, unlock level, slots, charges or cooldown, noise radius, range, effect, non-lethal or lethal, what it emits, counter. Needs owner answers on loadout size (Q8) and knocked-out waking first.
