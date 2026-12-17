# Critic round 4: shared brief (Records Vault loop)

The same six critic roles (gameplay, levels, art, UX, audio, story). Each writes team/critique/round4-<area>.md.
Round 4 is the Records Vault (c1-l3) loop: judge the new mission first and hardest, then re-check the existing levels.

## Bar: stricter than round 3, and constructive
- Read your round-3 file (team/critique/round3-<area>.md). Verify every round-3 finding in your area in the real build: fixed, half, not, or regressed. Give no credit for a fix that only works in a test.
- Be blunter than round 3. Score against the genre's best. Round-3 scores: levels 4, UX 5.5, story 6, audio 5, gameplay 5, art 5.
- **Improvements, not only criticism.** For every corner of your area, propose concrete improvements. Each one must name a game it draws on (Mark of the Ninja, Thief, Invisible Inc, Monaco, Hitman, Hotline Miami, Dishonored, Shadow Tactics, Desperados III, Gunpoint, Metal Gear Solid, Heat Signature, Hades, Into the Breach, Payday, Sly Cooper, and others), and say what that game does, why it works, and how it fits THIS game in an original way. Never copy names, art, levels or assets.
- List every corner you checked, so gaps are visible. Every finding needs evidence: a screenshot path, an event log line, a number, or repro steps.

## Records Vault: what to judge
- The concept: team/missions/c1-l3-records-vault.md. Is the mission unique against the campaign so far and the bible's uniqueness checklist? Does the facility clock (the one new system) carry the mission, or is it decoration?
- The clock: the HUD time card, warnings, the shift change at 03:55, the vault at 04:00, the van at 04:10, roll calls, the missed-roll-call shutter. Can a player read and plan around it? Is waiting fun, or dead time?
- Routes: golden (ghost, wait out the lock), clever (breaker, then the console opens the vault early), loud (knock out Teague, the shutter drops). Escape by the van, or by the gate after it leaves.
- Soak (40 runs): ghost 60%, normal 30%, reckless 10% (aim under 8%); par 370 s; the checkpoint in the stacks.
- Known not built (verify and propose, don't just restate): Lowell's slow fixer walk and torch, Teague's coin habit, Sable growing suspicious after an early open, conditional Tally aside on the ledger, the "opened early" and "missed the van" debrief lines.

## Owner-confirmed keepers (improve, do not remove)
- Guards hidden behind walls and closed doors (the player view): the owner likes the suspense.
- The prologue difficulty, as a tutorial opener.
- Guard voices as wordless murmurs with text bubbles.
- Facility time runs 3x; missing the van still clears by the gate; badges On the count and Before four.
- **Zero budget:** never propose paid assets, tools or services.

## What to run
Levels: `?level=harbour-4` Prologue (plays the harbour-4b map), `c1-l1` Open Plan, `c1-l2` Dead Hours, `c1-l3` Records Vault; extras `harbour-4-classic`, `shapes-demo`. Build: game/apps/web/dist (serve it yourself on your round-4 port; block gamepads with `navigator.getGamepads = () => []`). Soak tool: `node game/tools/maps/c1-soak.mjs`. Audio preview: content/audio/preview.html (Scenes, including "c1-l3 clock"). Hero stills: packs/art/feel/shots/. Mission plan: team/missions/CAMPAIGN-BIBLE.md.
Otherwise the same as ROUND2-BRIEF.md (bots, previews, scratch and shot paths). Use the shot prefix r4-<area>-.

## Rules
Do not edit game code, content, maps or art. No git, remote commands, installs, or deletes under ~/mukul. Stop your own server by its pid. Big changes go in "Owner questions" with your recommendation (the team goes with critics' recommendations).

## Output format (round4-<area>.md)
1. Verdict (3 lines max) and a score from 1 to 10, with the round-3 score next to it, plus a separate Records Vault score.
2. Round-3 check table.
3. New findings table: id (prefix given), finding, evidence, fix, severity, size, class. Mark Records Vault findings.
4. Improvements table: id (prefix + "I"), corner, improvement, inspired by (game + what it does), how it fits ours, effort S/M/L, impact high/medium/low.
5. Corners checked: a list.
6. Owner questions with recommendations.
7. Top 5 changes, ordered, that would move the score most.
