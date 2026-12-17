# Prologue: Carbon Copy (HO-0100)

Source: map `game/maps/harbour-4b.json`, sidecar `game/tools/maps/harbour-4b.design.json`, mission `content/story/missions/harbour-4.json` and `.md`. Plays under the level id `harbour-4`; the older layout is the extra `harbour-4-classic` (see extras.md).

Coordinates: metres from the map's north-west corner, x east, y south. Facing: 0 east, 90 south, 180 west, 270 north.

## Summary

Tally's first contract, "an interview". Harbour Street (Tidewell facilities), floor 4, night. Steal the manager's cheque stub book and leave by the fire stair. Teaches move, crouch, interact, doors, keycard, peek and one light switch. Compact single floor, 24 x 16 m, rooms off one corridor. About 4 minutes on a careful first clear.

## Rooms

| Room | Size (m) | At | Light | Floor | Access |
|---|---|---|---|---|---|
| Open plan | 14 x 9 | (0,0) | lit 0.9 (4 lamps, one switch) | carpet | public |
| Manager's office | 10 x 6 | (14,0) | dark 0.15 (lamps off) | carpet | restricted |
| Corridor | 14 x 2 | (0,9) | 0.6 | tile | public |
| Hall | 5 x 5 | (14,6) | 0.7 | tile | public |
| Server room | 5 x 5 | (19,6) | 0.35 | raised | restricted |
| Break room | 9 x 5 | (0,11) | 0.8 | carpet | public |
| Storage | 6 x 5 | (9,11) | 0.3 (dying tube) | tile | public |
| Fire stair | 9 x 5 | (15,11) | 0.7 | metal | public |

## Connections (10 doors)

| Door | Between | Start state |
|---|---|---|
| west open-plan door (3,9) | open plan / corridor | shut (teaches peek: the corridor guard turns right behind it) |
| east open-plan door (10,9) | open plan / corridor | open |
| side door (14,2) | open plan / manager | shut; Kestle stands in it |
| manager door (16,6) | hall / manager | locked, manager's keycard |
| server door (19,7) | hall / server | open |
| break door (4,11) | corridor / break room | open |
| storage door (12,11) | corridor / storage | open |
| stair door (17,11) | hall / fire stair | open |
| break-storage (9,14) | break room / storage | shut |
| storage-stair (15,13) | storage / fire stair | shut |

The corridor opens straight into the hall.

## Cast and routes

| Who | Role | Route and timing | Covers | Counters |
|---|---|---|---|---|
| Kestle | veteran guard, still | holds the side door at (13,2) facing west 8 s, steps to (12,5) 1.5 s; walks to relight the open plan | side door, north lane east end, aisle | the corridor light switch (his relight walk), a coin, the dark lane |
| Brannock | methodical patroller | loop: (2,10) 1.2 s facing west, (16,9) 1.0 s facing north, (16,9) 2.0 s facing east; about 21 s | corridor, hall in front of the manager door | peek at the west door, storage pocket, hall cabinet, dark office, door peek before leaving, stair cabinet |
| Noor | civilian, IT, headphones | sits at (7,12) facing east at her laptop | break room (witness) | she faces her laptop; other route |

## Objective, items, exits

- Spawn: a dark pocket at (1,7), safe for 120 s.
- Keycard: on a desk at (7,1) (north lane).
- Objective: stub book on the manager's desk (about (20,2)).
- Optional: read the backup log on the server terminal (20,10).
- Exit: fire stair (20,12). One exit.
- Hiding cabinets: 5 (spawn lane west end, pod gap (8,3), hall, storage area, stair (16,14)).
- Notes: 6 (sticky on the keycard, whiteboard, phone slip, crate label, stair sign, side-door note).
- Lights: 13 lamps (open plan 4 on the corridor switch at (5,9), manager 2 off with an inside switch, corridor 2, hall 1, break 1, storage 1 dying, stair 1, exit sign 1).
- Props: desks 12, chairs 14 (walk-through), partitions 6, shelves 6, racks 5, sofas 3, tables 2, crates 9, plants 11, bins 6, coolers 2, printer 1.

## Routes

| Route | Kind | Path |
|---|---|---|
| Peek and corridor | quiet | North lane crouched to the keycard, back to the shut west door, peek at Brannock, slip in behind him, wait in dark storage while he walks back, manager door with the card, book, wait in the dark office, fire stair. About 77 s. |
| Lights and side door | clever | Peek, step out behind Brannock and flip the open-plan switch, back in and shut the door; Kestle (often Brannock too) goes to relight. Lane to the card, side door while Kestle is out, book, peek the manager door, leave when Brannock is at the west end. About 48 to 54 s. |
| South loop | alternate | Break room past Noor (crouch along the south wall), break-storage and storage-stair doors into the hall from the stair side. |

Both scripted routes pass the route-slack test (17/20 seeds at +-0.5 s).

## Soak and par

Latest soak (40 runs, Normal): ghost bot 52.5%, normal 10%, reckless 0%. The owner cleared it 3/3 stars in 1:40 with no spots; the bots are the problem (they don't peek, switch or throw well), so the level stays. Par 130 s.

## Stars and fee

Finish; ghost; all optional (read the backup log). Fee 2,000, ghost bonus 600, optional bonus 400.

## 3D notes

Fits one office floor kit. Needs: glass-fronted manager's office, partition pods, a fire stair with a push-bar door, a server room with raised floor. The peek teach works physically (crack the door). The "dark pocket" spawn needs readable darkness in 3D.
