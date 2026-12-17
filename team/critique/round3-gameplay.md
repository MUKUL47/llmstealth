# Critic round 3: gameplay and mechanics (2026-12-17)

What I played: the build in `game/apps/web/dist` (built 12:29, no source newer), copied to scratch and served on 127.0.0.1:8859. Port 8841 was already held by another agent's stale server (pid 185082, cwd `scratchpad/uxfix`), so I used 8859 and did not touch that process. I drove headless Chromium with real keys and mouse. I read state through `?harness` and used `place()` only to stage the takedown and wall tests. Midway, the coordinator warned that the owner's gamepad was visible to headless Chromium. I blocked it with `navigator.getGamepads = () => []` and **re-ran every load-bearing test without the pad**. The through-wall takedowns, the stalk takedown, the stuck door and the early exit all reproduced. Tick numbers are sim ticks (20 per second).

Bot soaks: `node game/tools/maps/c1-soak.mjs <map> 20`, 60 runs per map. Per-run traces came from `scratchpad/gameplay3/trace.mjs`.

| map | ghost | normal | reckless | note |
|---|---|---|---|---|
| c1-l2 Dead Hours | 75% (79 s) | 60% (23 s) | **50% (14 s)** | Marrow makes 22 of 23 catches |
| harbour-4b Prologue | 45% (101 s) | **85% (25 s)** | 0% | the ghost bot dies to Kestle while retreating |
| c1-l1 Open Plan | 100% | 100% | **100% (21 s)** | 0 spots in 60 runs |

Shots: `team/critique/shots/r3-gameplay-*.png`.

## 1. Verdict

- **The verbs are real now.** You can stalk a walking guard and subdue him (3 tiles closed in about 4 s), strike from a cabinet, lose a chaser, hear the radio check-ins, and the fuse box has a cost. Round 2's core asks landed.
- **Two holes undercut all of it.** Takedowns and body carry go straight through walls and closed doors (blocker). And speed still beats patience: on both real levels the rushing bots win in 14 to 25 s, at win rates equal to or above the patient bot's 79 to 101 s.
- **The escalation clock exists in the data but has no face and no teeth.** In my lockdown, nothing locked and nobody came for me for 65 s.

**Score: 5 / 10** (round 2: 4 / 10) against Mark of the Ninja, Invisible Inc, Hitman and Desperados III. The systems are now good enough that their exploits decide the game.

## 2. Round-2 check

| finding | status | evidence |
|---|---|---|
| G1 bump an unaware guard = loss | **half** | A bump now gives curious + spot on the same tick, then the 0.4 s beat, then a catch 8-9 ticks later (h4: spot 655 → caught 664; 329 → 338 at 0.65 tile). At touch range the beat ends in a catch, so a bump is still a 0.45 s death (G3-6). |
| G2 can't close on a walking guard | **fixed** | Sneak 30: 3.07 tiles at tick 347 → 1.16 at 424 → KO at 450 and again at 471 (no pad). The guard freezes during the 1.5 s hold. |
| G3 Kestle immune | **half** | He faces W at both waypoints, so "behind" him is the manager side. The only way I took him down was through the **closed** side door (G3-1). The coin was not retested. |
| G4 fuse one-button solve | **fixed** | 3 fuse runs on seeds 7/8/9, all caught by Marrow walking the dark hall (spot 275/275/274). Pike reaches the box about 8 s after the cut. The prologue light switch pulls Kestle only. |
| G5 two-speed meter | **half** | The 0.4 s beat exists. Close range is still instant: notice → spot 1-7 ticks at about 1.5 tiles in the dark (c1-l2 seeds 7/9). At range it is still slow: standing in the corridor, curious → notice 4.85 s, notice → spot 5.15 s (h4 574 → 671 → 774). |
| G6 pickup range | **fixed** | Keycard taken from 1.0 tile (8.5,1.5). |
| G7 locked door hold peeks | **fixed** | The prompt reads "unlock / peek" (h4 manager door, tick 736). |
| G8 door prompt needs facing | not verified | — |
| G9 cursor doesn't pick target | **not fixed** | Aiming at breaker-ups from (13.5,12.4) gives "Tape on the breaker" (`c1l2-11-breaker-target.png`). |
| G10 fuse box looks like a note | **half / regressed** | The fuse box is named and Lantern radios "Fuse box. Dark buys you the hall. It also wakes Pike." It still uses the note icon and has no timer or toast (`c1l2-06-fuse-cut.png`). The new breaker shows as **"Readable note · Cut / Restore"**. |
| G11 removed guard costs nothing | **fixed** | KO at 450 → `guard_missing` at 761 (15.5 s) → alert. Body found at 820 → lockdown. |
| G12 toolset is one coin | **half** | Dead Hours has 2 coins and 1 can; Open Plan has a can and a coin. The throw aims at the cursor, and thrown items can be picked up again. There is still no arc, landing ring or who-hears preview, and the prologue has only the pocket coin. |
| G13 Open Plan has no threat | **not fixed** | Soak 100/100/100, 0 spots. Mags noticed me (450), was shaken for 20 s (521 → 920), then went back to work. |
| G14 exit before the objective is silent | **not fixed** | The prompt even says "LOBBY STAIRS · E Leave". Pressing it: no toast, no event (`c1l1-01-exit-early.png`). |
| G15 rewind cost hidden | **half** | The debrief is honest ("★★ lost to a rewind", "Rewinds 1", "You went back once. I counted."). The caught card still says only "Back 10 s", and the receipt still prints "Nobody saw you. I will remember it for both of us." (`h4-19-end.png`). |
| G16 steer | not verified | — |
| G17 prompt cut at the screen edge | **not fixed** | "USE BOX / Cut / Restore" is clipped at the west wall (`c1l2-06-fuse-cut.png`). |
| G18 pad restart | **half** | Restart is on the left trigger now. LB is both crouch and rewind (`bindings.ts`: pad crouch [4,10], rewind [4]). |
| G19 prologue teaches no takedown | **fixed (another way)** | Sneak 30 plus the hall-cabinet ambush, which shows the tip "He is passing you. Hold E to strike from cover" (`h4-12-ambush-prompt.png`). |
| G20 ambush from hiding | **fixed** | Hid at 257. "Strike from cover (hold)" appeared when Brannock reached (16.5,9.5). KO at 516 with a 0.6 s hold. |
| G21 Tab is not a board view | **half** | Tab zooms out one step and shows a "Where to go" schematic. The level still doesn't fit (`c1l2-01-tab.png`, the server hall is cut off). |

## 3. New findings

| id | finding | evidence | fix | severity | size | class |
|---|---|---|---|---|---|---|
| G3-1 | **Takedowns and carry ignore walls and closed doors.** From the manager office I subdued Kestle through the closed side door. From the break room I subdued Brannock through the corridor wall, then pulled his body through the wall into the break room. `takedownMode()` checks distance only (`combat/src/actions.ts`, reach 320). | `h4-21-kestle-ko-through-door.png` (door closed, KO at 48/77). `h4-22-through-wall.png` (KO at 283/288). `h4-23-carry-through-wall.png` (`body_dragged` 457, body now at (6.5,12.2)). Reproduced with the pad blocked. | A reach line check: no wall, block or closed-door edge between the attack point and the target (the same edge test sight uses). Apply it to drag and drop too. A hiding ambush strikes only through the container's open face. Add a regression test per mode. | **blocker** | S | fix |
| G3-2 | **Speed beats patience on every real level.** Rushers win as often as or more than the patient bot, in a quarter of the time. The round-2 levels claim "Dead Hours reckless 82.5% → 0%" is false in this build (50%). The reckless route is the same 14.4 s line every seed (`win ticks=288`); the outcome is Marrow's phase. | Soak table above. c1-l2 reckless seed 1: no notice at all, door to log to exit in 287 ticks. | Running must be loud and read: run footsteps on tile or raised floor are `investigateAlways` within their reach; a guard who hears running radios and the partner turns toward it. The objective pickup on Dead Hours takes a 1.5 s hold (a rack you unlatch). Re-run the soak; the target is reckless ≤ 20%, and normal ≤ ghost win rate. | high | M | fix |
| G3-3 | **Being noticed is free, and it is the best lure.** The normal bot wins the prologue in 25 s by letting Kestle notice it. He leaves his post to investigate, the bot slips through his side door, and it keeps "Nobody sees you" (spots = 0). | trace harbour-4b normal seed 1: notice 96 → keycard 255 → side door 335 → book 395 → exit 522. | Notices count: a "Noticed N" debrief stat. Every two notices add half an alarm step. A guard who leaves his post shuts the door he guards behind him. The ghost star stays spot-based (keeps the owner's default), plus a "never noticed" badge (GI-15). | high | S | fix |
| G3-4 | **Escalation has no face and no teeth.** The alarm tier is a 2 s caption only, with no lasting HUD. In the prologue lockdown, `lockdown_started {doors: []}` locked nothing. No exit post happened: Kestle got a director `check_containers` order instead. I stood still in the corridor for 65 s of lockdown and nobody came. Taking Brannock down pulled Kestle off his post for about 40 s, so **escalation helped me**. | h4 events 761 → 821 → 1575; alarm component `{"level":"lockdown","ticks":808}` while the HUD showed "UNSEEN" (`h4-10-after-missing.png`). | Show the tier on screen with the next consequence. Lockdown always does one visible thing per level: tag at least one door per map, and the exit post overrides director orders. The guard who answers a lockdown never leaves a post that covers the objective room. | high | M | fix |
| G3-5 | **The walk gait is dead.** Sneak 30 vs walk 31 (3% slower), but sight motion is 700 vs 1000 and the step reach is 0.6 vs 0.9 tile. There is never a reason to walk, so sneak is the real walk and the gait choice is fake. | `detection.json` stance, motion and `footstep.*` values. | Give each gait a job: crouch 10 (silent, low cover), sneak 28 (quiet), walk 36 (fast, normal noise; still slower than the 44 chase), run 44 (loud). Or make sneak the default and drop walk. | medium | S | owner |
| G3-6 | **A close catch is still a 0.45 s death.** The 0.4 s beat only helps at 1.5 tiles or more. At touch range the chaser ends the beat touching you. | h4 bump: curious + spot 655 → caught 664; front at 0.65 tile: 329 → 338. | Touch catch is off during the beat. On a bump the guard staggers for 0.6 s and you get a push-off. Or the deferred "struggle" (GI-3). | medium | S | fix |
| G3-7 | **The chase is a coin flip on geometry.** The chaser runs 44, the same as you; he trailed 1.5-2 tiles for 6.8 s until a corner caught me. Losing him needs 1 s out of sight. In my door escape he lost track at 345 and re-spotted me at 350, one tile past the door. There are no tools for a chase. | h4 chase 151 → 286 (track: 2.06/1.84/1.5/1.66/1.68 tiles); escape run 345 → 350 → caught 379. | Closing a door in a chaser's face costs him 1 s and makes a slam. Entering a hiding spot unseen breaks the chase (exists, but show it). After `lost_track` the guard sweeps his cone at the last-seen point for 1 s before he advances. | medium | S | fix |
| G3-8 | **The opportunity note has no hook,** and its device has the wrong name. Reading "Tape on the breaker" adds no pin, no lead and no objective. The breaker itself shows as "Readable note". | `c1l2-09-note-breaker.png`, `c1l2-10-tab-after-note.png`, `c1l2-11-breaker-target.png`. | Reading pins the device in the Tab view and adds an optional line "Lead: trip B3 (30 s dark)". Add a breaker asset and label. | medium | S | fix |
| G3-9 | **Difficulty is shallow.** Easy, normal and hard differ only in meter speed (750/1000/1300), rewinds (none on hard) and show-all on easy. `graceTicks` is dead config since `touchOnly`. | `detection.json` caught.note; `demo.ts` lines 195, 1680, 2044. | Per difficulty: beat 0.6/0.4/0.25 s, check-in 45/35/25 s, alarm decay, search radius, one extra route variant on hard. | medium | M | owner |
| G3-10 | **A found body changes nothing for the body.** Kestle "found" Brannock at 820, went investigate → return 2 ticks later and never walked to him. A director `check_containers` order replaced it. Brannock still woke at exactly 90 s (2250). | h4 events 820/822/1063/2250. | The finder walks to the body, kneels 3 s (a takedown window), radios, and revives it early. A revived guard stays wary for good. | medium | S | fix |
| G3-11 | **Open Plan comes after Dead Hours in the play path and has no fail state.** Pacing goes hard, then zero. | Soak 100% all styles; DESIGN story round 2 (path: prologue, Dead Hours, Open Plan). | See owner question 3. | medium | M | owner |
| G3-12 | **The prologue dossier says the side door "sticks", but it is an ordinary unlocked door.** | `door-manager-side` lockable `{locked:false}`, no `stuck`. | Make it stuck: a 3 s scrape right behind Kestle is a real trade. Or change the line. | low | S | fix |
| G3-13 | **The caught card misreads a chase.** "Kestle saw you in the dark open plan", with a tip about passing backs. He spotted me in light near his lamp and caught me after a 6.8 s chase into a corner. | `h4-05-caught-card.png` | When a chase ran longer than 2 s: "He never lost sight of you." Tip: "Break line of sight: a door, a corner, a hiding spot." | low | S | fix |
| G3-14 | **Pad LB is both crouch and rewind.** | `input/src/bindings.ts` | Rewind goes on the card's focused button, or on Pad 3. | low | S | fix |

Counts: 1 blocker, 3 high, 6 medium, 4 low.

## 4. Improvements

| id | corner | improvement | inspired by (game + what it does) | how it fits ours | effort | impact |
|---|---|---|---|---|---|---|
| GI-1 | readability, chase | **Where he thinks you are.** When a guard loses track, a pale silhouette of you stays at his last sighting, and he searches it. | Splinter Cell: Conviction's "last known position" silhouette. It teaches the escape rule visually: you are wherever they last saw you. | We already draw last-seen ghosts of guards (option B). Mirror it for the player: the owner's suspense stays, and losing a chaser becomes a plan. | S | high |
| GI-2 | reaction beat | **Reflex window.** The 0.4 s beat becomes a 0.6 s readable stinger: guard "!", a short slow-down and a sound. Within reach, a subdue during the beat silences him, but it costs the ghost star and raises the alarm half a step. | MGS V's Reflex Mode slows time on a spot so you can neutralise the guard before he radios. It turns "caught" into "your move". | Our beat already freezes the guard. Make it a choice with a price, not a delay. | M | high |
| GI-3 | close range | **Front struggle.** A bump on an unaware guard starts a 1 s struggle (tap E). Win = a loud subdue (2-tile noise, alarm +1). Lose = caught. | Splinter Cell's front grabs and Dishonored's close-range choke: contact is a contest, not a fail screen. | The code already has a deferred "Struggle" stub in `takedownTarget`. Fixes G3-6 without making bumps free. | M | medium |
| GI-4 | chase | **Doors as escape tools.** Tap E while running to slam a door: the chaser loses 1 s and the slam is a 6-tile noise (others come). | Mark of the Ninja: doors and hiding spots break pursuit, so a chase is a route problem, not a speed race. | Our doors already carry memory and noise. A slam spends that system for escape at a price. | S | high |
| GI-5 | alarm tiers | **Visible alarm track** under the light meter: 3 pips plus "Next: a guard posts at the fire stair". | Invisible Inc's alarm tracker shows the next consequence before it lands, so every risk is a known trade. | Our tiers are data-driven. Each level declares its lockdown action and the HUD prints it (G3-4). | S | high |
| GI-6 | lockdown | **Night supervisor.** Lockdown brings one extra guard up from the landing who walks to the objective room, then stays. | Invisible Inc spawns reinforcements as the alarm rises; Hitman makes "compromised" mean guards watch the exits. | One new character per chapter fits the cast (each with a voice). Mistakes leave a lasting mark without ending the run. | M | high |
| GI-7 | radio check-ins | **Answer the radio.** When a KO'd guard's check-in comes due, his radio crackles. Hold E by the body within 5 s to answer with a wordless "clear" murmur: you buy one more interval, but there is a 1-in-3 chance the voice is wrong and the alarm goes to alert. | MGS (1 and V) builds tension around guards' radio check-ins to command. | Uses our murmur voices (owner: wordless) and the check-in timer. Takedowns become a short-term loan. | M | medium |
| GI-8 | takedowns | **Show the takedown's noise.** On subdue or kill, draw its real noise ring (1.5/2 tiles, cut by walls) and flash anyone who heard it. | Mark of the Ninja makes every kill's sound visible, so loud and quiet takedowns are a readable choice. | Our noise rings are already wall-aware (audio round 2). Reuse them for takedowns. | S | medium |
| GI-9 | lures | **Hold to aim.** Hold F to show the throw arc, landing ring and the guards who will hear it; release to throw. On a pad, the right stick aims. | Mark of the Ninja's distraction preview and Hitman's coin throw: lures are planned, not guessed. | `planThrow()` already exists (round 2); this is the UI on top. | M | high |
| GI-10 | lures, devices | **Office devices as lures you trigger from afar.** Ring Haskett's desk phone from the server terminal, or jam the ops printer from its panel. | Hitman's "opportunities" use the level's own objects; Desperados III's distractions differ per tool and per guard. | Devices and printers already exist in the sim. Pair each with a note (the opportunity layer) so reading pays off. | M | medium |
| GI-11 | hiding | **Hide warning.** The cabinet's outline turns red if any guard has you in sight right now (`hide_seen` would trigger). | Mark of the Ninja shows whether entering a hiding spot will be seen. | `hide_seen` is already computed. Show it before the player commits. | S | medium |
| GI-12 | peek | **Peek reads the routine.** During a peek, each seen guard shows a facing arrow and a short arrow to his next waypoint for 2 s. | Invisible Inc's peek shows guards' facing and their next move: information is the reward for spending time. | Keeps option B's suspense (peek is the only window) and makes peek a planning tool, not just "is someone there". | S | medium |
| GI-13 | stuck door | **Force in bursts.** Releasing E keeps the progress (it decays slowly), so you can stop forcing when a guard comes near and resume. The scrape is loudest at the end. | Thief's lockpicking keeps the tumblers you've set, so picking under patrols is a tension game. | Our 3 s force with its 5-tile scrape becomes a timing game against Mags' or a guard's loop. | S | medium |
| GI-14 | rewind | **Rewind to the last calm moment** (before the first notice of this incident), not a fixed 10 s. Normal gets 3 charges per level, shown as pips; the card states the cost. | Into the Breach's limited, visible time reset: undo is a resource you plan with, not a free retry. | A fixed 10 s can drop you mid-chase. Our event log already knows the incident start. | S | high |
| GI-15 | stars, scoring | **Badges per level, revealed after the first clear:** "Kestle never left his post", "No light switch", "Under 40 s", "Never noticed", "Through the side door". | Desperados III's per-mission badges and Hitman's challenges reward replaying by different routes, not only cleaner ones. | Our mission rules already count events. Badges are queries on the event log. They also give the rush route a home ("Under 40 s") without letting it own the stars. | M | high |
| GI-16 | difficulty | **Hard = Dark.** No noise rings, no last-seen ghosts, guards shown only in your sight, plus a route variant. | Mark of the Ninja's New Game+ removes the sight and sound aids for experts. | A natural extension of option B. The owner's hidden-guard suspense becomes the hard mode's core. | M | medium |
| GI-17 | player expression | **Leads list.** The Tab card lists the level's 2-3 routes as leads ("Lights out", "Side door", "Breaker B3"), each marked once you read or overhear its clue, with progress ticks. | Hitman's Mission Stories guide you to opportunities without forcing them. | Our notes, opportunities and route-slack tests already define 2+ routes per level. This surfaces them as choices. | M | high |
| GI-18 | tension curve | **Close-call reward.** A guard passing within 1.5 tiles while you stay unseen gives a soft "close call" tick and counts toward a badge. | Mark of the Ninja scores "Unseen nearby" evasions, rewarding the near miss, the genre's best feeling. | It rewards the patient middle that G5 says rarely happens, and pushes against rushing (G3-2). | S | medium |
| GI-19 | detection fairness | **Running is heard as running.** Guards who hear a run step turn toward it and step closer (always). The HUD shows a small "heard running" icon over the guard. | Thief's surfaces: running on tile brings guards, which makes speed a cost you choose. | Fixes G3-2 at the system level, not per map. Our surfaces table (tile, raised, metal) already exists. | S | high |
| GI-20 | witnesses (Open Plan) | **Witnesses report.** A shaken civilian walks to a phone; 20 s later a guard comes up the lift and searches. | Hitman's witnesses run to the nearest guard, so civilians matter. | Rewrite Mags' line to "Mags rang the desk downstairs. Somebody came up." Open Plan gets a threat without adding a patrol. | M | high |

## 5. Corners checked

| corner | how I checked it |
|---|---|
| Core loop | Prologue lights-out route; Dead Hours fuse route; sprint route |
| Detection fairness, readability | Notice and spot timings at 1.5 / 3 / 4.5 tiles, lit and dark; freeze-frame at notice |
| Reaction beat | Bump; front at 0.65 tile; spot at 3 tiles, then flee |
| Chase and escape | `lost_track` and re-spot; corner catch |
| Alarm tiers | missing → alert → lockdown; HUD; lockdown doors; exit post; decay |
| Radio check-ins | Timing; missing report |
| Body found, KO wake | — |
| Takedowns: behind | Walking guard, sneak |
| Takedowns: cabinet ambush | — |
| Takedowns: doorway | Kestle; this exposed the wall bug |
| Takedowns: through walls | Wall and closed door; carry |
| Lures | Light switch; fuse box; coin and can presence; throw aim; pickup-again (code) |
| Hiding | Ambush from a cabinet; hide while hunted not retested |
| Peek | Prompt on locked and stuck doors |
| Stuck door force | c1-l1: 2.7 s hold → opened |
| Rewind | 10 s; card; debrief; receipt |
| Stars and scoring | Prologue debrief |
| Difficulty | Code and config |
| Player expression | Soak route spread; normal bot's notice-lure |
| Opportunities | Dead Hours breaker note |
| Exit gating | — |
| Tab overview | — |
| Gait ladder | — |
| Pad bindings | Code only |

Not covered: G8, G16, coin retrieval in browser, Kestle coin, hard and easy in browser, harbour-4-classic, shapes-demo.

## 6. Owner questions (with recommendations)

1. **Gait ladder (G3-5).** Make walk faster (about 36) so each gait has a job, or drop walk and default to sneak? *Recommend walk 36.* Every top stealth game has a "fast but readable" gait, and today walk is a trap.
2. **Notices cost (G3-3).** Show "Noticed N" in the debrief, add half an alarm step per two notices, and add a "never noticed" badge, while the ghost star stays spot-based? *Recommend yes.* Today the cheapest lure is your own face.
3. **Open Plan threat (G3-11, G13).** Mags reports, and a guard comes up 20 s later (GI-20). Yes or no? *Recommend yes, and move Open Plan before Dead Hours in the play path* (its own notes call it a teaching level).
4. **Rewind model (GI-14).** Rewind to the last calm moment with 3 visible charges on normal, instead of a fixed 10 s, unlimited? *Recommend yes.*
5. **Reflex beat (GI-2).** A subdue inside the 0.4-0.6 s spot beat, which costs the ghost star and raises the alarm half a step? *Recommend yes.* It turns the beat from a delay into a decision.
6. **Badges per level (GI-15) and the leads list (GI-17).** *Recommend yes to both.* They are the cheapest way to reward real expression, and they give speedrunning a home without letting it own the stars.
7. **Hard = Dark (GI-16).** No noise rings and no ghosts on hard? *Recommend yes.* It builds on the owner's option-B keeper.

## 7. Top 5 (ordered by score impact)

1. **G3-1: a wall and door check on takedowns and carry**, with tests per mode. Until then every takedown result is suspect.
2. **Make speed a cost: G3-2 with GI-19 and the Dead Hours log hold.** Target reckless ≤ 20%, and normal no better than ghost.
3. **Give escalation a face and teeth: G3-4, GI-5, GI-6.** A visible tier with the next consequence, a guaranteed lockdown action per level, and an exit post that beats director orders.
4. **Fair close range and a real chase: G3-6, G3-7, GI-1, GI-4.** No catch inside the beat, door slams, and the "where he thinks you are" silhouette.
5. **Reward observation: G3-3, G3-8, GI-9, GI-15, GI-17.** Notices count, opportunity notes pin their device, a throw preview, badges, and a leads list.
