# Eight missions for Ghost Ledger, built on proven structures

Game designer and level designer, 2026-12-16. Each mission takes the **structure and the fun** of a studied mission (`STUDY.md`) and rebuilds it as an original Ghost Ledger contract. Nothing is copied: no names, characters, layouts or art. Missions sit in the existing campaign slots (`content/story/CAMPAIGN.md`, `content/story/levels/*.json`) and keep their objectives and star kinds where those are already written; changes are marked **proposal**. Placement rule ids (RT-, G-, D-, ...) refer to `PATTERNS.md`.

Cast names already in the level briefs are reused. New minor names are placeholders for the narrative lead.

Legend for room roles: spawn, hub, chokepoint (ck), safe, overlook (ov), loop, objective (obj), service (svc), reward (rw), exit.

---

## M1. Dead Hours (c1-l2): "the lights are yours"

- **Borrowed structure:** Mark of the Ninja's light play (breaking a light is a tool and a lure) and Shadow Tactics' lure-into-trap combo. One small, screen-sized building where light is the whole puzzle.
- **Story fit:** Harbour Street, server floor. Take the access log from the server rack; leave by the service stairs. Teaches fuse box and lights, vision cones, throw noise (as written).
- **Map:** 28x20, 1 floor, 8 rooms.

| Room | Role | Notes |
|---|---|---|
| Service stair landing | spawn, exit B | glass door gives a view of the corridor patrol (R-SP2) |
| North corridor | loop | ring with the south corridor; dark pocket at the east end |
| Open desks (12x8) | hub | lit, 4 desk rows, 1 printer, light switch by the west door |
| Plant room | svc, safe | the **fuse box** (circuit: desks + server corridor lights); cabinet |
| Server corridor | ck | Marrow's post faces it |
| Server room | obj | 2 entries: main door (Marrow) and a raised-floor crawl from the plant room (clever) |
| Break room | rw | kettle (timed device), cabinet, optional note |
| Main stair | exit A | lit; Pike's route passes it every cycle |

- **Routes to the server room:**
  - Quiet: north corridor along the dark pocket, wait for Pike's 27 s loop, cross the desks crouched behind rows (max 2 tiles open), reach the server corridor when Marrow glances away (window 5 s of 12).
  - Clever A (light): switch the desks off at the west door; Pike walks to the switch to relight it; you pass behind him in the dark. Clever B (fuse): pull the fuse in the plant room: the server corridor goes dark for 25 s and Marrow walks to the plant room to fix it; take the crawl or the main door.
  - Loud: straight down the main corridor past Marrow; knockout (issued here) and hide him in the plant room cabinet (6 tiles).
- **Guards:** Marrow (post, glance every 12 s; veteran, ignores the first throw by design to teach the difference), Pike (patroller, 27 s loop through desks and both corridors, jumpy: investigates every noise).
- **Lures (distraction moments):**
  - Throw noise into the desks: Pike walks to the noise, 5 tiles off his line (D-3), into the dark pocket by the printer (D-6). The Mark of the Ninja moment: one ring on screen, one guard pulled into the dark.
  - Desk light switch: Pike relights; the switch corner is DIM when off (D-8).
  - Fuse box: Marrow leaves his post for 25 s (D-9): the "the building is yours" moment.
  - Kettle in the break room (timed, 10 s): pulls Pike off the north corridor during the escape.
- **Info:** whiteboard "Fuse 3 trips if you look at it", Marrow's chatter about the plant room, a sticky note on the crawl hatch.
- **Escape change (RT-3):** taking the log makes the rack beep; Marrow turns to face the server room for 20 s; the crawl or the dark become the way out.
- **Optional (proposal, none written):** read the night shift rota on the break room terminal (8 tiles off the quiet route) for a hint used in c1-l3.
- **Stars:** finish; nonLethal; ghost (as written). Par about 2.5 min.
- **Systems needed:** light switch lure reaction (guard relights), fuse box fix reaction, timed device (kettle), crawl (vent) between plant and server room, throwable noise radius ring. **Missing:** lure-device asset type, "relight/fix" NPC task.

---

## M2. Records Vault (c1-l3): "the desk that opens everything"

- **Borrowed structure:** Thief II "Shipping and Receiving" (a central control room opens the lockboxes; choose your targets) plus the bank-job shape (a vault with a time lock opened from a security desk).
- **Story fit:** records wing, take the ledger from the vault, out through the loading dock; optional memo in the manager's desk; teaches take-down, carry and hide a body, uniform (as written).
- **Map:** 32x24, 1 floor, 11 rooms in two rings: an outer ring of archive rooms around an inner ring (security desk, vault anteroom, vault).

| Room | Role | Notes |
|---|---|---|
| Loading dock | spawn, exit A | crates for cover; dock door is the exit |
| Archive rooms A-D | loop, rw | shelving aisles (tall props, great cover); each archive has a locker |
| Security desk | hub, clever target | Lowell at the desk; a console that releases the vault's inner gate |
| Supervisor's office | rw | the optional memo; Sable's coat (uniform) on a hook |
| Vault anteroom | ck | Sable's post |
| Vault | obj | 2 entries: front gate (from anteroom) and a records chute from archive C (crawl) |
| Staff lift | exit B | needs the uniform to use without a fill |

- **Routes to the vault:** quiet: the outer archive ring, then the records chute from archive C (dark, slow). Clever: get Lowell off the desk and press the gate release, then the front gate while Sable is on her round. Loud: knock out Teague in an archive aisle, take his outfit, walk past Sable (disguise near fill at 0.13).
- **Guards:** Sable (post at the anteroom, steps out to check the desk every 40 s), Teague (sweeper through all four archives, 60 s), Lowell (desk post, faces the corridor, civilian-like but a guard).
- **Lures:** Lowell's desk phone rings when the player uses the archive B phone (remote lure, D-11): Lowell walks 6 tiles to the filing wall to find the extension list, 10 s window at the console. A paperclip box throwable in archive A pulls Teague into an aisle dead-end (takedown nook, cabinet 4 tiles away: the lesson of this level).
- **Info:** Sable's check-in on the radio says the release code is "the day number" (overheard); the date is on the dock's delivery board.
- **Escape change:** the vault's gate re-locks behind you and Sable's next check finds it moved: she becomes a patroller of the anteroom for 60 s.
- **Optional:** memo in the supervisor's desk (10 tiles off the quiet route, in Sable's check line).
- **Stars:** finish; nonLethal; ghost (as written).
- **Systems needed:** remote phone lure, console that opens a door (interact + circuit), uniform on a hook (pickup), crawl. **Missing:** remote trigger link (`triggerFrom`), guard "check the desk" schedule (routine with stops).

---

## M3. Dress Code (c2-l2): "the busiest room is the safest"

- **Borrowed structure:** Dishonored's masked party (social level, many entries, deduce which of three similar people is the one) and Hitman's space taxonomy (public, staff, restricted, private).
- **Story fit:** Tidewell HR floor during a late leaving-drinks for a retiring clerk. Reach the HR records office, take the staff roster, out by the staff lift; optional: borrow a lanyard from the badge desk (as written). **Proposal:** three HR managers keep a roster copy; only one copy is current (the signed one); the clues say which.
- **Map:** 2 floors of 32x24 (HR floor + a mezzanine of offices).

| Room | Access | Role |
|---|---|---|
| Lift lobby | public | spawn |
| Leaving-drinks lounge (14x10) | public with lanyard | hub; 8-10 civilians in small groups, a buffet table, music |
| Badge desk | staff | the optional lanyard; Bell works it |
| HR open plan | staff | loop; managers' offices off it |
| Three managers' offices | private | obj candidates; each has a roster copy |
| Records office | restricted | obj (final) |
| Print and post room | staff | svc; connects to the mezzanine stair |
| Mezzanine walkway | staff | ov: glass rail looks down on the lounge and the three office doors |
| Staff lift | staff | exit A |
| Fire stair | private | exit B (alarmed door: opening it raises alert, not a fail) |

- **Routes:** quiet (no lanyard): print room, mezzanine, drop to the records office by the internal stair; long, through 2 chokepoints. Clever: take a lanyard, walk through the lounge in plain sight; the captain is the threat (questions within 4 tiles). Loud: the fire stair door and a taser.
- **Deduction (the Dishonored moment):** clues to the current roster: the retiree's speech mentions "the one who signs in green ink"; a pen in one office is green; the guest book at the lounge has the managers' names and room numbers. Seed picks which manager (3 candidates, I-4). Wrong copies are not fail: they are "out of date" and cost time.
- **Guards and civilians:** captain (roams lounge, HR plan, badge desk; 90 s cycle), 2 guards (one post at the records office, one patroller on the mezzanine), civilians Quill (wanders lounge to buffet to smoking balcony, 60 s) and Bell (badge desk post), 6 guests in groups.
- **Lures:** coffee machine in the HR kitchen (triggered device, 6 tiles from the records post); a "car alarm in the car park" PA chime from the reception mic (remote, pulls the captain's attention to the window, not his feet, G-K3); a spilled drink at the buffet (bait: a guest calls a guard over).
- **Info:** speech (overheard on a 45 s loop), guest book, green pen, Bell's chatter about who is in late.
- **Escape change:** the speech ends; guests move to the lift lobby, which becomes crowded (cover for lanyard players, witnesses for the rest).
- **Stars:** finish; nonLethal; ghost incl. disguise never blown (as written).
- **Systems needed:** zone access (public/staff/restricted), civilians in groups with routines, PA remote lure, seeded choice among 3 candidates, overheard intel lines. **Missing:** zone access tiers, seeded item placement, guest group behaviour, overheard intel trigger.

---

## M4. Switchboard (c2-l3): "listen at the lines"

- **Borrowed structure:** Thief II "Eavesdropping" (a key's location randomised among many spots and found by listening) and Hitman's remote distractions (radios, phones).
- **Story fit:** switch room and roof pad; reach the switch room, read the approval line log, escape from the roof pad; optional: tap 2 phone lines; operator Merrin must be called in on schedule; one patrol drone on the roof (as written).
- **Map:** 2 floors of 32x24: the switch floor and the roof.

| Room | Role | Notes |
|---|---|---|
| Plant stair | spawn | |
| Cable corridor | svc | long, dark, ring around the floor |
| Junction cupboards (5) | rw | each can hold the log's door code (seeded) and a line tap point |
| Operator's room | hub | Merrin's desk with a phone board |
| Switch room | obj | 2 entries: main door (keypad) and a cable duct |
| Guard lounge | ck | 2 guards, a radio |
| Roof pad | exit A | drone sweeps it (cone 40 deg, 5 tiles) |
| Roof plant hut | exit B route | a ladder down to a lower roof |

- **Routes:** quiet: cable corridor, duct into the switch room (code not needed). Clever: tap a line at a junction cupboard, overhear the keypad code (seeded among the 5 cupboards), use the main door. Loud: wait for Merrin's check-in call, knock him out after it (so no missed check-in for 2 minutes), take his key.
- **The check-in clock:** Merrin calls the lounge every 2 minutes. Knocking him out means the next missed call sends a guard to look (a soft timer the player can see on the phone board).
- **Lures (Hitman moment):** call the guard lounge from any tapped line: one guard walks 7 tiles to the lounge phone (remote, D-11). Switch on the lounge radio: the second guard turns it down, 4 s. On the roof, open the plant hut door: the drone turns to check it (bait for overhead observers).
- **Info:** the code is said on the line you tap; a sticky note in the duct says "duct 2 to switch"; Merrin's chatter about "line nine rings and nobody speaks" (existing chatter pool).
- **Escape change:** reading the log trips an "approved: auto" print-out in the operator's room; Merrin goes to the printer and then calls the roof: the drone switches to a tighter sweep.
- **Stars:** finish; noAlarm; allOptional (tap 2 lines) (as written).
- **Systems needed:** phones and calls (planned C10), seeded code location among 5, check-in timer, drone reacting to bait. **Missing:** phone-line remote lure, seeded placement, check-in behaviour.

---

## M5. Control Room (c3-l2): "the building is a machine"

- **Borrowed structure:** Dishonored 2's Clockwork Mansion: the building reconfigures (levers), a behind-the-walls route, a vista at the start, the antagonist's voice on the intercom, an elite guard you can study safely, a non-lethal power puzzle hinted by a chalkboard.
- **Story fit:** facility under the tower, control room; teaches camera operator, terminals and hacking (as planned). Objective (proposal): put the operator's console into maintenance mode and copy the schedule file; escape.
- **Map:** 40x30, 1 floor plus a service level of crawls behind every room (drawn as narrow 1-tile service corridors on the same floor).

| Room | Role | Notes |
|---|---|---|
| Arrival gantry | spawn, ov | glass wall looks over the whole control hall (vista first) |
| Control hall (16x10) | hub | 3 desks of operators, a camera wall, the operator voice |
| Circuit room | clever target | 3 breaker levers: A shutters, B lights, C cameras |
| Shutter corridors | ck | security shutters (doors on circuit A) rearrange which rooms connect |
| Test bay | teach | a dormant security drone; a lever wakes it in a glass room to study |
| Service crawls | svc | behind every room; access panels in 5 places |
| Operator's console room | obj | 2 entries: hall door and a crawl panel |
| Freight lift | exit A | |
| Cooling stair | exit B | |

- **Reconfiguration (the Clockwork moment):** circuit A has two states. State 1 opens the west shutters and closes the east ones; state 2 the reverse. Each state makes a different quiet route and moves two guard patrols (their routes are tied to which corridors are open). Circuit B darkens the hall's south half. Circuit C blinds the camera wall for 20 s, but the operator notices after 10 s and sends a guard.
- **Routes:** quiet: service crawls (slow, 3 panels, one passes a camera blind strip). Clever: switch circuit A to the state that opens the short corridor, walk in behind the hall desks while circuit B is dark. Loud: cross the hall in the open, accept a camera call, dart the operator.
- **Guards and observers:** 4 guards (2 patrollers bound to shutter states, 1 post at the console room, 1 sweeper), 3 cameras, the camera operator (civilian-like, raises camera calls), 1 dormant drone (wakes on alert only).
- **Lures:** a printer jam at the hall printer (6 tiles from the console post); a coolant hiss valve in a crawl (device, 5 tiles radius, heard by the sweeper); lock a lured guard in a shutter corridor by flipping circuit A behind him (non-lethal removal: a 60 s trap, the light-wall trap borrowed as a door trap).
- **Info:** a chalkboard in the circuit room showing the two shutter states; the operator talks to "the visitor" over the PA once you are seen on a camera (voice of the level).
- **Escape change:** copying the file puts circuit A into a forced state for 60 s: your entry corridor is now closed; the other exit is open.
- **Optional (proposal):** read the night supervisor's terminal (shows guard schedules: the Invisible Inc intel console).
- **Stars (proposal):** finish; noAlarm; time.
- **Systems needed:** circuits driving doors and cameras (exists: Circuit, Fuse), patrol routes switched by door state, operator calls, crawls, PA lines. **Missing:** route-per-circuit-state, door trap (close and lock a corridor with a guard inside), operator PA lines.

---

## M6. Lockdown (c3-l3): "the clock is the guard"

- **Borrowed structure:** Invisible, Inc.'s security level (rises with time and noise, few steps, each consequence shown ahead), its side safes that tempt greed, and its always-marked exit.
- **Story fit:** facility coolant plant; sabotage; teaches lockdown and pacing under pressure (as planned).
- **Objective (proposal):** close 3 coolant valves (any order) and leave. Optional: crack up to 3 maintenance safes (each holds intel for chapter 4).
- **Map:** 48x32, 1 floor; 3 valve rooms spread east, west and north; exit lift in the south, always marked.
- **Security clock (proposal, PATTERNS E-6):** 5 steps. It rises one step every 60 s, and one more on a body found, a camera call or a valve closed loudly.

| Step | Consequence (shown on the HUD before it happens) |
|---|---|
| 1 | 2 more cameras switch on |
| 2 | 1 extra patrol from the lift |
| 3 | north valve room door locks (code bypass in its control panel) |
| 4 | lockdown: shutters seal for 120 s; service tunnels stay open |
| 5 | all guards wary for the rest of the mission |

- **Routes per valve:** each valve room has a quiet entry (tunnel), a clever entry (keycard from the shift office, or a code), and a loud one (main door past a post).
- **Guards:** 6 + reinforcements, 4 cameras rising to 6.
- **Lures:** steam release valves (device: loud, 6 tiles, pulls 2 guards: group lure), a radio in the shift office, fuse box for the north wing cameras.
- **The greed moment:** safes sit 10-20 tiles off the route with a 6 s crack time; each costs about half a clock step.
- **Escape change:** after the third valve the plant alarms (step +1) and the exit path gains a guard.
- **Stars (as planned):** finish; noAlarm with allow 1 (the first alarm is free, the C3-L3 variant); time.
- **Systems needed:** alarm steps with data-driven consequences, lockdown with service bypass (exists in part: lockdown, codes), HUD "next step". **Missing:** time-driven security clock, step consequences as data, crack-time interact.

---

## M7. Schedule (c4-l2): "the target walks a loop"

- **Borrowed structure:** Hitman's Sapienza and the fashion-show mission: a public ring around a guarded core, outfits as access tiers, a target whose routine passes several hooks, an overhead rig accident, and leads (opportunities) found by overhearing.
- **Story fit:** gala hall, wine room; get compliance chief Veyne alone, ideally alive (chapter 4 task); VIP schedule, bodyguards (as planned).
- **Objective (proposal):** isolate Veyne and either capture him (non-lethal: take him to the wine cellar door where Lantern's car waits) or eliminate him; recover his order book.
- **Map:** 48x40, 2 floors: ground (foyer, ballroom, bar, kitchens, wine room) and mezzanine (gallery, private study, lighting gallery).
- **Rings:** public foyer and terrace (free) > guest ballroom and bar (guest outfit) > staff kitchen and service corridor (staff outfit) > security and private study (restricted) > Veyne.
- **Veyne's loop (90 s, 4 stops):** ballroom speech spot > bar (a drink) > balcony (a call) > private study (signs papers) > back. Each stop is a hook:
  - Bar: swap his drink (staff outfit) so he leaves for the restroom alone.
  - Balcony: ring his phone from the lobby phones: he steps further out of the bodyguard's view.
  - Study: one bodyguard waits outside; the study has a service door.
  - Speech: the lighting gallery above the stage has a rig; cutting its fuse blacks out the ballroom for 20 s (non-lethal capture window) or drops the rig (lethal accident).
- **Leads (Hitman opportunity, optional guide):** overhear 3 conversations: the bartender's (drink swap), the stage technician's (rig fuse), the assistant's (study door code). Each adds a lead to the HUD the player can follow or ignore.
- **Guards and crowd:** 2 bodyguards (shadow Veyne at 3 and 6 tiles), captain of security, 5 guards, 20-30 guests in groups, 6 staff.
- **Lures:** bar glasses (throwable), a staged spill, lobby phones (remote), the champagne tower (group lure: a crash pulls 3 staff and a guard).
- **Escape change:** once Veyne is missing for 30 s, the bodyguards start a search and the security captain locks the terrace; the cellar and the kitchen yard stay open.
- **Stars (proposal):** finish; nonLethal incl. capture flag (approved variant); allOptional (order book + one lead completed).
- **Systems needed:** VIP routine with hooks, bodyguards, crowd groups, outfits by zone, leads from overheard lines, rig accident, capture and escort. **Missing:** VIP routine hooks (reaction to drink, phone), crowd groups, leads UI, capture-escort, accident object.

---

## M8. Perimeter (c5-l1): "untie the knots"

- **Borrowed structure:** Shadow Tactics' open camp: guard knots that cover each other, watchtower eyes (here drones), a bait item that moves a whole group, heavy guards that ignore lures; Thief's "Life of the Party" approach act with side break-ins.
- **Story fit:** relay station, fence line; reach the cell block entry; teaches drones (as planned).
- **Map:** 64x48, outdoor yard with 4 buildings (guard hut, vehicle shed, generator house, comms hut) inside a fence, 1 floor plus 2 roofs reachable by ladders.
- **Structure:** 5 knots (2-3 guards each) on the yard, 2 patrol drones on fixed loops (overhead: crates do not hide you from them), a captain who walks the fence (ignores throwables). Quieter paths between knots: shadow of buildings, culverts, roofs.
- **Routes to the cell block door:** quiet: west culvert, generator house roof, drop behind knot 4. Clever: kill the yard lights at the generator house (fuse, 30 s dark) and cross the open centre. Loud: cut through the vehicle shed and take down knot 3 one by one after a split lure.
- **Lures (the knot moment):** a dropped radio in the open yard (bait item, group pull 3: "if one sees it, they all go"), the generator's overload switch (pulls 2 guards and a drone), a ringing hut phone (pulls 1). Each knot has exactly one lure that splits it (G-N2).
- **Side break-ins (optional):** comms hut (intel: drone schedules for c5-l2), vehicle shed (a sleep dart refill stash).
- **Escape change:** this mission ends at the cell block door; the "escape" is the next mission. At the door, a drone switches to a tight orbit around it: the last 10 tiles need the drone schedule from the comms hut or a well-timed dash.
- **Stars (proposal):** finish; ghost; allOptional.
- **Systems needed:** drones (planned), group lure, captain ignoring throwables, outdoor light circuits, ladders between floors. **Missing:** bait item with group pull, knot awareness (a guard notices a missing partner).

---

## One-line list

| # | Mission (slot) | Borrowed from | One line |
|---|---|---|---|
| M1 | Dead Hours (c1-l2) | Mark of the Ninja, Shadow Tactics | A small server floor where switches, a fuse box and one thrown noise carve the dark route. |
| M2 | Records Vault (c1-l3) | Thief II Shipping and Receiving, bank job | A ring of archives around a security desk whose console opens the vault; phone lures and your first takedown. |
| M3 | Dress Code (c2-l2) | Dishonored Lady Boyle's party, Hitman spaces | A leaving-drinks on the HR floor; walk the crowd with a lanyard and deduce which manager holds the current roster. |
| M4 | Switchboard (c2-l3) | Thief II Eavesdropping, Hitman phones | Tap lines to overhear a seeded code; phone calls are your lures; a drone on the roof. |
| M5 | Control Room (c3-l2) | Dishonored 2 Clockwork Mansion | Three breaker levers reshape the corridors, patrols and cameras; crawls behind every wall. |
| M6 | Lockdown (c3-l3) | Invisible, Inc. | Three valves under a security clock with known steps; safes tempt you to stay. |
| M7 | Schedule (c4-l2) | Hitman Sapienza and the show mission | A gala in rings of access; the target's 90 s loop passes four hooks, including a rig over the stage. |
| M8 | Perimeter (c5-l1) | Shadow Tactics camp, Thief rooftops | Untie five guard knots in a yard watched by drones; one bait item moves a whole group. |

## Missing or tweaked systems (summary)

| System | Needed by | State today | Proposed change |
|---|---|---|---|
| Hearing | all | planned (C09 hearing slice) | must ship before any lure work |
| Lure devices (printer, phone, radio, kettle/clock, coffee, PA) | M1-M8 | printers are props | one `lure` asset type with kind, radius, duration, reset, triggerFrom |
| Throwable pickups | M1, M2, M7 | throw noise exists, free | pickups with stacks (coin, clip box, mug), visible landing preview |
| Guard "fix it" tasks (relight, reset fuse, answer phone, turn off radio) | M1, M2, M4, M5 | not present | NPC task targets on devices; ai-spike decides the behaviour |
| Remote triggers | M2, M3, M4, M7 | not present | `triggerFrom` link (phone to phone, terminal to printer, mic to PA) |
| Seeded placement (code, current roster) | M3, M4 | not present | `candidates[]` on items and codes, picked by the level seed |
| Overheard intel lines | M2, M3, M4, M7 | chatter pools exist (mood only) | `intel` tag on chatter lines + "heard" event that adds to the contract card |
| Zone access tiers | M3, M7 | disguise exists | `zone.access` public/staff/restricted/private |
| Routes bound to door/circuit state | M5 | circuits and fuses exist | route variants per circuit state |
| Door trap (lock a guard in) | M5 | doors lock | guard reaction to being locked in (wait, then radio) |
| Security clock with data steps | M6 | alarm calm/alert/lockdown | optional per-level clock, 4-6 steps, consequences as data, HUD "next" |
| VIP routine with hooks, bodyguards | M7 | planned C10 | stops with interactable hooks |
| Group lure, knot awareness | M8 | not present | `groupPull`; guard notices a missing partner after N s |
| Feats (3 per mission) | all | not present | score-only challenges, see FUN.md |
| Player route tags in the map | all | NPC routes exist | `routes.player[]` with kind, for validator and bots |
