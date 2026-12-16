# Level and mission design system (placement rules)

Game designer and level designer, 2026-12-16. Proposal for the levels agent, the map editor's validator and the bot players. Built from `STUDY.md` and fitted to our numbers (`content/design/DETECTION.md`, `SCORING.md`). All numbers are tunable starting points; every rule has an id so a validator or bot report can cite it.

## 0. Our yardsticks (from the current data)

| Thing | Value | Source |
|---|---|---|
| Tile | 256 units; sim 20 Hz | DETECTION.md |
| Walk / run / sneak / crouch | 2.4 / 4.0 / 0.94 / 0.78 tiles per s (31 / 51 / 12 / 10 u/t) | DETECTION.md |
| Guard sight | 6 tiles lit, 1.8 tiles full dark (30%), cone half 31 deg | DETECTION.md |
| Camera / drone sight | 7.5 tiles cone 23 deg / 5 tiles cone 40 deg; overhead, low props do not block | DETECTION.md |
| Walking in a lit cone 3 tiles out | spotted in about 1 s; still: about 3 s; crouching across 3 tiles: about 60% (suspicious) | DETECTION.md, owner rule |
| Noise radius today | takedown 1.5 tiles, kill 2 tiles, dart 1.5 tiles, pistol 12 tiles | combat/src/config.ts |
| Lockdown | 2400 ticks (120 s); alarm levels calm, alert, lockdown | world-rules |
| KO wake | 90 s unless hidden | SCORING.md |
| Screen | about 30x17 tiles at 64 px a tile on 1080p | art scale |

"Path tiles" = walkable path length (A*), not straight-line. "Quiet route", "clever route", "loud route" are defined in section 2.

## 1. Room roles

Every room in a mission map gets one role tag (`zone.role` proposal for the map schema). A room may take two roles only where noted.

| Role | Purpose (borrowed from) | Placement rules |
|---|---|---|
| **spawn** | Calm start, read the level (Hitman public basic, Mark of the Ninja first screen) | R-SP1: no guard, camera or civilian cone reaches it for the first 10 s. R-SP2: from inside it the player sees at least 2 guard routes or posts (through a window, glass partition or doorway). R-SP3: at least 2 ways out. |
| **hub** | Central lit room many routes cross (Sapienza square, the ballroom) | R-HB1: at least 3 doors or openings. R-HB2: 70-100% LIT floor. R-HB3: holds civilians or a patrol line so it is busy but survivable. R-HB4: one per 400-800 floor tiles. |
| **chokepoint** | Door or 2-tile gap between zones, watched (Thief halls) | R-CK1: watched by exactly one post, camera or patrol line. R-CK2: an open window of at least 4 s per cycle when no cone covers it, or a lure that makes one (section 6). R-CK3: at most 2 unavoidable chokepoints on the quiet route. |
| **safe room** | Breather between hot rooms (Hitman private basic) | R-SF1: no cone reaches it unless a patrol enters it; patrols pass through it at most once per 40 s. R-SF2: has a hiding spot or a DARK pocket. R-SF3: one safe room at most 3 rooms apart along the quiet route. |
| **overlook** | See ahead before you commit (Thief rooftops, Clockwork Mansion vista) | R-OV1: from one tile the player sees the objective room's door or 2+ guards of the next zone. R-OV2: at least one overlook before each chokepoint on the quiet route. Glass partitions and interior windows (edge that blocks move but not sight) are the cheapest overlook. |
| **loop** | Two connected exits so pursuit never corners you (Thief, Sumo Digital "replace dead ends with loops") | R-LP1: every room with a guard has at least 2 exits (door, opening or vent). R-LP2: no dead end deeper than 1 room on the quiet or clever route. R-LP3: the main corridor network contains at least one ring of 4+ rooms. |
| **objective** | The special room (Hitman private personal: "it should feel special") | R-OB1: at least 2 entries (door, vent, second door, window); the one-approach lab in Sapienza is the known weak spot. R-OB2: has its own light control (switch or circuit). R-OB3: one tall prop or partition inside so the player can work out of the doorway's sight. |
| **service** | Behind-the-walls route: vent, crawlspace, back corridor, stair (Clockwork Mansion) | R-SV1: links at least 2 zones. R-SV2: not watched by cameras. R-SV3: slower or noisier than the main path (crawl speed = crouch) so it is a trade, not a free win. |
| **reward** | Optional side room (Thief side break-ins, Mark of the Ninja scrolls) | R-RW1: dead end allowed, but it has a hiding spot. R-RW2: holds an optional objective, intel or a tool stash. |
| **exit** | Where the mission ends | R-EX1: at least 2 exits per mission, at least one not the entry. R-EX2: at least one exit 15+ path tiles from the objective. |

## 2. Routes

The heart of the system. The level designer draws routes first, then places guards on them (paper flow first, per Sumo Digital in [Game Developer](https://gamedeveloper.com/design/from-pen-and-paper-to-blockouts-how-level-designers-craft-iconic-stealthy-encounters)).

| Route | Definition | Rules |
|---|---|---|
| **quiet** | Stealth only: no tool, no takedown, no disguise | RT-Q1: exists from spawn to objective to an exit (validator with the bot planner). RT-Q2: length 1.3-2.0x the shortest path. RT-Q3: open LIT floor inside any possible cone between cover pieces at most 3 tiles (at most 2 tiles within 3 tiles of a post); DIM at most 5 tiles; DARK unlimited outside 1.8 tiles. RT-Q4: crossings of a cone need a window of at least 4 s per cycle. RT-Q5: no tile on it is inside 2 guard cones at the same tick. |
| **clever** | Uses one tool or one piece of information: keycard, code, vent, outfit, circuit, lure | RT-C1: at least 1, ideally 2 clever routes. RT-C2: length 1.0-1.5x shortest. RT-C3: the info or item it needs is found on the quiet route or in a reward room (never only on the loud route). RT-C4: each clever route uses a different system (e.g. one keycard route, one vent route). |
| **loud** | Direct: takedowns, running, dart, accepting a spot | RT-L1: the shortest path; crosses 2+ cones or a camera. RT-L2: still completable with non-lethal tools (nonLethal star must be reachable on it). RT-L3: has hiding spots so a spotted player can break line of sight (section 5). |

- RT-1: **at least 3 routes to the main objective** (quiet, clever, loud) that enter the objective room through at least 2 different entries (R-OB1).
- RT-2: **at least 2 routes from objective to exit**; the escape uses at least one tile not used on the way in.
- RT-3: **the escape changes**: taking the objective changes at least one thing on the way back (a guard moves to a new post, a light comes on, a door locks, a civilian arrives). Thief and Dishonored levels "loop back on themselves"; the walk out must not be a rewind.
- RT-4: routes are seeded into the map as data (`routes.player[]` with kind quiet, clever, loud) so the bot players can replay each one and the validator can measure RT rules.

## 3. Guard roles

| Role | Behaviour shape | Numbers |
|---|---|---|
| **patroller** | Loop or ping-pong route | G-P1: one cycle 20-40 s including pauses (about 30-70 path tiles at walk). G-P2: 2-4 pauses of 1-3 s, each with a facing. G-P3: the route passes at least one lure device or dark pocket (so it can be pulled off). |
| **post** | Stands at a point, watches a chokepoint or objective | G-O1: glance (turn about 60 deg and back) every 8-15 s, so the cone has a readable rhythm. G-O2: at least one lure device within 4-8 path tiles (section 6). G-O3: back or side approach exists (a post guards a direction, not a room). |
| **sweeper** | Long slow route through many rooms; the moving threat that breaks static plans | G-S1: cycle 45-90 s. G-S2: one per 400-600 floor tiles. G-S3: never shares a room with a post for more than 5 s of its cycle (no permanent double cover). |
| **chokepoint guard** | A post on a door between zones | G-C1: lure-able (section 6). G-C2: if removed (takedown) a hiding spot within 8 path tiles. |
| **captain** | Roams between posts; questions disguises; ignores cheap lures | G-K1: one per mission from chapter 2. G-K2: cycle 60-120 s. G-K3: reacts to throwables by sending the nearest guard, not by walking there himself (Shadow Tactics' heavy guards ignore lures). G-K4: never on the quiet route's only chokepoint. |
| **knot** | 2-3 guards whose cones cover each other's backs (Shadow Tactics) | G-N1: at most one knot per 300 floor tiles. G-N2: every knot has a lure that moves one member out of the others' view, or a group lure (one guard sees bait, all go) as a designed puzzle. G-N3: a takedown inside a knot is seen unless lured first. |

- G-1: **density** 1 guard per 150-250 walkable tiles (harbour-full: 8 guards, about 1 per 190, inside range).
- G-2: guards walk believable routes from a reason to a post (Arkane: they come from where they live or drink) ([Bethesda](https://bethesda.net/en-US/news/designing-an-arkane-game-level)). Each patrol has a one-word reason in the map (`route.reason`: "smoke break", "check servers") so chatter and LLM later can use it.
- G-3: **coverage**: at any tick at most 35% of the walkable floor is inside some guard cone; no tile on the quiet route is covered for more than 70% of a minute.
- G-4: two guard cycles on the same chokepoint must not be equal length (use 23 s and 31 s, not 30 and 30) so windows drift and the player reads, not memorises a beat.

## 4. Light and dark budget

| Room role | LIT | DIM | DARK | Light control |
|---|---|---|---|---|
| spawn, hub | 70-100% | rest | 0-10% | none needed |
| corridor | 50-80% | rest | at least one 2x2 dark pocket every 12 tiles of corridor | switch at an end |
| stealth rooms (offices, storage, server) | 40-70% | 20-40% | 10-30% | switch by the door or on a circuit |
| objective | 50-80% | rest | at least one DARK or DIM 2x2 pocket | switch or circuit (R-OB2) |
| safe, service, reward | any | any | at least 30% DIM or DARK | none |

- L-1: every room on the quiet route has a DIM or DARK pocket of at least 2x2 tiles within 5 tiles of its entry door.
- L-2: at least 1 light switch per 2 stealth rooms; the switch sits 1 tile inside a door so you can reach it from the doorway.
- L-3: switching a room's lights off must not make the quiet route trivial: a dark room still has a post or patrol, because dark only cuts sight to 1.8 tiles.
- L-4: dark in spawn is never more than 10%: the start reads clearly.

## 5. Cover and hiding

- C-1: along every walk line in stealth rooms, a solid prop every 2-3 tiles (owner rule, 2026-12-16), so crouch cover is always 1-2 steps away.
- C-2: on the quiet route, max open LIT distance between cover pieces (low prop with crouch, tall prop, doorway, DARK tile) inside a possible cone is 3 tiles (RT-Q3). Crouching 3 tiles takes 3.8 s and ends around 60% meter, so a well-read crossing never spots.
- C-3: a **hiding spot** (cabinet.hide, dark service nook) within 8 path tiles of every quiet-route tile (about 3.3 s at walk) and within 6 tiles of every takedown nook (so a body can be hidden before the 90 s wake).
- C-4: 1 hiding spot per 100-150 walkable tiles overall; at least one per 2 rooms on the loud route (so a spotted player can break contact, as in Mark of the Ninja).
- C-5: no hiding spot inside a camera cone or within 2 tiles of a post's feet (a cabinet next to a guard is a trap, not a hide).

## 6. Distractions and lures (owner priority)

Distractions are the main verb of the genre (all six studied games). Each lure is placed for a specific guard and a specific outcome.

### 6.1 Catalog (data, one asset type each)

| Kind | Examples | How used | Proposed data |
|---|---|---|---|
| **throwable** | coin, paperclip box, stapler, mug, pen | Picked up (stack), thrown to a tile; noise where it lands | `radius` 3-4 tiles (coin 3, mug 4); one use each; lands on a tile, stays as a visible object until a guard pockets it |
| **device, timed** | alarm clock, kitchen timer | Set with a delay (5/10/15 s), rings at its spot | `radius` 5 tiles; `duration` 6 s; 1 use |
| **device, triggered** | printer jam, desk phone ring, radio on, coffee machine, fax, PA chime | Interact (1 s) to trigger now; it keeps sounding until a guard comes and stops it | `radius` 4-7 tiles; `duration` until fixed, or 10 s for a phone; `reset` 30-60 s before reuse |
| **remote** | phone called from another phone, PA from a desk mic, printer sent a job from a terminal | Triggered from elsewhere: the player is far away when the guard arrives | same as triggered, plus `triggerFrom` entity id |
| **light lure** | light switch, fuse box | Turn lights off: the nearest guard in sight of the change walks to the switch or fuse to fix it | `fixTicks` 60-100 (3-5 s) at the switch; fuse box `fixTicks` 400-600 (20-30 s) |
| **bait item** | open cash box, unattended phone, a "lost" keycard | A guard who sees it walks to it and picks it up; a group may all go (Shadow Tactics bottle) | `sightTrigger` true, `groupPull` 0-3 |

One event shape covers all of them: every lure emits a `lure` (or `noise`) event with `{source, at, radius, kind, priority, cause}`; the NPC layer decides who reacts by priority and distance. Event priority table and reactions belong to the AI spike (`team/design/ai-spike/`); levels only place the sources and set the radius.

### 6.2 Placement rules

- D-1: **per room**: every room with a post or a patrol pause has at least 1 fixed lure (device or switch). Rooms of 8x8 or more: 1-2. Max 3 per room (more is clutter and turns into a button-mash).
- D-2: **throwables**: the player always has the free "throw noise" (owner list); add 1 throwable pickup (stack of 2-3) every 2 rooms along the quiet route, and none inside the objective room.
- D-3: **distance to the lured guard**: the lure is 4-8 path tiles from the guard's post or nearest patrol point, and inside its hearing radius. Under 4 the guard turns but barely moves; over 8 the guard is gone so long the puzzle disappears.
- D-4: **window it opens**: walk there + investigate + walk back must open the target chokepoint for at least 8 s (at 2.4 tiles/s, 5 tiles away and a 4 s check gives about 8 s). Record the intended window per lure in the map (`lure.for: guard-id, opens: chokepoint-id`).
- D-5: **who hears it**: a designed lure reaches exactly 1 guard. A group lure (2-3 guards) is a deliberate knot puzzle (G-N2) and is tagged `group`. No lure reaches a captain without also reaching a guard first (G-K3).
- D-6: **where it pulls them**: the spot a lured guard walks to is within 2 tiles of a DARK or DIM pocket, a tall-prop corner, or a takedown nook (a tile out of every other cone for at least 4 s). This is the Hitman coin-to-a-secluded-spot pattern and Mark of the Ninja's broken bulb over a trap.
- D-7: **takedown nook**: every lure-able guard on the loud or clever route has one nook reachable by the player in at most 4 tiles from cover, and a hiding spot within 6 tiles (C-3).
- D-8: **light-switch lure**: switching off a room brings the nearest guard to the switch to relight it. So: switch 1 tile inside the door (L-2), the tiles beside it DIM or DARK when off, a tall prop or door leaf within 2 tiles to wait behind. The dark room is the trap.
- D-9: **fuse-box lure**: pulling a fuse darkens 1-3 rooms or blinds 1-2 cameras for 20-30 s and sends one guard (or a technician civilian) to the fuse box. Fuse boxes sit 6-20 path tiles from the rooms they power, in a service or storage room, and are never required for the quiet route.
- D-10: **repeat use**: the same device used again within 60 s makes the responder wary (awareness 1.5) and on the third use the guard reports it (alert). Lures are a resource, not a loop.
- D-11: **remote first**: at least one remote lure per mission from chapter 2 (call a phone, send a print job from a terminal), so the player can be on the far side when the guard moves.
- D-12: **visible plan**: every lure shows its noise ring before use and the guards whose hearing it reaches (Mark of the Ninja's aimed noisemaker preview). This fits our see-everything rule.

## 7. Cameras

- K-1: a camera covers at most 60% of its room's floor at any moment.
- K-2: a sweeping camera has a period of 6-10 s and leaves any quiet-route tile uncovered for at least 3 s per sweep.
- K-3: every camera leaves at least one blind strip 2 tiles wide along a wall it does not see (under or beside it).
- K-4: every camera has at least 2 counters reachable before it: circuit or fuse off, operator room, EMP, freezing in its edge (still factor 0.15 rewards it), a tall prop to break line of sight.
- K-5: no camera on the spawn, safe or service rooms. Cameras watch chokepoints and objective doors.
- K-6: the operator room (if any) is itself a clever-route target: reaching it lets the player loop or switch off feeds (Hitman camera tapes, Invisible Inc consoles).

## 8. Civilians as moving hazards

- V-1: civilians follow routines of 2-4 stops, cycle 40-90 s (Hitman target loops, shortened where playtests say long).
- V-2: 1 civilian per 200-400 walkable tiles; most in hubs and staff rooms.
- V-3: a civilian is never parked on the quiet route's only chokepoint.
- V-4: every phone is 8+ path tiles from any civilian stop, so a witness can be intercepted on the way (a takedown or a blocking door gives a second chance).
- V-5: civilians are where disguises matter: a disguise zone (section 9) has civilians in it.
- V-6: civilians can be info sources (overheard lines) and lure targets (a ringing phone pulls a worker, who then blocks a guard's view).

## 9. Social zones and disguises

Hitman's taxonomy, flattened for our map (`zone.access` proposal):

| Access | Who may be here | What trips suspicion |
|---|---|---|
| public | anyone | running, crouching in view, using a gadget, carrying a body |
| staff | right outfit or lanyard | no outfit = trespass (fill at normal speed); right outfit = only acts |
| restricted | named roles (security, IT) | any other outfit fills at near speed; captain questions from 4 tiles |
| private | nobody | everyone is suspicious; the objective room |

- Z-1: from chapter 2 on, at least one mission has a public or staff zone the player can cross in the open with an outfit.
- Z-2: zone edges are always a door or a floor change you can see (a carpet, a tape line); never an invisible line.
- Z-3: one public rule area per social mission to teach trespass safely (Hitman's church).

## 10. Keys, codes and information

- I-1: a keycard is 15-35 path tiles from its lock, never in the locked room, never only reachable by the loud route.
- I-2: every keycard is hinted by at least 2 sources: the dossier line plus one in-level source (note, overheard line, terminal, whiteboard). At least one hint is readable before the player reaches the lock (no "find the lock, then the key, then walk back across the map" without warning).
- I-3: every locked door has at least one bypass (another door, a vent, a window, a guard who unlocks it on a schedule) unless the lock is the objective.
- I-4: a code (keypad) has its code in 2 places: one fixed (note near the user's desk) and one spoken (overheard). From chapter 2, one of them is randomised by seed among 3-5 candidate spots (Thief Eavesdropping: 14 spots).
- I-5: per mission at least 3 info sources: 1 actionable (code, schedule, route, alternative exit), 1 lore (story), 1 that does both.
- I-6: overheard talk triggers when the player is within 4 tiles and out of sight (needs the hearing slice and a chatter "intel" tag); the line repeats on a 30-60 s cycle so a player who arrives late still hears it.
- I-7: a terminal can show a camera feed or a guard schedule (Invisible Inc intel consoles); one terminal per mission from chapter 3.

## 11. Escalation (alarm and lockdown)

Our states: calm, alert, lockdown.

- E-1: **alert** (spot reported, body found, camera call): every guard wary for 60-90 s; the captain sweeps toward the last seen point; one extra patrol enters from a stair or lift (Invisible Inc level 3, Clockwork Mansion lift guards). Decays to calm after 60-90 s with no new spot.
- E-2: **lockdown** (alarm panel, second alert inside 60 s, or a scripted trigger): lockdown doors seal for 120 s (2400 ticks). The level stays completable in lockdown: at least one service route or a code door bypasses it (validator, RT-1 with lockdown on).
- E-3: **telegraph**: a 3-5 s radio or PA warning before lockdown seals, and the sealing doors flash. Never silent.
- E-4: **show what is next** (Invisible Inc tooltips): the HUD names the next step's effect ("next: lockdown, doors seal").
- E-5: an escalation never fails the level by itself. Only the caught rule does.
- E-6: optional per mission (chapter 3): a security clock that also rises with time, 4-6 steps, each with a fixed known consequence (camera online, patrol added, doors locked). Off by default.

## 12. Optional objectives

- O-1: 1-2 per mission; each 8-25 path tiles off the quiet route.
- O-2: each one sits one ring deeper or one more cone than the route it leaves (it must pull you off the safe line: Thief's side break-ins).
- O-3: reward is information first (lore plus something useful: a code, a second exit, a dossier line for a later mission), points second (+200 each, SCORING.md).
- O-4: an optional objective never blocks the main objective or the exit.
- O-5: at least one optional is visible (a lit monitor, a strongbox) from the quiet route, so curious players find it without a guide.

## 13. Stars and feats

Our star kinds: finish (star 1), plus 2 of ghost, nonLethal, time, noAlarm, allOptional.

- S-1: the two extra stars pull in different directions: ghost + time, nonLethal + allOptional, noAlarm + time. Avoid ghost + noAlarm (ghost already implies no alarm).
- S-2: one star is reachable on a careful first run (usually nonLethal); the other needs a second run with knowledge.
- S-3: **time par** = the bot's quiet-route clear time x 1.3, rounded up to 10 s.
- S-4 (proposal, see FUN.md): 3 **feats** per mission beyond stars, Mark of the Ninja seals style, mission-specific ("never switch a light off", "leave by the roof", "the printer did all the work"). Score only, not stars.

## 14. Mission size and pacing

| Chapter | Map size (tiles) | Floors | Guards | Par | First-run target |
|---|---|---|---|---|---|
| 1 Night Shift | 24x16 to 32x24 | 1 | 2-4 | 2-4 min | 4-8 min |
| 2 Glass Tower | 32x24 per floor | 2 | 4-6 + captain | 3-5 min | 6-10 min |
| 3 Deep Grid | 48x32 | 1-2 | 5-8 + cameras | 4-6 min | 8-12 min |
| 4 Gala Night | 48x40 | 2 | 6-9 + crowd | 5-8 min | 10-15 min |
| 5 Last Signal | 64x48 | 2-3 | 8-12 + drones | 6-10 min | 12-20 min |

- P-1: an encounter zone (what the player solves at once) fits about 20x14 tiles (screen plus a little, Mark of the Ninja rule 5).
- P-2: **beat sheet** by share of par time: spawn and read 0-10% (calm), approach 10-35% (low tension, learn one guard), infiltration 35-70% (chokepoints), objective 70-80% (peak, one "moment"), escape 80-100% (something changed, RT-3).
- P-3: a checkpoint is the whole level today (fail = restart). Keep missions within the par targets above so a restart costs at most a few minutes (Mark of the Ninja rule 4). A mid-level checkpoint is a later option for chapters 4-5.

## 15. Validator and bot checklist

Machine-checkable rules for the map editor's validator (static) and the bot players (run). Static = from the map data; Bot = needs a run.

| Id | Check | How | Threshold |
|---|---|---|---|
| RT-1 | routes to objective | static path search with route kinds | >= 3, entering through >= 2 entries |
| RT-2 | routes objective to exit | static | >= 2 |
| R-EX1 | exits | static | >= 2 |
| RT-Q2 | quiet route length | static | 1.3-2.0x shortest |
| RT-Q3 | open lit run on quiet route | static with light map and cone sweep volumes | <= 3 tiles (<= 2 near posts) |
| RT-Q4 | windows on quiet crossings | bot, observe cone over a cycle | >= 4 s per cycle |
| G-P1 | patrol cycle | static from route data | 20-40 s |
| G-1 | guard density | static | 1 per 150-250 walkable tiles |
| G-3 | cone coverage | bot sample every 1 s | <= 35% floor |
| C-3 | hiding spot reach | static | <= 8 path tiles from quiet route, <= 6 from nooks |
| D-1 | lures per room with a guard | static | 1..3 |
| D-3 | lure distance to its guard | static | 4-8 path tiles |
| D-4 | lure window | bot: trigger the lure, measure chokepoint free time | >= 8 s |
| D-6 | lure destination | static | <= 2 tiles to DARK/DIM, tall corner or nook |
| K-1 | camera coverage | static | <= 60% of room |
| K-2 | camera gap on route | bot | >= 3 s |
| I-1 | keycard distance | static | 15-35 path tiles, other room |
| I-2 | keycard hints | static (count info sources tagged with the key) | >= 2 |
| L-1 | dark pocket near entry | static | 2x2 within 5 tiles |
| E-2 | completable in lockdown | static with lockdown doors closed | true |
| O-1 | optional detour | static | 8-25 path tiles |
| S-3 | par | bot quiet run x 1.3 | rounded up to 10 s |

## 16. Audit: harbour-full (48x32) against these rules

Quick read of `game/maps/harbour-full.json` (21 rooms, 8 guards, 5 civilians, 10 hiding cabinets, 3 light switches, 5 printers, 4 water coolers, 2 keycards, 1 exit). For the levels agent, not a change request.

| Rule | Status | Note |
|---|---|---|
| R-LP3 ring | pass | corridors north, south, west and east form a ring around the open plan |
| G-1 density | pass | about 1 guard per 190 tiles |
| C-4 hiding | pass | 10 cabinets |
| R-EX1 exits | **fail** | one exit (`exit-stair` at 45,1); the west stair (spawn) could be a second exit |
| R-OB1 objective entries | **check** | `door-exec` is the only door into the exec office (objective `exec-file`); add a vent or a door from `stair-west` or `manager-a` |
| I-1 keycard distance | pass | `keycard-exec` at (36,2) is about 30 path tiles from `door-exec` (10,10), another room |
| I-2 keycard hints | partial | `note-keycard` sits on the card itself; add a hint visible before the lock (whiteboard or overheard line) |
| D-1 lures | **fail** | printers and coolers exist but are props; no lure devices or throwable pickups; only 3 switches for 21 rooms |
| L-2 switches | **fail** | 3 switches; target about 7 (1 per 2 stealth rooms) |
| D-9 fuse box | missing | no fuse box entity; one in `storage` powering open-plan lights would be a good optional tool |
| K-* cameras | missing | no cameras on this floor yet (fine for chapter 1, required from chapter 3) |
| L-1 dark pockets | partial | `exec` and `meeting-2` unlit; corridors are all lit (L table: one 2x2 dark pocket every 12 corridor tiles) |
