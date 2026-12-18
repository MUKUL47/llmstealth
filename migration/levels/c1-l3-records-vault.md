# c1-l3 Records Vault (HO-0103)

Source: map `game/maps/c1-l3.json` (generator `game/tools/maps/c1-l3-gen.mjs`), sidecar `game/tools/maps/c1-l3.design.json` (clock, route sets, fuseBoxes with fixerBySet, darkRetreat, holds, lures, routes, bot, band, soak, par), build spec `team/missions/c1-l3-records-vault.md`, story `content/story/levels/c1-l3.json`, `content/story/documents.json` (c1-l3), `content/story/chatter/ch1-server-vault.json`, `content/story/LEDGER.md` (HO-0103); DESIGN.md "Records Vault (c1-l3), owner confirmed", "Facility clock (E1) built", "Records Vault story / audio / art / level" (2026-12-17), "Speed set B applied; c1-l3 retuned", "Speed set B retune, slice 2", "c1-l3 loud route and the ghost-time rule landed" (2026-12-18); `team/handoff/speed-set-b-retune.md` §4, §6, §8.2, §9.1; `team/inbox/tech.md`, `story.md`, `levels.md`.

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
| Sable | g-sable | supervisor (cage loop) | cage (radio, 7.5 s; was 19 s, cut at set B so his loop keeps its rhythm at 0.94 m/s), desk, cage, an anteroom check facing the vault door; the same route early and late. 03:59:30 posts at the vault door watching the dial (10 s); 04:00:08 signs inside the vault for 10 s at one of 3 seeded spots: the dial wall (32,5), the ledger shelf end (33,4) or the south shelf (31,7) facing away; walks out on the 04:00:45 sign-out beat. Under an alert he does not sign. If the override was used, he reads it on the sheet at the next roll call and hurries to the vault door. Anything off his sheet makes him suspicious |
| Teague | g-teague | rover (stacks) | early: a slow stacks loop with a full facility minute (20 s) at vending machine 2 (the note's window). 03:55: takes his torch from the nook (a 20 s check; the nook stops being a hiding place), then the late loop, which starts at the nook (set B, slice 2): `wp(6,1,60,270), wp(6,4), wp(1,4), wp(1,1,30,270), wp(1,0), wp(13,0,40,0), wp(12,4), wp(6,4)`, sweeping the aisles and looking down the passage; 03:58:15 the passage check (opens the passage cabinet, there by about 03:59:30, walks back about 04:00:30); the breaker's fixer after 03:55. A coin near the machines makes him look for "his" coin |
| Lowell | g-lowell | desk (post, leash 3 m) | early: the ramp end of the desk; the breaker's fixer before 03:55. Late: the anteroom chair, 20 s facing the corridor then 20 s facing the vault door (was 30 / 10 s). His chairs moved off his post tiles (desk chair to (17,10), anteroom chair to (28,8)): no clip seats a guard, so in 3D he stood on the chair. Afraid of the dark: if the anteroom goes dark he walks back to the lit desk until the lights return (`darkRetreat`). 04:00:15: sent back to the desk. Posted at the ramp end (moved there to bring reckless wins down) |
| Osgood | civ-osgood | van driver (civilian witness) | behind the van smoking, watching the rear doors and the stair mouth, then turning to the gate; into the cab at 04:05; removed with the van at 04:10. Reports what he sees |

## Clock timeline (facility time; real time from the start at 3x)

From the sidecar as of 2026-12-18 (speed set B retune and the owner's loud-route call). "Holds" marks a guard step that waits out an alert (systems/facility-clock.md "Clock hold rule"); every other step fires on time.

| Facility | Real | Step id | What happens | HUD label |
|---|---|---|---|---|
| 03:50 | 0:00 | (start) | spawn in the van | |
| 03:52:15, then every 3:00 until 04:09:30 | 0:45, then every 60 s | `roll` | radio roll call (call and answer; a downed guard's radio goes unanswered at his body) | Roll call |
| 03:52:15, then every 3:00 until 04:01:15, only if `override` fired | | `sheet` | Sable reads the override on his sheet: alert (a counted alarm), and he hurries to the vault door (15 s) | Sheet |
| 03:55 | 1:40 | `shift` | route sets early to late; the passage door opens; Teague takes his torch from the nook (check, 20 s); the breaker's fixer becomes Teague | Shift change |
| 03:58:15 | 2:45 | `passage-check` | Teague checks the passage cabinet, 43 s including the walk (was 03:58:30 for 40 s before set B) | Check |
| 03:59:30 | 3:10 | `sable-watch` | Sable posts at the vault door 10 s; the `lock` warning starts (dial fills) | Watch |
| 04:00 | 3:20 | `lock` | vault opens with its lights; the override console is disabled. **A machine step: opens through any alert** | Vault opens |
| 04:00:08 | 3:23 | `sable-sign` | Sable signs inside the vault 10 s at one of 3 seeded spots. Holds | hidden |
| 04:00:15 | 3:25 | `lowell-desk` | Lowell back to the desk. Holds | hidden |
| 04:00:45 | 3:35 | `sign-out` | a time-card mark as Sable walks out (cue only). Holds | Sign-out |
| 04:05 | 5:00 | `cab` | Osgood into the cab | Cab |
| 04:09:30 | 6:30 | (`van` warn) | van engine starts and idles | |
| 04:10 | 6:40 | `van` | van exit disabled; the gate unlocks and opens; gate exit enabled; driver and van removed | Van leaves |
| guard_missing + 0:30 | +10 s | `stair` | the staff stair locks; Lowell is posted at the vault (alert route set) | Stair |
| body_found + 0:30 | +10 s | `stair-body` | the same (a body found before its roll call never goes missing) | Stair |
| alert from spots, or from an NPC report, + 0:30 | +10 s | `stair-alert`, `stair-radio` | the staff stair locks (an alert from the override sheet does not) | Stair |
| guard_missing of Sable | | `sable-missing` | alarm tier up one (once) | hidden |
| the driver witnesses the player | | `driver-report` | alarm tier up one (a counted alarm) | hidden |
| console interact | | `override` | a 4 s hold on the desk console unlocks the vault early (the player swings it; a guard who sees it open treats it as tampering) | hidden |

Roll calls fall at 03:52:15, 03:55:15, 03:58:15, 04:01:15, 04:04:15, 04:07:15. The level's automatic check-ins are off. Since critic round 4 no clock step drops the ramp's roll shutter; a missed roll call locks the staff stair instead (the older `dock` step is gone).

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
| Golden | quiet | 20/20 at set B (17/20 needed) | the van while the driver faces the gate; the stair and locker 12 until 03:55; when Teague goes to check the nook, the stacks' east aisle and the unlocked passage door to the passage cabinet; after Sable's anteroom check, the open anteroom door to the crawl space by the vault (before Teague's 03:59 passage check); the 04:00 lock (checkpoint) and Sable's signing; the ledger; back by the passage on Teague's sweep, the stacks, the lockers and the stair; into the van once the driver is in his cab (04:05). Ghost possible |
| Clever | clever | 19/20 | the stair and locker 12 until 03:55; when Teague goes to check the nook (Lowell has left for his anteroom chair), the vending corner to the empty desk and, with Sable in his cage, a 4 s hold on the override console (the vault unlocks early); cut the stacks breaker (the anteroom goes dark, Lowell walks back to the lit desk, Teague comes to fix it); the passage to the dark anteroom, the vault door opened by hand, the ledger before four; back to the passage until Teague has fixed the breaker; out by the stacks, lockers and stair before the next roll call reads the override (alert, the stair locks 30 s later); into the van at 04:05. Two stars: the alert costs the ghost star, the Before four badge pays it back |
| Loud (re-planned 2026-12-18) | loud | base 19/20 | the stair and the stacks to the nook cabinet; follow Teague to the vending corner and, while he stands his (12,11) post facing south and Lowell at the desk also faces south, take him from behind; drag him along the dark north row y=8 (out of the desk's sight through the glass) and stow him in the nook; the passage once the shift opens it, its cabinet; the next roll call misses Teague (the stair locks, Lowell is posted at the vault, nobody checks the cabinets); the vault opens at 04:00 through the alert, but Sable does not sign; take Lowell from behind when he faces the vault while Sable is in his cage, stow him in the anteroom cabinet; the ledger; wait behind the vault's south wall while Sable looks in; out by the passage, the stacks and, after 04:10, the lit ramp past the empty desk to the yard gate |

Why the loud route changed: at set B the old nook ambush could not win, because a missing guard holds the alert and the 04:00 lock then held too, so the vault never opened. The owner delegated the call; the main agent chose option (b), the time lock ignores alerts (systems/facility-clock.md). The old ambush also lost every seed where Teague came along row 0 and opened the cabinet from (7,0), outside its ambush reach.

The build spec's loud route knocks out Sable in his cage; the built and proven loud route takes Teague at the vending corner and Lowell at the vault. migration/ follows the built route.

## Soak and par

Speed set B soak after the loop 2 sim fix (40 runs per style, Normal, 2026-12-18; `speed-set-b-retune.md` §10.3): ghost 75%, normal 25%, reckless 5%, lever 27.5%. Before the sim fix (set B slice 2): 75 / 22.5 / 2.5, lever 22.5% (median 350.85 s). Bible aim for chapter 1 at 40 runs: 60-75 / 25-40 / under 8: ghost sits at the top of the aim and normal is now inside it. The sidecar's `bandNote` was updated to the set B soak (README #13, settled 2026-12-18). Test band at 10 seeds: ghost 50-90 (the spec said 50-85), normal 15-50, reckless 0-10. No soak bot raises an alert before 04:00, so the soak does not exercise the alert-proof lock.

History: before set B the record was 60 / 30 / 10 (stale: with the old speeds restored the engine gave ghost 35%); first set B retune 82.5 / 25 / 0 / lever 30; slice 2 moved Teague's late loop and the passage check and gave the figures above. The 1.95 s lever "win" was a bot bug (an empty path read as arrived; an exit counted as a win though the mission refused it), not level wiring.

The difficulty lever is Sable's signing: one facility second either side of 04:00:08 swings ghost between 52.5% and 97.5%; with one spot at 04:00:06 for 13 s every careless run met him at the ledger (normal 0%). The 3 seeded spots give the per-run variety timing alone cannot.

Ghost median win 279.9 s; par 340 s (x1.2). Checkpoints are forced on (critic round 4): at the 04:00 lock if hidden and unseen, and on entering the passage. The time row counts only on unspotted runs; par is shown after the first clear.

New level check `post-tiles.test.ts`: no guard post, patrol stop or clock spot (including seeded options) on a prop, device or structure tile (all 4 built levels pass; the c1-l3 chairs were the only hits).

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

First level in the 3D game (3D steps 1-4, 2026-12-17; fix rounds and loop 1, 2026-12-18): drawn from the forge set `records-vault-full`. Details in 2d-to-3d.md "Built in the game". The van is now its own unmerged node (cut to a 0.9 m stub while the player stands in its screen shadow; its drive-off moves the node). Map asks from the 3D critics, not yet done: the van slot is still 4x3 tiles against the forge van's 5x2 footprint; spawn about (7,22) instead of right against the van so the first move does not bump it; main corridors at least 2 tiles wide. (The stale demo.ts comment about the vault and the count was fixed; README #20.)

**Map pass (owner, 2026-12-18: yes, right after critic round 4, before new features; not started).** Scope: fair first-time routes: the ramp no longer opens face-on into Lowell's cone, and the lit desk room is not the only way through (loop 2 free play: 4 of 5 tries caught by sight in Lowell's lit room once contact was fixed); the 5x2 van slot; 2-tile corridors; spawn at about (7,22). Weigh the guard grab wind-up with a tell at the same time (a frozen player has 0.85 s; open-questions-3d.md). Then the 3D critic scores are re-checked.

Loop 2 effects on this level: the stacks' passage door counts as the click target when the open way round (30 tiles through Lowell's room) is over 8 tiles and 2.5x the way through it; a click past it stops at the door with "Locked: opens 03:55". Lowell's suspicious bark "Who's there? I can see you. I can't see you." was rewritten to "Who's there? Come out where I can see you." (story, characters.md).


New kits: basement record stacks and vault (archive shelving, mesh cage office, vault door with dial, override console, security desk, vending machines, locker room) and a half-outdoor loading dock yard (canopy, ramp with roll shutter, chained gate, floodlight, crates, the van). The van is a hide, a spawn and an exit with a cab; in 3D it needs an interior the player can crouch in and a drive-off animation. The time-lock dial, the shutter, the tube lights striking on and the van leaving are the clock's in-world tells and must read clearly. Hero scene for c1-l3 (packs/art/feel/hero.json): the vault opening at 04:00 with Sable at the dial.
