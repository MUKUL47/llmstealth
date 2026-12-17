# Missions, objectives and stars

Source: `game/packages/missions/src/` (definition.ts, run.ts, plugin.ts), `content/story/levels/*.json`, `content/story/missions/harbour-4.json`, `game/tools/maps/*.design.json` (objective params, onObjective), `content/design/scoring.json` (star kinds). Rulings: DESIGN.md 2026-12-16 (per-level star variants, owner answers), 2026-12-17 (integration rounds 2 and 3, campaign bible, gameplay round 3).

## Mission

A mission is one contract: a briefing, a list of objectives, 3 stars, a par time, a fee, an ending debrief. Missions run on a seeded, deterministic sim; the run clock starts when the briefing closes.

## Objective types

| Type | Completes when | Used in |
|---|---|---|
| steal | the named item is picked up (in the named zone) | prologue (stub book), c1-l1 (drive), c1-l2 (access log), c1-l3 (ledger, memo) |
| escape | an exit is used with the required items; names one target exit or a list (`params.targets`, any of them counts; the first is the planned exit) | every level; c1-l3 accepts the van or the yard gate, which the facility clock enables one at a time |
| interact / read | a target is used or read | prologue optional (backup log) |
| reach | a zone is entered | written levels |
| count steal | n items of a kind (chips x3) | c1-l1 optional |

Planned types (owner approved, campaign bible): photograph, plant, eavesdrop, noTrace (copy and put back), swap, tail, extract (isolate and return), escort, broadcast; plus a hold-out and ending exits. Timed windows are now built as facility-clock steps (see facility-clock.md).

Objectives can be optional and can require earlier ones. Using an exit before the objectives an escape requires emits `objective_blocked` (escape objectives only) and the HUD toasts "Not yet: <objective>". Taking a key objective can be a short hold (Dead Hours: the log is 1.5 s). Level hooks (`onObjective`) can disable an exit or post a guard for a set time, at one of several spots picked per run (Dead Hours: the landing locks; Marrow holds one of 2 spots for 45 s; Pike stands the service door for 40 s). A facility-clock step with `on: objective_done` does the same job in levels with a clock. Missing a timed exit never fails a mission (owner, c1-l3: missing the van is still a clear by the gate, no star lost).

## Run facts

Every run's result carries facts and stats that badges, remarks and debriefs read: `noticed`, `kills`, `civiliansHarmed`, and since c1-l3 `rollCallsMissed` (roll-call answers missed by a downed guard), `openedEarly` (vault opened before its clock step), `missedVan` (left after the van exit closed), `exitUsed`, and `objectiveTick.<id>` (the tick each objective completed).

## Failure

Caught = the run fails (touch by a chasing guard, never inside the 0.4 s reaction beat). Easy and Normal offer a rewind to the last calm moment instead of a restart (3 charges on Normal; see rewind.md); Hard restarts. Missions over 6 minutes restart from their last safe-room checkpoint (not on Hard).

## Stars

Up to 3 per level: star 1 is finishing; the level picks exactly 2 more.

| Kind | Condition |
|---|---|
| finish | completed |
| ghost | no spot, no alarm, no body found, no kills, no reflex takedown (witnesses and notices don't count) |
| nonLethal | no kills |
| unseen | no spot and no civilian witness |
| time | finished within n seconds |
| noAlarm | no alarm raised |
| allOptional | every optional objective done (at least one exists) |

Planned: "left as found" (c1-l1 rework: every door, light and moved item back to its start state, checked by a trace ledger), "no body found", "photograph the vent route".

One best-stars record per level across difficulties, plus a "hard clear" badge. Stars only accumulate. A rewind on Normal costs the ghost star (unless the "rewinds keep stars" assist is on; assisted runs get a stamp).

Badges (built in the cleanup round): per-level data in the story level files (`badges[]`), each with `when` conditions on run stats (`stat`, `op`, `value`) and/or a `used` list (interactions such as `breaker-ups:cut`). Earned only on won runs, kept in the save (they only accumulate), shown on the debrief and the level select. The debrief also shows "Noticed N".

| Level | Badges |
|---|---|
| prologue | Never noticed, Clean hands (no kills, no civilian harmed) |
| c1-l2 | Lights out (used breaker B3's cut), Never noticed |
| c1-l3 | Never noticed, On the count (rollCallsMissed 0), Before four (ledger taken before 04:00, objective tick 1-3999) |

## Opportunities and intel

Readable notes give route hints, codes and opportunities. Field intel unlocks on the dossier card when found. At least one opportunity note per level (critic round 2).

Leads (built in the cleanup round): an opportunity note can carry a `lead` (`text`, `pin` = a map entity, `pinLabel`). Reading it adds a map pin on that device and a line in the leads list on the Tab view. Leads so far: prologue (harbour-4) note-kettle (Kestle leaves the side door about every 90 s); c1-l1 note-supply-door (the records door sticks); c1-l2 note-breaker (B3 blacks out the hall 30 s); c1-l3 note-vending (Teague's full minute before 03:55) and note-breaker (the stacks breaker; Lowell fixes it before 03:55). The shipped prologue map (harbour-4b) has no lead yet: note-kettle stays off it (no kettle timer there); story was asked for a lead on note-side-door.

## 3D translation

Engine-agnostic. 3D needs: objective markers in world space (diamond plus distance) and at the screen edge, a map screen with pins, physical objective items (see asset-inventory.md), and exits as real doors, stairs, vans and lifts.
