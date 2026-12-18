# Loop round 1: merged fix list

Sources: gameplay.md (3/10), ux.md (3/10), art.md (4/10), perf.md (4/10). Ranked by impact on the first 5 minutes.

## Fixer A: feel and controls (game). Runs first.
| # | Issue | Target | From |
|---|---|---|---|
| A1 | The player faces the cursor while moving (the owner's "reversed click"; demo.ts:1174, MOUSE_STILL_TICKS) | While any move input is held or a click route is active, face the move direction. Mouse facing only when standing still, or never | gameplay 1, ux 1 |
| A2 | The visible turn is capped at 120°/s (90° 731 ms, 180° 1,581 ms) | Visible 90° ≤120 ms, 180° ≤200 ms (≥900°/s); sim TURN_STEP 24 → ≥90°/tick | gameplay 2, ux 2 |
| A3 | No turn in place; a tap leaves an in-between angle; turn clips never play | After a tap, face the tapped direction ±5°, with the turn clips when standing | gameplay 3 |
| A4 | Wrong gait clip at start (sneak_fast for about 400 ms); run start flips run/walk/run; run_stop never plays | Pick the clip from the sim gait, not smoothed speed; run_stop on a run stop | gameplay 4 |
| A5 | Click-to-move has no pathfinding and no feedback | A* on the nav grid; a destination marker; a "can't reach" cue | gameplay 5, ux 3 |
| A6 | The spotted beat fires 3 times in 1.8 s | Fire once per real spot (stage crossing into seen) | gameplay |
| A7 | The camera trails instead of leading; zoom only goes in | Lead in the move direction; zoom out to about 0.7x for planning | ux |

## Fixer B: render, clarity and performance (game). Runs after A.
| # | Issue | Target | From |
|---|---|---|---|
| B1 | Medium tier is a placebo and the cause of blur (1800x1125 stretched) | Native resolution by default; low (dpr 1) is the only reduced tier | art 1, perf 2 |
| B2 | No anti-aliasing on the set path (antialias false; post skipped with sets) | FXAA always on (about 0.5 ms) | perf 3, art |
| B3 | Ragged hull outline (spikes, 2-7 px, inner pale rim) | Screen-space outline from a character and interactable mask, a constant 2 px × dpr, a darkened role colour, no inner rim (about 0.6 ms) | art 2 |
| B4 | Hitches up to 383 ms: shader compiles mid-play, per-frame geometry rebuilds (drawCones, updateFx) | compileAsync warm-up at load; reuse buffers; 0 frames over 25 ms in a 10 s idle run | perf 1 |
| B5 | The set pass is 9.4-9.9 ms | Early-out lighting for dark and unseen pixels; lamp pool 8 → 4; target set pass ≤6 ms | perf 4 |
| B6 | Overlay clutter (15+ overlay kinds, huge floor names, a badge on everything, label overlap, fps box always on) | A clear overlay order; smaller faded room names; badges only near; one label at a time; fps only with ?isostats | art 5, ux |
| B7 | Two alert scales disagree (CALM vs CURIOUS); the prompt card hides the guard | One alert vocabulary; the card never covers the player or a guard with a stage icon | ux 5 |
| B8 | The cold, grey lit player and the pool-edge value wobble | A warm light tint on the body, value sampled at the feet | art |

## Forge (running alongside): see forge/critique/loop1-art-fixes.md
Player hood and cloth, guard cap and uniform, head 1.30 plus brim, the floor grid removed, more environment values, moving props not merged, clean warm pools.

## Next capture must add (perf.md §6)
A long-frame log and a trace; load time and memory; per-frame timestamps; a standing walk behind a guard; 3 repeats of each perf run, with an uncapped run without vsync.

## Notes for Fixer B from the forge art fix (forge/critique/loop1-art-fixes.md)
- B9: The van is no longer in the merged cells (`merge: false`), so the vehicle cut in merged-cut.ts finds nothing. Cut and move it as a normal node, like the doors.
- B10: The lit player is darker now (about sRGB 0.33). Raise the body gain or warm the character key (ties to B8); don't ask the forge to lighten the cloth.
- The forge removed the floor grid and the per-tile seams; floors are now 16 triangles. Recheck draw counts after the sync.

## Decided (main agent, owner delegated): lamp fixtures over pools
A small glowing ceiling-mount stub over each pool lamp, faded when it covers a character. Wall sconces would need map data, and a game glyph would be a 2D overlay on top of the clutter problem. Forge item for the round 2 forge fixer.

## Notes from fixer A (team/handoff/loop1-fixA.md)
- B11: the click marker is a flat overlay that draws over tall props (the van roof). Depth-test it.
- B12: `pnpm typecheck` fails on `import.meta.env` in iso/dev-toggles.ts:37 and iso/perf-probe.ts:15 (vite client types). Fix it.
- Status: A1-A7 done. The run stop is 416 ms against a ≤400 target.
- B13 (after forge-sync, which the main agent runs once fixer B finishes measuring): the game fades `role: "lamp.stubs"` ranges to about 25% over about 0.15 s where a stub covers a character (forge README, Scenes: Lamp stubs). Until then the stubs draw opaque. The lens may need to be a touch darker under the night grade.
