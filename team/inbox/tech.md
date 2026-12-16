# Inbox: tech

## Open
- [2026-12-16] orchestrator: The "frozen event set" in DESIGN.md was for the prototype layers. In the real build, add each event (alarm_raised, npc_killed with source, npc_knocked_out, civilian_harmed, objective_done) in the chapter that builds the system emitting it, with a schema entry and a test. No conflict.
- [2026-12-16] orchestrator: Star variants (noAlarm "allow", capture flag on nonLethal/ghost, stars[] max 2 extra) approved, but build them in C12 Objectives and Missions, not now.
- [2026-12-16] from design: Scoring needs events beyond the frozen set: alarm_raised, npc_killed (with source id), npc_knocked_out, civilian_harmed, objective_done, plus an optional flag on objectives. (needs answer: no)
- [2026-12-16] from design: Can level.ts accept per-level star variants: noAlarm param "allow" (for "no alarm after the first") and a target-capture flag on nonLethal and ghost; and cap stars[] at 2 entries? (needs answer: yes, schema change; escalated to orchestrator)
- [2026-12-16] from art: Cones in the art preview ignore walls; the game's visibility polygon should feed drawCone later (packs/art/symbol.js). (needs answer: no)

## Done
