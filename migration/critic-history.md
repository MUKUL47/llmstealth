# Critic history

Source: `team/critique/round1.md`, `round2-*.md`, `ROUND2-BRIEF.md`, `ROUND3-BRIEF.md`, DESIGN.md critique entries (2026-12-17). Owner rule: an independent critic reviews, the team fixes, the critic reviews again, each round stricter; the team goes with the critics' recommendations and reports after.

## Rounds

| Round | Critics | Findings | Scores (out of 10) | Status |
|---|---|---|---|---|
| 1 | 1 general critic | 34 (F1-F34) | none given; verdict "not fun yet, a tidy systems demo" | 30 of 34 fixed |
| 2 | 6 specialists: gameplay, levels, art, UX, audio, story | 163 | gameplay 4, levels 3, art 3, UX 4, audio 4, story 5; average 3.8 | fixes applied 2026-12-17 |
| 3 | same 6, stricter, plus improvement proposals inspired by named games | pending | pending | running now |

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

Placeholder: results to be added here when `team/critique/round3-*.md` land (scores per area, top 5 per area, what was fixed).

## Lessons that matter for 3D

- Readability problems (light vs dark, character legibility, interactables standing out) come back harder in 3D; plan them in from the start.
- Fairness rules (reaction beat, touch catch, escape window) are design, not view; keep them.
- Sound found by ear (occlusion, idle sounds, footsteps) is what made hidden guards fair; in first person it is essential.
- Teaching in context (first-time prompts, peek teach at the first door) transfers directly.
