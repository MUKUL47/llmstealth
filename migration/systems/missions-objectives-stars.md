# Missions, objectives and stars

Source: `game/packages/missions/src/` (definition.ts, run.ts, plugin.ts), `content/story/levels/*.json`, `content/story/missions/harbour-4.json`, `game/tools/maps/*.design.json` (objective params, onObjective), `content/design/scoring.json` (star kinds). Rulings: DESIGN.md 2026-12-16 (per-level star variants, owner answers), 2026-12-17 (integration round 2, campaign bible).

## Mission

A mission is one contract: a briefing, a list of objectives, 3 stars, a par time, a fee, an ending debrief. Missions run on a seeded, deterministic sim; the run clock starts when the briefing closes.

## Objective types

| Type | Completes when | Used in |
|---|---|---|
| steal | the named item is picked up (in the named zone) | prologue (stub book), c1-l1 (drive), c1-l2 (access log) |
| escape | an exit is used with the required items; can name a target exit | every level |
| interact / read | a target is used or read | prologue optional (backup log) |
| reach | a zone is entered | written levels |
| count steal | n items of a kind (chips x3) | c1-l1 optional |

Planned types (owner approved, campaign bible): photograph, plant, eavesdrop, noTrace (copy and put back), swap, tail, extract (isolate and return), escort, broadcast; plus timed windows, a hold-out and ending exits.

Objectives can be optional and can require earlier ones. Level hooks (`onObjective`) can disable an exit or post a guard for a set time when an objective completes (Dead Hours: the landing locks; Marrow stands at the empty rack for 30 s).

## Failure

Caught = the run fails (touch by a chasing guard). Easy and Normal offer a 10 s rewind instead of a restart (see rewind.md); Hard restarts.

## Stars

Up to 3 per level: star 1 is finishing; the level picks exactly 2 more.

| Kind | Condition |
|---|---|
| finish | completed |
| ghost | no spot, no alarm, no body found, no kills (witnesses don't count) |
| nonLethal | no kills |
| unseen | no spot and no civilian witness |
| time | finished within n seconds |
| noAlarm | no alarm raised |
| allOptional | every optional objective done (at least one exists) |

Planned: "left as found" (c1-l1 rework: every door, light and moved item back to its start state, checked by a trace ledger), "no body found", "photograph the vent route".

One best-stars record per level across difficulties, plus a "hard clear" badge. Stars only accumulate. A rewind on Normal costs the ghost star.

## Opportunities and intel

Readable notes give route hints, codes and opportunities. Field intel unlocks on the dossier card when found. One opportunity note per level (critic round 2).

## 3D translation

Engine-agnostic. 3D needs: objective markers in world space (diamond plus distance) and at the screen edge, a map screen with pins, physical objective items (see asset-inventory.md), and exits as real doors, stairs, vans and lifts.
