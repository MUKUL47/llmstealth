# c1-l1 Open Plan (HO-0101)

Source: map `game/maps/c1-l1.json` (generator `game/tools/maps/c1-l1-gen.mjs`), sidecar `game/tools/maps/c1-l1.design.json`, story `content/story/levels/c1-l1.json`, campaign bible (rework approved; round 3 order and lighting), `content/story/LEDGER.md`.

Coordinates: metres from the north-west corner, x east, y south.

## Summary

Harbour Street, floor 4, the open-plan wing, the evening after the prologue: late evening during the cleaner's shift since round 3 (owner, so the first three missions are not all night-indoor). Second in the campaign order (Prologue, Open Plan, Dead Hours). No guards: one cleaner (Mags) who only reports, to teach vision cones and witnesses. Take the data drive from records and leave. 28 x 18 m, one floor, L-shaped open plan wrapped around a glass manager's office. A breather level.

Approved rework (not built yet): the objective becomes "copy the drive at the manager's terminal and put it back in the records drawer", with a "left as found" star scored by a trace ledger (doors, lights, moved items checked by the morning shift) and an end card "Penhale, 08:00" listing every trace.

## Rooms

| Room | Size (m) | Light | Floor |
|---|---|---|---|
| Lift lobby (spawn, main stair) | 6 x 7 | 0.8 | carpet |
| Open plan (L-shape: 14 x 6 + 6 x 4 + 8 x 2) | about 140 m2 | 0.6 | carpet |
| Manager (glass) | 6 x 4 | dark 0.15, switch | carpet |
| Kitchen (L: 8 x 4 + 5 x 2) | about 42 m2 | 0.7 | carpet |
| Corridor | 16 x 2 | 0.6 | tile |
| Meeting room | 7 x 8 | dark 0.15, switch | carpet |
| Records (L: 10 x 5 + 5 x 8), objective | about 90 m2 | dark 0.15, switch, restricted | tile |
| Supply closet (records back door) | 4 x 3 | 0.3 | tile |
| Fire stair | 6 x 7 | 0.7 | metal |
| Washroom (stalls) | 6 x 5 | 0.7 | tile |

## Connections (10 doors, 2-wide openings)

Lobby-office door; washroom door; manager door; kitchen door (open); meeting door; records door (locked, records card); supply-records door (locked and stuck: forceable); records-stair door (locked, records card); supply door; fire door. The corridor opens to the lobby and to the open plan through two 2 m gaps. A lift in the lobby reads as an exit.

## Cast

| Who | Route | Notes |
|---|---|---|
| Mags (cleaner, civilian, curiosity 20) | loop over the open plan and the corridor; round 3 makes it cross the golden path: a 5 s stop by the keycard desk at (5,4) facing it, then down the corridor past the records door with a 4 s stop facing it | Pauses facing the desks, the manager glass and the meeting door. Harmless: no guard to report to. Hums to the hoover. The scripted routes wait in the lobby until she is down the corridor. |

## Objective, items, exits

- Objective: data drive in records. Optional: 3 data chips (manager's office, meeting room, a washroom stall).
- Keycard: on the desk by the printer at (2,1); the reception note says who holds it.
- Exits: main stair in the lobby (0,10) and fire stair (25,7); the fire stair also reaches records directly.
- Pickups: 1 coin, 1 can. Hiding cabinets 2. Notes 7. Switches 3 (manager, meeting, records). Lamps 16, warm office light; manager and meeting lamps on in the late evening, records and supply stay dark.
- Planned: windows on the outer north wall of the open plan and kitchen (needs an exterior glass edge kind; open art request).
- Props: desks 11, chairs 17, partitions 5, shelves 9, sofas 2, tables 3, plants 6, bins 3, cooler 1, printer 1, crate 1.

## Routes

| Route | Kind | Path |
|---|---|---|
| Main | quiet | Keycard, records door, drive, fire stair |
| Clever | clever | Lockpick (issued here, planned) through the supply closet's stuck door |
| Loud | loud | Fire stair side door into records; the speed line |
| Chips | explore | Manager, meeting room, washroom stall |

## Soak and par

40 runs, Normal, re-soaked at speed set B (loop 2, 2026-12-18; `speed-set-b-retune.md` §10.4): 100% for every bot style (no guards: a breather). Ghost median 42.65 s (was 26.15 s at the old speeds), par 55 s (was 35 s; median x1.2 rounded up to 5 s). The sidecar now carries `"breather": "campaign bible 3 (play order): ..."`. Since round 3 the stake is the "unseen" star: "the cleaner never saw you" holds for ghost 20/20, normal 13/20, reckless 1/20 (reckless was 20/20). Band test: ghost and normal 80-100%, reckless written as "n/a: exempt (campaign bible 3c, c1-l1): a tutorial breather ..." (added 2026-12-18; the band test requires every style named). As a breather it is skipped by the 1.2x ghost-time chain (it no longer counts as the first link). Bands hold, so `bandNote` is unchanged. Re-timed for set B: the scripted 3-star run adds a second "cleaner in [12,5,20,10]" watch after chip 1; route-loud's first watch is "cleaner in [16,5,18,7]". The bible's band (90-100 / 70-90 / reckless under 30) is not met for reckless (100%).

## Stars and fee

Finish; unseen ("the cleaner never saw you"); all optional (3 chips). Fee 3,000 (paid max 5,000; the Office receives 9,600, LEDGER.md). The 3 chips are a torn slip (FROM ...0417, TO Tern Works, 9,600) taped whole after the third. Uncounted line: Mags, rota signed, floor 4 done by ten. First trace of the other Office operative: the chips taped "NOT ours" (someone was on this floor first). Lantern's prologue tip cards end here with one sign-off card.

## 3D notes

Office kit reuse from the prologue (same building). Needs: lift lobby with a lift, glass manager's office, washroom stalls, kitchen counter, records archive stacks. In 3D the "same floor, the night after" continuity is a strong reuse case: one office kit, different dressing.
