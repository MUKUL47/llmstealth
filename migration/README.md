# Migration record: Ghost Ledger, 2D to 3D

This folder is a complete, engine-agnostic record of the game so a 3D team (first or third person, not decided) can plan, budget and rebuild it without reading the 2D code. It describes behaviour, numbers, content and assets, not code. Every section names the source file it came from.

Last synced: 2026-12-17, during critic round 3 (round 3 findings not yet in).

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
| systems/alarm-tiers.md | Calm, alert, lockdown |
| systems/director.md | LLM director: triggers, brakes, shortlist, validator, orders |
| systems/movement-stances.md | Gaits, crouch, speeds, collision |
| systems/actions.md | Interact, peek, takedowns, drag, hide, throw, weapons |
| systems/lures-distractions.md | Throwables, devices, lights, abuse rules |
| systems/doors-locks-keys.md | Doors, locks, keycards, stuck doors |
| systems/power-lights.md | Lamps, switches, fuse boxes, breakers, light grid |
| systems/missions-objectives-stars.md | Objectives, exits, stars, contracts |
| systems/scoring-par.md | Score rows, penalties, par |
| systems/rewind.md | 10 s rewind by replay |
| systems/difficulty.md | Easy, Normal, Hard |
| systems/events-catalog.md | Every bus event |
| systems/save-progress.md | Save data, settings, progress |
| systems/player-view.md | What the player sees (option B) |
| levels/prologue-carbon-copy.md | Prologue level |
| levels/c1-l1-open-plan.md | Chapter 1 level 1 |
| levels/c1-l2-dead-hours.md | Chapter 1 level 2 |
| levels/extras.md | Test and demo maps |
| levels/campaign-plan.md | All 16 missions planned |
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
