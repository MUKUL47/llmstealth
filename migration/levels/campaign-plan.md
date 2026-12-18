# Campaign plan: 17 missions

Source: `team/missions/CAMPAIGN-BIBLE.md` (owner approved all 10 recommendations and the round 3 changes, 2026-12-17), `content/story/LEDGER.md`, `content/story/CAMPAIGN.md`, `content/story/campaign.json`, `content/story/levels/c1-l3.json`, `c2-l1..l3.json`; DESIGN.md "Mission plan round 3", "Round 3 levels", "Round 3 story".

Status: 4 built (prologue, c1-l1, c1-l2, c1-l3 Records Vault; see levels/c1-l3-records-vault.md), 3 written without maps (c2-l1..l3), 10 planned (chapters 3-5, including the plan-only revisit c5-l3 Day Rate). No separate critic round 4: the Records Vault (c1-l3) build gets its own 6-critic loop, stricter again, which also re-checks the built levels.

Difficulty (CAMPAIGN-BIBLE 3a, 2026-12-17): from c2-l1 every mission has one forced opening that timing alone cannot pass, with a minimum count of opening-makers on the ghost route (1-2 in chapter 2 rising to 4-6 in chapter 5). The per-mission table, the 32-entry opener catalogue and the measures are in systems/difficulty.md.

Owner rules:
- Every mission is unique (hook, setting, structure, cast, opening, exit). "Unique" lives in the space, cast, structure and twist, not in a fresh mechanic every time.
- Round 3: each mission teaches at most one new system and hands over at most one new tool; every system returns in at least 2 later missions with a named twist (only the last chapter's escort and hunter are exempt). At most one safe preview per mission.
- Merged: the sleep dart and taser are one **stun** tool; wind, rain, plant noise, fireworks, steam and smoke are one **masks** system; all timed pressure is one data-configured **facility clock** (E1). Cut: door camera, radio jammer, melee.
- Missions over 6 minutes get 1 checkpoint at a Safe room (2 at 10 minutes or more); none on Hard.
- Money amounts and routes belong to LEDGER.md.

## The 17 missions (play order)

| # | Mission | Setting and space | Objective | New system (max 1) | Tool | Map size (m) | NPCs | Length | Checkpoints | Build effort |
|---|---|---|---|---|---|---|---|---|---|---|
| P | Carbon Copy | Harbour St floor 4, manager's wing, night | steal + optional read | core grammar (tutorial): move, crouch, peek, doors, keycard, cones, one light-switch lure | (one coin) | 24 x 16 | 2 guards (one on a leash), 1 civilian | about 4 min | none | built |
| 1-1 | Open Plan | same floor, open-plan wing, late evening (cleaner's shift) | copy and put back (no trace) | traces and witnesses (trace ledger, "left as found") | lockpick | 28 x 18 | 1 cleaner | about 5 min | none | built (rework pending) |
| 1-2 | Dead Hours | Harbour St server floor, night | steal, out another exit | power circuits and the fixer window | knockout | 30 x 18 | 2 guards | about 5 min | none | built (round 3 retune) |
| 1-3 | Records Vault | basement stacks + loading dock yard, before dawn | steal in a timed window | facility clock, first setup: shift change, roll call, 04:00 time lock, the van at 04:10 | | 36 x 26 | 3 guards, 1 civilian (van driver) | about 7 min | the stack aisles | M |
| 2-1 | Stairwell | Tidewell annex: stair core + 3 thin floors, vents, evening | photograph 40 slips in place | floors: stair sound up and down, vents | stun | 3 floors of 20 x 14 | 2 guards, 1 civilian | about 6 min | none | M |
| 2-2 | Dress Code | Tidewell HR floor, staff working late | plant a fake request, collect the printout | social access: lanyard pass, access tiers, familiar faces, captain checks, social stations | | 34 x 24 | 2 guards, 1 captain, 7 civilians | about 8 min | HR records room | L |
| 2-3 | Switchboard | switch floor + open roof at dawn, drone pad | eavesdrop + impersonate | phones: tap, listen, ring as a lure, answer a check-in (preview: drone on a fixed line) | | 32 x 24 + roof 28 x 20 | 2 guards, operator, drone | about 8 min | junction cupboards | L |
| 3-1 | Camera Alley | cable gallery under the tower, linear tunnel, carts | plant a relay tap | cameras: sweep rhythms, tamper (preview: moving cover, carts) | EMP | 64 x 18 | 2 technicians, 12 cameras | about 8 min | tool store | M |
| 3-2 | Control Room | round control hall with shutters (arcs) | steal data at the operator's console | layout states: breakers move shutters, routes and cameras | noise maker | 40 x 32 | 4 guards, operator, 6 cameras | about 10 min | service crawls; breaker room | L |
| 3-3 | Lockdown | coolant plant, three wings, steam | sabotage 3 valves, then escape | masks: steam blinds and plant noise covers, both sides; the clock rises on noise | smoke | 48 x 32 | 6 masked guards + 2 reinforcements, 1 civilian | about 10 min | service tunnels; north tunnel | L |
| 4-1 | Guest List | gala arrival: street queue, foyer, terrace garden, crowd | swap Veyne's place card, take a guest outfit | crowds: walk inside a guest group, gossip spreads by group | | 44 x 36 | 4 staff/guards, 20 guests | about 9 min | cloakroom | L |
| 4-2 | Schedule | ballroom, bar ring, mezzanine gallery | tail Veyne, overhear 3 conversations | moving person: routine with stops, earshot, bodyguard formation, recovery window | silenced pistol | 40 x 36 | 2 bodyguards, captain, 4 guards, 20 guests | about 10 min | gallery; smoking balcony | L |
| 4-3 | Encore | backstage, wine cellar, service corridors, fireworks | isolate Veyne, hear him out, put him back | accident objects (costed, lethal or knockout); the clock starts when Veyne is missed | | 36 x 30 + cellar 20 x 16 | 2 bodyguards, 4 guards, crew | about 10 min | rigging gallery; cellar lower racks | L |
| 5-1 | Perimeter | relay station yard, outdoor, storm at dusk | reach + plant a jammer | guard knots that need group lures; drones hunt; rain is a mask (-40% hearing); lightning is a clock step every 20-40 s | loud gun | 64 x 48 | 10 guards, 2 drones | about 12 min | generator house; vehicle shed roof | XL |
| 5-2 | Cell Block | station cell block, rigid grid, harsh light | escape first, then rescue and escort Fenn | escort orders (follow, wait, hide); start captured with the kit stripped | (get kit back) | 36 x 28 | 4 guards + Fenn | about 12 min | locker room; medical room | L |
| 5-3 | Day Rate (plan only) | Harbour St by day, floor 4 + server floor rebuilt "for audit", staff at work | retrieve Fenn's master key from the Dead Hours rack; optional: erase your own chapter-1 traces | none: mastery. Daylight (blinds are the switches), your old traces are evidence, day staff, the crew works in pairs | | the 3 built maps, changed | Office cleanup crew of 6 (3 pairs), Kestle on the day desk, 8 staff, a camera | about 9 min | tape library | M |
| 5-4 | Last Signal | broadcast tower, 4 outdoor decks, wind | hold a 60 s broadcast, then pick one of 3 exits (endings) | the hunter: the other Office operative, tracks by noise and last-seen, director-run; hold-out waves as clock steps | full kit | 4 decks of 28 x 28 | hunter, 8 reinforcements, 2 drones | about 15 min | deck-2 cable troughs; deck-3 relay hut | XL |

Build effort (levels team, after engine needs land): S about half a day, M 1 day, L 2 days, XL 3+ days. Day Rate is cheaper than a new map because it reuses the 3 built maps; no build before chapter 4.

## Where each system comes back

| System | First | Comes back |
|---|---|---|
| Light lure | P | c1-l2 (wing-wide), c1-l3 (a breaker pulls the desk guard), c3-l3 (your own blackout follows you), c5-l1 (lightning), c5-l3 (daylight: blinds make the dark) |
| Traces and witnesses | c1-l1 | c2-l2, c3-l1 (maintenance finds a tampered camera), c5-l3 (your chapter-1 traces are evidence) |
| Power circuits | c1-l2 | c1-l3, c3-l2, c3-l3 (zone by zone), c5-l1 (generator floods) |
| Facility clock | c1-l3 | c2-l3 (check-in cycle, dawn), c3-l3 (rises on noise), c4-l3 (missing-person timer), c5-l1 (lightning), c5-l2 (roll call), c5-l4 (hold-out waves) |
| Floors | c2-l1 | c3-l1 (ladders), c4-l2 (gallery), c4-l3 (two-level cellar), c5-l4 (decks) |
| Social access | c2-l2 | c4-l1 (guest outfit), c4-l2 (waiter), c5-l3 (day staff) |
| Phones | c2-l3 | c3-l2, c4-l2 (off-hook bug), c4-l3 (stage phone), c5-l2 |
| Cameras and machine eyes | c3-l1 | c3-l2 (feeds), c3-l3, c5-l1 (drones hunt), c5-l3, c5-l4 |
| Layout states | c3-l2 | c3-l3 (shutters seal), c5-l2 (cell banks) |
| Masks | c3-l3 | c4-l3 (fireworks), c5-l1 (rain), c5-l4 (wind) |
| Crowds and moving cover | c4-l1 (carts preview c3-l1) | c4-l2, c4-l3, c5-l3 (lunch-hour staff) |
| Moving person | c4-l2 | c4-l3, c5-l2 (escort), c5-l4 (the hunter) |
| Accident objects | c4-l3 | c5-l1 (shed hoist), c5-l4 (deck hatch) |
| Guard knots | c5-l1 | c5-l2, c5-l3 (the crew in pairs), c5-l4 (squads) |

Tools: knockout (c1-l2) returns in c1-l3, c2-l1, c5-l2; stun (c2-l1) in c3-l2, c5-l1; EMP (c3-l1) in c3-l2, c5-l1; noise maker (c3-l2) in c4-l3, c5-l4; smoke (c3-l3) in c5-l1, c5-l4.

## Engine needs (33, was 48)

Already in the engine: floors and portals (data), alarm tiers and lockdown, circuits and fuses (now with fixers, multi-circuit breakers, auto-restore), codelocks, cameras and drones as observers, operator confirm, drone wake, a disguise factor, takedown/carry/hide, guard memory, radio roll call, director orders, `onObjective` hooks, checkpoint hook, route leash and door props.

To build, with first mission: trace ledger and put-back (c1-l1); checkpoints at Safe rooms, the facility clock E1, a remote console (c1-l3); multi-floor play, cross-floor hearing, vents, photograph (c2-l1); social access, device chain terminal to printer (c2-l2); phones, check-in impersonation, drone survey line, overheard intel (c2-l3); camera sweeps, tamper and EMP, plant use, campaign flags, moving cover (c3-l1); routes per circuit state and shutters, camera feed view, operator PA (c3-l2); masks (c3-l3); moving person, earshot meter, accident objects (c4-l2, c4-l3); light pulse, hunting drones, group lure (c5-l1); captured start (c5-l2); daylight with blinds (c5-l3); hunter NPC, ending exits (c5-l4).

E1, the facility clock: one ordered list of steps per mission, in data. Each step fires at a time or on a trigger (an event, noise past a level, an objective). Consequences from a fixed set: open, lock or unlock a door; swap a route set with a handover chatter pair; a radio roll call that names the missing; close an exit; ramp the light; cut a zone's power; spawn or remove NPCs (a wave); a light pulse with a warning cue. A clock can start on a trigger. A HUD strip shows the next step ahead of time. It replaces six bespoke timers (shift change, roll call, van exit, dawn ramp, security clock, zone power-down, missing-person timer, hold-out waves, lightning schedule).

Largest: floors (E6/E7), moving cover and crowds (E30), moving person (E33), hunter (E44); each needs about a chapter of lead time.

## Story threads per mission (bible 1d, LEDGER.md)

- Uncounted: one person per receipt the contract didn't count (Noor, Mags, Haskett twice, Oduya, Bell, Merrin, the technicians, the operator, the junior, the host, the bartender, the stage manager, the generator mechanic, the cell guard, Kestle on the day desk); in c5-l4 the saboteur file reads them all as Tally's victims.
- The other Office operative: traces from Open Plan on (chips taped "NOT ours", a picked lock, a dry-cleaning ticket, a turned chair at table 9, the notice board's wording, a figure on a far gantry, the crew's handwritten trace list); the hunter in c5-l4.
- Chapter openers get a beat: a Tern Works tag on the c3-l1 cable trunk, the Office's table at the gala (c4-l1), Tally's description on a wanted notice (c5-l1).

## Endings

Three exits off the tower = three endings: broadcast everything including the Office (the maintenance lift); trade the key to the Office for a clean name (the Office's car at the gate); hand it to Veyne's compliance board (the boat at the relay jetty). The player chooses (owner).

## 3D notes

In 3D the planned spaces carry very different art costs: chapters 1-2 reuse one office building kit; chapter 3 needs industrial kits (tunnel, round hall, plant); chapter 4 needs a gala venue with crowds (the most expensive characters); chapter 5 needs an outdoor yard, cells, a tower with weather, and a daylight version of the Harbour Street kits for Day Rate (cheap in meshes, real work in lighting: windows as light, blinds as switches). See asset-inventory.md "Planned".
