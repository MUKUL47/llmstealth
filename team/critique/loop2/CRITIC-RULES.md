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
