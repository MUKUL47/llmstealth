# Prologue: Carbon Copy (HO-0100)

Source: map `game/maps/harbour-4b.json`, sidecar `game/tools/maps/harbour-4b.design.json` (incl. `props`, `band`, round 3 `changes`), mission `content/story/missions/harbour-4.json` and `.md`; DESIGN.md "Levels round 3", "Round 3 UX", "Round 3 story". Plays under the level id `harbour-4`; the older layout is the extra `harbour-4-classic` (see extras.md).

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
| side door (14,2) | open plan / manager | locked, no key, cannot be forced ("Side door (sticks)"); opens only when Kestle props it on his relight walk |
| manager door (16,6) | hall / manager | locked, manager's keycard |
| server door (19,7) | hall / server | open |
| break door (4,11) | corridor / break room | open |
| storage door (12,11) | corridor / storage | open |
| stair door (17,11) | hall / fire stair | open |
| break-storage (9,14) | break room / storage | shut |
| storage-stair (15,13) | storage / fire stair | shut |

The corridor opens straight into the hall. Since round 3 the lane's east wall (x 14, y 0-1) is glass onto the manager's office, so the player sees Kestle and the book before committing.

## Cast and routes

| Who | Role | Route and timing | Covers | Counters |
|---|---|---|---|---|
| Kestle | veteran guard, still, on a 3 m leash | holds the side door at (13,2) facing west 8 s, steps to (12,5) 1.5 s (a bin used to block that tile; moved to (12,8) in round 3); a glimpse or a coin makes him stare, not walk; only the open-plan lights lure takes him off post, and he props the side door on his way | side door, north lane east end, aisle | the corridor light switch (his relight walk), the dark lane, the lane glass |
| Brannock | methodical patroller | loop: (2,10) 1.2 s facing west, (16,9) 1.0 s facing north, (16,9) 2.0 s facing east; about 21 s | corridor, hall in front of the manager door | peek at the west door, storage pocket, hall cabinet, dark office, door peek before leaving, stair cabinet |
| Noor | civilian, IT, headphones | sits at (7,12) facing east at her laptop | break room (witness) | she faces her laptop; other route |

## Objective, items, exits

- Spawn: a dark pocket at (1,7), safe for 120 s.
- Keycard: on a desk at (7,1) (north lane).
- Objective: stub book on the manager's desk (about (20,2)).
- Optional: read the backup log on the server terminal (20,10).
- Exit: fire stair (20,12). One exit.
- Coin: one on the storage floor at (10,14) (round 3): thrown into the break room it makes Noor look up and Brannock detour.
- Hiding cabinets: 5 (spawn lane west end, pod gap (8,3), hall, storage area, stair (16,14)).
- Notes: 6 (sticky on the keycard, whiteboard, phone slip, crate label, stair sign, side-door note).
- Lights: 13 lamps (open plan 4 on the corridor switch at (5,9), manager 2 off with an inside switch, corridor 2, hall 1, break 1, storage 1 dying, stair 1, exit sign 1).
- Props: desks 12, chairs 14 (walk-through), partitions 6, shelves 6, racks 5, sofas 3, tables 2, crates 9, plants 11, bins 6, coolers 2, printer 1.

## Routes

| Route | Kind | Path |
|---|---|---|
| Peek and corridor | quiet | North lane crouched to the keycard, back to the shut west door, peek at Brannock, slip in behind him, wait in dark storage while he walks back, manager door with the card, book, wait in the dark office, fire stair. About 77 s. |
| Lights and side door | clever | Peek, step out behind Brannock and flip the open-plan switch, back in and shut the door; Kestle (often Brannock too) goes to relight and props the side door. Lane to the card, through the propped side door while Kestle is out, book, peek the manager door, leave when Brannock is at the west end. About 48 to 54 s. |
| South loop | alternate | Break room past Noor (crouch along the south wall), break-storage and storage-stair doors into the hall from the stair side. |

Both scripted routes pass the route-slack test (17/20 seeds at +-0.5 s).

## Soak and par

Speed set B soak after the loop 2 sim fix (40 runs, Normal, 2026-12-18; `speed-set-b-retune.md` §10.3): ghost 70%, normal 45%, reckless 0% (2.5% before the chase change; now at the bible aim of 0). Ghost median win 124.2 s, par 150 s. Band test: ghost 30-90, reckless 0-40, normal "n/a: owner keeper" (the tutorial difficulty stays).

- **Corridor guard start moved to (10,10)** (was (12,10)): at set B, half-speed guards could not close on a runner (reckless 65%); now the guard meets him in the corridor.
- **Normal wins by skipping the peek.** Today's normal bot takes the keycard, crosses behind the corridor patroller without peeking, goes through the hall door and reaches the stair in about 30 s (65-72.5%). The old recorded 7.5% was wrong.
- **1.2x ghost-time rule:** the prologue is exempt (owner call 2026-12-18: a tutorial, slow by nature), written as `"ghostTimeRule": "n/a: ..."` in `harbour-4b.design.json`; the chain runs between non-breathers only (c1-l1 is a breather), so it starts at c1-l2.
- Re-timed scripted routes: route-peek-corridor's storage-room wait is 140 ticks (was 75); the demo walkthrough mirrors it.
- **Open owner question:** campaign bible 3c says neither lesson (peek, light switch) can be skipped, and a careless player can skip the peek. Should the prologue force it (for example a longer patroller turnaround at the west door)?

Before set B: sidecar 52.5 / 10 / 0; DESIGN.md round 3 reported 67.5 / 7.5 / 0; par 130 s. The owner cleared it 3/3 stars in 1:40 with no spots; the level stays (owner keeper).

## Teaching (UX and story round 3)

- The first launch goes straight into this dossier (cold open); the menu appears after the prologue.
- No always-on keys list: 4 basics at the start, the rest as first-time tips and in the pause Controls tab.
- Lantern gives the tips as in-story radio cards: one card per verb, first time only, at most one every 20 s, never in a chase, only when calm, in Lantern's own strip; the cards teach verbs, never answers, and end with one sign-off card in Open Plan.

## Stars and fee

Finish; ghost; all optional (read the backup log). Fee 2,000, ghost bonus 600, optional bonus 400 (paid max 3,000; the Office receives 4,800, LEDGER.md). Uncounted line on the receipt: Noor, backup signed off, floor 4 left out.

## 3D notes

Fits one office floor kit. Needs: glass-fronted manager's office, partition pods, a fire stair with a push-bar door, a server room with raised floor. The peek teach works physically (crack the door). The "dark pocket" spawn needs readable darkness in 3D.
