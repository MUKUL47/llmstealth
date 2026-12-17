# c1-l2 Dead Hours (HO-0102)

Source: map `game/maps/c1-l2.json` (generator `game/tools/maps/c1-l2-gen.mjs`), sidecar `game/tools/maps/c1-l2.design.json`, story `content/story/levels/c1-l2.json`. Round 3 is retuning it now.

Coordinates: metres from the north-west corner, x east, y south.

## Summary

Harbour Street, server floor, night. Steal the access log from a rack in the server hall; the landing stair night-locks behind you once the log is taken, so the escape is the service stairs. Signature: a wing-wide power circuit with a 25 s window, a loud raised floor, a loop (in one way, out another). 30 x 18 m: a 2 m ring corridor with rounded outer corners around an L-shaped server hall.

## Rooms

| Room | Size (m) | Light | Floor | Access |
|---|---|---|---|---|
| Landing (spawn, stair night-locks) | 6 x 7 | 0.75 | metal | public |
| Locker room | 6 x 7 | 0.6 | carpet | public |
| Electrical (fuse box) | 6 x 3 + 4 x 1 | dark 0.3 | tile | public |
| Ring corridor (4 runs, 2 m wide, arcs at NW and SE corners) | 20 x 2, 2 x 16, 2 x 16, 16 x 2 | 0.6 | tile | public |
| Server hall (L: 10 x 9 + 5 x 5 + 1 x 6) | about 121 m2 | 0.5, lit aisles | raised | restricted |
| Ops room (glass, diagonal south-west corner) | 6 x 3 + 5 x 1 | 0.5 | carpet | restricted |
| UPS room | 7 x 5 | dark 0.3 | tile | public |
| Tape library (glass panes into the hall) | 9 x 5 | 0.35 | tile | public |
| Service stairs (the exit) | 4 x 6 | 0.6 | metal | public |
| Tech office | 4 x 6 | 0.6 | carpet | public |
| Restroom | 4 x 6 | 0.7 | tile | public |

Shapes: one 45 deg glass segment (ops room corner), two arcs (ring corners, radius one corridor width), glass panes from the ring into the main aisle and from the tape library up the rack gap.

## Connections (14 doors)

Lockers, electrical, landing-electrical, server west, server east (shut), ops, ops-server, tape-server, UPS (open), UPS-tape (open), tape east, service, tech, restroom.

## Cast and routes

| Who | Traits | Route | Cycle |
|---|---|---|---|
| Marrow | veteran, calm; vigilance 70, discipline 85 | hall loop: (9,7), (9,4), (17,4) 3 s facing the ops glass, (17,7), (21,7) 4 s facing back down the aisle | 19 s |
| Pike | rookie, jumpy; vigilance 65, discipline 35 | clockwise ring: (7,1), (24,1), (24,9) 1.5 s at the tech door, (24,16), (7,16), (7,9) 2.5 s at the electrical door | 30 s |

They cross at the log every 19/30 s (planned as a rhythm pair with paired chatter). On log taken, Marrow stands at the empty rack (18,7) facing north for 30 s if he is on his round.

## Power and lures

| Lure | Pulls | Opens | Hide |
|---|---|---|---|
| Fuse box (0,8), circuit server-wing (5 hall lamps, ops lamp, ops printer) | Marrow walks the long way round to the box (25 s reset) | west hall door | electrical cabinet |
| Breaker B3 (14,11) in the UPS room: hall and UPS dark 30 s, auto-resets; the answering guard checks the fuse box first (opportunity note) | | | |
| Hall light switch (20,10) | Marrow to the switch inside the tape door | tape-server door | tape cabinet |
| Ops printer jam (23,2) | Marrow to the ops room | tape-server door | ops cabinet |
| Tech printer jam (29,7) | Pike held in the tech office | east hall door | tech cabinet |
| Electrical switch (4,8) | Pike's west pause | west hall door | electrical cabinet |

Pickups: 2 coins (locker bowl), 1 can (tech office; thrown into the tape library it turns Pike). Hiding cabinets 9. Notes 4 plus fuse and breaker labels. Lamps 22. Server racks 31.

## Routes

| Route | Kind | Path |
|---|---|---|
| Quiet | quiet | Wait at the landing for Pike to pass north, south corridor, open UPS room, dark tape library, up into the hall's bottom row, watch Marrow through the rack gap, go when he walks west; log; out through the ops room and north corridor to the service stairs |
| Clever | clever | Wait at the fuse box for Marrow's pause at the log, cut; Marrow walks round by the east door; in by the lit west junction; log; ops room; service stairs |
| Loud | loud | Round the ring to the shut east door, opened under Marrow's east pause; shortest, and where he catches sprinters |

## Soak and par

Sidecar soak (40 runs, Normal): ghost 75%, normal 42.5%, reckless 2.5%. Going into round 3 the team measured normal 60%, reckless 65% (a sprinter leaves through the ops-room door 1-2 m from Marrow in a lit room); the round 3 fix is pending. Ghost median 39.65 s, par 50 s.

## Stars and fee

Finish; non-lethal; ghost. Fee 4,200.

## 3D notes

Needs the server kit: raised metal floor tiles, rack rows with LED blades, a cold-aisle pod, a glass ops room with a diagonal corner, a fuse box and breaker panel, a UPS room, tape library shelving, rounded corridor corners. The power cut is a showpiece in 3D (racks' LEDs stay on as mood light; the target rack's violet light stays on).
