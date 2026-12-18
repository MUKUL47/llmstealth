# Ghost Ledger: campaign bible (mission director, 2026-12-17)

Owner rule: every mission is unique. It has its own hook, setting, signature mechanic, structure, cast and story beat. No mission is a copy of an earlier one. The mission director owns this file. Every new mission concept is checked against the matrix (section 1) and the checklist (section 2) before the levels team builds it.

Sources read: DESIGN.md (through "Mission director" 2026-12-17), content/story (WORLD, CAMPAIGN, campaign.json, levels, harbour-4 mission, characters, chatter), team/critique/round2-levels/gameplay/story, team/design/mission-study/MISSIONS.md, the built maps harbour-4b, c1-l1 and c1-l2 with their sidecars, and the engine packages (to see which systems exist).

Status: owner approved all 10 recommendations (2026-12-17). Applied in content/story for c1-l3 and c2-l1..l3. Map work is in team/inbox/levels.md (after critic round 3), engine needs in team/inbox/tech.md. Flow references and beat sheets for every mission are in section 8.

Round 3 (2026-12-17), owner approved, applied here. Sources: the levels critic (team/critique/round3-levels.md, Q3, Q6, Q7, Q8, Q9) and the story critic (team/critique/round3-story.md, Q5, Q6, Q7, W3-7, W3-8).
- **Play order:** Prologue → Open Plan → Dead Hours → Records Vault.
- **Teaching:** one new system per mission, each reused at least twice later (section 3). The stun tools are merged, and so are the masks.
- **Clock:** one facility clock replaces six bespoke clocks (section 6, E1).
- **Checkpoints** at Safe rooms in missions over 6 minutes (sections 3c, 5, 8).
- **Chapter 5:** a revisit of Harbour Street, c5-l3 "Day Rate", in the plan only, with no build before chapter 4. Last Signal moves to c5-l4. Chapter 5 now has 4 missions, so the campaign has 17.
- **Story threads** (section 1d):
  - a beat for every mission, including the chapter 3, 4 and 5 openers;
  - a consequence in chapter 2 for chapter 1's twist;
  - one "uncounted" person per receipt;
  - the other Office operative, seeded from Open Plan and paid off as Last Signal's hunter.
- **Money:** amounts and routes belong to `content/story/LEDGER.md` (the true money trail, written by the story fixer). This bible names no amounts beyond the 4,800 stub, and where it disagrees, LEDGER.md wins.

Marks used below:
- **[OQ-n]**: owner question, with my recommendation (section 7).
- **[remix of X]**: a mechanic that came before, given a new twist here.
- **[new]**: a mechanic the player meets for the first time here.

---

## 0. What is wrong today, in one paragraph

The first four missions (prologue, c1-l1, c1-l2, c1-l3) all take place in the same Harbour Street office at night. In each one you carry a paper or data item out of a room and walk to a stair. Three of them pair a veteran guard with a nervous one. Chapter 2 as written has three "reach" contracts in a row: read a paper in the tower, then leave by a lift or the roof. The chapters 3 to 5 plan stacks two Veyne "target" missions back to back, and it makes the finale a greatest-hits level. Seven of the first eight objectives are "fetch a document". The fixes are below. Most change the objective verb, the structure or the space, not the story's beats.

---

## 1. Uniqueness matrix (17 missions)

Rows are in play order. **[new]** marks the mission's one new system (section 3); **[remix of X]** marks a system met before, with its twist.

### 1a. Space, objective, mechanic, structure, threat

| # | Mission | Setting and space type | Objective type | Signature mechanic | Structure | Main threat |
|---|---|---|---|---|---|---|
| P | Carbon Copy (harbour-4b) | Harbour Street, floor 4, the manager's wing, night. Compact single floor. | Steal (stub book) + optional read | Tutorial: peek at a shut door; one light switch pulls a guard | Small two-route floor | 1 post guard on a leash + 1 corridor patroller, 1 witness |
| 1 | Open Plan (c1-l1) | Harbour Street, floor 4, the open-plan wing, the night after. Empty floor, lights in odd states. | **No-trace: copy and put back** ([OQ-2]) | **[new]** Traces and witnesses: doors, lights and moved items are checked by the morning shift, and Mags reports what she sees | Free roam with no clock; a "leave it as you found it" audit at the end | One cleaner who reports and crosses your path; your own traces |
| 2 | Dead Hours (c1-l2) | Harbour Street, server floor, night. Ring corridor around a lit hall, raised metal floor. | Steal (access log), out by a different exit | **[new]** Power circuit and the fixer window: cut the wing, watch the fixer walk [remix of P: wing-wide, with a fixer] | Loop: in one way, out another (the landing and the ops-room north door night-lock) | 2 patrollers in tight rhythm, lit aisles, floor noise; Pike stands the exit after the log |
| 3 | Records Vault (c1-l3) | Harbour Street **basement**: record stacks, time-locked vault and a **loading dock yard**, before dawn ([OQ-3]) | Steal at a timed window | **[new]** Facility clock, first setup: shift change, roll call, time lock, van. Takedowns now cost something | Timed window: the vault time lock opens at a fixed time; leave in the departing van | 3 guards whose routes swap at the shift change; a supervisor's radio roll call |
| 4 | Stairwell (c2-l1) | Tidewell annex, **vertical**: a stair core and 3 thin floors, vents between them, evening | **Photograph** 40 slips in place ([OQ-4]) | **[new]** Floors: stair sound carries up and down, vents link floors | Multi-floor climb up, then down a different shaft (cargo lift) | Guards who change floors; sound travels through the stair |
| 5 | Dress Code (c2-l2) | Tidewell HR floor, **staff working late**, lit and busy | **Plant then collect**: file a fake request, collect the printout from a busy printer ([OQ-5]) | **[new]** Social access: the lanyard as a pass, access tiers, a staff member who knows every face | Hub office with access rings (public, staff, restricted) | Civilians who report, a captain who questions |
| 6 | Switchboard (c2-l3) | Tidewell switch floor and **open roof** at dawn: wind, rain gutters, drone pad | **Eavesdrop + impersonate**: tap lines, answer a check-in as the operator | **[new]** Phones: remote lures, check-in calls you answer yourself. Preview: a drone on a fixed survey line | Clock loop [remix of c1-l3: the clock is a 2-minute check-in plus dawn]; leave from the roof when the drone docks | Operator check-ins, a drone; the wind is sound only |
| 7 | Camera Alley (c3-l1) | Cable gallery under the tower, **linear tunnel**, no daylight, automated carts | **Plant**: fix a relay tap on the camera trunk (it sets up c3-l2) | **[new]** Cameras with sweep rhythms and a tamper verb. Preview: moving cover (carts on a track) | Linear gauntlet with side bays and one bypass loop | Cameras first, 2 maintenance guards, an unseen operator |
| 8 | Control Room (c3-l2) | Round control hall with shutters, **clockwork layout** (arcs) | **Steal data** at a console the operator sits at | **[new]** Layout states: breaker states move shutters, patrols and cameras. **[remix of 7]** Your relay shows the camera feeds | Hub with two layout states | Operator plus cameras, guards bound to the shutter state |
| 9 | Lockdown (c3-l3) | Coolant plant, **three wings**, steam, industrial noise | **Sabotage** 3 valves, then get out of a building that fights back | **[new]** Masks: steam blinds and plant noise covers, both sides. **[remix of c1-l3]** The facility clock rises on noise, with steps shown ahead | Two-phase: a quiet sabotage, then a lockdown escape through the steam | Environment: shutters, steam, lights dying zone by zone; guards in masks |
| 10 | Guest List (c4-l1) | Gala venue **arrival**: street queue, grand foyer, terrace garden, evening, **crowd** | **Swap**: move Veyne's place card and take a guest outfit (sets up c4-l2 and c4-l3) | **[new]** Crowds: walk inside a moving group [the carts of c3-l1 were the preview] | Open public sandbox, with no restricted zone yet | Crowds that notice odd behaviour, door staff, a host who knows the list |
| 11 | Schedule (c4-l2) | Ballroom, bar, mezzanine gallery, **concentric rings** | **Tail and overhear** Veyne's 3 conversations | **[new]** Moving person: stay within earshot and out of the bodyguards' notice | Moving-target tail with a recovery window | 2 bodyguards in formation, waiters, the security captain |
| 12 | Encore (c4-l3) | Backstage, wine cellar and service corridors during the encore and fireworks, **dark maze** | **Isolate a person, then put him back** before he is missed ([OQ-6]) | **[new]** Accident objects as a costed option. **[remix of c1-l3]** The facility clock starts when Veyne goes missing | Two-phase: lure him down, then return him (or not) | Bodyguards hunting the missing VIP, run by the director |
| 13 | Perimeter (c5-l1) | Relay station yard, **outdoor open sandbox**, a storm at dusk | **Reach + plant**: fix a jammer on the drone mast and open a corridor to the cell block | **[new]** Guard knots that need group lures. **[remix of 6]** Drones become hunters; **[remix of 9]** rain is a mask; lightning is a light pulse on the clock | Open sandbox of guard knots | Hunting drones, guard knots, lightning exposure |
| 14 | Cell Block (c5-l2) | Station cell block, **rigid grid of cells**, harsh light, no cover | **Escape first**, then **rescue and escort** Fenn ([OQ-7]) | **[new]** Escort orders (follow, wait, hide) [remix of 11: now you lead]. You start captured with your kit stripped | Escape-first, then escort out | Cell guards on a strict count, a roll call, Fenn's slowness |
| 15 | Day Rate (c5-l3), the revisit | Harbour Street **by day**: floor 4 and the server floor, rebuilt "for audit". Staff at work, sun through every window, the Office's own crew in the building | **Retrieve** Fenn's master key from the Dead Hours rack; optionally erase your own chapter-1 traces | No new system: mastery. **[remix of P]** Daylight, where blinds are the switches; **[remix of 1]** your old traces are evidence | Revisit: a known map with new walls and new rules | The Office's cleanup crew (in pairs, inspecting traces), day staff, new cameras |
| 16 | Last Signal (c5-l4) | Broadcast tower, **outdoor vertical climb**, 4 decks, wind | **Broadcast**: hold a 60 s transmission, then choose one of 3 exits (endings) | **[new]** One hunter, the other Office operative, who tracks by noise [remix of 11: it follows you]. **[remix of 4]** Vertical, now exposed | Vertical climb, then a hold-out, then 3 exits = 3 endings | The hunter, plus reinforcement waves on the stairs |

### 1b. Cast, beat, director, moment, inspiration

| # | NPC cast and personality | Story beat | Director (LLM) use | One memorable moment | Inspired by (idea taken, nothing copied) |
|---|---|---|---|---|---|
| P | Kestle (still veteran in a doorway), Brannock (counts his steps), Noor (IT, headphones) | Interview contract; the stubs are all 4,800; Tern Works first seen | Debrief remark only (first story job) | Lights off: Kestle gets up from the side door he has sat in all night | Mark of the Ninja: light as a tool and a lure |
| 1 | Mags the cleaner (hums, loyal to the rota); Penhale (absent, tidy) | "Floor 4 again." The client wants a copy nobody can prove was made | Writes Penhale's morning note from the trace ledger ("my chair was turned, the meeting light was on") | The end card: Penhale's desk at 08:00, and every trace you left is circled in red | Thief (stealing without a trace); Hitman (the "leave nothing" rating) |
| 2 | Marrow (calm, slow), Pike (jumpy, fast); a pair in rhythm | Haskett swiped in at 02:14 while on leave | power_out: who goes to restore, who holds | Cutting the fuse: the hall goes dark and Marrow walks the long way round | Mark of the Ninja (light); Invisible Inc (night lock: the way in is not the way out) |
| 3 | A supervisor who radios a roll call every 60 s; a snacking rover; a van driver (civilian, on a timer) | The ledger: the biggest payer into Tern Works is our client. Haskett's locker is cleared and taped, "on leave, indefinite, per Tern Works maint.": the first person counted out | body_found → pair sweep and check containers; the shift handover chatter notices a missing man | 04:00: the time lock clunks open by itself while the supervisor is standing at it | Payday 2 (vault timers as pacing); Metal Gear Solid V (shift changes that move guards) |
| 4 | Ashby (straightens signs), Corwin (knows which lifts lie); one guard per floor | Chapter 1's twist lands: the card is stamped "Pellam & Strand: account settled", and Tally's pencil appears on a dossier for the first time. The slips carry an opaque code, SVC-07, never signed | guard_missing on floor 2 → the floor-3 guard comes down the stair | Lying in the vent between floors, hearing one guard above and one below | Gunpoint (a building as stacked floors to move between); Thief (listening before looking) |
| 5 | Dena Quill (remembers every face), Captain Rudd (one question too many), Bell (cleaner, notebook) | The approver chain prints a plausible person, "A. Corran, Grid Planning". Corran's desk is bare apart from a plant | disguise_suspected: who heard about the "new face" and passes it on (a rumour spreads by talk) | The printer in the middle of the floor prints your page, and a clerk walks over to it | Hitman (disguises as social access); Papers, Please (being checked, as seen from the other side) |
| 6 | Merrin (anxious, logs every call), Vane (counts the rings), Skiff (drone, blind on one side) | "Corran" is a tone on a line: every approval came down one line, from a machine account | Voices the lounge on the check-in call; judges whether your answer sounds off (rules decide, the LLM words it) | You answer Merrin's check-in in his words, and the line goes quiet | Metal Gear Solid (radio check-ins that expose a missing guard); Thief II (eavesdropping) |
| 7 | Two tunnel technicians (bored, on a work order), an unseen camera operator | A Tern Works maintenance tag on the trunk junction, and the relay crates are the prologue's "light as air" crates, now full. The machine is real, and Tern Works services it | After a camera is tampered with, chooses which junction maintenance visits | Four cameras sweeping out of phase down one tunnel, crossed on their rhythm like a beat | Mark of the Ninja (readable gauntlet rooms); Metal Gear Solid (riding hidden cargo through checkpoints) |
| 8 | The operator (a voice on the PA, smug, bored), 4 guards tied to the shutters | The logs: it does not forecast cuts, it schedules them | The operator talks to the intruder over the PA, within fixed facts and the brakes | Flipping the shutter state behind a lured guard and locking him in a corridor | Dishonored 2 (a building that reconfigures with levers) |
| 9 | A plant chief with a clipboard, guards in masks, a junior who wants to leave | The order sheet: the next cut is the hospital district | Picks the order of the clock's step consequences from a pool, always shown ahead | Leaving with darkness following you zone by zone: your own blackout | Invisible Inc (an alarm that rises in known steps) |
| 10 | A host who knows the list, door staff, chatty guests in groups | The seating plan lists "Halyard Office · table 9": the Office is at the party. Veyne is guest of honour | Guests gossip about the "uninvited guest"; the director spreads it by group | Walking past the door guard inside a laughing group, not crouching | Assassin's Creed (blending into walking groups); Hitman (guest outfit) |
| 11 | Veyne (tired, polite), 2 bodyguards (one by the book, one bored), a bartender | Veyne: "I sign what they send me." The villain cracks | Writes Veyne's three conversations from fixed facts (seeded hints, validated) | Behind a pillar while Veyne says the one line that changes the chapter | Assassin's Creed II (tail-and-overhear), with a recovery window instead of instant fail |
| 12 | Veyne (cooperative once alone), bodyguards, a stage manager | Veyne signs under duress; the buyer account pays Tally's fee | Plans the bodyguards' search for the missing VIP | Veyne straightens his tie and walks back into the ballroom before you, alive | Dishonored (non-lethal alternatives for a target); Hitman (accidents as an option) |
| 13 | Guard knots (bickering pairs), a fence captain who ignores thrown items, drones | A perimeter notice board shows Tally's description as "the saboteur". The file is public now. The relay holds Fenn | Assigns the drone search sectors after a sighting | A lightning flash shows every guard in the yard for one frame | Shadow Tactics (open camps of guard knots); Metal Gear Solid V (weather changing sight) |
| 14 | Fenn (dry, analytical, slow from weeks inside), cell guards on a strict count | The Office tipped them off: you were expected | Fenn's reactions and asides; the station's response to the escape | The roll call reaches your empty cell while you crouch outside the door | The Escapists / Metal Gear Solid (starting stripped of your kit); Ico (escort with simple orders) |
| 15 | The Office's cleanup crew (two-person pairs, polite, working from a handwritten list of your traces); Kestle on the day desk; day staff; Fenn on the radio | It was always Harbour Street: Fenn's master key sits in the Dead Hours rack with the violet light, and the Office is being paid to clean up after the break-ins it sold | Orders the crew's inspection from your real chapter-1 trace list (campaign flags) | The crew lead holds up the chair you turned in Open Plan and reads it into a recorder | Hitman (bonus contracts on a known map with new rules); Dishonored 2 (a district revisited after it changed) |
| 16 | The other Office operative (patient, silent, listens; seeded since Open Plan, section 1d), reinforcement squads, Fenn on the radio | The Office owns Tern Works; Lantern chose an auditor on purpose | Runs the hunter's plan; picks Lantern's final line by the chosen exit and the run's file | The transmission holds for 60 s while the hunter climbs, and three exits light up | Alien: Isolation (one adaptive hunter); Deus Ex (the ending as a place you walk to) |

**Matrix check (what changes from one mission to the next):**
- Objective verb: steal, no-trace, steal+loop, timed steal, photograph, plant+collect, eavesdrop+impersonate, plant, steal data, sabotage, swap, tail, isolate and return, reach+plant, escape+escort, retrieve (a device, on a known map by day), broadcast. Steal or retrieve repeats only in P, c1-l2, c1-l3 and c5-l3, and each of those has a different structure and threat.
- Structure: there are 16 different structure labels (the revisit is its own: a known map with new rules).
- Space: compact floor, empty floor, ring, basement + yard, vertical interior, busy hub, roof, tunnel, round hall, three-wing plant, foyer + garden, ballroom rings, backstage maze, open yard, cell grid, a known office by day, outdoor tower. The revisit is the one allowed repeat of a space (rule 9).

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
| 15 | The built floor-4 and server-floor maps, changed: new partitions, the manager's office sealed "for audit", blinds on every window | Out of the lift into a busy lift lobby at midday; a contractor tapes off the office you robbed |
| 16 | Four stacked outdoor decks | At the tower's foot with Fenn on the radio; the hunter's footsteps somewhere above |

### 1d. Story threads per mission (story critic round 3, owner approved)

Each mission carries three threads:
- **Uncounted:** the one person the run touched whom the contract didn't count. Their line goes on the receipt, and in chapter 5 the saboteur file lists them all as Tally's "victims" (story Q5).
- **Other operative:** a trace of a second Office operative. Operatives never meet, so the player sees only what they left. Last Signal's hunter is that operative (story Q6).
- **Money:** each contract's row in `content/story/LEDGER.md`, the true money trail. LEDGER.md decides payers and amounts; this table only says which thread each mission carries.

The names and exact lines below are working proposals; the story team writes the final text.

| # | Mission | Uncounted (receipt line) | Other operative's trace |
|---|---|---|---|
| P | Carbon Copy | Noor: backup completed, MGR-04 excluded | None: this is Tally's interview |
| 1 | Open Plan | Mags: rota signed, floor 4 done by ten | **First trace:** the chips taped "NOT ours". Someone else was on this floor first |
| 2 | Dead Hours | Haskett: his badge swiped in at 02:14 while he was on leave | The "ghost with a badge" swipe fits the other operative (left open) |
| 3 | Records Vault | Haskett again: locker cleared, "on leave, indefinite" (page 1 of the chapter-5 file) | — |
| 4 | Stairwell | The floor-3 night clerk, logged as alone on shift | A lock already picked before you reach it |
| 5 | Dress Code | Bell: her notebook entry about the new face | — |
| 6 | Switchboard | Merrin: logged a call he never answered | — |
| 7 | Camera Alley | The two technicians, blamed on the work order | A dry-cleaning ticket dropped in a side bay |
| 8 | Control Room | The operator, whose shift log shows the breach | — |
| 9 | Lockdown | The junior who wanted to leave | — |
| 10 | Guest List | The host, whose list now has one name too many | Table 9 has one chair turned away from the room |
| 11 | Schedule | The bartender who overheard too | — |
| 12 | Encore | The stage manager who missed a cue | — |
| 13 | Perimeter | The generator mechanic | The notice board describes Tally in someone else's words |
| 14 | Cell Block | The cell guard who missed the count | The hunter, glimpsed on a far gantry |
| 15 | Day Rate | Kestle, now on the day desk and blamed for chapter 1 | The crew works from the operative's handwritten list of your traces |
| 16 | Last Signal | The file reads every uncounted line above as Tally's victims | The hunter is the other operative |

Two more threads:
- **Chapter 1's twist has a consequence in chapter 2.** The HO-0201 card is stamped "Pellam & Strand: account settled". Lantern's handler intel says "The last client was invoiced in full. We don't discuss them." Tally's pencil appears on a dossier for the first time ("checked: Ostrel exists. for now."). From then on every dossier can carry a pencil check.
- **Chapter 2's twist lands once.** The approver is "A. Corran", a bare desk with a plant (c2-l2), and becomes a tone on a line (c2-l3). The chapter-1 seeds are cut back to the prologue terminal only, and the code is the opaque "SVC-07".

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
8. **The same time and weather:** no more than 2 missions in a row at plain night indoors. Open Plan plays in the late evening, during the cleaner's shift (OQ-11, closed and built), so chapter 1 keeps to this rule.
9. **The same space:** no two missions share a space, except the one planned revisit (c5-l3, Day Rate). The revisit must change the time of day, the cast, the objective verb, the opening and the exit. It must also change at least 3 walls or doors on each reused map.

### Checklist every new mission concept must pass (mission director signs off)
- [ ] One-line hook a player would retell ("the one where you...").
- [ ] The objective verb differs from the previous 2 missions, and the verb + structure + threat triple is unique in the matrix.
- [ ] At most one new system and at most one new tool (section 3). Every remix has its changed axis named.
- [ ] The new system has 2 or more later missions named where it comes back (section 3b).
- [ ] Timed pressure is a facility-clock setup (E1), never a bespoke timer.
- [ ] Silhouette and opening differ from every built map (section 1c).
- [ ] The cast dynamic is new, and each NPC has one personality line that changes how you play them.
- [ ] Golden path plus at least 2 alternates (quiet, clever, loud), per the level design method (DESIGN.md).
- [ ] One memorable moment that comes from the systems, not a cutscene.
- [ ] A story beat that moves the chapter (not wayfinding), and at least 2 notes that are story and route hint at once.
- [ ] A director use that differs from the last mission's.
- [ ] Inspiration named with the idea taken; no names, art or layouts from that game.
- [ ] Engine needs listed. Anything not built is in section 6, with this mission as its first user.
- [ ] The exit is not a repeat of the last two missions' exits.
- [ ] Over 6 minutes: the checkpoint Safe rooms are named (1, or 2 at 10 minutes or more).
- [ ] Story threads filled in section 1d: an uncounted person, and the other operative's trace (or "—"). Any money matches content/story/LEDGER.md.

---

## 3. Difficulty and teaching curve (reworked after critic round 3; owner approved Q3, Q6, Q8)

Play order: **Prologue → Open Plan → Dead Hours → Records Vault**, then chapters 2 to 5 as listed. Open Plan is the low-threat breather that teaches traces before the test level. The demo may still jump from the prologue straight to Dead Hours, but the campaign's Next contract follows this order.

Rules (critic LI-26, owner Q6):
- Each mission teaches **at most one new system**. A system is a rule the player has to learn to read or predict: a guard habit, a world state or a pressure. The prologue is the one exception, because it is the tutorial of the core verbs.
- A mission may also hand over **at most one new tool**. The tool must serve this mission's system or an earlier one. Core verbs (throw, takedown, lockpick, photograph as a held interact) count as tools, not systems.
- Every system comes back in **at least 2 later missions**, each with a named twist (scale, owner, direction or stakes). Only the last chapter's own systems (escort, the hunter) are exempt, because the campaign ends. Both are remixes of the moving-person system, so the family still comes back.
- Previews: at most one per mission, shown safely, never needed to win.
- "Unique" lives in the space, cast, structure and twist (section 1), not in a fresh mechanic every time.
- Merged (owner Q6):
  - The sleep dart and the taser are one **stun** tool.
  - Wind, rain, plant noise, fireworks, steam and smoke are one **mask** system: a volume that hides sound, sight or both, for both sides.
  - All timed pressure is one **facility clock** (owner Q7; section 6, E1).

### 3a. The curve

| # | New system (max 1) | New tool (max 1) | Tests hard (from earlier) | Preview |
|---|---|---|---|---|
| P | Core grammar (tutorial): move, crouch, peek, doors, keycard, cones, one light-switch lure | — (one optional coin) | — | Witness (Noor) |
| c1-l1 | **Traces and witnesses**: what you change, and who sees it, goes into the morning report | Lockpick (a picked door is a trace until relocked) | Cones (Mags crosses the card-to-records line), throw (a thrown coin is a trace) | — |
| c1-l2 | **Power circuits and the fixer window**: cut a wing, then watch a guard walk to fix it [remix of P's light lure: wing-wide, with a fixer] | Knockout (the loud route: take Pike) | Peek, patrol rhythm reading (Marrow's printer window, Pike's ring), throw | Floor surfaces (metal hall, rubber lane) |
| c1-l3 | **Facility clock**, first setup: shift change, roll call, time lock, van | — | Takedowns now cost something (the roll call names the missing), light (dark stacks), circuits (the stacks breaker) | — |
| c2-l1 | **Floors**: stair-core sound carries between floors; surfaces; vents | Stun (one tool, was dart + taser) | Bodies at height (carry Corwin into the lift), hearing | — |
| c2-l2 | **Social access**: the lanyard as a pass, zone tiers, faces that know you, captain checks, social stations | — | Traces (a busy floor notices moved things), witnesses at scale | Small groups |
| c2-l3 | **Phones**: tap, listen, ring a phone as a lure, answer a check-in | — | Facility clock (2-minute check-in, the dawn step), bodies (a missing man misses his call), social access lost on the roof | Machine eye (Skiff on a fixed line) |
| c3-l1 | **Cameras**: sweep rhythms, tamper | EMP | Floors (ladders, gallery), traces (maintenance finds a tampered camera) | Moving cover (carts) |
| c3-l2 | **Layout states**: breakers move shutters, routes and cameras | Noise maker | Cameras (feeds through your relay), circuits, phones (the operator's desk phone) | — |
| c3-l3 | **Masks**: steam blinds and plant noise covers, for both sides | Smoke (a mask you carry) | Facility clock (rises on noise; the director orders the steps), circuits (zones die one by one), layout states (shutters seal) | — |
| c4-l1 | **Crowds**: walk inside a guest group; gossip spreads by group [carts were the preview] | — | Social access (the host's list, an outfit from the cloakroom), witnesses at scale | Moving person (Veyne crosses the foyer) |
| c4-l2 | **Moving person**: a routine with stops, earshot, a bodyguard formation, a recovery window | Silenced pistol (costed) | Crowds, social access (a waiter's outfit), phones (an off-hook bug), floors (the gallery) | — |
| c4-l3 | **Accident objects**: costed set pieces, lethal or knockout | — | Moving person (lure him off, walk him back), facility clock (the missing-person timer), masks (fireworks), crowds | — |
| c5-l1 | **Guard knots**: groups that cover each other and need group lures | Loud gun (costed) | Machine eye (drones now hunt), masks (rain), light (lightning, a clock step), circuits (generator floods), accidents | — |
| c5-l2 | **Escort orders**: follow, wait, hide [remix of moving person: now you lead] | — (kit stripped; get it back) | Peek, hide, bare-hand takedown, facility clock (the roll call counts cells), knots, layout states (cell banks) | The hunter (glimpsed) |
| c5-l3 | None. The mastery mission: every rule is a remix, on a map you know | — | Light (daylight; blinds are the switches), traces (your chapter-1 traces are evidence), social access and crowds (staff by day), cameras, knots (the crew works in pairs) | — |
| c5-l4 | **The hunter** [remix of moving person: it follows you] | Full kit | Everything: floors in the open, drones, masks (wind), facility clock (hold-out waves), knots (reinforcements), accidents | — |

New things per mission: P is the tutorial. Every other mission has at most 2 (one system and one tool), against 4 to 5 before.

#### 3a.1 Making openings: the difficulty direction for chapters 2-5 (owner, 2026-12-17)

Owner direction (DESIGN.md, "Difficulty direction for chapters 2-5"):
- Difficulty rises semi-exponentially across chapters 2-5.
- Chapter 1 can be beaten by timing alone: wait for the guard to turn, slip behind him, next room. From chapter 2 the levels take that away step by step, and from chapter 4 no route is timing-only. The player must **make** the opening: distract first, move or hide a body, kill or redirect a light, or use a sandbox prop.
- The ghost run (never seen, nobody subdued) stays the hardest and best-scored way through. Bodies are an opening only for non-ghost runs, so the ghost route always needs the most distractions, light and prop work.
- Opening-makers are forge props with states and sockets (catalogue in 3a.3b), so a new one is data: a forge spec plus a stimulus or device row in content/design/distractions.json.

Terms:
- **Gate:** a crossing that every ghost route of the mission must pass (a door, a lit band, a corridor between two posts). Each mission's sidecar tags its gates.
- **Timing-only gate:** a gate the ghost bot can cross unseen with every opening-maker turned off, by waiting for a gap.
- **No-blind-window zone:** a gate where two or more observers (guards, cameras, a knot) cover each other's backs, so their combined view never leaves the crossing tiles blind for as long as a crouched crossing takes. Waiting never opens it; only an opening-maker does.
- **Opening-maker:** a catalogue entry (3a.3) the player uses to change what a guard sees, hears or does. Two coins are one maker; a coin and a breaker are two.

Rule, so the teaching rules above still hold:
- An opening-maker is neither a new system nor a new tool when it fires an existing stimulus kind through an existing verb (interact or throw). A kettle is a printer that boils; a lift bell is a phone that cannot be answered.
- A maker that adds a new guard reaction (cameras, masks, group lures, decoys) is the mission's one new system or its one new tool, or it waits for a later mission.
- The lure forecast (DESIGN.md, iso occlusion answers) is an assist from chapter 2: on for easy and normal, off on hard, and using it costs the ghost star. Every number below is measured with it off.
- The ghost no-subdue rule makes a body a non-ghost opening only. Normal runs may use takedowns and hiding as openings; their price is the body pressure row.

References (design principles only; nothing taken from these games' levels):
- Borodovski et al., analysing stealth games with distractions (McGill, 2016): a "distraction puzzle" is a path that looks impossible because of guard movement until a distraction opens it, and it can be checked by search. This is the model for M1 and M4. https://www.sable.mcgill.ca/~clump/papers/borodovski-16-analyzing.pdf
- Tremblay et al., guard grammars for stealth levels (AIIDE): guard parameters change whether a level is solvable and how hard it feels, which is why the targets are guard setups, not guard counts. https://www.cs.mcgill.ca/~jtremb59/Papers/AIIDE-Grammar-Guard.pdf
- Mimimi, dynamic detection in an isometric stealth game (Game Developer deep dive): the view cone defines the space the player can use, and patrols change that space with timing. A no-blind-window zone is a space timing never opens. https://www.gamedeveloper.com/design/game-design-deep-dive-dynamic-detection-in-i-shadow-tactics-i-
- Nels Anderson's stealth design rules (Game Developer): the systems must be readable, and play should not turn into trial and error. So every forced opening has a readable cause (a post that never turns, a pair facing each other) and the lure forecast exists as an assist. https://www.gamedeveloper.com/design/-i-mark-of-the-ninja-i-s-five-stealth-design-rules
- 80.lv, how an environment layout affects difficulty: layering enemy types is the basic lever, but cover and space shift difficulty without new AI. That is why most makers here are props. https://80.lv/articles/how-an-environment-layout-affects-difficulty

#### 3a.2 Per-chapter targets

Semi-exponential: the minimum count of distinct makers on a ghost route goes 0, 1-2, 2-3, 3-4, 4-6, so the chapter totals go about 5 → 8 → 11 → 20.

| Target | Ch1 (baseline) | Ch2 | Ch3 | Ch4 | Ch5 |
|---|---|---|---|---|---|
| Timing-only gates, share of the mission's gates | up to 100% (allowed) | at most 60% (breather c2-l1 80%) | at most 30% | **0%** | **0%** |
| Timing-only ghost routes (bot measure, 3a.4 M1) | any | at most 40% wins (breather 60%) | at most 15% | **0 of 40** | **0 of 40** |
| Minimum distinct opening-makers a ghost route needs | 0 (c1-l3's breaker is the clever alternate, not required) | 1 in c2-l1, 2 in c2-l2 and c2-l3 | 2 in c3-l1, 3 in c3-l2 and c3-l3 | 3 in c4-l1 (breather), 4 in c4-l2 and c4-l3 | 5 in c5-l1 and c5-l2, 4 in c5-l3 (mastery), 6 in c5-l4 |
| No-blind-window zones per mission | 0 | 1 | 2 | 3 | 4 (c5-l4: 3 plus the hunter) |
| Lure resistance | every guard takes every lure | repeat lures fade (the existing `abuse` drop) | a guard who found a lure empty comes back on the next one with his partner's eyes on him | civilians report thrown items; posted guards take only device lures (a phone, a bell), never a coin | the captain ignores thrown items; a knot sends one man to a lure and the rest stay, so a knot needs a group lure |
| Body discovery: an unhidden body in a patrolled zone is found within | never (only the roll call names the missing, c1-l3) | 90 s median; patrols cross at least half the floor tiles every 90 s | 60 s; cameras report bodies; technicians walk past hide spots | 30 s; civilians and crowds report; hide spots only in staff zones | 20 s; a knot misses a partner within 10 s; roll calls count bodies; the nearest hide spot is at least 2 rooms away |
| Light: share of the golden path's tiles dark at the start (found dark) | 60% or more | at most 50% | at most 35% | at most 20% | at most 10% (c5-l3 about 0%: daylight) |
| Light: a fixer restores a cut light within | 30 s | 25 s | 20 s | 15 s | 12 s |
| Light control the ghost route needs | optional | optional | at least 1 (cut, turn or blind a light) | at least 1 | at least 2 |

Notes:
- Ghost, normal and reckless win bands stay as in 3c. They are measured with the full kit, so making openings is part of the ghost band, not an extra.
- The ghost win time rule (each non-breather level at least 1.2 times the last, from c1-l1 on; the prologue is exempt) stays. Openings add time on purpose: a lure has a wind-up, a walk and a reset.
- Breathers (c2-l1, c4-l1) take one fewer maker than the chapter's other missions. From chapter 4 a breather is still never timing-only.

#### 3a.3 Forced opening per mission (chapters 2-5)

One line each: the guard setup that makes timing alone fail, and the makers that solve it (catalogue ids from 3a.3b). **Bold** marks the mission's one new system or tool; everything else was met earlier or is a prop on an existing verb. Takedowns, the stun and the guns are never on this list, because they break the ghost star.

| Mission | Forced opening: why timing fails | Solved by (ghost route needs at least) |
|---|---|---|
| c2-l1 Stairwell | Corwin **posts** on the floor-2 landing facing the stair core; a post never turns, and the floor-3 flight is in his cone. | Ring the cargo-lift call bell (O10) so he walks to the shaft; or a coin on the metal treads one floor up, heard through the core (O1, **floors**: a lure on one floor pulls a guard on another); or Ashby's crooked sign (O11). **Needs 1.** |
| c2-l2 Dress Code | No-blind-window zone: the print hub, covered by Rudd's 90 s loop and two clerks' desks that face it; Corwin posts at HR records. | The kettle (O5) pulls Corwin; jam the print hub (O3) so the page waits in the tray; shut the glass-office blinds (O15) to cut Rudd's view across the floor; the **lanyard** (social access) only lets you stand there. **Needs 2.** |
| c2-l3 Switchboard | Ashby sits in the lounge facing the switch-room door through the serving hatch; Vane walks to the switch room on every missed ring. Dawn lifts the roof's shade step by step. | Ring the lounge phone from a tapped line (O4, **phones**) to turn Ashby to the far wall; answer the check-in so Vane stays put (the system itself, not counted as a maker); a roof plant-hut radio (O6) holds Skiff's attention on its blind side. **Needs 2.** |
| c3-l1 Camera Alley | No-blind-window zone (machine): the section-3 camera pair sweeps out of phase, so their union never leaves a gap. The technicians' bench faces the trunk junction. | **Tamper** a camera to open a seam (O19) or the **EMP** (tool); then pull the technicians off the junction with a radio or an alarm clock in a side bay (O6, O7). Tampering a second camera also sends them, but it is the same maker and counts once. Carts stay a preview, never required. **Needs 2.** |
| c3-l2 Control Room | Zones: the console room (the operator seated facing the door, the console post on the crawl panel) and the hub spoke, which keeps one patroller's eyes on it in both **layout states**. | Breaker A drops a shutter on a patroller (O18, **layout states**); the **noise maker** (O20) placed in a spoke pulls the console post; a printer jam or a desk-phone ring (O3, O4) sends the operator on his coffee walk. **Needs 3.** |
| c3-l3 Lockdown | Zones: each valve room holds a masked pair facing each other across the valve, lit; masks narrow their cones but not to zero. | Open a steam vent valve (O22, **masks**); **smoke** (O21, tool); cut the wing's lights through the previous valve's circuit or its breaker (O13). **Needs 3.** |
| c4-l1 Guest List | Zones: the host's lectern plus two door guards cover the front door; the seating-room guard posts facing the plan; the garden window is under a lantern. | Take a glass from a tray to join a walking group (O25, **crowds**); ring the cloakroom desk bell (O26) to pull the seating-room guard; turn the terrace lanterns off at their switch (O12). **Needs 3.** |
| c4-l2 Schedule | Zones: the formation covers its own back (the rear bodyguard turns every 15 s, the front one faces ahead), so Veyne's 4-tile earshot ring is never blind; every listening spot is lit. | Draw a curtain to make a listening spot (O16); leave the study phone off the hook as a bug, or ring the bar phone to pull the captain (O4, one maker however often used); take a waiter's tray to stand inside earshot (O25); turn the gallery desk lamp away from the rail (O14). **Moving person** is the system; the silenced pistol is never ghost. **Needs 4.** |
| c4-l3 Encore | Zones: Veyne never leaves the formation by himself; the kitchen corridor is watched by the kitchen guard and the stage crew, both facing the service door; the cellar stair is lit. | A forged stage-phone call (O4); drop the rigging sandbag on an empty stage wing as a loud lure (O27, **accident objects** used with nobody under it, so the ghost star holds); the fireworks mask window (O22 family, from the clock); cut the cellar stair light (O13). **Needs 4.** |
| c5-l1 Perimeter | Zones: each knot of three faces outward and covers the others; the fence captain ignores throws; lightning shows everyone every 20-40 s. | Flood the generator to pull a whole knot (O28, **group lure**); kill the yard floodlights at their own breaker (O13); plant the mast jammer so the drones lose a sector (O29); a guard-hut radio (O6) for the second knot; stand in the rain mask zones (O22 family) between flashes. **Needs 5.** |
| c5-l2 Cell Block | Zones: two cell guards on the count face the ring from opposite ends; the kit is stripped, so every maker must be found or made. | The blanket-roll decoy in your bunk (O30); Fenn asks for water (O31, **escort orders**); ring the locker clerk's phone (O4); wait for the meal state to open a cell bank (O18); a tin can found in the mess (O1). **Needs 5.** |
| c5-l3 Day Rate | Zones: nothing is dark by day; the cleanup crew works in pairs; Kestle faces the lobby. | Shut the blinds (O15); plant a fresh trace, a door left ajar or a chair turned, to send a crew pair to it (O17, O32: traces used as lures); join the lunch group (O25); ring the day desk phone for Kestle (O4). No new system. **Needs 4.** |
| c5-l4 Last Signal | Zones: the hunter tracks noise and the last-seen tile; reinforcement squads cross the transmitter deck at 20 s and 40 s; deck 3 is floodlit. | Noise makers (O20); smoke (O21); send the empty lift cage up as a decoy (O10 twist); open the deck hatch as a noise drop (O33, accident objects); the wind mask zones (O22 family); cut the deck-3 floodlight at its breaker (O13). **Needs 6.** |

#### 3a.3b Opening-maker catalogue

Forge column: **have** = a spec in forge/specs with the states it needs; **state** = the spec exists but needs a state or material state; **new** = a new forge asset (listed in the forge request below). Stimulus ids are rows in content/design/distractions.json; a **new row** is data only, unless an engine need is named.

| Id | Prop and state change | Forge | Stimulus or effect | Guard reaction | Counter-play (what keeps it honest) | First |
|---|---|---|---|---|---|---|
| O1 | Coin or can thrown | have: `pickup.coin`, `pickup.can` | `coin_land`, `can_land` | 1 investigator walks over and pockets it | Pocketed, so one use per spot; repeats fade (`abuse`); from ch4 posted guards ignore coins, from ch5 the captain ignores all throws | P |
| O2 | Bottle smashed | new: `pickup.bottle` (whole; shards decal) | `bottle_smash` | Investigate, then search | The shards stay: a permanent trace the morning report and searches read | c2 |
| O3 | Printer jammed | state: `printer.basic` + `jammed` (material) | `printer_jam` | Staff first, else a guard walks over and fixes it for 3 s | Staff answer before guards, so a busy floor sends the wrong person; cutting the power stops it | c1 |
| O4 | Desk phone rings, or is left off the hook | state: `dress.phone.desk` + `ringing`, `offhook` | `phone_ring` (rings after 2 s, so you can leave) | Staff first, else a guard answers ("nobody there") | Each phone has a cooldown; from c2-l3 a ring needs a tapped line or the handset itself | c2-l3 |
| O5 | Kettle switched on | new: `kettle.office` (idle, boiling) | new row `kettle_boil` (a copy of `coffee_brew` with `maxResponse: investigate`) | The nearest guard walks over and switches it off | Short reach (3 tiles of sound); only a guard posted near a kitchen hears it | c2-l2 |
| O6 | Portable radio tuned in | new: `radio.portable` (off, on) | `radio_on` | Go and switch it off; may search | Battery, so it plays until found; the guard who switches it off looks round for 4 s | c2 |
| O7 | Alarm clock set | new: `clock.alarm` (set, ringing) | `alarm_clock_ring` (15 s delay) | Go and switch it off | Delay means you plan ahead; the 15 s is visible on the clock face | c3 |
| O8 | Television switched on | new: `tv.wall` (off, on: screen glow) | `tv_on` | Go and switch it off; the glow is a sight cue too | The glow lights the tiles in front of it, so it can expose you | c4 |
| O9 | Vending machine eats a coin | have: `vending.machine` (lure signal) | `coin_land` at the machine | The snacker checks for "his" coin | One trait guard only (Teague-type) | c1-l3 |
| O10 | Lift called, or sent empty | state: `lift.basic` + `called` (lamp lit, bell socket) | new row `lift_bell` | The guard who "knows which lifts lie" walks to the shaft and waits 8 s | 8 s arrival is public; in c5-l4 the hunter learns that an empty cage is a lie after one use | c2-l1 |
| O11 | Floor sign knocked crooked | new: `sign.floor` (straight, crooked) | new row `sign_crooked` (sight cue, needs light) | A tidy guard stops, faces it and straightens it for 4 s | Only a guard with the tidy trait cares; others ignore it | c2-l1 |
| O12 | Light switch off | have: `light.switch` (on, off) | `lights_off` | Walks to the switch and relights | The dark room is seen from outside; relight time per chapter (3a.2) | P |
| O13 | Breaker cut | have: `fuse.box` (on, cut) | `power_cut` | The fixer walks to the box and restores | The biggest pull, but every device on the circuit stops too (your printer lure dies with it) | c1-l2 |
| O14 | Desk lamp turned or switched off | state: `dress.lamp.desk` + `off`, `turned` (head pivot) | new row `lamp_moved` (sight cue, a trace) | A guard who knows the room turns it back | A trace for the morning report; a turned lamp can light a tile you need | c2 |
| O15 | Window blinds shut | new: `blinds.window` (open, shut; on `wall.window` sockets) | sight blocker; by day a light source off (E47) | No lure; it cuts a view through glass or makes dark by day | A guard who walks past shut blinds that were open opens them (a trace); c5-l3 crew read them | c2-l2 |
| O16 | Curtain drawn | new: `curtain.drape` (open, drawn) | sight blocker | No lure; it makes cover where there was none | A drawn curtain that should be open draws a glance from guests and bodyguards within 4 tiles | c4-l2 |
| O17 | Door left ajar or shut | have: `door.basic` (closed, open, locked) | new row `door_ajar` (sight cue, a trace) | A guard who sees a door that should be shut walks to it and checks inside | A trace; the c5-l3 crew walks your trace list, so a planted trace is a lure only there | c1-l1 |
| O18 | Shutter dropped, or a cell bank switched | have: `shutter.roll` (open) | layout state (E23) | A guard shut in waits, then radios | He radios in 20 s and the operator re-opens it; the shutter state is shown on the hall map | c3-l2 |
| O19 | Camera turned (tamper) or blanked (EMP) | new: `camera.wall` (sweep pivot; on, turned, off) | camera state (E19); a tampered camera is a work order | Technicians walk to fix it | Fixing takes them past your bypass; an EMP has 3 charges | c3-l1 |
| O20 | Noise maker placed | new: `gadget.noisemaker` (armed, ringing) | new row `noisemaker_ring` (timed) | Investigate | Placed, so it is a trace if found unfired; 3 charges | c3-l2 |
| O21 | Smoke thrown | new vfx: `cloud.smoke` + pickup `pickup.smoke` | mask (E17), carried | Guards in it are blind and hold position | Smoke also blinds you; it reads as an alarm-grade cue (search, not investigate) | c3-l3 |
| O22 | Steam vent opened (also rain, wind, fireworks as zones) | new: `valve.steam` (closed, venting) + vfx `vent.steam` | mask (E17), static or on the clock | Guards inside lose sight and hearing; masked guards less so | Both sides: your steps in it are hidden, but you cannot see the guard either | c3-l3 |
| O23 | Body hidden (non-ghost only) | have: `cabinet.hide`, `locker.hide` | removes an observer | The roll call, a partner or a patrol misses him (3a.2 body row) | Costs the ghost star always; discovery time shrinks each chapter | c1-l3 |
| O25 | Glass taken from a tray (social station) | new: `tray.glasses` (full, taken) | social station (E10, E30) | None; it lets you join a walking group or stand at a station unremarked | You must move with the group; leaving it in a no-guest zone looks odd | c4-l1 |
| O26 | Desk bell rung | new: `bell.desk` (still, rung) | new row `bell_ring` | The staff member on duty, else the nearest guard, walks over and waits 5 s | Rings once per 60 s; the host knows nobody rings twice | c4-l1 |
| O27 | Rigging sandbag dropped | new: `rig.sandbag` (rigged, dropped) | new row `sandbag_drop` (loud) and an accident object (E38) when someone is under it | Search at the drop point | One use; under a person it is a costed accident (knockout or lethal), on an empty floor a lure | c4-l3 |
| O28 | Generator flooded (its floodlights die with it) | new: `generator.yard` (running, flooded), `floodlight.yard` (on, off) | `power_cut` with a group response (E41) | A whole knot walks to the generator; floods die on the circuit | The captain stays; restore is 12 s in ch5; lightning still shows everyone | c5-l1 |
| O29 | Drone jammer planted | new: `jammer.mast` (planted, active) | drone sector removed (E40) | Drones lose one sector | One jammer, one sector; the other drone covers more | c5-l1 |
| O30 | Blanket-roll decoy in a bunk | new: `bunk.cell` (empty, made, decoy) | roll-call count (E1, E42) | The count passes your cell | Holds one roll call; a guard who looks closely (within 1 tile) sees it | c5-l2 |
| O31 | Fenn asks for water (escort order) | no asset (character order) | scripted call (E33) | The ring patroller walks to the medical room | Once per 120 s; Fenn must be in a cell or bed to call | c5-l2 |
| O32 | Chair turned (a trace on purpose) | state: `chair.office.hi` + `turned` | new row `chair_moved` (a trace) | The c5-l3 crew walks to it and records it | Only the crew cares; every planted trace is on the chapter-5 file | c5-l3 |
| O33 | Deck hatch opened | new: `hatch.deck` (shut, open) | new row `hatch_drop` (loud), accident when someone is under it (E38) | Search at the hatch | One use; the hunter learns hatches after one | c5-l4 |

(O24 is left unused on purpose: dead bodies as bait are cut; the game never uses a body as a lure.)

#### 3a.4 How to measure it (bot soak, checkable)

The soak already runs a `ghost` style with throws and the sidecar's clever levers (game/packages/bots/src/style.ts). The new measures reuse it.

- **M1, timing-only rate.** A new bot style `ghost-timing`: the ghost style with `throws: false`, no sidecar levers, no device verbs, no takedowns and no forecast. 40 seeds on Normal (10 in the test band).
  - Targets per chapter (3a.2 row 2): ch2 at most 40% wins (c2-l1 at most 60%), ch3 at most 15%, ch4 and ch5 **0 of 40**.
  - Test band at 10 seeds: ch2 at most 5 of 10 (c2-l1 at most 7), ch3 at most 2, ch4 and ch5 0.
  - Calibration, so a 0 means the map and not a weak bot: `ghost-timing` must win at least 40% on c1-l2 and c1-l3, where timing is meant to work.
- **M2, opening dependence.** The full `ghost` band (3c) minus the `ghost-timing` win rate: at least 25 points in ch2, 45 in ch3, and the whole band from ch4.
- **M3, makers per winning ghost run.** The soak counts distinct opening-maker ids each winning ghost run used (player-caused `stimulus_raised`, `power_cut`, `lights_off`, a device trigger, a layout switch, a mask entered, a social station). The median must reach the mission's minimum in 3a.3.
- **M4, ablation.** For each maker the golden route needs, the route-slack test disables it (the entity turned off) and replays: the golden route must fail at least 17 of 20 variants. This proves each listed maker is needed, not just used.
- **M5, no-blind-window coverage.** A headless sweep over one full guard cycle (the shared period of the patrols in the zone, capped at 120 s) for each zone the sidecar tags `noBlindWindow`. The longest blind stretch on the crossing tiles must be shorter than a crouched crossing of them. The count of passing zones must reach 3a.2's row.
- **M6, body pressure.** A scripted body dropped at sampled tiles outside hide spots; the median ticks to `body_found` must be under the chapter's target.
- **M7, light.** The share of golden-path tiles under the dark band (light 150) at tick 0, and the fixer's restore ticks, against 3a.2.

Where it lives:
- Every soak-band test gains a `ghost-timing` row with the chapter's cap. `c1-soak.mjs <level> 40 --write` writes `soak.timingOnly`, `soak.makersMedian` and `soak.noBlindZones` into the sidecar beside the existing bands.
- New engine need E48 (section 6): the `ghost-timing` style, the per-run maker counter, the coverage sweep, and gate and `noBlindWindow` tags in the sidecar schema.

#### 3a.5 Forge request (from the catalogue)

New assets. Each has states as pivots or material states, a `use` socket, and a `lure`, `switch` or `use` signal. Ordered by first chapter:
1. `sign.floor` (straight, crooked), c2-l1.
2. `kettle.office` (idle, boiling; steam puff vfx), c2-l2.
3. `blinds.window` (open, shut; fits `wall.window` sockets; by day it gates the window light), c2-l2.
4. `pickup.bottle` (whole; a shards decal), ch2.
5. `radio.portable` (off, on; a lit dial), ch2.
6. `clock.alarm` (set, ringing), ch3.
7. `camera.wall` (sweep pivot with a yaw range; on, turned, off; a lens LED as a material state), c3-l1.
8. `gadget.noisemaker` (armed, ringing), c3-l2.
9. `pickup.smoke` plus vfx `cloud.smoke`, c3-l3.
10. `valve.steam` (closed, venting) plus vfx `vent.steam`, c3-l3.
11. `tray.glasses` (full, taken), c4-l1.
12. `bell.desk` (still, rung), c4-l1.
13. `tv.wall` (off, on: screen glow), ch4.
14. `curtain.drape` (open, drawn; it blocks sight when drawn), c4-l2.
15. `rig.sandbag` (rigged, dropped; a rope socket on the rigging), c4-l3.
16. `generator.yard` (running, flooded) and `floodlight.yard` (on, off), c5-l1.
17. `jammer.mast` (planted, active), c5-l1.
18. `bunk.cell` (empty, made, decoy), c5-l2.
19. `hatch.deck` (shut, open), c5-l4.

New states on existing specs:
- `printer.basic`: `jammed` (material: a red LED).
- `dress.phone.desk`: `ringing` (material), `offhook` (handset pivot).
- `lift.basic`: `called` (a call lamp lit) and a `bell` socket.
- `dress.lamp.desk`: `off` (material), `turned` (head pivot).
- `chair.office.hi`: `turned` (seat pivot, 90°).

### 3b. Where each system comes back (at least 2 later uses, twist named)

| System | First | Comes back |
|---|---|---|
| Light lure | P | c1-l2 (wing-wide), c1-l3 (a breaker pulls the desk guard), c3-l3 (your own blackout follows you), c5-l1 (lightning turns the lights on), c5-l3 (daylight: blinds make the dark) |
| Traces and witnesses | c1-l1 | c2-l2 (a busy floor notices), c3-l1 (maintenance finds a tampered camera), c5-l3 (your own chapter-1 traces are the evidence) |
| Power circuits | c1-l2 | c1-l3 (stacks breaker), c3-l2 (breakers reshape the hall), c3-l3 (zone by zone), c5-l1 (generator floods) |
| Facility clock | c1-l3 | c2-l3 (check-in cycle, dawn), c3-l3 (rises on noise), c4-l3 (starts when Veyne goes missing), c5-l1 (lightning schedule), c5-l2 (roll call), c5-l4 (hold-out waves) |
| Floors | c2-l1 | c3-l1 (ladders), c4-l2 (the gallery above the ballroom), c4-l3 (the two-level cellar), c5-l4 (decks in the open) |
| Social access | c2-l2 | c4-l1 (guest outfit, the host's list), c4-l2 (waiter, inner rings), c5-l3 (day staff) |
| Phones | c2-l3 | c3-l2 (the operator's phone), c4-l2 (an off-hook bug), c4-l3 (the stage phone calls Veyne down), c5-l2 (ring the locker clerk) |
| Cameras and machine eyes | c3-l1 (Skiff preview in c2-l3) | c3-l2 (feeds), c3-l3 (a clock step), c5-l1 (drones hunt), c5-l3 (the Office's new cameras), c5-l4 |
| Layout states | c3-l2 | c3-l3 (shutters seal in lockdown), c5-l2 (cell banks open for meals, shut for the count) |
| Masks | c3-l3 | c4-l3 (fireworks), c5-l1 (rain), c5-l4 (wind on the tower) |
| Crowds and moving cover | c4-l1 (carts preview in c3-l1) | c4-l2, c4-l3 (the crowd at the windows), c5-l3 (lunch-hour staff) |
| Moving person | c4-l2 | c4-l3 (you move him), c5-l2 (escort: she follows you), c5-l4 (the hunter: it follows you) |
| Accident objects | c4-l3 | c5-l1 (the shed hoist), c5-l4 (a deck hatch above the hunter) |
| Guard knots | c5-l1 | c5-l2 (cell guards counted in pairs), c5-l3 (the Office's crew in pairs), c5-l4 (reinforcement squads) |

Tools:
- Knockout (c1-l2) → c1-l3, c2-l1, c5-l2.
- Stun (c2-l1) → c3-l2, c5-l1.
- EMP (c3-l1) → c3-l2, c5-l1.
- Noise maker (c3-l2) → c4-l3, c5-l4.
- Smoke (c3-l3) → c5-l1, c5-l4.

Cut tools:
- The sleep dart and the taser (now stun).
- The door camera (peek already does its job).
- The radio jammer (the clock is beaten by timing, not by a gadget).
- Melee (takedown covers it).

### 3c. Difficulty targets (bot soak on Normal, 40 runs per style)

| Level | Ghost | Normal | Reckless | Note |
|---|---|---|---|---|
| P | owner keeper | owner keeper | 0% | The tutorial difficulty stays (owner, 2026-12-17). The fix is that neither lesson can be skipped |
| c1-l1 | soaks 100 | soaks 100 | exempt (soaks 100%) | A tutorial and breather with no real threat, so the tests don't band it. The stake is the "unseen" and "left as found" stars, not the win |
| c1-l2 | 50-85 | 15-50 | 0-10 | The chapter's test. This is the band the soak-band test enforces at 10 seeds per style. At 10 seeds one run is 10 points, so the test band is wider than the critic's 60-75 / 25-40, which stays the tuning aim for 40-seed soaks |
| c1-l3 | 60-75 | 25-40 | under 8 | |
| ch2 | 65-80 | 30-45 | under 8 | c2-l1 is the chapter's breather |
| ch3 | 60-75 | 25-40 | under 5 | |
| ch4 | 60-75 | 25-40 | under 5 | c4-l1 is the breather |
| ch5 | 60-70 | 25-35 | under 3 | c5-l3 sits a little lower: it is mastery, not a new test |

Ghost win time: from c1-l1 on, each non-breather level should take at least 1.2 times the ghost win time of the last non-breather level before it.
- **The prologue is exempt (owner call, 2026-12-18).** It is a tutorial and slow by nature: 124 s ghost median at speed set B, more than c1-l2's 109 s. The rule applies from c1-l1 on; c1-l1 is a breather, so the first counted level is c1-l2.
- A level opts out only with a written `"ghostTimeRule": "n/a: ..."` in its design sidecar. Today only the prologue (harbour-4b) does.
- Breathers are left out of the chain. A breather's design sidecar says so in a written `"breather": "..."` reason; today c1-l1 (Open Plan) has one. c2-l1 and c4-l1 get one when they are built.
- Test: `game/packages/headless/test/ghost-time.test.ts`, reading each sidecar's 40-seed `soak.ghostMedianWinSeconds`. At speed set B (loop 2 re-soak, 2026-12-18): c1-l1 43 s (breather, not chained; was 26 s at the old speeds), c1-l2 109 s, c1-l3 280 s, so the chain is c1-l2 → c1-l3 (2.6x).

**Checkpoints (owner Q8, critic LI-24):**
- A mission over 6 minutes gets 1 checkpoint; 10 minutes or more gets 2.
- Each sits in a room the beat sheet marks **Safe** (section 8). Section 5 names them per mission.
- Reaching one saves the run. Caught restarts from it, and the run's record so far is kept.
- Hard has no checkpoints.
- P, c1-l1, c1-l2 and c2-l1 (6 minutes or less) have none.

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
- Round 3 (critic L3-1, L3-2, L3-5, L3-6, L3-13; owner Q1):
  - The ops-room north door is night-locked, so the ops room is a dead-end vantage, not an exit tube. The escape is the east ring or the tape library and south ring.
  - Marrow's printer stop on every other loop is the readable window (LI-7).
  - After the log, Pike stands the service door for 40 s (LI-12), and Marrow posts for 45 s at one of 2 spots facing the exit side (as built).
  - The breaker's fixer walks to the box, so the 30 s dark is real (LI-9).
  - Surfaces stay a preview: the metal hall and a rubber lane are readable, but the level never needs them.
  - Knockout is issued here (the loud route) and tested hard in c1-l3.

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
- c5-l3 "mixes everything". Now: one new thing (the hunter) and one new structure (hold-out + ending exits). Last Signal is now c5-l4.
- Round 3 (owner Q9): a revisit of Harbour Street (c5-l3, Day Rate) goes into chapter 5, between Cell Block and Last Signal. It is a plan entry only: no build before chapter 4.

---

## 5. One-page concepts for the 14 unbuilt missions

Sizes: map tiles; S/M/L/XL is the level build effort after its engine needs land (S about half a day of the levels team, M 1 day, L 2 days, XL 3+ days). Engine needs are numbered as in section 6. **Checkpoints** name the Safe rooms that save the run (section 3c); missions of 6 minutes or less have none.

### c1-l3 Records Vault: "the lock opens at four"
- **Build-ready concept:** team/missions/c1-l3-records-vault.md (2026-12-17). It overrides this summary and the section 8 beat sheet where they differ. The golden path needs no takedown, Lowell sits by the vault after the shift change, and the stacks breaker has a different fixer before and after 03:55.
- **Hook:** the vault is on a time lock. It opens at 04:00 by itself, and so does the shift change.
- **Layout:**
  - South: a loading dock yard, half outdoor under a canopy, with the delivery van parked (spawn inside it), crates and a gate.
  - Up a ramp: the basement. Three parallel record-stack aisles (tall shelves, great cover, dark), a security desk with the vault override console, the supervisor's cage office, a staff locker room (bodies hide here), the vault anteroom and the vault. A service lift shaft is blocked: set dressing.
  - Silhouette: a deep T.
- **Signature:** **[new]** the facility clock, in its first and simplest setup. The HUD strip shows four steps ahead: the shift change at 03:55 (patrol routes swap, and two guards chat at handover), a roll call every 60 s that names the missing, the time lock at 04:00 and the van leaving at 04:10. Takedowns (knockout, issued in Dead Hours) now have a cost: the roll call.
- **Guards and counters:**
  - Supervisor (by the book; radios a roll call every 60 s; a missing answer starts a search). Counter: take him last, or after a roll call.
  - Rover (snacker; stops at the vending machine). Counter: the vending machine is a lure; the dark aisle nook is a takedown spot.
  - Desk guard (afraid of the dark; leaves the desk when the stacks light trips). Counter: the stacks' breaker.
  - Van driver (civilian, smokes in the yard, reports).
- **Golden path:** wait in the van. At the shift change take down the rover in the aisle nook during the handover chatter, hide him in a locker. Be at the anteroom by 04:00 when the lock opens. Take the ledger while the supervisor walks his roll call. Back to the van before 04:10.
- **Alternate 1 (clever):** trip the stacks' breaker. The desk guard leaves, and you override the time lock early from the console. No takedowns needed.
- **Alternate 2 (loud):** take down the supervisor. His roll call goes unanswered, the alarm rises a tier, and you leave on foot through the yard gate with the van gone.
- **Memorable:** the lock clunks open on its own while the supervisor is standing at it, checking his watch.
- **Engine needs:** E1 (facility clock), E5, CP.
- **Checkpoints:** the stack aisles.
- **Size:** 36x26, 3 guards + 1 civilian, **M**.

### c2-l1 Stairwell: "listen up, listen down"
- **Hook:** a tall thin annex where every footstep in the stair core is heard on every floor.
- **Layout:** a central stair core (open well, metal treads). Floors 1-3 are narrow wings: a facilities office, the slip archive (floor 3) and a print room. Vents run between floors from boiler room to archive. The cargo lift shaft is on the far side. Silhouette: a tall thin stack.
- **Signature:** **[new]** floors and vertical sound. Steps on metal treads carry 2 floors (the surfaces Dead Hours previewed). Guards change floors. Vents link floors quietly. Tool: the stun (one tool, was the dart and the taser). Photograph is a 3 s held interact on documents that takes nothing away, so it is a verb, not a system.
- **Guards and counters:**
  - Ashby: ping-pongs floors 1-3 by the stairs and straightens signs. Counter: a crooked sign is a lure; he stops to fix it.
  - Corwin: posts on floor 2 and knows which lifts lie. Counter: the cargo lift's call bell pulls him.
  - A floor-3 night clerk (civilian).
- **Golden path:** vent from the boiler room to floor 2, wait for Ashby's step sounds to go up, take the stairs to 3, photograph the slips, vent down, call the cargo lift.
- **Alternate 1:** stair-only, using the sign lure. **Alternate 2 (loud):** stun Corwin, carry him into the lift, ride down with him.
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
- **Engine needs:** E10 (social access), E13.
- **Checkpoints:** the HR records room, once Corwin is pulled.
- **Size:** 34x24, 2 guards + 1 captain + 7 civilians, **L**.

### c2-l3 Switchboard: "answer it as Merrin"
- **Hook:** you knock out the operator, and then you have to be him when the phone rings.
- **Layout:** switch floor (cable corridor ring, 5 junction cupboards with tap points, Merrin's operator room, the switch room, a guard lounge) and an open roof (plant huts, gutters, the drone pad, a ladder down to a lower roof). Silhouette: a floor plus a walless, irregular roof.
- **Signature:**
  - **[new]** Phones. A tapped line lets you hear calls (intel) and ring other phones (remote lures).
  - Merrin's 2-minute check-in. If Merrin is down, you can answer as him by choosing the phrasing heard earlier (rules check it; the director voices the reply).
  - **[remix of c1-l3]** The facility clock runs the check-in cycle and the dawn step (the light rises, and the roof gets brighter).
  - Preview: Skiff on a fixed survey line; it docks at dawn. Cameras are taught in c3-l1.
  - The roof wind is sound and look only; masks are taught in c3-l3.
- **Guards and counters:**
  - Vane: counts rings and comes if a call is missed. Counter: answer it.
  - Ashby: in the lounge. Counter: ring the lounge phone.
  - Merrin: anxious. Counter: his tea break at minute 4.
  - Skiff: overhead, ignores low cover. Counter: plant-hut shadows and its blind side.
- **Golden path:** tap junction 2, hear the switch-room code, ring the lounge to pull Ashby, enter the switch room, read the log, up to the roof as dawn comes, wait for Skiff to dock, roof pad.
- **Alternate 1:** knock Merrin out after a call and impersonate him on the next one. **Alternate 2:** the cable duct into the switch room, no code.
- **Memorable:** you answer in Merrin's words, and the lounge says "Right. Night, Merrin."
- **Engine needs:** E1 (setup), E14, E15, E16, E35.
- **Checkpoints:** the junction cupboards.
- **Size:** 32x24 + a 28x20 roof, 2 guards + operator + drone, **L**.

### c3-l1 Camera Alley: "the tunnel has a beat"
- **Hook:** a long tunnel of cameras sweeping in rhythm, and automated carts are your moving cover.
- **Layout:** a 60-tile cable gallery running down under the tower in 4 sections divided by fire doors. Side bays (junction rooms, a tool store, a flooded sump). A cart track runs the length with 3 carts on a loop. The camera trunk junction is at the far end. Silhouette: a long line with bays.
- **Signature:** **[new]** cameras with readable sweeps (4 per section, out of phase). Tamper: turn a camera 30° to open a blind seam, at a cost (maintenance comes: a trace they find). Tool: EMP. Preview: moving cover. Crouch beside a cart and walk with it; crowds take this over in c4-l1.
- **Guards and counters:**
  - 2 technicians on a work order (fix tampered cameras). Counter: they are slow and predictable; the director picks their target.
  - Cameras. Counter: rhythm, carts, the EMP.
- **Golden path:** ride carts through sections 1-2, cross section 3 on the sweep rhythm, EMP the section-4 pair, plant the relay at the trunk junction, back by the sump bypass.
- **Alternate 1:** the flooded sump loop (slow, loud water). **Alternate 2:** tamper every camera and race the technicians.
- **Memorable:** four sweeps crossed on the beat.
- **Story beat (opener):** the trunk junction carries a Tern Works maintenance tag, and the relay crates are the prologue's "light as air" crates, now full.
- **Engine needs:** E19, E21, E22, E30 (carts only).
- **Checkpoints:** the tool store.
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
- **Alternate 1:** blind the camera wall with C and walk the desk ring in the dark of B. **Alternate 2:** stun the operator (he is missed in 60 s; the PA goes quiet). Tool: the noise maker (a placed, timed lure).
- **Memorable:** a guard locked in a spoke behind shutters, radioing for help.
- **Engine needs:** E23, E25, E26.
- **Checkpoints:** the service crawls; the breaker room on the way out.
- **Size:** 40x32, 4 guards + operator + 6 cameras, **L**.

### c3-l3 Lockdown: "your own blackout follows you out"
- **Hook:** sabotage three valves, then escape a plant that seals, steams and goes dark behind you.
- **Layout:** a spine corridor with 3 wings (west pumps, north heat exchangers, east control). Steam vents line the spine. A service flood culvert is the exit. Silhouette: a trident.
- **Signature:**
  - **[remix of c1-l3]** The facility clock as a security clock: 5 steps, each shown before it happens. It rises every 60 s and on noise, and the director picks the order of the consequences.
  - **[new]** Masks: steam blocks sight both ways, and the plant's noise covers steps both ways. Tool: smoke, a mask you carry.
  - Closing each valve kills one wing's lights. The escape runs through your own darkness.
- **Guards and counters:**
  - 6 masked guards (masks narrow their cones, so the side angles are safer).
  - Reinforcements from the lift at step 2.
  - A plant chief with a clipboard (civilian, raises steps).
  - Counters: steam timing, smoke, the service tunnels.
- **Golden path:** west then north then east, each through its quiet tunnel, closing valves in clock gaps; then down the dark spine to the culvert.
- **Alternate 1:** the east control first; the shutter override makes step 4 harmless. **Alternate 2:** loud: steam-blast the spine and run.
- **Memorable:** wing lights dying behind you as you walk to the culvert, while the order sheet on the screen names the hospital district.
- **Engine needs:** E1 (setup), E17 (masks).
- **Checkpoints:** the service tunnels; the north tunnel.
- **Size:** 48x32, 6 + 2 guards + 1 civilian, **L**.

### c4-l1 Guest List: "walk in the front door"
- **Hook:** the first mission where you are meant to be seen.
- **Layout:** a street queue, the entrance with the host's lectern, a grand foyer (symmetric stairs), a cloakroom, a terrace garden (outdoor, hedges, lanterns), the seating-plan room and a staff corridor. Silhouette: a symmetric foyer plus a garden.
- **Signature:** **[new]** crowd blending. Walking inside a moving guest group (3+) hides you from distant eyes. Leaving the group or standing alone in a no-guest zone looks odd. Social stations (take a glass, a cloakroom ticket) [remix of c2-l2].
- **Guards and counters:**
  - The host (knows the list; stops ungrouped arrivals). Counter: arrive inside a group.
  - 2 door guards. Counter: the group.
  - A seating-room guard. Counter: the cloakroom bell lure.
  - Guests (gossip spreads through groups).
- **Golden path:** join a group from the queue, take a glass, cloakroom (guest outfit from an unclaimed ticket), the terrace, swap Veyne's place card to the terrace table during the toast.
- **Alternate 1:** the staff corridor in a waiter's jacket. **Alternate 2:** over the garden wall, then the seating room by its window.
- **Memorable:** walking past the door guard upright, laughing along inside a group.
- **Story beat (opener):** the seating plan lists "Halyard Office · table 9". The Office is at the party, and one chair at table 9 is turned away from the room.
- **Engine needs:** E30 (crowds), E10 (outfit from a pickup).
- **Checkpoints:** the cloakroom.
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
- **Checkpoints:** the gallery; the smoking balcony after the second talk.
- **Size:** 40x36, 2 bodyguards + captain + 4 guards + 20 guests, **L**.

### c4-l3 Encore: "get him alone, then give him back"
- **Hook:** a reverse extraction. Lure Veyne away, hear him out, and get him back before he is missed.
- **Layout:** the stage wing, the rigging gallery, the wine cellar (two levels of racks), the kitchen and service corridors, a car bay at the cellar door. Fireworks over the terrace at the encore. Silhouette: a tangled backstage plus a cellar.
- **Signature:** **[new]** Accident objects (the rigging, a cellar rack): costed, never required, with a lethal and a knockout setting. **[remix of c1-l3]** The facility clock starts when Veyne leaves his routine: after 90 s the bodyguards search, run by the director. **[remix of c2-l3]** A forged call on the stage phone, using c4-l2's intel, sends him to the cellar. **[remix of c3-l3]** The fireworks are a mask.
- **Guards and counters:**
  - Bodyguards. Counter: ring the stage phone when the rear one is checking behind.
  - Stage crew (civilians on cue).
  - Kitchen guard. Counter: the encore fireworks' noise covers steps.
- **Golden path:** place the call, meet in the cellar, Veyne gives the account (the twist), walk him back by the kitchen while the fireworks pull everyone to the windows.
- **Alternate 1:** let him walk back alone and take the car bay out. **Alternate 2 (lethal):** the rigging accident; same fee, the receipt line knows.
- **Memorable:** Veyne straightening his tie and walking into the light first.
- **Engine needs:** E1 (setup), E14 (planted call), E17, E33, E38.
- **Checkpoints:** the rigging gallery; the cellar's lower racks.
- **Size:** 36x30 + a cellar 20x16, 2 bodyguards + 4 guards + crew, **L**.

### c5-l1 Perimeter: "lightning shows everyone"
- **Hook:** a storm over an open yard. Rain hides your steps, and every flash shows the whole yard, you included.
- **Layout:** a fence polygon (angled walls), 4 buildings (guard hut, vehicle shed, generator, drone mast hut), drainage ditches, floodlights, a fence breach to the cell block. Silhouette: an open yard.
- **Signature:** **[remix of c2-l3]** drones become hunters: searchlight cones, they chase a sighting, the director assigns sectors. **[remix of c3-l3]** Rain is a mask that dampens hearing by 40%. **[remix of P and c1-l3]** Lightning is a facility-clock step every 20-40 s (seeded, with thunder as a 1 s warning) that lights everything for a moment. **[new]** Guard knots that need group lures. Tool: the loud gun (costed).
- **Guards and counters:**
  - 4 knots of 2-3 that bicker. Counter: one lure per knot.
  - A fence captain who ignores thrown items. Counter: timing.
  - 2 hunting drones. Counter: the jammer at the mast, ditches, the shed roof.
- **Golden path:** ditches to the generator, cut the floods, reach the mast hut, plant the jammer (drones lose a sector), the fence breach.
- **Alternate 1:** the vehicle shed and roofs. **Alternate 2:** loud: the loud gun is issued; firing raises every knot.
- **Memorable:** a lightning frame with every guard frozen in white, and you, if you were standing.
- **Story beat (opener):** a perimeter notice board shows Tally's description as "the saboteur". The file is public now.
- **Engine needs:** E1, E17, E39, E40, E41.
- **Checkpoints:** the generator house; the vehicle shed roof on the way out.
- **Size:** 64x48, 10 guards + 2 drones, **XL**.

### c5-l2 Cell Block: "you were expected"
- **Hook:** you start in a cell with no kit. The Office's tip-off is the reason.
- **Layout:** two rows of cells around a guard ring, an evidence locker (your kit), a roll-call yard, a medical room (Fenn) and a vehicle tunnel out. Silhouette: a rigid grid.
- **Signature:** Structure: escape-first. The cell door is picked with a found nail, and your kit sits in the evidence locker. **[remix of c1-l3]** A facility-clock roll call every 120 s counts cells, and an empty one raises a tier. **[remix of c3-l2]** The cell banks have two states: open for meals, shut for the count. **[new]** Escort orders [remix of c4-l2: now you lead]: Fenn follows, waits or hides on command, and cannot run for more than 3 s.
- **Guards and counters:**
  - 2 cell guards on a strict count. Counter: put a "body" in your bunk (the blanket roll).
  - The locker clerk. Counter: the phone.
  - A ring patroller. Counter: Fenn can distract by asking for water (a scripted call).
- **Golden path:** pick the cell, blanket roll, evidence locker for the kit, the medical room, Fenn, the vehicle tunnel at the roll-call gap.
- **Alternate 1:** skip the kit and escort bare-handed. **Alternate 2:** a loud breakout; the hunter is glimpsed on the far gantry, a preview.
- **Memorable:** the roll call reaches your cell while you crouch outside its door.
- **Engine needs:** E1, E33 (escort orders), E42.
- **Checkpoints:** the locker room once cleared; the medical room.
- **Size:** 36x28, 4 guards + Fenn, **L**.

### c5-l3 Day Rate (the revisit, plan only): "back by daylight"
Plan entry only (owner Q9): no build before chapter 4. It reuses the built maps harbour-4b, c1-l1 and c1-l2.
- **Hook:** the floor you robbed in chapter 1, at midday, full of staff and sun. The Office's own crew is "auditing" the break-ins, working down a list of your traces.
- **Story beat:** it was always Harbour Street. Fenn's master key sits in the Dead Hours rack with the violet light, the one you stood beside for the log. The Office is being paid to clean up after break-ins it sold. Working proposal; the story team writes the detail and LEDGER.md decides who pays for the "audit".
- **Layout:**
  - Floor 4 (the prologue wing and the open plan joined) and the server floor, linked by the stair.
  - Changed: new partitions in the open plan, the manager's office sealed and taped "for audit", the ops room fitted with a camera, and blinds on every window.
  - Silhouette: the built maps, changed (rule 9).
- **Signature:** no new system; this is the mastery mission.
  - **[remix of P]** Daylight: the windows are the light sources, and the blinds are the switches that make dark. The chapter-1 habit is reversed: you make the shadows.
  - **[remix of c1-l1]** Your chapter-1 traces are evidence (campaign flags, E22). The crew walks to each one, and every trace you left then is a crew stop now.
  - **[remix of c2-l2 and c4-l1]** Day staff in small groups; a borrowed contractor's lanyard.
  - **[remix of c5-l1]** The crew works in pairs (knots).
- **Guards and counters:**
  - The cleanup crew: 3 pairs, polite and methodical, inspecting traces. Counter: their route is your own old trace list, so you know where they go next.
  - Kestle on the day desk (blamed for chapter 1, and sore about it). Counter: a lunch-hour group.
  - A camera in the ops room. Counter: the blinds (daylight glare) or the old glass vantage.
  - Day staff, who report.
- **Golden path:** in with a contractor's lanyard among the lunch crowd. Close the server-floor blinds to darken the hall, read the crew's list from the glass, and take the key from the rack while the crew is at your old Open Plan traces. Out by the front lobby in the lunch-hour crowd.
- **Alternate 1:** erase your old traces before the crew reaches them (the optional objective). It is slower, and it shortens the chapter-5 file.
- **Alternate 2 (loud):** the night-locked ops door, forced, then the east ring.
- **Memorable:** the crew lead holds up the chair you turned in Open Plan and reads it into a recorder.
- **Exit:** the front door at the lunch hour, inside a group. It is new (Cell Block uses a vehicle tunnel, Perimeter a fence breach).
- **Engine needs:** E22, E47, E10, E30, E19.
- **Checkpoints:** the tape library.
- **Size:** the 3 built maps with changes, crew of 6 + Kestle + 8 staff, **M** (cheaper than a new XL map).

### c5-l4 Last Signal: "three exits"
- **Hook:** climb the tower, hold the broadcast for 60 s with one hunter on your trail, then pick the exit that is your ending.
- **Layout:** 4 outdoor decks around a lattice tower (stairs, ladders, a lift cage), the transmitter room at the top, Fenn on the radio. The three ending exits: the broadcast's own maintenance lift (expose everything), the Office's car at the gate (trade the key), the compliance board's boat at the relay jetty (hand it to Veyne's board). Silhouette: four stacked decks.
- **Signature:** **[new]** The hunter [remix of c4-l2: it follows you]: the other Office operative, whose traces you have found since Open Plan (section 1d). Silent and patient, tracks by noise and the last-seen tile, never cheats sight, run by the director with brakes. **[remix of c1-l3]** The 60 s hold-out is a facility-clock setup, with waves as steps. **[remix of c3-l3]** Wind on the decks is a mask. Ending exits are the structure. Full kit.
- **Guards and counters:**
  - The hunter. Counter: silence, misdirection, peek.
  - Reinforcement squads on the stairs at 20 s and 40 s of the hold-out.
  - Drones (now known).
- **Golden path:** the ladders, not the lift; plant noise makers on deck 2; transmit; hide in the cable trough; pick an exit.
- **Alternate 1:** the lift cage (fast and loud). **Alternate 2:** a takedown of the hunter (possible, hard, Fenn talks you through it).
- **Memorable:** the transmission bar filling while the hunter's steps come up the ladder.
- **Engine needs:** E1 (hold-out setup), E17, E44, E46.
- **Checkpoints:** the cable troughs on deck 2; the deck-3 relay hut.
- **Size:** 4 decks of 28x28, hunter + 8 reinforcements + 2 drones, **XL**.

---

## 6. Engine needs in build order (reworked after critic round 3: 48 → 33)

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

The ids are kept from the first list, so older notes still point to the right need. A merged id is listed under the need that absorbed it.

| Id | Need | First mission | Absorbs |
|---|---|---|---|
| E0 | `onObjective` hooks (guard post, lock exit, swap a route) | c1-l2 (open today) | |
| T1 | Trace ledger + "put back" use + a "left as found" star | c1-l1 | |
| CP | Checkpoints: save on first entry to a marked Safe room; caught restarts there; off on Hard | c1-l3 | |
| E1 | **Facility clock** (owner Q7), detailed below the table | c1-l3 | E2 shift change, E3 roll call, E4 van exit, E18 dawn ramp, E27 security clock, E29 zone power-down, E36 missing-person timer, E45 hold-out waves, the roll-call part of E42, the lightning schedule of E39 |
| E5 | Console that opens a door remotely (`triggerFrom`) | c1-l3 | |
| E6 | Multi-floor play: floor switch in render, NPC paths across floors | c2-l1 | |
| E7 | Cross-floor hearing (sound through stair cores and vents; surface factors) | c2-l1 | |
| E8 | Vents (crouch-only crawl portals) | c2-l1 | |
| E9 | Photograph use (a held interact; evidence taken, the item stays) | c2-l1 | |
| E10 | **Social access**: zone tiers, disguise per tier, outfits from a pickup, familiar faces who see through it up close, captain checks, social stations | c2-l2 | E11, E12, E32 |
| E13 | Device chain: terminal → printer, the output is a pickup | c2-l2 | |
| E14 | **Phones**: tap, listen (intel), ring (a remote lure), and a planted call or note that sends a named NPC on a route and back | c2-l3 | E37 |
| E15 | Check-in impersonation (pick a phrase; rules check it) | c2-l3 | |
| E16 | Drone fixed survey line + dock schedule | c2-l3 | |
| E35 | Overheard intel lines (intel-tagged chatter adds to the card) | c2-l3 | |
| E19 | Camera sweep patterns + tamper (turn) + EMP | c3-l1 | |
| E21 | Plant use (place an object that persists) | c3-l1 | |
| E22 | Campaign flags between missions (c3-l1 relay → c3-l2 feeds; c4-l1 card → c4-l3; chapter-1 traces → c5-l3) | c3-l1 | |
| E30 | **Moving cover**: things that move on a track (carts) and groups that walk (guests) hide you; gossip spreads by group | c3-l1 (carts, as a preview) | E20, E31 |
| E23 | Route per circuit state + shutters; a guard shut in waits, then radios | c3-l2 | E24 |
| E25 | Camera feed view on a terminal | c3-l2 | |
| E26 | Operator PA lines (director, braked) | c3-l2 | |
| E17 | **Masks**: volumes that hide sound, sight or both, for both sides. Static, or switched by the facility clock. Wind, rain, plant noise, fireworks and steam are masks; smoke is a mask you carry | c3-l3 (c2-l3's wind is audio only) | E28 steam, the rain part of E39 |
| E33 | **Moving person**: a routine with stops, a formation, follow or lead with orders (escort: follow, wait, hide, stamina) | c4-l2 | E43 |
| E34 | Earshot meter + lose/recover window | c4-l2 | |
| E38 | Accident objects (costed; lethal or knockout) | c4-l3 | |
| E39 | Light pulse: the whole map lit for a frame (lightning), scheduled by the facility clock | c5-l1 | |
| E40 | Hunting drones (searchlight, chase, sectors) | c5-l1 | |
| E41 | Group lure (knots) | c5-l1 | |
| E42 | Captured start: kit stripped, re-equip at a locker | c5-l2 | |
| E47 | Daylight: windows as light sources, with blinds that act as switches | c5-l3 (plan only) | |
| E48 | Opening measures: the `ghost-timing` bot style, a per-run opening-maker counter, the no-blind-window coverage sweep, and gate and `noBlindWindow` tags in the sidecar schema (3a.4) | c2-l1 (soak only; calibrated on c1-l2 and c1-l3) | |
| E44 | Hunter NPC (tracks noise and last-seen, director-run) | c5-l4 | |
| E46 | Ending exits (exit id → ending) | c5-l4 | |

**E1, the facility clock:**
- One ordered list of steps per mission. Missions configure it in data, never in code.
- Each step fires `at` a time or `on` a trigger: an event, noise past a level, or an objective.
- Consequences come from a fixed set:
  - open, lock or unlock a door;
  - swap a route set, with a handover chatter pair;
  - a radio roll call that names the missing;
  - close an exit;
  - ramp the light;
  - cut a zone's power;
  - spawn or remove NPCs (a wave);
  - a light pulse with a warning cue.
- A clock can start on a trigger (a missing person, a hold-out).
- A HUD strip shows the next step ahead of time.

Largest items: E6/E7 (floors), E30 (moving cover and crowds), E33 (moving person) and E44 (hunter). Each is a chapter-sized system and should start a full chapter before its first mission. c1-l3 needs E1 (the facility clock), so it should start as soon as the chapter-1 fixes land.

---

## 7. Owner questions (OQ-1..10 approved 2026-12-17; round 3 approved; OQ-11 closed; OQ-12 open)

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

**Round 3 (owner approved, 2026-12-17)**, from the levels critic (round3-levels.md Q3, Q6, Q7, Q8, Q9) and the story critic (round3-story.md Q5, Q6, Q7):
- The play order is Prologue → Open Plan → Dead Hours (section 3).
- One new system per mission, each reused at least twice later; the stun tools and the masks are merged (section 3).
- One facility clock (section 6, E1).
- Checkpoints in missions over 6 minutes (sections 3c, 5, 8).
- A chapter-5 revisit, c5-l3 Day Rate, in the plan only (section 5).
- An uncounted line on every receipt; the other operative; beats for the chapter openers (section 1d).

Open, for the owner:
- **[OQ-11] Rule 8 break: CLOSED.** Open Plan now plays in the late evening, during the cleaner's shift, and that is built. P, Open Plan and Dead Hours are no longer three night-indoor missions in a row.
- **[OQ-12] Gadget data:** levels/c2-l1.json issues `sleep-dart`, c2-l2 `taser` and c2-l3 `smoke`. The new curve is c2-l1 `stun`, c2-l2 none, c2-l3 none, with smoke in c3-l3. Should the story team change the data and config.json's gadget list? *Recommend YES.*

---

## 8. Flow references and beat sheets (owner, 2026-12-17: "take inspiration from games with a similar flow")

For each mission: 1–3 comparable missions from other games, their beat-by-beat flow and why the pacing works, and what we take. **We take beats and pacing only**, never names, art, layouts or assets. Then our own beat sheet:
- minutes are rough, for a careful first clear on Normal;
- **Peak** marks where the tension tops out;
- **Safe** marks the rooms where the player can stop and plan.
- **Checkpoint** marks the Safe rooms that save the run, in missions over 6 minutes (section 3c).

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
| Escalation | 2–3 | The corridor past Brannock, or lights off. A glimpse only makes Kestle stare (he keeps a 3-tile leash), so the switch is the real key. **Peak:** Kestle gets up. |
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
| Scout | 0.5–1.5 | Glass panes and peeks: the two rhythms crossing at the log; Marrow's printer stop on every other loop is the window. |
| First test | 1.5–2.5 | Into the ring past Pike's pause. **Safe:** the UPS and tape rooms. |
| Escalation | 2.5–3.5 | Fuse or UPS breaker cut: Pike walks to the box, and you get 25–30 s of dark across the metal floor. Or the printer window. **Peak.** |
| Complication | 3.5–4.2 | Log taken. Marrow radios and posts for 45 s at one of 2 spots facing the exit side; Pike stands the service door for 40 s. |
| Exit | 4.2–5 | The ops room's north door is night-locked (a dead-end vantage). Out by the east door and the east ring, or the tape library and the south ring, to the service stairs once Pike moves on. |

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
| Scout | 1–2 | Up the ramp; dark stacks; read Sable's roll call and Teague at the vending machine. The clock strip shows the next steps. **Safe, checkpoint:** the stack aisles. |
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
| Escalation | 3.5–5 | The records terminal past Corwin (kettle lure): file the request. **Safe, checkpoint:** the HR records room once Corwin is pulled. |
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
| Scout | 0.5–2 | The cable ring; find a junction cupboard; first check-in heard. **Safe, checkpoint:** the junction cupboards. |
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
| First test | 1.5–3 | Section 2: ride a cart past three cameras. **Safe, checkpoint:** the tool store. |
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
| First test | 2.5–4 | Switch A; a patrol re-routes; into a crawl. **Safe, checkpoint:** the service crawls. |
| Escalation | 4–6.5 | Console room: wait for the operator's coffee walk; copy the logs as the PA voice talks. **Peak.** |
| Complication | 6.5–8 | Leaving forces the state back: your way in closes. **Safe, checkpoint:** the breaker room. |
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
| Scout | 0.5–2 | The spine; read the steam timing. **Safe, checkpoint:** the service tunnels. |
| First test | 2–4 | West valve: the wing goes dark. Step 1 (cameras). |
| Escalation | 4–6.5 | North valve; step 2 reinforcements from the lift. **Safe, checkpoint:** the north tunnel. |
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
| First test | 3–4.5 | The cloakroom: a guest outfit from an unclaimed ticket. **Safe, checkpoint:** the cloakroom. |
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
| Scout | 1–2.5 | Watch the formation; the rear man checks behind every 15 s. **Safe, checkpoint:** the gallery above. |
| First test | 2.5–4 | Talk 1 at the bar, from behind the bar ring. |
| Escalation | 4–6.5 | Talk 2 on the balcony from the gallery; the captain crosses. **Safe, checkpoint:** the smoking balcony once Veyne moves on. |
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
| Arrival | 0–1 | The dark stage wing; the encore count starts. **Safe, checkpoint:** the rigging gallery. |
| Scout | 1–2.5 | The cellar routes; the kitchen guard; the stage crew's cues. |
| First test | 2.5–4 | Ring the stage phone while the rear bodyguard checks behind. |
| Escalation | 4–6 | The meeting in the cellar; Veyne's twist; the missing-person clock runs. **Safe, checkpoint:** the cellar's lower racks. |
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
| First test | 3–5 | Split knot 1 with a group lure; reach the generator. **Safe, checkpoint:** inside the generator house. |
| Escalation | 5–8 | Floods cut; the drones hunt the dark; cross to the mast hut. **Peak.** |
| Complication | 8–10 | Plant the jammer; a drone sector drops, and the fence captain changes route. |
| Exit | 10–12 | Over the vehicle shed roof (**Safe, checkpoint**) to the fence breach between flashes. |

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
| First test | 2.5–4.5 | Bare-handed to the evidence locker. **Safe, checkpoint:** the locker room once cleared. |
| Escalation | 4.5–7 | The medical room: Fenn. The first escort orders. **Safe, checkpoint:** the medical room. |
| Complication | 7–10 | The roll call finds your cell (if not covered); Fenn must wait while you clear the ring. **Peak.** |
| Exit | 10–12 | The vehicle tunnel at the roll-call gap; the hunter glimpsed on a gantry. |

### c5-l3 Day Rate (about 9 min, plan only)
**Flow references**
- *Hitman (2016), bonus contracts on a known map.*
  - Flow: the same place, a new time of day and a new crowd; the routes you learned half work; find the new gap.
  - Why it works: the player's own knowledge is the tool, and the changes show how much they learned.
- *Dishonored 2, a district revisited after it changed.*
  - Flow: you come back to a place you shaped; your earlier choices are visible in it.
  - Why it works: the world remembers, so the player's history becomes the level.
- **We take:** a known map with new rules, and your own earlier traces as the route the enemy walks.

| Beat | Min | What happens |
|---|---|---|
| Arrival | 0–1 | Out of the lift into a busy lobby at midday; a contractor tapes off the office you robbed. **Safe:** the lobby crowd. |
| Scout | 1–2.5 | Read the crew's list through the glass: they are walking your chapter-1 traces in order. |
| First test | 2.5–4 | Down to the server floor inside a staff group; close the blinds to make the hall dark. **Safe, checkpoint:** the tape library. |
| Escalation | 4–6 | The rack with the violet light while the crew is upstairs at your Open Plan traces. **Peak:** the crew lead turns back early. |
| Complication | 6–7.5 | Kestle comes down the stair, sore about chapter 1; the optional erase calls you back to an old trace. |
| Exit | 7.5–9 | Out through the front lobby in the lunch-hour crowd. |

### c5-l4 Last Signal (about 15 min)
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
| Scout | 1–3 | Decks 1–2 by ladder; set noise makers. **Safe, checkpoint:** the cable troughs. |
| First test | 3–6 | Deck 3 past drones; the hunter's first pass. **Safe, checkpoint:** the deck-3 relay hut. |
| Escalation | 6–10 | Transmitter room: start the broadcast. 60 s hold-out; waves at 20 s and 40 s. **Peak.** |
| Complication | 10–12 | The broadcast ends and the hunter is between you and the stairs. |
| Exit | 12–15 | Three exits light up. Walk to one: that is the ending. |

---

## Changes

- 2026-12-17, mission director (owner difficulty direction for chapters 2-5): section 3a gains 3a.1-3a.5. Per-chapter targets: timing-only gates 60% → 30% → 0% from chapter 4; minimum opening-makers on a ghost route 1-2, 2-3, 3-4, 4-6; no-blind-window zones 1, 2, 3, 4; body discovery 90 s → 20 s; found dark 50% → 10%. One forced opening per mission for c2-l1 to c5-l4, an opening-maker catalogue (O1-O33), a bot-soak measure (M1-M7, with the new `ghost-timing` style), and a forge request (19 new assets, 5 new states). Engine need E48 added to section 6. The one-system and one-tool rules, the 3c bands and the ghost win-time rule are unchanged.
