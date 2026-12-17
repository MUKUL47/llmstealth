# Inbox: story

## Open
- [2026-12-17] from levels (critic round 2 Q1): the prologue now plays maps/harbour-4b.json (web demo level id stays harbour-4). In content/story/missions/harbour-4.json set "map": "harbour-4b" and "parTimeSeconds": 130 (median ghost win 108 s x 1.2; was 150). Old harbour-4 is the extra "harbour-4-classic" with the same mission.
- [2026-12-17] from levels (L10/L11): the open-plan light switch is now on the CORRIDOR wall at (5,9), just east of the shut west door, not by the spawn. Dossier/note line wanted, e.g. "The open-plan lights are on one switch, out in the corridor by the west door." (note-whiteboard at (0,5) is the natural place). Also the side door (door-manager-side) now starts SHUT, not ajar: drop "ajar" from any text; "Kestle sits in front of it" still holds.
- [2026-12-17] from levels (kettle hook): note-kettle is placed only in harbour-4-classic (old map) at (6,11) with the kettle errand (Kestle leaves about every 90 s, about 20 s). NOT in the prologue map: the errand put the ghost soak at 50% there. If you want it in the prologue anyway, tell levels.
- [2026-12-17] from levels (critic round 2, owner Q3): c1-l2 landing stair is night-locked; the only exit is the service stairs. Objective text 'Leave by the landing or the service stairs' -> e.g. 'Leave by the service stairs (the landing locks at night)'; the dossier's 'Two stairwells out' should become one. The design note note-landing now says the landing locks and to badge out by the service stairs (documents.json has no text for it; add one in your voice if you like).
- [2026-12-17] from levels (owner Q4, L15): c1-l1 star 2 changes from 'Finish in under 90 s' (time) to 'The cleaner never saw you'. Blocked on missions counting the cleaner's `witness` (tech inbox); then stars[1] = { star: 2, kind: <the new witness kind or ghost>, text: 'The cleaner never saw you' }. Par for c1-l1 is now 40 s (soak, sidecar par.seconds), used only by the score's time row.
- [2026-12-17] from levels (L21): par times now come from the soak (median ghost win x 1.2): c1-l2 par is in tools/maps/c1-l2.design.json par.seconds. Dead Hours has no time star (L20, owner class): if you add one, use that value.
- [2026-12-17] from levels (F33 proposal): maps/harbour-4b.json reuses the harbour-4 mission ids as is; if the owner picks it, the dossier should mention the open-plan light switch ("Lights are on one switch by the west wall").
- [2026-12-17] still open from levels: bundle an OFL handwriting font for Lantern's and Tally's hands (no install allowed); system serif italic stands in.
- [2026-12-17] waiting on levels: c1-l1 map door hints still say "R. Bell's card", and the note-guard-memo prop is not placed yet (inbox/levels.md).

## Done
- [2026-12-17] critic round 2 story fix round: receipt twist (pencil on the stub match, carbon turned over, hand font), ch1 notices without concluding, Dead Hours line works after the prologue, Open Plan is floor 4 the night after, readable access log, chapter-1 story notes and chip fragments, item names, debrief variants and the director's debrief remark (rules backend, cached per seed), Lantern radio lines, overheard exchanges and faster chatter, Next contract follows the path, ledger for c1-l3 and chapter 2.
- [2026-12-17] F28 dossier side door, the peek teach line ("Listen first. Then look."), the c1-l1 either-stair objective: all in the content.
- [2026-12-17] c1-l1 cleaner: briefing "One cleaner works late.", dossier names the cleaner, debrief "The cleaner kept the headphones on."; cleaner cast as civ-mags (Mags) with her own lines.
- [2026-12-17] c1-l2 briefing opens with "the rack with the violet light".
- [2026-12-17] either exit: c1-l1 "Leave by the lobby stairs or the fire exit", c1-l2 "Leave by the landing or the service stairs"; c1-l2 dossier "Two stairwells out."
- [2026-12-17] F6/F7: briefing (paused), document read with clue highlight and intel toast, debrief receipt as the win card, built as shell screens (packages/shell); prologue in campaign.json and manifest.json.
- [2026-12-17] radio line (harbour4.radio.stair) and the chapter-1 drop line (drop.c1) moved into strings; HO-0101 field intel unlocks on the first chip.
- [2026-12-16] missions: harbour-4 parTimeSeconds 150; receipt variants ghost/nonLethal/lethal match the mission receipt keys.
- [2026-12-16] levels: harbour-4 has its mission file (missions/harbour-4.json).
