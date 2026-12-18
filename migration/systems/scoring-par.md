# Scoring and par

Source: `content/design/SCORING.md`, `content/design/scoring.json`, `game/packages/missions/src/scoring.ts`. Owner answers: DESIGN.md 2026-12-16 (kills cost only the ghost and non-lethal bonuses; fees count for score only, no shop); 2026-12-17 round 3 (levels: time row only on unspotted runs, par after the first clear; gameplay: notices, reflex takedowns). Money truth: `content/story/LEDGER.md`.

## Principles

- Ghost and non-lethal play score more; lethal play is never blocked and never fails a level.
- Score is a pure function of the run's counters from sim events; the same replay always scores the same.
- Time is sim time (pause and briefing add nothing).

## Counters

spots (merged within 5 s), witnessed (civilian full meter, merged within 5 s), noticed (one per observer per 5 s; debrief only), reflex takedowns, alarms, kills (player-caused deaths of guards, captains, operators, drones; not an objective target the level allows to eliminate), civilians harmed, civilians killed, bodies found (each body once), optional done / total, time.

## Points

| Row | Rule | Points |
|---|---|---|
| base | level completed | +1000 |
| ghost | no spot, no alarm, no body found, no kills, no reflex takedown | +1000 |
| nonlethal | no kills | +800 |
| time | only on runs with no spot: full at or under par, falling linearly to 0 at 2x par | up to +800 |
| noalarm | no alarms | +600 |
| optional | each optional done | +200 |
| body found | each | -100 (max 3) |
| spot | each | -50 (max 4) |
| alarm | each | -150 (max 3) |
| civilian harmed | each | -300 (max 3) |
| civilian killed | each, on top | -300 (max 3) |

Total floored at 0, times difficulty (Easy x0.8, Normal x1.0, Hard x1.25), rounded down. Perfect ghost with all optionals: about 4600 (Normal), 5750 (Hard). A lethal fast run: about 2300 to 2800.

## Par

Par = median ghost bot win time x 1.2 (soak). Built levels at speed set B (soak 2026-12-18): prologue 150 s, Open Plan 55 s (set B re-soak in loop 2, ghost median 42.65 s; was 35 s), Dead Hours 125 s (the sidecar takes it from the lever median 103.8 s, not the ghost median 109.45 s), Records Vault 340 s. Before set B: 130 / 35 / 110 / 370 s. Par is hidden in the debrief until the level has been cleared once ("/ par m:ss" after that). Why the time row needs an unspotted run: in round 3 a 15 s spotted sprint through Dead Hours maxed it.

## Contract fees (story layer)

Each contract shows a fee and bonuses tied to the stars (card fees: prologue 2,000; c1-l1 3,000; c1-l2 4,200; c1-l3 5,500; c2-l1 6,500; c2-l2 7,800; c2-l3 9,500). Fees are for score and story only (no shop). The fee plus every bonus (LEDGER.md "Paid max": 3,000; 5,000; 7,200; 9,500; 9,500; 12,100; 14,500) is always less than what the Office receives on the carbon (4,800; 9,600; 14,400; 19,200; 12,000; 14,000; 16,000); see story.md.

## 3D translation

Engine-agnostic as is.
