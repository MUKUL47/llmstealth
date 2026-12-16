# NPC behaviour model before the LLM: proposal

Game designer, 2026-12-16. Builds on `RESEARCH.md` (sources there, cited here by game name), `content/design/DETECTION.md` and the C10 code in `game/packages/npc/src`. Units: 20 ticks per second, 256 units per tile. All numbers are data (spec files), tunable, and only defaults.

Owner direction applied: be riskier (defaults lean harsher than the genre median), distractions first-class, one shared event structure, no LLM in any per-tick path.

---

## 1. Architecture

**Recommendation: keep the rank-gated FSM as the mode layer; add five small data-driven services around it. No behaviour tree, no GOAP/HTN.**

1. **Mode FSM per NPC (exists).** States = what the player reads (`patrol`, `curious`, `investigate`, `search`, `chase`, `detain`, plus `return`, `fix`, `post`). One state at a time, rank gate, timers. Same shape as TLOU skills and MGS phases.
2. **Stimulus layer (new).** Every distraction, noise, tampered object, body, report and director hint is a `Stimulus` with data from one table (§6). Routing is done at the stimulus, not per NPC (Mark of the Ninja): it finds who can sense it, assigns roles, writes one `interest` into each brain. One interest per NPC, priority wins, equal priority newest wins.
3. **Incident coordinator (new).** A group record for one cause (distraction, lost target, body): role tickets (investigator, holder, searchers), a search-spot pool, timers, give-up. Replaces the current "every guard in 12 tiles comes" radio.
4. **Spatial knowledge (new).** A room graph (rooms + portals, generated from map edges and doors) for sound distance, "cover the exits", search areas and the director's vocabulary; a coarse belief grid for search and chase (TLOU search map, Dishonored 2 flood).
5. **Look controller (new).** Where the cone points is separate from where the body walks: stimulus > glance > doorway/gap glance > scan arc at stops > path direction.
6. **Scoring only inside choices.** Small utility scores pick *who* goes, *which* search spot, *which* idle point, *where* to glance. Never the top-level state (keeps it readable). Ties broken by the seeded RNG stream, never `Math.random`.

Trade-offs:
| Option | Why not (now) |
|---|---|
| Behaviour tree | Running-node state is painful in a hashed, saved component; our 7-9 modes don't need it; designers edit data tables, not trees |
| GOAP / HTN | Unpredictable for a puzzle-like stealth game; the LLM director is our planner layer (C25) |
| Pure utility top level | Opaque; "?" and "!" must map 1:1 to modes |
| Potential fields / staleness patrols | Better catchers in papers, but unreadable patrols; we keep authored routes and put adaptivity in search only |

---

## 2. Modes and numbers

Ticks at 20 Hz. "Now" = current `GUARD_SPEC`. Bold = change.

| Mode | Enters on | Behaviour | Numbers (proposed) | Now |
|---|---|---|---|---|
| patrol | start, return done | route, stops, idle points, look controller | walk 24 u/t (1.9 t/s) | same |
| curious | meter > 0 (`sight`), faint sound | stop, **reaction delay**, turn cone to point; bark tier "?" | react 6 ticks (0.3 s), then turn; hold 60 ticks; ends `return` | no react delay |
| investigate (cautious) | `notice` (meter 33%), distraction stimulus, tamper | hold and look 30, walk cautious to **line of sight** of the point (not onto it), stop 3 tiles short, sweep 50, then reset action if any, then **end** | cautious 12 u/t; cap 600; **after phase 1 go `return`, not `search`** unless something was found | always goes to `search` |
| search (aggressive) | lost target after chase, radio report, body, hostile sound, 3rd distraction | coordinator hands out search spots; walk with glances; marks spots searched by sight | **2-3 searchers per incident, 40 s (800 ticks) normal, 60 s wary; spots within 6 tiles / 2 rooms; staggered give-up 0-60 ticks per guard** | 400 ticks, random tiles in 4-tile square |
| chase | `spot` | run to live position; on LOS loss keep **intuition** 40 ticks (2 s), then run to the flood destination (§5.3) | run 44; lose-track 100 | lose-track 100, runs to last seen tile |
| detain | caught | stop, face | 200 | same |
| return | timers end | walk back to the route, **barks "Must be nothing" (cautious) or "Keep your eyes open" (aggressive)** | walk | same, no bark |
| fix (new label; today investigate+task) | tampered object / device reset | walk to the object, use it, then `return` (or `search` for lights) | use 40-60 ticks | `afterFix` exists |
| post (new) | coordinator holder role, director order | stand at a choke / position node and watch a portal | 20-60 s, from incident or order | prototype only |

**Escalation ladder (facility, new, §5.5).** calm → wary → searching → alarm. Wary is permanent for the level once reached by a body, a seen take-down, a lost chase or a 3rd distraction strike. Matches `drone.wakeLevel` 0..3 already in spec.

**Reaction delays** (Thief time filter, TLOU timers): curious turn 6 ticks; hear-glance 8 ticks; investigate walk-off after `approach.holdTicks` 30 (exists); radio received → move 10-20 ticks (seeded, so a group never moves as one); give-up stagger 0-60 ticks.

**Riskier defaults (owner: "be riskier").** Searching awareness x2 already in DETECTION.md; add: search 40 s instead of 20 s, 2-3 searchers instead of 1, cautious investigators cover the room's exits on arrival (one 90° sweep each portal in sight), wary guards check one dark corner per room they pass.

---

## 3. Patrol and roaming model

Data per route (extends `NpcRoute` / `NpcWaypoint`):
```
route: { id, mode: loop | pingpong, waypoints: [...], phase?: ticks, idle?: [IdleSlot] }
waypoint: { at, floor, pause?, face?, look?: LookScript, door?: "check" }
LookScript: { arc: [-45, 0, 45] (degrees from face), stepTicks: 20 } | { at: [x, y] }   // window, door, desk
IdleSlot: { object: entityId (smart object), weight, ticks: [min, max], every: n laps }
```
- **Stops** use `pause` and a `look` scan instead of a frozen cone (now: optional `face`, no scan).
- **Idle points as smart objects** (water cooler, window, desk, vending machine, smoking spot): the object carries the animation/pose, duration and where to look while using it (GAIP schedules and smart zones). A route may detour to one idle slot every `every` laps.
- **Seeded variation, bounded:** pause length ±25% (prototype ±30%), idle slot choice by weight, start phase offset per guard (0..1 lap). Never vary the path shape or speed beyond ±5%: the player must be able to time a guard after watching one lap. Stream: `npc.patrol` per guard id.
- **Partners and check-ins** (Blacklist disappearing NPC, prototype missing guard): guards with overlapping earshot for 10 s who then lose each other for 5 s get a `missing` stimulus (priority 2); captains/operators call scheduled radio check-ins (story already assumes them); no answer in 10 s → `missing` incident at the guard's last route point.
- **Civilians:** same route data plus a schedule (time block → route or idle slot), GAIP ch36. They never patrol; they work. Reactions in §8.

---

## 4. Looking model

The cone heading = body heading + head offset (−4..+4 of the 16 headings, ±90°). Head turns 1 step per tick (450°/s), body 1 step per 2 ticks (now). The look controller picks the head target by priority each tick:

| Prio | Target | Duration | Source |
|---|---|---|---|
| 1 | Live stimulus / last seen point while curious+ | while it lasts | DETECTION.md: looking at you raises centrality |
| 2 | Glance at a heard sound below the investigate threshold | 20 ticks, then back | Blacklist, Thief |
| 3 | Door and gap glance while walking: passing a portal or opening side-on (room graph), 50% by seed, more when wary (80%) | 12-16 ticks | Welsh gap detection |
| 4 | Scan arc at stops (`LookScript`), or default `[-45, 0, +45]` 20 ticks each | stop length | Shadow Tactics turning cones |
| 5 | Wary: a dark corner of each room entered (light < DIM) | 16 ticks | owner: be riskier |
| 6 | Path direction | | |

Flashlights: later, as a guard item that adds light at the target (DETECTION.md open item), and a candidate MGSV-style adaptation ("after 2 take-downs in the dark, guards draw lights").

---

## 5. Hearing, search and coordination

### 5.1 Hearing
- **Distance:** path through the room graph (Blacklist eq. 28.1): inside one room Euclidean; else source → nearest portal into next room → ... → listener. Closed door portal adds `doorCost` (256 u now); wall cost no longer applies because sound goes around through portals. A sound with no portal path within its radius is not heard (Mark of the Ninja).
- **Response tiers** by `left = radius − pathDistance` as a fraction of radius: ≤ 0 nothing; < 25% glance (prio 2 look); ≥ 25% investigate (cautious or aggressive by the stimulus category); `hostile` category (gunshot, scream, alarm) always aggressive + radio.
- **Footsteps dedupe:** same source + kind within 2 tiles and 40 ticks refreshes the interest position instead of a new one.
- **Fairness:** a guard the player has never had in view this level and that is off camera hears footstep-class sounds at 60% radius (Blacklist halves; we are riskier). Every heard sound gets a "?" with a direction tick on the guard and a ring on the source.

### 5.2 Responder selection (who goes, who holds)
At the stimulus, candidates = everyone who sensed it. Score = 1000 − path distance (units/8) + 200 if idle on route − 300 if already on an incident + vigilance/2 + curiosity/2. Then by category:
| Category | Investigators | Holder | Others |
|---|---|---|---|
| benign/ambient (device beeps, phone ring) | 1 (nearest staff or guard) | 0 | glance |
| distraction (coin, bottle, knocked prop) | **1** | 1 if 2+ in range: barks "Go check that", stays, faces the point | glance, bystander |
| tamper (light off, door open, device jammed) | 1 (first witness claims, Blacklist) | 0 | glance |
| hostile (gunshot, body, scream, radio report) | 2-3 searchers | 1 holder at the nearest portal of the area (TEAS "cover the exits") | wary |
Holder/investigator pairs say a two-line exchange (FEAR, Blacklist): "Hear that?" / "I'll go."

### 5.3 Search and chase
- **Belief grid:** one coarse grid per floor (1 cell = 1 tile, int weights 0..1000), only around active incidents (radius 10 tiles). Seed at the last known point; spread to walkable neighbours each 10 ticks with decay; cells in any guard's live cone are cleared (TLOU). Integer math only, keeps replay determinism.
- **Chase destination** on LOS loss after the 2 s intuition: Dishonored 2 flood with a barrier behind the player's last direction; data `H 20, MH 25, MS 20/30/40` by difficulty easy/normal/hard. Arrive → bark → `search`.
- **Search spots:** from the belief grid: hidden tiles (not visible from the estimated position), tall-prop corners, cabinets/hiding objects, portals of the area. Coordinator gives each searcher the best free spot (score: belief weight, distance to searcher; no pull toward the real player position: honesty over Welsh's "intuition" pull). A searcher's cone marks spots searched every 20 ticks. Pool empty or time over → searchers leave one by one.
- **Hiding spots:** cabinets get searched by aggressive searchers only (prototype rule: each cabinet once per 20 s); cautious investigators never open them.

### 5.4 Radio and squad
- A spotter radios after 10 ticks (hand on radio at "alerting" stage, DETECTION.md). Receivers in range join the **incident** rather than each running to the point: coordinator assigns 2 searchers + 1 holder; the rest go `wary` and keep their routes (MGS caution). Now: every guard within 12 tiles investigates the point.
- Captain = coordinator voice: if a captain is alive and on the floor, its role scoring gets +1 searcher and it barks the assignments. Without a captain, the spotter barks them.
- Radio delay 10-20 ticks per receiver, seeded.

### 5.5 Facility alert ladder
| Level | Name | Enter | Effect | Leave |
|---|---|---|---|---|
| 0 | calm | start | routes | |
| 1 | wary (sticky) | body, seen take-down, lost chase, 3rd distraction strike, missing guard confirmed | awareness wary (x1.5 fill), no idle slots, door/corner glances 80%, pauses −30% | never this level |
| 2 | searching | spot, radio report | incident(s) active, +1 searcher | all incidents closed + 30 s → 1 |
| 3 | alarm | operator confirms camera spot, alarm button, civilian reaches a phone | lockdown (C10/C12 rules), drones launch, posts at exits | 120 s → 2 |
Readable steps only (Invisible Inc): the HUD shows the level word and what it changed.

---

## 6. Distractions and the shared stimulus structure

### 6.1 One structure for every event
Definition (data file per kind, `content/npc/stimuli/*.json`, validated like detection.json):
```
StimulusDef {
  id: "coin_land" | "bottle_smash" | "printer_jam" | "phone_ring" | "radio_on" | "lights_off" | "door_open" | "body" | "gunshot" | "footstep_run" | ...
  sense: "sound" | "sight" | "both"
  soundRadius: units            // 0 = silent; heard if room-graph path <= radius
  loudness: 0..100              // already in the noisy component
  sightCue: { range: units, needsLight: bool } | null   // seen in a ground observer's cone (smoke, broken glass, open door, dark room)
  priority: 0..20               // MotN-style; equal = newest wins
  category: "ambient" | "distraction" | "tamper" | "hostile"
  responders: { investigators: n, holder: bool, glance: bool }   // defaults from category table §5.2
  approach: "los" | "touch"     // cautious = stop at line of sight; touch = walk onto it (pick up, switch)
  reset: { action: "none" | "pickup" | "relight" | "switch_off" | "answer" | "close" | "fix", ticks: n, emits: eventType }
  ttlTicks: n                   // after this the stimulus expires unseen
  recencyTicks: n               // tamper only: older than this is not suspicious (Blacklist 5 s vs 5 min)
  rediscoverable: bool          // false = each NPC reacts once
  dedupeUnits: n                // same kind within this range refreshes, not new
  strike: 0..3                  // weight toward the abuse counter (§6.3)
  bark: { first: lineId, generic: lineId, fallback: "?" }
}
```
Runtime component on a stimulus entity (hashed): `{ def, x, y, floor, source, cause, hop, tick, discoverers[], claim, incident, resolved }`. `cause` and `hop` are the existing brake fields (DESIGN.md brakes). Every existing event maps onto it: `noise` (coin, bottle, run), `lights_switched`, `door_opened`, `power_cut`, `body_found`, `report`, `witness`, camera `spot`.

Example rows:
| id | sense | radius | prio | category | investigators | approach | reset | strike |
|---|---|---|---|---|---|---|---|---|
| coin_land | sound | 4 tiles | 4 | distraction | 1 (+holder) | touch | pickup 30 | 1 |
| bottle_smash | both | 7 tiles | 4 | distraction | 1 (+holder) | los | none (sweep shards) | 2 |
| printer_jam | sound | 3 tiles | 2 | ambient | 1 staff, else guard | touch | fix 60 | 1 |
| phone_ring | sound | 5 tiles | 2 | ambient | 1 staff, else guard | touch | answer 80, "nobody there" bark | 1 |
| radio_on | sound | 5 tiles | 3 | distraction | 1 | touch | switch_off 20 | 1 |
| lights_off | sight | room | 3 | tamper | 1 first witness | touch (switch) | relight 20, then cautious look | 1 (2 if repeated) |
| door_open | sight | 5 tiles | 2 | tamper | 1 first witness | touch | close 10 | 1 |
| gunshot | sound | 20 tiles | 10 | hostile | 2-3 + holder | los | none | n/a |
| body | sight | 6 tiles | 10 | hostile | 2-3 + holder | touch | "check pulse" 40 | n/a |

### 6.2 Reaction flow
1. Stimulus spawns; routing finds sensers (room-graph path ≤ radius for sound; cone + LOS + light for sight).
2. Roles assigned (§5.2); each brain gets one interest if its priority ≥ the current one.
3. Investigator: curious (react 6) → hold and look 30 → walk cautious (distraction) or walk (tamper) to `approach` point → sweep 50 → reset action → bark → `return`.
4. Holder: faces the point, barks, waits up to 300 ticks; if the investigator does not come back (down, or 2× the expected time) a `missing` stimulus spawns at the investigator's last position with holder as first responder (Welsh, Blacklist).
5. Bystanders: glance 20 ticks, interest priority lowered.
6. Resolved: stimulus marked `resolved`; never re-triggers for its discoverers.

### 6.3 Abuse limits (diminishing returns)
Two counters, both hashed, both decay:
- **Per guard `doubt`** (0..3): +strike when this guard investigated a distraction/tamper and found nothing. −1 per 60 s with no new strike.
- **Per room `heat`** (0..5): +strike per distraction/tamper resolved in the room; −1 per 90 s.

| State | Response to the next distraction |
|---|---|
| doubt 0, heat < 2 | normal: 1 investigator, cautious |
| doubt 1 or heat 2 | investigates at walk (not cautious), skips the 3-tile stop, bark "Again?" |
| doubt 2 or heat 3 | aggressive search in that room (2 searchers), awareness searching, radio "Someone's messing with the [room]" |
| doubt 3 or heat ≥ 4 | facility goes wary (sticky); this guard ignores distraction-category stimuli (glance only) for 120 s but keeps tamper and hostile reactions |
Same-kind repeats (coin, coin, coin) count double strike from the 2nd within 60 s. A seen thrower (meter ≥ suspicious when the throw happened) skips straight to aggressive. Owner tunes how strict this is (open question 2).

### 6.4 Readability for distractions
- Ring on the source in the sound's colour, radius drawn (Mark of the Ninja), already planned for C09 hearing.
- Investigator: "?" plus a thin line to the point; holder: "?" and a "stays" pose; bark tier 1 names the cause the first 2 times per kind per level ("Printer again?"), tier 2 generic, tier 3 "Huh?".
- Strike state shows as a small tally on the guard's ring (1-3 marks) so the player sees "this guard is getting fed up". Room heat shows only on easy.

---

## 7. Cameras and operator
Exists: operator confirms a camera spot in 60 ticks, then alarm. Proposed: the operator **creates a hostile incident** at the camera's last-seen point (2 searchers + holder from the coordinator) on confirm, and raises the ladder to 3 only if a guard confirms or a second camera spots within 30 s (riskier but fair: one glimpse on a feed does not lock the building). Looped/unpowered feeds: operator radios a guard to check the camera after 20 s (`tamper`, reset = fix 80). Scheduled operator check-in calls per story.

## 8. Civilians
Exists: work route, flee to nearest guard on witness/body/take-down, report, shaken, back to work. Proposed: schedules and smart-object jobs (§3), react to distractions as `ambient` responders first (printer, phone are their job: civilians make the best lures for the player and keep guards free), gossip later (post-v1 director). Civilians never search; they report a point (Monaco) and the guard investigates it.

---

## 9. Fairness rules (hard, tested)
1. The brain reads the player's position only through: detection state (`inSight`, `lastSeen`), stimulus payloads, radio/report payloads. Never `Transform` of the player except for touch catch (physical contact) and while `inSight`.
2. No breadcrumbs, no pull toward the real position in search scoring, no teleporting, no spawning in view.
3. Intuition allowed: 2 s of live position after LOS loss in chase only.
4. Sound needs a room-graph path; nothing through solid walls.
5. Every reaction that changes a guard's mode shows an icon or bark the same tick.
6. Group never moves as one: seeded 10-20 tick offsets on radio, 0-60 on give-up.
7. Difficulty scales numbers (meter fill, hearing radius, search time, MS), never adds hidden knowledge.
8. The director (later) obeys rules 1-2: it sends to areas, not to the player.

## 10. Measuring it (bots and soak runner)
Per run, from bus events (headless, seeded):
- time from `spot` to every guard back at rank 0 or wary; incidents open > 120 s (stuck);
- searchers per incident (target 2-3), investigators per distraction (target 1), share of stimuli with zero responders;
- distraction strikes per guard; % 3rd strikes that escalated; loop exploit check: a bot that throws coins at one spot 10 times must end up facing a wary room, not a guard walking back and forth 10 times;
- search coverage: % spots marked searched; time to find a bot hiding in a cabinet in the search area;
- chase: distance between flood destination and true player position at give-up (should be > 0 most runs: no omniscience);
- **knowledge-leak test (core test):** two worlds with the same seed and inputs, differing only in the player's position inside a region no observer can sense; all NPC components must hash equal for N ticks. Any difference = a cheat.
- chain depth and events/s caps (existing brakes invariants); same seed replays identical.
- Planner bot win rates per strategy (playtest/ harness) before and after each slice; a slice that makes "ghost" 100% again or "distraction" 0% gets tuned.

## 11. What the LLM director will control (C25) and what stays deterministic
Deterministic always: perception and meters, hearing routing, look controller, movement, pathing, catch, stimulus roles defaults, abuse counters, alert ladder rules, brakes, validator.

Director hooks (one `order` slot per NPC plus incident-level orders; the rules director fills the same slots first):
| Order | Args | Bounds |
|---|---|---|
| investigate | npc, room or point | areas only, never the hidden player cell |
| sweep | 1-2 npcs, room list | max 3 rooms, 90 s |
| post | npc, portal/position node | 20-90 s, not on the only path to the objective |
| hold / resume | npc or squad | 20-40 s |
| restore | npc, device | while broken |
| lock / unlock | door | timed, keycard or vent counter must exist |
| reassign route | npc, route variant id | from authored variants only |
| check-in call | squad | starts the missing-guard logic |
| set mood | npc, vigilance/curiosity delta | ±20, timed |
| alert step | facility | +1 within ladder rules, never skip to 3 |
| choose responder | incident | pick among the coordinator's shortlist |
Orders sit at a rank between patrol and investigate: any own perception interrupts, then the order resumes (prototype layer 2 behaviour).

---

## 12. Map to `packages/npc` today, as build slices

Keep: rank-gated FSM (`brain.ts`), `GUARD_SPEC` data, approach hold/stop/look, door requests and keys, `NpcMark` start/byNpc/claim, fix tasks (relight, close), body found → lasting wary, operator confirm, drone wake level, civilian flee/report/shaken, seeded `npc.search` stream, brake fields on events.
Change: hearing distance (straight-line cost → portal path), radio (all-in-range → incident roles), investigate → search always (→ cautious ends after phase 1), search goal (random tile in a square → coordinator spots), chase after LOS loss (last tile → intuition + flood).
Add: stimulus defs + routing, roles, abuse counters, look controller, idle slots, room graph, belief grid, alert ladder, barks events, order slot.

Small slices, each one feature, each with tests on core mechanics only:
| # | Slice | Touches | Test |
|---|---|---|---|
| S1 | `StimulusDef` table + validator; wrap `noise`, `door_opened`, `lights_switched` into stimuli (no behaviour change) | new `stimulus.ts`, reactions.ts | same seed = same hash as before |
| S2 | Priority + one interest + dedupe + once-per-discoverer | brain onEvent, reactions hear/perceive | priority/newest unit tests |
| S3 | Roles at the stimulus: 1 investigator, holder, glance; bark events | reactions, new `roles.ts` | 3 guards + coin → exactly 1 walks |
| S4 | Cautious vs aggressive split (distraction ends after phase 1) | spec states, brain arrive | coin never leads to search |
| S5 | Reset actions: pickup, switch_off, answer, fix for devices | reactions fix(), world-rules event | coin removed; printer fixed |
| S6 | Abuse counters doubt/heat + escalation table | new component, reactions | 3 coins in a room → wary |
| S7 | Missing investigator / partner check (10 s + 5 s) | reactions | KO investigator → holder comes |
| S8 | Look controller: head offset, glance, scan arcs, door glance | brain act/turnToward, route data | cone sweeps at a stop |
| S9 | Patrol idle slots + seeded pause/phase variation | brain pickGoal/arrive, route schema | variation bounded ±25% |
| S10 | Room graph from map edges/doors | new `rooms.ts` (or world-rules) | rooms and portals of harbour-4 |
| S11 | Hearing by portal path | common soundCost → path | no hearing through a wall with a far door |
| S12 | Incident coordinator + radio roles + staggered timers | reactions radio, new `incident.ts` | spot → 2 search, 1 hold, rest wary |
| S13 | Belief grid + search spots + searched marking | new `belief.ts`, brain search | search covers spots, ends |
| S14 | Chase intuition + flood destination | brain chase | corridor vs open room destinations |
| S15 | Facility alert ladder 0..3 + HUD event | new or missions | sticky wary, timed decay |
| S16 | Camera operator → incident; civilians as ambient responders | watch.ts, civilian.ts | camera spot sends 2 |
| S17 | Soak metrics + knowledge-leak test | bots, headless | leak test green |
| S18 | Order slot + rules director (C25 prep, no LLM) | brain, new `orders.ts` | order interrupted and resumed |

Order of value: S1-S4 make distractions right (owner priority), S6-S8 make guards feel aware, S10-S14 make the search feel smart, S15-S18 tie it to the facility and the future director.

---

## 13. Top 10 behaviours to feel smarter than jam games (value/cost)

| Rank | Behaviour | Why it reads as smart | Cost | From |
|---|---|---|---|---|
| 1 | One goes, one holds, with a two-line exchange | Feels coordinated, lets the player split pairs | S (S3) | MotN, TLOU, FEAR |
| 2 | Distraction fatigue: "Again?" → search → wary | Kills coin spam, guards seem to learn | S (S6) | Hitman's failure, Blacklist cooldowns |
| 3 | Guards fix what you change: relight, pick up the coin, close the door, answer the phone | The world pushes back; no permanent cheese | S (S5, partly exists) | Blacklist, Hitman |
| 4 | Glances: at noises, through doorways, scan arcs at stops | Cones move like heads, not radar | S-M (S8) | Welsh gap glance, Shadow Tactics |
| 5 | Missing partner / investigator not back → buddy checks | Picking guards off has a cost | S (S7) | Blacklist 10 s + 5 s, Welsh |
| 6 | Cautious vs aggressive search with readable end barks | Right reaction size per cause | S (S4) | Welsh |
| 7 | Sticky wary facility + readable ladder | Actions have lasting consequences, no rubber band | S-M (S15) | MGS, Invisible Inc, Blacklist |
| 8 | Search that shares cleared spots and covers exits | No two guards checking the same corner; dead ends get guarded | M (S10, S12, S13) | Blacklist TEAS, Welsh, TLOU |
| 9 | Chase to where you could have gone (flood), then give up visibly | Fair but sharp; players can bait traps | M (S14) | Dishonored 2 |
| 10 | Sound around corners via doors, shown as rings | Hearing feels fair and learnable | M (S10, S11) | Blacklist, MotN |
Runner-up: MGSV-style adaptation per level (after 2 dark-room take-downs guards carry lights; after 2 vent uses they watch vent grilles) as a director-owned order later.

---

## 14. Open questions for the owner (feel only)
1. **One distraction, how many come?** Always exactly one investigator (puzzle-clean, Shadow Tactics/MotN) or two when two guards stand together (riskier, harder to split)? Recommendation: one goes, one holds and watches.
2. **Distraction fatigue strictness.** Proposed: 2nd in a room = faster check, 3rd = room search, 4th = facility wary. Gentler (3/4/5) or harsher (2nd = search)?
3. **Patrol variation.** ±25% pause and seeded idle-point detours, fixed paths. Or perfectly fixed patrols (pure puzzle, solvable by watching once)?
4. **Show guards' intent?** Draw the investigator's line to its target and strike marks on guards (very readable, less tense), or only icons and barks (tenser)?
5. **Chase intuition.** Allow the 2 s "they still know where you went" after you break sight (feels sharp, shipped in Halo/Crysis), or strictly last-seen only (more forgiving)?
6. **Camera spot.** One confirmed camera spot sends searchers but no full alarm (proposed), or straight to alarm (harsher, classic)?
