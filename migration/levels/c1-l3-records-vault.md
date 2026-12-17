# c1-l3 Records Vault (HO-0103)

Source: map `game/maps/c1-l3.json` (generator `game/tools/maps/c1-l3-gen.mjs`), sidecar `game/tools/maps/c1-l3.design.json` (clock, route sets, fuseBoxes with fixerBySet, darkRetreat, holds, lures, routes, bot, band, soak, par), build spec `team/missions/c1-l3-records-vault.md`, story `content/story/levels/c1-l3.json`, `content/story/documents.json` (c1-l3), `content/story/chatter/ch1-server-vault.json`, `content/story/LEDGER.md` (HO-0103); DESIGN.md "Records Vault (c1-l3), owner confirmed", "Facility clock (E1) built", "Records Vault story / audio / art / level" (2026-12-17); `team/inbox/tech.md`, `story.md`, `levels.md`.

Coordinates: metres from the north-west corner, x east, y south.

## Summary

Harbour Street basement and loading dock, 03:50 to 04:10. Fourth in the campaign (Prologue, Open Plan, Dead Hours, Records Vault, then c2-l1). Take the ledger from a time-locked vault and leave in the delivery van before 04:10, or through the yard gate on foot after it goes (owner: still a clear, no star lost). New system: the facility clock (see systems/facility-clock.md), at 3x (1 facility minute = 20 s). No new tool. Hook: "The lock opens at four." The golden path needs no takedown: the clock is the lesson, and the takedown is the loud route, priced by the roll call.

36 x 26 m, one floor, a T: the basement bar (rows 0-12) over the dock-yard stem (rows 13-25). The player starts inside the parked van with its rear doors ajar.

## Rooms (zones)

| Zone | Light | Kind | Notes |
|---|---|---|---|
| Record stacks (14 x 9) | dark 0.12, lit cross-aisle | stacks | three north-south aisles between 2-wide tall-shelf columns (rows 1-3 and 5-7), a walk along the north wall (row 0), a lit 1-tile cross-aisle (row 4), a dead-end nook with a cabinet at the middle aisle's north end, the stacks breaker at the east aisle's north end; a 1-tile keyhole gap onto the desk. **Safe room** (checkpoint) |
| Locker room | dark 0.12 | lounge | under the stacks, entered from the west aisle only (two entrances let reckless bots win about 40%); lockers 11 and 12 hide; Haskett's locker 14 is taped (readable, not usable) |
| Vending corner | 0.3 | corridor | the stacks' south-east mouth; vending machines 1 and 2, lit glass (machine 2 eats coins) |
| North service passage (1 x 16) | very dark 0.05 | corridor | from an archway at the stacks' north-east corner to the anteroom's west door; a cabinet 2 m before that door; nothing sees into it |
| Security desk | 0.6 | office | desk lamp, the override console, a blocked service lift (dressing); sightline over the ramp top |
| Supervisor's cage | 0.55 | office | mesh walls (see-through, solid); radio base, the memo, Sable's clipboard |
| Vault corridor | 0.2 | corridor | on the stacks circuit |
| Vault anteroom | 0.2 | corridor | on the stacks circuit; Lowell's late chair; the vault door with its dial (rows 4-5 of the vault's west wall) |
| Vault | dark 0.05 until 04:00 | vault | its own circuit, lit at 04:00; the ledger on the back shelf |
| Dock ramp (2 wide) | 0.45 | corridor | desk to yard; a roll shutter at the top, open until the clock drops it |
| Staff stair | dark 0.08 | stairwell | locker room to the yard's west end, beside the van |
| Dock yard | 0.25 | yard | canopy band, crates screening the stair-to-van walk, the van at the west end, the driver smoking behind it |
| Yard gate | 0.3 | yard | a 2 x 3 gate lane at the east end under a floodlight; chained gate, the gate exit beyond |

Circuits: `circuit-stacks` (3 cross-aisle lamps, the corridor lamp, the anteroom lamp; cut at the stacks breaker), `circuit-vault` (2 vault lamps, turned on by the 04:00 step). Lamps 13.

## Cast

| Who | Character | Role | Behaviour |
|---|---|---|---|
| Sable | g-sable | supervisor (cage loop) | cage (radio, 19 s), desk, cage, an anteroom check facing the vault door; the same route early and late. 03:59:30 posts at the vault door watching the dial (10 s); 04:00:06 signs inside the vault for 13 s; back on his loop about 04:00:45. Anything off his sheet makes him suspicious |
| Teague | g-teague | rover (stacks) | early: a slow stacks loop with a full facility minute (20 s) at vending machine 2 (the note's window). Late (03:55): sweeps all three aisles, looks down the passage from the archway, 3 s at the nook, no machine stop; the breaker's fixer after 03:55. A coin near the machines makes him look for "his" coin |
| Lowell | g-lowell | desk (post, leash 3 m) | early: the ramp end of the desk; the breaker's fixer before 03:55. Late: the anteroom chair facing the corridor. Afraid of the dark: if the anteroom goes dark he walks back to the lit desk until the lights return (`darkRetreat`). 04:00:15: sent back to the desk. Posted at the ramp end (moved there to bring reckless wins down) |
| Osgood | civ-osgood | van driver (civilian witness) | behind the van smoking, watching the rear doors and the stair mouth, then turning to the gate; into the cab at 04:05; removed with the van at 04:10. Reports what he sees |

## Clock timeline (facility time; real time from the start at 3x)

| Facility | Real | Step id | What happens | Shown on HUD |
|---|---|---|---|---|
| 03:50 | 0:00 | (start) | spawn in the van | |
| 03:51:30, then every 3:00 until 04:09:30 | 0:30, then every 60 s | `roll` | radio roll call (call and answer; a downed guard's radio goes unanswered at his body) | Roll call |
| 03:55 | 1:40 | `shift` | route sets swap early to late; handover exchange at the desk (Sable and Teague); the breaker's fixer becomes Teague | Shift change |
| 03:59:30 | 3:10 | `sable-watch` | Sable posts at the vault door 10 s (exchange `vault-watch`) | hidden |
| 03:59:30 | 3:10 | (`lock` warn) | the vault dial starts filling; dial whirr | |
| 04:00 | 3:20 | `lock` | vault unlocks and opens, vault lights strike on; skipped if already open | Vault opens |
| 04:00:06 | 3:22 | `sable-sign` | Sable signs inside the vault 13 s | hidden |
| 04:00:15 | 3:25 | `lowell-desk` | Lowell back to the desk (exchange `lowell-desk`) | hidden |
| 04:05 | 5:00 | `cab` | Osgood into the cab (exchange `driver-cab`, on the radio to Sable); his watch on the yard ends | hidden |
| 04:09:30 | 6:30 | (`van` warn) | van engine starts and idles | |
| 04:10 | 6:40 | `van` | van exit disabled; the gate unlocks and opens; gate exit enabled; driver and van removed (the van drives off over about 4 s) | Van leaves |
| guard_missing + 0:30 | +10 s | `dock` | the ramp's roll shutter locks down (once) | Dock shutter |
| guard_missing of Sable | | `sable-missing` | alarm tier up one (once) | hidden |
| console interact | | `override` | a 4 s hold on the desk console opens the vault early, with its lights (once) | hidden |

Roll calls fall at 03:51:30, 03:54:30, 03:57:30, 04:00:30, 04:03:30, 04:06:30, 04:09:30. The level's automatic check-ins are off.

## Holds and interactables

Ledger: 1.5 s hold to unlatch it from the back shelf. Override console: 4 s hold. Hiding spots: nook cabinet, passage cabinet, lockers 11 and 12, and the van itself. Pickups: a coin in the van, a can by the crates. Readables (documents.json): `note-vending` on machine 2 (lead: "Before 03:55, Teague gives machine 2 a full minute.", pins machine 2), `note-breaker` taped on the breaker (lead: Lowell fixes it before 03:55, pins the breaker), the time-lock notice on the vault door ("Opens 04:00. Override at the security desk. Sable signs for it."), Sable's clipboard (roll call every 3 minutes; foot: "Missed answer: search, then drop the dock shutter."), Haskett's locker 14, the memo (optional), the ledger.

## Lures

| Lure | When | Pulls | Opens | Hide |
|---|---|---|---|---|
| Stacks breaker (cut, restore) | before 03:55 | Lowell, the early fixer, leaves the desk | the desk and its override console | nook cabinet |
| Stacks breaker | after 03:55 | Teague, the late fixer, stops his sweep; the anteroom goes dark and Lowell retreats to the desk | the anteroom's west door | passage cabinet |
| Coin at machine 2 | early | Teague checks for his coin | the stacks | |

## Routes (proven by route-slack-c1-l3, 20 timing variants each)

| Route | Kind | Wins | Path |
|---|---|---|---|
| Golden | quiet | 20/20 | van, staff stair, locker room, stacks during Teague's vending minute, the north wall to the passage cabinet; wait out the 04:00 lock and Sable's signing; the ledger; back by the passage and the stacks on Teague's sweep, the lockers and the stair; into the van once Osgood is in the cab (04:05). About 6:00-6:40; ghost possible |
| Clever | clever | 19/20 | before 03:55 to the passage archway; after Sable's anteroom check, cut the stacks breaker (Lowell leaves the desk); through the dark passage, anteroom and corridor while Sable sits in his cage; hold the console 4 s (vault opens early); the ledger before four; back to the passage cabinet until Lowell is at his desk and Teague's late sweep has looked into the nook; stacks, lockers, stair, van |
| Loud | loud | 20/20 | to the nook cabinet before the shift change; when Teague's late sweep stops in front of it, knock him out from inside and stow him; the next roll call misses him (`guard_missing`, the shutter drops) and the stacks are empty; the passage cabinet through the 04:00 lock; the ledger; out by the stacks, lockers and stair to the van |

The build spec's loud route knocks out Sable in his cage; the built and proven loud route takes Teague from the nook. migration/ follows the built route.

## Soak and par

Soak (40 runs, Normal, 2026-12-17): ghost 60%, normal 30%, reckless 10%. Bible aim for chapter 1 at 40 runs: 60-75 / 25-40 / under 8; reckless is 2 points over (the few reckless bots that slip past Lowell at the ramp top outrun him to the van). Test band at 10 seeds: ghost 50-90 (the spec said 50-85; seeds 1-10 give 90), normal 15-50, reckless 0-10. Soak bots hide by the vault until the lock opens and 30 s after, avoid the desk, and never peek, cut the breaker or use the console, so the clever and loud routes are invisible to them.

Ghost median win 306 s; par 370 s (x1.2; the spec expected 380-430 capped at 400). Par is over 360 s, so the stack-aisles checkpoint is on. The time row counts only on unspotted runs; par is shown after the first clear.

## Stars, fee, badges

Stars: finish ("Escape with the ledger"), non-lethal, ghost ("Never spotted, no body found"). Fee 5,500, +1,500 non-lethal, +2,500 ghost (paid max 9,500; the Office receives 19,200, LEDGER.md HO-0103). Optional: the memo in Sable's cage. Escape takes either exit (`exit-van` until 04:10, `exit-gate` after). Run facts recorded: `rollCallsMissed`, `openedEarly`, `missedVan`, `exitUsed`, `objectiveTick`.

Badges: Never noticed; On the count (no roll call missed); Before four (ledger taken before 04:00, objective tick under 4000).

Story: the ledger shows Pellam & Strand a/c ...0417 paying Tern Works three times (the chapter-1 twist, matched by the player against Open Plan's slip; nobody states it). Uncounted line: "G. Haskett · locker cleared, leave indefinite".

## Not built yet

- Lowell's slow fixer walk with a torch (the spec's 30 s), Teague's coin habit, Sable growing suspicious after an early open.
- The breaker is still a note.readable stand-in on the map (needs a breaker look).
- Debrief lines for "opened early" and "missed the van" (the facts exist; the story file has no `debriefBy` for them yet), and a conditional Tally aside on the ledger.
- Engine asks: the schema edge check ignores a `solid.w` override; the map builder cuts walls only under `door.basic`; no clock trigger on a guard's state change; the director can send post guard Lowell off his leash on a door-left-open search.

## 3D notes

New kits: basement record stacks and vault (archive shelving, mesh cage office, vault door with dial, override console, security desk, vending machines, locker room) and a half-outdoor loading dock yard (canopy, ramp with roll shutter, chained gate, floodlight, crates, the van). The van is a hide, a spawn and an exit with a cab; in 3D it needs an interior the player can crouch in and a drive-off animation. The time-lock dial, the shutter, the tube lights striking on and the van leaving are the clock's in-world tells and must read clearly. Hero scene for c1-l3 (packs/art/feel/hero.json): the vault opening at 04:00 with Sable at the dial.
