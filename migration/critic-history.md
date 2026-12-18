# Critic history

Source: `team/critique/round1.md`, `round2-*.md`, `round3-*.md`, `ROUND2-BRIEF.md`, `ROUND3-BRIEF.md`, DESIGN.md critique and round 3 fix entries (2026-12-17), `team/inbox/*.md` Done sections, DESIGN.md "Owner's first 3D play" (2026-12-17). Forge critic rounds 1-4 (art, visual, animation, tech) are in `forge/DECISIONS.md` and summarised in 2d-to-3d.md and asset-inventory.md. Owner rule: an independent critic reviews, the team fixes, the critic reviews again, each round stricter; the team goes with the critics' recommendations and reports after.

## Rounds

| Round | Critics | Findings | Scores (out of 10) | Status |
|---|---|---|---|---|
| 1 | 1 general critic | 34 (F1-F34) | none given; verdict "not fun yet, a tidy systems demo" | 30 of 34 fixed |
| 2 | 6 specialists: gameplay, levels, art, UX, audio, story | 163 | gameplay 4, levels 3, art 3, UX 4, audio 4, story 5; average 3.8 | fixes applied 2026-12-17 |
| 3 | same 6, stricter, plus improvement proposals inspired by named games | 6 reports (prefixes G3/GI, L3/LI, A3/AI, U3/UI, S3/SI, W3/WI) | levels 4, UX 5.5, story 6, audio 5, gameplay 5, art 5; average 5.1 (round 2: 3.8) | recommendations applied 2026-12-17 |
| 3D round 1 (2026-12-18) | demo-checkpoint 3D critic after the owner's first 3D play ("the amount of improvement it needs is massive"); scale first, then the whole game (`team/critique/3d-r1/REPORT.md`) | scale diagnosis (5 causes) and a ranked fix list | readability 4, camera and controls 6, animation 5, HUD 6, the 4 rules 6, level look 6, lost from 2D 4, perf 5 | fix rounds 1-2 done |
| 3D round 2 (2026-12-18) | same areas plus player-facing areas (`team/critique/3d-r2/REPORT.md`) | 10 top fixes, 3 bold moves (all approved) | readability 5, camera 6, animation 6, HUD 6, the 4 rules 7, level look 6, lost from 2D 7, perf 5; look 5, framing 5, movement feel 5, threat readability 5, HUD 6, first minute 4, feedback 4 | fix rounds 3-4 and the look direction done |
| Owner's verdict (2026-12-18) | the owner played after round 2's fixes: slow turns, ugly, no feel, blurry blocky outlines, movement "absolutely garbage", click-to-move the wrong way, too much on screen | | | ordered a 3-4 round critic and fix loop |
| 3D loop 1 (2026-12-18) | 4 scoped critics on one shared capture on the real 780M (UX, Art, Performance, Gameplay and feel; `team/critique/loop1/FIXLIST.md`) | fixer A (feel and controls, A1-A7), fixer B (render, clarity, perf, B1-B12), forge art fix (6 issues) | | done; loops 2-4 to come |
| 3D loop 2 (2026-12-18) | same 4 scoped critics on a new 780M capture (`team/critique/loop2/FIXLIST.md`) | sim fix S1-S3 (chase speed, walk hearing floor, breathers), fixer C (click-to-move, feedback, controls, C1-C11), forge art fix (#1, #2, #4), fixer D (grade and render) | gameplay 4 (loop 1: 3), UX 4 (3), art 5 (4), perf 5 (4) | sim fix, fixer C and forge art done; fixer D running at this sync; owner: c1-l3 map pass after critic round 4 |
| next | the Records Vault (c1-l3) build gets its own 6-critic loop, stricter again, which also re-checks the built levels (owner: no separate round 4) | | | planned |

## Round 1: main lessons

- Spotted meant caught 0.5-2 s later: no tension and release. Fixed with the escape window (touch-only catch, lose sight 1 s starts a search, hiding works while hunted).
- You couldn't sneak up on a moving guard; the subdue hold didn't hold. Fixed with a quieter walk, a sneak gait and the takedown grab.
- The player was never told why or where: wired briefing, documents, debrief receipt, objective pin.
- Knocked-out NPCs still saw. Fixed.
- The HUD mixed "a guard heard your coin" with "you are seen". Split.
- Sound was the cheapest big win; guards had no footsteps.

## Round 2: main lessons (top 5 per area)

- **Gameplay (4):** close-range fairness (no catch from an unaware guard, 0.4 s beat); make the takedown a real verb (sneak 30, ambush from hiding and doorways); give lures a cost (escalation tiers, check-ins); light opportunities; disguises from chapter 2.
- **Levels (3):** Dead Hours was beaten by sprinting (reckless 82.5%); fixed with the night-locked landing and a loop exit. Every map was rectangles: angled and round walls added. Added a route-slack guardrail (2 scripted routes, 17/20 seeds at +-0.5 s). Bots must learn peek, switch and throw.
- **Art (3):** light and dark looked the same (fixed: dark about a third of lit); characters were play-button icons (now top-down figures with heads); the mock's juice never reached the game (vignette, shake, puffs, arcs); exits looked like holes.
- **UX (4):** the briefing closed within 1 ms from the menu (blocker, fixed); teach in context with first-time prompts; pause and Tab show the briefing map with pins; controls table generated from bindings.
- **Audio (4):** walls muffled nothing (fixed: occlusion from sim damping); idle guards were silent (idle sounds added); barks 20 dB too quiet; level-aware ambience and music.
- **Story (5):** the receipt twist pointed at the wrong number (fixed: the stub match on a carbon); chapter 1 had no story in the rooms; cast inaudible (chatter clock, paired exchanges); campaign played out of order; Lantern should react (radio lines, debrief variants, director remark).

## Round 3

Brief: same six roles, stricter, and each must deliver improvements per corner of its area, each inspired by a named game (what it does, why it works, how it fits ours originally). Owner keepers: guards hidden behind walls (option B) and the prologue's difficulty. Known going in: Dead Hours normal 60%, reckless 65%.

Scores (out of 10, round 2 in brackets): levels 4 (3), UX 5.5 (4), story 6 (5), audio 5 (4), gameplay 5 (4), art 5 (3). Average 5.1 (3.8).

Top 5 per area and what was applied:

- **Levels (4).** Dead Hours' sprint won again (reckless 65%, out through the ops room in about 15 s, 2 stars). Applied: the ops north door and the hall's east door night-locked, the log a 1.5 s hold, Pike stands the service door 40 s and Marrow holds one of 2 spots 45 s after the log, Marrow's printer window every other lap; re-soak 72.5 / 37.5 / 2.5. Dead systems revived (Kestle's blocked step, a breaker fixer who walks). The prologue teaches without getting harder (Kestle's 3-tile leash, the propped side door, the lane glass). Balance rot stopped (soak-band and behaviour-over-time tests, par recomputed, the time row only on unspotted runs, par shown after the first clear). Campaign order Prologue, Open Plan, Dead Hours; Open Plan's cleaner crosses the golden path; the bible's one-new-system rule.
- **UX (5.5).** The shell is a 7, in-play information and onboarding a 4. Applied: an always-visible alarm strip with a countdown and who is chasing, a LAST SEEN mark; no always-on keys list (4 basics, tips only when calm, a Tips page, at most 4 text items); Tab is a full-screen level with in-world labels, the map panel moved to pause; the caught card replays the catch; Celeste-style assists with an "assisted" stamp; a cold open into the dossier; Lantern's prologue tips as radio cards; pad rewind on the right face button.
- **Story (6).** Lantern concluded for the player and guards talked where nobody could read it. Applied: Lantern never states a finding; overheard speech captioned by default; a plausible chapter-2 approver (A. Corran); an uncounted line on every receipt that becomes the chapter-5 victim list; a second Office operative seeded and paid off as the hunter; beats for the chapter openers; a true ledger (LEDGER.md) written before more ledger text; remark-table and validator rules.
- **Audio (5).** The system was there but the information wasn't reliably audible. Applied: a never-gated detection ladder with a working startle; walled steps keep a thud, louder idles and doors; reverb after the wall filter; a small-speaker rule and +12 dB behind a limiter; per-level motifs and zone beds; call-and-answer radio; a listen stance; the cabinet muffles voices; an approach cue (off by default).
- **Gameplay (5).** "The systems are now good enough that their exploits decide the game." Applied: takedowns, drag and hide-body need a clear line; running on hard floors always investigated and the log is a hold (target reckless at most 20%); walk 36 so each gait has a job; notices with half alarm steps and a never-noticed badge; no catch in the reaction beat and reflex takedowns; door slams; an exit post that beats director orders; rewind to the last calm moment with 3 charges; hard drops rings and ghosts.
- **Art (5).** "One frame sells a tidy night floor plan, not you are a shadow." Applied: bigger, bolder figures with role silhouettes and a real crouch; a guard torch; cones with a rim, dark-range arc and filling wedge; footprints, aging ghosts and torchlight under doors for hidden guards; nothing covers the player (prompt placement, empty Tab, edge-only vignette); takedown beats and glowing exits; photo mode and one hero scene per chapter; glow without blur (1440p 51-60 fps).

Deferred from round 3: a guard who finds a body revives it (M); bots using the lights lure (L); pause and caught cards restyled as paper (M); per-difficulty knobs beyond meter speed (owner question); audio proposals (sound round corners, per-guard boots, per-door voices, HRTF on loops, a low quality mode).

## Lessons that matter for 3D

- Readability problems (light vs dark, character legibility, interactables standing out) come back harder in 3D; plan them in from the start.
- Fairness rules (reaction beat, touch catch, escape window) are design, not view; keep them.
- Sound found by ear (occlusion, idle sounds, footsteps) is what made hidden guards fair; in first person it is essential.
- Teaching in context (first-time prompts, peek teach at the first door) transfers directly.
- Round 3: every system's exploit is found by bots and critics (sprints, takedowns through walls); a 3D rebuild should keep the soak-band and route-slack tests from day one, which needs the deterministic sim.
- 3D loop 1: feel problems were measurable (turn latency, walking backwards, clip blips) only on the real GPU and from recordings; stills and software rendering hid them. Measure feel in milliseconds against targets.
- 3D loop 1: "too many things going on" was fixed by an explicit overlay priority and one-label rule, not by removing systems.
- 3D loop 2: once click-to-move stopped walking into guards (danger-weighted routes), every free-play catch was by sight in one lit room: a level-design problem that control fixes uncover, not solve.
- 3D loop 2: a chase exactly as fast as the player's run left no escape and hid a re-plan bug; lowering the chase 9% exposed it. Measure escape windows in seconds, not speed ratios.
- 3D loop 2: forge colour fixes can be flattened by the game's grade (lit-body floor, dark albedo weight); judge art in the game grade, not the forge viewer.
- Round 3: the hidden-guard view (option B) became the art critic's "visual signature" through tracks and torchlight; in 3D torchlight under doors is free, footprints through walls are not.
