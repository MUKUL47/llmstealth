# Missions, objectives and stars

Source: `game/packages/missions/src/` (definition.ts, run.ts, plugin.ts), `content/story/levels/*.json`, `content/story/missions/harbour-4.json`, `game/tools/maps/*.design.json` (objective params, onObjective), `content/design/scoring.json` (star kinds). Rulings: DESIGN.md 2026-12-16 (per-level star variants, owner answers), 2026-12-17 (integration rounds 2 and 3, campaign bible, gameplay round 3).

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

Objectives can be optional and can require earlier ones. Using an exit before the objectives an escape requires emits `objective_blocked` (escape objectives only) and the HUD toasts "Not yet: <objective>". Taking a key objective can be a short hold (Dead Hours: the log is 1.5 s). Level hooks (`onObjective`) can disable an exit or post a guard for a set time, at one of several spots picked per run (Dead Hours: the landing locks; Marrow holds one of 2 spots for 45 s; Pike stands the service door for 40 s).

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

Badges (critic round 3): "never noticed" on a won run with no `noticed` event; the debrief shows "Noticed N". Per-level badges and a leads list on the Tab card were decided in gameplay round 3; at this sync only the never-noticed badge is in the code.

## Opportunities and intel

Readable notes give route hints, codes and opportunities. Field intel unlocks on the dossier card when found. One opportunity note per level (critic round 2). Round 3 decided an opportunity note pins its device on the map; no code for it was found at this sync.

## 3D translation

Engine-agnostic. 3D needs: objective markers in world space (diamond plus distance) and at the screen edge, a map screen with pins, physical objective items (see asset-inventory.md), and exits as real doors, stairs, vans and lifts.
