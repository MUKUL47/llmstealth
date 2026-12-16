# Build plan: LLM Stealth, real build

Rule: one feature per step. Prove it (test or bot) before the next. Each step ends with a "done" signal that can be run. The prototype in `prototype/` is not touched and is the control. Design is in `ARCHITECTURE.md`.

Global checks that run from step 2 on and never get turned off:
- **Determinism test:** same map + seed + commands twice gives the same state hash.
- **Layering lint:** `core` imports nothing; renderers and the director never write to the world (dependency-cruiser).
- **No-director control:** every scenario test also runs with the director plugin not installed.

## Phase 1: engine skeleton

### Step 0: Workspace and empty sim
- Goal: repo builds, one test runs.
- Built: pnpm workspace (25-day release age, no install scripts), TS project refs, Vitest, `core` with `World` (own ECS), fixed-tick `Scheduler`, `Rng` (mulberry32, named streams), `EventBus` (cause + hop), command queue.
- Check: unit tests for ECS (ascending query order, deferred destroy), RNG stream independence, bus delivery order.
- Done: `pnpm test` green; a headless script ticks 1000 empty ticks and prints a stable state hash.

### Step 1: Render a room
- Goal: see a flat floor plan.
- Built: `Renderer` interface, `render-canvas2d` (static layer cached offscreen), `client` loop (fixed tick + render interpolation), a map JSON with tiles and walls loaded by `schema`.
- Check: Playwright smoke test screenshot of the test room; manual look against mockup 01.
- Done: browser shows a room with thin walls and room labels.

### Step 2: Plugin manager and asset registry
- Goal: content is registered, not hard-coded.
- Built: `PluginManifest`, dependency sort, duplicate-id rejection, `AssetDef` loader with schema validation, entity spawn from a map's `entities` list.
- Check: tests for bad manifest, missing dependency, asset naming an unknown component (clear error).
- Done: a map places a "table" asset from JSON and the renderer draws a box with its label. No table code exists anywhere in `core`.

### Step 3: Art pack and sprite lookup
- Goal: no raw dots; art is swappable.
- Built: art pack manifest, `art.get(spriteId, state)`, fallback sprite, first `flat-icons` pack (table, door, player, guard drawn as SVG), palette file with tint keys.
- Check: test that a missing sprite id falls back and warns; swapping the pack file changes the look with no code change.
- Done: placed assets draw with pack art; renaming a sprite id shows the fallback box.

### Step 4: Walls as data and collision
- Goal: movement rules exist.
- Built: `transform`, `solid` components, grid occupancy built from the map, collision system in the `move` phase.
- Check: test that a mover cannot cross a wall or a table; replays identical.
- Done: a test mover bumps into walls and the table.

### Step 5: Player moves through an Action
- Goal: first Action and first input adapter.
- Built: `Action` interface and registry, `move_to` action, `keyboard-mouse` input adapter (click to move, WASD), A* on the tile grid, command recorder.
- Check: scripted commands reach a target in the expected tick count; recording replays to the same hash.
- Done: click moves the player around the room; the recording file replays in the headless runner.

## Phase 2: first asset end to end

### Step 6: Door with lock and key
- Goal: prove "new asset = data + at most one action".
- Built: `door`, `lockable`, `interactable`, `inventory` components; actions `open_door`, `close_door`, `lock_door`, `unlock_door`; `keycard` asset; door blocks move and sight via the occupancy layer; events `door_opened`, `door_locked`, `action_refused`.
- Check: tests for locked, wrong key, right key, door closing on someone in the doorway; lint shows `core` unchanged since step 5.
- Done: player takes the keycard, opens the locked door, door sprite changes by state. Door and keycard JSON were added without touching `core`.

### Step 7: Visual layer: tint and first ambient animations
- Goal: colour and life without touching the sim.
- Built: `Visual` data, `AnimKind` registry in `render-canvas2d`, kinds `sway`, `shake`, `pulse`, `alert_ring`; role and state tint rules; render clock separate from the sim clock.
- Check: state hash with the visual layer on equals hash with it off (headless has none); test that animations use no sim RNG (spy on `world.rng`).
- Done: door and player have tints, the player sways idle; nothing in the sim changed.

### Step 8: Light switch, fuse box, lights
- Goal: second system-affecting asset family.
- Built: `light`, `power` components; `switch_light`, `cut_power`, `repair` actions; lighting level per room read by senses later; dark rooms shade in the renderer.
- Check: tests for room dark/light and fuse box cutting a zone.
- Done: player switches rooms dark and light; a lamp pulse and flicker show in the renderer.

### Step 9: Cabinet, body, uniform, document, exit
- Goal: complete the item and object side of the first set.
- Built: `container`, `body`, `wearable`, `pickup`, `objective_item` components; actions `hide_in`, `drag`, `hide_body`, `search`, `wear`, `pick_up`.
- Check: unit tests per action (canDo, cost, emitted events match the declared `emits`).
- Done: player can take a document, drag a body into a cabinet, wear a uniform.

## Phase 3: NPCs and senses

### Step 10: Guard with patrol
- Goal: first NPC, no senses yet.
- Built: `routine`, `mover`, `traits` components, `guard.patrol` behaviour, route entities in the map, door opening on the way.
- Check: guard walks the route for 3 laps identically for the same seed; pause lengths vary per seed (rng stream "ai").
- Done: a guard walks its route and opens doors; the guard asset is JSON using the patrol behaviour.

### Step 11: Vision
- Goal: first sense.
- Built: `Sense` interface, `vision` sense (cone, range, wall and closed-door blocking, light-level scaling), suspicion meter, events `spot`, `sight`, `lost_sight`; renderer overlay for cones.
- Check: scripted scenarios: behind a guard (nothing), in cone (suspicious then alert), through a closed door (blocked), in a dark room (shorter range). Visual on/off hash test repeated here.
- Done: the 4 scenarios pass headless and look right in the browser.

### Step 12: Hearing, noise, throw
- Goal: second sense and first noise source.
- Built: `hearing` sense, `noisy` component, `throw` action with a `can` asset, noise events with loudness, wall and door muffling, `investigate` reaction.
- Check: scenarios for run noise, crouch silence, throw behind a wall.
- Done: a thrown can makes a guard check the spot and return to route.

### Step 13: Brakes and chain limits
- Goal: stop runaway chains before more reactions exist.
- Built: `core/brakes` (hop limit, one reaction per cause, cooldowns, caps), guard states with decay and final "checked, nothing" state, `body_found` reaction.
- Check: chain-depth invariant test; alert always decays to calm within a bound; a body found once alarms once.
- Done: seeded 1000-run soak (bot player) in `headless` passes all invariants with no director.

### Step 14: Replay verify (headless)
- Goal: lock determinism in before more content.
- Built: recording format, `headless` verifier CLI, state-hash checkpoints every 60 ticks, cross-engine trajectory fixture (Node vs Chromium in Playwright).
- Check: a recording made in the browser verifies in Node; a tampered command list fails.
- Done: `verify recording.json map.json` exits 0 for good and 1 for tampered.
- Why here: every later step can now be regression-tested by recordings.

## Phase 4: remaining first-set assets

### Step 15: Telephone and radio
- Goal: communication assets, still data-driven.
- Built: `phone`, `radio` components; actions `use_phone`, `cut_line`, `ring_as_lure`, `radio_call`, `jam`; guards and captain react to ring and call events (calling other guards, with hop limit); visual: phone ring shake and waves, radio waves.
- Check: scenarios: ringing lures a guard; cut line stops a call; jammed radio stops a report.
- Done: both assets are JSON plus actions; ring animation appears only while ringing.

### Step 16: Gun and table
- Goal: prove a "dangerous" asset is just data and actions.
- Built: `weapon` component, `aim`, `shoot` actions, `gunshot` event with large noise radius; table with `cover` / `hide_under` action and `place_item`.
- Check: gunshot scenario wakes guards in range; table hide hides the player from vision.
- Done: a map with a gun and table plays; `core` still has no gun word (grep check in CI).

### Step 17: CCTV camera and civilian
- Goal: sensor asset and non-hostile NPC.
- Built: camera asset (vision sense, sweep animation, on/off, `reports_to` operator or captain), `disable_camera` action; civilian behaviour (work loop, notice, flee, report to nearest guard).
- Check: camera scenario (spot reports to guard; disabled camera does not); civilian witnesses a take-down and reports it.
- Done: both assets are JSON files naming existing components and behaviours, plus one new behaviour for civilian.

### Step 18: Captain and disguise
- Goal: command hierarchy and social stealth.
- Built: `rank` component, `captain.supervise` behaviour, guards accept captain orders (`accepts` list), disguise suspicion and blown rules, `question` action.
- Check: disguised player passes guards at range, gets questioned by captain; blown disguise raises alert.
- Done: all 15 first-set assets exist as data; asset list printed by a CLI matches the plan.

### Step 19: Objectives and a full test map
- Goal: win and lose from data.
- Built: `Objective` interface, `obtain_item`, `reach_zone`, `escape_with`; HUD text from `describe`; the prototype's test map ported to JSON (Vault, document, keycard, exit).
- Check: the planner bot (ported from `playtest/`) wins the ghost route; scripted lose by being caught.
- Done: the mission "take the document and escape" is playable and verified in headless. Compare broad outcomes with the prototype (win rates per strategy), not tick-exact; this is a different sim.

## Phase 5: swappable view

### Step 20: Three.js orthographic renderer
- Goal: prove the renderer swap and meet the three.js preference.
- Built: `render-three` implementing `Renderer` with the same art pack manifest (`model` field optional, falls back to flat sprites on planes), tint and ambient kinds for the supported subset.
- Check: same recording drives both renderers; state hashes identical (they only read); Playwright screenshots of both.
- Done: a switch in the client toggles canvas 2D and three.js with the game running and no sim change.

## Phase 6: director returns (removable plugin)

### Step 21: Director plugin shell with rules backend
- Goal: put the layer back, no LLM yet.
- Built: `director` package: trigger filter (first event: `body_found`), shortlist builder, validator (dry run on a world clone, flood-fill reachability, permanent-change ration), fallback, priority queue and cooldown (L-GAME-21), order commands `source:"director"`, `llmAnswers` recorded in the recording.
- Check: soak test passes with the director on and off; the mock backend picks deterministic options; replay with recorded answers is exact.
- Done: removing the plugin from the manifest list leaves a working game (control run identical to step 19).
- Director plugs in here: reads events from the bus, writes only commands.

### Step 22: LLM backend and tiny net, one event at a time
- Goal: the real answers, measured.
- Built: Haiku backend through the local server (port from `director/`), positional option ids, tiny-net backend ported from `distill/` and retrained on data from the new sim, a trigger enabled per config; then add one trigger at a time (guard missing, power out, door left open, disguise suspected) rerunning soak tests.
- Check: calls per run, latency, validator rejects, agreement with the teacher on held-out situations; recording with LLM answers verifies without network.
- Done: each added trigger passes soak with the director on; replay of an LLM run matches offline.

## Later phases (short)

### Phase 7: Map editor
Palette from `AssetDef.editor`, property forms from component schemas, patrol route and objective editors, solvability check (reachability + planner bot), floors. Output is the same map JSON. Check with round-trip tests (load, save, load, equal hash).

### Phase 8: Beat-your-own-map and server verify
Editor play-test records a run; `apps/server` runs the headless verifier; only a verified map can be published. Map content hash is bound to the recording. Check: tampered recording rejected, replay works across Chrome and Firefox clients.

### Phase 9: Accounts, shared maps, leaderboards
Auth, map CRUD and publishing, per-map leaderboard where score comes from the verified run's objective states and time window, never from the client. Check with API tests and a seeded fake-player load run.

### Phase 10: Tutorials and levels
Tutorial maps with scripted hint objectives, level list, free play sandbox.

### Phase 11: Art upgrade
Second art pack (rendered top-down sprites from Kenney Furniture Kit and Quaternius characters, CC0, plus game-icons.net SVGs, CC BY 3.0 with credits), more ambient kinds, theme palettes. Only art files and manifests change.

## Decision points for the user
- Renderer first: Canvas2D (recommended) or three.js ortho from step 1.
- Own ECS (recommended) or bitECS.
- Package name and folder (`game/` provisional).
- Floors: keep a `floor` field in the data model from the start, always 0 (recommended), editor support in Phase 7.
