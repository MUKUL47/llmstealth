# Critic round 2: level design and balance (2026-12-17)

What I ran (build in `game/apps/web/dist`, dated 2026-12-17 10:15, served on 127.0.0.1:8822):
- Bot soaks, 40 runs per style, on all 5 maps: `node tools/maps/c1-soak.mjs <map> 40`.
- About 60 bot traces: `trace-bot.mjs`, 10 seeds x ghost/normal on c1-l2, harbour-4 and harbour-4b, plus reckless.
- A route-slack probe (my own, `scratchpad/levels-guardrail.mts`). It runs every scripted winning route x seeds 1-20 x a ±10-tick (±0.5 s) shift on each wait.
- A light probe: `lightAt` per zone.
- A spawn-idle probe: 120 s x 10 seeds.
- A side-door probe on harbour-4: 30 variants.
- Browser runs through the live page's command path (`?harness`, `__demo.script`): a 10-seed sprint on c1-l2 and the harbour-4b light switch.
- Whole-map shots of every level.

The shot `r2-levels-c1-l2-rush-realkeys.png` is a failed real-key steering attempt: it got stuck at a closed door. Ignore it.

## 1. Verdict

- **Dead Hours, the "real test", is beaten by sprinting.** The reckless bot wins 82.5% in 15 s, and 14 of those 33 wins are never even spotted. The careful bot loses more than the reckless one (normal 32.5%). The level is an out-and-back from the spawn, which is also the exit, through one door.
- **The prologue holds up only on its bot numbers.** One guard (Kestle) only ever catches reckless runners. The careful golden path is a 24 s coin toss in the corridor. The advertised side-door route can't be proven: 0 of 30 attempts.
- **Every map is rectangles.** No map uses an angled wall, and nothing checks the "2 routes, ±0.5 s" guardrail the method demands. The bots can't peek, throw or flip a switch, so the soak only measures one verb set.

**Score: 3 / 10.** Invisible Inc and Hitman levels have several readable ways in and a punishing way out. Here, each level has one real line, and running it fast is the best strategy on the level that matters most.

## 2. Round-1 check (my area)

| finding | status | evidence |
|---|---|---|
| F1 spawn inside the patrol turnaround | fixed | Idle 120 s at spawn, seeds 1-10: no notice, spot or caught on harbour-4, 4b, c1-l1 or c1-l2 (`levels-probe.mjs`). |
| F12 harbour-4 rewards rushing | half | Normal now wins 47.5% (inside the band), but in **24 s** against the ghost's 151 s and a par of 150 s: a straight walk (keycard → aisle → corridor → manager door → stair). It's caught 6 of 10 times at corridor (11,10) by Brannock's phase (trace seeds 1-10). The "north desk row as a cover lane" is still not walkable on harbour-4: chairs block (5,0), (6,0), (10,0) and (11,0). The second lure was never placed. |
| F13 harbour-full useless NPCs | half | Down from 5 to 3 useless (captain, guard-server-post, civ-kitchen). Ghost wins 40% and normal 50%: careful play is inverted. Not playable in the demo. |
| F15 coin, extra throwables | half | No pickup asset exists (`content-base/src/assets` has no coin or can), and the demo pocket is 1 coin. c1-l2's sidecar lists `coins-lockers` x2 and `cans-tech`, but neither is placed. I didn't check the look-around (gameplay critic). |
| F23 c1-l1 lift reads as an exit | fixed | `lift.basic` has its own double-door icon; the lobby stair is a real exit and is labelled EXIT (`r2-levels-c1-l1-whole.png`). |
| F24 c1-l2 target rack unmarked | fixed | Pin plus distance ("17 m") and the objective diamond on the rack (`r2-levels-c1-l2-whole.png`). |
| F28 side door signalled | half | It starts ajar, but no test proves the route wins. My probe got 0/30 (L8). In 4b, Kestle blocks it unless the switch is used. |
| F33 nothing to choose | half | 4b adds a real tool combination, proven 20/20. harbour-4 still has one proven route, and c1-l2 has one used entry (L2). |
| A22 level guardrails in the validator | not | There is no solver (no hits for solver or guardrail in packages or tools). The bots have no peek, throw, switch or fuse verbs (`bots/src/bot.ts`). Route slack is never tested: every route test pins seed 1. |
| A10 lights as a tool | half | The c1-l2 fuse and the 4b switch exist, but the c1-l2 hall is already 69% dark with the lights on, so the cut adds little (L4). |
| A38 throwable variety | not | Same as F15. |
| A26 routines with timing windows | not | No routines beyond loops and pingpongs. |
| A15 contract remix by seed | not | Seeds now jitter pauses (results vary per seed, see L3), but placement never varies. |

## 3. New findings

| id | area | finding | evidence | fix proposal | severity | size | class |
|---|---|---|---|---|---|---|---|
| L1 | c1-l2 balance | **Sprinting wins Dead Hours.** <ul><li>Reckless wins 82.5% (33/40) in about 15 s; 14 of those are never spotted.</li><li>Normal wins only 32.5%, ghost 87.5% (above the 60-85 band).</li><li>Cause, measured in the traces:<ul><li>The spawn (3,13) is beside `exit-main`, so the run is an out-and-back of about 14 tiles each way.</li><li>Guard chase speed equals player run speed (44), so a lead over 1.25 tiles is never closed. `lost_track` fires 2 s after the spot.</li><li>The designed after-objective twist (Marrow posts at row A for 30 s) isn't implemented: no code reads `onObjective`.</li></ul></li><li>In the browser, one fixed sprint line won 2 of 10 seeds. So it's the adaptive sprinter (the bot replans) who wins, which is exactly what a human does.</li><li>A 20 s sprint, spotted once, pays 2 of 3 stars and 5,200.</li></ul> | Soak table below; `trace-bot.mjs c1-l2 reckless 1`: log taken @156, spot @231, lost_track @273, exit @320; `r2-levels-c1-l2-rush-seed1.png` (00:20, Spotted 1, 2 stars) | <ul><li>After the log is taken, the landing door badges out (locks, "night lock" note), so the escape is the service stairs via the ring or the ops room.</li><li>Implement `onObjective` guard_post.</li><li>Put a lamp on the west-door junction (6-8,8), so the shortest door is a lit choke.</li><li>Target: reckless under 10%.</li><li>Also see owner Q2 (exit lockdown on spot).</li></ul> | blocker | M | fix |
| L2 | c1-l2 routes | **Three routes on paper, one in play.** <ul><li>20 of 20 traced ghost and normal runs enter the hall by `door-server-w`. None use the tape library or the east door.</li><li>The service stairs, the "marked" exit, are almost unused (1 of 10 ghost runs). Ghost runs leave back through the west door.</li><li>The design's quiet and loud routes, walked crouched with no waits, lose 0/20 each.</li><li>The only scripted proof of a winning run is the fuse route (L3). The route test only checks that the waypoints connect, with no guards.</li></ul> | Door sequences per run (trace loop); `levels-guardrail.txt` rows route-quiet and route-loud | <ul><li>Make the west door costly: Pike's (7,9) pause faces it, plus L1's lamp.</li><li>Give the tape-library route a timing window you can read (L25).</li><li>Add a scripted, seeded test for at least 2 routes, each with a different entry.</li></ul> | high | M | fix |
| L3 | c1-l2 guardrail | **The only winning script fails the ±0.5 s rule.** The fuse walkthrough wins 16/20 seeds at base. With the 180-tick wait shifted -10 or +10 ticks it drops to 14/20 and 13/20, and a 0.5 s late start gives 13/20. The test passes only because it pins seed 1. | `levels-guardrail.txt` | <ul><li>Test every scripted route over seeds 1-20 and ±10 ticks, needing at least 85% wins.</li><li>Widen the fuse window: Marrow's walk to the box takes longer, or `reset.ticks` 500 goes to 600.</li></ul> | high | S | fix |
| L4 | c1-l2 light | **The hall is dark with the lights on, so the fuse does little and nothing reads tense.** The server hall is 69% dark (light < 150) with only 12% bright tiles, and the ring corridor is 71% dark. Cutting the fuse only removes the remaining 31%. A mostly dark hall also shortens sight (range x (0.3 + 0.7 x light)), which helps the sprinter. | `levels-probe2.mjs` per-zone table (below); `r2-levels-c1-l2-whole.png` | <ul><li>Light the aisles (bright on 60% or more of the aisle tiles) and keep dark only behind rack ends and in the tape and UPS rooms.</li><li>Then the fuse turns the hall from tense to safe, which is the trade the method's rhythm asks for.</li></ul> | high | S | fix |
| L5 | difficulty curve | **The demo curve is inverted.** <ul><li>Prologue (tutorial): ghost 65%, normal 47.5%, reckless 0%; ghost wins in 151 s.</li><li>Dead Hours (real test): ghost 87.5%, normal 32.5%, reckless 82.5%; ghost wins in 60 s.</li></ul>The test level is easier and faster for careful players than the tutorial, and has fewer guards per tile: 2 guards on 540 tiles against 2 guards plus a witness on 384. | Soak table | <ul><li>Retune after L1, L2 and L4.</li><li>Dead Hours target: ghost 60-75%, normal 25-40%, reckless under 10%, ghost win time at least 1.3 x the prologue's.</li><li>Consider a third threat: a camera on the ring's south-west corner.</li></ul> | high | M | fix |
| L6 | harbour-4 / 4b guards | **Kestle is a reckless filter, not a stealth problem.** <ul><li>harbour-4: Kestle catches 40 of 40 reckless runs and 0 of 35 ghost and normal catches. 39 of the 40 are on one tile, (11,4).</li><li>harbour-4b: 40 of 40 on (13,3).</li><li>Every careful-play failure is Brannock.</li><li>By the method he "covers nothing" for a careful player and is a wall for a runner.</li></ul> | Soak catcher counts per style | <ul><li>Give him a short walk (12,4) → (8,4) → back that crosses the keycard approach in a readable 4-6 s window, with the pod partitions as the counter.</li><li>In 4b, his relight trip is that walk.</li></ul> | high | S | fix |
| L7 | harbour-4 golden path | **The golden path is a coin toss, not a read.** <ul><li>The normal bot walks straight to the corridor and either meets Brannock or doesn't: 6 of 10 seeds caught at (11,10)/(13,10), and the rest win in 23 s.</li><li>The peek lesson (shut west door) sits off this line. The east open-plan door (10,9) gives no view of the corridor before you commit.</li></ul> | `trace-bot.mjs harbour-4 normal 1..10` | Give the east door (10,9) the same treatment as the west door: shut, with Brannock's pause audible behind it, so the peek sits on the golden path. Or put a glass pane (a sight-only edge) beside it as a vantage. | high | S | fix |
| L8 | harbour-4 side door | **The signalled risky route (F28) is unproven and looks closed.** <ul><li>There is no scripted test. My probe of 30 attempts (3 holding spots x 10 waits x 10 seeds) got 0 wins: stuck against Kestle's body at (13.6,5.1) or caught.</li><li>The only approach to the door tile (13,3) passes diagonally next to Kestle at (13,4). His only window is the 2 s south glance (±30% jitter), and crossing 3 tiles at sneak speed takes about 1.5 s, so it can't survive ±0.5 s.</li></ul> | `levels-side2.mts` output; `r-kestle` waypoints (13,4) facing 180/90/180/270 | Move Kestle's post 2 tiles west to (11,4), or open (12,3) so you can approach from behind him. Then script it and test it under the L13 harness. Otherwise stop hinting the side door in the story. | high | S | fix |
| L9 | harbour-4b vs 4 | **4b's "dark service lane" is a walkability change, not a light change.** The light maps of the open plan are identical on both maps; rows 0-1 are dark on both. 4b's real changes are: chairs cleared (the lane is now walkable), a cabinet at (8,3), a switch, and Kestle moved into the side door. The claim in the sidecar should say this. | `levels-probe.mjs` light rows y0-y8, identical | Correct the sidecar text. Keep the cleared lane. | low | S | fix |
| L10 | harbour-4b balance | **The lights route is dominant.** It wins 20/20 seeds at base and 20/20 on every ±0.5 s variant, in 40 s. The peek route takes 83 s and wins 18/20 (16/20 with the peek wait shifted -0.5 s). Once found, nobody peeks again, so the prologue's "teach peek" beat is optional. | `levels-guardrail.txt` | <ul><li>The lure costs something: after relighting, Kestle is wary (memory rule) and Brannock sweeps the open plan once.</li><li>The relight trip drops from about 13 s to 8 s.</li><li>Keep both routes at 85% or more under ±0.5 s, with neither under 1.5 x the other's time.</li></ul> | high | S | fix |
| L11 | harbour-4b spawn | **The switch is 1 tile from the spawn, so the lure walks the guard into the safe pocket.** A first-time player who flips the switch and watches is SPOTTED at the spawn about 13 s later (Kestle at (2.2,6.5)). The safe spawn turns into the trap a learning player falls into. | `r2-levels-harbour-4b-lights-out-3s.png`, `-13s.png` | Move the switch to the lane's west end (1,1)-(3,0) or onto the corridor wall. The player then watches Kestle's walk from a vantage, out of the lure's path. | high | S | fix |
| L12 | harbour-4b balance | **Normal 20% is below the band (25-50), and it's the exit leg that kills.** Of 29 normal catches, 7 are at the manager doorway (16,5) and 12 in the hall and fire stair (19-21,12-13), all by Brannock. There are 3 timeouts. | Soak table and hot tiles | Add a dark pocket or a cabinet in the fire stair. Brannock's hall pause faces north (the manager door) only half of the time. | medium | S | fix |
| L13 | guardrail tooling | **Method step 5 (solver plus bots, at least 2 routes at ±0.5 s) has no tool.** <ul><li>No solver exists.</li><li>The bots never peek, throw, flip switches or cut fuses, so every "clever" route is invisible to the soak. The 4b sidecar admits this.</li><li>Every route test pins one seed.</li></ul>My probe shows the gap: 3 of the 4 scripted routes fail ±0.5 s. | `levels-guardrail.mts`; grep of packages and tools | <ul><li>Add a `route-slack` test per level: every scripted route x seeds 1-20 x ±10 ticks on each wait and on the start, needing at least 85% wins.</li><li>Teach the bots peek, switch and throw next.</li><li>The exhaustive solver comes later (owner Q6).</li></ul> | high | M | fix |
| L14 | harbour-4 guardrail | **The demo walkthrough fails ±0.5 s on its first wait.** It wins 19/20 at base, but 14/20 with the 80-tick east-door wait shortened by 10 ticks (5 caught, 1 stuck). | `levels-guardrail.txt` | Lengthen Brannock's (2,10) pause from 32 to 48 ticks, or give the east-door hold a vantage (L7). | medium | S | fix |
| L15 | c1-l1 | **The tutorial has no stake, so it teaches players to ignore cones.** <ul><li>120 of 120 runs win in every style; reckless wins in 22 s with 0 catches.</li><li>The cleaner's meter on the player peaks at 100%, and nothing happens: there's no one to report to and no star tied to being seen.</li><li>The time star (90 s) is trivial: ghost does it in 33 s.</li></ul> | Soak table; c1-l1 stars finish / time 90 s / chips | Swap the time star for "the cleaner never saw you" (owner Q4). Or her report locks the records door for 30 s. | medium | S | owner |
| L16 | room shapes | **No shipped map uses angled or round walls.** `segments` and `arcs` appear only in `shapes-demo`; all 5 maps are tile rectangles. Monaco and Invisible Inc use diagonals and odd rooms to make sightlines you have to read. Here every room is a box with a door in the middle of a wall. | Floor keys per map; `r2-levels-*-whole.png`, `r2-levels-harbour-full-overview.png` | <ul><li>c1-l2: put the ops-room glass on a diagonal as a vantage over the main aisle.</li><li>Arc the 4 ring-corridor corners (no blind 90° corner catches).</li><li>Angle the tape library's north wall so it opens a sightline to the hall's east door.</li></ul> | medium | M | fix |
| L17 | c1-l2 readability | **Clutter and dead space.** <ul><li>7 light switches and 8 hiding cabinets on a 30 x 18 map, but the sidecar names only 2 switches as lures. The rest teach "switches don't matter".</li><li>The hall's middle (about 12 x 3 tiles between the rack rows) is an empty field: no cover, no purpose.</li></ul> | `r2-levels-c1-l2-whole.png`; entity counts | <ul><li>Cut to 3 switches, each with a stated purpose.</li><li>Put a cover island in the hall's middle (a cold-aisle pod or a cable tray stack) that splits the long sightline.</li></ul> | medium | S | fix |
| L18 | lures | **There are no refillable lures anywhere.** It's 1 coin per run (demo pocket), and no pickup asset for coins or cans exists. The method's counters "lure" and "timing gap" collapse to "timing gap" after one throw. | `assets/` listing; `demo.ts` DEMO_POCKET | Add a `pickup.coin` / `pickup.can` asset. Place c1-l2's listed pickups, plus 2 in harbour-4 or 4b. | medium | S | fix |
| L19 | harbour-full | **Not a level yet.** <ul><li>Careful play is inverted: ghost 40%, normal 50%.</li><li>3 NPCs are useless: the captain never sees the player in 120 runs.</li><li>guard-north makes 46 of the 88 catches at the north corridor (31-33,11) and (15,11).</li><li>The layout is a grid of rectangles off two straight corridors, and the map isn't playable in the demo.</li></ul> | Soak table; `r2-levels-harbour-full-overview.png` | Park it (owner Q5). Reuse its rooms for chapter 2 once L13 exists. | medium | L | owner |
| L20 | stars and pay | **Loud play is paid almost like a ghost.** The 20 s sprint, spotted once, earns 2 of 3 stars and 5,200 of 7,200. Dead Hours has no time star. Hitman's rating makes being spotted cost score you can see. | `r2-levels-c1-l2-rush-seed1.png` | Each spot is a receipt line ("Witness fee −500"). A par-time star on Dead Hours. | low | S | owner |
| L21 | par times | **Par times aren't set from data.** <ul><li>harbour-4: par 150 s (ghost 151 s, normal 24 s).</li><li>c1-l2: par 180 s (ghost 60 s, normal 22 s).</li><li>c1-l1: 90 s time star (ghost 33 s).</li></ul> | Soak win times; mission and story files | Par = median ghost win time x 1.2, recomputed by the soak and written into the sidecar. | low | S | fix |
| L22 | rhythm / vantage | **Dead Hours' tense space has no vantage except doors.** The hall (tense) is entered from the ring or the tape library, with no window into it. Peek is the only way to watch before committing, and peek reveals 2 s. The method's step 3 asks for a vantage per tense space. The prologue's corridor has the same problem on the golden path (L7). | `r2-levels-c1-l2-whole.png` | Add sight-only glass panels: tape-library door wall (19,11) and the ring beside the west door (5,6-7). Each panel shows one aisle, not the whole hall. | medium | S | fix |
| L23 | feel (for gameplay) | **Calm chatter plays during a spot.** Kestle's bubble reads "Quiet night. Don't say that…" while his "!" fills and the HUD shows SPOTTED. | `r2-levels-harbour-4b-lights-out-13s.png` | Chatter is suppressed once the meter on the player passes curious. | low | S | fix |

### Soak numbers (40 runs per style, normal difficulty, seeds 1-40)

| map | ghost | normal | reckless | ghost win time | normal win time | notes |
|---|---|---|---|---|---|---|
| harbour-4 | 65.0% | 47.5% | 0.0% | 151 s | 24 s | Kestle: 40 catches, all reckless; hot tile (11,4) x39 |
| harbour-4b | 65.0% | **20.0%** | 0.0% | 129 s | 146 s | hot tile (13,3) x40 (reckless); 3 normal timeouts |
| c1-l1 | 100% | 100% | **100%** | 33 s | 32 s | 0 catches in 120 runs |
| c1-l2 | **87.5%** | 32.5% | **82.5%** | 60 s | 22 s | reckless wins in 15 s; 14 never spotted |
| harbour-full | **40.0%** | 50.0% | 0.0% | 175 s | 44 s | captain, guard-server-post, civ-kitchen useless |

### Route-slack probe (seeds 1-20; win = mission won)

| level | route | base | worst ±0.5 s variant |
|---|---|---|---|
| harbour-4 | demo walkthrough | 19/20 | 14/20 (first wait −10) |
| harbour-4b | peek + corridor | 18/20 | 16/20 (peek wait −10); unseen drops to 15/20 on 4 variants |
| harbour-4b | lights + side door | 20/20 | 20/20 (every variant) |
| c1-l2 | fuse walkthrough | 16/20 | 13/20 (wait +10, late start) |
| c1-l2 | quiet, crouched, no waits | 0/20 | 0/20 |
| c1-l2 | loud, crouched, no waits | 0/20 | 0/20 |

### Light per zone (share of tiles; dark < 150, bright ≥ 500, start state)

- **harbour-4 and 4b (identical):**
  - open plan: 58% dark, 16% bright
  - corridor: 43% dark
  - hall: 20% dark
  - manager and server: 100% dark
- **c1-l2:**
  - server hall: 69% dark, 12% bright
  - ring corridor: 71% dark
  - UPS: 91% dark
  - tape library: 71% dark
  - ops: 21% dark
- **c1-l1:** records, meeting and manager are 100% dark; the lit rooms are about 50% dark.

## 4. Owner questions

1. **Should harbour-4b replace harbour-4 as the prologue?** *Recommend YES, with L10 and L11 fixed first:* move the switch off the spawn, give the lure a cost, and pass the ±0.5 s test on both routes.
   - **4b:**
     - 2 proven routes, one of them a real tool combination (20/20 robust).
     - A walkable dark lane, and a cabinet that makes the keycard approach a choice.
     - Everything the method's step 2 asks for.
   - **harbour-4:**
     - 1 proven route (19/20 at base, 14/20 at ±0.5 s).
     - A side-door route nobody can win (0/30).
     - A desk guard who only ever catches runners.
2. **When the player is spotted while carrying the objective, should the alerted guard radio and send the second guard to the exit nearest the player, a mini-lockdown in the spirit of Hitman?** *Recommend YES.* It's a system fix for sprinting on every map. Without it, run speed = chase speed means any lead wins. Levels alone (L1) can only patch c1-l2.
3. **Dead Hours: should the landing exit lock after the log is taken (night badge-out), making the escape a second route through the service stairs?** *Recommend YES.* It turns an out-and-back into a loop, and gives the unused marked exit a purpose.
4. **c1-l1: should the 90 s time star become "the cleaner never saw you"?** *Recommend YES.* It's the cheapest way to make the cone lesson count without adding a fail state.
5. **Park harbour-full (no more tuning) until chapter 2 and keep its rooms as a kit?** *Recommend YES.* It isn't in the demo and isn't fixable in one round.
6. **Build the per-level route-slack test now (scripted routes x 20 seeds x ±0.5 s) and leave the exhaustive solver for later?** *Recommend YES.* It's an afternoon of work, it already exists as my probe, and it caught 3 of the 4 scripted routes failing.
7. **Should c1-l2's rework use the angled and round walls already built (diagonal ops glass, arced ring corners)?** *Recommend YES.* That's what they were built for, and every shipped map is still boxes.

## 5. Top 5 (largest score gain first)

1. **Kill the Dead Hours sprint (L1, Q2, Q3):**
   - The landing locks after the log.
   - The `onObjective` post is implemented.
   - The west junction is lit.
   - Target: reckless under 10%, re-soaked at 40 per style.
2. **Make Dead Hours' routes real (L2, L4, L22, L16):**
   - Light the aisles.
   - Glass vantages on the tape-library and west approaches.
   - Diagonal ops glass.
   - 2 entries proven by scripted, seeded tests.
3. **Add the route-slack test to every level (L13, L3, L14).** No level ships unless 2 routes each win 85% or more over 20 seeds at ±0.5 s.
4. **Ship 4b as the prologue, with the switch moved, the lure costed, and Kestle covering the keycard approach (Q1, L10, L11, L6).**
5. **Fix the curve:**
   - c1-l1 gets a stake (L15).
   - Dead Hours ends up harder than the prologue (L5).
   - Par times come from the soak (L21).
   - Refillable lures go in (L18).
