# Migration record: Ghost Ledger, 2D to 3D

This folder is a complete, engine-agnostic record of the game so a 3D team can plan, budget and rebuild it without reading the 2D code. It describes behaviour, numbers, content and assets, not code. Every section names the source file it came from.

Since 2026-12-17 2D is retired: the target is 3D isometric in the browser (Three.js, fixed camera) on the unchanged sim and bus, with the asset forge (`forge/`) as the art pipeline (2d-to-3d.md "Direction now"). First and third person remain recorded as options for a later rebuild.

Last synced: 2026-12-17, after the 2D retirement, the forge merge and forge round 4 (DESIGN.md through "Walk mode feedback"; forge/DECISIONS.md round 4; team/research/iso-occlusion.md). Before that: after the Records Vault (c1-l3) build and the cleanup round (DESIGN.md through "Records Vault level"; the facility clock E1; leads, map pins and per-level badges; the zero-budget rule; team/research/asset-packs.md and open-3d-tools.md; the isometric look comparison in hub/looks/dh-iso-*.png; EVENTS.md with 82 events; maps and sidecars as of the c1-l3 close).

## Conventions

- 1 tile = 1 m = 256 engine units. 1 tick = 0.05 s (20 ticks a second). Speeds in m/s (units per tick x 0.078).
- Coordinates: metres from the map's north-west corner, x east, y south. Facing 0 deg = east, 90 = south, 180 = west, 270 = north.
- Times in seconds. Meter values in percent of full.
- "2D-only" marks a concept that exists because of the top-down view; each has a 3D translation (see 2d-to-3d.md).

## Update rules (one writer: the migration scribe)

| When this changes | Update |
|---|---|
| A level's facility clock block | systems/facility-clock.md, the level file, numbers.md |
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
| systems/missions-objectives-stars.md | Objectives, exits, stars, run facts, badges, leads |
| systems/facility-clock.md | The facility clock (E1): timed and triggered steps, route sets, HUD card |
| systems/scoring-par.md | Score rows, penalties, par |
| systems/rewind.md | Rewind to the last calm moment, caught replay, assists, checkpoints |
| systems/difficulty.md | Easy, Normal, Hard |
| systems/events-catalog.md | Every bus event |
| systems/save-progress.md | Save data, settings, progress |
| systems/player-view.md | What the player sees (option B) |
| levels/prologue-carbon-copy.md | Prologue level |
| levels/c1-l1-open-plan.md | Chapter 1 level 1 |
| levels/c1-l2-dead-hours.md | Chapter 1 level 2 |
| levels/c1-l3-records-vault.md | Chapter 1 level 3: layout, clock timeline, routes, soak, par |
| levels/extras.md | Test and demo maps |
| levels/campaign-plan.md | All 17 missions planned |
| characters.md | Cast, roles, looks, behaviours |
| story.md | World, plot, documents, chatter, tone |
| art-direction.md | Look, palette, readability rules, effects with 3D equivalents |
| audio.md | Sounds, triggers, mix, spatial, music, barks |
| ux.md | Screens, HUD, prompts, settings, accessibility, bindings |
| 2d-to-3d.md | Direction (3D iso, forge art); iso camera and occlusion rules; walk-mode camera spike; performance budget; translation map; first vs third person; isometric option and cost tiers; free-only 3D pipeline |
| asset-inventory.md | 3D asset budget: what the forge has built, characters, animations (simple scope), props, kits, VFX, UI, totals |
| decisions.md | Decisions that constrain 3D, with why |
| critic-history.md | Critic rounds, scores, lessons |
| open-questions-3d.md | Undecided 3D questions with trade-offs |

## Known source disagreements (as of the last sync)

Where sources disagree, migration/ follows the map and code, and says so in the file.

Resolved since the previous sync: reflex takedown cost (DESIGN.md now agrees with the code: ghost star plus half an alarm step); the prologue soak (sidecar 67.5 / 7.5 / 0); the prologue side door (the sidecar no longer says it can be forced); Dead Hours exits and route texts (the sidecar now leaves through the tape library, and the fuse-box row explains that Marrow answers); Pike's post (the bible says 40 s); Open Plan's late evening (OQ-11 closed in the bible); the soak bands (the bible now separates the 40-seed aim from the 10-seed test band, and c1-l1 is exempt); DETECTION.md (now matches detection.json); leads, map pins and per-level badges (now in code).

Still open:
1. DESIGN.md "Cleanup" says c1-l2 route-loud still enters through the night-locked east door; the c1-l2 sidecar now routes it through the tape library. migration/ follows the sidecar.
2. The prologue's shipped map (harbour-4b) has no opportunity note with a lead; note-kettle's lead belongs to harbour-4, and story was asked for a lead on note-side-door.
3. c1-l3 soak: reckless 10% is over the bible aim (under 8%); the sidecar's ghost test band is 50-90 against the spec's 50-85.
4. c1-l3 build spec vs the built level: the spec's loud route knocks out Sable in his cage, the proven route takes Teague from the nook; the spec has Sable sign 15 s and leave 04:00:45, the sidecar posts him 10 s at the door then 13 s inside; the spec expected par 380-430 capped at 400, the soak gave 370. migration/ follows the sidecar.
5. c1-l3 not built though the spec relies on them: Lowell's slow torch walk to the breaker (about 30 s), Teague's coin habit, Sable's suspicion after an early open, and the breaker's own look (a note stand-in).
6. c1-l3 story: the run facts openedEarly and missedVan exist, but the level file has no "early" or "gate" debrief yet.
7. The isometric cost tiers and the fixed-camera recommendation come from the research files and the hub comparison, not an owner ruling; the owner's 2026-12-15 verdict (isometric more confusing) predates the cut-away mocks.
