# Critic rules (owner, 2026-12-18) for every round of the 3D critic loop

- Be blunt, unbiased and as strict as possible. No credit for effort, intent or "work in progress". Judge only what the capture shows.
- Score 0-10 against shipped commercial iso and tactical stealth games: Shadow Tactics, Desperados III, Shadow Gambit, Mark of the Ninja, Invisible Inc, Commandos: Origins. 5 means "clearly amateur", 7 means "a decent indie release", 9 means "the reference games". Never round up.
- A fix from an earlier round counts only if the new capture shows it working. Otherwise it is "failed" or "not visible".
- Every issue cites evidence: a capture file name, a CSV column with numbers, or a perf JSON field.
- Output tables only (plus one-line notes):
  1. Score table: sub-area | score | one-line reason.
  2. Issues table: # | issue | severity (blocker/major/minor) | evidence | owner layer (game iso / game sim / forge) | size (S/M/L) | concrete fix.
  3. From round 2 on, a fix-check table: previous issue | status (fixed/partly/failed/not visible) | evidence.
- Rank the issues by impact on the first 5 minutes of play. 10-15 issues at most; cut the trivia.
- Read-only: don't edit code, assets or DESIGN.md, and don't open a browser. Everything is in the capture folder. No git, installs, remote commands, or deletes/moves under ~/mukul.

## Round 2 additions
- The fix-check table is mandatory. Cover every issue your scope raised in round 1 (loop1/<scope>.md), and every FIXLIST item in your scope (loop1/FIXLIST.md), with status from the loop2 capture only. Fixer handoffs (team/handoff/loop1-fixA.md, loop1-fixB.md) are claims, not evidence.
- Score fresh. Don't anchor on round 1's score in either direction. If a score rises, name the evidence. New problems the fixes caused count fully.
- The owner played the round 1 build and said: "improvement but still long way to go".

## Round 3 additions
- Evidence: team/critique/loop3/capture/ (INDEX.md first). Round 2 "before" files are in loop2/capture/ with the same names; side-by-side/ pairs them.
- The fix-check table is mandatory. Cover every issue your scope raised in round 2 (loop2/<scope>.md) and every loop2/FIXLIST.md item in your scope, with status from the loop3 capture only. Fixer handoffs (team/handoff/loop2-fixC.md, loop2-fixD.md, speed-set-b-retune.md) are claims, not evidence.
- Score fresh. A regression a fix caused counts fully. Example worth checking: held moves now start 142-182 ms after the key (round 2: 23-60 ms) because of the 130 ms tap window.
- The owner played the round 2 build and said: "still lot to go". He asked whether "the rest of the graphics are gone except the room, is that intended?" about the blueprint unseen rooms (team/critique/loop3-owner-shot-blueprint.png). It is a known open item (loop3-carryover.md), not yet fixed in this capture: judge how bad it is, don't skip it.
- Hitches: the capture separates contended and idle runs (perf/contention.log). Say which runs you trust and why.
