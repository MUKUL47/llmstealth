# Roadmap: LLM Stealth, version 1 (no LLM) and beyond

Written 2026-12-16. First slice: the full chapter list, with lessons and submodules in detail for the first four chapters (C00 to C03). Later chapters get their lessons after the shape is reviewed. Machine-readable copy: `hub/chapters.json` (same tree, same ids).

Sits on top of `DESIGN.md` (decisions), `ARCHITECTURE.md` (design) and `PLAN.md` (23 engine steps). Working rule (user): one feature at a time, prove it before the next.

## How to read this file

- Order is strictly bottom-up by layer. Each layer is plug-and-play on the one below: it only reads from lower layers and talks through the event bus, commands and registries.
- Hierarchy: **Chapter** (one layer or one content block) -> **Lesson** (one small provable feature with a check) -> **Submodule** (one checkbox task).
- Stable ids: chapter `C03`, lesson `C03.L2`, submodule `C03.L2.S1`. Ids never change; new items get new numbers at the end.
- Status: `done`, `doing`, `todo`. Sizes: S (days), M (about a week), L (weeks).
- Each chapter is also a lesson for the player: the campaign chapters (C16 to C20) teach the mechanics built in the layers below them.
- Chapter exit checklist (every chapter): its lesson checks pass; the cross-cutting list (section 5) is ticked; `DESIGN.md` updated for product decisions; `software-learnings` updated for technical decisions and failures; no self-explanatory code comments.
- Nothing here commits, pushes, deploys or touches a remote system. Those steps are handed to the owner to run.

## 1. Goal of version 1

A free browser game, original and playable start to finish with no LLM: a stealth puzzle campaign of 5 chapters x 3 levels (about 1 to 2 hours) plus a local map editor, in a dark neon floor-plan look with circle characters and soft glows. The player sees everything (full map and vision cones) and plays with WASD plus mouse or a gamepad; click-to-move and touch are not in v1. A failed level restarts at once. Each level gives up to 3 stars; gadgets unlock chapter by chapter and the player picks a loadout before each level; easy, normal and hard modes; progress is saved locally in the browser. Maps have multiple floors, vents and shortcuts, cameras and alarms, and crowds. NPCs are guard, captain, civilian, VIP target, camera operator and drones or dogs, all with classic rule-based AI. Gadgets: basic (throw noise, lockpick, knockout, carry body), ranged non-lethal (sleep dart, taser, smoke), tech (EMP, door camera, noise maker, radio jammer) and weapons (silenced pistol, loud gun, melee). Both lethal and non-lethal play are allowed, and scoring rewards ghost and non-lethal runs. Sound effects and alert-reactive music; no voice, no story text required. The tone mixes a corporate heist, a near-future facility and a light spy story. Online sharing, accounts, leaderboards and the LLM director come after v1.

## 2. All chapters

| Id | Title | Layer | Status | Size | Goal |
|---|---|---|---|---|---|
| C00 | Fundamentals | 0 Fundamentals | done | L | Deterministic engine-free core: workspace, ECS, fixed tick, RNG, event bus, commands, state hash. |
| C01 | Data and Map | 1 Data and map | doing | M | JSON schemas and the map format: tiles, walls, entities, zones, routes, floors, objectives, hashes, migration. |
| C02 | Plugin and Assets | 2 Plugin and asset | todo | M | Plugin manager and AssetDef registry so content is registered data, not hard-coded. |
| C03 | Entities and Components | 3 Entity and component | doing | M | Shared data components, occupancy and collision; no behaviour yet. |
| C04 | Render | 4 Render | doing | L | Renderer interface, Canvas2D renderer, art pack and palette, dark neon circle-character look, visual layer (tint, ambient), camera. Canvas2D and render-api exist; art pack and visual layer to do. |
| C05 | Input | 5 Input | todo | S | Keyboard and mouse and gamepad adapters, quantized into commands, device glyphs. |
| C06 | Actions | 6 Action | todo | M | Action interface and registry, move actions, interaction prompt, pathfinding. |
| C07 | Replay, Bots and Guard Rails | 7 Test harness | todo | L | Recorder, replay verifier, bot player, soak runner, scenario kit, layering lint and bare-VM load test. |
| C08 | World Rules | 8 World rules | todo | L | Systems for doors, locks, keys, lights, power, containers, bodies, uniforms, floors, stairs, vents, terminals, alarms and lockdown. |
| C09 | Senses | 9 Senses | todo | M | Vision, hearing, suspicion, camera feeds, scent; light and door effects. |
| C10 | NPC Behaviour | 10 NPC behaviour | todo | L | Guard, civilian, captain, VIP with schedule, camera operator, drones or dogs, crowds, comms, brakes, pacing. |
| C11 | Gadgets and Combat | 11 Gadgets and combat | todo | L | Gadget framework and all four gadget groups; take-down, weapons, lethal and non-lethal tracking. |
| C12 | Objectives and Missions | 12 Objectives and mission | todo | M | Objective types, level state machine, restart on fail, run stats, star evaluator, scripted events, caught rule. |
| C13 | Audio | 13 Audio | todo | M | Sound effects and alert-reactive music as a listener layer. |
| C14 | UI, Menus, Saves and Settings | 14 UI and persistence | todo | L | Menus, chapter select, settings, saves, difficulty, loadout, results, accessibility options, credits. |
| C15 | Map Editor | 15 Editor | todo | L | Local editor on the same map JSON: tiles, assets, zones, routes, floors, objectives, validation, test-play, verified badge. |
| C16 | Campaign 1: Night Shift | 16 Content | todo | M | Three levels: office after hours; steal and escape. |
| C17 | Campaign 2: Glass Tower | 16 Content | todo | M | Three levels: floors, vents, disguise, captain, comms; reach and escape. |
| C18 | Campaign 3: Deep Grid | 16 Content | todo | M | Three levels: cameras, alarms, lockdown, tech; sabotage. |
| C19 | Campaign 4: Gala Night | 16 Content | todo | M | Three levels: crowds, VIP schedule, weapons; target. |
| C20 | Campaign 5: Last Signal | 16 Content | todo | M | Three levels: drones, rescue, finale. |
| C21 | Polish, QA and Accessibility | 17 Polish | todo | L | Final art and UI pass, performance, balance, bot and human QA, accessibility, cross-browser. |
| C22 | Release | 18 Release | todo | M | Name, legal and credits audit, hosting, release candidate, changelog. |
| C23 | Online Sharing and Accounts | 19 Post-v1 | todo | L | Accounts, map publishing, server replay verify. |
| C24 | Leaderboards | 19 Post-v1 | todo | L | Per-map leaderboards with verified runs. |
| C25 | LLM Director | 19 Post-v1 | todo | L | Removable director plugin: rules backend first, then local LLM, one trigger at a time. POST-V1. |
| C26 | Local Model and Training Data | 19 Post-v1 | todo | L | 100K-500K situations from the sim and a tiny local net. POST-V1. |
| C27 | Three.js Renderer | 19 Post-v1 | todo | M | Second renderer behind the same interface (PLAN step 20). |
| C28 | Steam Option | 19 Post-v1 | todo | L | Decide free or paid; desktop wrapper, Steam features, legal review. |
| C29 | Mobile and Touch | 19 Post-v1 | todo | M | Touch input and small-screen UI. |
| C30 | Click-to-Move and Isometric | 19 Post-v1 | todo | M | Tactics-style input and isometric view. |
| C31 | Line-of-Sight Difficulty | 19 Post-v1 | todo | M | Hide information as a hard mode. |
| C32 | Voice and Story | 19 Post-v1 | todo | L | Voiced briefings, fuller story, localisation. |
| C33 | Multiplayer | 19 Post-v1 | todo | L | Server-authoritative shared world. |

Post-v1 chapters are C23 to C33. The director and everything LLM (C25, C26) are post-v1 and stay uninstalled in v1.

### Where PLAN.md steps land

| PLAN step | What | Chapter |
|---|---|---|
| 0, 1 | Workspace, render a room | C00, C01, C04 (done) |
| 2 | Plugin manager, asset registry | C02 |
| 3 | Art pack | C04 |
| 4 | Walls and collision | C03 |
| 5 | Player moves through an Action | C05, C06 (WASD and gamepad; click-to-move moved to C30) |
| 6 | Door, lock, key | C08 |
| 7 | Visual layer | C04 |
| 8 | Lights, fuse box | C08 |
| 9 | Cabinet, body, uniform, document, exit | C08, C12 |
| 10 to 12 | Guard, vision, hearing, throw | C09, C10 |
| 13 | Brakes | C10 |
| 14 | Replay verify | C07 |
| 15 | Phone and radio | C10 |
| 16 | Gun and table | C08, C11 |
| 17 | Camera and civilian | C09, C10 |
| 18 | Captain and disguise | C10 |
| 19 | Objectives, full test map | C12, C16 |
| 20 | Three.js renderer | C27 |
| 21, 22 | Director, LLM | C25, C26 |
| Phase 7 | Map editor | C15 |
| Phases 8, 9 | Server verify, accounts, leaderboards | C23, C24 |
| Phase 10 | Tutorials and levels | C16 to C20 |
| Phase 11 | Art upgrade | C21 |

## 3. Chapter details

Detail so far: C00 to C03. The rest are listed in section 2 only.

### C00 Fundamentals [done]

- Layer: 0 Fundamentals. Size: L.
- Goal: Deterministic engine-free core: workspace, ECS, fixed tick, RNG, event bus, commands, state hash.
- Player lesson: Engine / no player-facing chapter.

#### C00.L1 Workspace and tooling [done]

Goal: A pnpm workspace that builds, typechecks and tests. Check: `pnpm test` and `pnpm typecheck` pass from a clean checkout.

- [x] C00.L1.S1 pnpm workspace with 25-day release age and no install scripts
- [x] C00.L1.S2 TypeScript project references, strict
- [x] C00.L1.S3 Vitest set up
- [x] C00.L1.S4 Scripts: typecheck, test, sim

#### C00.L2 ECS world [done]

Goal: Own small ECS with stable iteration order. Check: Tests: ascending query order, deferred destroy.

- [x] C00.L2.S1 Entity create and destroy (deferred to end of phase)
- [x] C00.L2.S2 Component stores with defaults
- [x] C00.L2.S3 Query returns ids in ascending order

#### C00.L3 Fixed-tick scheduler [done]

Goal: A fixed 20 Hz tick with 7 ordered phases. Check: 1000 empty ticks run and hash stably.

- [x] C00.L3.S1 Scheduler with phases intent, action, move, rules, sense, react, objective
- [x] C00.L3.S2 System registration per phase
- [x] C00.L3.S3 Tick counter owned by the world

#### C00.L4 Seeded RNG [done]

Goal: One random source with named streams. Check: Streams are independent; same seed same numbers.

- [x] C00.L4.S1 mulberry32 core
- [x] C00.L4.S2 Named streams so a new consumer does not shift old numbers
- [x] C00.L4.S3 Test: stream independence

#### C00.L5 Event bus [done]

Goal: Queued events with cause id and hop count. Check: Delivery order test; hop copied from parent plus one.

- [x] C00.L5.S1 emit with cause and hop
- [x] C00.L5.S2 Queued delivery at end of tick, listeners in registration order
- [x] C00.L5.S3 Wildcard listener

#### C00.L6 Command queue [done]

Goal: The only way anything changes from outside the sim. Check: Commands drain in tick order.

- [x] C00.L6.S1 Command type with tick, actor, action, target, source
- [x] C00.L6.S2 Queue drained per tick

#### C00.L7 Registry and manifest types [done]

Goal: Typed registries and the PluginManifest shape (no manager yet). Check: Types compile; registry rejects nothing yet by design.

- [x] C00.L7.S1 Registry for components, systems, actions
- [x] C00.L7.S2 PluginManifest interface

#### C00.L8 State hash and headless runner [done]

Goal: A hash of the world that proves determinism. Check: Seed 1 hash 95abae818554ce40 (seed 1; was 85702291960afb58 before C02.H1 added root RNG and nextId to the hash; seed 2 = 4307f4685fa8d9e9) stable; seed 2 differs; 11 core tests green.

- [x] C00.L8.S1 State hash over components in id order
- [x] C00.L8.S2 Headless script ticks 1000 ticks and prints the hash
- [x] C00.L8.S3 Determinism test

### C01 Data and Map [doing]

- Layer: 1 Data and map. Size: M.
- Goal: JSON schemas and the map format: tiles, walls, entities, zones, routes, floors, objectives, hashes, migration.
- Player lesson: Engine / no player-facing chapter.

#### C01.L1 Map schema v1 [done]

Goal: Map JSON for tiles and walls. Check: Valid map loads; invalid map gives a clear error.

- [x] C01.L1.S1 12 px tiles, 80x50 grid
- [x] C01.L1.S2 Walls as tile runs
- [x] C01.L1.S3 Schema types shared by client and tools

#### C01.L2 Map validator [done]

Goal: Reject bad maps early. Check: Unit tests for out-of-range runs and bad sizes.

- [x] C01.L2.S1 Bounds checks
- [x] C01.L2.S2 Readable error messages with path

#### C01.L3 Map loaded into the world [done]

Goal: A map becomes world data and draws. Check: Browser shows the test room (step 1 done).

- [x] C01.L3.S1 Tile grid into world
- [x] C01.L3.S2 Client loads map JSON

#### C01.L4 Map entities list [todo]

Goal: Maps place assets by id with position, rotation and overrides. Check: A map with two entities validates; bad asset id is reported later by C02.

- [ ] C01.L4.S1 Schema for `entities[]` (asset, at, rot, overrides, id)
- [ ] C01.L4.S2 Unique-id check for named entities
- [ ] C01.L4.S3 Override keys validated against the asset in C02

#### C01.L5 Zones and rooms [todo]

Goal: Named rooms with rules. Check: Zone lookup by tile works; overlapping zone error.

- [ ] C01.L5.S1 Zone schema: name, rect or tile set, public or restricted, light level, roles allowed
- [ ] C01.L5.S2 Tile-to-zone lookup
- [ ] C01.L5.S3 Validator: overlaps and uncovered tiles warning

#### C01.L6 Routes [todo]

Goal: Patrol waypoints as data. Check: Route with pauses validates; unreachable waypoint flagged by C15 later.

- [ ] C01.L6.S1 Route schema: waypoints, pause ticks, loop or ping-pong, floor per waypoint
- [ ] C01.L6.S2 Routes referenced by id from NPC overrides

#### C01.L7 Objectives and level manifest [todo]

Goal: Level data beyond the map. Check: Manifest with objectives and star criteria validates.

- [ ] C01.L7.S1 Objective list schema `{type, params, requires}`
- [ ] C01.L7.S2 Level manifest: map, par time, star criteria, issued gadgets, unlocks
- [ ] C01.L7.S3 Campaign manifest: chapters, order, unlocks

#### C01.L8 Floors in the schema [todo]

Goal: Several floors per map from day one of the format. Check: Two-floor map validates; dangling connector is rejected.

- [ ] C01.L8.S1 `floors[]` with a tile layer each
- [ ] C01.L8.S2 Connector links (stairs, vents, shafts, elevators) by id
- [ ] C01.L8.S3 Validator for dangling and one-way links

#### C01.L9 Versions, hashes and migration [todo]

Goal: Stable content hash and schema versions. Check: Same map gives the same hash; v1 map migrates to v2 in a test.

- [ ] C01.L9.S1 Canonical JSON and content hash
- [ ] C01.L9.S2 `schemaVersion` field and migration functions
- [ ] C01.L9.S3 Fixture test v1 to latest

#### C01.L10 Other schemas [todo]

Goal: Recording and save formats defined early. Check: Round-trip tests for both.

- [ ] C01.L10.S1 Recording schema: engine version, map hash, seed, commands
- [ ] C01.L10.S2 Save file schema skeleton with version

#### C01.L11 Test maps [todo]

Goal: Small maps used by tests only. Check: Maps load in tests.

- [ ] C01.L11.S1 Test room
- [ ] C01.L11.S2 Collision map: walls, table, doorway
- [ ] C01.L11.S3 Two-floor map

### C02 Plugin and Assets [todo]

- Layer: 2 Plugin and asset. Size: M.
- Goal: Plugin manager and AssetDef registry so content is registered data, not hard-coded.
- Player lesson: Engine / no player-facing chapter.

#### C02.L1 Plugin manager [todo]

Goal: Install plugins in dependency order. Check: Tests: bad manifest, missing dependency, duplicate id.

- [ ] C02.L1.S1 Manifest validation
- [ ] C02.L1.S2 Dependency sort by `requires` with semver range
- [ ] C02.L1.S3 Duplicate-id rejection
- [ ] C02.L1.S4 Clear error messages

#### C02.L2 System ordering [todo]

Goal: `System.after` inside a phase (deferred from step 0). Check: Cycle detected; order stable across runs.

- [ ] C02.L2.S1 Resolve `after` once at startup
- [ ] C02.L2.S2 Cycle detection with readable error

#### C02.L3 Component registry with schemas [todo]

Goal: Every component has defaults and a JSON schema. Check: Unknown component in an asset gives a clear error.

- [ ] C02.L3.S1 ComponentType with id, defaults, schema
- [ ] C02.L3.S2 Schema validation function
- [ ] C02.L3.S3 Optional serialize (diff from defaults)

#### C02.L4 AssetDef format and loader [todo]

Goal: Assets are JSON and validated. Check: Bad asset fails with file and field name.

- [ ] C02.L4.S1 AssetDef types and JSON schema
- [ ] C02.L4.S2 Loader for asset files
- [ ] C02.L4.S3 `extends` inheritance with override rules

#### C02.L5 Spawn from a map [todo]

Goal: Map entities become world entities. Check: A map places a `table` asset from JSON; no table code in core.

- [ ] C02.L5.S1 Spawn system from `entities[]`
- [ ] C02.L5.S2 Apply overrides over asset defaults
- [ ] C02.L5.S3 Unknown asset id error names the map entry

#### C02.L6 Editor metadata on assets [todo]

Goal: Palette, footprint, rotatable and param forms are data. Check: Every asset in the test pack passes the editor-metadata schema.

- [ ] C02.L6.S1 Validate `editor` block
- [ ] C02.L6.S2 Param types: number, string, bool, entityRef, enum

#### C02.L7 Content pack skeleton [todo]

Goal: `content-base` package with first assets. Check: Pack loads through the plugin manager.

- [ ] C02.L7.S1 `content-base` package and manifest
- [ ] C02.L7.S2 First asset JSON: table
- [ ] C02.L7.S3 Asset catalog CLI that prints all assets

#### C02.L8 Plugin on and off [todo]

Goal: A feature is switched off by not installing it. Check: Control run without a plugin matches the pre-plugin hash.

- [ ] C02.L8.S1 Install list config
- [ ] C02.L8.S2 Test: run with and without a sample plugin

### C03 Entities and Components [doing]

- Layer: 3 Entity and component. Size: M.
- Goal: Shared data components, occupancy and collision; no behaviour yet.
- Player lesson: Engine / no player-facing chapter.

#### C03.L1 Transform and numeric rules [doing]

Goal: Positions and speeds that stay deterministic. Check: Lint bans `sin`, `cos`, `pow` in sim code; fixed-point helpers tested.

- [x] C03.L1.S1 `transform` with floor (done in step 1)
- [ ] C03.L1.S2 Integer or fixed-point position and speed helpers
- [ ] C03.L1.S3 Lint rule against non-deterministic math in sim packages

#### C03.L2 Solid and occupancy [todo]

Goal: Who blocks movement. Check: Occupancy grid matches the map walls and solid entities.

- [ ] C03.L2.S1 `solid` component
- [ ] C03.L2.S2 Occupancy grid built from the map
- [ ] C03.L2.S3 Grid updates when a solid entity moves or a door changes

#### C03.L3 Collision movement [todo]

Goal: Movers slide along walls without sticking. Check: Test: mover cannot cross a wall or a table; replays identical.

- [ ] C03.L3.S1 Circle against tile collision
- [ ] C03.L3.S2 Slide along walls
- [ ] C03.L3.S3 Collision system in the `move` phase

#### C03.L4 Role and faction data [todo]

Goal: Data components with no behaviour. Check: Components validate and round-trip.

- [ ] C03.L4.S1 `role`, `faction`, `rank`
- [ ] C03.L4.S2 `traits` (vigilance, curiosity, courage, discipline, chattiness)
- [ ] C03.L4.S3 `health` (alive, knocked out, dead)

#### C03.L5 Object data components [todo]

Goal: Data used by later world-rule systems. Check: Components validate and round-trip.

- [ ] C03.L5.S1 `interactable` (range, offered actions)
- [ ] C03.L5.S2 `inventory` (items, keys)
- [ ] C03.L5.S3 `visible` and `noisy`
- [ ] C03.L5.S4 `container`, `wearable`, `pickup`

#### C03.L6 Entity lookup [todo]

Goal: Find entities by name and by tag. Check: Named id lookup and tag query tested.

- [ ] C03.L6.S1 Map-given ids to entity ids
- [ ] C03.L6.S2 `entityRef` resolution after spawn
- [ ] C03.L6.S3 Tag index

#### C03.L7 Component tests [todo]

Goal: One test kit for every component. Check: Defaults fresh per entity; schema rejects bad values.

- [ ] C03.L7.S1 Shared test helper for defaults and schema
- [ ] C03.L7.S2 Serialization size test

## 4. The campaign: 5 chapters x 3 levels


Story, kept light and original: the player is a freelance operative working for an unseen broker. A corporation, "Meridian Hale" (placeholder name, trademark check in C22), is hiding something. Each chapter goes deeper into its buildings. The broker's last message hints that the broker has a reason of their own. Story appears only in short, skippable briefing and debrief cards (C12 and C14); the game is fully playable without reading any.

Star rule used below (default, formula still open, see Open question 2): one star for finishing; two stars for the second goal; three stars for the third goal. "Ghost" means never spotted, no alarm, no kills, no body found. Non-lethal means no kills. Every level has at least one non-lethal and one ghost route.

Gadgets: each level issues its new gadget for use in that level, and the gadget joins the loadout list when the level is cleared.

### C1 "Night Shift"

- **Setting:** a corporate office block after hours. Plain carpet, server floors, a records vault.
- **Objective type:** steal and escape.
- **Mechanics introduced:** move, interact, doors, keycards, locks, lights and fuse box, vision cones, hearing and throwing, take-down, carrying and hiding bodies, uniform. Uses layers C05 to C12; levels built in C16.
- **Gadgets:** lockpick (issued C1-L1, unlocked on clear), knockout (issued C1-L2, unlocked on clear). Throw noise and carry body are free from the start.

| Level | Name | One-line idea | Star 2 | Star 3 |
|---|---|---|---|---|
| C1-L1 | Open Plan | Take the keycard, open the locked records door, grab the data drive and leave. No guards. | Finish under 90 s | Find all 3 hidden data chips |
| C1-L2 | Dead Hours | Two guards patrol a server floor; cut the lights and throw a can to slip past. | No kills | Ghost |
| C1-L3 | Records Vault | Three guards and a vault; knock one out, hide the body, take the ledger and leave. | No kills | Ghost (no body found) |

### C2 "Glass Tower"

- **Setting:** the corporation's glass headquarters: atrium, open floors, HR, a roof pad. Three floors, vents, stairwells.
- **Objective type:** reach and escape.
- **Mechanics introduced:** floors, stairs, vents, civilians as witnesses, disguise, captain questioning, phones and radios, ranged non-lethal tools. Uses layers C08 to C11; levels built in C17.
- **Gadgets:** sleep dart (issued C2-L1), taser (issued C2-L2), smoke (issued C2-L3); each unlocked on clear.

| Level | Name | One-line idea | Star 2 | Star 3 |
|---|---|---|---|---|
| C2-L1 | Stairwell | Two floors, one stairwell and one vent; reach the annex without the stairs guard seeing you. | No kills | Ghost |
| C2-L2 | Dress Code | Take a uniform from a locker and walk the HR floor under a captain's eye to reach the HR office. | Disguise never blown | Ghost, no civilian hit |
| C2-L3 | Switchboard | Cut the phone line, dodge a radio check-in, and escape by the roof pad. | No kills | Ghost under 5 min |

### C3 "Deep Grid"

- **Setting:** the near-future facility under the tower: server halls, coolant plant, camera corridors, a control room.
- **Objective type:** sabotage.
- **Mechanics introduced:** cameras, camera operator, alarms, lockdown, terminals and hacking, tech gadgets, pacing. Uses layers C08 to C11; levels built in C18.
- **Gadgets:** EMP (issued C3-L1); door camera and noise maker (issued C3-L2); radio jammer (issued C3-L3); each unlocked on clear.

| Level | Name | One-line idea | Star 2 | Star 3 |
|---|---|---|---|---|
| C3-L1 | Camera Alley | Blind a chain of cameras with an EMP and reach the coolant panel. | No alarm raised | Ghost |
| C3-L2 | Control Room | Lure the operator away with a noise maker and plant a hack on the grid terminal. | No kills | Ghost under 6 min |
| C3-L3 | Lockdown | Sabotage the pump while a lockdown is running and slip out when the shutters lift. | No kills | Ghost (no alarm after the first) |

### C4 "Gala Night"

- **Setting:** a charity gala in the corporation's showpiece hall: crowds, a stage, a wine room, a VIP suite.
- **Objective type:** target / VIP.
- **Mechanics introduced:** crowds as cover, guest outfit, VIP schedule, bodyguards, capture or eliminate, weapons, lethal scoring. Uses layers C10 and C11; levels built in C19.
- **Gadgets:** silenced pistol (issued C4-L2), melee (issued C4-L3); each unlocked on clear.

| Level | Name | One-line idea | Star 2 | Star 3 |
|---|---|---|---|---|
| C4-L1 | Guest List | Steal an invitation and a guest outfit, mingle, and reach the VIP suite floor. | No kills | Ghost |
| C4-L2 | Schedule | Read the VIP's loop and act when they are alone in the wine room. | Target dealt with, no other kills | Ghost, non-lethal capture |
| C4-L3 | Encore | The target runs for the exit; stop them before the crowd blocks the doors. | Target dealt with, no civilians hurt | Ghost, non-lethal capture |

### C5 "Last Signal"

- **Setting:** a fenced relay station at the city edge, with drones and a cell block, and a broadcast tower. Mixed corporate and facility look.
- **Objective type:** rescue, steal and sabotage in one finale.
- **Mechanics introduced:** drones (or dogs), rescue and escort, multi-step and bonus objectives, scripted events; everything from C1 to C4 in combination. Uses all layers; levels built in C20.
- **Gadgets:** loud gun (issued C5-L1, unlocked on clear). C5-L3 clear unlocks the full sandbox kit.

| Level | Name | One-line idea | Star 2 | Star 3 |
|---|---|---|---|---|
| C5-L1 | Perimeter | Drones guard the fence; slip through with an EMP and timing to reach the gatehouse. | No kills | Ghost |
| C5-L2 | Cell Block | Free the informant and walk them out past guards and drones. | Informant never spotted | Ghost, non-lethal |
| C5-L3 | Last Signal | Steal the master key, sabotage the broadcast and escort the informant out under a timed reinforcement wave. | No kills, informant unharmed | Ghost, under 12 min |

---

## 5. Cross-cutting, every chapter

Run these at the end of every chapter and before every release candidate.

- [ ] X.01 Determinism test: same map, seed and commands twice give the same state hash; cross-engine fixture (Node and Chromium) still matches.
- [ ] X.02 Layering lint: `core` imports nothing; renderers, audio, UI, editor and director never write to the world; `gameplay-*` and `content-*` import no renderer, client or director.
- [ ] X.03 No-director control: every scenario test also passes with the director plugin not installed (always true in v1).
- [ ] X.04 Bot soak: 1000 seeded runs per new level with invariants (chain depth under limit, alert decays, no stuck NPC, events per second under cap, objective and exit reachable); 10,000 per chapter before release.
- [ ] X.05 Recording test: a recording replays to the same hash; a tampered one fails.
- [ ] X.06 Visual and audio off test: state hash equal with renderer, visual layer and audio on or off.
- [ ] X.07 Performance budget: 60 fps on a mid laptop with integrated graphics at full-map zoom; sim tick at most 2 ms for 100 entities and at most 5 ms with a 60-person crowd; first load under 3 MB before the menu; total under 25 MB; save under 100 KB.
- [ ] X.08 Art consistency: every new asset uses the `neon-plan` palette keys, one outline weight, role colour only for people, glow only on people, cones and usable objects; a screenshot of every level is reviewed against the style.
- [ ] X.09 Accessibility: playable by keyboard only and gamepad only; no information carried by colour alone; flashing under 3 per second; options in settings still work.
- [ ] X.10 Save migration: any save format change ships a migration plus a fixture test from the previous version.
- [ ] X.11 Map and level schema migration: any schema change migrates old maps and the editor round trip still passes.
- [ ] X.12 Both play routes: every level has a non-lethal route and a ghost route proven by a bot recording.
- [ ] X.13 Editor palette and validator know every new asset and objective.
- [ ] X.14 Placeholder sound id exists for every new event that deserves one.
- [ ] X.15 Credits and licenses updated for any new third-party file.
- [ ] X.16 Docs: `DESIGN.md` (product decisions), `software-learnings` (technical decisions and failures), this file ticked.
- [ ] X.17 Comments rule: no comment that restates code, types or names; only the non-obvious why.
- [ ] X.18 Git rule: no commit, push or tag by an agent; the owner does those.

---

## 6. Open questions for the user

1. **Dogs or drones?** Brief says "dogs or drones". Recommendation: drones first (fits the near-future look, no scent system), dogs as a later stretch in C10. Which one for v1?
2. **Exact star formula.** Default in this file: 1 star finish, 2 and 3 are per-level goals (no kills, ghost, time, loot). Are stars kept per difficulty or is the best across all difficulties kept? Do hard-mode clears give more?
3. **Gamepad layout.** Proposal: left stick move, right stick aim, A interact, B crouch (toggle), X use gadget, Y swap gadget or throw, LB and RB cycle gadgets, RT fire or throw, LT hold to run (or stick click), Start pause. Confirm or change.
4. **Music source.** Options: CC0 or CC BY libraries; commission a composer; generate procedurally in the browser. Which route, and what budget?
5. **How lethal kills affect score.** Options: a kill removes the "no kills" star only; or each kill also takes time off the ghost star; or kills are free but lose the non-lethal bonus. Do civilian hits count harder than guard kills?
6. **Does the editor ship with floors in v1?** Recommendation: yes, because the sim and the campaign use floors. Confirm.
7. **Knocked-out people.** Do guards wake up on their own (proposal: after 60 to 90 s unless hidden or locked away) or stay down for good? Do sleep darts last longer than a take-down?
8. **Loadout size and gadget use.** Proposal: 2 slots at the start, 3 after C3. Charges per level, or cooldowns, or both?
9. **What counts as caught.** Proposal: an alert guard that reaches you or keeps sight for a short grace time ends the level, instantly restarting. Should hard mode be less forgiving, and easy more forgiving?
10. **Floors on screen.** Show only the current floor with a status strip for the others (proposal), or draw all floors side by side on wide screens?
11. **Game title and chapter names.** Chapter names here are placeholders; "Meridian Hale" is a placeholder company. Pick the final title so the trademark check can run.
12. **Any text at all?** Brief says no story text required. Keep short skippable briefing and debrief cards, or none?
13. **What does the door camera do** when the player already sees everything? Proposal: a stuck-on tripwire camera that pings the player when a door is approached or opened. Alternative: replace it with a different gadget.
14. **Free versus Steam.** v1 is free in the browser. Decide before C28 whether a paid desktop build follows and whether v1 stays free after it.
15. **Save storage.** Browser local storage versus IndexedDB, and whether to offer file export (proposal: yes, always).
16. **Lockpick feel.** Timed hold with noise (proposal) or a small skill mini-game?
17. **Art sources.** Pure code-drawn neon shapes (proposal for v1) or CC0 sprites for furniture? Which font?
18. **Hosting.** Which host and domain for the free browser release, and is offline play wanted?
19. **Player look.** Name, colour and any customisation for the player circle, or one fixed look?
20. **Language.** English only in v1 (proposal), localisation in C32?
