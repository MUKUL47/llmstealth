# Story screens: demo wiring (from story/UX, 2026-12-17)

Target: apps/web/src/demo.ts. All APIs are in @llmstealth/shell.

1. Load the data: `strings`, `docs` (content/story/documents.json), `characters` (glob content/story/characters/*.json), `pools` (glob content/story/chatter/*.json).
2. Story view per level:
   - harbour-4: `storyLevel({ mission: JSON.parse(missionJson), strings })`
   - c1 levels: `storyLevel({ level: <level json>, strings })`
3. Catalog: replace `buildCatalog` with `storyCatalog({ manifest, levels: {c1-l1…}, missions: { "harbour-4": mission }, strings, playable: id => id in LEVEL_SOURCES })`, then re-apply the DEMO_NEXT and extras tweaks. Don't add your own prologue: the manifest now has one.
4. Mount: `mountShell(document.body, { …, backdropMap: JSON.parse(harbourJson) })`.
5. Level start: in `boot(levelId)`, keep the sim paused and call `shell.brief({ levelId, story, map: JSON.parse(mapJson) })`. Start the clock on `shell.on("begin", …)`. The sim already holds while `shell.isOpen`.
6. Documents: on the player's `item_picked`, or on reading a note or terminal, `const d = storyDocument({ docs, story, mission /*harbour-4 only*/, strings, id, text: design.notes?.[id] })`; `if (d) void shell.readDocument(d)`.
7. Win: replace `recordWin()` and `showResults()` with `shell.debrief({ levelId, story, result: demo.mission.result(), voided: ghostLostToRewind ? ["ghost"] : [], rewinds: difficulty === "hard" ? null : rewinder?.rewinds ?? 0 })`. It records the save itself.
8. Caught: replace `showCaught()` with `shell.caught({ levelId, catcher: chat.nameOf(levelId, entityName), cause: "seen"|"touch"|"heard"|"camera"|"alarm"|"body", room: <zone label>, light: "lit"|"dim"|"dark", seconds, canRewind: !!rewinder })`. Draw a ring on the catcher and his cone in the freeze-frame (render side).
9. Events:
   - `shell.on("rewind", rewind)`
   - `shell.on("restart", e => boot(e.levelId ?? level.id))`
   - `shell.on("play", …)` also covers "Next contract"
   - `shell.on("quit", e => leaveLevel())`, where `e.to` is "levels"
10. Chatter: `const chat = storyChatter({ levels: [h4Story, c1l1Story, c1l2Story], characters, pools, levelPools: { "c1-l2": ["ch1-night-guards"] } })`. For barks and idle chatter (calm NPCs within 6 tiles, every 40–60 s), `const l = chat.line({ levelId, npc: nameOf(e), state, location })`, and put `${l.speaker}: ${l.text}` in the bubble. Use `chat.nameOf` in place of "Guard"/"Civilian".
11. Toasts: `shell.toast(text, kind, title)`.

Preview: serve llm-stealth/ and open /game/packages/shell/preview.html?screen=briefing|document|debrief|caught&level=harbour-4|c1-l1|c1-l2 (&doc=stub-book, &style=lethal).
