# LLM Stealth: design so far

Started 2026-12-14. An original top-down / isometric stealth game where an LLM "director" makes guards and other NPCs react in unscripted ways. Not a clone of any existing game.

## Product vision (user, 2026-12-15)

A free online web game, built layer by layer from the prototype:
- Sandbox: play freely with the systems.
- Levels and tutorials.
- Accounts: create a map in an editor, save it, publish it; others play it.
- Leaderboard per map: rating proportional to how much of the map a player completes within a time window.
Still prototyping; this is the direction, not a commitment to build order.

Map editor and play style (user, 2026-12-15):
- Creators place items, NPCs and guards on a map, pick from a variety of objectives, and can stack floors.
- Isometric, click-to-move play (tactics-game feel: click a spot, the character goes there), but real-time and more dynamic. Genre inspiration only; nothing copied from any existing game.
- No dead levels: a creator must complete their own level before it can be submitted to the sandbox. Because the sim is deterministic per seed, the winning run can be stored as inputs + seed and replayed on the server to verify it; the reachability validator and the planner bot can add automatic checks.


## Real build: decisions (user, 2026-12-15)

- **View:** top-down, flat floor-plan style (mockup 01 "flat"). It is clearest and scales; the map is data, so a 3D renderer can be added later without changing the game.
- **Architecture:** ECS core. Everything modular and layered: the core knows nothing about guns, tables or guards. Entity types are sandbox assets: data definitions you pick and place on the map, not code in the core. Gameplay verbs implement one Action interface; assets, actions, systems and renderers plug in as modules.
- **Rendering:** three.js allowed; must stay swappable (2D top-down now, 3D later).
- **First entity set:** what the prototype has (player, guards, doors, keycard, light switches, fuse box, cabinets, bodies, uniform, document, exit) plus telephone, radio, gun, table, CCTV camera, civilian and captain. Gossip later.
- **Look:** no raw dots; real top-down art for characters and objects. Placement and art of objects in the flat style still to be improved.
- **Process:** system design diagram and implementation plan first, shown to the user, before code.

- **Design written (2026-12-15):** `docs/ARCHITECTURE.md` (layers, boundary rules, interfaces, example assets) and `docs/PLAN.md` (23 steps, one feature each; director returns at steps 21-22). Visual page: https://claude.ai/artifact/34kqka3odPC5XA9vj7Y2pK (source `docs/design.html`). Open user calls: Canvas2D first vs three.js first; own ECS vs bitECS; folder name (`game/`); floor field from day one.
- **Steam vs free browser (user, 2026-12-15, open):** considering a paid Steam release instead of free/open source, guessing 3-4 months. The core stays pure TypeScript, so both stay possible.

- **LLM is always local (user, 2026-12-15):** no cloud LLM at runtime, ever. Much later: generate about 100K-500K labelled situations from the sim to train the game's own local model; the distilled client-side net is the path. Not now.
- **Language:** full TypeScript.

- **Decisions taken (user, 2026-12-15):** Canvas2D renderer first (three.js second at step 20), own small ECS, folder `game/`, `floor` field in data from day one (always 0 for now). Step 0 started.

- **Step 0 done (2026-12-15):** `game/` pnpm workspace, `packages/core` (ECS, scheduler, RNG streams, bus, commands, registry, state hash) and `packages/headless`; 11 tests green; seed 1 hash `85702291960afb58` stable, seed 2 differs. Deferred to later steps: plugin manager (step 2), `floor` field (with the first transform component), `System.after` ordering.

- **Step 1 done (2026-12-15):** flat floor-plan renderer (`render-canvas2d`, cached static layer), map schema + validator (12 px tiles, 80x50 grid, walls as tile runs), `transform` with `floor` in `gameplay-base`, shared types in new `render-api`, Vite app on 127.0.0.1:8830 (`pnpm dev` in `game/`). 27 tests green; sim hash unchanged.

- **Art direction (user, 2026-12-16):** style A "flat plan symbols" (strict top-down, one outline weight, uniform soft shadow, quiet furniture, colour only for people, cones and interactables) with the original shoulders-and-head characters, plus a neon hint: subtle role-coloured glow on characters, cones and usable objects only. Rejected: mixed Kenney baked furniture + sprites (mixed camera, style, scale), all-3D tilted camera, token/chunky/capsule characters. Tests in `showcase/styles/`, `showcase/chars/`, `showcase/neon/`.

## Version 1 brief (user answers, 2026-12-16)

- **No LLM in v1.** Classic rules-based NPCs; the director comes after v1.
- **Roadmap:** the whole game, start to finish, step by step, in chapters; each chapter is a lesson (build it, then a game chapter that teaches it).
- **Setting/tone:** a mix: modern corporate heist, near-future facility, light spy story between chapters; abstract puzzle levels allowed.
- **Violence:** everything allowed (non-lethal and lethal); scoring rewards ghost and non-lethal play.
- **Objectives:** steal and escape, reach and escape, target/VIP, rescue/sabotage.
- **Controls:** keyboard WASD (+ mouse) and gamepad. Click-to-move and touch not in v1.
- **Failure:** restart the level, for now.
- **Progression:** star ratings per level, gadgets unlock per chapter, loadout choice before a level. (User also ticked "no progression": read as sandbox/editor maps have everything available.)
- **V1 scope:** campaign + local map editor. Online sharing, accounts, leaderboards after v1.
- **Length:** 5 chapters x 3 levels (about 1-2 hours).
- **Visibility:** see everything (full map and cones visible), puzzle style.
- **Map features:** multiple floors, vents and shortcuts, cameras and alarms, crowds.
- **Audio:** sound effects and music (alert-reactive). No voice, no story text required.
- **Release:** free in the browser.
- **NPCs:** guard, captain, civilian, VIP target, camera operator, dogs or drones.
- **Gadgets:** basic (throw noise, lockpick, knockout, carry body), ranged non-lethal (sleep dart, taser, smoke), tech (EMP, door camera, noise maker, radio jammer), weapons (silenced pistol, loud gun, melee).
- **Difficulty:** easy / normal / hard modes; progress saved locally.
- **Look:** dark neon floor plan (mockup 03 mood) with circle characters and soft glows (user, 2026-12-16; replaces the shoulders-and-head figures).

## The idea

Classic stealth AI is a rubber band: trigger, investigate, return, reset. Here the world stays changed. Player actions create side effects (events); a filter passes the ones that matter to an LLM director; the director orders specific NPCs; their actions create new events; chain reactions follow. Unpredictable but readable, never random and never a dead end.

Mission types: reach a point, kill a target, rescue someone, escape. Later: several players in one shared world.

## Working method

Build in layers, like image layers. Each layer sits on the one below and can be switched off, changed and switched back on. Play each layer, cut what doesn't work, then build the next.

The one base rule: **everything is an event.** Player actions and NPC perceptions are events on one bus. Later layers only listen and emit; they never reach into another layer.

## Roadmap agreed 2026-12-14

The system is fragile because of chain reactions, so the order is: one fixed level, a frozen small event set, brakes and automated tests, and only then the LLM, one event at a time.

1. **Freeze the playground.** The current map is the one static test level: fixed rooms, doors, objects, routes and guard pairs. No new level until the LLM works here.
2. **Freeze the event set at about 15** that layer 0 + layer 1 already emit (noise, heard, sight, spot, body_found, call, door_opened, door_locked, lights_off, power_out, body_hidden, cabinet_searched, guard_missing, disguise_suspected, disguise_blown). Add no new event types until step 5.
3. **Brakes** (see Chain-reaction brakes): cause id + hop count on every event, one reaction per cause, decay, cooldowns, caps, final states.
4. **Seeded soak tests** with a bot player and invariants, plus a few fixed replay scenarios as regression tests. Fix until clean with no LLM.
5. **LLM, one event at a time.** Event filter + director + validator + fallback for one event first (body_found), measured (calls, latency, validator rejects). Then add the next event to the director's list, rerun the soak tests, repeat. Chains through the director grow one link at a time.
6. Only then: more event types, more levels, personality, memory.

## Test mission (agreed 2026-12-14)

Objective on the static playground: **steal the document from the Vault and escape through the Lounge exit.** Main way in: keycard from the Office for the locked Vault door; alternative via the Workshop-to-Vault door. Win: reach the exit with the document. Lose: caught. Run stats (time, times spotted, take-downs, bodies found) compare runs. Chosen because it uses every built feature, adds no new reaction events (event set stays frozen), and the escape leg is where chain reactions bite. Alongside it, a graphics pass (floors, darkness, room labels, distinct object icons, guard state markers, legend), flat floor-plan style, all drawn in code. Speech bubbles not approved yet.

Built 2026-12-14 in `prototype/layer1.html` ("Mission" checkbox). Document in the Vault; exit is a green floor zone in the Lounge bottom wall (wall not cut, so layer 0 stays identical). Win freezes the game with stats; caught stays the only lose state. Only new events: `objective_taken`, `mission_won`. Gaps: you reach the exit zone rather than walk out; legend "?"/"!" small; guard labels can overlap a wall switch.

## Layer 2 director, first cut (agreed 2026-12-14)

LLM director for one event only (`body_found`), in `prototype/layer2.html` plus a local Node server in `director/` (the API key never goes in the page). The game writes the history from bus events; code builds a 3 to 4 option shortlist; the LLM only picks one (structured output: pick, radio line, reason); the validator dry-runs it; fail twice, timeout or server down means the hard-coded default. Minimal brakes for this event only: one call per body, about 20 s cooldown, one call in flight. Mock mode for free testing. Model: **`claude-haiku-5-5`**, the cheapest, chosen by the user because the context is tiny; it is one env var (`DIRECTOR_MODEL`) to compare others later. This runs ahead of the full brakes and soak tests, which still come before more events go to the director.

Built 2026-12-14. Files: `prototype/layer2.html` (checkbox "Layer 2 (director)", Director panel), `director/` (`server.mjs` on 127.0.0.1, `lib.mjs`, `test.mjs`). Run: `npm run mock` (free) or `npm start` (real, needs `ANTHROPIC_API_KEY` or `ant auth login`). Traits as fixed words: G1 careful, by-the-book; G2 jumpy, loud; G3 lazy, curious; G4 veteran, calm. Shortlist: restore lights/power, one guard searches the next room, lock nearest door + post a guard, two guards sweep; "everyone holds and radios" always last. Player position is never sent. A director lock uses a guard-only key. Tested only against the mock; the real API path and prompt caching are unmeasured. Gaps: posted guard stays posted all mission; sweep pair can include the finder.

Backend (2026-12-14): `npm start` now uses the user's logged-in Claude Code (one long-lived `claude -p` process, Haiku, no tools, recycled every 20 turns) so no API key is needed; `npm run start:api` keeps the SDK path. Measured warm calls 1.35 to 2.5 s, clean JSON 8/8. Finding: in both real game runs the director picked "everyone holds" because base rules had already put every guard on alert, which removes most options. The shortlist needs options that make sense for alert guards.

Layer 2, second build (2026-12-14): director orders stick (driven by layer 2 through `hook.drive`; post 60 s, hold 30 s, sweep/search until the room is covered, restore until fixed, 90 s cap; only seeing the player or a new body interrupts, then the order resumes). Once any body is known, guards end in a lasting `wary` state (magenta, 1.5x suspicion, no route pauses) instead of calm. "Known" is a property of the body, so one body gives one alarm. Five director triggers: body found, guard missing, power out (fuse box), door left open, disguise suspected; one call per cause, shared 15 s cooldown, one in flight, skipped ones logged. New options: post at exit, post at document, pair sweep toward the Vault, check cabinets in a room; positional options come first when 2+ guards are alert. "Director decisions" list in the panel. Real Haiku (4 calls, 2.5 to 3.6 s): body found -> pair sweep; power cut -> restore; door left open -> single search; disguise suspected -> hold.

Next (agreed 2026-12-14): distill the director into a tiny client-side model. Bot plays headless and logs situations; rule labels first to prove the pipeline; then 2,000 Haiku labels (effort medium, 25 per batch, through the CLI) plus a 100-situation single-vs-batch check; small net trained on CPU; agreement measured on held-out data and on hand-made scenarios; "tiny model" option in the game.

Distillation result (2026-12-14, `distill/`): bot made 4,822 situations from 1,331 headless games in 68 s; 2,486 kept (2,000 train, 486 held out). Rule labels: tiny net 98% (pipeline sound). Haiku labels (medium, 25 per call, 208 CLI calls, about $0.48 at list price): batching costs nothing (82% batch vs single, same as Haiku's own 81% run-to-run agreement). Tiny net (48 inputs, 32 hidden, 1,601 params, 9.9 KB, ~10 µs/decision) agrees with Haiku 74.7% on held-out data (500 lines 70.8%, 2,000 lines 74.5%); baselines: first option 47%, rule labeler 47%, always hold 9%. Hand-made scenarios: tiny 9/15, Haiku 14/15; the tiny net fails on combinations the bot rarely makes. Playable in the game via "Answers from: tiny model", no server. Limit is label noise and data coverage, not model size.

Difficulty tune (layer 1 and 2, only with Layer 1 on): vision x1.1, suspicion x1.2, G2 pauses 4 s at the Vault door D5 each lap. A scripted win still works (take G2 down during the pause).

## Planner playtest (2026-12-14, `playtest/`)

Bot with full knowledge and time-aware A* (avoids predicted cones) played 8 strategies x 5 seeds on layer 1 and on layer 2 with the tiny model, plus 1 seed each with real Haiku (about 5 calls). The game has no randomness, so seeds only shift start timing.
- Win rate layer 1 vs layer 2 tiny: ghost 100/100, back door 80/20, distraction 80/80, take-downs 60/20, hidden bodies 20/80, lights 20/40, disguise 100/80, reckless 0/0. Haiku seed 1: 7 of 8 won (reckless caught).
- The director changed the outcome in 12 of 40 tiny-model runs (both directions): a post at the exit caught a back-door player; a post at the document pulled a patrol away and let a hidden-bodies player escape. 15 runs had no decision.
- No stuck guards, softlocks or unreachable exits; at most 3 decisions per run.
- All 4 suspected bugs confirmed: (a) guard_missing fires for a body already known (check only looks at the partner's own knowledge); (b) the shared cooldown drops power_out, body_found and disguise_suspected for good (cause id stays used); (c) post ends at exactly 60 s and hold at exactly 30 s; (d) history keeps resolved lines (door closed again, power restored).
- The ghost route is solved 100% with or without the director: the mission is too easy for a careful player.

## Bug fixes + seeded randomness (2026-12-14)

All 4 playtest bugs fixed: (a) no guard_missing once anyone knows the body (layer 1 and 2); (b) a pending queue of max 3 triggers ordered body_found > disguise_suspected > power_out > guard_missing > door_open, sent after the cooldown if still relevant, else dropped with a reason; (c) posts 45 to 80 s, holds 20 to 40 s, +15 s per new trigger, 90 s cap; (d) resolved history lines dropped from the snapshot. Seeded RNG (mulberry32, `?seed=N`, Reset keeps the seed, only with Layer 1 on): guard pauses +-30%, guard speed +-8%, G2 Vault-door pause 3 to 5 s, order lengths. Determinism verified (same seed replays exactly; Layer 1 off unaffected).

Playtest v2 (`playtest/results/v2*.jsonl`): win rates dropped (ghost 80% on layer 1, 60% with the tiny director) because patrols now vary; the old fixed patrols overstated how easy the mission is. The director still flips the outcome in 10 of 40 tiny-model runs, both ways (posts at the document or exit hurt the player; restores and pulled patrols help). Skipped triggers fell from 6 to 1. The tiny model's inputs are unchanged (still counts resolved history), so no retrain; it now also sees late queued triggers it was never trained on.

## 3D version (2026-12-14, `prototype/game3d/`)

Run `cd prototype/game3d && node serve.mjs`, open http://127.0.0.1:8812/. Same sim as `layer2.html` (logic copied unchanged; only drawing and input mapping replaced), three.js r187, orthographic camera at exactly 45 degrees so screen WASD maps to the sim's 8 key directions, click raycast to the floor for throws. Assets: Quaternius Modular SciFi MegaKit, Universal Base Characters, Universal Animation Library (all CC0; skeletons match by bone name, no retargeting). The view only reads sim state, so determinism holds across renderers (9 scripted runs and a 3600-tick trajectory identical to the 2D page). Gaps: base characters are in underwear, so suits are a one-colour shader repaint; bald heads; no sofa/desk in the kit (stretched chests); Lounge floor pale; markers small at default zoom; only tested in headless SwiftShader, not on a real GPU.

## First-person test (2026-12-14, `prototype/game3d-fpv/`)

Run `cd prototype/game3d-fpv && node serve.mjs`, open http://127.0.0.1:8813/game3d-fpv/. Same sim; view and input only (about 200 lines). Head-height camera, pointer-lock mouse look, WASD relative to view snapped to the sim's 8 directions with error carry-over, crosshair interaction by raycast, throw at the crosshair floor point, exposure meter, guard markers hidden behind walls, edge arrows, minimap on M. Off: 8-direction movement dithers off-axis (true analog needs a sim change), dark rooms only dimmed, plain ceiling plane, guards small at distance, pointer lock untested headless.

## Look tests (2026-12-14)

- Art direction mockups (2026-12-15): nine top-down styles of the same moment, drawn in code (generator `artifact/designs/gen.html`, notes `artifact/designs/notes.json`): flat, blueprint, noir neon, paper sketch, pixel, three-quarter, isometric 2D, monochrome ink, tactical HUD. Published as the "Designs" tab of the private artifact https://claude.ai/artifact/PzP6cqGexocvHmarrtkwv2 (page source: `artifact/index.html`, which is layer 0 plus the tab). Strongest by the agent's eye: noir neon, blueprint, paper sketch, monochrome ink, tactical HUD; isometric 2D weakest without cut-away walls.
- First-person mockups (2026-12-15): eight looks from the player's eyes (`artifact/designs-fpv/`, generator `gen.html`), added under the Designs tab. Read best: tactical HUD (labels), paper sketch, monochrome ink, noir neon; pixel weakest. In plain first person nothing behind or beside you is visible; only labels or a minimap show where a guard looks.
- User verdict (2026-12-15): isometric is more confusing than top-down; top-down is clearest but feels like cheating because you see everything. Direction under discussion: keep top-down, take away information instead (player line of sight hides rooms and guards, remembered layout, sound ripples for unseen guards, close camera, fewer hints on harder difficulty).

- `prototype/style-kenney.html`: current map with the Kenney top-down shooter sprites (CC0). Verdict: meh (orange on orange, no thin walls, tiny objects).
- `prototype/style-3d/` (run `node serve.mjs`, port 8810): three.js, orthographic isometric-like camera, Quaternius Modular SciFi MegaKit + Kenney Furniture Kit (both CC0), cut-away walls, shadows, a lamp-lit dark Vault, capsule placeholders for characters. Waiting on Quaternius Universal Base Characters + Universal Animation Library for animated people. Rendering only; no game logic.

## Layers

| # | Layer | Status |
|---|---|---|
| 0 | Map, player, 4 guards, vision and hearing, event bus, classic states (calm, suspicious, investigating, alert, returning) | prototype done: `prototype/index.html` |
| 1 | Objects and more side effects, one feature at a time. Doors first; lights, bodies, missing people, disguises later | first cut done: `prototype/layer1.html` (doors, lock+keycard, lights, bodies+cabinets, missing guard, disguise) |
| 2 | Event filter + LLM director giving orders from a small action list, through the validator | |
| 3 | Chain reactions with limits, pacing meter | |
| 4 | Per-NPC memory | |
| 5 | Multiplayer (server-authoritative) | |

## Base layer prototype (layer 0)

- File: `prototype/index.html`, single file, no libraries. Published as a private artifact: https://claude.ai/artifact/PzP6cqGexocvHmarrtkwv2 (the original copy also sits in `../stealth-proto/`).
- Controls: WASD/arrows walk, Shift run (loud), C crouch (silent), click inside the dashed ring to throw, E/Space next to an unaware guard to take down. Speed 0.25x / 0.5x / 1x, Pause, Step, Reset; toggles for cones, hearing, noise rings. Side panel: auto-ticking checklist and event log.
- Bus: `window.stealthBus.on(type, fn)`, `.emit(type, payload)`, `on('*', fn)` for everything. Event types: `noise`, `heard`, `sight`, `spot`, `lost_sight`, `state`, `kill`, `kill_witnessed`, `body_found`, `call`, `respond`, `arrived`, `throw`, `caught`, `tick`, `check`, `reset`.
- The 6 base behaviours all work: walk behind a guard (nothing), run nearby (heard, turns), stand in a cone (suspicious then alert), throw (guard checks the spot), take-down seen (alert, calls others), take-down unseen (nothing until the body is found).
- Known gaps, some on purpose: throws behind walls often unheard; a seen take-down only ticks if a third guard is in call range; Workshop bodies need a lure; called guards don't call others; noise alone never causes full alert; phone layout unconfirmed.

## Layer 1, step 1: doors

- File: `prototype/layer1.html` (copy of layer 0 plus doors; `index.html` untouched). Checkbox "Layer 1 (doors)" switches the layer off live and gives back layer-0 behaviour. Scope cut by the user on 2026-12-14: one minimal feature per step, no LLM work yet.
- Six doors in existing wall gaps. Normally open: D1 (Office to Corridor), D4 (Workshop). Normally closed: D2 (Office to Storage), D3 (Lounge, player start), D5 (Vault from Corridor), D6 (Workshop to Vault, on G4's route). No locks or keycards yet.
- A closed door blocks movement and sight and muffles sound. E/Space next to a door opens or closes it (a take-down in reach wins). A door won't close on someone standing in it.
- Guards open a door when their path crosses it and shut a normally closed door behind them. A calm guard who sees a normally closed door left open gets suspicious, checks it and shuts it.
- New events: `door_opened`, `door_closed`, `door_refused`, `notice` (generic "go look at this spot" order for upper layers). Own checklist L1.1 to L1.5.
- Known gaps: "sight blocked by door" check not hit in automated tests; take-downs ignore doors; guard walking away from an occupied doorway leaves it open and it then counts as left open.

## Layer 1, step 2: the rest of the first brief (2026-12-14)

Same file, each feature with its own checkbox, checklist group and help line; master "Layer 1" off gives pure layer 0.

- **Lock and keycard:** D5 (Vault from Corridor) locked; keycard by the Office desk (walk over or E). Player relocks D5 on close while holding the card. Guards carry all keys and relock behind them.
- **Lights:** switches in Office, Lounge, Workshop; fuse box in Storage cuts Corridor, Workshop, Vault. Guards see 40% as far into a dark room. A calm guard nearby goes to fix it (suspicious/investigating, never alert).
- **Bodies and cabinets:** hold F to drag (45% speed, drag noise even when crouched). E at an empty cabinet hides the body (C1 Lounge, C2 Workshop, C3 Vault). Investigating guards search the nearest cabinet within 170px (each cabinet once per 20 s); a body found there alerts as normal.
- **Missing guard:** partners G1+G3, G2+G4. 15 s after a take-down the partner reports `guard_missing`, walks to the victim's route point and stays warier for good (hearing +25%).
- **Disguise:** E at an unhidden body takes the uniform. Guards ignore the disguised player at a distance; suspicion builds within 80px or when running/crouching, 0.5 = comes to look, 1.0 = blown, alert. A seen take-down blows it at once. Finding a stripped body makes guards stricter for the rest of the run.
- Known gaps: "sight blocked by door" check still not scripted; dark cone drawing stops early (display only); alert guards ignore a disguised player; player can't hide in cabinets; fixed partner pairs (if both are down nobody notices); "sees player" log lines still show while disguised.

## Chain-reaction brakes (2026-12-14)

The user's worry: even a tiny scenario sets off endless chains (door open, guard suspicious, tells others, more doors, more alert). Brakes, all in plain rules, built before any LLM:

1. **Every reaction carries a cause id and a hop count.** An event caused by an event caused by ... stops spreading after 2 to 3 hops (gossip of gossip dies).
2. **One reaction per cause.** A guard reacts to the same cause (this door, this missing guard) only once; repeats are dropped.
3. **Everything decays.** Suspicion, alert level and rumours fade over time; nothing only goes up.
4. **Cooldowns.** An NPC who just reacted ignores new minor events for a while.
5. **Caps.** At most N NPCs react to one event; at most N active investigations at once; the pacing meter (0 to 3) blocks escalation when high.
6. **Hard stop states.** A guard who finishes checking something reaches a final state ("checked, nothing") and the chain ends there.

Bugs from runaway chains are expected; the checklist and event log (with cause ids) are how we spot them.

**Testing chains (soak runs).** Event combinations grow too fast to test by hand. Run the game headless thousands of times with a seeded random bot player and check invariants after each run: no chain deeper than the hop limit, alert always decays back to calm within a set time, no guard stuck in one state, events per second stay under a cap, the player can still reach the objective and an exit. Any failure prints its seed, and the same seed replays the exact run.

## Architecture decisions

1. **LLM as director, not per-NPC brain, never frame-by-frame.** Hard-coded rules run every tick (perception, movement, reflexes). The director picks from a fixed list of hard-coded actions for specific NPCs, with a one-line reason per order. LLM answers take 0.5 to 3 s; the game ticks 10 to 60 times a second.
2. **Validator before every order.** It does not judge whether the move is good, only that it breaks no fixed rule:
   1. Shape: action exists, the NPC's role allows it, the target exists.
   2. Preconditions in the current state: reachable, object usable.
   3. Dry run on a copy of the world, then invariants: the player can still reach the objective and at least one exit (pathfinding, locked doors as walls, keys and vents count); pacing budget holds; at most about 3 permanent changes per mission.
   4. Pass: execute. Fail: reason back to the LLM. Two fails: the NPC uses its hard-coded default.
3. **No dead ends:**
   - Pacing meter above the director (alert level 0 to 3, always decays; calm phases allow only calming actions).
   - Temporary changes expire (a lockdown lasts about 2 minutes); permanent ones are rationed.
   - Every director action has a player counter (lock door / keycard or vent; extra guard / distraction; guard on body / bigger distraction elsewhere; question disguise / switch or avoid). No counter, not in the list.
   - Pseudo-random: low LLM temperature, code shortlists 3 to 5 valid actions, a seeded RNG picks. Same seed and inputs replay the same game.
   - The endgame is the mission (success, escape, failure); only a few consequences carry to the next mission.
4. **Readable surprises.** No reset to normal; the director reads each event with its history; big changes are telegraphed (radio line, regrouping, door locking).
5. **LLM budget.** Call only on filtered events that matter, only for NPCs near a player, one call per squad, fixed rules and action list as a cached prompt prefix, short ranked memory summary, small model for routine and big model for rare plans, hard cap per tick, events fade with distance and time, NPC cooldowns. Rough estimate: naive 40 NPCs every 3 s is about 13 calls/s per match; with these rules about 0.5 to 1/s. Measure calls per match per minute in the layer-2 prototype.
6. **Stack.** Simulation in engine-free TypeScript (ECS with `bitecs` or `miniplex`), Phaser only for drawing, input, tile maps and camera, a pathfinding library (`easystarjs` or a navmesh plugin). For multiplayer the server is authoritative: world, brains and LLM calls run in Node; clients get only what they can see. Plain canvas is fine for throwaway layer tests. Godot only if it later becomes a standalone desktop game.
7. **Context is pushed, not looked up.** The game server owns all state and sends each director call a compact snapshot (event, nearby NPCs, traits as words, short memory, 3 to 5 shortlisted actions). One stateless request, one answer, done. No MCP or tools for the LLM to query the world, no agent loop, no open socket or chat session per NPC. Tool lookups would add 0.5 to 3 s each and can loop; the shortlist, validator and hard-coded fallback stop repeats.
8. **Stages as context zones (user idea, 2026-12-14).** One map, split into stages (areas). Like camera culling in rendering, only the stage the player is in plus its neighbours (the buffer) is "hot": its NPCs can get director calls and its events go into the snapshot. Far stages run cheap hard-coded rules only (or freeze) and get no LLM calls. Things that cross a boundary (alarm, gossip, a guard walking over) pass as a one-line summary event. When the player enters a stage, its NPCs get a short catch-up summary of what changed. The stage is also the natural unit for the snapshot size and the call budget.

## Entity model

Everything is an entity: an id plus components. Systems run each tick over entities with certain components.

**Map (layer 0):** tiles (walkable or wall, loud or quiet floor), doors (open, closed, locked, key id), zones (public or restricted, light level, roles allowed), hiding spots (capacity), exits.

**Components:** Transform, Interactable (actions others can do with it), Perceivable (visibility, noise), Vision/Hearing, Inventory, Health (alive, knocked out, dead), Role, Personality, Memory.

**Objects:**

| Object | Attributes | Actions (P player, N NPC) | Events |
|---|---|---|---|
| Door | open/closed/locked, key id | open, close, lock, unlock, peek (P, N) | `door_opened`, `door_locked` |
| Light switch / bulb | on/off, zone | switch, break (P, N) | `lights_off` |
| Fuse box | zone | cut power (P), repair (N) | `power_out` |
| Telephone | ringing | call (N), ring as lure (P), cut line (P) | `phone_ring`, `call_made` |
| Radio | channel | call (N), jam (P) | `radio_call` |
| Can / bottle | throwable | pick up, throw (P) | `noise` |
| Gun | ammo, loudness | aim, shoot, pick up (P, N) | `gunshot` |
| Cabinet / closet | capacity 1 | hide, hide body (P), search (N) | `hidden`, `body_hidden` |
| Table | | hide under (P), place item (P, N) | |
| Body | who, found | drag, hide (P), search (N) | `body_found` |
| CCTV camera | cone, on/off | watch (Watcher), disable (P) | `sight` to Watcher |
| Keycard | door id | use, pick up (P, N) | |
| Uniform | role | wear (P) | |

**NPC roles:**

| Role | Routine | Sees | Can do | Reports to | Goal |
|---|---|---|---|---|---|
| Civilian / worker | work loop | normal | notice, gossip, flee, report | nearest guard | do the job, stay safe |
| Guard | patrol route | normal | investigate, chase, call, lock, search | captain | protect zone |
| Captain | supervises | normal | command guards, lockdown, question disguises | Director | protect VIP |
| Target / VIP | own schedule | normal | flee to safe room, call guards | captain | survive |
| Watcher (camera operator) | at monitors | all camera feeds | report, raise alarm | captain | spot intruders |
| Gossip / informant | wanders | normal | spread rumours fast, report | anyone | talk |
| Director ("god") | none, no body | filtered events | orders to any NPC, only through the validator | | tense but solvable game |
| Protagonist | | normal | almost every action | | objective, then escape |

**Personality traits (0 to 1 per NPC):** vigilance (suspicion speed), curiosity (investigate or ignore), courage (fight, or flee and call), discipline (follow orders or slack), chattiness (info spread), grudge (memory length). Code uses the numbers; the LLM reads them as text.

**Action set:** about 40 to 50 stealth actions per guard is the sweet spot; start with 12: patrol, idle, turn to sound, step closer, go to noise, search area, check body, call nearby guard, radio report, chase, raise alarm, return to route. Groups: routine (~7), noticing (~5), investigating (~8), communicating (~6), responding (~8), social/disguise (~6), recovering (~4). Per event usually 1 to 3 NPCs react with 1 to 2 actions each; chains run 2 to 5 steps.

## Legal (not legal advice)

Mechanics and genre are free to use. Stay away from other studios' names, character looks, art, levels, music, story and code. Before selling: have a games/IP lawyer check NPC memory against Warner Bros.' "Nemesis system" patent.

## Prior art (2026-12-14 search)

Nobody found doing LLM-directed guards in a stealth game with multiplayer and chain reactions. Closest: NVIDIA/Inworld Covert Protocol demo, NVIDIA ACE autonomous characters (inZOI, NARAKA), Personica AI Unreal plugin (LLM suggests, developer layer applies), Life of an NPC, Wanderfolk, AliveNpcs (Stardew mod). Their lessons: memory/context is the first limit on NPC count; small models work with good prompts; latency and keeping the LLM inside game rules are the other big problems.

## Related records

software-learnings: L-GAME-01 to L-GAME-20 (`references/13-game-npc-llm.md`), L-LAW-05 (NPC-memory patent).

## Parallel content tracks (user, 2026-12-16)

Four tracks run next to the engine chapters: art and visual style (`packs/art`), sound and music (`packs/audio`), UI and menus (`packs/ui`), story and level briefs (`content/story`). The user's main requirement: it must scale. So every track writes data, never per-item code: a manifest, one file per item with a stable id that matches asset, level and objective ids, one generic player/drawer per track, and a plain node validator that rebuilds the manifest. Adding an icon, sound, level brief or chatter line means adding one file. The engine plugs these packs in later (art pack in C04, audio in C13, UI in C14, levels in C16–C20). Each track delivers a first slice for review before going on.

## Art feedback, slice 1 (user, 2026-12-16)

- Vision cones: translucent fill only, no outline.
- Player is green; civilians get another colour.
- Maps are bigger than one screen; the camera follows the player, centred on them. This lets maps grow much larger.
- Guard states idle, suspicious, alert, knocked out and hidden are approved as drawn. Default glow stays 0.5.

## Team and story direction (user, 2026-12-16)

- The project runs as a team of manager agents under the orchestrator (see team/TEAM.md): producer, tech lead, game designer, level designer, art, UX and audio directors, narrative lead, QA lead. Own light team; role ideas borrowed from the BMAD method, nothing installed. Managers decide small things in their area; anything the player sees or feels goes to the user. At most 3 agents run at once.
- Story: a real background story. The player is an operative of a private agency who receives contracts; each level is a contract; each chapter revolves around a task and ends with a twist. Structure only is borrowed from the genre; all names and content stay original.

## Orchestrator rulings (2026-12-16)

- The frozen event set above applies to the prototype's LLM-director plan only. In the real build, each new event type is added in the chapter that builds the system emitting it, with a schema entry and a test.
- Per-level star variants (noAlarm "allow", a capture flag on nonLethal and ghost, at most 2 extra stars per level) are approved and scheduled for C12 Objectives and Missions.
- QA audit (team/qa/AUDIT-2026-12-16.md) findings F1–F5 and F7 are fixed in a hardening lesson C02.H1 right after C02.L6, before C02.L7, because every later chapter builds on the test and hash guarantees. The state hash will gain the root RNG state and the next entity id, so the golden sim hash changes once, on purpose.

## Owner answers (2026-12-16)

- Story: go with the narrative lead's recommendations (agency Halyard Office, the player chooses the ending, Lantern an ally who leaves things out); the narrative lead picks the final title and company name. The story must have soul and never be bland.
- Rules: all recommended options. Caught = an alerted guard touches you or keeps sight past a grace time (3 s easy, 1.5 s normal, 0 hard). Knocked-out guards wake after about 90 s unless hidden, then search. One best-stars record per level plus a "hard clear" badge. Kills cost only the ghost and non-lethal bonuses. Contract fees count for score only (no shop). Drones, not dogs. All of it stays configurable.
- Default glow 0.2: a little glow, no more. Vent icon becomes a grille with diagonal slats. Gamepad prompts use neutral shapes. No coverage tool for now.
- The project will go to git: a root .gitignore covers dependencies, build output, compiled files next to sources, secrets and caches.
- C02.H1 done: the golden sim hash is now 95abae818554ce40 for seed 1 and 4307f4685fa8d9e9 for seed 2 (the hash now covers the root RNG state and the next entity id). Tests use Node 22 (game/.nvmrc) and run the TypeScript sources only.
- Excluded from git (local only): distill/*.jsonl and the 3D test assets and vendor libs in prototype/game3d and prototype/style-3d.
- Art slice 3: glow 0.2 is the default (replaces "default glow stays 0.5"); legibility comes from a heavier character outline and cone fill, not blur. Cameras and machine vision (drone cones) are violet #b987e6, off the amber guard cones. Drones are silver rotor quads. 24 icons now cover the editor palette.
- Story locked (narrative lead, 2026-12-16): title **Ghost Ledger**; company **Tidewell Group**; agency Halyard Office. Theme: a clean job is always paid for by someone who was never counted. Motif: "Count the exits" (care in chapters 1–4; in chapter 5 every exit was counted on purpose, and the three endings are the three exits). A one-line receipt after each debrief reflects play style (ghost, non-lethal, lethal) without praise or scolding. Chapter 2 "Glass Tower" written (HO-0201..0203). Trademark check for both names belongs in C22.
- Owner rule (2026-12-16): trivial and cosmetic questions are settled by the managers' recommendations, not asked. Decided this way: cameras and drone vision stay violet; the one-line play-style receipt is shown after each debrief.
- Chapter 2 done (2026-12-16): plugins with manifests, system ordering, component schemas, asset inheritance with editor info, spawning from maps, a content-base package, and install profiles in game/config/plugins.json (default, minimal). Switching a plugin off means building the world without it; true live unloading is not supported. Asset-only plugins stay out of the hashed sim world until a sim system reads their components.
- Chapter 2 demo feedback (owner, 2026-12-16): looks fine; walls too thick, player too small (art, C04, not urgent). The minimal-profile error was the intended behaviour. Go for Chapter 3.
- C03.L4 (2026-12-16): actor data is integer-only. Roles: player, guard, captain, civilian, vip, operator, drone (Lantern is never an entity). Factions are string ids owned by levels and the NPC chapter. Traits vigilance, curiosity, courage, discipline, chattiness are 0..100 (default 50; replaces the 0..1 floats above; grudge deferred). Health: alive, knockedOut, dead; KO wake 1800 ticks (90 s), a dart may set longer; no hit points. The hidden-body flag belongs to C08.
- Art scale (2026-12-16): walls are thin face bands (0.14 tile) on the floor side of wall tiles, so a 1-tile wall between rooms reads as two thin lines; characters are drawn exactly at collision size (player 0.7 tile, NPCs 0.6); default zoom 64 px per tile. Orchestrator kept the face band (cosmetic, manager's recommendation).
- Chapter 3 done (2026-12-16): shared component test kit runs over every registered component automatically; saved-state size budget pinned (test map 1026 bytes, budget 2048). Demo shows the real test map with collision and controller movement.
- Owner feedback on the Chapter 3 demo (2026-12-16): it feels off, something missing. Diagnosis: rooms too big and empty for stealth, whole-tile walls drawn as two lines read as thick bars, no light or darkness, nothing moves. Chapter 4 starts with a feel target (C04.F1): one dressed, lit room approved by the owner before renderer code.
- Walls (orchestrator, 2026-12-16, from team/tech/WALLS-PROPOSAL.md): walls move onto tile edges (Option A). A wall is drawn and collided as the same band, 0.125 tile thick centred on the grid line; whole solid tiles remain as `blocks` for pillars and outer mass; doors and windows sit on edges, each edge blocking move, sight or both. Map schema v3 renames `walls` to `blocks` and adds `edges`; every map content hash changes once, the sim goldens do not. New lessons C01.L12 (schema v3), C03.L8 (edge occupancy), C03.L9 (collision against boxes) run now, before C06/C08/C09 build on walls and before campaign maps exist.
- C01.L12 done: map schema v3 edge walls are runs {x, y, len, axis h|v, blocks}; v2->v3 renames walls to blocks without deriving edges; test-map redrawn (golden e593797e5f05d78f). Doorless openings are 2 tiles, door gaps 1 tile.
- Feel target approved by the owner (2026-12-16, packs/art/feel/index.html): it is the look the C04 renderer must match. Core rules decided by the owner (recommended options): (1) light changes how far guards see: sight range = range × (0.3 + 0.7 × light), so full dark is 30% range; light bands DARK < 0.15 (hidden), DIM < 0.4, LIT otherwise, shown on a HUD meter; ceiling light stops at walls and closed doors; screens and LEDs are mood only. (2) Tall props (partitions, shelves, racks, cabinets) block sight; low props (desks, chairs, sofas, tables, crates) block movement only; no crouch. Rooms 5–14 tiles a side, corridors 2 wide, a solid prop every 2–3 tiles along walk lines.
- Art tokens v2 (2026-12-16) are the C04 renderer's source of truth: walls 0.125 tile with ends +0.0625 (drawn = collided), every prop icon has body {solid, blocksSight, box}; packs/art/tools/build.js validates it.
- Door closing on a character: the door refuses to close (orchestrator, 2026-12-16; C08).
- C04.L1 (2026-12-16): renderer v2 takes Frame{view, camera, alpha, time, overlays}; layer order from art tokens draw.order; entity layer from the art manifest; camera offset rounded to device pixels. render-canvas2d/src/palette.ts is unused (owner may delete).
- harbour-4 (2026-12-16): the feel floor as an engine map; props snapped to whole tiles; partitions are edge solids; lights are entity data (light component, units radius, token colours, on/group, switch component); zones gain optional kind for floor art. player.basic asset exists with placeable false.
- Engine footprints stay whole tiles; art icons match them (desk.basic moves to 2x1). Icons tagged editor-only (lamp.ceiling, player.spawn) are never drawn in play. (orchestrator, 2026-12-16)
- Owner (2026-12-16) after the feel target: (1) props are grayscale and hard to tell apart (sofa vs bin), "no soul": give props colour and material identity. (2) Detection is never instant: an arc fills over the guard (or camera/drone) while the player is in its vision, at a speed set by exposure (light level, distance, how central in the cone, moving or still, running), and drains when out of sight; full arc = spotted. Core mechanic for C09; mocked now in the feel target so the owner can play it.
- Detection meter spec (2026-12-16, design): content/design/DETECTION.md + detection.json. Per-observer meter fills by light x distance x angle x motion x cover x disguise x vigilance x awareness x difficulty; never faster than 0.4 s; holds then drains; full = spot. Only guards/captains catch. Tunable data.
- Parallel build (owner, 2026-12-16): up to 8 agents; chapters 5, 6, 8, 9, 10 build their minimum in parallel in their own packages (input, actions, world-rules, senses, npc); the orchestrator integrates. NPC map 'at' for characters = tile centre (orchestrator).
- C05 input (2026-12-16): commands {type, payload}; move sent only on change; sneak > run > light tilt sneaks > walk; bind by KeyboardEvent.code; pause never enters the sim. Integration steps in the C05 report (orchestrator keeps them for the integration pass).
- C06/C08 (2026-12-16): move sets the mover's intent only (one movement path for player and NPCs); interact = nearest enabled interactable in reach and in a ±60° cone, event after its duration; world rules listen to interact (one tick later), doors refuse to close on characters, hidden component parks the actor. Feel mock: camera offset and canvas size rounded to whole device pixels; lightmap 32 px/tile, blur 3, wash 0.3 (owner: 'looks blurry').
- Story (2026-12-16): harbour-4 is the prologue mission 'Carbon Copy' (HO-0100), Tally's first contract ('an interview'); item: Haskett's carbon cheque stub book (first sight of Tern Works); optional: server backup log. c1-l1 moves to another floor (story's call).
- Owner look feedback (2026-12-16): prefers the flat plan style over the dark neon look, except the walls (double outline lines read as hollow pipes). Plan becomes the default look; noir kept as alternate preset; walls become single solid bands; light stays readable as gameplay info.
- Owner rules (2026-12-16), core mechanics:
  - Crouch is in (reverses the earlier "no crouch"). Crouching behind any object hides you from ground observers.
  - Ground observers (guards, captains, civilians): any object between them and the player blocks sight: tall props always; low props (tables, chairs, desks, sofas) block sight to a crouched player; closed doors block (already). Standing behind a low prop is still visible (with the existing cover slowdown).
  - Overhead observers (CCTV cameras, drones) look from above: low props never block them; tall props and walls still do.
  - Spotting is faster: about twice the current fill speed at normal difficulty (owner: "takes forever"); stays a difficulty knob.
  - Vision cones fade softly on every side, with no hard start or end edge.
  - Every prop gets 3-4 visual variants so rooms feel alive.
- Characters collide as discs in movement only (r1+r2), keep tile cells for other readers (2026-12-16).
- Owner rules (2026-12-16): detection speed scales strongly with distance (closer = much faster); a guard touching you catches you at once. Seen at a distance still gives a beat (min chase before a grace catch). Hearing footsteps is planned (C09 hearing slice). A 4x bigger floor (harbour-full, 48x32) with 6-8 guards, civilians and cameras is being built; the feel mock should load engine maps to show it.
- Owner (2026-12-16): finish all pending systems before new content (hearing, cameras/operator, power, combat, bodies, civilians, alarm/lockdown, floors, disguise, objectives/stars, moving items, action prompts, browser wiring). New packages combat and missions scaffolded.
- Detection v2 (2026-12-16, design+tech): observers have vantage ground (guard, captain, civilian) or overhead (camera, drone); crouch takes over the sneak key (crouch 10 u/t; standing sneak on light stick tilt); base fill doubled; close-range curve (x4 at contact, x3 at 1 tile, x1.5 at 2 tiles); rule: crouch/sneak fill at most 70% of walk per tile travelled (validator enforces); disguise "near" factors lowered (guard 0.13, captain 0.3). Stance lives in actions, senses reads it by id.
- Owner (2026-12-16): freezing in place must be riskier: standing still in a lit cone at 3 tiles spots in about 3 s (not 5-6 s). Accept that crouch/sneak is less of an advantage per tile; the slow-vs-walk validator rule is loosened to match.
- Owner (2026-12-16): distractions are a core system: throw items (coins, bottles), trigger devices (printer jam, phone ring, radio, alarm clock), switch lights off, and more. Every distraction and every event must be handled end to end (sound and sight stimulus, who reacts, how they investigate, reset), through one scalable event structure: a typed event catalog with payload schemas, producers and consumers declared per plugin, validated at boot.
- Freeze ruling applied (2026-12-16): still/crouch motion factor 0.255, sneak 0.30; standing still lit at 3 tiles = 3.0 s to spotted; slow gaits at most 15% safer per tile than walking (validator slowPerTileMax 850, never above 1000). Cameras keep still factor 0.15 (freezing still works against cameras). Hearing: crouch silent, walk 1.25 tiles, run 4, pistol 12; walls subtract 2 tiles of reach, closed door 1.5, open door 0.25; hearing raises the meter only up to suspicious, gunshots and alarms are always investigated.
- AI behaviour spike (2026-12-16, team/design/ai-spike/): keep the readable state machine; add a stimulus table (Mark of the Ninja style, one interest per guard, priority then recency), an incident coordinator handing out roles (one investigates, one holds, 2-3 search), a room graph plus a player-possible-position grid for search and chase, and a look controller separate from walking. No behaviour tree/GOAP/HTN: the later LLM director is the planner. Build slices S1-S18, distractions first (S1-S4). Feel choices pending owner (defaults proposed).
- Event catalog (2026-12-16): every event is declared once (name, version, payload fields, category); plugins declare emits/listens; dev-mode bus checks catch unknown events, wrong payloads and undeclared emitters, production skips them; game/docs/EVENTS.md is generated (pnpm events). `stimulus` is the shared shape for distractions and every NPC-attracting event.
- Mission study (2026-12-16, team/design/mission-study/): placement rules with numbers in PATTERNS.md (>=3 routes quiet/clever/loud, >=2 exits, quiet route 1.3-2.0x shortest with <=3 tiles open lit floor between cover, guard windows >=4 s, 1-3 lures per guarded room 4-8 path tiles from their guard opening >=8 s, patrol loops 20-40 s with mismatched lengths, 1 guard per 150-250 walkable tiles, <=35% floor in cones). 8 original missions drafted in MISSIONS.md for campaign slots. Six feel questions pending with the AI spike's six.
- Owner (2026-12-16), FEATURE FREEZE: no new features or systems. Work now is finishing, wiring together, fixing and tuning what exists, ending in one playable demo. New ideas go to a parked list in team/inbox/design.md, not into builds.
- Owner rule, purpose: every object on a map has a gameplay purpose (cover, hide, lure, light, key, info, block sight, route) or is clearly cosmetic, and the balance leans to purpose. Levels and art check this.
- Owner feedback on the big-floor mock: key interactables (keycard, switch, notes, devices) blend into the furniture, e.g. a keycard on a desk is lost. They must stand out from props at a glance, and every one shows its action prompt when near. The diagonal-line dark hatch is disliked: replace it.
- Owner (2026-12-16): the big floor looks wrong because every room is a rectangle. Rooms must vary: L/T/U shapes, alcoves, nooks, alleys, toilets with stalls, closets, corridors that widen and narrow (all possible on the grid now). Diagonal and curved walls (angled, oval, trapezoid rooms) need engine support for angled edges in collision, sight, light and render; parked until the freeze lifts.
- Owner (2026-12-16): a Tutorial director role owns tutorials for each section (one teaching moment per mechanic, built into missions). Starts after the playable demo.
- Owner (2026-12-16): the 3D viewer is a look test only. No move to 3D; the 2D game continues.
- Owner (2026-12-16): 2D polish is the priority within the freeze: motion (walk cycles, turning, head-look), feedback beats (spotted, caught, noise rings, door swing, coin arc), camera feel, HUD typography, and sound wired to game events.
- Owner (2026-12-17): unfreeze one feature: angled walls (diagonal, curved as short segments) for varied room shapes. Slice 1 now in schema, gameplay-base and senses (not touched by the demo integrator); slice 2 after the demo: pathfinding, render, map generator, a demo room.
- Angled walls slice 1 (2026-12-17): floors take optional segments [{a, b in 1/16 tiles, blocks both|move|sight, thickness}] and arcs [{center, radius, from, to degrees, pieces}] expanded to chained segments at load. They block movement (slide along), sight, cover, light, fire and sound (both = wall, move = window/glass, sight = curtain). Rooms and zones are still rectangles; polygon zones later if needed.
- Art polish (2026-12-17): walk cycle is driven by distance moved (no foot skating); guards have a head separate from the body and the vision cone follows the head (scan capped at 70° from the body); a step shows as a scale pulse, not a hop (top-down); the lights-on flicker also applies to gameplay light, so what looks lit counts as lit; the caught beat fires only when an alerted guard is within touch; HUD text must reach 4.5:1 contrast (the token validator enforces it).
- Owner (2026-12-17): feature freeze LIFTED. Started in parallel: C14 menus/saves/settings (new package), C15 map editor (new app), C16 chapter 1 maps, C21 QA and accessibility checklist. Demo bug fixes continue first; each new stream lives in its own folder and is wired into the demo by the integrator.
- Owner (2026-12-17): shadows. Contact shadows now, as pure polish with no gameplay meaning. Lamp shadows later, and only from gameplay light: a shadow that looks dark must count as dark. No directional sun-style shadow indoors.
- Owner (2026-12-17): sound adds huge value ('insane'). Treat audio as a core pillar: every new mechanic ships with its sound and a visual cue for it.
- Owner (2026-12-17): map editor (C15) parked, not needed now. Started instead: porting the LLM director into the new engine (C25) as packages/director.
- Menus/saves (2026-12-17): packages/shell, DOM only, no runtime deps; save key ghostledger.save v2 with .bak backup and step migrations; runs only add (never remove stars); colour-blind detection palette uses Okabe-Ito colours with ? and ! shapes kept.
- Director in the engine (2026-12-17): packages/director, plugin director.core. Fallback is the rules pick, not nothing. Fixed durations post 60 s / hold 30 s, 90 s cap. Answer timeout 100 ticks (300 for the remote CLI path).
- Owner (2026-12-17): run a critique loop: an independent critic (high effort) reviews everything, the team fixes, critic reviews again, team fixes again (2 rounds). The team applies polish-class fixes; core mechanic, story, camera or cut decisions come to the owner. Critic round 1 runs in parallel with the demo bug fix; fixes start after it lands. Output in team/critique/.
- Demo bug-fix pass (2026-12-17): facing is a `face` command with a whole degree and an integer sine table; aiming trig lives in the client only. NPC avoidance: bend right, give way by rank after 10 ticks (the yielder becomes passable), last-resort overlap after 40 ticks (AVOID_SPEC). Cones are sharp visibility shapes with no blur. Crouch is a toggle by default. Steer mode uses Space or the right mouse button, never Ctrl or Tab. Guards fix a distraction only within 2 tiles of its source, after its reset.ticks; after a fix a guard stays on route at least 20 ticks (fixDwellTicks).
- Level design method (owner, 2026-12-17), for every level still to build (c1-l3, chapters 2-5):
  1. Goals and golden path first: entry, objective, exits, keys and locks; walk it with no enemies.
  2. Add 2-3 alternate routes and loops before any threats (options before threats).
  3. Rhythm: alternate tense (guarded) and safe spaces; give each tense space a vantage point to watch from before committing.
  4. Add threats one at a time. Each guard covers something (door, corridor, objective) and has at least one counter (timing gap, darkness, lure, hiding spot, other route). A guard must cross a path on purpose; no counter = unfair, covers nothing = pointless.
  5. After each added guard, run the guardrail: a solver (exhaustive search over routes and timings in the deterministic headless sim) plus bots. Keep the guard only if at least 2 routes still win and each survives a human timing error of about ±0.5 s. Otherwise move or remove it.
  6. Stop adding when careful bots win 60-85% (normal 25-50%, reckless under 10%).
  The designer still chooses where and why; the loop only guarantees hard but never impossible. Every level keeps its scripted winning run as a test (proof a solution exists).
- Shadows and labels (2026-12-17): contact shadows are non-directional, baked once per map (rebake on light change), and kept under the dark style's alpha so they never read as hiding spots; lamp shadows must come from the senses light grid. Room names are floor stencils under props, one per zone. The art lightmap ignores furniture while senses light is blocked by tall solids; lamp shadows from the grid close that gap.
- Owner (2026-12-17), critic round 1 big calls, all YES (11 later):
  1. Escape window: after spotted, only a guard's touch catches; breaking line of sight for 1 s starts a search; hiding works while hunted.
  2. Takedown grab: once started from behind the guard can't turn; only another guard seeing it breaks it.
  3. Rewind: when caught, rewind 10 s instead of restart (easy and normal only).
  4. Floor noise by surface: carpet quieter, tile normal, metal/raised louder.
  5. Guard memory: doors left open, lights off, missing coin make guards wary for the mission, plus one checking detour.
  6. Camera leans up to 2 tiles toward the cursor and zooms out slightly when still.
  7. Door peek: hold E at a closed door to see cones and light behind it for 2 s.
  8. Demo scope: prologue as tutorial, then Dead Hours as the real test.
  9. A harmless cleaner in c1-l1 who only reports, to teach vision cones.
  10. Play style carries over (killing or loud adds a guard and a contract line), from chapter 2.
  11. Saved runs / ghost race: later.
- Angled walls slice 2 (2026-12-17): NPC paths on floors with segments use a disc fit plus an exact disc sweep and string-pulling with clearance; render floors flood from untouched room tiles. Guards don't open doors by default, so a door on a patrol route must start open. Map rules: tiles wholly outside a shaped room are blocks; each shaped room needs an inner rect that carries its label; arc ends need wall stubs to join grid walls. Arcs are circles only (one radius); true ovals would need a schema change.
- Demo shell wired (2026-12-17): demo path Prologue then Dead Hours; Open Plan and Shape test are extras; demo.html?level=<id> starts any level. Level loader mergeLevel/loadLevel merges the story level file with the design sidecar. New plugin rules.zones emits read and zone_entered.
- Noise rings (2026-12-17): rings are gameplay-honest; they are drawn at the gameplay hearing radius (onCue.hearTiles), not the audio reach. Guard footsteps get no ring (guards don't hear each other; the player hears them by sound), only an off-screen edge ping.
- Power cut (2026-12-17): power_cut reset.ticks = 500 (25 s), about half a patrol cycle, long enough to cross the server hall and out. The Dead Hours target rack has a violet status light off the fuse circuit (F24). Balance rule: the guard chase speed must be at least the player run speed, or running must carry a real cost. **[Superseded 2026-12-18: guard chase speed is now 40 u/t, 91% of the run, so a fleeing player gains about 0.3 tiles/s. See the loop 2 sim entry.]**
- Fix round 1, combat/senses (2026-12-17): KO'd or carried observers are blind (meter cleared). Walk footstep radius 230 (0.9 tile), below the takedown reach 320; sneak radius 154; sneak speed 26 u/t, just above the guard walk 24, so the player can close in from behind (crouch can't). Interact: ±60° front cone wins, else a ±100° wide cone, then nearest. Escape: loseTrackTicks 20 (1 s), emits lost_track, the meter drops to alerting; hide_seen when hiding in view; caught is touch-only. Takedown grab freezes the target by restoring its facing every tick (combat-side, not trusting npc). Surface factors: carpet 0.6, tile 1.0, raised and metal 1.4. Door peek is a 2 s action. Open: the player run (51) is faster than the guard run (44); being retuned.
- Owner (2026-12-17): critique loop plan. When fix round 1 is fully landed, run critic round 2, fix, critic round 3, fix (2-3 more loops), then report to the owner. Each new critic round is stricter and blunter than the last (round 2 stricter than round 1, round 3 stricter than round 2), judging against a higher bar. The team applies polish fixes; owner-class items still come as yes/no questions.
- Render round 1 (2026-12-17): cones are drawn as reach runs only where d <= range x (floor + (1-floor) x light at d), so dark stretches are undrawn (the cone shows what the guard really sees). The HUD stage and meter show only guards seeing, latched on, or recently seeing the player; noise-raised meters count as 'investigating'. The light grid is 2x2 per tile and the single source for the light mask, cones and fog (lamp shadows match the sim). Camera lean and idle zoom are opt-in through update options. Open owner question for round 2: should cones and guards behind closed doors be hidden (making door peek meaningful)?
- Owner (2026-12-17): information model = Option B. Guards, cones and bubbles behind closed doors or walls are hidden from the player until a door opens or the player peeks (2 s reveal). A faint 'last seen' ghost marks where a guard was last seen and fades. Sound always passes (footsteps, edge pings, rings). The map layout is always known; only characters hide. Accessibility setting 'Show all guards' (off by default). The prologue teaches peeking. Client/render only; the sim is unchanged.
- Rewind (2026-12-17): deterministic replay of the command log, not world snapshots (npc, senses, world-rules, zones, occupancy and lookup keep per-world state in WeakMaps outside the ECS, so snapshots would silently lose it). A second run trails live by 15 s and is fed the log each frame; a rewind steps it forward and swaps it in. Easy: rewinds cost nothing. Normal: any rewind loses the ghost star. Hard: no rewind. Difficulty setting Easy/Normal/Hard (default Normal) in the shell. Bubbles: thoughts dashed italic, speech solid, text from the sound caption; the bottom caption line is the subtitles option, off by default.
- Player run speed (2026-12-17): run 44 u/t (3.4 tiles/s), equal to the guard chase speed. Reckless outcomes are sensitive here (c1-l2 reckless wins: run 40 = 50%, 43 = 10%, 44 = 0%, 48 = 70%). If guard runSpeed ever drops, the player run drops with it. Standing within half a tile of a target always counts for interact, whatever the facing. **[Superseded 2026-12-18: guard chase speed is now 40 u/t, 91% of the run, so a fleeing player gains about 0.3 tiles/s. See the loop 2 sim entry.]**
- NPC round 1 (2026-12-17): catch is touch only. lost_track turns chase into search: hide_seen container first, then the last-seen tile, then nearby hiding spots and corners with look-arounds; back to patrol after 400 ticks, staying wary. Only a guard that saw the hide (or a director 'check' order) opens a container. Memory: a door left open, lights off, a missing or moved pickup make the guard wary for the mission, with one 160-tick check the first time. Woken civilians run and report to the nearest guard; woken guards radio and search. Coin: the guard looks around 70 ticks before pocketing, and pockets only within 1 tile. NPC footsteps are noise for the player only (audience player). Fix errands never time out. NpcOrderPort is ready for the director.
- Art round 1 (2026-12-17): interactables are a cool colour family, split by purpose with a shape plus a hue: objective (near-white diamond, the only thing that glows), optional (outlined diamond), exit (pale green door with an arrow), key (cyan card), tech (blue toggle), lure (mint waves), document (paper grey, quiet). Amber and red mean danger only; locked doors are magenta. Under colour blindness, shape carries the class and hue only keeps it off the danger colours. The alert cone has an outline plus a hatch so it reads without colour. Floors get carpet, tile, raised-floor and concrete patterns capped at 0.09 alpha, plus wear and trim. Characters are 15% and items 25% bigger at overview zoom.
- Player view (2026-12-17): who is visible is computed client-side with senses' clearRays from the player (walls, closed doors and tall props block; light ignored), plus from just past the door during a peek. Ghosts fade over 20 s. Cameras stay visible. The HUD meter still uses every observer (computed before filtering).
- Story in the game (2026-12-17): the chatter, story and catalog logic lives in @llmstealth/shell, fed by content/story JSON (text stays in content/story). How readable things look is in content/story/documents.json, separate from mission files. The prologue is now in campaign.json and the manifest. The caught card names who caught you and how, plus one tip. Named guard lines: own voice lines 2 picks in 3, no repeats until exhausted.
- Owner (2026-12-17): critic round 1 was too light on art and UX. From round 2, three specialist critics run in parallel, each stricter than round 1: gameplay and level design, art and visual polish, and UX/UI (HUD, menus, readability, onboarding, accessibility). Each benchmarks against the best games in its area.
- Round 1 integration (2026-12-17): seeded ±30% route-pause jitter plus a 0-40 tick start offset per guard (spec values; 0 leaves the RNG untouched, so goldens are stable). The browser demo uses a new seed each start (?seed= pins one). Every interact command names its target, so E does what the prompt shows. HUD safe area: captions top centre, toasts top right, the keys strip shrinks after 30 s, and the camera can pull map edges past HUD bands. The director is installed in the play profile with the rules backend only.
- Owner (2026-12-17): heard-but-unseen guards show as a faint footstep pulse through walls (position only: no cone, facing, icon or name; runs pulse bigger). Hiding stays fair with the sound off.
- Prologue rework (2026-12-17): harbour-4 spawn moved to a dark pocket at (1,7) (safe 120 s). The first door met (door-open-plan-w) is shut with the corridor guard's turnaround behind it, to teach peek. Kestle sweeps a route, and the side door starts ajar (risky route, hinted). Soak: ghost 65%, normal 47.5%, reckless 0% (all on target). Proposal harbour-4b (owner call): a light switch kills the open-plan lamps; a dark service lane; 2 scripted routes (peek + corridor; lights out + side door) plus a south loop. Open: c1-l2 reckless now wins 80% in 15 s (the escape window plus run speed); fix in round 2.
- Critic round 2 (2026-12-17): six specialist critics in parallel (gameplay, levels and balance, art, UX, audio, story), each stricter than round 1, verifying the round-1 fixes in the real build. The shared brief is team/critique/ROUND2-BRIEF.md.
- Owner (2026-12-17): for the critique loop, go with the critics' recommendations on fixes, including their owner-question recommendations; no need to ask first. Report afterwards what was chosen. Money, installs and secrets still go to the owner.
- Round 2 levels (2026-12-17), applied by critic recommendation (owner said go with recommendations): harbour-4b replaces harbour-4 as the prologue after fixes L10 (the lights lure needs a cost) and L11 (move the switch away from the spawn). Dead Hours: the landing exit locks once the log is taken, so the escape is the service stairs. c1-l1's time star becomes 'the cleaner never saw you'. harbour-full is parked until chapter 2. Build a per-level route-slack test now and the full solver later. Use angled and round walls in the c1-l2 rework. Spotted carrying the objective: a guard radios and a second guard takes the nearest exit (npc work, bundled with the gameplay fixes). Critic score: levels 3/10.
- Round 2 audio (2026-12-17), applied by critic recommendation: idle sounds for every NPC (a still guard can be found by ear); noise rings show real reach cut by walls; murmurs stay wordless but last as long as their bubble line; music per level with long calm silences; sound captions on by default; a headphones (HRTF) setting after wall muffling. Critic score: audio 4/10 (blocker: walls muffle nothing).
- Round 2 art (2026-12-17), applied by critic recommendation: characters become simple top-down figures, not ring tokens; dark areas about half the brightness of lit ones (this revises the plan look chosen 2026-12-16); camera zoom follows screen height, not a fixed 64 px per tile; the in-game HUD is restyled in the briefing's paper-dossier style after those land. Critic score: art 3/10 (blocker: lit and dark floors look the same).
- Round 2 UX (2026-12-17), applied by critic recommendation: one-line first-time prompts for each action in the prologue now; a one-time card on the first New contract to pick difficulty and Show all guards; captions for non-speech sounds (door, coin, alarm) on by default, split from bark subtitles, which stay off; minor pickups show a self-closing side card, and only story documents pause; Tab and pause show the briefing map with a you-are-here mark, pins and exits. Critic score: UX 4/10 (blocker: the briefing opens and closes within 1 ms when starting from a menu).
- Round 2 story (2026-12-17), applied by critic recommendation: the chapter-1 receipts don't spell out the stub match (Tally notices without concluding; chapter 4 is the proof); the Office's take shows as a carbon the player turns over ('Carbon Copy'); keep the demo path prologue then Dead Hours and rewrite Dead Hours' pencil line to follow the prologue; Open Plan is 'floor 4, the night after' with one visible change; the director's first story job is a one-line debrief remark from run facts (authored fallback, cached per seed, validated); Lantern gets 3-5 radio lines per level on triggers; paired overheard guard exchanges (Brannock and Kestle, Marrow and Pike). Critic score: story 5/10.
- UX round 2 (2026-12-17): the controls table is generated from the input bindings (controlRows), so settings, pause, the keys strip and the demo can't drift. Kill moved to R (hold), sneak is Alt or V. The pause card has tabs: Map, Briefing, Controls, Intel. The HUD uses paper-and-ink panels; high contrast keeps black panels. First-time tips are stored once in the save.
- Round 2 gameplay (2026-12-17), applied by critic recommendation: close-range fairness (no catch from a guard who hasn't noticed you, plus a 0.4 s reaction beat on every spot); sneak speed 30 so you can close on a walking guard; takedowns from hiding spots and doorways; an escalation clock with 3 alarm tiers (small); light Hitman-style opportunities (one discoverable note per level revealing a timing or a trick); disguises NO for the demo, yes from chapter 2; guard radio check-ins so a missing guard gets noticed; Tab zooms out to show the whole level. Critic score: gameplay 4/10. Round 2 average: 3.8/10 over 163 findings.
- Story round 2 (2026-12-17): Next contract follows the play path (prologue, Dead Hours, Open Plan). The director's debrief remark is presentation only, validated, and cached by level, seed and run facts; rules and mock backends only, remote later via debriefRemarkAsync. Chatter clock: first line 8-12 s after an NPC is in earshot, then every 15-25 s, up to 9 tiles; beyond 5 tiles it is captioned (muffled). Lantern has 4-5 radio lines per level, none during a chase.
- Owner (2026-12-17): critic round 3 uses the same six critic roles, stricter again, but each must deliver improvements, not only criticism: for every corner of its area, concrete improvement proposals inspired by named games (what that game does, why it works, how it fits ours originally), alongside the findings.
- Art round 2 (2026-12-17): 'night' dark style with ambient [186,192,214] and ink 0.4; on screen, dark is about a third of lit (the validator needs lit at least 2x dark per room tint). Cones are drawn under walls, doors and items. cbSafe roles: player #cc79a7, guard #d55e00 (deltaE at least 30 under every colour-blindness type, enforced). Zoom: 12 tiles tall. Tab eases out to the whole level. Characters are top-down figures with turning heads; hidden is grey-green or outline-only.
- Owner (2026-12-17): after critic round 3 and its fixes, continue with the rest of the mission development (c1-l3, then chapters 2-5). 16 missions total: 3 built (prologue, c1-l1, c1-l2), 4 written without maps (c1-l3, c2-l1..l3), 9 only planned (c3-c5).
- Owner (2026-12-17): new role, Mission director. Every mission must be unique, not a copy-paste of earlier chapters: its own hook, setting, signature mechanic, structure, cast and twist. The mission director owns the campaign bible with a uniqueness matrix, approves each mission concept before the levels team builds it, and vetoes repeats.
- Owner (2026-12-17): approved all 10 Mission director recommendations from team/missions/CAMPAIGN-BIBLE.md (drop the uniform from Records Vault; Open Plan becomes copy-and-return with a left-as-found star; Records Vault moves to the basement and loading dock with a time lock, shift change and van exit; new contract types, chapter 2 retyped as photograph, plant, eavesdrop; Dress Code stays a working office; Encore is get him alone then put him back; Cell Block starts with Tally captured; fix the CAMPAIGN.md teaching table; Stairwell stars become no body found plus photograph the vent route; start the floors system during the Records Vault build). Each mission's flow must draw on similar missions in other games.
- Actions round 2 (2026-12-17): sneak 30; three takedown modes: from behind (the back arc is ±60° while seen and the whole back half while unseen), from a hiding spot (guard within 1.25 tiles), from a doorway; ambush holds 0.6 s subdue and 1 s kill. Thrown coins and cans can be picked up again unless a guard pocketed them. doorUse() decides what E does at a door (with the key: unlock; peek moves to hold R). Stuck doors (lockable.stuck) force open on a 3 s hold with a 5-tile scrape. Item reach 320. Pad restart is the left trigger.
- NPC round 2 (2026-12-17): only a chasing guard catches by touch; a calm guard you bump turns and spots through his own eyes. Every spot opens with a frozen 0.4 s beat. Alarm tiers: calm, alert (60 s), lockdown (120 s); raised by two separate spots, a found body, guard_missing or an alarm; each decays one step. Lockdown locks tagged doors and posts a guard at the exit nearest the player. Guards check in every 35 s +/- 5 s; a missed check-in raises guard_missing after 5 s. A spotted objective carrier makes the nearest free guard post at an exit. Stride per gait: sneak 320, walk 192, run 256.
- Levels round 2 (2026-12-17): the prologue plays the harbour-4b map (the old layout is the extra harbour-4-classic). Dead Hours: the landing stair is night-locked and the exit is the service door; reckless 82.5% -> 0%. Every level needs at least 2 scripted routes with different entries, each winning 17/20 seeds on every timing variant (route-slack). Par = median ghost win x 1.2. Chairs are non-solid.
- Owner playtest (2026-12-17): the prologue (harbour-4b) took 3/3 stars in 1:40 with 0 spots, while the normal bot won 10%. The bot is wrong, not the level: don't make the prologue easier; teach the bots peek, switch and throw so soaks match real play.
- Owner (2026-12-17): the prologue's difficulty is fine as a tutorial-level opener; keep it. Difficulty ramps from Dead Hours on.
- Owner playtest (2026-12-17): hiding guards behind walls and closed doors (player view, option B) works well: it builds suspense and doesn't spoil routes. Keep it as the default; critics should improve it (footstep pulses, last-seen ghosts), not remove it.
- Owner (2026-12-17): guard voices stay as wordless murmurs (no real speech, no TTS); the words show in bubbles and captions.
- Audio guard reactions (2026-12-17): wordless barks for startle (calm guard to alerting or spotted, once per jump), lost track, hide seen plus cabinet yank, unanswered radio, door noticed, report, alarm raised; barks pitch up and speed up per alarm tier (alert +1.5 semitones x1.15, lockdown +3 x1.3). Each named character has their own voice (characterVoices; at least 4 semitones apart within a level). No guard barks twice within 1 s. Reaction barks show their caption as a bubble over the speaker.
- Integration round 2 (2026-12-17): missions count `witness` as a `witnessed` stat; new star kind "unseen" (no spot, no witness); c1-l1 star 2 is "The cleaner never saw you". The ghost star does not count witnesses (default kept). onObjective hook in the level sidecar disables an exit or posts a guard for a set time; a guard is only posted while on his round. Dead Hours: the landing stair locks once the log is taken. Bots throw a carried lure at a guard who has stood still 4.5 s, 2-3 tiles past him. note-kettle stays off the prologue. Soaks build fresh plugins per run and play the demo's exact setup.
- Known going into critic round 3: Dead Hours is out of band (normal 60%, reckless 65%): a sprinter takes the log and leaves through the ops-room door 1-2 tiles from Marrow in a lit room. Fix in round 3 (map exit route or close-range running detection).
- Owner (2026-12-17): keep a migration/ folder: Markdown files covering everything about the game, engine-agnostic (metres, seconds, behaviours, not tiles or canvas), updated on every change, so a later 3D version (first or third person) can be planned and budgeted from it. It includes a 3D asset inventory and a 2D-to-3D translation map.
- Round 3 levels (2026-12-17), critic recommendations applied: night-lock the Dead Hours ops-room north door; post guards keep a 3-tile leash and only a device or light lure moves them; campaign order Prologue -> Open Plan -> Dead Hours (the demo can still jump to Dead Hours); the time score counts only on unspotted runs, and par shows after the first clear; soak-band and guard-behaviour-over-time tests; the bible teaches one new system per mission, each reused at least twice, with the stun tools and noise masks merged; one facility-clock system instead of six bespoke clocks; checkpoints at safe rooms for missions over 6 minutes; a chapter-5 revisit of Harbour Street goes into the plan only. Levels critic: 4/10 (was 3).
- Round 3 UX (2026-12-17), critic recommendations applied: no always-on keys list (4 basics at the start, the rest via tips and the pause Controls tab); an always-visible alarm display with a countdown and a last-known-position marker when spotted; the caught card replays the catch (reusing the rewind replay); Celeste-style assists (detection speed, game speed, rewinds keep stars) with an 'assisted' stamp on the receipt; Tab shows only the zoomed-out level with in-world labels, and the map panel lives in the pause Map tab; Lantern gives the prologue tips as in-story radio cards; the first launch goes straight into the dossier and the menu appears after the prologue. UX critic: 5.5/10 (was 4).
- Round 3 story (2026-12-17), critic recommendations applied: Lantern never states a finding in debriefs (the document and Tally's pencil carry it; Lantern reacts to what the player did); overheard speech from unseen guards shows as captions by default (the audio stays a murmur, and the speaker is named only once Tally has seen them); chapter 2's approver is a plausible person with an empty desk, not a code; every receipt gets an 'uncounted' line (Noor, Mags, Haskett) that becomes the victim list in the chapter-5 saboteur file; a second Office operative is seeded across the campaign and paid off as the final mission's hunter; chapter openers get a beat (Tern Works tag on the chapter-3 cable trunk, the Office's table at the gala, Tally's description on a wanted notice); a true ledger (who pays whom per contract) is written before any more ledger text. Order conflict resolved: the levels decision (Prologue -> Open Plan -> Dead Hours) stands, which already matches the refs and stub counts. Lantern's prologue tips teach verbs, never answers: one card per verb, first time only, at most one every 20 s, never in a chase, in Lantern's own strip, ending after the prologue with one sign-off card in Open Plan. Story critic: 6/10 (was 5).
- Round 3 audio (2026-12-17), critic recommendations applied (owner to judge by ear later): 'spotted' always plays one signature cue that is never gated; every gameplay cue gets a mid-band layer to survive laptop speakers; a listen stance (hold still 1 s: the room dips and guard sounds rise, audio only, no x-ray); radio check-ins become call-and-answer, so a knocked-out guard's missing answer is the clock on the body; the cabinet lightly muffles guard voices; overall loudness up about 12 dB behind a limiter; each level gets its own tension motif grown from its room sound; a rising cue when an unseen guard closes in, behind a setting, off by default. Audio critic: 5/10 (was 4).
- Round 3 gameplay (2026-12-17), critic recommendations applied: takedowns, drag and drop need a clear line (no walls or closed doors); guards always react to running on hard floors, and taking a key objective is a short hold (target reckless at most 20%, normal no better than ghost); walk speed up to about 36 so each gait has a job; a 'Noticed N' stat, half an alarm step per two notices, a 'never noticed' badge, while the ghost star stays based on spots; no catch during the reaction beat, and a subdue during the beat is allowed at the cost of the ghost star and half an alarm step; door slams can shake a chaser; one guaranteed lockdown action per level, and the exit post overrides director orders; rewind goes to the last calm moment with 3 visible charges on normal; per-level badges and a leads list on the Tab card; opportunity notes pin their device; hard mode drops noise rings and last-seen ghosts. Gameplay critic: 5/10 (was 4).
- Mission plan round 3 (2026-12-17): each mission teaches at most one new system and gives at most one tool; every system returns at least twice. Sleep dart and taser merge into one stun tool; wind, rain, plant noise, fireworks, steam and smoke become one masks system; the door camera, radio jammer and melee are cut. One data-configured facility clock (E1) replaces six bespoke timers; engine needs drop from 48 to 33. New plan-only mission c5-l3 'Day Rate' (Harbour Street at midday, the Office's cleanup crew; mastery, no new system), so Last Signal is c5-l4 and the campaign has 17 missions. Missions over 6 minutes have 1 checkpoint (2 at 10+ minutes). Open Plan moves to late evening during the cleaner's shift (no three night-indoor missions in a row).
- Round 3 art (2026-12-17), critic recommendations applied: bigger, bolder figures (about half a tile, dark fill, bright rim, one role silhouette each: hood, cap brim, bag; collision unchanged) with a real crouch; guards carry a visible torch where the cone starts (visual only); hidden-guard tracking marks (footprints showing heading in the guard's colour, a ghost that ages with his last cone, torchlight moving under closed doors; the guard stays unseen); a photo mode plus one staged hero scene per chapter before any store work; Tab is a full-screen zoomed-out level with nothing over it (agrees with the UX decision). Art critic: 5/10 (was 3). Round 3 average: 5.1/10 (round 2: 3.8).
- Story round 3 (2026-12-17): content/story/LEDGER.md is the source of truth for money (every Office take is paid from Tern Works ...7710); Lantern's debriefs react to what the player did and never state a finding; authored per-level remark tables win over the template; a template remark never shows on two debriefs running, and a rewound or voided run never gets a 'nobody saw you' line; characters carry a 'never' word list checked by the validator; every chatter token must be filled or the validator rejects it. Fenn's master key is hidden in the Dead Hours rack.
- UX round 3 (2026-12-17): the catch replay plays frames recorded as drawn, not a re-simulation (the rewinder stays untouched); assists are save settings, detection scaled once at start, and at 100% the sim gets the unchanged config so unassisted runs stay deterministic; pad rewind is the right face button; new save field introSeen (no version bump); tips show only when calm; at most 4 text items on screen in priority order; Lantern radio cards in the prologue only.
- Audio round 3 (2026-12-17): stingers climb a ladder (each step cuts the lower one) and 'spotted' is never gated; startle fires when the guard was calm within 1.5 s; reverb is taken after distance, wall filter and pan; every recipe keeps at least 30% of its energy above 250 Hz (tested) so laptop speakers carry it; wall muffling uses the sim's sound damping (one wall 1.2 kHz, two walls 500 Hz); per-level music motifs grown from the room sound; +12 dB makeup behind a limiter; relief plays only when every guard is calm; barks have priorities; thought barks are a closed-mouth hum; radio is call and answer; listen stance (still 1 s: room -6 dB, guards +6 dB); the approach cue is off by default.
- Gameplay round 3 (2026-12-17): gaits sneak 30 / walk 36 / run 44; takedowns, drag and hide-body need a clear line; a run on hard floors always makes guards investigate and breaks director orders; key objectives can be a hold (Dead Hours log 1.5 s); notices merge per guard over 5 s, every 2nd is half an alarm step; a takedown inside the reaction beat is a 'reflex' takedown (half an alarm step, loses the ghost star); a door slammed on a chaser within 2.5 tiles holds him 1 s; suspect events drive the last-seen marker; the exit post overrides director orders; rewind goes to 2 s before the incident that led to the catch, 3 charges on normal; radio is one net-wide roll call every 45-90 s, and a downed guard's turn emits a missed check-in at his body. minTicksToSpot (0.6 s, the meter floor) and the reaction beat (0.4 s, the freeze) are different things. Body-drop noise 2 m, level 25. Dead Hours soak: ghost 72.5% / normal 37.5% / reckless 2.5% (was 85/60/65).
- Art round 3 (2026-12-17): figures about half a tile with a dark fill and a role rim (hood teardrop for the player, cap brim for guards, strap and bag for civilians); crouch is 0.59 of the standing area and never brighter in the dark; guards carry a torch; cones have a crisp rim, a dashed arc at the dark range, and a wedge that fills as detection rises; civilians have a faint lilac cone; lamps are warm white; footprints, aging ghosts and torchlight under doors track hidden guards (hard mode removes rings and ghosts); photo mode on F2; a hero scene per chapter (packs/art/feel/hero.json); takedown beat: grab, struggle, hit-stop, drop; exits are glowing stairs with chevrons. 1440p now 51-60 fps.
- Owner (2026-12-17): after the round-3 report, no separate round 4; the Records Vault build gets its own 6-critic loop (stricter again), which also re-checks the existing levels.
- Levels round 3 (2026-12-17): Dead Hours night-locks the ops north door and the server hall east door; after the log Pike holds the service door 40 s and Marrow holds one of 2 spots 45 s; Marrow stands 6 s at the ops printer every second lap. Route data takes a 'leash' (Kestle 3 tiles; only a device, light or fix errand takes him past it); sidecar 'props' (a fixer leaving his post props the side door); the prologue side door is locked and cannot be forced. Breakers name a fixer, who must walk within 2 tiles and work the box. Sidecars carry 'band' blocks checked by soak-band tests; behaviour-over-time tests check waypoints and lure windows. Checkpoints save on first entry to a safeRoom zone (missions with par over 6 min). Open Plan is late evening. Soak: Dead Hours 72.5/37.5/2.5 (in band); prologue 67.5/7.5/0 (normal low by design: the lesson can't be skipped; bots can't use lures yet).
- Integration round 3 (2026-12-17): a reflex takedown costs the ghost star and half an alarm step (the ghost score row itself is unchanged); 'Noticed N' shows in the debrief only (no live counter); objective_blocked fires for escape objectives only; calm chatter never repeats within 5 minutes and prefers silence to a repeat; rewind charges 3 on normal, unlimited on easy, none on hard; par hidden until a level is cleared. Deferred: the guard who finds a body revives it (M), bots using the lights lure (L), pause and caught cards restyled as paper (M).
- Records Vault (c1-l3), owner confirmed (2026-12-17): facility time runs 3x (1 facility minute = 20 s); missing the van still counts as a clear by walking out the gate, with no star lost; badges 'On the count' (every roll call answered) and 'Before four' (ledger taken before 04:00), low priority. Concept in team/missions/c1-l3-records-vault.md: the golden path needs no takedown (the clock is the lesson; the takedown is the loud route). The facility clock (E1) is a data-configured clock block of timed or event steps with a fixed consequence list.
- Cleanup (2026-12-17): opportunity notes carry a 'lead' (text, pin, pinLabel); reading one adds a map pin and a line in the Tab leads list. Per-level badges are data in the story level files with 'when' conditions on run stats and 'used' lists, kept in the save on won runs and shown on the debrief and level select. DETECTION.md, the harbour-4b and c1-l2 sidecars now match the code. Open: c1-l2 route-loud still enters through the night-locked east door; the prologue (4b map) has no opportunity note yet.
- Facility clock (E1) built (2026-12-17). Each level's sidecar can hold one `clock` block: `start` "HH:MM", `ticksPerMinute` (c1-l3 uses 400, the owner's 3x), `hud {show, warnSeconds}`, `routeSets`, and ordered `steps`. A step fires at a time (`at`) or on an event (`on`: guard_missing, alarm_raised, objective_done, body_found, power_cut, interact), with optional delay, every and until. It applies one action from a closed list: open, close, lock, unlock, enable, disable, swap_routes, guard_post, spawn, remove, roll_call, raise_tier, light_ramp, cut_zone, light_pulse, cue. Steps with a label show on a top-centre HUD strip before they fire; steps without one stay hidden. Its state is a hashed component, so it survives rewind, checkpoints and saves. Doors and lights the clock changes count as the guards' expected state, so guards don't treat them as tampering. A roll_call step turns off the level's automatic check-ins. The van step never fails the mission. Levels without a clock block are unchanged; the goldens hold.
- Records Vault story (2026-12-17): new character Osgood, the van driver (civilian witness; punctual, smoker, never asks what he carries). Clock-driven chatter uses a cue field and plays only when its clock step fires, never on a chance meeting. Roll calls are worded 'every three minutes' (3x clock). Badges: Never noticed, On the count (rollCallsMissed 0), Before four (ledger before 04:00). The validator checks that clock labels exist in strings. Open: no conditional Tally aside on the ledger (data can't express it), so the player spots the 0417 link alone; 'opened early' and 'missed the van' debriefs wait on missions run facts.
- Budget (owner, 2026-12-17): zero money for this game. No paid asset packs, tools, services or subscriptions, now or for the 3D move; free sources only (CC0 packs such as Kenney, Quaternius and KayKit free; Mixamo; Poly Haven) plus our own work.
- Records Vault audio (2026-12-17): the clock drives sound through a cue map by step id (vault time-lock clunk heard across the basement, shift buzzer, roll-call tones, van start, idle and pull-away, gate chain, dock shutter, quiet HUD warning ticks). Audio rules gain atName (place a sound at a named map entity, flat if it is missing) and playField (play the step's cue). New score for c1-l3 in E harmonic minor with a tick-tock motif; Dead Hours now has its own tempo, pad, bell and drone, apart from the prologue. c1-l3 beds: basement HVAC, a 120 Hz stacks hum, the vault tick, the yard. Osgood's voice gets a rasp (new optional breath field).
- Records Vault art (2026-12-17): new props: vault door with a dial, roll shutter, chained gate, van plus a separate van.doors exit (a hide spot beats an exit, so one entity can't be both), override console, security desk, tall records shelf, locker rows, Haskett's taped locker 14, a lit vending machine, dock plate, mesh partition. The renderer acts on clock events: the vault dial fills during its warning and the door swings open at 04:00, lights strike on like tubes, the shutter rolls with dust, and the van idles and drives off along its facing. The clock strip is a time card that counts as one of the 4 HUD text groups and hides during the catch replay. Hero scene c1-l3: the vault opening with Sable at the dial. 60 fps at 1080p.
- Records Vault level (2026-12-17): built and on the campaign path after Dead Hours.
  - Routes: golden 20/20 (ghost, waits out the 04:00 lock), clever 19/20 (breaker, then the console opens the vault early), loud 20/20 (knock Teague out from the nook, the missed roll call drops the shutter).
  - Soak over 40 runs: ghost 60%, normal 30%, reckless 10%. Reckless is above the bible's aim of under 8%, so Lowell's desk post moved to the ramp end.
  - Par 370 s, so the stacks checkpoint is on.
  - The escape takes either the van or the gate. Runs record rollCallsMissed, openedEarly, missedVan and objective ticks, so the badges count.
  - Layout: the lockers have one entrance (two let reckless win about 40%); an archway joins the stacks and the passage. Fuse fixers change with the shift (fixerBySet). Lowell retreats to the lit desk in the dark.
  - Not built: Lowell's slow fixer walk and torch, Teague's coin habit, Sable growing suspicious after an early open.
  - Engine asks to tech: solid.w override ignored; build-map cuts walls only under door.basic; no clock trigger on a chase starting.
- Resolved (2026-12-17): c1-l2 route-loud now enters through the tape library (door-tape-e), not the night-locked east door. Still open for the round-4 fixes: a lead on the prologue's note-side-door (pointing at door-manager-side), c1-l3 reckless at 10% against the under-8% aim, the debrief lines for an early open and a missed van, and the unbuilt c1-l3 guard habits.
- Critic round 4 (Records Vault loop, 2026-12-17). Overall scores, with round 3 in brackets: gameplay 5.5 (5), levels 5 (4), art 5.5 (5), UX 6 (5.5), audio 6 (5), story 6.5 (6); average 5.75 (5.1). Records Vault alone: 5 / 4 / 5 / 4.5 / 4.5 / 5, average 4.75.
  - Main issues: the clock is optional (the early open and the loud route cost nothing); the golden path is about 3 minutes in one cabinet; bodies can be carried anywhere and are never found; the checkpoint isn't in the web build; the clock chatter never plays; the twist is printed rather than deduced; the clock sounds are out of earshot over most of the map; the vault door has no mass; level select crashes on Extras (hotfixed by the main agent).
  - Six fixers are running with the critics' recommendations applied.
- Asset forge (owner, 2026-12-17): 3D assets will come from a separate, engine-agnostic generator at ~/mukul/asset-forge, not from this repo. Agents write JSON specs (parts, metres, palette slots, sockets); a Node + Three.js core builds deterministic glTF plus isometric preview PNGs and a manifest; validators check footprint, triangle budget and sockets. This game will only consume its out/ folder, keyed by our asset ids. A Blender backend for characters and rigs comes later, if the owner installs Blender. First slice: door.vault, locker.taped, vehicle.van. A playable isometric view (Three.js, same sim, F3 toggle) is being built to prove the sim is engine-agnostic.
- **2D retired (owner, 2026-12-17): "consider from now that 2D is gone".** The game is now 3D isometric in the browser (Three.js, fixed camera), built from asset-forge outputs. The deterministic sim, the layers and the bus stay as they are; only the presentation layer changes. 2D sprite and art-pack work stops, and every new art, level and UI decision targets the 3D view. Open: whether prototype/index.html (layer 0) stays as a headless or debug control, and when the game freeze lifts for the 3D switch (the forge round 4 finishes first).
- **Forge merges into this repo (owner, 2026-12-17).** ~/mukul/asset-forge moves to `forge/` as its own package. It still never imports the game; the game reads only `forge/out/` through game/tools/forge-sync.mjs. Reason: the forge had no version control, and it is now this game's only art pipeline. Ignored in git: out/, previews/, sources/ (third-party downloads pinned by the lock) and the critique shots. The move happens after the round-4 fixers and walk mode land.
- **Difficulty direction for chapters 2-5 (owner, 2026-12-17).** Difficulty rises semi-exponentially across the campaign.
  - Today a mission can be beaten by timing alone: wait for the guard to turn, slip behind him, move to the next room.
  - Later missions must stop allowing that and force the player to *make* an opening: distract a guard first, move or hide bodies, kill or redirect light, use the sandbox's props.
  - The ghost and no-subdue rating stays: a perfect run (never seen, nobody subdued) is the hardest and best-scored way through.
  - The sandbox is the means: everything is a plug-and-play asset (forge props with sockets and states), so new opening-makers are data, not engine work.
  - To do when the game unfreezes: the mission director revises CAMPAIGN-BIBLE.md section 3a, with per-chapter targets for "timing-only routes" (shrinking to none by chapter 4) and the minimum number of tools a ghost route needs.
- **Performance headroom (owner, 2026-12-17):** expect frame rate to drop as gameplay systems land (CPU overhead of the sim, the director, VFX and UI). Plan for about 30% of the frame being taken by gameplay: the render budget targets about 70% of a 60 fps frame (about 11.5 ms) on the owner's laptop (AMD 780M), measured on the full levels.
- **Open: wall occlusion in the 3D iso view (owner, 2026-12-17).** Walls hide the player and guards. What should the player be shown, and should the game show how a plan will play out (guard paths, vision, timing)? Research is running on how iso and tactics games solve it (team/research/iso-occlusion.md), because this game is not first person.
- Iso occlusion research is done (team/research/iso-occlusion.md, 18 sources).
  - **Rule:** rendering never hides what the player may know, and never reveals what the rules hide. With walls cut low, the camera sees every room, so a guard the character can't see must draw only as traces (footstep pulse, last-seen ghost, torch under the door). The game needs a per-guard "known" flag; the forge viewer currently shows everyone.
  - **Occlusion:**
    - walls down level-wide;
    - tinted caps;
    - an x-ray outline for the player, and for guards only while they are known;
    - dither only on the remaining full walls;
    - roof or upper-floor lift from c2-l1.
  - **Info:** all known cones with detection wedges, off-screen markers, sound rings (Shadow Tactics, Desperados III, Mark of the Ninja).
  - **Forecast:** the deterministic sim makes it cheap (copy the state, run it headless forward with the director off, label it "routine"; it obeys the known rule).
    - First slice: hold a key to see known guards' next 6 s.
    - From chapter 2: a lure forecast (who reacts, his path, his facing on arrival), which supports the "distract first" curve.
    - Not doing: timeline scrub or Shadow-Mode queues.
  - Owner questions are pending.
  - **Owner answers (2026-12-17):**
    1. Guards the character can't see draw as **traces only**, even with walls cut.
    2. The route ghost (hold a key, known guards' next 6 s) **slows time** while held.
    3. The lure forecast is an **assist**: on for easy and normal, off on hard, and using it costs the ghost star.
    4. **All known cones show at once.**
  - These go into the game's 3D stealth-view step. Walk mode in the forge viewer stays a look test and keeps showing everyone.
- Forge moved to `forge/` (2026-12-17). game/tools/forge-sync.mjs and forge/tools/make-targets.mjs now point at the new layout. lock:check and the targeted tests pass after the move.
- **Walk mode feedback (owner, 2026-12-17):** it works, but walk and run need improvement and the hand movement looks weird. A locomotion polish pass is running in the forge.
- **Game unfrozen for the 3D switch (owner, 2026-12-17: "start it, don't wait").** Order: c1-l3 first.
  1. Loader switch and a static 3D level.
  2. The animation driver (sim state picks the clip).
  3. The 3D stealth view with the owner's 4 occlusion rules.
  4. Camera and controls (reusing walk mode).
  5. A demo.
  - Defaults until the owner says otherwise:
    - the 2D view stays as a debug view (layer 0 keeps working);
    - the player walk speed is unchanged (2.81 m/s), with about 2 m/s still recommended;
    - no gltfpack install.
- Difficulty curve for chapters 2-5 written (CAMPAIGN-BIBLE.md 3a.1-3a.5, engine need E48).
  - Targets by chapter (ch1 to ch5):
    - timing-only crossings: 100% / 60% / 30% / 0 / 0;
    - the ghost bot with all openers off may win 40% / 15% / 0 of 40 runs from ch2 to ch4 on;
    - openers needed for a ghost route: 0, 1-2, 2-3, 3-4, 4-6;
    - mutual-cover zones per mission: 0 to 4;
    - an unhidden body is found within: never, then 90 s, 60 s, 30 s, 20 s;
    - share of the golden path starting dark: 60% falling to 10%.
  - Each of the 13 missions from c2-l1 to c5-l4 has one forced opening; there is a 32-entry opener catalogue.
  - Measured by a new "ghost-timing" bot style, calibrated to win at least 40% on c1-l2 and c1-l3.
  - Takedowns, stun and guns never count as openers (they cost the ghost star).
  - Forge request: 19 new assets plus new states on 5 existing ones.
- **Player walk speed set to 1.75 m/s (owner, 2026-12-17)**, down from 2.81 m/s (at 1.0 m per tile), so walk and run read differently in 3D. The walk plays forge `walk_player` (authored at 2.0 m/s) at rate about 0.875. The sim's speeds, the hearing stance bands and the level soak bands are re-checked in the same change.
- **3D step 1 done (2026-12-17): c1-l3 in the game's iso view draws the forge set `records-vault-full`.**
  - Loader and binding:
    - Three r187's GLTFLoader (iso/set-scene.ts); the hand-written parser is removed.
    - 41 of 48 map entities bind by extras.forge.entityId (lamps by `for`). Doors and the shutter follow the sim; locked doors take a locked material.
    - Lamps, pickups, the van and the objective ring work.
  - Look rules as in the forge viewer: walls down plus the player's room, the moon shadow fitted to that room, 8 lamps lit.
  - Draws: 274 including shadows, 227k triangles.
  - Gaps:
    - the vault lamps are missing from the set;
    - lamp placements carry no entityId;
    - hide spots need an "occupied" state from the sim;
    - the lit/dark floor tint is off over sets;
    - characters are still capsules until step 2.
  - The full game test suite takes over 10 minutes here.
- **Speed set B chosen (owner, 2026-12-17: "go with recommendation").** At 1 m per tile, with units per tick × 20 / 256 = m/s:
  - player walk 22 (1.72 m/s), sneak 18 (1.41), guard patrol walk 12 (0.94), guard cautious 6; run unchanged (3.44 m/s, 2× walk).
  - It keeps the rules: sneak at least guard walk + 6, and walk clearly above sneak (critic G3-5).
  - Hearing bands follow.
  - A retune round restores every level's soak bands, c1-l3 first. The same round fixes three bugs found during the check:
    - c1-l3 is already out of band (ghost 35 against 50-90);
    - c1-l3's lever bot wins in 1.95 s (probable wiring bug);
    - the prologue's normal style wins 72.5% against a recorded 7.5%.
  - Supersedes the 1.75 m/s entry above (the sim needs whole units).
- **3D step 2 done (2026-12-17): animated forge characters in the iso view.**
  - The driver (iso/anim-driver.ts, pure, with 13 tests):
    - chooses the gait by speed, at a rate of speed / gait speed;
    - stop clips L/R by the nearest heel strike;
    - turn clips at 90° or more from standstill (`turnClipMinDeg`; the forge contract says 45°, and 90° is kept for now);
    - eased facing at 120°/s, 180°/s when alerted;
    - one-shot clips fire their events once.
  - Gaps:
    - the sim owns position, so root motion is removed and stop clips slide 0.2-0.8 m;
    - hide in/out doesn't play while the player is hidden;
    - peek, listen and use_high aren't in the view data;
    - the iso view draws the player twice (an older bug);
    - crouch acts as a hold, but the design says toggle.
  - Forge needs: in-place stop clips, a drag idle, a standing player idle, crouch turns and peeks.
  - The full game test run had 8 unnamed failures in 6 files (output cut off); they get checked at the next integration run.
- **3D steps 3 and 4 done (2026-12-17): the stealth view and camera in the iso view (c1-l3).**
  - The owner's 4 rules:
    1. Hidden guards show only as traces (last-seen ghost, footsteps, torchlight under a door). This reuses PlayerView `visibleNow`.
    2. Hold **Z** for the route ghost: known guards' next 6 s as a dotted "ROUTINE" path, with time at 0.3x. The forecast replays a fresh run from the command log and never touches the live run.
    3. Lure forecast: the hook and setting only (on for easy and normal, off on hard; using it voids the ghost star).
    4. All known cones show at once, clipped by walls, with a wedge that fills with the meter.
  - Also ported: role outlines, the x-ray rim, stage icons, noise rings, exit glow, LAST SEEN, all from forge VFX.
  - Camera: follow at 0.22 s lag with 1.6 m look-ahead, wheel zoom 1-2.6x, left-click to move (the same steerIntent).
  - To do:
    - a world snapshot in the sim, because forecast replays slow down late in a level;
    - fix the double-drawn player;
    - on-screen hints for Z, click and zoom (an input-package binding);
    - a pad button and the shell setting for the lure forecast;
    - the x-ray limited to tall occluders, torch beam meshes, off-screen markers;
    - forge: VFX sha in the manifest, a brighter ghost, a dashed path material, a thicker cone rim.
- **Owner's first 3D play (2026-12-17):** "the amount of improvement it needs is massive because the whole game is changed; also the player models are relatively bigger than the rest." A demo-checkpoint 3D critic (round 1) measures scale first, then does a whole-game critique and a ranked fix list (team/critique/3d-r1/).
  - Note: the game runs at `demo.html`. The root `index.html` is the old map viewer.
- **`cat.unlockAll = true` stays (owner, 2026-12-18):** every level stays unlocked during development and playtesting. Revisit before any public build.
- **3D critic round 1 (2026-12-18).** Report: team/critique/3d-r1/REPORT.md.
  - Scores out of 10: readability 4, camera and controls 6, animation 5, HUD 6, the 4 rules 6, level look 6, lost from 2D 4, perf 5.
  - **Scale diagnosis:** the world is 1 m per tile everywhere; the old 1.25 note is superseded. The player reads big for four reasons:
    - characters are 1.92 m (the head is 1.9x real);
    - walls are cut to 0.9 m and desks are 0.77 m;
    - the van is squeezed to its 4x3-tile 2D footprint;
    - 2D-era passages are about 0.81 m clear, with 0.77 m door leaves (door/character ratio 1.08, against 1.28-1.5 in game guides);
    - and the 35° camera makes height read 1.43x.
  - **Decisions:**
    - characters 1.70 m (forge; gait speeds scale with them);
    - door leaf 0.90 x 2.20 m;
    - van 5.0 x 2.1 x 2.45 m on a 5x2 footprint;
    - main corridors at least 2 tiles wide (a map pass after the speed retune);
    - a side-by-side trial of walls cut to 1.1 m and a 45° camera for the owner to pick.
  - **Fix round 1 (game, S):**
    - the double-drawn player;
    - the x-ray outline only when occluded;
    - the guard standing on a chair at the security counter, plus a level check;
    - hints for Z, click and zoom;
    - the light meter reading DARK inside a lamp pool;
    - crouch as a toggle.
  - **Then:** thicker cones with a range arc; bring back the 2D room labels, item icons and door locks; a route ghost tied to its guard; the desk room's 669 draws over the 600 limit.
- **Speed set B applied; c1-l3 retuned (2026-12-18).** Details: team/handoff/speed-set-b-retune.md.
  - Speeds: walk 22 (1.72 m/s), sneak 18, guard walk 12 (0.94), cautious 6; run unchanged. Hearing bands follow.
  - **The sight-by-motion table is scaled with the speeds,** so spotting per tile travelled is unchanged.
  - Forge: the player walk plays walk_player at 0.86; guard walk, guard cautious and sneak clips are re-authored at the new speeds.
  - Bugs:
    - the 1.95 s lever win was a bot bug (lever now 30%);
    - c1-l3's 60/30 record was stale;
    - prologue normal at 72.5% comes from the corridor route that skips the peek.
  - c1-l3 retuned:
    - ghost 82.5, normal 25, reckless 0, lever 30; par 340 s;
    - the passage check is at 03:57:40 for 50 s;
    - Sable signs at 04:00:08 at 1 of 3 spots;
    - Lowell's chairs moved off his post tiles.
  - New check post-tiles.test.ts: no guard post or patrol stop on a prop tile (all 4 levels pass).
  - Open:
    - retune the prologue, c1-l1 and c1-l2;
    - about 15 scripted-route tests timed for the old speeds;
    - Teague's late loop vs the passage check;
    - the Lowell-returns test;
    - owner question: should the prologue force the peek?
- **3D fix round 1, game side, done (2026-12-18).** Details: team/handoff/3d-fix1.md.
  - The player is drawn once (frame-entities.ts).
  - The x-ray rim shows only when a blocker 1.2 m or taller is between the camera and the body.
  - Hints: Z, left-click and wheel for the first 60 s, each dropping once used.
  - Lamp 3D reach is cut to the sim radius (ForgeSet.fitLight). Still open: lamps cast no shadow behind tall blockers (a forge bake or one more shadow light).
  - **Crouch defaults to toggle;** old saves keep hold.
  - Dev toggles `?walls=1.1` (+160 draws), `?cam=45` and `?charscale=0.885`, for the owner to compare.
  - Open: full `pnpm typecheck` fails TS2823 in content-base (import attributes, untouched files); forge-sync waits for the forge rebuild.
- **3D fix round 2 done (2026-12-18).** Details: team/handoff/3d-fix2.md.
  - 2D info is back in 3D:
    - room labels flat on each room's north edge, fading with zoom;
    - item and objective badges;
    - padlocks on locked doors;
    - a "LAST SEEN" label.
  - Left out on purpose: door swing arcs, facing dot, halos, seen-by arcs, peek cones, exit chevrons.
  - Cones: a 0.075 m rim band, a dashed range arc, fill 0.42 plus the meter.
  - The route ghost is per-guard coloured, with a foot ring and a leader line.
  - Speech bubbles sit beside the head, on the side away from where the speaker looks.
  - The forge rescale is synced (characters 1.70 m, rates about 1.0). The `?charscale` toggle is removed.
  - Open: the camera clamp; the desk room still at about 630 draws (the forge character merge is running).
- **3D critic round 2 (2026-12-18).** Report: team/critique/3d-r2/REPORT.md.
  - Scores R1 → R2: readability 4→5, camera 6, animation 5→6, HUD 6, the 4 rules 6→7, level look 6, lost from 2D 4→7, perf 5.
  - Player-facing areas: look 5, framing 5, movement feel 5, threat readability 5, HUD 6, first minute 4, feedback 4.
  - **Top fixes, in order:**
    1. clamp the camera to the map;
    2. trustworthy cones (flat hard fill, a hatched crouch-safe zone, an alert fill growing from the eyes);
    3. the player's value and silhouette showing light vs dark;
    4. spotted feedback (slow-down, focus on the spotter, an edge cue, a big "!");
    5. replace black unlit rooms;
    6. the first D press walks into the van's hide spot, and a hologram shows on the hood;
    7. the torch beam draws as a dark rod;
    8. a trimmed start HUD;
    9. last-seen ghosts look like real people;
    10. the floor grid everywhere, and a route label with no path.
  - **Bold moves for the owner:** a camera at about 50° (the 1.1 m wall cut does nothing, so drop it); a two-value night; unseen rooms as a hatched blueprint.
- **Owner approves all 3 bold moves (2026-12-18):** camera at about 50° (drop the 1.1 m wall-cut idea); a two-value night (lit is warm, dark is one flat blue); unseen rooms drawn as a hatched blueprint instead of black pits. They are built after the lamp-mask integration lands, together with trustworthy cones and the player's lit/dark read.
- **Owner working rule (2026-12-18):** keep developing; after any major implementation, run 1-2 critic and fix loops, then continue development.
- **Lamp mask and merged characters are integrated in the game (2026-12-18).** Details: team/handoff/3d-fix3.md.
  - Desk-room draws are 444-450, under the 600 limit with shadows.
  - liftBody multiplies by the vertex colour; light-mask.ts covers set, door and character materials.
  - Behind the lift now reads dark, mostly through fitLight for now. The mask takes over once the forge sets lamp range from the sim radius.
  - Caveat: the navy player under a strong lamp reads pale grey. The two-value night and the player's value read address this.
- **Speed set B retune, slice 2 done (2026-12-18).** Details: team/handoff/speed-set-b-retune.md §8. Full run: 6 failed / 1852 passed (2 fixed since).
  - Scripted routes are re-timed with no weaker checks; the play golden is re-pinned.
  - Soaks (ghost/normal/reckless):
    - prologue 70/45/2.5 (the corridor guard starts at 10,10);
    - c1-l2 82.5/20/5 (Pike starts at 16,16);
    - c1-l3 75/22.5/0, after Teague's late loop moved to start at the nook (passage check 03:58:15 for 43 s);
    - c1-l1's reckless band is "exempt", with a reason.
  - Open owner calls:
    - c1-l3's loud route: a subdued Teague is reported missing, and the alert holds the 04:00 vault lock;
    - the 1.2x ghost-time rule is broken (prologue 124 s, c1-l2 109 s, c1-l3 280 s).
  - Also open: TS2823 in content-base breaks `pnpm typecheck`; forge scenes need a rebuild for the new starts and routes.
- **3D fix round 4 done (2026-12-18).** Details: team/handoff/3d-fix4.md.
  - Camera clamp with a 0.75-tile margin.
  - Spotted beat: 0.25 s at 0.3x, a camera nudge, an edge "!", a 0.85 m "!".
  - The van "hologram" was the x-ray behind the 2.45 m van, not a hide. The van now cuts to a 0.9 m stub (merged-cut.ts), which also fixed its broken drive-off.
  - The "torch rod" was the roll-shutter curtain floating over cut walls; such parts are hidden now.
  - Start HUD 360x57 px.
  - Unreal ghost look (grey-blue, dotted).
  - Z with no guard in view says "no guards in view".
  - Forge needs: moving props `merge: false`; a separate `floor.grid` (or none).
  - Map option: spawn at about (7,22).
  - Owner's state of mind (2026-12-18): "not going great at all". Reset proposed: performance first, one agent on iso at a time, a stable test build, and a one-room vertical slice.
- **Owner's verdict after playing (2026-12-18):**
  - characters take forever to rotate and turn;
  - it looks ugly;
  - the feel is missing;
  - outlines are blurry and blocky;
  - movement is "absolutely garbage";
  - click-to-move goes the opposite way (the cursor is on top, the player walks down);
  - too many things going on.
  - **Order:** run a critic and fix loop **4-5 rounds** on the 3D experience before any new development; the owner reviews after that, then development resumes.
  - Rules for the loop:
    - one agent on iso at a time;
    - the owner's list is mandatory;
    - critics use the real GPU if headless allows, and judge motion from recordings, not stills.
- **The owner delegated the open calls (2026-12-18: "I have no decisions, go ahead"). Main agent's decisions:**
  - **c1-l3 loud route, option (b):** the vault time lock opens at 04:00 regardless of alerts. A timer is a machine; alerts change guard behaviour, not the clock.
  - **1.2x ghost-time rule:** the prologue is exempt (a tutorial, slow by nature). The rule applies from c1-l1 onward.
  - **The loop is 3-4 critic+fix rounds** (the owner's final number), run while the owner is away.
- **Loop format (owner, 2026-12-18):** 3-4 rounds of critic → fixes → critic of the fixes. Each round has scoped critics: **UX, Art, Performance, Gameplay and feel**.
  - Implementation, to keep the CPU sane: one capture pass per round (videos, shots, GPU stats); the 4 critics then work in parallel on those captures.
  - Their lists are merged into one ranked fix list. Game iso fixers run one at a time; a forge fixer may run alongside on forge/.
- **3D look direction landed (2026-12-18).** Details: team/handoff/3d-look.md.
  - Two-value night split at the meter's dark band (150 permille, from the sim light field). Dark is a slate #2b3a57 with shading inside it; warm pools stay.
  - Blueprint unseen rooms (from the sim's sight rule) with sparse, faint hatching.
  - Cones: a flat fill with a hard rim, a crouch-safe hatch from the sim's senses rule, and an alert fill growing from the eye.
  - The cone shader was being recompiled every frame (now cached).
  - Camera at 50° (`?cam=35` for the old view).
  - Per-pass flags: `?look=0 ?bp=0 ?mask=0 ?outline=0 ?shadows=0`.
  - Measured: none of the look passes is measurable in SwiftShader. Shadows are the biggest cost (146 draws, 158k triangles).
- **3D performance measured on the owner's 780M (2026-12-18).** Details: team/handoff/3d-perf.md.
  - Headless Chromium can use the real 780M: `--headless=new --use-angle=gl --ignore-gpu-blocklist` with Playwright `ignoreDefaultArgs: ["--headless"]`. Vulkan picks the RX 6700 XT, which is wrong for owner numbers. Script: team/tools/perf/.
  - c1-l3 yard at 1440x900, dpr 1.5: high 15.8 ms (46 fps), **medium (new default, dpr cap 1.25) 11.5 ms (59 fps)**, low 7.7 ms.
  - The cost scales with pixels (the level's own surfaces). The night-look shading and the lamp mask each cost about 5 ms at high (next wins). Shadows, overlays and characters are small.
  - `?perf` overlay, `?gfx=`, `?dpr=`, `?skip=`; Shift+F3 cycles the tiers.
- **Loop 1 forge art fix landed (2026-12-18).** Details: forge/critique/loop1-art-fixes.md.
  - Player: charcoal hood with a thin green trim, warm dark-brown cloth.
  - Guard: navy cap with a red band, lighter, warmer uniform, pink removed.
  - Head size 1.9 → 1.70, plus a brim and visor.
  - Floor grid removed (floors 16 triangles).
  - Wall coping now a step lighter; more room colour spread.
  - Clean amber pools (#f0b860).
  - Moving props are no longer merged.
  - Decided: the pool lamps get a small glowing ceiling stub that fades over characters (forge, round 2).
- **Loop 1 fixer A (feel and controls) landed (2026-12-18).** Details: team/handoff/loop1-fixA.md. Measured on the real 780M.
  - Turns: 180° 1,581 → 139 ms; 90° 731 → 106 ms.
  - The mouse never sets facing while moving (walking backwards 1,567 → 83 ms).
  - Taps land on the heading, with turn clips when standing.
  - The walk clip comes from the sim gait (no sneak blip); run_stop plays.
  - A* click-to-move with a ring, a dotted path and a "Can't reach" cue; double-click runs.
  - One spotted slow-mo per real spot.
  - The camera leads; zoom 0.7-2.6.
  - Facing and TURN_STEP are client-side in the web app; the sim is untouched.
  - Choices: no true turn in place (a tap steps about 0.1 tile, to avoid a 100 ms reversal delay); a new client A* using the sim's walk rules (the npc PathFinder is not a web dependency).
- **c1-l3 loud route and the ghost-time rule landed (2026-12-18).** Details: team/handoff/speed-set-b-retune.md §9.
  - Rule: only guard clock steps may wait out an alert. A door, device, spawn or light step marked to hold fails to load (schema clock.ts). The vault opens at 04:00 through any alert, but Sable does not walk in to sign under an alert.
  - New loud route: Teague is taken from behind at the vending corner and hidden in the nook. He goes missing at roll call, the alert starts, and the vault still opens. Lowell is taken at the vault; the exit is the yard gate after 04:10. 19/20 seeds win.
  - c1-l3 soak unchanged: ghost 75, normal 22.5, reckless 2.5. The bots never raise an alert before 04:00, so the soak does not exercise the lock.
  - The 1.2x ghost-time rule now has a test (ghost-time.test.ts) from c1-l1 on. The prologue's exemption is in harbour-4b.design.json and CAMPAIGN-BIBLE §3a/§3c.
  - The full test run fails only on the scratch file zz-clockdbg.test.ts (owner cleanup).
- **Loop 1 fixer B (render, clarity and performance) landed (2026-12-18).** Details: team/handoff/loop1-fixB.md. Measured on the 780M at native 2160x1350, median of 3.
  - **Picture:** tiers are only low (dpr 1) and native (default); medium was a placebo that caused the blur. FXAA is always on the set path (0.46 ms). The outline is screen-space: 2 CSS px, the role colour darkened, no inner rim (0.06 ms).
  - **Hitches:** all 75 shaders are warmed at load (about 470 ms), giving 0 frames over 25 ms.
  - **Set pass:** dark pixels skip lamp light, unseen pixels are dropped first, and 4 nearest lamps replace 8. Set 9.6 → 5.0 ms (yard), 9.6 → 6.3 ms (desk).
  - **Frame total:** yard 6.55 ms, desk 8.16 ms (were about 10.7).
  - **Declutter:** small faint room names (the current room's is hidden); badges only within 3 tiles (all with Tab); one label at a time; fps box only with ?isostats/?perf; the alarm chip uses stage words and is hidden when calm; the prompt card avoids the player and stage-icon guards.
  - **Lit player:** warmer, with light sampled at the feet.
  - **Van:** cut as its own node.
  - **Click marker:** depth-tested floor meshes.
  - **Open:** desk set pass 6.33 ms (next: a per-tile lamp list); HUD and FX canvases add 3-5 textures early on; merged props have no interactable outline; lamp-stub fade (B13).
  - The forge lamp stubs were synced after fixer B.
- **Migration contradictions settled by the main agent (owner delegated, 2026-12-18).** Source: migration/README #11-20.
  - #11: no "medium" tier any more. The tiers are low (dpr 1) and native (the default) per quality.ts; the 3D perf entry's "medium default" is superseded. Fixer B's numbers: old medium cost 9.39 ms against 10.65 ms native, but the critics ruled it was the cause of the blur, so the saving is not worth it.
  - #13: c1-l3 bandNote updated to the set B soak (75/22.5/2.5).
  - #14: the 1.2x ghost-time rule runs between non-breather missions, as the bible says. Breathers are skipped by the chain, not counted as a link. The ghost-time test must change to match (queued; c1-l1 re-soak at set B speeds goes with it).
  - #17: the "one flat blue" dark was superseded by the owner's own screenshot feedback ("why blueish"), giving a slate hue with shading inside it.
  - #18: the player walk clip rate is about 1.0 (forge scale fix, clips re-authored); the 0.86 set B figure is superseded.
  - #20: already fixed (demo.ts comment).
  - Still open: #12 c1-l2 par (lever vs ghost median); #15 the prologue peek skip (owner); #16 the c1-l3 lamp count (12/15/13: check against the map); #19 cue and raise_tier as allowed hold steps (minor).
- **Loop 2 forge art fix landed (2026-12-18).** Details: forge/critique/loop2-art-fixes.md.
  - Lamp stubs: 0.22 m dark-ringed amber pendants on a rod (lens #c89048 at 0.55 emissive).
  - Player: hood #161413 (1.62:1 vs the pool body), 4 cm green trim, 3 cm belt piping.
  - Floors: smooth ±8% value noise, a contact band at walls, prop pads, decals per room type, 3 cardboard tones in the stacks. +2-5 draws.
  - The game grade and lit-body clamp still flatten these (fixer D items D2/D11).
- **Loop 2 sim fix landed (2026-12-18; main agent decision, owner delegated).** Details: team/handoff/speed-set-b-retune.md §10.
  - **Guard chase speed** is 40 u/t (`GUARD_SPEC.chaseSpeed`, 91% of the player run 44). On open floor a fleeing player gains about 0.3 tiles/s and loses the guard after 4.5-6.2 s; a dead end gives 2.25 s.
  - **Chase re-plan bug fixed** (brain.ts pickGoal): the guard no longer walks back to his own tile centre on each re-plan.
  - **Walk hearing:** a standing walk is heard at ≥1.25 tiles (the take-down reach) on every floor (`footstep.walk` minRadius 320). Sneak and crouch stay quiet.
  - **The ghost-time chain** skips breathers (c1-l1 has a "breather" field). c1-l1 re-soaked at set B: 100/100/100, ghost median 42.65 s, par 55 s.
  - **Soaks hold:** prologue 70/45/0; c1-l2 82.5/17.5/2.5 (normal still under its 25-40 aim); c1-l3 75/25/5.
  - **Still open:** a player who freezes when spotted at 2 tiles has 0.85 s. A grab wind-up with a tell is a separate design call, not built.
- **Loop 2 fixer C (click-to-move, feedback, controls) landed (2026-12-18).** Details: team/handoff/loop2-fixC.md. Measured on the 780M.
  - **Click routes** cost guard danger (guards and a ring ×20, cones ×10, light a little), re-plan every 0.5 s, and stop with "Guard in the way". Guard contact in the 5 free-play tries 4 → 0 (4 of 5 still caught by sight in Lowell's lit room).
  - **Fallback** only within 2 tiles and 1.5× the straight line. A click past a locked door stops at the door with "Locked: opens 03:55" when the open detour is over 8 tiles and over 2.5× longer.
  - **Noise ring** sized from the sim's hearing rule, plus a "Close call" cue.
  - **Camera:** settles in 217 ms after a stop; moves only along the travel line; no idle zoom in 3D.
  - **Tap and turns:** a 130 ms tap turns in place with turn clips; turns of 75° or more snap.
  - **Controls:** F1, the shell and the first-minute strip are fed from one binding table (6 basics, then "More"). Right mouse stops; steer is 2D only. Sneak stays a separate gait (merging it into crouch would need a sim change; not done).
  - **Barks:** one per stage change per guard, 3 s apart. Lowell's contradicting line was rewritten by the main agent ("Who's there? Come out where I can see you.").
  - **Arrow and HUD:** the objective arrow follows the weighted route. No Subdue on alert guards. Captions off by default (client side; the packages default is still true). The timeline is one row.
- **Owner (2026-12-18): yes to the c1-l3 map pass right after critic round 4, before new features.** Scope: fair first-time routes (the ramp no longer opens face-on into Lowell's cone; the lit desk room not the only way), a 5x2 van slot, 2-tile corridors, spawn at about (7,22). Also weigh the guard grab wind-up with a tell (0.85 s for a frozen player). Then the 3D critic scores are re-checked.
- **Migration contradictions #21-24 settled (main agent, owner delegated, 2026-12-18):**
  - **#21 captions:** the accessibility rule wins. Captions stay on by default; remove the 3D client's first-boot override and instead make captions quieter (smaller, faded, near the source). Round 3 UX item.
  - **#22:** the code wins. A carpet walk ring is 1.25 tiles (the walk hearing floor); fixC's 0.94 figure predates it.
  - **#23:** the code's bark gate is right: gate by class (calm, wary, alert), and let an escalating bark through inside 3 s. This entry supersedes the fixer C wording "one per stage change, 3 s apart".
  - **#24:** one angle for the whole tap/turn gesture, 75°: hold the step, snap and play the turn clip all from 75°. Round 3 feel item.
- **Owner feedback (2026-12-18): the blueprint unseen rooms read as "graphics gone".** Decision (main agent, owner delegated): unseen rooms show the real geometry, dimmed and desaturated, under the blueprint lines (a remembered plan), with no live info. This revises the approved bold move's look, not its rule. Round 3 top item.
- **Loop 2 fixer D (picture and performance) landed (2026-12-18).** Details: team/handoff/loop2-fixD.md.
  - **Lit player:** body light taken from the meter value; vs the pool 1.15:1 → 5.85:1 standing, 2.86:1 crouched. Outline is the role colour lightened; warm rim when lit.
  - **Lamp stubs:** fade to 25% over characters in about 0.15 s.
  - **Cones:** a 2 px single-colour rim, ≥48 smoothed rays, a soft fill fading over the far half; stage colours kept.
  - **Pools:** round, with an amber plateau and a soft edge (light field upsampled 4x).
  - **Night grade:** new dark curve `0.45 + 1.6·sqrt(min(al, 0.3))`; the night still reads as two values.
  - **Blueprint hatch:** only inside rooms, fainter.
  - **One-label rule:** via `clearSpot`.
  - **Memory:** the post chain is built only for set-less levels (GL memory 243 → 130 MB).
  - **Flags:** the grade is split from the early-out and lamp gate (?look=0 is honest now). The moon shadow cache and static merge were measured as no win on the 780M and kept opt-in (?moonc=1, ?merge=1).
  - **Freezes:** none reproduce headless (0 over 25 ms in 8x60 s, the probe on or off). The round 2 hitches were most likely GPU or desktop contention. A headed trace run is pending, for when the desktop is idle.
  - **GPU uncapped:** yard 2.39, desk 3.42 ms. Capped: 5.91 / 8.41 ms.
  - **Open:** the desk set pass is 6.43 ms (the per-tile lamp list is not built); a DIM ring at pool edges.
