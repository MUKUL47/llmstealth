# NPC brain (states, memory, search, reports, check-ins)

Source: `game/packages/npc/src/` (spec.ts for every number, brain.ts, civilian.ts, reactions.ts, search.ts, escalation.ts, orders.ts, watch.ts, avoid.ts), `team/design/ai-spike/PROPOSAL.md`. Owner and critic rulings: DESIGN.md 2026-12-16 (AI spike) and 2026-12-17 (NPC round 1 and 2, gameplay and levels round 3).

## Approach

A readable state machine per NPC, plus:
- a stimulus table (one current interest per guard, priority then recency),
- an incident coordinator that hands out roles (one investigates, one holds, 2-3 search),
- a room graph and a "where could the player be" grid for search and chase,
- a look controller separate from walking (heads turn independently).

No behaviour trees, GOAP or HTN: the later LLM director is the planner (see director.md).

## Guard and captain states

| State | Speed | Ends after | Then | Rank |
|---|---|---|---|---|
| patrol | walk 0.94 m/s (speed set B; was 1.875) | never (route) | patrol | 0 |
| return | walk | arrival | patrol | 0 |
| curious | stop | 3 s | return | 1 |
| investigate | cautious 0.47 m/s (set B; was 0.94) | 30 s | search | 2 |
| search | walk | 20 s | return | 2 |
| chase | chase 3.12 m/s (40 u/t, loop 2; was the run 3.44) | 5 s fallback (lost_track usually ends it after 1 s out of sight) | search | 3 |
| detain | stop | 10 s | return | 4 |

Senses events map to states: sight to curious, notice to investigate, spot to chase. An event only moves the brain to a state of the same or higher rank (a glimpse never cancels a chase).

**Chase speed and re-plan (loop 2, 2026-12-18; `speed-set-b-retune.md` §10.1).** The chase and the close-range lunge run at 3.12 m/s, about 91% of the player run (3.44); hurried director orders still use the full run. A runner on open floor gains about 0.3 m/s and is lost after 4.5-6.2 s; a player who freezes after a spot at 2 m is caught in 0.85 s (numbers.md). A chase re-plans every 0.25 s and each path starts at the chaser's own tile: when he is already past that tile's centre, heading for the next, the start tile is dropped, or he walks back to it. At 3.12 m/s that back-step lined up so he rocked in place for 1 s, lost sight and dropped the chase. Any rebuild that re-paths from a grid cell must not send a mover back to a cell centre he has passed.

## Key behaviours and numbers

| Behaviour | Rule |
|---|---|
| Approach a noticed point | Stand and look 1.5 s, walk cautiously; within 3 m of the point stop and sweep 2.5 s. Both beats let a slow player slip out. |
| Turning | 0.1 s per turn step; look-around sweeps 2 s. Head scan capped at 70 deg from the body. |
| Search | The last seen point first, then up to 5 points within 4 m: hiding spots and corners (tiles with walls or a container beside them), each with a look-around. Back to patrol after 20 s, staying wary. A guard opens a container only if he saw the hide (hide_seen) or a director "check" order says so. |
| Doors | Guards don't open doors by default; a door on a patrol route must start open. A guard wanting to pass a closed door asks the world rules (door_request) and waits up to 2 s. |
| Fixing things | A guard fixes a distraction only within 2 m of its source, after its reset time. After a fix he stays on route at least 1 s before anything else pulls him off. Fix errands never time out. |
| Breaker fixer (levels round 3) | A fuse box or breaker can name its fixer (the rota's man): he answers the cut wherever he is and nobody else does. He walks (through doors) to the `checkFirst` box first if set, then to the real box, and works it only within 2 m, so a breaker's dark window is its full length. |
| Leash (levels round 3) | Route data can give a post guard a leash in tiles (Kestle: 3). A glimpse, a coin or a noise makes him stare from his post, not walk; only a device, a light lure or a fix errand takes him past the leash. |
| Props (levels round 3) | A sidecar can say a guard props a door when he leaves his post (Kestle props the stuck side door on his relight walk), so the note, the system and the route agree. |
| Door slam (gameplay round 3) | A door the player shuts on a chaser within 2.5 m holds him 1 s, about the time senses needs to lose track. |
| Hard-floor runs | A run step heard on tile, raised or metal floor always sends the guard to look and breaks any director order. |
| Exit post | Lockdown, or a spotted player carrying the objective: the nearest free guard posts at the exit nearest the player; it overrides director orders. |
| Notices | One `noticed` per observer per 5 s when its meter reaches suspicious on the player; every second one is half an alarm step. |
| Level hooks | `onObjective` can post a guard for a time with a choice of spots picked per run (Dead Hours: Marrow holds one of 2 spots for 45 s, Pike runs to the service door for 40 s after the log). |
| Coin | The guard looks around 3.5 s before pocketing, and only pockets within 1 m. |
| World memory | A door left open, lights off, a missing or moved pickup (coin, can moved more than 1 m): the guard becomes wary for the rest of the mission; the first time per cause he also does one 8 s checking detour. |
| Notice range | A guard on route notices a light group off or a door left open within 5 m with a clear line. |
| Bodies | Seen in a plain cone: 6 m, 31 deg half-angle. A found body raises the alarm tier. Deferred (round 3 integration, M): the finder walks to the body, kneels and revives it early. |
| Woken guards | Radio and search. KO lasts 90 s (dart 180 s) unless the body is hidden. |
| Route variety | Each route pause varies by up to +-30% (seeded); each guard starts 0 to 2 s late. |
| Avoidance | NPCs bend right around each other; after 0.5 s the lower rank gives way (becomes passable); after 2 s last-resort overlap. |
| Touch catch | Collision discs plus 6 cm; a bump needs real contact (2 cm). |
| Stuck and repath | Repath every 0.25 s while moving; stuck after 1 s. |

## Radio

- Radio calls reach 12 m in a straight line, through walls.
- Roll call (critic round 3, call and answer): one net-wide roll call every 45-90 s (seeded). Control calls each guard in turn, 2.5 s apart; each answers in his own voice (`radio_check`). A downed guard's turn emits `radio_check` with `missed` at his body (his radio calls, unanswered), so the missing answer is the clock on a body; 5 s later the nearest partner reports `guard_missing` and searches the missing guard's last route point. Under alert or lockdown the interval halves. (Before round 3: every guard checked in on his own 35 s timer.) In a level whose facility clock has a roll_call step, the clock owns the timing and the automatic interval is off (c1-l3: every 60 s real); see facility-clock.md.
- Route sets and dark retreat (c1-l3): a clock step can swap a guard's active route set on a tick (early, late, vault-open, cab) and post him somewhere for a set time. A guard can be afraid of the dark (`darkRetreat`): when the lamp over his route goes off he walks to a lit fallback route and comes back when it is on (Lowell).
- A spotted player carrying the objective: the nearest free guard posts at the exit nearest the player (one guard per exit).

## Civilians

| State | Rule |
|---|---|
| work | Walks a work route at 1.56 m/s with stops (pauses +-30%). |
| flee | On witness, a seen takedown within 5 m, or a body seen (5 m, 51 deg): runs at 3.125 m/s to the nearest guard (or phone); reports within 1.5 m (`report`), the guard investigates the reported point. A flight that reaches nobody in 30 s ends in shaken without a report. |
| shaken | Stands still 20 s, then back to work. |

Woken civilians run and report. Civilians never catch and never count as a spot (a witness counts against the "unseen" star).

## Cameras, operator, drones

- Camera: fixed or sweeping, overhead vantage, deaf. A camera spot sends `camera_call` to its operator, who confirms in 3 s, then raises the alarm (or the level wires it straight to the alarm). Feed looping is planned (events declared, no producer).
- Drone: flies at 2.19 m/s, docked drones take off on alert or lockdown. Overhead vantage, half hearing. Chasing, searchlight drones are planned for chapter 5.

## Personality traits

Integers 0..100, default 50: vigilance (fill speed), curiosity, courage, discipline, chattiness. Named guards set them (Marrow vigilance 70 / discipline 85; Pike 65 / 35; Mags curiosity 20). Only vigilance feeds a formula today; the rest are read by the director and chatter.

## 3D translation

| 2D concept | 3D version |
|---|---|
| Tile paths with disc fit and string-pulling | Navmesh with agent radius 0.3 m (player 0.35 m). Off-mesh links for doors, stairs, vents. |
| Search spots = tiles next to walls or containers | Pre-baked search points on the navmesh (corners, behind cover, beside lockers), plus the same last-seen-first order. |
| Head look controller | Head and spine IK on the rig; the vision frustum is parented to the head bone. |
| Bubbles over heads for barks | World-space speech bubbles (third person) or subtitles with a direction (first person). Overheard speech from unseen guards is captioned by default, the speaker named only once seen (story round 3). |
| Leash and props in route data | Same data on the 3D route; the prop needs a door-wedge animation. |
| Door slam on a chaser | A door-hit stagger animation on the guard. |
| Room graph | Same graph, built from rooms and portals in the level data. |
| Same floor only | Multi-floor paths need floor links and per-floor search (planned c2-l1). |

New animation needs come from these behaviours; see asset-inventory.md.
