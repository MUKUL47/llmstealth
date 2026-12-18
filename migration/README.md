# Migration record: Ghost Ledger, 2D to 3D

This folder is a complete, engine-agnostic record of the game so a 3D team can plan, budget and rebuild it without reading the 2D code. It describes behaviour, numbers, content and assets, not code. Every section names the source file it came from.

Since 2026-12-17 2D is retired: the target is 3D isometric in the browser (Three.js, fixed camera) on the unchanged sim and bus, with the asset forge (`forge/`) as the art pipeline (2d-to-3d.md "Direction now"). First and third person remain recorded as options for a later rebuild.

Last synced: 2026-12-18, after loop 2 (minus fixer D, still running) and the main agent's contradiction rulings (DESIGN.md "Migration contradictions settled by the main agent" through the owner's c1-l3 map-pass decision: loop 2 forge art fix, loop 2 sim fix, loop 2 fixer C; forge/DECISIONS.md loop 2 art fixes; forge/critique/loop2-art-fixes.md; team/handoff/speed-set-b-retune.md §10, loop2-fixC.md; code npc/src/spec.ts, detection.json, controls-table.ts, iso/route-danger.ts, iso/click-path.ts, iso/follow-camera.ts, iso/noise-ring.ts, iso/anim-chars.ts, facing-rule.ts, bark-gate.ts; palette llm-stealth.json, map-mapping.json decals). Before that: 2026-12-18, after speed set B applied and retuned, 3D critic rounds 1-2, 3D fix rounds 1-4, the look direction, the 780M perf probe and loop 1 (DESIGN.md "Speed set B chosen" through "Loop 1 fixer B": scale diagnosis, the bold moves, the owner's 3D verdict and loop format, the clock hold rule and the c1-l3 loud route, the ghost-time rule; forge/DECISIONS.md scale fix, lamp occlusion and character merge, lamp range, loop 1 art fixes, lamp stubs; team/handoff/speed-set-b-retune.md §1-§9, 3d-fix1-4.md, 3d-look.md, 3d-perf.md, loop1-fixA.md, loop1-fixB.md; forge/critique/loop1-art-fixes.md; the c1-l3, c1-l2, c1-l1 and harbour-4b sidecars; code facing-rule.ts, iso/quality.ts, iso/look.ts, iso/overlay-rules.ts, iso/follow-camera.ts, schema clock.ts). Before that: 2026-12-18, after 3D steps 1-4 and speed set B chosen (DESIGN.md through "Owner's first 3D play"). Before that: 2026-12-17, after the 2D retirement, the forge merge and forge round 4.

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
| The 3D view, its camera, controls or animation driver | 2d-to-3d.md "Built in the game", systems/animation-driver.md, ux.md bindings |
| Screens, HUD, prompts, settings, bindings | ux.md |
| An owner decision in DESIGN.md | decisions.md |
| A critic round lands | critic-history.md |
| A 3D question is answered or raised | open-questions-3d.md |
| Any of the above | the "Last synced" line here |

## Index

| File | What it holds |
|---|---|
| 00-vision.md | Pitch, pillars, tone, player fantasy, what must survive in 3D |
| numbers.md | Every tuned value with units and source, including the 3D view's numbers (loop 2: click routes, camera settle, tap turn, bark gate), the chase escape window and the set B soak |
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
| systems/difficulty.md | Easy, Normal, Hard; soak bands; the chapter 2-5 curve (forced openings, opener catalogue, measures) |
| systems/events-catalog.md | Every bus event |
| systems/save-progress.md | Save data, settings, progress |
| systems/player-view.md | What the player sees (option B) |
| systems/animation-driver.md | 3D: how sim state picks clips (gaits, stops, turns, facing, one-shots) |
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
| 2d-to-3d.md | Direction (3D iso, forge art, the owner's verdict and critic loop); iso camera and occlusion rules; walk-mode camera spike; built 3D steps 1-4; built fix rounds and loop 1 (scale, facing and turns, click-to-move, camera, spotted beat, two-value night, blueprint, cones, overlay priority, outlines, lamp stubs, three.js-only notes); built loop 2 (escapable chase, danger-weighted click routes and fallback, noise ring, camera settle, tap turn, one binding table, bark gate, HUD rules, forge art); performance budget and 780M measurements; translation map; first vs third person; isometric option and cost tiers; free-only 3D pipeline |
| asset-inventory.md | 3D asset budget: what the forge has built, characters, animations (simple scope), props, kits, VFX, UI, totals |
| decisions.md | Decisions that constrain 3D, with why |
| critic-history.md | Critic rounds, scores, lessons |
| open-questions-3d.md | Undecided 3D questions with trade-offs |

## Known source disagreements (as of the last sync)

Where sources disagree, migration/ follows the map, the sidecar and the code, and says so in the file. None of these is resolved by migration/.

Resolved since the previous sync (main agent on the owner's delegation, DESIGN.md "Migration contradictions settled by the main agent", 2026-12-18): #11, #13, #14, #17, #18, #20 below, each marked RESOLVED with the ruling. Earlier resolutions: speed set B retune; world scale (1 m per tile); crouch toggle by default; c1-l3 reckless.

Still open from earlier syncs:
1. DESIGN.md "Cleanup" says c1-l2 route-loud still enters through the night-locked east door; the c1-l2 sidecar routes it through the tape library. migration/ follows the sidecar.
2. The prologue's shipped map (harbour-4b) has no opportunity note with a lead; note-kettle's lead belongs to harbour-4.
3. c1-l3 test band: the sidecar's ghost band is 50-90 against the build spec's 50-85.
4. c1-l3 build spec vs the built level: the spec's loud route knocks out Sable in his cage (built: Teague at the vending corner, Lowell at the vault); the spec has Sable sign 15 s and leave 04:00:45 (built: 10 s from 04:00:08 at one of 3 spots); the spec expected par 380-430 capped at 400 (built: 340 s).
5. c1-l3 not built though the spec relies on them: Lowell's slow torch walk to the breaker, Teague's coin habit, Sable's suspicion after an early open, the breaker's own look.
6. c1-l3 story: the run facts openedEarly and missedVan exist, but no "early" or "gate" debrief yet.
7. The isometric cost tiers and the fixed-camera choice come from research and the hub comparison; the owner's 2026-12-15 verdict (isometric more confusing) predates the cut-away mocks.
8. Turn clips: the forge contract steps from 45 deg; the game's animation driver keeps 90 deg (`turnClipMinDeg`).
9. Route ghost: the research and DESIGN.md describe a copied sim state; the built game replays a spare run from the command log (no sim snapshot yet).
10. Openers: CAMPAIGN-BIBLE 3a.3b names `chair.office.hi` for the turned chair; the forge added the turned state to the office and basic chairs.

From the previous sync (#11-20):
11. **RESOLVED 2026-12-18.** Graphics tier "medium": `3d-perf.md` made it the default; loop 1 called it a placebo. Ruling: no medium tier; the tiers are low (dpr 1) and native (default) as `quality.ts` ships. Fixer B's numbers stand (old medium 9.39 ms vs native 10.65 ms), but the critics ruled it the cause of the blur, so the saving is not worth it. The 3D perf entry's "medium default" is superseded.
12. **Open.** c1-l2 par: the sidecar sets 125 s from the **lever** median (103.8 s x 1.2); the par rule (systems/scoring-par.md) is the **ghost** median x 1.2, which gives about 131 s from its 109.45 s ghost median. The retune handoff's table lists both 109 s and 125 s without comment.
13. **RESOLVED 2026-12-18.** c1-l3 sidecar `bandNote` quoted the 2026-12-17 soak; it now quotes the set B soak (75 / 22.5 / 2.5). (The loop 2 sim fix then re-soaked it to 75 / 25 / 5.)
14. **RESOLVED 2026-12-18.** Ghost-time rule: the chain runs between non-breather missions only; breathers are skipped, not counted as a link. Built: a `breather` field in the sidecar (c1-l1 has it), the test changed to match, c1-l1 re-soaked at set B (ghost median 42.65 s, par 55 s). Chain: c1-l2 109 s -> c1-l3 280 s.
15. **Open (owner).** Prologue: campaign bible 3c says neither lesson (peek, light switch) can be skipped; the set B soak shows the normal bot skipping the peek (65-72.5% wins). The band marks normal "n/a: owner keeper".
16. **Open.** c1-l3 lamp count: `loop1-art-fixes.md` counts 12 lamp pools, `forge/DECISIONS.md` light-merge says c1-l3 uses 15 lamps in 4 mask channels, and levels/c1-l3-records-vault.md (from the map) says 13 lamps. Main agent: check against the map.
17. **RESOLVED 2026-12-18.** Night dark value: "one flat blue" was superseded by the owner's own screenshot feedback ("why blueish"): one slate hue with shading inside it, as built.
18. **RESOLVED 2026-12-18.** Player walk clip rate is about 1.0 (forge scale fix, clips re-authored); the set B 0.86 figure is superseded.
19. **Open (minor).** Clock "guard steps": DESIGN.md says door, device, spawn or light steps may not hold; the schema's allowed list also includes `cue` (audio) and `raise_tier` (alarm), which are neither guard nor machine steps by that wording.
20. **RESOLVED 2026-12-18.** The stale `demo.ts` comment (vault shut while the count is short) is fixed.

New this sync:
21. Captions default: the 3D client turns sound captions off once per browser on first boot (loop 2 fixer C); the packages' shell default (`soundCaptions: true`) and the accessibility rule recorded in ux.md ("captions on by default", from `packs/ui` and `team/qa/ACCESSIBILITY.md` XAG 104) still say on. Fixer C left the package default to the sim or shell owner. migration/ records the client behaviour and keeps both.
22. Noise ring on carpet: `loop2-fixC.md` reports the walk ring at 0.94 tiles on carpet; the loop 2 sim fix (same round) floors the walk reach at 1.25 tiles on every floor, and the ring reads the event's final reach, so it now shows 1.25 on carpet (`speed-set-b-retune.md` §10.2). Fixer C's figure was measured before S2 landed. migration/ follows the code (1.25).
23. Bark gate wording: DESIGN.md and `loop2-fixC.md` say "one bark per stage change per guard, 3 s apart"; `bark-gate.ts` gates by class (calm / wary / alert), not by stage, and lets a bark through inside 3 s when it escalates to a higher class. migration/ (audio.md) follows the code.
24. Tap-turn thresholds: DESIGN.md says "a 130 ms tap turns in place" and "turns of 75 deg or more snap"; the code adds a third and fourth number: the tap hold applies only to turns of 60 deg or more (`TAP_TURN_MIN_DEG`), and the player's turn clip plays only from 80 deg (`turnClipMinDeg`, was 90; the forge contract still steps from 45, see #8). Not wrong, but three different thresholds for one gesture; migration/ records all of them.
