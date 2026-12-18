# c1-l2 Dead Hours (HO-0102)

Source: map `game/maps/c1-l2.json` (generator `game/tools/maps/c1-l2-gen.mjs`), sidecar `game/tools/maps/c1-l2.design.json` (holds, onObjective, fuseBoxes with fixer, band, soak), story `content/story/levels/c1-l2.json`, `content/story/LEDGER.md`; DESIGN.md "Round 3 levels", "Gameplay round 3", "Levels round 3" (2026-12-17); `team/critique/round3-levels.md` (L3-1).

Coordinates: metres from the north-west corner, x east, y south.

## Summary

Harbour Street, server floor, night. Third in the campaign order (Prologue, Open Plan, Dead Hours); the demo can still jump here from the prologue. Steal the access log from a rack in the server hall (a 1.5 s hold to unlatch it); the landing stair night-locks behind you once the log is taken, so the escape is the service stairs. Signature: a wing-wide power circuit and the fixer window, a loud raised floor, a loop (the way in is never the way out). 30 x 18 m: a 2 m ring corridor with rounded outer corners around an L-shaped server hall.

Round 3 retune: in critic round 3 a sprinter won 65% (spotted, then out through the ops room to the service stairs in about 15 s, earning 2 stars). The fix night-locks the ops room's north door and the hall's east door, makes the log a hold, posts both guards after the log, and gives Marrow a long readable window.

## Rooms

| Room | Size (m) | Light | Floor | Access |
|---|---|---|---|---|
| Landing (spawn, stair night-locks) | 6 x 7 | 0.75 | metal | public |
| Locker room | 6 x 7 | 0.6 | carpet | public |
| Electrical (fuse box) | 6 x 3 + 4 x 1 | dark 0.3 | tile | public |
| Ring corridor (4 runs, 2 m wide, arcs at NW and SE corners) | 20 x 2, 2 x 16, 2 x 16, 16 x 2 | 0.6 | tile | public |
| Server hall (L: 10 x 9 + 5 x 5 + 1 x 6) | about 121 m2 | 0.5, lit aisles | raised | restricted |
| Ops room (glass, diagonal south-west corner) | 6 x 3 + 5 x 1 | 0.5 | carpet | restricted; now a dead-end vantage and hiding room |
| UPS room | 7 x 5 | dark 0.3 | tile | public |
| Tape library (glass panes into the hall) | 9 x 5 | 0.35 | tile | public |
| Service stairs (the exit) | 4 x 6 | 0.6 | metal | public |
| Tech office | 4 x 6 | 0.6 | carpet | public |
| Restroom | 4 x 6 | 0.7 | tile | public |

Shapes: one 45 deg glass segment (ops room corner), two arcs (ring corners, radius one corridor width), glass panes from the ring into the main aisle and from the tape library up the rack gap.

## Connections (14 doors)

Lockers, electrical, landing-electrical, server west (8,8), server east (24,8) **night-locked**, ops north (21,2) **night-locked**, ops-server (open), tape-server (19,11), UPS (open), UPS-tape (open), tape east (24,13), service (26,0), tech, restroom. Open ways between the hall and the ring: the west door, and the tape library (tape-server door, then the tape east door or the UPS room).

## Cast and routes

| Who | Traits | Route | Cycle |
|---|---|---|---|
| Marrow | veteran, calm; vigilance 70, discipline 85 | two laps of the hall: (9,7), (9,4), (17,4) 3 s at the log facing east, (17,7), (21,7) 4 s facing back down the aisle; on the second lap he walks into the ops room and stands 6 s at the printer (22,2), then 2 s back at (21,7). The printer stop every other lap is the one long readable window | about 44 s |
| Pike | rookie, jumpy; vigilance 65, discipline 35 | clockwise ring: (7,1), (24,1), (24,9) 1.5 s at the tech door, (24,16), (7,16), (7,9) 2.5 s at the electrical door. Breaker B3's named fixer | 30 s |

After the log is taken (`onObjective`):
- The landing stair exit is disabled (night lock).
- Marrow, if on his round, holds for 45 s at one of 2 spots picked per run: (18,7) facing north at rack row A, or (21,7) facing west down the aisle. Read which from the ops glass before crossing.
- Pike leaves his ring at a run and stands the service-stairs door at (25,1) for 40 s facing down the east ring. Wait it out in the tech office or slip past on his walk there.

## Power and lures

| Lure | Pulls | Opens | Hide |
|---|---|---|---|
| Fuse box (0,8), circuit server-wing (hall lamps, ops lamp, ops printer); 25 s to reset | Only a guard within 3 m of the hall's middle answers (Marrow at his log pause); he walks the long way round by the landing | west hall door | electrical cabinet |
| Breaker B3 (14,11) in the UPS room: UPS and server wing dark 30 s, then resets by itself | Pike, its fixer: he walks to the electrical box first (`checkFirst`), then round to B3 and works it within 2 m, so the 30 s dark is real; Marrow holds the dark hall | | |
| Hall light switch (20,10) | Marrow to the switch inside the tape door | tape-server door | tape cabinet |
| Tech printer jam (29,7) | Pike held in the tech office | tape library east door | tech cabinet |
| Electrical switch (4,8) | Pike's west pause | west hall door | electrical cabinet |

The target rack keeps a violet status light off the fuse circuit, so the objective stays visible in a cut. Fenn's master key is hidden in this rack (story round 3; it pays off in c5-l3 Day Rate). Pickups: 2 coins (locker bowl), 2 cans (one in the tech office). Hiding cabinets 4 on the map. Notes 6. Lamps 22. Server racks 30.

## Routes

| Route | Kind | Path |
|---|---|---|
| Quiet | quiet | Wait at the landing for Pike to pass north, south corridor, open UPS room, dark tape library, up into the hall's bottom row; watch Marrow through the rack gap (x 15) and go when he walks west; log (1.5 s hold); hide in the ops room while Marrow passes; out by the tape library, the tape east door and the east ring to the service stairs, waiting out Pike's post |
| Clever | clever | Wait at the fuse box for Marrow's pause at the log, cut; Marrow walks round by the landing; in by the lit west junction; log; out by the ops-room hide and the tape library |
| Loud | loud | Paper route: round the ring to the east door, now night-locked |

The sidecar's route texts still describe leaving "through the ops room and the north corridor" or "the shut east door"; both doors are now night-locked on the map (see README disagreements). The scripted plans hide in the ops cabinet and then leave by the tape library, which matches the map.

## Soak and par

Speed set B soak after the loop 2 sim fix (40 runs, Normal, 2026-12-18; `speed-set-b-retune.md` §10.3): ghost 82.5%, normal 17.5%, reckless 2.5%, lever 92.5% (median 103.8 s). Before the sim fix (§8.1): 82.5 / 20 / 5. Ghost median win 109.45 s; par 125 s (the sidecar computes it from the lever median x1.2). Band test (10 seeds): ghost 50-85, normal 15-50, reckless 0-10. Bible aim 60-75 / 25-40 / 0-10: ghost is over and normal under the aim (2.5 points above the test band's floor), inside the test band; the soak tool's verdict is "normal too hard"; the next lever is a ghost-only pressure point near the ops cabinet.

- **Pike's start moved to (16,16)** (was (12,16)): reckless fell from 50% to 5%, normal rose from 5% to 20%. Tried and reverted: shorter onObjective posts (Pike 30 s, Marrow 35 s).
- Re-timed route: route-quiet's Marrow watch box is [12,6,13,8] (was [12,6,14,8]).
- The forge scene c1-l2-full needs a rebuild for the new start.

Before set B (round 3): 72.5 / 37.5 / 2.5, ghost median 90.15 s, par 110 s.

## Stars and fee

Finish; non-lethal; ghost. Fee 4,200 (paid max 7,200; the Office receives 14,400, LEDGER.md). Uncounted line: G. Haskett, his badge swiped 02:14 while on leave. The "ghost with a badge" swipe is left open as a possible trace of the other Office operative. The time row now pays only on unspotted runs.

## 3D notes

Needs the server kit: raised metal floor tiles, rack rows with LED blades, a cold-aisle pod, a glass ops room with a diagonal corner, a fuse box and breaker panel, a UPS room, tape library shelving, rounded corridor corners, night-lock door readers. The power cut is a showpiece in 3D (racks' LEDs stay on as mood light; the target rack's violet light stays on). Hero scene for chapter 1 (`packs/art/feel/hero.json`): lights cut in the server hall, Marrow's torch on his way to the switch, the player crouched at the rack row.
