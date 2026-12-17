# c1-l3 Records Vault: build-ready concept (mission director, 2026-12-17)

Contract HO-0103, chapter 1 "Night Shift", client Pellam & Strand. Play order: Prologue → Open Plan → Dead Hours → **Records Vault** → c2-l1.

This file holds the build spec. It replaces the summary in CAMPAIGN-BIBLE.md (sections 5 and 8) wherever the two differ.

Hook: **"The lock opens at four."** The vault opens itself at 04:00, the shift changes at 03:55, and the van leaves at 04:10. You read the clock, and the clock moves the people.

Sources used:
- content/story/levels/c1-l3.json (the briefing, items, stars, pay, remarks);
- characters g-sable, g-teague, g-lowell;
- chatter ch1-server-vault (the exchanges `roll-call`, `handover`, `locker-14`);
- documents.json (ledger, memo, haskett-locker, note-vending);
- content/story/LEDGER.md (row HO-0103);
- the engine as built: radio roll calls in npc/escalation.ts, checkpoints in headless/checkpoint.ts, `onObjective` and route data in the c1-l2 sidecar, and scoring.json.

---

## 0. Sign-off against the bible's uniqueness checklist (section 2)

- [x] **Hook a player would retell:** "the one where the vault opens by itself while the guard stands at it, and you have to be in the van by ten past."
- [x] **The verb differs from the last 2 missions,** and the triple is unique:
  - Before it: Open Plan is no-trace; Dead Hours is steal, out by another exit.
  - Here: steal in a timed window, a schedule-driven structure, and 3 guards whose routes change on the clock.
- [x] **One new system:** the facility clock (E1). **No new tool**: the knockout was issued in Dead Hours.
  - Tested hard: takedowns (now they cost something), light (the dark stacks), circuits (the stacks breaker).
  - No preview.
- [x] **Silhouette and opening are new:**
  - Silhouette: a T, with a basement bar over a dock-yard stem.
  - Opening: inside a parked van, doors ajar, a driver smoking 6 tiles away. No built map opens in a vehicle.
- [x] **The cast dynamic is new:** a supervisor who runs the clock (roll calls, signing), a rover who gives up on a vending machine, and a desk guard afraid of the dark. It is not a veteran + rookie pair. Each has one trait that changes play (section 4).
- [x] **Golden path plus 2 alternates** (quiet, clever, loud): section 2.
- [x] **The memorable moment comes from the systems:** the 04:00 step unlocks the door while Sable's own route has him standing at it, checking his watch.
- [x] **A story beat that moves the chapter:**
  - The chapter-1 twist: the ledger's …0417 rows match Open Plan's taped slip.
  - The Haskett payoff: locker 14 is taped.
  - At least 2 notes are story and route hint at once: the vending note gives Teague's "full minute", and the time-lock note says "Sable signs for it".
- [x] **A new director use:** after a missed roll call, the director picks who searches and where; the rules pick the step. The last mission used power_out restore and hold.
- [x] **Inspiration named, nothing copied** (section 1 flow references).
- [x] **Engine needs listed:** E1 (clock), E5 (override console), CP (checkpoints, built), route sets (part of E1).
- [x] **The exit is not a repeat:** the departing van, or the yard gate on foot after it leaves. The last 2 missions used stairs.
- [x] **Over 6 minutes, so it has a checkpoint:** the stack aisles (1).
- [x] **Story threads (bible 1d):**
  - Uncounted: "G. Haskett · locker cleared, leave indefinite".
  - Other operative: none here.
  - Money matches LEDGER.md HO-0103: remitted 19,200, paid max 9,500.

---

## 1. Beat sheet (about 7 minutes; facility time runs 3x, so 1 facility minute = 20 s)

Flow reference (the bible's, reused):
- *Payday 2*, a bank heist played in stealth: each takedown has a hidden price (the radio), a timer forces you to commit, and the van is the finish line.
- *Metal Gear Solid V*, an outpost at shift change: the world has a schedule you can learn.
- We take pacing only. No loot bags, no drills, no masks.

| Beat | Real time | Facility time | What happens |
|---|---|---|---|
| Arrival and scout | 0:00–1:40 | 03:50–03:55 | Spawn in the van, rear doors ajar. **Safe:** the van. Watch the driver turn between the ramp and the gate every 20 s. The HUD strip shows "Roll call 03:51:30 · Shift change 03:55". Up the dark staff stair to the locker room (Haskett's taped locker 14 is in plain view), then into the stacks while Teague stands his full minute at vending machine 2. **Safe, checkpoint:** the stack aisles. |
| First test | 1:40–2:40 | 03:55–03:58 | **Shift change.** Sable and Teague swap lines at the desk (the `handover` exchange, 12 s). Lowell leaves the desk for a chair in the vault anteroom, and Teague starts sweeping the stacks with no machine stop. The stacks stop being safe: cross the lit cross-aisle band on Teague's sweep and slip into the dark north service passage. |
| Escalation | 2:40–3:20 | 03:58–03:59:30 | Hide in the passage cabinet beside the anteroom's west door. Peek under the door: Lowell in his chair under the lamp, the vault dial creeping. Roll call 3 passes; if anyone is down, his missed answer starts the cost here. |
| Climax (peak) | 3:20–3:50 | 03:59:30–04:01 | Sable walks up and stands at the vault door, checking his watch. **04:00:** the lock clunks open on its own and the vault lights come on. Sable sends Lowell to the desk ("Lowell, desk."), signs the vault log inside for 15 s, and leaves at 04:00:45. |
| Twist | 3:50–4:40 | 04:01–04:04 | Into the vault: the **ledger**, "Tern Works · maintenance · in", account TW …7710. Its rows read Tidewell facilities cheques 447-450 = 19,200, then Pellam & Strand a/c …0417, three times, the last "pending". If Open Plan's slip was taped whole, Tally's aside matches …0417: the client feeds Tern Works. Optional: the memo in Sable's mesh cage, while he walks his roll call. |
| Exit | 4:40–6:40 | 04:04–04:10 | Back along the passage, timing Teague's sweep (or cut the stacks breaker so he walks off to fix it). Then the locker room (Haskett's locker, with its aside), the staff stair and the yard behind the crates. At 04:05 the driver gets into the cab, so his watch ends. Engine at 04:09:30 (warning); **in the van by 04:10**. Complication: roll calls at 04:03:30 and 04:06:30. If anyone is down, the dock shutter at the top of the ramp drops, and the stair is the only way. |

The pacing rule holds:
- The first tense space comes within 60 s (the yard, under the driver's turn).
- The peak sits at about 55–60% of a careful run and 70–80% of a fast one.
- The exit leg has one fresh complication (the roll call and the dock shutter) and one known safe spot (the locker room lockers).

---

## 2. Layout in words (36 x 26 tiles, a T)

**Basement (the bar, 36 x 13, north).** West to east:
- **Record stacks (14 x 9, west).**
  - Three parallel north-south aisles between tall shelves that block sight.
  - One east-west **cross-aisle** at mid-height, lit by a lamp on the stacks circuit: a 1-tile band of light across all 3 aisles, and the risky crossing.
  - Aisle ends are dark.
  - A dead-end **nook** at the north end of the middle aisle holds a cabinet (a hiding spot, and the takedown spot).
  - The **stacks breaker** is on the wall at the north end of the east aisle.
  - **Vending machines 1 and 2** stand at the south-east mouth; the glow lights 2 tiles.
  - One shelf gap on the east side is a 1-tile **keyhole** onto the desk (the player's vantage).
- **Locker room (8 x 4, south-west, under the stacks).**
  - A row of staff lockers. Two can be used for hiding or a body; locker 14 (G. HASKETT) is taped and can't be used.
  - It opens north into the stacks and south onto the staff stair.
- **North service passage (1 x 16, along the north wall).** Dark. It runs from the stacks' north-east corner to the anteroom's west door (a shut door you can peek under), with a cabinet 2 tiles before the door.
- **Security desk (6 x 5, centre, at the top of the ramp).**
  - Desk lamp, and the **vault override console** (E5).
  - The sightline covers the ramp top (5 tiles) and the corridor mouth.
  - A blocked service lift is set dressing.
- **Sable's cage (5 x 4, east of the desk).** Wire **mesh** walls, see-through both ways and solid. The radio base and the memo are on its desk, under its own lamp.
- **Vault corridor (6 x 2).** From the desk to the anteroom, lit on the stacks circuit.
- **Vault anteroom (4 x 6).** Lit on the stacks circuit. Lowell's chair (late routes) faces the corridor. The **vault door** carries a visible dial.
- **Vault (5 x 8, east end).** Dark until 04:00; its lights come on with the lock. The ledger sits on the back shelf.

**Ramp (4 x 3, centre).**
- It links the desk to the yard, lit at the top.
- A **roll shutter** at the top (`door-ramp-shutter`) is open, until the clock drops it.

**Staff stair (2 x 5, west).** Dark. It links the locker room to the yard's west end, beside the van.

**Dock yard (the stem, 18 x 10, south).**
- A **canopy** band along its north edge.
- The **van** (3 x 4, rear doors facing west, spawn inside) parks at the west end, by the staff stair.
- Crates give cover from the stair to the van.
- The **driver's spot** is under the canopy lamp in the middle, facing the ramp or the gate, turning every 20 s.
- The **yard gate** (3 wide) is at the east end under a floodlight. It is chained until the van drives out at 04:10.

**Light and dark.**
- Dark: the van's shadow, the staff stair, the locker room, the stack aisles away from the cross-aisle, the north passage, and the vault before 04:00.
- Lit: the canopy lamp, the gate floodlight, the ramp top, the desk, the cage, the corridor and the anteroom (the last two on the stacks circuit), and the vault after 04:00.
- Cutting the stacks breaker darkens the cross-aisle, the corridor and the anteroom.

**Hiding spots (5, each at a decision point):**
- the van;
- the nook cabinet;
- the passage cabinet (waiting for four);
- the 2 usable lockers (bodies, and the exit leg).

**Lures and pickups:**
- 1 coin in the van (a throw at machine 2 makes Teague look for "his" coin);
- 1 can on the crates.

**Entries:** two from the yard, each with its own cost:
- the ramp: lit, fast, straight to the desk's sightline;
- the staff stair: dark, slower, and the way to the stacks.

**Exits:**
- `exit-van`: interact at the rear doors. Enabled until 04:10.
- `exit-gate`: on foot through the yard gate. Enabled from 04:10.

**Routes:**
- **Golden (quiet, reads the clock, no takedown, ghost possible):**
  1. Van, staff stair, locker room, stacks (checkpoint) during Teague's vending minute.
  2. On the shift change, cross on Teague's sweep into the north passage.
  3. Wait in the passage cabinet through the 04:00 step until Sable leaves (04:00:45).
  4. Take the ledger.
  5. Back out by the passage, stacks, lockers and stair; the driver is in the cab from 04:05; into the van by 04:10.
  - About 6:00–6:40.
- **Alternate 1 (clever, early, no takedown):**
  1. Before 03:55, during Teague's vending minute, cut the stacks breaker. Lowell is the fixer before the shift change: he leaves the desk and walks the dark stacks to the breaker, slowly, with a torch, taking about 30 s.
  2. Hold the override console for 4 s, and the vault opens early.
  3. Take the ledger.
  4. Out by the ramp while the desk is empty, and into the van.
  - It is tight. Sable's loop checks the anteroom about every 50 s. An early-open vault is "not on my sheet": he searches (suspicious, not an alarm), and the 04:00 step becomes a no-op. About 2:30.
- **Alternate 2 (loud):**
  1. Knock out Sable in his cage during his roll-call pause, and hide him in a locker.
  2. The next roll call (control calls the net) gets no answer from him. After the grace, Teague reports him missing. The clock's trigger steps fire: the alarm tier rises one, and the dock shutter drops.
  3. Lowell is not sent away at 04:00 (there is no Sable to send him), so he must be lured off with the breaker or taken down too (a second missed call).
  4. Leave by the staff stair to the van, or, once the van has gone at 04:10, through the gate on foot.

**Sightlines that matter:**
- From the van's rear doors you see the yard, the driver's back (half the time) and the ramp mouth.
- From the stacks' keyhole you see the desk.
- Under the anteroom's west door you see the dial, Lowell and Sable.
- Through the cage mesh, Sable watches the corridor.
- Nothing sees into the north passage.

---

## 3. The new system: facility clock (E1)

### 3a. Behaviour

One clock per mission, defined in the level's design sidecar. It runs on sim ticks, so it is deterministic, rewindable and checkpointable. It holds an ordered list of steps. Each step fires at a facility time, or on a trigger, and applies one consequence from a fixed set. Labelled steps show on a HUD strip ahead of time. Unlabelled steps are hidden.

### 3b. Data (sidecar `clock` block; schema in packages/schema)

```json
"clock": {
  "start": "03:50",
  "ticksPerMinute": 400,
  "hud": { "show": 2, "warnSeconds": 10 },
  "steps": [
    { "id": "roll", "at": "03:51:30", "every": "00:03:00", "until": "04:09:30", "do": "roll_call", "label": "clock.rollCall" },
    { "id": "shift", "at": "03:55", "do": "swap_routes", "set": "late", "exchange": { "id": "handover", "at": "desk" }, "label": "clock.shift" },
    { "id": "sable-watch", "at": "03:59:30", "do": "guard_post", "guard": "guard-sable", "at": { "x": 0, "y": 0 }, "face": 0, "seconds": 75 },
    { "id": "lock", "at": "04:00", "do": "unlock", "target": "door-vault", "open": true, "lights": "circuit-vault", "label": "clock.vault" },
    { "id": "lowell-desk", "at": "04:00:15", "do": "swap_routes", "guards": ["guard-lowell"], "set": "vault-open" },
    { "id": "cab", "at": "04:05", "do": "swap_routes", "guards": ["civ-driver"], "set": "cab" },
    { "id": "van", "at": "04:10", "do": "disable", "target": "exit-van", "then": [ { "do": "enable", "target": "exit-gate" }, { "do": "remove", "target": "civ-driver" } ], "warnAt": "04:09:30", "label": "clock.van" },
    { "id": "dock", "on": { "event": "guard_missing" }, "delay": "00:00:30", "once": true, "do": "lock", "target": "door-ramp-shutter", "label": "clock.dock" },
    { "id": "sable-missing", "on": { "event": "guard_missing", "missing": "guard-sable" }, "once": true, "do": "raise_tier" }
  ]
}
```

The coordinates above are placeholders for the levels team.

**Fields:**
- **Clock:**
  - `start`: the facility time at tick 0.
  - `ticksPerMinute`: 400 here, so 1 facility minute = 20 s at 20 Hz.
  - `hud.show`: how many labelled steps the strip shows.
  - `hud.warnSeconds`: the default warning lead.
- **Step:**
  - `id` (unique).
  - Exactly one of `at` (facility time "HH:MM[:SS]") or `on`.
  - `on`: `{event, ...payload filters}`. Accepted: `guard_missing`, `alarm_raised` (with `minTier`), `objective_done` (with `objective`), `body_found`, `power_cut`.
  - `delay`: the facility time after the trigger.
  - `every` + `until`: repeat.
  - `once`: default true for `on`.
  - `do`: one consequence (below), plus `then`: further consequences in the same tick.
  - `warnAt` or `warnSeconds`: emits `clock_warn`.
  - `label`: a strings key; an absent label means hidden.
- **`do` set (closed; the schema rejects anything else):**
  - door and exit state: `open`, `close`, `lock`, `unlock`, `enable`, `disable`;
  - NPC routes and posts: `swap_routes` (`set`, optional `guards`, optional `exchange`), `guard_post` (the same shape as today's `onObjective guard_post`);
  - NPCs on and off the map: `spawn`, `remove`;
  - alarm and radio: `roll_call` (runs the existing radio roll call now), `raise_tier`;
  - power and light: `light_ramp`, `cut_zone`, `light_pulse`;
  - sound: `cue` (audio only).
- **Events (added to docs/EVENTS.md and the catalog):**
  - `clock_step {clock, step, tick, label?, skipped?}`. `skipped` is true when the state is already reached, for example a vault opened early by the override.
  - `clock_warn {step, tick, inTicks}`.

### 3c. What it reuses (no new subsystems)

- **Radio roll call:** npc/escalation.ts `radioChecks`.
  - The level sets `checkIn.everyTicks: 0`, so the clock owns the timing, and `roll_call` calls the roll now.
  - Missed answer, grace, `guard_missing`, the partner searches: all unchanged.
  - **The cost of a takedown is now visible:** the strip shows when the next roll call lands.
- **Route sets:** the sidecar's routes gain a `set` tag (`early`, `late`, `vault-open`, `cab`). `swap_routes` switches each guard's active route through the npc order port, as `onObjective` posts do today.
- **`onObjective` (E0):** it becomes a clock step with `on: {event: "objective_done"}`. Keep the old key as an alias.
- **Alarm tiers:** `raise_tier` uses the existing escalation tiers. Triggers read `alarm_raised`.
- **Doors and exits:** world-rules `interactable.enabled` and lockable state. The night locks in Dead Hours are the same thing.
- **Circuits:** `lights` on a step, and the stacks breaker with its fixer (Dead Hours' power_cut and restore, with the fixer walking).
- **Chatter exchanges:** `exchange` plays an authored two-person exchange at a place.
- **Checkpoints and rewind:** the clock state (next step index, pending delayed triggers, fired `once` set) lives in world state, so the checkpoint snapshot and rewind restore it.
- **E5 override console:** `triggerFrom` on `console-vault`. A 4 s hold unlocks `door-vault`; the later `lock` step emits `skipped`.

---

## 4. Cast (from content/story)

- **Sable** (g-sable): supervisor, by the book, writes everything down.
  - The early and late routes are the same: cage → desk → anteroom check → cage, about 50 s, with a 6 s stop at the radio base on each roll call.
  - At 03:59:30 he walks to the vault and watches it open. He sends Lowell to the desk, signs inside for 15 s, and leaves at 04:00:45.
  - His trait in play: anything off his sheet (an early-open vault, a moved memo) makes him suspicious. His count is the clock's cost.
- **Teague** (g-teague): rover, lazy, a snacker.
  - Early: a slow stacks loop with **a full minute at machine 2** (the vending note says so). That minute is the safe window in the stacks.
  - Late: he sweeps the stacks with no stop, and he is the breaker's fixer after 03:55 (about 12 s away).
  - Trait in play: a thrown coin near the machines makes him check for "his" coin.
- **Lowell** (g-lowell): desk, nervous, new, **afraid of the dark**.
  - Early: the desk post (3-tile leash). He is the breaker's fixer before 03:55, walking the dark stacks slowly with a torch (about 30 s).
  - Late: the anteroom chair "by the vault". If the anteroom goes dark, he retreats to the lit desk until the lights return.
  - 04:00:15: sent to the desk.
- **The van driver** (civilian witness; **name and character file needed from the story team**): on a timer. One cigarette per stop, turning between the ramp and the gate every 20 s. Into the cab at 04:05. He reports anything he sees.
- **Haskett payoff:**
  - Locker 14 in the locker room: "Locker 14, G. HASKETT. Emptied. Taped: leave indefinite." It lies on every route out.
  - Its aside: "Someone signed his stubs early. Someone cleared him late."
  - The memo's footer: "G. Haskett: leave extended, indefinite, per Tern Works maint."
  - He is the uncounted line, and page 1 of the chapter-5 file.
- **The chapter-1 twist:** the ledger rows (documents.json `ledger`) carry "Pellam & Strand, a/c ...0417" three times. The player matches …0417 against Open Plan's taped torn slip ("FROM: client account ending 0417"). Neither Lantern nor the debrief states it (story critic rule). LEDGER.md HO-0103 is the money truth.

---

## 5. Difficulty, par, stars, badges

- **Band:**
  - Tuning aim at 40 seeds: ghost 60-75 / normal 25-40 / reckless under 8 (bible section 3c).
  - Test band at 10 seeds, the same form as Dead Hours: ghost 50-85 / normal 15-50 / reckless 0-10.
  - Reckless is held down by design. The vault is locked until 04:00 or the override, so a sprinter has to wait. An alarm drops the dock shutter, so the lit ramp is not a straight way out.
- **Ghost win time:** at least 112 s (1.2 x Dead Hours' 93 s). The lock alone makes the golden path take more than 200 s.
- **Par:**
  - Ghost median x 1.2, written by `c1-soak.mjs c1-l3 40 --write`, capped at 400 s (the van).
  - Expected about 380-430 s, then capped at 400.
  - Par shows after the first clear. The time row counts only on unspotted runs.
  - **Checkpoints are driven by par** (`usesCheckpoints(par > 360)`). If par comes out at 360 s or less, checkpoints switch off: see the engine acceptance below.
- **Stars and pay (level file, LEDGER-consistent):**
  - Star 1: finish (fee 5,500).
  - Star 2: nonLethal (+1,500).
  - Star 3: ghost, "Never spotted, no body found" (+2,500).
  - Paid max 9,500. Remitted 19,200.
- **Badges:**
  - The existing "never-noticed" applies.
  - Proposed level badges (owner question 3):
    - **"On the count":** every roll call answered, so no `radio_check` was missed;
    - **"Before four":** the ledger taken before 04:00.

---

## 6. Build split (each part: files, acceptance)

Code rule for every brief: comment only the non-obvious why.

**Engine (facility clock E1 + E5 + wiring). Owner: tech.**
- Files:
  - packages/schema/src/level.ts (the `clock` block, route `set`, closed `do` set);
  - a clock plugin in packages/world-rules (doors, exits, lights, tiers);
  - packages/npc (`swap_routes`, `roll_call` → `radioChecks` now, `guard_post` from the clock, Lowell's dark-retreat);
  - packages/client and render (the HUD clock strip: facility time + the next 2 labelled steps + warn pulse);
  - packages/headless (load the sidecar clock);
  - packages/bots (wait at a door that a clock step opens; a c1-l3 preset);
  - packages/missions (the escape objective accepts either exit);
  - docs/EVENTS.md (`clock_step`, `clock_warn`).
- Acceptance (new headless/test/facility-clock.test.ts, plus the existing suites green):
  1. Steps fire on the exact tick (03:55 → tick 2000 at `start` 03:50, 400 ticks/min). `every`/`until` repeats are exact.
  2. Same seed, same event log, across 3 runs.
  3. Rewind and a checkpoint restore bring back the clock (next step, pending delays, fired `once`).
  4. An `on` trigger with `delay` fires once. A `guard_missing` filter on `missing` works.
  5. `swap_routes` changes the active route on the tick. Behaviour-over-time: every guard reaches every waypoint of each set within 2 loops.
  6. With `checkIn.everyTicks: 0`, the only roll calls are the clock's.
  7. The HUD helper returns only labelled steps, in order. Hidden steps never show.
  8. The schema rejects an unknown `do` and a step with both `at` and `on`.
  9. The override (E5) opens the vault early, and the `lock` step then emits `skipped: true`.
  10. c1-l3 has checkpoints on: the tracker is enabled for it. If par is 360 s or less, add a level `durationSeconds` override, or key `usesCheckpoints` on it.

**Levels (map + sidecar). Owner: levels.**
- Files: game/tools/maps/c1-l3-gen.mjs, c1-l3.design.json (layout, the clock as in 3b, route sets, circuits, hiding spots, pickups, notes, purposeByAsset, band, par), game/maps/c1-l3.json, the soak preset.
- Acceptance:
  - The map validates.
  - headless/test/c1-l3.test.ts:
    - the vault is locked before tick 4000 and open after it;
    - `exit-van` is off after tick 8000, and `exit-gate` is on;
    - the stacks breaker sends Lowell before 03:55 and Teague after;
    - Lowell retreats from the dark anteroom;
    - the dock shutter drops 30 s after `guard_missing`;
    - the stack aisles zone is tagged `safeRoom`.
  - route-slack-c1-l3 (golden, early override, loud): each wins at least 17/20 variants.
  - soak-band-c1-l3: at 10 seeds, 50-85 / 15-50 / 0-10.
  - The sidecar soak block and par are written by `c1-soak.mjs c1-l3 40 --write`.

**Story. Owner: story.**
- File: content/story/levels/c1-l3.json.
  - `escape` text: "Leave: the van before 04:10, or the gate after".
  - The roll-call wording becomes **every three minutes**: Sable's calm line "Roll call. Every minute.", and the `roll-call` item note "a tick every minute".
  - `cast` map: guard-sable, guard-teague, guard-lowell, civ-<driver>.
  - 3-5 Lantern radio lines (verbs, never answers).
  - `itemNames`.
  - `debriefBy` for "early" (opened before four) and "gate" (missed the van), if the engine exposes those facts.
- New: characters/civ-<driver>.json, with a name, one trait line and a voice.
- chatter/ch1-server-vault.json:
  - check that `handover` fits 03:55 at the desk (Sable and Teague);
  - add a 04:00 two-liner ("Lowell, desk." …);
  - add Lowell's late lines ("by the vault").
- strings: the clock labels `clock.rollCall`, `clock.shift`, `clock.vault`, `clock.van`, `clock.dock`.
- Acceptance: `node content/story/validate.mjs` at 0 errors; every itemNotes id exists in the map; every clock label exists in strings.

**Audio. Owner: audio.**
- File: content/audio/sounds.json (+ SOUND.md):
  - the shift-change buzzer (basement-wide);
  - the time-lock dial whirr (on `clock_warn`) and clunk (map-wide);
  - the vault lights coming on;
  - the roll-call squelch (exists on `radio_check`);
  - the van engine start at 04:09:30 (muffled in the basement);
  - the gate chain at 04:10;
  - the vending hum and the "coin eaten" clunk;
  - the breaker thunk.
  - Every one gets a caption, e.g. "[the vault lock clunks open]".
- Acceptance: audio tests map `clock_step` and `clock_warn` (by step id) to cues and captions.

**Art. Owner: art.**
- Assets in packages/content-base + icons:
  - `vehicle.van` (3x4, rear doors interactable, hide inside, exit);
  - `door.vault` (2 wide, dial, locked/open states);
  - `partition.mesh` (solid, see-through);
  - `shelf.tall` (records);
  - `vending.machine` (glow, lure target);
  - `locker.row` (hide; taped variant for 14);
  - `shutter.roll` (door variant);
  - `gate.chain`;
  - a canopy overlay.
- The HUD clock strip: tokens and a mock for owner approval.
- Acceptance: `spawnMap` accepts every asset; a whole-map shot and the HUD strip shot are posted for review.

---

## 7. Owner questions

1. **Facility time runs 3x** (1 facility minute = 20 s), so 03:50 → 04:10 fits about 7 minutes, and Sable's "every minute" lines become "every three minutes". *Recommend YES.*
2. **Missing the van is still a clear.** The gate opens at 04:10, and you walk out with no star lost for it, because the alarm and body stars already price the loud route. *Recommend YES.*
3. **Two level badges, "On the count" and "Before four"** (small missions change). *Recommend YES, low priority.*

Mission-director change, no owner question needed: the golden path no longer needs a takedown, because the clock is this mission's lesson. The takedown becomes the loud alternate, with its cost shown on the roll-call strip.
