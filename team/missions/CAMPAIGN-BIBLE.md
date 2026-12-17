# Ghost Ledger: campaign bible (mission director, 2026-12-17)

Owner rule: every mission is unique. It has its own hook, setting, signature mechanic, structure, cast and story beat. No mission is a copy of an earlier one. The mission director owns this file. Every new mission concept is checked against the matrix (section 1) and the checklist (section 2) before the levels team builds it.

Sources read: DESIGN.md (through "Mission director" 2026-12-17), content/story (WORLD, CAMPAIGN, campaign.json, levels, harbour-4 mission, characters, chatter), team/critique/round2-levels/gameplay/story, team/design/mission-study/MISSIONS.md, the built maps harbour-4b, c1-l1 and c1-l2 with their sidecars, and the engine packages (to see which systems exist).

Status: owner approved all 10 recommendations (2026-12-17). Applied in content/story for c1-l3 and c2-l1..l3. Map work is in team/inbox/levels.md (after critic round 3), engine needs in team/inbox/tech.md. Flow references and beat sheets for every mission are in section 8.

Marks used below:
- **[OQ-n]**: owner question, with my recommendation (section 7).
- **[remix of X]**: a mechanic that came before, given a new twist here.
- **[new]**: a mechanic the player meets for the first time here.

---

## 0. What is wrong today, in one paragraph

The first four missions (prologue, c1-l1, c1-l2, c1-l3) all take place in the same Harbour Street office at night. In each one you carry a paper or data item out of a room and walk to a stair. Three of them pair a veteran guard with a nervous one. Chapter 2 as written has three "reach" contracts in a row: read a paper in the tower, then leave by a lift or the roof. The chapters 3 to 5 plan stacks two Veyne "target" missions back to back, and it makes the finale a greatest-hits level. Seven of the first eight objectives are "fetch a document". The fixes are below. Most change the objective verb, the structure or the space, not the story's beats.

---

## 1. Uniqueness matrix (16 missions)

### 1a. Space, objective, mechanic, structure, threat

| # | Mission | Setting and space type | Objective type | Signature mechanic | Structure | Main threat |
|---|---|---|---|---|---|---|
| P | Carbon Copy (harbour-4b) | Harbour Street, floor 4, the manager's wing, night. Compact single floor. | Steal (stub book) + optional read | **[new]** Peek at a shut door; one light switch pulls a guard | Small two-route floor | 1 post guard + 1 corridor patroller, 1 witness |
| 1 | Open Plan (c1-l1) | Harbour Street, floor 4, the open-plan wing, the night after. Empty floor, lights in odd states. | **No-trace: copy and put back** (proposed, [OQ-2]) | **[new]** Trace ledger: doors, lights and moved items are checked by the morning shift | Free roam with no clock; a "leave it as you found it" audit at the end | One cleaner who reports; your own traces |
| 2 | Dead Hours (c1-l2) | Harbour Street, server floor, night. Ring corridor around a lit hall, raised metal floor. | Steal (access log), out by a different exit | **[remix of P]** Wing-wide power circuit with a 25 s window, plus loud raised floor | Loop: in one way, out another (the landing night-locks) | 2 patrollers in tight rhythm, lit aisles, floor noise |
| 3 | Records Vault (c1-l3) | Harbour Street **basement**: record stacks, time-locked vault and a **loading dock yard**, before dawn ([OQ-3]) | Steal at a timed window | **[new]** Takedown, carry and hide bodies, under a **shift change** that swaps the patrols | Timed window: the vault time lock opens at a fixed time; leave in the departing van | 3 guards whose routes swap at the shift change; a supervisor's radio round |
| 4 | Stairwell (c2-l1) | Tidewell annex, **vertical**: a stair core and 3 thin floors, vents between them, evening | **Photograph** 40 slips in place ([OQ-4]) | **[new]** Floors, stair sound that carries up and down, vents | Multi-floor climb up, then down a different shaft (cargo lift) | Guards who change floors; sound travels through the stair |
| 5 | Dress Code (c2-l2) | Tidewell HR floor, **staff working late**, lit and busy | **Plant then collect**: file a fake request, collect the printout from a busy printer ([OQ-5]) | **[new]** Disguise as a social pass (lanyard) with access tiers, plus a staff member who knows every face | Hub office with access rings (public, staff, restricted) | Civilians who report, a captain who questions |
| 6 | Switchboard (c2-l3) | Tidewell switch floor and **open roof** at dawn: wind, rain gutters, drone pad | **Eavesdrop + impersonate**: tap lines, answer a check-in as the operator | **[new]** Phones: remote lures, check-in calls you answer yourself; **[new]** first machine eye (a drone on a fixed survey line) | Clock loop: a 2-minute check-in cycle; leave from the roof at dawn when the drone docks | Operator check-ins, a drone, wind that masks your steps and theirs |
| 7 | Camera Alley (c3-l1) | Cable gallery under the tower, **linear tunnel**, no daylight, automated carts | **Plant**: fix a relay tap on the camera trunk (it sets up c3-l2) | **[new]** Cameras with sweep rhythms and a tamper verb; **[new]** moving cover (carts on a track) | Linear gauntlet with side bays and one bypass loop | Cameras first, 2 maintenance guards, an unseen operator |
| 8 | Control Room (c3-l2) | Round control hall with shutters, **clockwork layout** (arcs) | **Steal data** at a console the operator sits at | **[new]** The building reconfigures: breaker states move shutters, patrols and cameras; **[remix of 7]** your relay shows the camera feeds | Hub with two layout states | Operator plus cameras, guards bound to the shutter state |
| 9 | Lockdown (c3-l3) | Coolant plant, **three wings**, steam, industrial noise | **Sabotage** 3 valves, then get out of a building that fights back | **[new]** A security clock with known steps; **[new]** steam that blinds both sides | Two-phase: a quiet sabotage, then a lockdown escape through the steam | Environment: shutters, steam, lights dying zone by zone; guards in masks |
| 10 | Guest List (c4-l1) | Gala venue **arrival**: street queue, grand foyer, terrace garden, evening, **crowd** | **Swap**: move Veyne's place card and take a guest outfit (sets up c4-l2 and c4-l3) | **[new]** Crowd blending: walk inside a moving group | Open public sandbox, with no restricted zone yet | Crowds that notice odd behaviour, door staff, a host who knows the list |
| 11 | Schedule (c4-l2) | Ballroom, bar, mezzanine gallery, **concentric rings** | **Tail and overhear** Veyne's 3 conversations | **[new]** A moving objective: stay within earshot and out of the bodyguards' notice | Moving-target tail with a recovery window | 2 bodyguards in formation, waiters, the security captain |
| 12 | Encore (c4-l3) | Backstage, wine cellar and service corridors during the encore and fireworks, **dark maze** | **Isolate a person, then put him back** before he is missed ([OQ-6]) | **[new]** A "missing" timer on a person; **[new]** lethal accident objects as a costed option | Two-phase: lure him down, then return him (or not) | Bodyguards hunting the missing VIP, run by the director |
| 13 | Perimeter (c5-l1) | Relay station yard, **outdoor open sandbox**, a storm at dusk | **Reach + plant**: fix a jammer on the drone mast and open a corridor to the cell block | **[remix of 6]** Drones become hunters with searchlights; **[new]** weather: rain masks sound, lightning flashes light | Open sandbox of guard knots | Hunting drones, guard knots, lightning exposure |
| 14 | Cell Block (c5-l2) | Station cell block, **rigid grid of cells**, harsh light, no cover | **Escape first**, then **rescue and escort** Fenn ([OQ-7]) | **[new]** You start captured with your kit stripped; **[new]** an escort with orders (follow, wait, hide) | Escape-first, then escort out | Cell guards on a strict count, a roll call, Fenn's slowness |
| 15 | Last Signal (c5-l3) | Broadcast tower, **outdoor vertical climb**, 4 decks, wind | **Broadcast**: hold a 60 s transmission, then choose one of 3 exits (endings) | **[new]** One hunter, the Office's own operative, who tracks by noise; **[remix of 4]** vertical, now exposed | Vertical climb, then a hold-out, then 3 exits = 3 endings | The hunter, plus reinforcement waves on the stairs |

### 1b. Cast, beat, director, moment, inspiration

| # | NPC cast and personality | Story beat | Director (LLM) use | One memorable moment | Inspired by (idea taken, nothing copied) |
|---|---|---|---|---|---|
| P | Kestle (still veteran in a doorway), Brannock (counts his steps), Noor (IT, headphones) | Interview contract; the stubs are all 4,800; Tern Works first seen | Debrief remark only (first story job) | Lights off: Kestle gets up from the side door he has sat in all night | Mark of the Ninja: light as a tool and a lure |
| 1 | Mags the cleaner (hums, loyal to the rota); Penhale (absent, tidy) | "Floor 4 again." The client wants a copy nobody can prove was made | Writes Penhale's morning note from the trace ledger ("my chair was turned, the meeting light was on") | The end card: Penhale's desk at 08:00, and every trace you left is circled in red | Thief (stealing without a trace); Hitman (the "leave nothing" rating) |
| 2 | Marrow (calm, slow), Pike (jumpy, fast); a pair in rhythm | Haskett swiped in at 02:14 while on leave | power_out: who goes to restore, who holds | Cutting the fuse: the hall goes dark and Marrow walks the long way round | Mark of the Ninja (light); Invisible Inc (night lock: the way in is not the way out) |
| 3 | A supervisor who radios a roll call every 60 s; a snacking rover; a van driver (civilian, on a timer) | The ledger: the biggest payer into Tern Works is our client | body_found → pair sweep and check containers; the shift handover chatter notices a missing man | 04:00: the time lock clunks open by itself while the supervisor is standing at it | Payday 2 (vault timers as pacing); Metal Gear Solid V (shift changes that move guards) |
| 4 | Ashby (straightens signs), Corwin (knows which lifts lie); one guard per floor | Slips stamped by code SVC-GF-07, never signed | guard_missing on floor 2 → the floor-3 guard comes down the stair | Lying in the vent between floors, hearing one guard above and one below | Gunpoint (a building as stacked floors to move between); Thief (listening before looking) |
| 5 | Dena Quill (remembers every face), Captain Rudd (one question too many), Bell (cleaner, notebook) | The roster's approver has no desk, no photo, no leave | disguise_suspected: who heard about the "new face" and passes it on (a rumour spreads by talk) | The printer in the middle of the floor prints your page, and a clerk walks over to it | Hitman (disguises as social access); Papers, Please (being checked, as seen from the other side) |
| 6 | Merrin (anxious, logs every call), Vane (counts the rings), Skiff (drone, blind on one side) | Every approval came down one line: a machine account | Voices the lounge on the check-in call; judges whether your answer sounds off (rules decide, the LLM words it) | You answer Merrin's check-in in his words, and the line goes quiet | Metal Gear Solid (radio check-ins that expose a missing guard); Thief II (eavesdropping) |
| 7 | Two tunnel technicians (bored, on a work order), an unseen camera operator | The machine is real and big | After a camera is tampered with, chooses which junction maintenance visits | Four cameras sweeping out of phase down one tunnel, crossed on their rhythm like a beat | Mark of the Ninja (readable gauntlet rooms); Metal Gear Solid (riding hidden cargo through checkpoints) |
| 8 | The operator (a voice on the PA, smug, bored), 4 guards tied to the shutters | The logs: it does not forecast cuts, it schedules them | The operator talks to the intruder over the PA, within fixed facts and the brakes | Flipping the shutter state behind a lured guard and locking him in a corridor | Dishonored 2 (a building that reconfigures with levers) |
| 9 | A plant chief with a clipboard, guards in masks, a junior who wants to leave | The order sheet: the next cut is the hospital district | Picks the order of the clock's step consequences from a pool, always shown ahead | Leaving with darkness following you zone by zone: your own blackout | Invisible Inc (an alarm that rises in known steps) |
| 10 | A host who knows the list, door staff, chatty guests in groups | Veyne is guest of honour; get close to him | Guests gossip about the "uninvited guest"; the director spreads it by group | Walking past the door guard inside a laughing group, not crouching | Assassin's Creed (blending into walking groups); Hitman (guest outfit) |
| 11 | Veyne (tired, polite), 2 bodyguards (one by the book, one bored), a bartender | Veyne: "I sign what they send me." The villain cracks | Writes Veyne's three conversations from fixed facts (seeded hints, validated) | Behind a pillar while Veyne says the one line that changes the chapter | Assassin's Creed II (tail-and-overhear), with a recovery window instead of instant fail |
| 12 | Veyne (cooperative once alone), bodyguards, a stage manager | Veyne signs under duress; the buyer account pays Tally's fee | Plans the bodyguards' search for the missing VIP | Veyne straightens his tie and walks back into the ballroom before you, alive | Dishonored (non-lethal alternatives for a target); Hitman (accidents as an option) |
| 13 | Guard knots (bickering pairs), a fence captain who ignores thrown items, drones | The relay station holds Fenn | Assigns the drone search sectors after a sighting | A lightning flash shows every guard in the yard for one frame | Shadow Tactics (open camps of guard knots); Metal Gear Solid V (weather changing sight) |
| 14 | Fenn (dry, analytical, slow from weeks inside), cell guards on a strict count | The Office tipped them off: you were expected | Fenn's reactions and asides; the station's response to the escape | The roll call reaches your empty cell while you crouch outside the door | The Escapists / Metal Gear Solid (starting stripped of your kit); Ico (escort with simple orders) |
| 15 | The Office's own operative (patient, silent, listens), reinforcement squads, Fenn on the radio | The Office owns Tern Works; Lantern chose an auditor on purpose | Runs the hunter's plan; picks Lantern's final line by the chosen exit and the run's file | The transmission holds for 60 s while the hunter climbs, and three exits light up | Alien: Isolation (one adaptive hunter); Deus Ex (the ending as a place you walk to) |

**Matrix check (what changes from one mission to the next):**
- Objective verb: steal, no-trace, steal+loop, timed steal, photograph, plant+collect, eavesdrop+impersonate, plant, steal data, sabotage, swap, tail, isolate and return, reach+plant, escape+escort, broadcast. Steal repeats only in P, c1-l2 and c1-l3, and each of those has a different structure and threat.
- Structure: there are 15 different structure labels.
- Space: compact floor, empty floor, ring, basement + yard, vertical interior, busy hub, roof, tunnel, round hall, three-wing plant, foyer + garden, ballroom rings, backstage maze, open yard, cell grid, outdoor tower.

### 1c. Map silhouettes and openings (both must differ)

| # | Silhouette | Opening (first 10 s) |
|---|---|---|
| P | Compact rectangle, rooms off one corridor | Dark pocket, a shut door with footsteps behind it |
| 1 | L-shaped open plan wrapped around a glass office | Lift lobby; the reception note names who holds the card |
| 2 | Ring around an L-shaped hall | Landing; the stair locks behind you with a clunk |
| 3 | Deep T: stacks underground, a dock yard on top | Inside the parked delivery van, doors ajar |
| 4 | Tall thin stack: 3 narrow floors around a stair core | Mid-landing, a guard's steps above you |
| 5 | Hub and spokes: open office, a ring of offices | Out of the staff lift among two clerks who ignore you |
| 6 | Floor plus an irregular roof with no walls | Up a cable riser; the phone rings as you arrive |
| 7 | Long line with side bays | Climbing down a ladder into the tunnel as a cart rolls past |
| 8 | Circle with spokes (arcs and shutters) | On a glass gantry that looks over the whole hall (a vista) |
| 9 | Trident: three wings off a spine | A valve room already hissing; the clock HUD shows step 0 |
| 10 | Symmetric foyer plus a garden terrace | In the street queue; nobody is hiding |
| 11 | Concentric rings: ballroom, bar ring, gallery | At the bar, in the outfit, Veyne arriving |
| 12 | Tangled backstage plus a cellar | A dark wing beside the stage; the encore count starts |
| 13 | Open yard inside an angled fence polygon | Lying in a drainage ditch; the first lightning flash |
| 14 | Rigid grid of cells around a guard ring | In a cell, with no gadgets |
| 15 | Four stacked outdoor decks | At the tower's foot with Fenn on the radio; the hunter's footsteps somewhere above |

---

## 2. Rules of uniqueness

### May repeat (the core verbs: the game's grammar)
- Move, crouch, sneak, run, peek, interact, throw, hide in a container, take down, carry, lockpick, rewind.
- The detection meter, light rules, hearing, guard memory, the escalation tiers.
- Lantern's briefing shape and "Count the exits" (the motif, protected by the story). The receipt line. The contract card.
- Keycards and locked doors as a **means**, never as a mission's main puzzle after the prologue.

### Must not repeat
1. **The same triple:** no two missions share objective verb + structure + main threat.
2. **The same signature:** a mechanic is introduced once. Each later use must change at least one axis (scale, owner, direction or stakes) and must say which in the matrix ("[remix of X]"). A light switch pulling a guard is the prologue's. Dead Hours remixes it as a wing-wide circuit with a timer. No third mission may have "lights out pulls a guard" as its main trick.
3. **The same silhouette:** no two maps share an outline type (section 1c). Two maps in a row may not both be "rooms off one corridor".
4. **The same opening:** no two missions open in the same kind of spot with the same first problem.
5. **The same cast dynamic:** the veteran-plus-rookie pair is used up (P, c1-l2). New guard groups need a new dynamic: a supervisor with a roll call, a pair who bicker, a crew on a work order, bodyguards in formation, a lone hunter.
6. **The same exit:** "walk to a stair" is used up after c1-l2. Later exits: a departing van, a cargo lift you call, a roof at dawn, a flood outfall, a car at the cellar, a cut in the fence, three ending exits.
7. **The same item:** after c1-l3 the objective is never "carry a paper out" again. Papers stay as intel and optionals.
8. **The same time and weather:** no more than 2 missions in a row at plain night indoors.

### Checklist every new mission concept must pass (mission director signs off)
- [ ] One-line hook a player would retell ("the one where you...").
- [ ] The objective verb differs from the previous 2 missions, and the verb + structure + threat triple is unique in the matrix.
- [ ] One signature mechanic, marked [new] or [remix of X] with the changed axis named.
- [ ] Silhouette and opening differ from every built map (section 1c).
- [ ] The cast dynamic is new, and each NPC has one personality line that changes how you play them.
- [ ] Golden path plus at least 2 alternates (quiet, clever, loud), per the level design method (DESIGN.md).
- [ ] One memorable moment that comes from the systems, not a cutscene.
- [ ] A story beat that moves the chapter (not wayfinding), and at least 2 notes that are story and route hint at once.
- [ ] A director use that differs from the last mission's.
- [ ] Inspiration named with the idea taken; no names, art or layouts from that game.
- [ ] Engine needs listed. Anything not built is in section 6, with this mission as its first user.
- [ ] The exit is not a repeat of the last two missions' exits.

---

## 3. Difficulty and teaching curve

Rule: each mission teaches **one** new thing safely, tests **one** earlier thing harder, and previews **at most one** later thing.

| # | Teaches (safe first meeting) | Tests hard (from earlier) | Preview |
|---|---|---|---|
| P | Move, crouch, interact, doors, keycard, peek, one light switch, cones | — | Witness civilian |
| 1 | Witnesses and reports; trace awareness (doors, lights, items); lockpick | Cones (the cleaner's star) | Light switches as states, not lures |
| 2 | Wing power circuit, throw (coins and cans), floor surfaces, loop escape | Peek, patrol rhythm reading (two guards in phase) | Night lock (exits change) |
| 3 | Takedown, carry and hide bodies, timed windows, shift change | Lights (dark stacks), throw, patrol reading with routes that change | Radio roll call (missing guard noticed) |
| 4 | Floors, vents, stair sound, photograph; sleep dart | Hearing (guards heard on other floors), takedown at height | — |
| 5 | Disguise (lanyard), access tiers, familiar faces, captain checks; taser | Witnesses (now many), the trace habit (a busy floor notices moved things) | Crowds (small groups only) |
| 6 | Phones, check-ins, impersonation, the first drone (fixed line), wind; smoke | Takedown and its cost (a missing guard is noticed by phone), disguise lost on the roof | Cameras (the drone's violet cone) |
| 7 | Cameras, sweeps, tamper, EMP, moving cover | Floors (ladders), throw versus overhead eyes (they ignore it) | — |
| 8 | Layout states (shutters), camera feeds, operator; door camera and noise maker | Cameras (feed versus blind seam), lures on guards bound to routes | Security clock (one step only) |
| 9 | Security clock with known steps, steam; radio jammer | Everything from ch3 under time; takedowns of masked guards | — |
| 10 | Crowd blending, group movement, social stations | Disguise (the host checks the list), witnesses at scale | Moving VIP (Veyne crosses the foyer) |
| 11 | A moving objective, earshot, formations; silenced pistol (costed) | Crowds, disguise inner rings, reading routines | — |
| 12 | The missing-person timer, accident objects, return-a-person; melee | Tail skills (move Veyne), director-run search, lethal versus non-lethal | — |
| 13 | Weather, hunting drones, guard knots; loud gun | Drones (now hunters), lures (knots need group lures) | — |
| 14 | Escape with no kit, escort orders | Peek, hide, takedown with bare hands (no gadgets), roll-call timing | Hunter (glimpsed) |
| 15 | The hunter, the hold-out, ending exits; full kit | Everything: vertical, drones, crowd of reinforcements, escort over the radio | — |

**Difficulty targets per chapter (bot soak on Normal, per the method's bands):**
- ch1: ghost 70-85%, normal 35-50%, reckless under 10%.
- ch2: 65-80, 30-45, under 8.
- ch3: 60-75, 25-40, under 5.
- ch4: 60-75, 25-40, under 5.
- ch5: 60-70, 25-35, under 3.

Each level's ghost win time is at least 1.2 times the previous level's in the same chapter. Breathers: c1-l1, c2-l1 (no witnesses) and c4-l1 (no restricted zone) sit lower on purpose.

**Where each mechanic is tested hard later:**
- Peek: c1-l2 → c5-l2 (no gadgets).
- Light: c1-l3 → c3-l3 (light dies zone by zone).
- Throw: c1-l3 → c5-l1 (knots need group pulls).
- Bodies: c2-l1 → c2-l3 (missed calls) → c5-l2 (roll call).
- Floors: c3-l1 → c5-l3.
- Disguise: c4-l1 → c4-l2.
- Drones: c3-l1 (overhead eyes ignore low cover) → c5-l1.
- Phones: c3-l2 (the operator) → c4-l3 (a forged message).
- Timed windows: c3-l3 → c5-l3.

---

## 4. Gaps and fixes in the 3 built and 4 written missions

### Built

**P Carbon Copy (harbour-4b)**: keep. It owns peek and the light switch.
- Gap: its cast (still veteran + moving guard) is the template the next two levels copy.
- Fix: none to P. Change the others.

**c1-l1 Open Plan**: biggest overlap.
- Gaps:
  - The same floor as P.
  - The same shape: keycard on a desk, a locked records door, a carried item, a stair exit.
  - It has no threat (critic L15, G13). The 3 dark-room switches are a weak preview of P's switch.
- Fixes:
  1. **Objective becomes no-trace [OQ-2]:** copy the drive at the manager's terminal, then return it to the records drawer. The chips stay optional.
  2. **New star "Left as found":** every door, light and moved item back in its start state, scored by a trace ledger. The 3 switches become part of the test: the records light was off, so leave it off.
  3. **The stake:** Mags' report (already planned) plus the end card "Penhale, 08:00", which lists every trace.
  4. Map cost: small. One copy terminal, a "put back" use on the drawer, a trace check over doors, lamps and pickups (guard memory already tracks these).

**c1-l2 Dead Hours**: mostly fine after round 2 (ring, loop escape, glass vantages, arcs).
- Gaps:
  - The light trick competes with P's.
  - Marrow (veteran) + Pike (rookie) clones Kestle + Brannock.
- Fixes:
  1. Name the signature as "the circuit and the loop". The fuse is remote and wing-wide with a visible 25 s window, and the way in is never the way out.
  2. Make the hall's raised floor metal (1.4 noise) and the ops room carpet. The floor itself becomes the second puzzle.
  3. Play Marrow and Pike as a **rhythm pair**: they cross at the log every 19/30 s, and their chatter exchange happens there. Then they are one unit to read, not "veteran + rookie" again. No map rebuild.

### Written (no map yet)

**c1-l3 Records Vault**:
- Gaps:
  - A 4th Harbour Street office floor.
  - A 4th carry-a-paper mission.
  - A 3rd senior + nervous guard set (Sable, Lowell).
  - It teaches "uniform", which clashes with the ruling "disguises from chapter 2" [OQ-1].
- Fixes:
  - Move it to the basement stacks and loading dock **before dawn** [OQ-3].
  - The vault opens on a **time lock at 04:00**. The security desk console can override it early (the mission study's M2 idea).
  - A **shift change at about 03:55 swaps the patrols**.
  - Leave in the **delivery van** before it pulls out at 04:10.
  - Bodies are the lesson: the supervisor's roll call notices a missing man.
  - Drop the uniform.

**c2-l1 Stairwell**:
- Gaps:
  - Type "reach" (same as c2-l2 and c2-l3).
  - "Reach the archive" is the same verb as every ch1 level.
  - Its stars (time + allOptional) copy c1-l1's.
- Fixes:
  - **Photograph the slips in place** [OQ-4]. If 40 slips go missing, the money moves; Lantern's line can say so.
  - Make it truly vertical: 3 thin floors, and sound carries in the stair core.
  - Leave by a cargo lift you have to call, which takes 8 s to arrive.
  - Stars: finish / no body found / photograph the vent plan route.

**c2-l2 Dress Code**:
- Gaps:
  - "Lanyards checked at every door" makes the lanyard a keycard with a new name.
  - The mission study's M3 "leaving drinks crowd" would spend chapter 4's crowd mechanic early [OQ-5].
- Fixes:
  - The lanyard is a social pass. It lets you walk staff zones without filling meters from afar. Quill and Rudd see through it up close.
  - Doors open by tailgating staff, not by the lanyard.
  - Objective: **plant then collect**. File a fake approval request at an HR terminal. The system auto-approves and prints the approver chain on the busiest printer, and you collect it.
  - No party; small groups only.

**c2-l3 Switchboard**: closest to unique already.
- Gaps:
  - "Read the log" is again a paper objective.
  - The drone comes before cameras, so the teaching order is inverted.
- Fixes:
  - The objective centres on **eavesdrop + impersonate**: tap 2 lines, then answer one check-in as Merrin, using his phrasing learned by listening.
  - Skiff flies a **fixed survey line**, readable like a camera, and docks at dawn. Hunting drones wait for c5-l1.
  - Dawn as a timer: the light rises and the roof gets brighter.

**Chapters 3-5 (planned)**:
- c3-l1/l2/l3 were all "sabotage". Now: plant, steal data, sabotage.
- c4-l2 and c4-l3 were both "target". Now: tail, then isolate and return.
- c5-l1 "teaches drones" (already met in c2-l3). Now: hunting drones + weather.
- c5-l3 "mixes everything". Now: one new thing (the hunter) and one new structure (hold-out + ending exits).

---

## 5. One-page concepts for the 13 unbuilt missions

Sizes: map tiles; S/M/L/XL is the level build effort after its engine needs land (S about half a day of the levels team, M 1 day, L 2 days, XL 3+ days). Engine needs are numbered as in section 6.

### c1-l3 Records Vault: "the lock opens at four"
- **Hook:** the vault is on a time lock. It opens at 04:00 by itself, and so does the shift change.
- **Layout:**
  - South: a loading dock yard, half outdoor under a canopy, with the delivery van parked (spawn inside it), crates and a gate.
  - Up a ramp: the basement. Three parallel record-stack aisles (tall shelves, great cover, dark), a security desk with the vault override console, the supervisor's cage office, a staff locker room (bodies hide here), the vault anteroom and the vault. A service lift shaft is blocked: set dressing.
  - Silhouette: a deep T.
- **Signature:** takedown, carry and hide **[new]**, under a mission clock with two scheduled events: the shift change at 03:55 (patrol routes swap and two guards chat at handover) and the time lock at 04:00. The van leaves at 04:10.
- **Guards and counters:**
  - Supervisor (by the book; radios a roll call every 60 s; a missing answer starts a search). Counter: take him last, or after a roll call.
  - Rover (snacker; stops at the vending machine). Counter: the vending machine is a lure; the dark aisle nook is a takedown spot.
  - Desk guard (afraid of the dark; leaves the desk when the stacks light trips). Counter: the stacks' breaker.
  - Van driver (civilian, smokes in the yard, reports).
- **Golden path:** wait in the van. At the shift change take down the rover in the aisle nook during the handover chatter, hide him in a locker. Be at the anteroom by 04:00 when the lock opens. Take the ledger while the supervisor walks his roll call. Back to the van before 04:10.
- **Alternate 1 (clever):** trip the stacks' breaker. The desk guard leaves, and you override the time lock early from the console. No takedowns needed.
- **Alternate 2 (loud):** take down the supervisor. His roll call goes unanswered, the alarm rises a tier, and you leave on foot through the yard gate with the van gone.
- **Memorable:** the lock clunks open on its own while the supervisor is standing at it, checking his watch.
- **Engine needs:** E1, E2, E3, E4, E5.
- **Size:** 36x26, 3 guards + 1 civilian, **M**.

### c2-l1 Stairwell: "listen up, listen down"
- **Hook:** a tall thin annex where every footstep in the stair core is heard on every floor.
- **Layout:** a central stair core (open well, metal treads). Floors 1-3 are narrow wings: a facilities office, the slip archive (floor 3) and a print room. Vents run between floors from boiler room to archive. The cargo lift shaft is on the far side. Silhouette: a tall thin stack.
- **Signature:** **[new]** floors and vertical sound. Steps on metal treads carry 2 floors. Guards change floors. Vents link floors quietly. **[new]** Photograph: a 3 s "photograph" use on documents takes nothing away.
- **Guards and counters:**
  - Ashby: ping-pongs floors 1-3 by the stairs and straightens signs. Counter: a crooked sign is a lure; he stops to fix it.
  - Corwin: posts on floor 2 and knows which lifts lie. Counter: the cargo lift's call bell pulls him.
  - A floor-3 night clerk (civilian).
- **Golden path:** vent from the boiler room to floor 2, wait for Ashby's step sounds to go up, take the stairs to 3, photograph the slips, vent down, call the cargo lift.
- **Alternate 1:** stair-only, using the sign lure. **Alternate 2 (loud):** dart Corwin, carry him into the lift, ride down with him.
- **Memorable:** in the vent between floors, one guard's steps above and one below, in stereo.
- **Engine needs:** E6, E7, E8, E9.
- **Size:** 3 floors of 20x14, 2 guards + 1 civilian, **M**.

### c2-l2 Dress Code: "the printer in the middle of the room"
- **Hook:** you make the tower print the evidence, and then you have to collect it from the busiest spot on the floor.
- **Layout:** lift lobby (public), badge desk (Quill), an open HR office with 6 clerks at desks (staff), a ring of glass managers' offices, HR records (restricted) with the terminal, a central print hub, a kitchen and the fire stair. Silhouette: hub and spokes.
- **Signature:** **[new]** disguise as a social pass. The lanyard lets you walk staff zones and slows distant fills. Close checks by people who know faces (Quill, Rudd) still blow it. Access tiers per zone.
- **Guards and counters:**
  - Rudd: walks a 90 s loop and stops anyone unfamiliar for a 3 s check. Counter: stand at a desk "working" (a social station), or be on the far side of the loop.
  - Corwin: posts at HR records. Counter: the kitchen kettle.
  - Quill: never leaves the badge desk; sees through the lanyard within 3 tiles. Counter: route around her.
  - Clerks: report odd behaviour.
- **Golden path:** take the spare lanyard from the badge drawer while Quill takes a call. Walk the office. File the request at the records terminal while Corwin fixes the kettle. Collect the printout before a clerk does. Staff lift.
- **Alternate 1:** no disguise, through the glass-office ring and the fire stair (alarmed door: a tier up, not a fail). **Alternate 2:** jam the print hub first, so the page waits in the tray while you collect it.
- **Memorable:** the printer prints your page, and a clerk gets up to look.
- **Engine needs:** E10, E11, E12, E13.
- **Size:** 34x24, 2 guards + 1 captain + 7 civilians, **L**.

### c2-l3 Switchboard: "answer it as Merrin"
- **Hook:** you knock out the operator, and then you have to be him when the phone rings.
- **Layout:** switch floor (cable corridor ring, 5 junction cupboards with tap points, Merrin's operator room, the switch room, a guard lounge) and an open roof (plant huts, gutters, the drone pad, a ladder down to a lower roof). Silhouette: a floor plus a walless, irregular roof.
- **Signature:**
  - **[new]** Phones. A tapped line lets you hear calls (intel) and ring other phones (remote lures).
  - Merrin's 2-minute check-in. If Merrin is down, you can answer as him by choosing the phrasing heard earlier (rules check it; the director voices the reply).
  - **[new]** Skiff on a fixed survey line; it docks at dawn.
- **Guards and counters:**
  - Vane: counts rings and comes if a call is missed. Counter: answer it.
  - Ashby: in the lounge. Counter: ring the lounge phone.
  - Merrin: anxious. Counter: his tea break at minute 4.
  - Skiff: overhead, ignores low cover. Counter: plant-hut shadows and its blind side.
- **Golden path:** tap junction 2, hear the switch-room code, ring the lounge to pull Ashby, enter the switch room, read the log, up to the roof as dawn comes, wait for Skiff to dock, roof pad.
- **Alternate 1:** knock Merrin out after a call and impersonate him on the next one. **Alternate 2:** the cable duct into the switch room, no code.
- **Memorable:** you answer in Merrin's words, and the lounge says "Right. Night, Merrin."
- **Engine needs:** E14, E15, E16, E17, E18.
- **Size:** 32x24 + a 28x20 roof, 2 guards + operator + drone, **L**.

### c3-l1 Camera Alley: "the tunnel has a beat"
- **Hook:** a long tunnel of cameras sweeping in rhythm, and automated carts are your moving cover.
- **Layout:** a 60-tile cable gallery running down under the tower in 4 sections divided by fire doors. Side bays (junction rooms, a tool store, a flooded sump). A cart track runs the length with 3 carts on a loop. The camera trunk junction is at the far end. Silhouette: a long line with bays.
- **Signature:** **[new]** cameras with readable sweeps (4 per section, out of phase). Tamper: turn a camera 30° to open a blind seam, at a cost (maintenance comes). EMP. **[new]** moving cover: crouch beside a cart and walk with it.
- **Guards and counters:**
  - 2 technicians on a work order (fix tampered cameras). Counter: they are slow and predictable; the director picks their target.
  - Cameras. Counter: rhythm, carts, the EMP.
- **Golden path:** ride carts through sections 1-2, cross section 3 on the sweep rhythm, EMP the section-4 pair, plant the relay at the trunk junction, back by the sump bypass.
- **Alternate 1:** the flooded sump loop (slow, loud water). **Alternate 2:** tamper every camera and race the technicians.
- **Memorable:** four sweeps crossed on the beat.
- **Engine needs:** E19, E20, E21, E22.
- **Size:** 64x18, 2 technicians + 12 cameras, **M**.

### c3-l2 Control Room: "the hall changes shape"
- **Hook:** three breakers rearrange the building. Pick the layout that lets you in.
- **Layout:** a round control hall (arcs) with a desk ring and a camera wall, 6 spoke corridors with shutters, a breaker room, a test bay with a dormant drone behind glass, service crawls behind the walls, the operator's console room. Silhouette: a circle with spokes.
- **Signature:** **[new]** two layout states. Breaker A swaps the open spokes and the guards' routes; B darkens the south half; C blinds the camera wall for 20 s. **[remix of c3-l1]** your relay from c3-l1 shows the camera feeds on a terminal.
- **Guards and counters:**
  - Operator: at the console; calls in camera spots. Counter: a printer jam, or C.
  - 2 route-bound patrollers. Counter: lock one in a spoke with A.
  - A console post. Counter: the crawl panel.
  - Cameras (6).
- **Golden path:** watch from the gantry vista, switch A, crawl to the console room, wait for the operator's coffee walk, copy the logs, leave by the spoke A opened.
- **Alternate 1:** blind the camera wall with C and walk the desk ring in the dark of B. **Alternate 2:** dart the operator (he is missed in 60 s; the PA goes quiet).
- **Memorable:** a guard locked in a spoke behind shutters, radioing for help.
- **Engine needs:** E23, E24, E25, E26.
- **Size:** 40x32, 4 guards + operator + 6 cameras, **L**.

### c3-l3 Lockdown: "your own blackout follows you out"
- **Hook:** sabotage three valves, then escape a plant that seals, steams and goes dark behind you.
- **Layout:** a spine corridor with 3 wings (west pumps, north heat exchangers, east control). Steam vents line the spine. A service flood culvert is the exit. Silhouette: a trident.
- **Signature:**
  - **[new]** A security clock with 5 steps, each shown before it happens. It rises every 60 s and on noise.
  - **[new]** Steam that blocks sight both ways.
  - Closing each valve kills one wing's lights. The escape runs through your own darkness.
- **Guards and counters:**
  - 6 masked guards (masks narrow their cones, so the side angles are safer).
  - Reinforcements from the lift at step 2.
  - A plant chief with a clipboard (civilian, raises steps).
  - Counters: steam timing, the radio jammer (silences one step's radio call), service tunnels.
- **Golden path:** west then north then east, each through its quiet tunnel, closing valves in clock gaps; then down the dark spine to the culvert.
- **Alternate 1:** the east control first; the shutter override makes step 4 harmless. **Alternate 2:** loud: steam-blast the spine and run.
- **Memorable:** wing lights dying behind you as you walk to the culvert, while the order sheet on the screen names the hospital district.
- **Engine needs:** E27, E28, E29.
- **Size:** 48x32, 6 + 2 guards + 1 civilian, **L**.

### c4-l1 Guest List: "walk in the front door"
- **Hook:** the first mission where you are meant to be seen.
- **Layout:** a street queue, the entrance with the host's lectern, a grand foyer (symmetric stairs), a cloakroom, a terrace garden (outdoor, hedges, lanterns), the seating-plan room and a staff corridor. Silhouette: a symmetric foyer plus a garden.
- **Signature:** **[new]** crowd blending. Walking inside a moving guest group (3+) hides you from distant eyes. Leaving the group or standing alone in a no-guest zone looks odd. Social stations (take a glass, a cloakroom ticket).
- **Guards and counters:**
  - The host (knows the list; stops ungrouped arrivals). Counter: arrive inside a group.
  - 2 door guards. Counter: the group.
  - A seating-room guard. Counter: the cloakroom bell lure.
  - Guests (gossip spreads through groups).
- **Golden path:** join a group from the queue, take a glass, cloakroom (guest outfit from an unclaimed ticket), the terrace, swap Veyne's place card to the terrace table during the toast.
- **Alternate 1:** the staff corridor in a waiter's jacket. **Alternate 2:** over the garden wall, then the seating room by its window.
- **Memorable:** walking past the door guard upright, laughing along inside a group.
- **Engine needs:** E30, E31, E32.
- **Size:** 44x36, 4 staff/guards + 20 guests, **L**.

### c4-l2 Schedule: "stay close enough to hear"
- **Hook:** a tail. The objective walks, and you have to hear three conversations without being seen by his bodyguards.
- **Layout:** the ballroom (centre), a bar ring, a mezzanine gallery overlooking both, a smoking balcony and a private study. Pillars and curtains make listening spots. Silhouette: concentric rings.
- **Signature:** **[new]** a moving objective. An earshot meter fills while you are within 4 tiles of Veyne's talk and out of the bodyguards' view. If you lose him, you get a 20 s recovery window to find him again (no instant fail). The silenced pistol is issued and costed.
- **Guards and counters:**
  - 2 bodyguards in formation at 2 and 5 tiles; the rear one checks behind every 15 s. Counter: pillars, the gallery above.
  - The security captain. Counter: groups.
  - The bartender (overhears too, and can be bribed by a task).
- **Golden path:** the bar (first talk) from behind the bar ring, the gallery above the balcony (second), the study's adjoining cloakroom (third).
- **Alternate 1:** bug the study in advance (place a phone off-hook: [remix of c2-l3]). **Alternate 2:** a waiter outfit to stand inside earshot.
- **Memorable:** "I sign what they send me", heard from behind a curtain.
- **Engine needs:** E33, E34, E35.
- **Size:** 40x36, 2 bodyguards + captain + 4 guards + 20 guests, **L**.

### c4-l3 Encore: "get him alone, then give him back"
- **Hook:** a reverse extraction. Lure Veyne away, hear him out, and get him back before he is missed.
- **Layout:** the stage wing, the rigging gallery, the wine cellar (two levels of racks), the kitchen and service corridors, a car bay at the cellar door. Fireworks over the terrace at the encore. Silhouette: a tangled backstage plus a cellar.
- **Signature:** **[new]** a missing-person timer. Once Veyne is off his routine for 90 s, the bodyguards search, run by the director. **[new]** Accident objects (the rigging, a cellar rack): lethal, costed, never required. A forged note from c4-l2's intel lures him to the cellar.
- **Guards and counters:**
  - Bodyguards. Counter: deliver the note when the rear one is checking behind.
  - Stage crew (civilians on cue).
  - Kitchen guard. Counter: the encore fireworks' noise covers steps.
- **Golden path:** plant the note, meet in the cellar, Veyne gives the account (the twist), walk him back by the kitchen while the fireworks pull everyone to the windows.
- **Alternate 1:** let him walk back alone and take the car bay out. **Alternate 2 (lethal):** the rigging accident; same fee, the receipt line knows.
- **Memorable:** Veyne straightening his tie and walking into the light first.
- **Engine needs:** E36, E37, E38.
- **Size:** 36x30 + a cellar 20x16, 2 bodyguards + 4 guards + crew, **L**.

### c5-l1 Perimeter: "lightning shows everyone"
- **Hook:** a storm over an open yard. Rain hides your steps, and every flash shows the whole yard, you included.
- **Layout:** a fence polygon (angled walls), 4 buildings (guard hut, vehicle shed, generator, drone mast hut), drainage ditches, floodlights, a fence breach to the cell block. Silhouette: an open yard.
- **Signature:** **[remix of c2-l3]** drones become hunters: searchlight cones, they chase a sighting, the director assigns sectors. **[new]** Weather: rain dampens hearing by 40%; lightning every 20-40 s (seeded, with thunder as a 1 s warning) lights everything for a moment. **[new]** Guard knots that need group lures.
- **Guards and counters:**
  - 4 knots of 2-3 that bicker. Counter: one lure per knot.
  - A fence captain who ignores thrown items. Counter: timing.
  - 2 hunting drones. Counter: the jammer at the mast, ditches, the shed roof.
- **Golden path:** ditches to the generator, cut the floods, reach the mast hut, plant the jammer (drones lose a sector), the fence breach.
- **Alternate 1:** the vehicle shed and roofs. **Alternate 2:** loud: the loud gun is issued; firing raises every knot.
- **Memorable:** a lightning frame with every guard frozen in white, and you, if you were standing.
- **Engine needs:** E39, E40, E41.
- **Size:** 64x48, 10 guards + 2 drones, **XL**.

### c5-l2 Cell Block: "you were expected"
- **Hook:** you start in a cell with no kit. The Office's tip-off is the reason.
- **Layout:** two rows of cells around a guard ring, an evidence locker (your kit), a roll-call yard, a medical room (Fenn) and a vehicle tunnel out. Silhouette: a rigid grid.
- **Signature:** **[new]** escape-first. The cell door is picked with a found nail. The roll call every 120 s counts cells, and an empty one raises a tier. Your kit sits in the evidence locker. **[new]** Escort: Fenn follows, waits or hides on command, and cannot run for more than 3 s.
- **Guards and counters:**
  - 2 cell guards on a strict count. Counter: put a "body" in your bunk (the blanket roll).
  - The locker clerk. Counter: the phone.
  - A ring patroller. Counter: Fenn can distract by asking for water (a scripted call).
- **Golden path:** pick the cell, blanket roll, evidence locker for the kit, the medical room, Fenn, the vehicle tunnel at the roll-call gap.
- **Alternate 1:** skip the kit and escort bare-handed. **Alternate 2:** a loud breakout; the hunter is glimpsed on the far gantry, a preview.
- **Memorable:** the roll call reaches your cell while you crouch outside its door.
- **Engine needs:** E42, E43.
- **Size:** 36x28, 4 guards + Fenn, **L**.

### c5-l3 Last Signal: "three exits"
- **Hook:** climb the tower, hold the broadcast for 60 s with one hunter on your trail, then pick the exit that is your ending.
- **Layout:** 4 outdoor decks around a lattice tower (stairs, ladders, a lift cage), the transmitter room at the top, Fenn on the radio. The three ending exits: the broadcast's own maintenance lift (expose everything), the Office's car at the gate (trade the key), the compliance board's boat at the relay jetty (hand it to Veyne's board). Silhouette: four stacked decks.
- **Signature:** **[new]** The hunter: the Office's own operative. Silent, patient, tracks by noise and the last-seen tile, never cheats sight, run by the director with brakes. **[new]** A 60 s hold-out while transmitting. **[new]** Ending exits.
- **Guards and counters:**
  - The hunter. Counter: silence, misdirection, peek.
  - Reinforcement squads on the stairs at 20 s and 40 s of the hold-out.
  - Drones (now known).
- **Golden path:** the ladders, not the lift; plant noise makers on deck 2; transmit; hide in the cable trough; pick an exit.
- **Alternate 1:** the lift cage (fast and loud). **Alternate 2:** a takedown of the hunter (possible, hard, Fenn talks you through it).
- **Memorable:** the transmission bar filling while the hunter's steps come up the ladder.
- **Engine needs:** E44, E45, E46.
- **Size:** 4 decks of 28x28, hunter + 8 reinforcements + 2 drones, **XL**.

---

## 6. Engine needs in build order

Already in the engine:
- Floors and portals (data).
- Alarm tiers and lockdown.
- Circuits and fuses.
- Codelocks.
- Cameras and drones as observer kinds, with operator confirm and drone wake.
- A disguise factor.
- Takedown, carry and hide.
- Guard memory.
- Radio check-ins (guard_missing).
- Director orders (restore, post, sweep, check, hold).

| Id | Need | First mission |
|---|---|---|
| E0 | `onObjective` hooks (guard post, lock exit, swap a route) | c1-l2 (open today) |
| T1 | Trace ledger + "put back" use + a "left as found" star | c1-l1 |
| E1 | Mission timeline: scheduled events at set times (open a door, swap routes, spawn or remove) | c1-l3 |
| E2 | Shift change: route sets swapped at a time, with a handover chatter pair | c1-l3 |
| E3 | Supervisor roll call (a radio check-in that names the missing) | c1-l3 |
| E4 | Time-window exit (a van that leaves at a time) | c1-l3 |
| E5 | Console that opens a door remotely (`triggerFrom`) | c1-l3 |
| E6 | Multi-floor play: floor switch in render, NPC paths across floors | c2-l1 |
| E7 | Cross-floor hearing (sound through stair cores and vents) | c2-l1 |
| E8 | Vents (crouch-only crawl portals) | c2-l1 |
| E9 | Photograph use (evidence taken, item stays) | c2-l1 |
| E10 | Zone access tiers + disguise per tier | c2-l2 |
| E11 | Familiar faces (an NPC who sees through a disguise up close) + captain check | c2-l2 |
| E12 | Social stations (stand and "work" to pass a check) | c2-l2 |
| E13 | Device chain: terminal → printer, the output is a pickup | c2-l2 |
| E14 | Phones: tap, listen (intel), ring (remote lure) | c2-l3 |
| E15 | Check-in impersonation (pick a phrase; rules check it) | c2-l3 |
| E16 | Drone fixed survey line + dock schedule | c2-l3 |
| E17 | Ambient noise zones (wind masks hearing) | c2-l3 |
| E18 | Time of day ramp (dawn light rises) | c2-l3 |
| E19 | Camera sweep patterns + tamper (turn) + EMP | c3-l1 |
| E20 | Moving cover (carts on a track route) | c3-l1 |
| E21 | Plant use (place an object that persists) | c3-l1 |
| E22 | Campaign flags between missions (c3-l1 relay → c3-l2 feeds; c4-l1 card → c4-l3) | c3-l1 |
| E23 | Route per circuit state + shutters | c3-l2 |
| E24 | Door trap reaction (a guard locked in waits, then radios) | c3-l2 |
| E25 | Camera feed view on a terminal | c3-l2 |
| E26 | Operator PA lines (director, braked) | c3-l2 |
| E27 | Security clock with data steps + a HUD "next step" | c3-l3 |
| E28 | Steam/fog volumes (sight blockers that come and go) | c3-l3 |
| E29 | Zone-by-zone power-down sequence | c3-l3 |
| E30 | Crowds: guest groups that walk, blending in a group | c4-l1 |
| E31 | Crowd gossip and reports by group | c4-l1 |
| E32 | Outfit from a pickup (cloakroom) per tier | c4-l1 |
| E33 | VIP routine with stops + bodyguard formation | c4-l2 |
| E34 | Earshot meter + lose/recover window | c4-l2 |
| E35 | Overheard intel lines (intel-tagged chatter adds to the card) | c4-l2 (also helps c2-l3) |
| E36 | Missing-person timer + VIP search | c4-l3 |
| E37 | Lure a VIP by a note (route override) and return | c4-l3 |
| E38 | Accident objects (lethal, costed) | c4-l3 |
| E39 | Weather: rain hearing dampening, lightning light pulse | c5-l1 |
| E40 | Hunting drones (searchlight, chase, sectors) | c5-l1 |
| E41 | Group lure (knots) | c5-l1 |
| E42 | Captured start: kit stripped, re-equip at a locker, roll call counts cells | c5-l2 |
| E43 | Escort AI (follow, wait, hide; stamina) | c5-l2 |
| E44 | Hunter NPC (tracks noise and last-seen, director-run) | c5-l3 |
| E45 | Hold-out objective (interact over 60 s with waves) | c5-l3 |
| E46 | Ending exits (exit id → ending) | c5-l3 |

Largest items: E6/E7 (floors), E30 (crowds), E33 (VIP formation), E43 (escort), E44 (hunter). Each is a chapter-sized system and should start a full chapter before its mission.

---

## 7. Owner questions (all 10 APPROVED by the owner, 2026-12-17)

1. **[OQ-1] Drop "uniform" from c1-l3?** It clashes with the ruling "disguises from chapter 2" (critic round 2), and it would spend c2-l2's signature early. *Recommend YES:* c1-l3 teaches only takedown, carry and hide.
2. **[OQ-2] Change c1-l1's objective to "copy the drive and put it back", with a "left as found" star?** It is built, and its story lines are written as "take". It is the same building and the same item shape as the prologue. The change is small: one terminal, one put-back use, a trace check. *Recommend YES:* it is the only cheap way to make it a different mission, and it gives the cleaner a real stake.
3. **[OQ-3] Move c1-l3 from "records wing" to the basement stacks and loading dock before dawn,** with the time lock, the shift change and the van exit? The location line in levels/c1-l3.json changes, and the dossier's "oddly specific about the dock" becomes the van. *Recommend YES.*
4. **[OQ-4] Extend `contract.type`** (now retrieve | reach | sabotage | target | rescue) with photograph, plant, eavesdrop, noTrace, swap, tail, extract, escort and broadcast, and retype c2-l1 to photograph, c2-l2 to plant and c2-l3 to eavesdrop? *Recommend YES:* three "reach" contracts in a row is the clearest repeat in the written campaign.
5. **[OQ-5] Keep c2-l2 a working office with small groups, not the mission study's leaving-drinks party?** A party spends chapter 4's crowd mechanic two chapters early. *Recommend YES (no party).*
6. **[OQ-6] c4-l3 becomes "get him alone, then put him back"** (a reverse extraction), and the lethal accident stays an option. CAMPAIGN.md says "moving target, lethal scoring". *Recommend YES:* it fits the twist (Veyne is under duress), keeps c4-l2 and c4-l3 apart, and saves escort for c5-l2.
7. **[OQ-7] c5-l2 starts with Tally captured and the kit stripped,** because the Office tipped off the station (Lantern's briefing omits it, and never lies). It brings the chapter 5 twist forward by one beat. *Recommend YES.* It is the only escape-first mission, and it makes the betrayal felt in play, not only read.
8. **[OQ-8] Fix CAMPAIGN.md's teaching table:** c5-l1 "teaches drones" becomes "hunting drones + weather" (drones are met in c2-l3), and c2-l3's Skiff flies a fixed, readable line until cameras are taught in c3-l1? *Recommend YES* (wording only, plus a note for the c2-l3 build).
9. **[OQ-9] Swap c2-l1's star set** (time + allOptional is c1-l1's) for "no body found" + "photograph the vent route"? *Recommend YES* (cosmetic; managers can settle it).
10. **[OQ-10] Build order:** the biggest engine items (floors E6/E7, crowds E30, VIP E33, escort E43, hunter E44) need a lead time of one chapter. Should the tech lead start E6/E7 (floors) during the c1-l3 build? *Recommend YES:* c2-l1 cannot be built without them.

Not in conflict, decided by the mission director: the silhouettes, openings and exits in section 1c; the cast dynamics; the chapter difficulty bands in section 3.

---

## 8. Flow references and beat sheets (owner, 2026-12-17: "take inspiration from games with a similar flow")

For each mission: 1–3 comparable missions from other games, their beat-by-beat flow and why the pacing works, and what we take. **We take beats and pacing only**, never names, art, layouts or assets. Then our own beat sheet:
- minutes are rough, for a careful first clear on Normal;
- **Peak** marks where the tension tops out;
- **Safe** marks the rooms where the player can stop and plan.

Pacing rule for every mission: tense and safe spaces alternate. The first tense space comes within 60 s. The peak sits at about 70–80% of the run. The last 15% is an exit leg with one fresh complication and one known safe spot.

### P Carbon Copy (about 4 min)
**Flow references**
- *Hitman (2016), the opening training contracts (a mock target in a staged facility).*
  - Flow: a guided arrival; a short scout of one guarded space; one clear choice of approach; reach the target room; a short exit.
  - Why it works: one problem at a time, and the second approach is visible but optional, so a replay feels earned.
- *Mark of the Ninja, the first light-and-shadow levels.*
  - Flow: a dark start; one light you can kill; one guard who reacts to it.
  - Why it works: the player learns a tool by watching its effect once.
- **We take:** a two-approach floor whose second approach (the switch) is visible from the start, and "watch a tool work once" as the first lesson.

| Beat | Min | What happens |
|---|---|---|
| Arrival | 0–0.5 | Dark pocket. **Safe:** the spawn pocket. Footsteps behind a shut door. |
| Scout | 0.5–1 | Peek the door. Read Kestle in his doorway. |
| First test | 1–2 | The keycard from the dark lane. |
| Escalation | 2–3 | The corridor past Brannock, or lights off. **Peak:** Kestle gets up. |
| Complication | 3–3.5 | Book read: the stub is blank. The office is dark. **Safe:** the manager's office. |
| Exit | 3.5–4 | Hall to the fire stair under Brannock's turn. |

### c1-l1 Open Plan (about 5 min)
**Flow references**
- *Thief: The Dark Project, the first manor break-in on a high difficulty.*
  - Flow: a quiet entry; free exploration of a house; find the prize; leave. The higher difficulty adds "harm no one" and "take everything worth taking".
  - Why it works: with no clock, the player sets the pace, and the extra rules make care the challenge.
- *Hitman, the top rating for leaving no evidence.*
  - Flow: the level is the same, but the score cares what you leave behind.
  - Why it works: the run ends with a review that makes the player replay in their head.
- **We take:** a calm sandbox with no guards, where the challenge is to leave it as you found it, and an end card that reviews your traces.

| Beat | Min | What happens |
|---|---|---|
| Arrival | 0–0.5 | Lift lobby; the guard memo explains the empty floor. **Safe:** the lobby. |
| Scout | 0.5–1.5 | Read Mags' loop; the reception note names the card. |
| First test | 1.5–2.5 | Keycard by the printer while Mags hoovers nearby. |
| Escalation | 2.5–3.5 | Copy the drive at the terminal; the copy takes time while Mags' loop comes round. **Peak.** |
| Complication | 3.5–4.5 | Put the drive back, then the lights and doors as found (chips optional). |
| Exit | 4.5–5 | Either stair. End card: Penhale, 08:00, your traces circled. |

### c1-l2 Dead Hours (about 5 min)
**Flow references**
- *Invisible, Inc., a single facility floor.*
  - Flow: arrive at the elevator; peek to scout; find the vault; the alarm ticks up; the way back is worse than the way in.
  - Why it works: every action has a visible cost, and the exit leg is the real test.
- *Mark of the Ninja, a power-cut set piece.*
  - Flow: you kill the power and a guard goes to fix it; a short window opens.
  - Why it works: the window is visible and you made it yourself.
- **We take:** "the way in is not the way out", and a self-made, visible timed window.

| Beat | Min | What happens |
|---|---|---|
| Arrival | 0–0.5 | The landing locks behind you. **Safe:** the landing. |
| Scout | 0.5–1.5 | Glass panes and peeks: the two rhythms crossing at the log. |
| First test | 1.5–2.5 | Into the ring past Pike's pause. **Safe:** the UPS and tape rooms. |
| Escalation | 2.5–3.5 | Fuse cut or rack gap: 25 s of dark across the metal floor. **Peak.** |
| Complication | 3.5–4.2 | Log taken; Marrow posts by row A. |
| Exit | 4.2–5 | Through the ops room or round the east ring to the service stairs. |

### c1-l3 Records Vault (about 7 min)
**Flow references**
- *Payday 2, a bank heist played in stealth.*
  - Flow: scout the bank; deal with guards one by one, and every downed guard's radio must be answered, with only a few chances; a timer on the vault; bag the take; reach the van.
  - Why it works: each takedown has a hidden price, the timer forces you to commit, and the van is a clear finish line.
- *Metal Gear Solid V, an outpost at shift change.*
  - Flow: guards change posts at set times, and the gaps open and close.
  - Why it works: the world has a schedule you can learn and exploit.
- **We take:** takedowns that cost something later (the roll call), a lock timer you plan around, a shift change, and a departing vehicle as the exit. We take no loot bags, no drills and no masks.

| Beat | Min | What happens |
|---|---|---|
| Arrival | 0–1 | In the parked van; watch the yard. **Safe:** the van. |
| Scout | 1–2 | Up the ramp; dark stacks; read Sable's roll call and Teague at the vending machine. **Safe:** the stack aisles. |
| First test | 2–3.5 | The shift change at 03:55: a takedown during the handover chatter, then hide him in a locker. |
| Escalation | 3.5–5 | Reach the anteroom for 04:00. The roll call comes round. **Peak:** the lock opens with Sable at it. |
| Complication | 5–6 | Ledger and memo; a missed roll-call answer, if you downed someone, starts a search. |
| Exit | 6–7 | Back to the van before 04:10; the driver finishes his smoke. |

### c2-l1 Stairwell (about 6 min)
**Flow references**
- *Splinter Cell (2002), the government headquarters infiltration.*
  - Flow: an office building where you may not hurt anyone; move floor by floor, through vents and quiet corridors; reach the data; get out without a trace.
  - Why it works: the restriction turns every floor into a puzzle, and vertical moves reset the tension.
- *Gunpoint, any of its stacked-floor buildings.*
  - Flow: see the building as a cross-section; plan a route up through floors and shafts; execute.
  - Why it works: planning is visible, and the vertical route is the clever one.
- **We take:** floor-by-floor tension resets, the vent as the clever line, and the photograph as the leave-no-trace twist.

| Beat | Min | What happens |
|---|---|---|
| Arrival | 0–0.5 | Mid-landing; Ashby's steps above. |
| Scout | 0.5–1.5 | Listen: steps on metal treads tell you which floor he is on. **Safe:** the boiler room. |
| First test | 1.5–2.5 | Vent to floor 2 past Corwin's post; the crooked sign lure. |
| Escalation | 2.5–4 | Floor 3: photograph the slips (3 s each, 2 stacks) while Ashby climbs. **Peak.** |
| Complication | 4–5 | The clerk heads to the archive. Down the vent or the stair? **Safe:** the vent between floors. |
| Exit | 5–6 | Call the cargo lift; 8 s of waiting at the bell. |

### c2-l2 Dress Code (about 8 min)
**Flow references**
- *Hitman (2016), the hospital-resort mission.*
  - Flow: arrive as a guest; learn which areas each outfit opens; some staff recognise a wrong face; find a way into the restricted wing; the climax happens in a staff-only room; leave.
  - Why it works: access is layered, so each new layer is a small victory, and people who know faces keep the disguise honest.
- *Deus Ex: Human Revolution, the corporate headquarters hub.*
  - Flow: a busy office where you are allowed to walk; restricted rooms off it; the reward is a terminal you read.
  - Why it works: being allowed to walk the floor makes the restricted rooms tense by contrast.
- **We take:** access rings, faces that see through the pass, and an objective that pulls you back into the public space (the print hub).

| Beat | Min | What happens |
|---|---|---|
| Arrival | 0–0.5 | Out of the staff lift beside two clerks. **Safe:** the lift lobby. |
| Scout | 0.5–2 | Read Rudd's loop and Quill's desk; find the spare lanyard. |
| First test | 2–3.5 | Lanyard on; walk the office; a social station at a desk when Rudd checks. |
| Escalation | 3.5–5 | The records terminal past Corwin (kettle lure): file the request. **Safe:** the HR records room once Corwin is pulled. |
| Complication | 5–6.5 | The page prints in the hub and a clerk gets up. **Peak.** |
| Exit | 6.5–8 | Back to the staff lift past Quill's sightline (or by the fire stair, a tier up). |

### c2-l3 Switchboard (about 8 min)
**Flow references**
- *Thief II: The Metal Age, the eavesdropping mission.*
  - Flow: get into a big house; listen to conversations to learn where the prize is; act on what you heard; leave.
  - Why it works: information is the key, so listening becomes the main verb.
- *Metal Gear Solid V, outposts that radio in.*
  - Flow: a downed guard misses his radio check and the base goes looking.
  - Why it works: silencing someone creates a delayed problem you can see coming.
- **We take:** listening as the objective, a check-in clock, and the reversal that you answer the call yourself.

| Beat | Min | What happens |
|---|---|---|
| Arrival | 0–0.5 | Up the cable riser; a phone rings as you arrive. **Safe:** the riser. |
| Scout | 0.5–2 | The cable ring; find a junction cupboard; first check-in heard. **Safe:** the junction cupboards. |
| First test | 2–3.5 | Tap the line; ring the lounge to pull Ashby. |
| Escalation | 3.5–5.5 | Hear an approval call to the end (stay put for 40 s) while Vane counts rings. |
| Complication | 5.5–6.5 | Merrin's check-in: answer as him if he is down. **Peak.** |
| Exit | 6.5–8 | The roof at dawn, wind; wait for Skiff to dock; the pad. |

### c3-l1 Camera Alley (about 8 min)
**Flow references**
- *Metal Gear Solid (1998), the camera-lined corridors of the weapons facility.*
  - Flow: a corridor watched by cameras; learn the sweep; slip through; the next corridor adds one twist.
  - Why it works: the same threat stacks one twist per room.
- *Mark of the Ninja, its gauntlet rooms.*
  - Flow: readable rhythm puzzles, each room a short self-contained test.
  - Why it works: short loops of "observe, try, succeed" keep momentum in a linear space.
- **We take:** a linear run of short rhythm rooms, one new twist per section, with moving cover as the twist.

| Beat | Min | What happens |
|---|---|---|
| Arrival | 0–0.5 | Down the ladder as a cart rolls past. **Safe:** the ladder bay. |
| Scout | 0.5–1.5 | Section 1: two cameras, learn the sweep. |
| First test | 1.5–3 | Section 2: ride a cart past three cameras. **Safe:** the tool store. |
| Escalation | 3–5 | Section 3: four sweeps out of phase, crossed on the beat. **Peak.** |
| Complication | 5–6.5 | Section 4: plant the relay; a technician arrives for a tampered camera. |
| Exit | 6.5–8 | Back by the sump bypass, slow and loud water. |

### c3-l2 Control Room (about 10 min)
**Flow references**
- *Dishonored 2, the mechanical mansion.*
  - Flow: arrive with a vista over the house; the owner's voice taunts you; levers reshape rooms; a route behind the walls; an elite guard you can study; the target room; leave.
  - Why it works: the building is the puzzle and the enemy's voice gives it a personality.
- **We take:**
  - the vista first;
  - a voice on the PA;
  - two layout states;
  - a behind-walls route;
  - studying a dormant threat behind glass.

| Beat | Min | What happens |
|---|---|---|
| Arrival | 0–1 | The glass gantry over the whole hall. **Safe:** the gantry. |
| Scout | 1–2.5 | Breaker room; the chalkboard shows the two states; the test-bay drone behind glass. |
| First test | 2.5–4 | Switch A; a patrol re-routes; into a crawl. **Safe:** the service crawls. |
| Escalation | 4–6.5 | Console room: wait for the operator's coffee walk; copy the logs as the PA voice talks. **Peak.** |
| Complication | 6.5–8 | Leaving forces the state back: your way in closes. |
| Exit | 8–10 | The opened spoke, or a guard locked behind shutters, to the freight lift. |

### c3-l3 Lockdown (about 10 min)
**Flow references**
- *Invisible, Inc., the final floors.*
  - Flow: the alarm climbs in steps you can see coming; each step adds guards or cameras; you choose how greedy to be; the exit is always marked.
  - Why it works: pressure grows predictably, so failure feels fair.
- *Mark of the Ninja, its escape sequences.*
  - Flow: after the objective, the level changes around you on the way out.
  - Why it works: the exit becomes a new level made from the old one.
- **We take:** a stepped clock shown ahead of time, and an escape through a building you changed (lights die behind you).

| Beat | Min | What happens |
|---|---|---|
| Arrival | 0–0.5 | A hissing valve room; the clock reads step 0. |
| Scout | 0.5–2 | The spine; read the steam timing. **Safe:** the service tunnels. |
| First test | 2–4 | West valve: the wing goes dark. Step 1 (cameras). |
| Escalation | 4–6.5 | North valve; step 2 reinforcements from the lift. **Safe:** the north tunnel. |
| Complication | 6.5–8 | East valve; the order sheet names the hospital district; step 3. **Peak.** |
| Exit | 8–10 | Down the dark spine through the steam to the culvert while shutters seal. |

### c4-l1 Guest List (about 9 min)
**Flow references**
- *Hitman (2016), the fashion-show mission.*
  - Flow: arrive with the crowd at the front; public areas first; learn the venue from the safety of the crowd; find a way into staff zones; the targets are on view in public.
  - Why it works: the first minutes are low-threat sightseeing that teaches the map.
- *Assassin's Creed II, blending.*
  - Flow: walk inside a moving group to pass guards.
  - Why it works: hiding in plain sight flips the genre's crouch-in-the-dark habit.
- **We take:** a low-threat public opening, learning the venue from inside the crowd, and blending as the verb. No targets are hit here.

| Beat | Min | What happens |
|---|---|---|
| Arrival | 0–1 | The street queue; join a group. **Safe:** inside any guest group. |
| Scout | 1–3 | The foyer as sightseeing; the host's lectern; Veyne arrives and is seen. |
| First test | 3–4.5 | The cloakroom: a guest outfit from an unclaimed ticket. |
| Escalation | 4.5–6.5 | The terrace and the seating room past its guard (cloakroom bell). |
| Complication | 6.5–8 | Swap the place card during the toast while the host recounts. **Peak.** |
| Exit | 8–9 | Back into a group; the next mission starts in the ballroom. |

### c4-l2 Schedule (about 10 min)
**Flow references**
- *Dishonored, the masked party mission.*
  - Flow: a party where you belong; overhear guests to work out which of three people is the target; get the target alone; leave.
  - Why it works: the social space turns listening into deduction.
- *Assassin's Creed II, the tail-and-eavesdrop missions.*
  - Flow: follow a pair and stay within earshot without being seen.
  - Why it works: a moving objective makes the map flow. Its fault, instant failure, is the lesson: we add a recovery window.
- **We take:** overhearing as progress, and a tail with a recovery window instead of instant failure.

| Beat | Min | What happens |
|---|---|---|
| Arrival | 0–1 | At the bar in the outfit; Veyne enters with two bodyguards. |
| Scout | 1–2.5 | Watch the formation; the rear man checks behind every 15 s. **Safe:** the gallery above. |
| First test | 2.5–4 | Talk 1 at the bar, from behind the bar ring. |
| Escalation | 4–6.5 | Talk 2 on the balcony from the gallery; the captain crosses. |
| Complication | 6.5–8.5 | Talk 3 in the study: "I sign what they send me." **Peak.** |
| Exit | 8.5–10 | Slip into the crowd; the forged note is ready for the encore. |

### c4-l3 Encore (about 10 min)
**Flow references**
- *Dishonored, the masked party's non-lethal option.*
  - Flow: get the target alone through a private meeting, then hand her off rather than kill her.
  - Why it works: the non-lethal path is a story, not just a missing kill.
- *Hitman (2016), the coastal-town mission's lure opportunities.*
  - Flow: a planted message draws the target to a private place; an accident is possible there.
  - Why it works: the player sets the stage, and the target walks into it.
- **We take:** a forged lure to a private place, a costed accident option, and a new final beat: return the person before he is missed.

| Beat | Min | What happens |
|---|---|---|
| Arrival | 0–1 | The dark stage wing; the encore count starts. **Safe:** the rigging gallery. |
| Scout | 1–2.5 | The cellar routes; the kitchen guard; the stage crew's cues. |
| First test | 2.5–4 | Deliver the note while the rear bodyguard checks behind. |
| Escalation | 4–6 | The meeting in the cellar; Veyne's twist; the missing timer runs. **Safe:** the cellar's lower racks. |
| Complication | 6–8.5 | Walk him back as the fireworks pull everyone to the windows; the bodyguards' search sweeps. **Peak.** |
| Exit | 8.5–10 | He walks into the light; you leave by the car bay. |

### c5-l1 Perimeter (about 12 min)
**Flow references**
- *Shadow Tactics: Blades of the Shogun, its open camp levels.*
  - Flow: scout from a high point; pick apart knots of guards who cover each other; each knot needs its own trick; reach the inner building.
  - Why it works: an open space is broken into readable sub-puzzles.
- *Metal Gear Solid V, outposts in bad weather.*
  - Flow: weather changes sight and sound; storms are windows to move.
  - Why it works: the world's state shifts the odds, and the player times moves to it.
- **We take:** knots as sub-puzzles, weather as a timing tool, and a lightning flash as a fair, telegraphed risk.

| Beat | Min | What happens |
|---|---|---|
| Arrival | 0–1 | The drainage ditch; the first flash shows the yard. **Safe:** the ditches. |
| Scout | 1–3 | Read the knots and the two drone loops from the ditch. |
| First test | 3–5 | Split knot 1 with a group lure; reach the generator. **Safe:** inside the generator house. |
| Escalation | 5–8 | Floods cut; the drones hunt the dark; cross to the mast hut. **Peak.** |
| Complication | 8–10 | Plant the jammer; a drone sector drops, and the fence captain changes route. |
| Exit | 10–12 | To the fence breach between flashes. |

### c5-l2 Cell Block (about 12 min)
**Flow references**
- *Dishonored, the opening prison escape.*
  - Flow: start in a cell with nothing; get a key; recover your gear from a guard room; slip out through the sewers.
  - Why it works: losing everything makes the basics feel fresh, and getting your kit back is a reward.
- *Metal Gear Solid (1998), the captured cell sequence.*
  - Flow: imprisoned mid-mission, escape by a trick; the betrayal is felt in play.
  - Why it works: a story twist told by a change in the player's situation.
- *Ico, escort with simple orders.*
  - Flow: lead a slower companion by calling her and leaving her in safe places.
  - Why it works: the companion is vulnerable but never stupid.
- **We take:** a stripped start, recovering the kit, a betrayal felt in play, and an escort run on simple orders.

| Beat | Min | What happens |
|---|---|---|
| Arrival | 0–1 | In the cell; the nail; the roll call is due in 120 s. |
| Scout | 1–2.5 | Pick the lock; a blanket roll in the bunk; peek the ring. |
| First test | 2.5–4.5 | Bare-handed to the evidence locker. **Safe:** the locker room once cleared. |
| Escalation | 4.5–7 | The medical room: Fenn. The first escort orders. **Safe:** the medical room. |
| Complication | 7–10 | The roll call finds your cell (if not covered); Fenn must wait while you clear the ring. **Peak.** |
| Exit | 10–12 | The vehicle tunnel at the roll-call gap; the hunter glimpsed on a gantry. |

### c5-l3 Last Signal (about 15 min)
**Flow references**
- *Alien: Isolation, its hold-out sequences.*
  - Flow: an objective that takes time while one adaptive hunter searches for you by sound; hide, misdirect, move between hiding spots.
  - Why it works: one enemy you cannot simply beat makes every noise matter.
- *Deus Ex: Human Revolution, the final facility.*
  - Flow: fight to the top, then choose the ending by walking to one of several terminals.
  - Why it works: the choice is a place you physically go.
- **We take:** a timed hold-out with one hunter who tracks by noise, and endings as exits you walk to.

| Beat | Min | What happens |
|---|---|---|
| Arrival | 0–1 | The tower's foot; Fenn on the radio; steps somewhere above. |
| Scout | 1–3 | Decks 1–2 by ladder; set noise makers. **Safe:** the cable troughs. |
| First test | 3–6 | Deck 3 past drones; the hunter's first pass. |
| Escalation | 6–10 | Transmitter room: start the broadcast. 60 s hold-out; waves at 20 s and 40 s. **Peak.** |
| Complication | 10–12 | The broadcast ends and the hunter is between you and the stairs. |
| Exit | 12–15 | Three exits light up. Walk to one: that is the ending. |
