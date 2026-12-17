# Migration record: Ghost Ledger, 2D to 3D

This folder is a complete, engine-agnostic record of the game so a 3D team (first or third person, not decided) can plan, budget and rebuild it without reading the 2D code. It describes behaviour, numbers, content and assets, not code. Every section names the source file it came from.

Last synced: 2026-12-17, after critic round 3 and its fixes (DESIGN.md through "Integration round 3"; round3-*.md; bible with 17 missions; LEDGER.md; EVENTS.md with 80 events; sidecars and maps as of the round 3 close).

## Conventions

- 1 tile = 1 m = 256 engine units. 1 tick = 0.05 s (20 ticks a second). Speeds in m/s (units per tick x 0.078).
- Coordinates: metres from the map's north-west corner, x east, y south. Facing 0 deg = east, 90 = south, 180 = west, 270 = north.
- Times in seconds. Meter values in percent of full.
- "2D-only" marks a concept that exists because of the top-down view; each has a 3D translation (see 2d-to-3d.md).

## Update rules (one writer: the migration scribe)

| When this changes | Update |
|---|---|
| Any tuned number (detection.json, scoring.json, distractions.json, configs, specs) | numbers.md and the matching systems/ file |
| A mechanic, rule or NPC behaviour | systems/ file, decisions.md if the owner ruled, 2d-to-3d.md if it changes the translation |
| A new event on the bus | systems/events-catalog.md |
| A level map or its sidecar | levels/ file for that level, asset-inventory.md counts |
| The mission bible or a new mission | levels/campaign-plan.md, asset-inventory.md planned section |
| A character file | characters.md, asset-inventory.md |
| Story, documents, chatter, campaign.json | story.md |
| Art style, tokens, icons, effects | art-direction.md, asset-inventory.md (VFX, UI art) |
| Sounds, music, mix | audio.md |
| Screens, HUD, prompts, settings, bindings | ux.md |
| An owner decision in DESIGN.md | decisions.md |
| A critic round lands | critic-history.md |
| A 3D question is answered or raised | open-questions-3d.md |
| Any of the above | the "Last synced" line here |

## Index

| File | What it holds |
|---|---|
| 00-vision.md | Pitch, pillars, tone, player fantasy, what must survive in 3D |
| numbers.md | Every tuned value with units and source |
| systems/detection.md | Sight meter, factors, stages, observers |
| systems/hearing.md | Noise sources, damping, surfaces, investigate levels |
| systems/npc-brain.md | NPC states, timers, memory, check-ins, civilians |
| systems/alarm-tiers.md | Calm, alert, lockdown, half steps, the alarm strip |
| systems/director.md | LLM director: triggers, brakes, shortlist, validator, orders |
| systems/movement-stances.md | Gaits, crouch, speeds, collision |
| systems/actions.md | Interact, peek, takedowns, drag, hide, throw, weapons |
| systems/lures-distractions.md | Throwables, devices, lights, abuse rules |
| systems/doors-locks-keys.md | Doors, locks, keycards, stuck doors |
| systems/power-lights.md | Lamps, switches, fuse boxes, breakers, light grid |
| systems/missions-objectives-stars.md | Objectives, exits, stars, contracts |
| systems/scoring-par.md | Score rows, penalties, par |
| systems/rewind.md | Rewind to the last calm moment, caught replay, assists, checkpoints |
| systems/difficulty.md | Easy, Normal, Hard |
| systems/events-catalog.md | Every bus event |
| systems/save-progress.md | Save data, settings, progress |
| systems/player-view.md | What the player sees (option B) |
| levels/prologue-carbon-copy.md | Prologue level |
| levels/c1-l1-open-plan.md | Chapter 1 level 1 |
| levels/c1-l2-dead-hours.md | Chapter 1 level 2 |
| levels/extras.md | Test and demo maps |
| levels/campaign-plan.md | All 17 missions planned |
| characters.md | Cast, roles, looks, behaviours |
| story.md | World, plot, documents, chatter, tone |
| art-direction.md | Look, palette, readability rules, effects with 3D equivalents |
| audio.md | Sounds, triggers, mix, spatial, music, barks |
| ux.md | Screens, HUD, prompts, settings, accessibility, bindings |
| 2d-to-3d.md | Translation map; easier, harder, impossible; first vs third person |
| asset-inventory.md | 3D asset budget: characters, animations, props, kits, VFX, UI, totals |
| decisions.md | Decisions that constrain 3D, with why |
| critic-history.md | Critic rounds, scores, lessons |
| open-questions-3d.md | Undecided 3D questions with trade-offs |

## Known source disagreements (as of the last sync)

Where sources disagree, migration/ follows the map and code, and says so in the file. Resolved since the previous sync: spot time (0.6 s minimum fill vs the 0.4 s reaction beat are two different things; DETECTION.md and the JSON agree) and body-drop noise (2 m, level 25 in both detection.json and the combat config).

Still open:
1. Reflex takedown cost: DESIGN.md "Integration round 3" says it costs only the ghost star; the code (npc escalation emits `alarm_nudge` on a reflex takedown), EVENTS.md and DESIGN.md "Gameplay round 3" say ghost star plus half an alarm step. migration/ follows the code.
2. Prologue soak: DESIGN.md "Levels round 3" says 67.5 / 7.5 / 0; the harbour-4b sidecar's `soak` block still holds 52.5 / 10 / 0 with a pre-fix note.
3. Prologue side door: the map and DESIGN.md say locked and cannot be forced; the harbour-4b sidecar's `notes`, `props` and `teaching` still say forcing it scrapes (5 tiles).
4. Dead Hours exits: the map night-locks the ops north door (21,2) and the hall's east door (24,8), but the c1-l2 sidecar's `escapeNote` names the east door as the way out, and the `about` text of route-quiet, route-clever, route-loud, escape-service and escape-east still leaves through one of those doors. The fuse-box lure row says `for: guard-pike` while its note says Marrow answers.
5. Pike's post after the log: the bible (section 4) says 20 s; the sidecar and DESIGN.md say 40 s.
6. Open Plan's late-evening move: the bible still lists it as open question OQ-11; DESIGN.md "Mission plan round 3" and the c1-l1 sidecar treat it as decided and built.
7. Soak bands: Open Plan's bible band (90-100 / 70-90 / reckless under 30) vs the sidecar band (ghost and normal 80-100, reckless exempt) and a 100% reckless soak; Dead Hours' bible band 60-75 / 25-40 / under 10 vs the sidecar test band 50-85 / 15-50 / 0-10 (10 seeds, one seed of slack). Dead Hours' ghost win (90 s) is under the bible's ramp target (about 112 s).
8. content/design/DETECTION.md is stale in two places: its motion row still lists sneak 12, walk 31, run 51 units per tick (detection.json: 30, 36 with x1.15, 44), and its "Full is latched" rule says a guard loses track after 5 s (detection.json: 1 s).
9. Decided in round 3 but not found in code at this sync: opportunity notes pinning their device, per-level badges, and the leads list on the Tab card.
