# Critic round 4: level design and balance (2026-12-17)

What I ran (build `game/apps/web/dist` from 16:52, package dists fresh; map and sidecar from 16:24 and 16:34):
- Soak, 40 runs per style: `node tools/maps/c1-soak.mjs <map> 40` on c1-l3, harbour-4b (prologue), c1-l2 and c1-l1. That is 480 runs.
- Stars and pay per style, 20 seeds per map (`scratchpad/levels4/stars.mjs`, the soak's setup plus `mission.result()`).
- Bot traces with guard positions (`levels4/trace.mjs`), including ghost seed 24 (caught in the passage cabinet).
- Headless probes on c1-l3 (`levels4/probe.mjs`):
  - the early breaker cut and Lowell's fixer walk;
  - a non-adaptive clever-route script on 6 seeds;
  - idling at the van for 6,000 ticks;
  - the gate exit after 04:10.
- The 3 sidecar routes (golden, clever, loud) played on seeds 1-5 through the route-slack planner (`levels4/vt/routes.test.ts`), with event logs.
- `c1-l3.test.ts` and `facility-clock.test.ts`: 28 of 28 pass.
- Live page (`?harness`, `__demo.script`, gamepads blocked):
  - whole-map Tab shots of all 4 levels;
  - the c1-l3 start, the 03:54 warning, arriving at the passage cabinet, and 04:00 from the cabinet and from above;
  - the round-3 Dead Hours sprint line on seeds 1-10.
- Bundle grep of the shipped demo for the checkpoint wiring.

Port: 8852 was already held by another agent's server (pid 751399, serving `art-fix3/rootA`), so I served on **8862** and left 8852 alone.

## 1. Verdict

- **Records Vault's best route ignores the clock.** Cut the breaker at 03:50:15, hold the console, take the ledger and drive off at 03:54. It takes 92 s, before the shift change, for 3 stars and 9,500. A dumb fixed script does it on 3 of 6 seeds. The golden path is a 23 s walk followed by 230 s inside one cabinet.
- **Dead Hours is fixed.** Reckless dropped from 65% to 2.5%, the round-3 sprint line now wins 0 of 10, Pike has a job and the breaker gives a real 30 s window. The prologue lesson can't be skipped any more. The facility clock is real, deterministic and readable on its time card.
- **The stacks checkpoint only exists in tests.** The shipped demo never saves one. The loud route and the yard cost nothing. Open Plan is still 100/100/100.

**Score: 5 / 10 (round 3: 4 / 10). Records Vault: 4 / 10.**
- The gain is Dead Hours (now a real test), the balance guardrails and a working clock system.
- Records Vault's systems run on time, but the level doesn't make you play them: the clock moves guards you can't see while you sit in a box.
- Against Hitman or Invisible Inc, the clock-heist level pays a 92 s lever pull the same as reading the whole schedule.

## 2. Round-3 check

| id | finding | status | evidence |
|---|---|---|---|
| L3-1 | Dead Hours sprint | **fixed** | <ul><li>Soak reckless 2.5% (1/40), was 65%.</li><li>The round-3 fixed sprint line wins 0/10 live seeds, each caught at 9-12 s (`r4-levels-c1-l2-sprint-seed1.png`).</li><li>Ops north door and east door are night-locked.</li></ul> |
| L3-2 | A 23 s walk earns the top rating | half | <ul><li>The normal bot wins 37.5% with a median of 28 s. In the 20-seed star sample, all 6 normal wins are unspotted with 3 stars and 7,200.</li><li>Ghost takes 92 s for the same pay. The coin toss is rarer (60% → 37.5%) but still pays top money.</li><li>The printer window is built: Marrow stands 5 s at (22.5,2.5) every second lap.</li></ul> |
| L3-3 | Kestle never moves | **fixed** | Headless idle, 800 ticks: (13.5,2.5) → (12.5,5.5) → back, twice. |
| L3-4 | Both prologue lessons can be skipped | fixed (in effect) | <ul><li>Normal 7.5% (3/40), was 82.5%.</li><li>Kestle has a leash and the side door is locked.</li><li>3 normal wins at 28 s were not traced.</li></ul> |
| L3-5 | Breaker broken | fixed (window) | <ul><li>Dead Hours cut @715, restored @1312: 30 s of dark.</li><li>The restore actor is 0 (a timer), not a fixer who walks to the box. In c1-l3 the fixer does walk (see L4-1).</li></ul> |
| L3-6 | Pike covers nothing | **fixed** | <ul><li>Pike: 35 catches, 38 spots (was 1 and 2).</li><li>24 of his catches are on one tile, (24,1), the service-door post: watch for a new one-tile filter.</li></ul> |
| L3-7 | Curve inverted, order ambiguous | half | <ul><li>The order is settled: P, Open Plan, Dead Hours, Vault.</li><li>Ghost (P / OP / DH / RV): 67.5 / 100 / 72.5 / 60.</li><li>Normal: 7.5 / 100 / 37.5 / 30. A normal player's hardest level is still the prologue.</li><li>Ghost win time: 76 / 26 / 93 / 311 s.</li></ul> |
| L3-8 | c1-l1 has no stake | half | <ul><li>Still 100/100/100, with 0 catches by the cleaner.</li><li>The unseen star now costs something: reckless earns it 1/20 (was 20/20), normal 13/20.</li></ul> |
| L3-9 | Balance data rots silently | half | <ul><li>Every sidecar soak block matches my 40-run soak exactly, and band tests exist.</li><li>But the harbour-4b band has no `normal` entry (it is at 7.5%) and the c1-l1 band has no `reckless` entry (100%). The guardrail skips exactly the out-of-band styles (L4-14).</li></ul> |
| L3-10 | The time score pays sprinting | **fixed** | Spotted wins get 0 on the time row (c1-l3 reckless and harbour-4b normal score rows). Par is hidden until the first clear. |
| L3-11 | Dead Hours has one first move | not re-checked | No door-order traces this round. |
| L3-12 | Hiding is free | half | Dead Hours is down to 4 cabinets, one per decision point. The prologue still has 5 on a 24x16 map. |
| L3-13 | Marrow's post doesn't threaten the exit | fixed (data) | The sidecar `onObjective` picks 1 of 2 spots for 45 s, and Pike holds the service door 40 s. Not measured live. |
| L3-14 | Shapes are still boxes | not | Prologue and c1-l1 have 0 segments and 0 arcs, and so does the new c1-l3 (L4-10). |
| L3-15 | Prologue: one exit, no throwables | half | A coin pickup is in storage now. There is still one exit. |
| L3-16 | Locked exit pinned like an open one | half | The pin reads "Landing stairs (locks after) 3 m" but keeps the green exit icon (`r4-levels-c1-l2-whole.png`). |
| L3-17 | Bible breaks "teach one thing" | **fixed** | Bible 3a: at most 1 system and 1 tool per mission, and every system returns at least twice. |
| L3-18 | Six bespoke clocks | **fixed** | E1 is built, data-driven and deterministic. c1-l3 uses it, and 6 later missions are listed as remixes. |
| L3-19 | No checkpoint plan | **not (test only)** | `CheckpointTracker` is used only in `checkpoint.test.ts`, `facility-clock.test.ts` and `c1-l3.test.ts`. Nothing calls `shell.setCheckpoint`, and the demo bundle contains `safeRoom` only in the schema validator (L4-3). |

Tally: fixed 7 (2 of them data or window only), half 9, not 2, not re-checked 1.

## 3. New findings (RV = Records Vault)

| id | finding | evidence | fix | severity | size | class |
|---|---|---|---|---|---|---|
| L4-1 | **RV: the clever route clears the mission in 92 s, before the shift change, at full pay. The clock never matters.**<ul><li>Cut the breaker at 03:50:15. Lowell walks 8 s at normal pace (no torch, no slow walk), stands at the box 25 s, relights, then searches 20 s. The desk is empty for 62 s.</li><li>Hold the console 4 s and the vault opens (`clock_step override`).</li><li>Ledger, back through the stacks, then the van, boarded 4 tiles in front of the driver while he faces the doors.</li><li>Sable's anteroom check looks into an open, lit vault every lap from 03:53 to 04:10 and never reacts. The 04:00 step only logs `skipped: true`, and Sable still walks over and "signs" at 04:00:06.</li><li>Par is 370 s, so the 92 s run also maxes the time row.</li></ul> | <ul><li>`probe.mjs clever`, seeds 1-6, a fixed non-adaptive script: seeds 1, 2 and 4 win in 91-95 s with 3 stars and 9,500 (`openedEarly: 1`); seed 6 wins with 2 stars; seeds 3 and 5 are caught by Teague on the way out.</li><li>Lowell track: investigate @305, at the box @471, `power_restored` @974, back on patrol @1541.</li><li>The sidecar's own route-clever takes the ledger at 62-71 s, then waits for the cab until 309 s.</li></ul> | <ul><li>LI-1: an early open is found at the next roll call and flips the facility to an alert route set.</li><li>LI-9: the breaker remix becomes Lowell's fear, not a lure.</li><li>Lowell's torch walk through the aisles (spec, not built).</li><li>LI-18: bots that use levers, so the soak sees this route.</li></ul> | blocker | M | fix |
| L4-2 | **RV: the golden path is a 23 s walk and 230 s in one cabinet, about 72% of the run.**<ul><li>The arrival, the first test (crossing the stacks on Teague's sweep after 03:55) and the escalation beats never happen in play. Before the first roll call you are already in the passage cabinet, where nothing reaches you until 04:00.</li><li>The clock moves guards you cannot see. From the cabinet you get the time card, muffled lines and a shut door. The 04:00 "memorable moment" (Sable at the dial, the clunk, Lowell sent off) happens behind that door.</li></ul> | <ul><li>Live golden line: the cabinet at tick 462, 03:51:09 (`r4-levels-c1-l3-cabinet-arrive.png`).</li><li>Ghost seed 24 trace: hidden @325, out @4828.</li><li>Sidecar golden: ledger at 4632-5131 on seeds 1-5, win 309-318 s.</li><li>`r4-levels-c1-l3-0400-cabinet.png`: vault lit, no guard visible, caption "(muffled) Voice (south): Chair by the vault…".</li><li>`r4-levels-c1-l3-0400-whole.png` (showall): Sable inside the vault, Lowell walking to the desk.</li></ul> | <ul><li>LI-2: holding spots that each work for one window only.</li><li>LI-3: a sight-only vantage onto the anteroom and dial.</li><li>LI-4: a "wait it out" fast-forward while hidden.</li><li>A clock step locks the passage until the shift change, so the stacks crossing beat exists.</li></ul> | high | M | fix |
| L4-3 | **RV: the stacks checkpoint is not in the game, and its trigger is in the wrong place.**<ul><li>The tracker is test-only (L3-19).</li><li>Even when wired, the stacks are first entered about 8 s in (tick ~161). A catch at the ledger at 04:02 would restart from 03:50:08, so the whole 4-minute wait replays.</li><li>On Hard (no rewind) the level is a 5-minute restart.</li></ul> | <ul><li>`grep` of the demo bundle: no `CheckpointTracker`; `setCheckpoint` has no caller.</li><li>Trace: stacks at t161.</li><li>Soak: all 44 ghost and normal catches happen after 04:00 (ticks 4767-6747).</li></ul> | LI-5: save on the 04:00 `lock` step if hidden and unseen; make the passage the safe room; wire the tracker into the demo. | high | S | fix |
| L4-4 | **RV: the yard and the driver are inert.**<ul><li>The driver: 0 spots and 0 catches in 120 runs, peak meter 40.7%.</li><li>A crouched player idles at the spawn for 6,000 ticks (to 04:05) without a single notice.</li><li>The clever probe boards the van while he faces the rear doors 4 tiles away.</li><li>The concept's "first tense space within 60 s (the yard, under the driver's turn)" doesn't exist. 180 yard tiles hold 2 crate groups and nothing else.</li><li>The spawn is beside the van, not inside it.</li></ul> | <ul><li>Soak guard table: `civ-driver c=0 s=0 peak=40.7%`.</li><li>`probe.mjs van`: no events but clock steps.</li><li>`r4-levels-c1-l3-start.png`: the driver's cone is about 1.5 tiles.</li></ul> | <ul><li>LI-6: a lit witness on a smoke rhythm. Boarding while he faces the doors is a report; the cab at 04:05 makes the van safe.</li><li>Light the canopy band so the stair-to-van walk is a read.</li></ul> | high | S | fix |
| L4-5 | **RV: the ramp top is the Kestle pattern again, a one-tile reckless filter.** Lowell at (16,12) facing the ramp catches 32 of 36 reckless runs at ticks 98-104 (5 s), on tiles (16,13) and (17,12). The 4 reckless wins survive 3-4 spots and then wait for the lock like everyone else. "Reckless is held down by design (the lock)" is false: one statue holds it, and reckless is still 10%, above the bible's aim of under 8%. | Soak per-run lines: reckless seeds 2-40, "caught ticks=98 by guard-lowell at 16,13". Guard table: Lowell c=40, 32 of them reckless. | LI-7: the ramp becomes a timed lit route (Lowell's look alternates, with an audible turn), and the vault lock filters reckless instead. | high | S | fix |
| L4-6 | **RV: the loud route costs nothing and is faster than the golden one.**<ul><li>route-loud wins 5/5 seeds at 3 stars and 9,500, in 276-288 s (golden: 309-318 s).</li><li>3 roll calls are missed and alarm_level rises twice. Sable investigates and searches from 3150 to 4027, then returns to his loop before 04:00.</li><li>The shutter drops on the ramp, which no stealth or loud route uses.</li><li>Ghost is still met (never spotted, no body found). Only the "On the count" badge is lost.</li></ul> | `vt/routes.test.ts` route-loud seed 1: `guard_missing@3150 … door_locked@3350:door-ramp-shutter … state@4027 sable>patrol`, then a win at 5526. | <ul><li>LI-8: a missing guard keeps Lowell posted at the vault and locks the staff stair (not the ramp), so the loud exit is the lit ramp past the desk.</li><li>The ghost star requires 0 missed roll calls.</li></ul> | high | S | fix |
| L4-7 | **RV: the real golden-path puzzle can't be read.** After 04:00 the vault is lit, and Sable's anteroom check (28,5, facing the vault) looks into it about every 50 s. That is where ghost and normal die: 17 of 28 normal catches are at (33,2), (33,3), (27,4) or (29,4), and 11 catches across all styles are at the ledger tile. From the passage cabinet you can't see Sable's loop; only the bot's `lockSettleTicks` hack times it. | Soak hot tiles: (33,2) c=11, (27,4) c=4 s=12. Normal seeds 2, 8, 9, 19, 23, 24, 28, 34, 35, 39, 40: "caught by guard-sable at 33,2". | LI-3 (vantage) plus LI-12 (the strip shows Sable's sign-out at 04:00:45 as a labelled step). | medium | S | fix |
| L4-8 | **RV: the north passage is a 1-wide dead end with the only cabinet, and a suspicious Sable hunts it.**<ul><li>The concept says "nothing sees into the north passage". After any notice, Sable walks the passage for over 60 s and checks the cabinet.</li><li>4 ghost catches at (24,3). On seed 24 the bot is caught while hidden (`hide_seen` @6733).</li><li>There is no second way out, so one notice there is a trap, not a chase.</li></ul> | Trace ghost 24: noticed @5527, Sable at (15-24,0) from 5736 to 6746, caught @6746. Soak ghost seeds 23, 24, 34 and 35. | LI-11: a loop. A floor hatch or dumbwaiter from the passage into the void room and the stacks, or a crawl vent into the corridor. | medium | M | fix |
| L4-9 | **RV breaks bible rule 2: "lights out pulls a guard" is the main trick for the third time.** It was the prologue switch, then the Dead Hours breaker, and now the stacks breaker sends Lowell, on the fastest route at full pay. The claimed remix axis ("pulls the desk guard") doesn't change scale, owner, direction or stakes in play. | L4-1 probe. Bible section 2, "Must not repeat" item 2. | LI-9: the axis becomes fear. Lowell won't walk into the dark; he radios Teague and retreats to the lit desk. Dark is then something you aim at Lowell, not a lure. | medium | S | owner |
| L4-10 | **RV is boxes again.**<ul><li>0 segments and 0 arcs.</li><li>A 10x6 solid void sits in the middle of the bar (14-23, 1-6): 60 dead tiles that only exist to make the passage.</li><li>The yard is mostly empty.</li><li>The T silhouette reads only on the whole map, never in play.</li></ul> | `r4-levels-c1-l3-whole.png`; map `blocks` and `floors[0]` keys. | LI-11 and LI-13. | medium | M | fix |
| L4-11 | **RV: the stacks don't play as stacks.**<ul><li>4 shelf blocks (2x3) in a 14x9 room leave 3-4-tile aisles: an open floor with islands, not "tall shelves that block sight".</li><li>The cross-aisle is 3 broad lamps (radius 300), not a 1-tile band.</li><li>Teague, the stacks guard: 9 catches and 576 sight ticks across 120 runs.</li></ul> | Whole shot; soak guard table `guard-teague c=9 s=9 sight=576`. | LI-10. | medium | S | fix |
| L4-12 | **RV: the time card hides the steps a plan needs.**<ul><li>It shows the next 2 labelled steps only. At 03:50 that is "Roll call 03:51:30 · Shift change 03:55"; the vault (04:00) and the van (04:10) are missing.</li><li>Sable's watch (03:59:30), his sign-out, Lowell sent to the desk (04:00:15) and the driver's cab (04:05) are unlabelled.</li><li>The time card itself is clear and well placed.</li></ul> | `r4-levels-c1-l3-start.png`, `-clock-0354-warn.png`, `-0400-cabinet.png` ("Roll call 04:00:30 · Van leaves 04:10"). | LI-12. | medium | S | fix |
| L4-13 | **RV: checkpoints hang on par 370 s against a 360 s threshold.** Par comes from ghost bots that never pull levers. Once bots learn the breaker (LI-18), par falls under 360 and checkpoints switch off silently. The spec's own acceptance item 10 asked for a `durationSeconds` override. | `checkpoint.ts`: `usesCheckpoints(par > 360)`; sidecar par 370. | A level `durationSeconds` or `checkpoints: true` flag. | medium | S | fix |
| L4-14 | **The band guardrail skips the styles that are out of band.** harbour-4b declares ghost and reckless only (normal is 7.5%). c1-l1 declares ghost and normal only (reckless is 100%). The c1-l3 ghost band was widened to 50-90 because seeds 1-10 give 90. | `soak-band-cases.ts`; sidecar `band` blocks. | Require all 3 styles. Allow an explicit `"normal": "n/a: bots can't peek"` with a reason, shown in the hub. | medium | S | fix |
| L4-15 | **RV uniqueness, mostly true but thin in play.** The new parts (silhouette, van exit, a supervisor with roll calls, a timed window) are real in data. But this is the 4th "carry a paper out" in 4 missions, in the same building, and Lowell ("nervous, new") is the third nervous rookie. The "takedowns now cost something" lesson fails (L4-6), and the clock is optional (L4-1). | Bible 1a rows P-3, rules 5 and 7; concept section 4. | Fix L4-1 and L4-6, and the uniqueness then holds in play. Give Lowell a non-rookie trait (LI-9's fear does that). | low | S | fix |
| L4-16 | **The guardrails pass while play is broken, again.** 28 of 28 c1-l3 and clock tests pass, and route-slack is green. Yet the checkpoint isn't shipped, the clever route skips the clock, and the driver can't see. Round 3 had the same pattern (Kestle, breaker). | Test run; L4-1, L4-3, L4-4. | <ul><li>A "shipped wiring" test: boot the web demo module headless and assert the tracker is fed.</li><li>A clock test: no route wins before the first labelled step that the concept calls the window.</li></ul> | medium | S | fix |

Counts: blocker 1, high 5, medium 9, low 1. Total 16, of which 14 are Records Vault (L4-1 to L4-13 and L4-15).

## 4. Improvements

| id | corner | improvement | inspired by (what it does) | how it fits ours | effort | impact |
|---|---|---|---|---|---|---|
| L4-I1 | RV clever route | **"Not on my sheet."**<ul><li>The override prints to Sable's cage. At the next roll call he reads it and the clock swaps to an `alert` route set: Lowell posts in the anteroom, Teague guards the stacks breaker, the driver watches the doors.</li><li>Opening early is then a real trade: the ledger at 03:53, then survive an alert facility until the van.</li></ul> | **Hitman**: an opportunity's side effect is discovered by NPCs on a schedule (a missing item, a body), so a shortcut buys time but changes the level. **Invisible Inc**: every action ticks the alarm, so speed has a price. | It is pure clock data: an `on: interact console-vault` step with a delay to the next roll call, then `swap_routes alert`. It uses the "Before four" badge as the reward for paying that price. | M | high |
| L4-I2 | RV waiting | **Holding spots per window.** The nook is safe until 03:55, the passage cabinet from 03:55 to 03:59 (Teague's late sweep walks the passage every second lap), and an anteroom crawl space from 03:59 to 04:01. The clock moves you three times. | **Metal Gear Solid V**: at the shift change, outposts re-man and patrols reroute, so a safe spot stops being safe and you reposition. | It turns the 230 s wait into 3 short reads, each announced by the time card, and it brings back the concept's crossing beat. | M | high |
| L4-I3 | RV vantage | A **sight-only wire-glass grille** in the passage's south wall onto the anteroom. You see the dial, Lowell's chair and Sable at 04:00 without opening the door. | **Mark of the Ninja**: rooms are shown from a safe vantage before you commit, so the set piece is watched, not heard through a wall. | It makes the climax visible from the place you wait. The owner's keeper (guards hidden behind walls) holds, because this is one deliberate window. | S | high |
| L4-I4 | RV pacing | **"Wait it out."** While hidden, hold a key to run the sim at 4x until the next labelled clock step or any notice. It stops instantly on a sound cue. | **Metal Gear Solid V**: the cigar fast-forwards time while you lie low, and the world keeps simulating, so waiting for a shift is a choice, not dead time. | The sim is deterministic, so 4x is the same ticks played faster. It keeps the 3x facility time (owner keeper) and the roll-call cost. | S | high |
| L4-I5 | RV checkpoint | Save on the `lock` step (04:00) if the player is hidden and unseen. Tag the passage as the safe room, not the stacks. Wire `CheckpointTracker` into the demo. | **Mark of the Ninja**: checkpoints sit in the quiet room just before the hard room, so a mistake costs the hard part, not the walk. | One new clock consequence (`checkpoint`), and the existing tracker. It ends the 5-minute replay of a catch at the ledger. | S | high |
| L4-I6 | RV yard | The driver becomes a lit witness on a rhythm. The canopy lamp lights him, he gets a 5-tile cone, and his cigarette glows (a readable facing cue). Boarding while he faces the doors is a report. In the cab from 04:05 he can't see the doors. | **Hitman**: civilians are witnesses who report, so a public space is a timing puzzle without guards. **Payday 2**: the getaway is the last thing you must reach unseen. | It gives the opening its tense space within 60 s, and makes the 04:05 step matter to the plan. | S | medium |
| L4-I7 | RV ramp | Lowell's desk look alternates: 12 s down the ramp, 8 s at the vending corner, with an audible chair creak on each turn. The lit ramp becomes a fast 6 s dash window. | **Mark of the Ninja**: guards turn on a readable beat with a sound cue, so a lit route is a timing skill, not a wall. | It replaces the one-tile reckless filter (L4-5) with a learnable fast route, so the lock does the filtering. | S | medium |
| L4-I8 | RV loud route | A missed roll call costs something on the route you are on. Sable posts Lowell at the vault ("nobody leaves the vault alone") and locks the staff-stair door, not the ramp, so the loud exit is the lit ramp past the desk. A missed roll call also loses the ghost star. | **Payday 2** stealth: an unanswered pager escalates the heist at once, so a takedown always has a visible bill. | The concept's "the strip shows when the next roll call lands" then has a real cost. It reuses `guard_post` and `lock`. | S | high |
| L4-I9 | RV breaker remix | **Fear, not lure.** Lowell won't walk into the dark: he radios Teague, the fixer from either shift, and retreats to the lit desk. Cutting the stacks circuit while he sits in the anteroom chair sends him out of the vault area. Dark is aimed at one man's trait. | **Hitman**: an NPC's quirk (a phobia, a habit) turns a generic lure into a specific opportunity. **Dishonored**: a level's NPC traits change how its tools work. | It satisfies bible rule 2 with a new axis (the guard's direction reverses), and gives Lowell a trait that isn't "rookie". `darkRetreat` already exists. | S | medium |
| L4-I10 | RV stacks | Real stacks: 5 shelf rows with 1-tile aisles, long sightlines down each aisle, a 1-tile lit cross-aisle band (narrow lamps), dark aisle ends, and Teague's torch sweeping the aisle mouths on his late route. | **Thief**: in archive and library spaces one lit crossing is the whole risk, and long shelves give long, readable sightlines. **Monaco**: shelf grids create glimpses and blind corners. | It makes the checkpoint room a test, and gives Teague the coverage he lacks (9 catches in 120 runs). | S | medium |
| L4-I11 | RV loop and void | Turn the 10x6 void into a **file room**, with a floor hatch from the north passage and a door into the corridor. The passage stops being a dead end, and the early route can circle round Sable. | **Monaco**: every wing loops back, so a chase becomes a circle you can win. **Dishonored**: every key room has a second way in. | It fixes the passage trap (L4-8) and uses dead space. A good place for Haskett's file, as an optional. | M | medium |
| L4-I12 | RV time card | The time card becomes a ruler from 03:50 to 04:10. Every labelled step is a tick mark and a needle shows now. The vault and the van are always shown. Sable's sign-out (04:00:45) and the driver's cab (04:05) become labelled steps. | **Invisible Inc**: the alarm track shows every future step, so you plan the whole floor. **Hitman 3**: mission stories show the timeline of a target's day. | It makes the clock a plan you can read at the start, not a 2-item ticker. Hidden steps stay hidden (spec 3a). | S | medium |
| L4-I13 | RV shapes | The cage gets a 45° mesh wall facing the corridor, so Sable's view sweeps diagonally across the corridor. The anteroom gets a curved wall round the vault door. | **Monaco**: diagonals and curves create odd sightlines that boxes don't. | The segment and arc engine exists. It gives the climax room a silhouette you remember. | S | low |
| L4-I14 | RV badges | **"Before four"** requires the vault to be shut behind you (the console re-arms it) and Sable's sheet clean at 04:00. **"On the count"** requires all 7 roll calls answered and the van boarded unseen. | **Hitman**: challenges ask for a specific clean execution of an opportunity, not just its use. | Badges then reward mastery of the clock, not the lever pull. | S | medium |
| L4-I15 | Dead Hours | Marrow glances at row A every lap: a 2 s stop facing the log slot, on top of the printer window. The 28 s walk-in then needs the printer read. | **Hitman** routines: a short, regular look at the target spot makes the read mandatory, while a rare long absence makes it rewarding. | It takes L3-2 (normal 37.5% at 3 stars in 28 s) the rest of the way. One waypoint. | S | medium |
| L4-I16 | Open Plan | Mags' loop crosses the card desk and the records door, with a 5 s stop facing the desk, as LI-16 last round (still open). | **Hitman** tutorials: the first harmless NPC walks right through your route. | Open Plan is still 100/100/100 with 0 catches. This makes the unseen star a read. | S | high |
| L4-I17 | Prologue | A second exit: the service lift on the south loop, quieter and slower (LI-4, still open). | **Hitman** training: several exits, each with its risk, shown at the start. | It gives the south loop a payoff. | S | medium |
| L4-I18 | Bots (all) | A **lever-aware soak style** that reads the sidecar's `lures` and `routes[].lures` and tries breakers, consoles and throws at their noted times. | **Into the Breach**: a solver checks every map, so a broken shortcut is found before ship. | It would have found the 92 s route (L4-1) and given an honest par. Needed before c1-l3's soak and par can be trusted. | M | high |
| L4-I19 | Bands (all) | `band` must declare all 3 styles. A style bots can't play gets a written reason, shown red in the hub. | **Slay the Spire**: balance is tracked from all run data, not chosen samples. | It closes the L4-14 hole. | S | medium |

## 5. Corners checked

Records Vault:
- concept against the bible's uniqueness checklist and rules 2, 5 and 7;
- silhouette and layout (whole map);
- spawn and opening (first 60 s);
- entries (ramp and staff stair) and routes (golden, clever, loud: sidecar, planner and my own script);
- the escape (van and gate after 04:10);
- light and dark per room;
- cover and hiding (5 spots);
- every guard over time: Sable, Teague, Lowell, the driver;
- the fixer walk;
- the clock: every step fired on its tick, the warnings, the time card at 03:50, 03:54 and 04:00, `skipped` on an early open, the 04:00 moment;
- roll calls, `guard_missing` and the dock shutter;
- the checkpoint (code, bundle, timing);
- soak (40 per style), stars and pay per style, par;
- the band test, and the level and clock tests (28 pass);
- the "known not built" list (verified below).

Known not built, verified:
- Lowell's slow walk and torch: not built. He walks at normal pace and is at the box 8 s after the cut.
- Teague's coin habit: not built, and not tested by me beyond the generic noise response.
- Sable's suspicion after an early open: not built. His check passes an open, lit vault every lap without a reaction.
- The Tally aside and the "opened early" and "missed the van" debrief lines: the story critic's area. The facts exist in stats (`openedEarly`, `missedVan`).

Re-checked levels:
- Prologue: soak, Kestle's movement, exits and pickups, cabinets, shapes, whole shot.
- Dead Hours: soak, the live round-3 sprint line, stars, the breaker window, Marrow's printer stop, cabinets, the exit pin, whole shot.
- Open Plan: soak, stars, whole shot.

Across levels: the difficulty curve and order, band coverage, time-row pay, the checkpoint wiring.

## 6. Owner questions (with recommendations)

1. **Records Vault: an early-opened vault is found at the next roll call and switches the facility to an alert route set (L4-I1)?** *Recommend YES.* Today the lever route clears in 92 s at full pay and skips the whole clock.
2. **Add "wait it out": while hidden, hold a key to run the sim 4x until the next clock step or any notice (L4-I4)?** *Recommend YES.* It removes the 4-minute dead wait without shortening the clock. It keeps your 3x facility time.
3. **Missed roll call: lock the staff stair instead of the ramp shutter, post Lowell at the vault, and lose the ghost star (L4-I8)?** *Recommend YES.* Today the loud route is faster than the golden one and pays the same.
4. **Records Vault checkpoint: save at 04:00 if hidden and unseen, instead of on first entry to the stacks, and ship the checkpoint in the demo (L4-I5)?** *Recommend YES.*
5. **The stacks breaker becomes Lowell's fear (he won't fix it, Teague does, and the dark drives him to the desk), to keep bible rule 2 (L4-I9)?** *Recommend YES.*
6. **Bots learn levers before c1-l3's soak and par count (L4-I18)?** *Recommend YES.* Without it, the soak can't see the dominant route.

## 7. Top 5 (largest score gain first)

1. **Make the clock non-optional** (L4-1, L4-9; L4-I1, L4-I9, L4-I18):
   - an early open triggers the alert clock;
   - the breaker becomes Lowell's fear;
   - lever-aware bots re-soak and re-par.
2. **Make the wait active and visible** (L4-2, L4-7, L4-12; L4-I2, L4-I3, L4-I4, L4-I12):
   - three holding windows;
   - the grille onto the dial;
   - "wait it out";
   - the time card as a ruler.
3. **Ship the checkpoint at 04:00** (L4-3, L4-13, L4-16; L4-I5): wire the tracker, key it on the clock step, and add a `durationSeconds` override.
4. **Give the loud route, the ramp and the yard real costs** (L4-4, L4-5, L4-6; L4-I6, L4-I7, L4-I8): the driver as a witness, Lowell's turning look, and the stair lock on a missed roll call.
5. **Close the guardrail holes and the old gaps** (L4-14, L3-8, L3-2, L4-10, L4-11; L4-I19, L4-I16, L4-I15, L4-I10):
   - bands cover all 3 styles;
   - Mags crosses the card desk;
   - Marrow glances at row A;
   - real stacks.

### Soak numbers (40 runs per style, Normal, seeds 1-40, this build)

| map | ghost | normal | reckless | ghost win | normal win | catches by guard |
|---|---|---|---|---|---|---|
| harbour-4b (prologue) | 67.5% | **7.5%** | 0% | 76 s | 25 s | Kestle 82 (39 at (13,1)), Brannock 8, Noor 0 |
| c1-l1 Open Plan | 100% | 100% | **100%** | 26 s | 26 s | cleaner 0 |
| c1-l2 Dead Hours | 72.5% | 37.5% | 2.5% | 93 s | 28 s | Marrow 40, Pike 35 |
| c1-l3 Records Vault | 60% | 30% | **10%** | 311 s | 254 s | Lowell 40 (32 reckless at 5 s), Sable 31, Teague 9, driver 0 |

Stars sample (20 seeds):
- Records Vault: ghost 15 wins, 14 at 3 stars, 9,333 average; reckless 2 wins at 2 stars, 7,000.
- Dead Hours: normal 6 wins, all at 3 stars, 7,200, median 27.9 s.
- Open Plan: reckless earns "unseen" 1/20.

Records Vault routes, seeds 1-5:

| route | wins | time | stars and pay |
|---|---|---|---|
| golden | 5/5 | 309-318 s | 3 stars, 9,500 |
| clever (sidecar) | 5/5 | 309 s (waits for the cab) | 3 stars, 9,500 |
| clever (my script) | 3/6 | **91-95 s** | 3 stars, 9,500 |
| loud | 5/5 | 276-288 s | 3 stars, 9,500 |
