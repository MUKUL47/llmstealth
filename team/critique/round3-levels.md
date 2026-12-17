# Critic round 3: level design and balance (2026-12-17)

What I ran (build `game/apps/web/dist` from 12:29, snapshot served on 127.0.0.1:8842; package dists fresh):
- Soak: `node tools/maps/c1-soak.mjs <map> 40` on harbour-4b (prologue), c1-l1, c1-l2. That is 120 runs per map.
- Stars and pay per style, 20 seeds each (`scratchpad/levels3/stars.mjs`, the soak's setup plus `mission.result()`).
- About 30 bot traces on the demo's exact setup (`levels3/trace.mjs`: startDemo + wireLevel; the repo's trace-bot.mjs skips wireLevel).
- Route-slack tests (`route-slack-{harbour-4b,c1-l1,c1-l2}.test.ts`) and the level tests (`c1-*.test.ts`). All 37 pass.
- Live page, command path (`?harness`, `__demo.script`):
  - a fixed sprint line on Dead Hours, seeds 1-10;
  - an adaptive side-door line on the prologue;
  - Kestle idle for 40 s;
  - the UPS breaker cut.
- Headless probes:
  - Kestle and Brannock idle tracks;
  - breaker cut with guard tracks;
  - the stuck door forced in c1-l1;
  - Marrow's onObjective post;
  - light per zone.
- Whole-map, briefing, start and Tab shots of every level.

A real-key driver (hold Space to steer, Shift to run, E at doors) proved too flaky to finish a level, so I stopped it. Every live-page result below goes through the page's own command path.

## 1. Verdict

- **Dead Hours is beaten by sprinting again.** Reckless wins 65%. A fixed, non-adaptive run line wins 7 of 10 live seeds in 15 s. The log is 4 tiles from the ops room, and the ops room is a straight tube to the exit.
- **The prologue's two lessons can both be skipped.** Kestle never moves on his own: a bin sits on his step tile. Showing yourself to him pulls him off the side door, and the normal bot clears the prologue in 26 s without peeking or using the switch.
- **The tooling is real now, but three shipped systems are dead in play:** Kestle's route, the breaker's 30 s window and Pike. The tests don't catch any of them.

**Score: 4 / 10 (round 2: 3 / 10).** The gain comes from the route-slack harness, the c1-l2 rework (lit aisles, glass vantages, diagonal glass, the night lock) and 4b as the prologue.
- Against Invisible Inc or Hitman, the level that matters still pays a 23 s straight walk full ghost money: 7,200, 3 stars.
- Its puzzle pieces (fuse, breaker, glass, rhythm) are optional or broken.

## 2. Round-2 check

| id | finding | status | evidence |
|---|---|---|---|
| L1 | Dead Hours sprint | **regressed** | <ul><li>Reckless wins 65% (26/40), median 14 s, and 2 of those wins are never spotted. The DESIGN log claimed 0% after the round-2 fix; round 2 measured 82.5%.</li><li>A fixed sprint in the live page wins 7/10 seeds (round 2: 2/10), each in 15.6 s, earning 2 stars and 5,200. Seed 6 earns 3 stars and 7,200.</li><li>Shots: `r3-levels-c1-l2-sprint-seed1.png`, `-sprint-opsdoor.png`.</li></ul> |
| L2 | Three routes on paper, one in play | half | <ul><li>Ghost seeds 1-10: west door 5, east door 4, ops room 1. Normal: west door 10/10.</li><li>route-quiet (tape library) and route-clever (fuse) are scripted and pass slack; route-loud is paper only.</li><li>All 30 traced runs enter by the electrical room (L3-11).</li></ul> |
| L3 | Fuse script fails ±0.5 s | fixed | `route-slack-c1-l2.test.ts` passes: both routes win 17/20 or more on every variant. |
| L4 | Hall dark with lights on | fixed | Server hall is 40% dark and 42% bright (was 69% / 12%); the ops room is 17% dark. |
| L5 | Inverted curve | not | <ul><li>Prologue: 47.5 / 82.5 / 0.</li><li>Dead Hours: 85 / 60 / 65.</li><li>Open Plan: 100 / 100 / 100.</li></ul>(Ghost / normal / reckless %.) See L3-7. |
| L6 | Kestle is a reckless filter | not | He catches 40/40 reckless runs on one tile, (13,3), and he is now a statue (L3-3). |
| L7 | Golden path is a coin toss | half | The map is retired (harbour-4-classic). On 4b the peek route is scripted and passes slack, but it is skippable (L3-4). |
| L8 | Side door unproven | half | `route-lights-side-door` passes slack, so the route is proven. But a glimpse lure also opens it, with no switch (L3-4). |
| L9 | 4b sidecar wording | fixed | The sidecar now says "a walkability change". |
| L10 | Lights route dominant | fixed (by test) | The lure now costs a peek and a corridor crossing, and both routes pass slack. I did not re-time them. |
| L11 | Switch beside spawn | fixed | `switch-open-plan` is at (5,9) on the corridor wall. |
| L12 | 4b normal under band | **overshot** | Normal is now 82.5% (band 25-50), winning in 26 s. The sidecar still records 10%. |
| L13 | No guardrail tool | half | <ul><li>Route-slack exists for 3 levels and is green.</li><li>Bots throw now, but still don't peek or flip switches, and there is no solver.</li><li>No test asserts behaviour over time (L3-3, L3-5).</li></ul> |
| L14 | harbour-4 walkthrough ±0.5 s | n/a | Map retired to extras. |
| L15 | c1-l1 has no stake | half | <ul><li>The "cleaner never saw you" star exists.</li><li>Reckless earns it 20/20 in 21 s, normal 16/20 (L3-8).</li></ul> |
| L16 | Every map is rectangles | half | <ul><li>c1-l2: 1 diagonal (ops glass) and 2 arcs.</li><li>Prologue and c1-l1: none.</li></ul> |
| L17 | c1-l2 clutter | half | <ul><li>Switches cut to 3, and the hall's middle got a rack pod.</li><li>There are still 9 cabinets for 2 guards (L3-12).</li></ul> |
| L18 | No refillable lures | half | <ul><li>c1-l2: 2 coins and 1 can.</li><li>c1-l1: 1 coin and 1 can, with no guard to throw at.</li><li>Prologue: 0 (2 were asked for).</li></ul> |
| L19 | harbour-full | fixed | Parked. |
| L20 | Loud play paid like ghost | not | A spotted 15 s sprint still pays 2 stars and 5,200. The time row pays 800 for it (L3-10). |
| L21 | Par from data | half | <ul><li>`c1-soak.mjs --write` exists.</li><li>c1-l2 par is 50 s against today's ghost win time of 45-77 s.</li><li>Every sidecar soak block is stale (L3-9).</li></ul> |
| L22 | No vantage into the tense space | fixed | Glass at v8,6-7, h15,11 and h22,11 (`r3-levels-c1-l2-whole.png`). The quiet route's watch steps use them. |
| L23 | Calm chatter during a spot | fixed | Marrow barks "Off the floor. Hands where I can see them." on the spot (`r3-levels-c1-l2-sprint-opsdoor.png`). |

Tally: fixed 8, half 9, not 3, regressed or overshot 2, n/a 1.

## 3. New findings

| id | finding | evidence | fix | severity | size | class |
|---|---|---|---|---|---|---|
| L3-1 | **Dead Hours: the sprint wins again.**<ul><li>The log (17,3) is 4 tiles from `door-ops-server` (21,6). The ops room is a 4-tile straight tube to `door-ops` (21,2).</li><li>From there it is 5 tiles to the service door and 2 to the exit: about 15 tiles in all, about 4.5 s at a run.</li><li>Run speed equals chase speed, so the 4-tile lead the spot gives you is never closed. `lost_track` follows 2.5-4.6 s later.</li><li>Pike, the only other guard, is on the far ring or closing the electrical door. The "objective carrier spotted, second guard posts at the exit" rule never bites.</li></ul> | <ul><li>Soak: reckless 65% (26/40), median 14 s.</li><li>Live fixed line: 7/10 wins, spotted at about tick 192, lost track 250-284, exit at 312.</li><li>Trace `c1-l2 reckless 3`: spot @178, lost_track @246, exit @288.</li><li>Shots: `r3-levels-c1-l2-sprint-opsdoor.png` (spotted at about 4 tiles in a lit room), `r3-levels-c1-l2-sprint-seed1.png` (00:15, 2 stars, 5,200).</li></ul> | <ul><li>Lock `door-ops` (21,2) at night from the hall side (Q1). The ops room becomes a dead-end vantage and hiding room, not a tube.</li><li>The escape is then the east door (24,8) and the east ring, or the tape library and the south ring.</li><li>Add LI-6 and LI-12.</li><li>Target: reckless under 10%, re-soaked at 40 per style.</li></ul> | blocker | M | fix |
| L3-2 | **A 23 s straight walk earns the top rating on the test level.** The normal bot wins 60%: every one of its 24 wins is unspotted, 3 stars, 7,200 pay, median 23 s. The line is electrical, west door, log, ops, stairs. The fuse, the breaker, the glass and the rhythm are all optional. It's a coin toss on Marrow's 19 s loop, not a read. | <ul><li>`stars.mjs c1-l2`: normal 12/12 wins at 3 stars, 7,200 average.</li><li>Trace `c1-l2 normal 1`: log @279, exit @460.</li></ul> | <ul><li>L3-1, plus LI-7: Marrow's loop gets a long, readable absence (a printer run every second loop).</li><li>The log rack sits inside his 80-tick pause, so a walk-in without a read fails.</li></ul> | high | S | fix |
| L3-3 | **Kestle never moves.**<ul><li>His route is (13,2) for 160 ticks, then (12,5) for 30 ticks. A `bin.waste` sits at (12,5), and he stays at (13.5,2.5) facing 180 forever.</li><li>The sidecar's "short step to (12,5)" and the method's "covers something, has a counter" both fail. He is a statue that only reckless runners meet: 40/40 caught at (13,3).</li></ul> | <ul><li>Live page, seed 1: 40 samples over 40 s, all `13.5,2.5@180`.</li><li>Headless `idle.mjs`: 600 ticks with no movement. Brannock moves normally.</li><li>Map: bin.waste at (12,5).</li></ul> | <ul><li>Move the bin.</li><li>Add a test: every route guard reaches each waypoint within 2 loops (catches every blocked waypoint on every map).</li></ul> | high | S | fix |
| L3-4 | **Both prologue lessons (peek, switch) are skippable by a glimpse lure.**<ul><li>The normal bot shows itself at (9-10,4), and Kestle turns curious and walks off to investigate.</li><li>The bot backs off, walks the dark lane to the keycard and opens the side door while Kestle searches. Then the book, the manager door with the card, and the stair.</li><li>The owner's keeper (tutorial difficulty) stays. The point here is the lesson, not the difficulty.</li></ul> | <ul><li>Soak: normal 82.5% (33/40), median 26 s.</li><li>Trace `harbour-4b normal 1`: Kestle state @81/@97, lost_sight @99, key @256, side door @336, book @396, exit @522.</li><li>10 of 17 normal wins keep the ghost star, because curious is not a spot.</li></ul> | <ul><li>LI-1: a post guard keeps a 3-tile leash.</li><li>LI-2: the side door is stuck unless Kestle props it.</li><li>Re-soak; the target is the normal bot losing the 26 s line.</li></ul> | high | S | fix |
| L3-5 | **The breaker opportunity (note-breaker) is broken.**<ul><li>Cutting `breaker-ups` darkens the wing, then Marrow "restores" it 2-3 ticks later from about 5 tiles away, through a wall, without walking.</li><li>The dark lasts 0.2 s. The note promises that Pike checks electrical first and Marrow holds.</li><li>The c1-l2 test checks the lamps only right after the cut and again after 600 ticks, so it passes either way.</li></ul> | <ul><li>Seeds 1-3: power_cut @713, npc_use restore @716, power_restored @717 (box 79 = breaker-ups).</li><li>Shot: `r3-levels-c1-l2-breaker-1s-after-cut.png` (caption "[power hums back]").</li></ul> | <ul><li>Restoring needs reach: the fixer walks to the box, `checkFirst` first.</li><li>The test asserts the lamps stay off for 25 s or more and that the fixer's first stop is `fuse-box`.</li></ul> | high | S | fix |
| L3-6 | **Pike covers nothing, and an open door is a free lure for him.**<ul><li>He made 1 catch and 2 spots in 120 runs. By the method, a guard that covers nothing is pointless.</li><li>Every sprint opens the electrical door. Pike notices it and walks back to close it, which takes him off the ring exactly while the runner is in the hall. The memory rule helps the intruder for free.</li></ul> | <ul><li>Soak guard table: `guard-pike c=1 s=2`.</li><li>Traces: door_noticed @111-130, npc_use (close) @169-188.</li></ul> | <ul><li>LI-12: Pike owns the exit leg.</li><li>A noticed door makes him wary and sends him to search the room behind it, not just shut it.</li></ul> | high | S | fix |
| L3-7 | **The difficulty curve is still inverted, and the order is ambiguous.**<ul><li>Bands (ghost / normal / reckless):<ul><li>Prologue: 47.5 / 82.5 / 0.</li><li>Dead Hours: 85 / 60 / 65.</li><li>Open Plan: 100 / 100 / 100.</li></ul></li><li>Dead Hours ghost win time is 45-77 s against the prologue's 93-104 s. The bible needs at least 1.2 times the previous level.</li><li>The order differs across documents:<ul><li>`campaign.json` lists c1-l1 before c1-l2, and so does the bible's teaching table, where c1-l1 teaches witnesses and c1-l2 "tests peek".</li><li>The demo path and Next contract play prologue, Dead Hours, Open Plan.</li></ul></li></ul> | Soak tables; `stars.mjs`; `content/story/campaign.json`; DESIGN.md lines 381 and 407. | <ul><li>Retune Dead Hours after L3-1 to 60-75 / 25-40 / under 10.</li><li>Settle one order (Q3).</li></ul> | high | M | owner |
| L3-8 | **c1-l1 still has no stake.** It wins 120/120. Reckless earns "the cleaner never saw you" 20/20 in 21 s, and normal 16/20. Mags' loop never crosses the card-to-records line while you're on it. | `stars.mjs c1-l1`: reckless starKinds `unseen: 20`. | <ul><li>LI-16 now: her loop crosses the line.</li><li>T1 trace ledger (approved) later.</li></ul> | medium | S | fix |
| L3-9 | **Balance data rots silently.**<ul><li>The sidecars record harbour-4b normal 10% (now 82.5%) and c1-l2 75 / 42.5 / 2.5 (now 85 / 60 / 65).</li><li>Engine rounds move the bands with no map change, and nothing in the suite notices.</li><li>Par c1-l2 is 50 s against today's ghost win time of 45-77 s.</li></ul> | Sidecar `soak` blocks against this round's soak. | <ul><li>Add a soak-band test (LI-19) that fails outside the band.</li><li>`--write` par in the same pass.</li></ul> | medium | S | fix |
| L3-10 | **The time score pays sprinting.** The `time` row gives 800 for a 14-15 s run, spotted or not, because par = ghost median x 1.2, so anyone faster than a careful ghost maxes it. | Trace `c1-l2 reckless 1`: score row time 800. Live seed 1: 00:15, spotted, time row full. | <ul><li>The time row counts only on unspotted runs.</li><li>Par shows after the first clear (LI-14).</li></ul> | medium | S | owner |
| L3-11 | **Dead Hours opens with one real first move.** All 30 traced runs (ghost, normal, reckless) open `door-landing-electrical` and then `door-electrical`. The landing's south exit (UPS, tape library) is used only by the scripted quiet route. | Door sequences from the trace loop above. | LI-13: make the two exits from the landing read as equal choices with different costs. | medium | S | fix |
| L3-12 | **Hiding is free everywhere.** Dead Hours has 9 cabinets for 2 guards (every hall corner, UPS, tape, ops, tech, electrical, lockers x2), and the prologue has 5. A cabinet within 4 tiles of every spot removes the choice of where to hide. | Map entity counts; `r3-levels-c1-l2-whole.png`. | LI-10: 4 cabinets, each at a decision point. | medium | S | fix |
| L3-13 | **Marrow's after-log post doesn't threaten the exit.** He goes to (18.5,7.5) and looks round, facing the rack, not the ops door 3 tiles east. On seed 1 he stood 3.4 tiles from a crouched player at the log for 12 s without a spot. The bible's "Complication" beat has no teeth. | `post.mjs`: seed 1 Marrow at 18.5,7.9, 0 spots in 240 ticks; seed 6 spot @348. | <ul><li>Post him at the hall junction facing the ops door or the east door, picked per seed.</li><li>The exit choice then reads from the glass.</li></ul> | medium | S | fix |
| L3-14 | **Shapes are still mostly boxes.** The prologue and c1-l1 have no angled or round wall. Every room is a rectangle with a centred door. | `r3-levels-harbour-4-whole.png`, `r3-levels-c1-l1-whole.png`. | LI-23. | medium | M | fix |
| L3-15 | **The prologue has one exit and no throwables.**<ul><li>The method's patterns ask for 2 or more exits.</li><li>L18 asked for 2 pickups; there are 0, and the pocket holds 1 coin.</li><li>The south loop leads to the same stair as everything else.</li></ul> | Map: one `stairs.basic`, no `pickup.*`. | <ul><li>LI-4: a second exit on the south loop.</li><li>LI-5: one coin in storage.</li></ul> | low | S | fix |
| L3-16 | **A locked exit is pinned like an open one.** Dead Hours shows "Landing stairs 3 m" with the green exit arrow at the spawn. The objective says service stairs only, and the landing locks after the log. | `r3-levels-c1-l2-whole.png` (bottom left). | Show it with a lock badge or no pin (LI-21). | low | S | fix |
| L3-17 | **Bible: unique on paper, but it breaks its own "teach one thing" rule.** The teaching table lists 4-5 new things in most missions:<ul><li>c2-l1: floors, vents, stair sound, photograph, sleep dart.</li><li>c2-l2: disguise, tiers, faces, captain, taser.</li><li>c2-l3: phones, check-ins, impersonation, drone, wind, smoke.</li><li>c3-l1: cameras, sweeps, tamper, EMP, carts.</li></ul>46 engine needs for 13 missions makes a gimmick-per-level campaign where nothing gets mastered. | `CAMPAIGN-BIBLE.md` section 3 table, section 6. | LI-26 (Q6). | high | S | owner |
| L3-18 | **Bible: six different bespoke clocks.** c1-l3 (time lock and van), c2-l3 (check-in, dawn), c3-l3 (security clock), c4-l3 (missing timer), c5-l2 (roll call), c5-l3 (60 s hold-out). Each is a separate system (E1, E4, E15, E18, E27, E36, E42, E45). Clocks also fight the watch-and-plan core when they stack. | Bible sections 5-6. | LI-25: one facility clock system that missions configure. | medium | M | owner |
| L3-19 | **Bible: no checkpoint or safe-room plan for missions of 7-15 minutes.** Caught means restart, Hard has no rewind, and Normal's 10 s rewind costs the ghost star. A 15-minute Last Signal restarted from zero is a quit point. | Bible beat sheets (7-15 min); DESIGN rewind rules. | LI-24. | medium | M | owner |

Counts: blocker 1, high 7, medium 9, low 2. Total 19.

## 4. Improvements

| id | corner | improvement | inspired by (what it does) | how it fits ours | effort | impact |
|---|---|---|---|---|---|---|
| LI-1 | guards: post guard (prologue) | A post guard keeps a 3-tile leash. On a glimpse or a small noise he stands, turns and stares (the cone sweeps twice), then settles back. Only a device or light lure that "needs fixing" moves him off post. | **Shadow Tactics**: stationary guards turn towards a disturbance and often send a patroller instead of leaving their spot. The player has to break the post with a real tool, so posts read as locks with keys. | Kestle is the prologue's lock and the switch is its key. The leash makes "peek, then lights" the lesson, without making the level harder. It becomes a reusable npc routine flag (`leash`) for every future doorman. | S | high |
| LI-2 | routes: side door (prologue) | The side door is stuck (`lockable.stuck`) unless Kestle props it. When he walks off to relight, he leaves it propped: open and silent. Forcing it otherwise makes the 5-tile scrape he hears. | **Thief** manors: back doors are locked or noisy unless a servant's habit opens them. The **Dishonored** mansion's servant entrance works the same way. The habit is the route. | The story note already says "Side door sticks. Kestle props it open and sits in it." The stuck-door system exists from c1-l1. Note, system and route now agree. | S | high |
| LI-3 | vantage (prologue) | A sight-only glass panel in the wall between the lane's east end (13,0-1) and the manager office. From the dark lane you see the book and the back of Kestle's chair before you commit. | **Mark of the Ninja**: each early room shows the whole problem from a safe ledge first, so the player plans instead of guessing. | It turns the lane, today only a walkway, into the prologue's planning spot. Paired with LI-2, the player watches Kestle leave and the door stay propped. | S | medium |
| LI-4 | exits (prologue) | A second exit: a service lift in the storage room, reached by the south loop. It is quieter but slower: an 8 s call while Brannock's loop passes the storage door. | **Hitman** (2016) training contracts: several exits, each with a different risk, shown at the start. It teaches that the escape is a choice. | It gives the paper-only "south loop" a payoff, and seeds the bible's "a lift you call" exit as a preview. | S | medium |
| LI-5 | lures (prologue) | One `pickup.coin` on the storage crate, where Brannock's corridor turn is 3 tiles away through the open storage door. One throw into the break room makes Noor look up and Brannock detour. | **Mark of the Ninja**: the first distraction item sits where the next problem needs it, so the tool and the reason arrive together. | It teaches throw safely before Dead Hours needs it ("Dark helps. So do cans."). | S | medium |
| LI-6 | exit leg (Dead Hours) | Night-lock `door-ops` (21,2) from the hall side, so the ops room is a dead-end vantage over the main aisle (the diagonal glass). The escape becomes:<ul><li>(a) the east door (24,8) and the east ring, past Pike's tech-door pause; or</li><li>(b) the tape library, `door-tape-e` and the south ring.</li></ul>The way in is never the way out, and both ways out cost something. | **Invisible Inc**: the exit elevator is a separate, longer trip than the way to the vault, and the alarm clock rises meanwhile, so the exit leg is the real test. | It's the bible's own signature ("the circuit and the loop"). It's one lock override and it kills the 15-tile sprint (L3-1). | S | high |
| LI-7 | guards: rhythm (Dead Hours) | Marrow's loop gets a second phase. On every other loop he walks to the ops printer and stands 6 s facing it, his back to the hall, which you can watch through the diagonal glass. Pike's 30 s ring crosses the log end at a fixed point in Marrow's loop (they exchange their paired line there). | **Hitman** routines: a target's loop has one rare, long step (a call, a drink), and spotting it is the "read" that unlocks the clean route. The **Mark of the Ninja** paired patrols are read as one unit. | It replaces a 19 s coin toss with one learnable 6 s window, and uses the existing chatter pair (Marrow and Pike). | S | high |
| LI-8 | surfaces (Dead Hours) | The hall aisles get raised metal (x1.4 noise), with rubber mats along the rack backs as a quiet lane, and the ops room gets carpet. The floor becomes a second map of quiet and loud. | **Thief**: tile, carpet and metal shape the route as much as the guards do. | The surface factors exist (carpet 0.6, metal 1.4). The bible already approved it. With noise rings drawn, it is readable at a glance. | S | medium |
| LI-9 | opportunity (Dead Hours) | Fix the breaker (L3-5) so the window is the note's promise. Pike walks to the electrical box first, visible through the west glass (8,6-7), while Marrow holds his pause at the east end. The hall stays dark for 30 s. | **Mark of the Ninja** power cuts: you watch the fixer's walk, so the window has a visible start and end you created. **Hitman** opportunities pay off what the note told you. | It is the only opportunity in Dead Hours. Done right, it's the clever route that beats the sprint. | S | high |
| LI-10 | cover and hiding (Dead Hours, prologue) | Cut Dead Hours to 4 cabinets, one per decision point: tape library (the quiet entry), ops (the vantage), tech (the east exit), electrical (the fuse). The prologue keeps the lane, pod and stair cabinets. | **Mark of the Ninja** and **Invisible Inc**: hiding spots are rare and placed at choke points, so "where do I wait?" is part of the plan. | Fewer spots make each one a choice. It also makes the "hunted guard checks nearby hiding spots" rule matter. | S | medium |
| LI-11 | sightlines (Dead Hours) | The hall's long east-west aisle row C (y 9-10) gets one rack missing at x 13. From the tape-library glass (h15,11) you see a slice of the aisle, a 1-tile "keyhole". | **Monaco**: gaps in furniture give glimpses across rooms, and partial information builds tension better than full view. | It makes the tape-library entry the "read" entry, apart from the west door's lit junction. | S | low |
| LI-12 | guards: exit leg (Dead Hours) | When the log is taken, Marrow radios ("row A slot's empty"), and Pike leaves his ring and stands the service-stairs door for 20 s, then resumes. You wait it out in the tech office or slip past on his walk there. | **Hitman**: after a hit, guards react on routes that are known in advance. **Payday 2** stealth: the radio after a takedown changes the exit's timing. | The `onObjective guard_post` hook exists. This aims it at the exit instead of the rack, and gives Pike a job (L3-6). | S | high |
| LI-13 | opening (Dead Hours) | Make the landing's two doors two choices. The electrical door starts shut with its room lit (risky, fast, the fuse). The south corridor shows the open UPS door, with a can on its threshold (quiet, slow, the breaker). | **Monaco**: every level starts with 2-3 visible doors and different tools near each, so the first move is a decision. | It fixes the 30/30 electrical funnel (L3-11) and puts the two opportunities on the two openings. | S | medium |
| LI-14 | stars and par (all) | Rules:<ul><li>The time row counts only on unspotted runs.</li><li>Par shows only after the first clear.</li><li>Dead Hours gets a third star, "Out in under par, unseen", in place of nonLethal; no takedowns are needed here anyway.</li></ul> | **Hitman**'s Silent Assassin: speed matters only inside stealth. **Gunpoint**: par is revealed after a first clear, so the first run is about learning. | It stops paying the sprint (L3-10, L20) and gives careful players a replay target. | S | medium |
| LI-15 | objective (Open Plan) | Approved T1 "copy and put back". On the end card, 5 tracked traces, each circled on Penhale's 08:00 desk view:<ul><li>the 3 room lights;</li><li>the records door;</li><li>the moved chair by the printer.</li></ul> | **Thief**: the "leave no trace" difficulty rules. **Hitman**: the end-of-mission evidence review. | It turns a no-threat level into the trace lesson the bible wants, and the cleaner becomes a witness to traces. | M | high |
| LI-16 | guards: civilian (Open Plan) | Mags' loop crosses the golden path. She hoovers the corridor past the records door on a 20 s cycle, and stops 5 s facing the keycard desk. The card is then taken between her stops, and the "unseen" star costs a read. | **Hitman** tutorial levels: the first harmless NPC walks right through your route, so the cone lesson can't be ignored. | It is cheap now (a route edit) and makes L15's star real before T1 lands. | S | high |
| LI-17 | opportunity (Open Plan) | Keep the stuck supply door (it works: the 3 s hold, then the scrape at tick 243 on seeds 1-5). Show the scrape's ring reaching her stop, and put the door on the short route while the card is the long, quiet route. | **Dishonored**: every alternate entrance carries a visible cost (noise, a witness), so the player trades time against risk. | The note, the system and the route already exist; this only places them. | S | low |
| LI-18 | layout (Open Plan) | Give one window in the records wing a view of the prologue's tower floor across the light well (set dressing). Players connect "floor 4, the night after" in space. | **Dishonored 2** and **Hitman** revisits: seeing a known place from a new angle makes the world feel continuous. | It's cheap story glue through layout, with no new system. | S | low |
| LI-19 | guardrail (all) | Add a soak-band test to the suite: 10 seeds per style per level, failing outside the level's band, with par rewritten in the same pass. Re-run it after every engine round. | **Into the Breach**: every map is validated by a solver before it ships, so a balance change that breaks a map fails at once. | It catches L3-9's drift (normal 10% to 82.5% with no map change), and pairs with route-slack. | S | high |
| LI-20 | guardrail (all) | A behaviour-over-time test: every route guard reaches every waypoint within 2 loops, every lure's dark window lasts at least its stated time, and every noted opportunity is played once by script. | **Invisible Inc** procedural floors: each floor is checked for reachability. The same idea applied to NPC routines. | It would have caught L3-3 (Kestle) and L3-5 (breaker), which today's tests pass. | S | high |
| LI-21 | readability (all) | Locked or disabled exits show a lock badge on their pin; the active exit pulses after the objective. | **Invisible Inc**: exits and locked doors use clear icons on the map, so the plan isn't spoiled by a false target. | It fixes L3-16. The map-pin system exists. | S | low |
| LI-22 | rhythm by ear (prologue) | Brannock "counts his steps" (cast line). At each turnaround he mutters a count with his own murmur pitch, so the loop can be read through the shut west door before peeking. | **Thief**: guards whistle and talk on their rounds, so you locate and time them by ear before you see them. | It supports the owner's hidden-guards keeper (option B) with sound, and the "Listen first. Then look." line. | S | medium |
| LI-23 | shapes (prologue, Open Plan) | Shapes:<ul><li>Prologue: cut the open plan's north-east corner on a 45° glass line into the manager office (LI-3's panel).</li><li>Open Plan: an arced reception desk in the lobby and a diagonal glass manager office whose corner points down the corridor.</li></ul> | **Monaco**: odd rooms and diagonals create sightlines you must read; boxes make every corner the same. | The segment and arc engine exists (slice 2). It gives each level a silhouette a player can sketch from memory. | M | medium |
| LI-24 | pacing (campaign) | Missions over 6 min get 1-2 checkpoints at their "Safe" beat rooms. Reaching one saves, and caught restarts from it (Hard: from the start). | **Mark of the Ninja**: checkpoints at quiet rooms keep long levels tense without punishing replays of solved rooms. | The bible's beat sheets already mark Safe rooms. Each one becomes a checkpoint, with no new design work. | M | high |
| LI-25 | timers (campaign) | One facility clock system: an ordered list of steps (time or trigger to consequence), shown ahead on a HUD strip. Missions configure it rather than adding their own clock code: the shift change, the van, the dawn and the roll call are all steps. | **Invisible Inc**: a single alarm clock rises in known steps across all missions, so the player learns one pressure system deeply. | It covers L3-18: E1, E4, E18, E27, E36 and E42 collapse into one mechanism with data. | M | high |
| LI-26 | mission plan (bible) | Rules:<ul><li>Cap new systems at 1 per mission.</li><li>Every system must come back in at least 2 later missions with a named twist.</li><li>"Unique" lives in the space, cast, structure and twist, not in a new mechanic every time.</li><li>Cut or merge: the sleep dart and taser into one "stun" tool; the wind, rain and steam masks into one "ambient noise zone".</li></ul> | **Mark of the Ninja** teaches an element, then remixes it 3-4 times. **Hitman** keeps one verb (eliminate) and makes every sandbox unique. | It keeps the owner's uniqueness rule (hook, space, cast and twist differ) while giving the toolbox mastery. It cuts about a third of the 46 engine needs. | S | high |
| LI-27 | mission plan (bible) | Add one revisit mission. Chapter 5 sends the player back to Harbour Street by day, or under the Office's own guards, with the chapter-1 maps changed (new walls, the lights you left). | **Hitman**'s Freelancer and bonus contracts, and **Dishonored 2**'s revisited districts: a known map with new rules shows the player how much they've learned. | It reuses 3 built maps, costs less than a new XL map, and lands the story's "it was always Harbour Street" beat. | M | medium |
| LI-28 | mission plan (bible) | Give chapter 3 a choice of order: Camera Alley and Control Room unlock together. Whichever is done first changes the other (the relay feed or a breaker state). | **Invisible Inc**: you pick the next facility, and earlier picks change later floors. **Hitman** mission stories feed each other. | The bible already has E22 (campaign flags). This turns it into player choice, not a fixed chain. | M | medium |
| LI-29 | curve (chapter 1) | Campaign order: Prologue, Open Plan (the trace breather), Dead Hours (the test), Records Vault. The demo can still jump from the prologue to Dead Hours. | **Mark of the Ninja**: teach, test, then twist. A low-threat level teaches the new rule (witnesses, traces) before the exam level. | It matches campaign.json and the bible's teaching table (L3-7). | S | medium |
| LI-30 | bands (all) | A per-level band card in the sidecar: target, current, delta, and the tick of the last soak, shown in the hub. A level shows red the moment an engine change moves it out of band. | **Into the Breach** and **Slay the Spire**: balance tracked continuously from run data, not from a one-off pass. | It makes L3-9 visible to the owner without reading JSON. It's fed by LI-19. | S | medium |

## 5. Corners checked

Each level was checked for:
- layout and silhouette;
- entries (2 or more), alternates and the golden path;
- sightlines and vantages;
- light and dark (per zone);
- cover and hiding density;
- guard placement and patrols (movement over time, coverage per guard);
- opportunity notes and their hooks;
- lure and pickup placement;
- exits and exit pins;
- pacing and safe rooms;
- the difficulty band (40-run soak);
- stars and pay per style;
- par times;
- route-slack;
- the opening (first 10 s).

Across levels:
- the difficulty curve and play order;
- the stale balance data.

Opportunities by level:
- Prologue: none (note-kettle is deliberately off).
- c1-l1: the stuck door. It works: forced at tick 243 with the scrape on seeds 1-5.
- c1-l2: the breaker. It is broken (L3-5).

Campaign bible:
- uniqueness matrix, rules and checklist;
- the teaching table;
- the clocks;
- engine needs;
- beat sheets and pacing;
- order.

## 6. Owner questions (with recommendations)

1. **Dead Hours: night-lock the ops room's north door so the escape is the east ring or the south ring (LI-6)?** *Recommend YES.* It's the only map fix that removes the 15-tile sprint tube. The way in is never the way out, which is the level's own signature.
2. **Post guards keep a 3-tile leash: a glimpse makes them stare, and only a device or light lure moves them (LI-1)? It's an npc rule used by Kestle now and by future doormen.** *Recommend YES.* It makes the prologue's switch the real key without raising difficulty, which keeps your keeper.
3. **Campaign order: Prologue, Open Plan, Dead Hours (as in campaign.json and the bible's teaching table), with the demo still free to jump to Dead Hours?** *Recommend YES.* Today the Next-contract path ends chapter 1's demo on a no-threat level after the test level.
4. **Time score counts only on unspotted runs, and par shows after the first clear (LI-14)?** *Recommend YES.* Today a 15 s spotted sprint maxes the time row.
5. **Add a soak-band test and a behaviour-over-time test to the suite (LI-19, LI-20), failing when a level leaves its band or a guard never reaches a waypoint?** *Recommend YES.* Both dead systems found this round passed every existing test.
6. **Bible: one new system per mission, each system reused in 2 or more later missions; merge the stun tools and the ambient-noise masks (LI-26)?** *Recommend YES.* Uniqueness stays in space, cast, structure and twist. It cuts about a third of the engine list.
7. **Bible: one facility-clock system for every timed mission, instead of six bespoke clocks (LI-25)?** *Recommend YES.*
8. **Checkpoints at the bible's Safe rooms for missions over 6 minutes (LI-24)?** *Recommend YES.*
9. **Add a chapter-5 revisit of Harbour Street (LI-27)?** *Recommend YES, as a plan entry only.* No build before chapter 4.

## 7. Top 5 (largest score gain first)

1. **Make Dead Hours a test again** (L3-1, L3-2, L3-6, L3-13; LI-6, LI-7, LI-12):
   - Lock the ops north door.
   - Pike stands the service door after the log.
   - Marrow's every-other-loop printer window.
   - Re-soak to ghost 60-75 / normal 25-40 / reckless under 10.
2. **Revive the dead systems and test them over time** (L3-3, L3-5; LI-9, LI-20): move the bin off Kestle's step, make the breaker fixer walk (`checkFirst` first), and add the waypoint-reach and window-length tests.
3. **Make the prologue teach without getting harder** (L3-4; LI-1, LI-2, LI-3): the leash, the propped side door, and the glass vantage from the lane.
4. **Stop balance rot** (L3-9, L3-10; LI-19, LI-14, LI-30):
   - A soak-band test in the suite.
   - Par recomputed on every soak.
   - The time row only for unseen runs.
5. **Fix the chapter-1 curve and the plan** (L3-7, L3-8, L3-17; LI-16, LI-29, LI-26): Mags crosses the golden path now, the campaign order is P, Open Plan, Dead Hours, and the bible gets a one-new-system rule.

### Soak numbers (40 runs per style, normal difficulty, seeds 1-40, this build)

| map | ghost | normal | reckless | ghost win | normal win | catches by guard |
|---|---|---|---|---|---|---|
| harbour-4b (prologue) | 47.5% | **82.5%** | 0% | 93 s | 26 s | Kestle 50 (40 reckless at (13,3)), Brannock 18 |
| c1-l1 Open Plan | 100% | 100% | **100%** | 32 s | 32 s | cleaner 0 |
| c1-l2 Dead Hours | 85% | **60%** | **65%** | 77 s | 23 s | Marrow 35, **Pike 1** |

Stars sample (20 seeds): Dead Hours normal 12/12 wins at 3 stars, 7,200; reckless 10 wins averaging 5,400. c1-l1 reckless 20/20 earns "unseen". Prologue normal 10/17 wins keep the ghost star.
