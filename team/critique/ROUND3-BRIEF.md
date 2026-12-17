# Critic round 3: shared brief

The same six critic roles as round 2 (gameplay, levels, art, UX, audio, story). Each writes team/critique/round3-<area>.md.

## Bar: stricter than round 2, and constructive
- Read your round-2 file (team/critique/round2-<area>.md) and the round-1 file. Verify every round-2 finding in your area in the real build: fixed, half, not, or regressed. Give no credit for a fix that only works in a test.
- Be blunter than round 2. Score against the genre's best.
- **The owner wants improvements, not only criticism.** For every corner of your area, propose concrete improvements. Each one must name a game it draws on (for example Mark of the Ninja, Thief, Invisible Inc, Monaco, Hitman, Hotline Miami, Dishonored, Shadow Tactics, Desperados III, Gunpoint, Metal Gear Solid, Celeste, Hades, Into the Breach), and say what that game does, why it works, and how it fits THIS game in an original way. Never copy names, art, levels or assets.
- Cover every corner of your area: list the corners you checked, so gaps are visible.
- Every finding needs evidence: a screenshot path, an event log line, a number, or repro steps.

## Owner-confirmed keepers (improve, do not remove)
- Guards hidden behind walls and closed doors (option B player view): the owner likes the suspense.
- The prologue difficulty, as a tutorial opener.

## What to run
Levels now: `?level=harbour-4` is the Prologue (it plays the harbour-4b map), `c1-l1` Open Plan, `c1-l2` Dead Hours, `harbour-4-classic` and `shapes-demo` are extras. Soak tool: `node game/tools/maps/c1-soak.mjs` (fresh plugins per run, the demo's exact setup; bots now throw lures). Audio preview: content/audio/preview.html. Mission plan: team/missions/CAMPAIGN-BIBLE.md (judge whether the plan is unique; story critic and levels critic especially).
Known going in (verify and propose, don't just restate): Dead Hours normal 60% / reckless 65% (a sprinter leaves through the ops-room door past Marrow).
Otherwise the same as ROUND2-BRIEF.md (the build, the levels, the browser, bots, previews, scratch and shot paths). Use your round-3 port and the shot prefix r3-<area>-.

## Rules
The same as round 2: do not edit game code, content, maps or art. No git, remote commands, installs, or deletes under ~/mukul. Stop your own server by its pid. Big changes go in "Owner questions" with your recommendation (the owner has said the team goes with critics' recommendations).

## Output format (round3-<area>.md)
1. Verdict (3 lines max) and a score from 1 to 10, with the round-2 score next to it.
2. Round-2 check table.
3. New findings table: id (prefix given), finding, evidence, fix, severity, size, class.
4. Improvements table: id (prefix + "I", e.g. GI1), corner, improvement, inspired by (game + what it does), how it fits ours, effort S/M/L, impact high/medium/low.
5. Corners checked: a list.
6. Owner questions with recommendations.
7. Top 5 changes, ordered, that would move the score most.
