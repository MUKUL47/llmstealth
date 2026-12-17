# 3D asset inventory (for budgeting)

Source: entity counts from `game/maps/harbour-4b.json`, `c1-l1.json`, `c1-l2.json` (shipped) and `harbour-4.json`, `harbour-full.json`, `shapes-demo.json` (extras); `packs/art/manifest.json` (39 icons), `packs/art/states.json`, `packs/art/tokens.json` (fx, motion); `content/story/characters/`; `team/missions/CAMPAIGN-BIBLE.md` (17 missions, round 3), `content/story/LEDGER.md`; `content/audio/sounds.json`; `packs/art/STYLE.md` and `feel/hero.json` (round 3 figures, torch, tracks, photo mode, hero scenes); `packs/art3d/` (free assets already downloaded). Counts re-synced 2026-12-17 after critic round 3.

## How to read this

- **Count**: how many are placed (shipped = prologue, c1-l1, c1-l2) or needed.
- **Reuse**: in how many of the 3 shipped levels it appears; high reuse = build once, place often.
- **Tier**: S simple (a variant, a recolour, a small prop, a library clip), M medium (a new base mesh or rig outfit, a moving or interactive prop, a custom clip), L large (a hero character, a big set piece, an environment kit with many pieces).
- **Rough effort guide** (a planning assumption for one mid-level artist in a stylised low-poly style, not measured): characters S 0.5-1 day, M 3-5, L 8-15; props S 0.25-0.5, M 1-2, L 3-5; animation clip from a library 0.25, custom 1-2, paired takedown set 3-5; environment kit S 2-3, M 5-10, L 10-20; VFX 0.5-2 each. Realistic PBR is about 2-3x; CC0 kits and mocap libraries can cut 30-50%. Level blockout, lighting and dressing time is not included.

## 1. Characters

One shared humanoid skeleton for every person (the 3D prototype already proved CC0 bodies and an animation library share bones by name). Named characters are variants: outfit, head, hair, build, colour, one accessory.

### Built scope (shipped levels plus extras)

| Asset | Who | Count on maps | Reuse | Tier | Notes |
|---|---|---|---|---|---|
| Player (Tally) | player | 1 per level | 3/3 | L | third person: full hero body; first person: an arms rig (M) plus a body for shadows and mirrors. Original look, never shown close in 2D; the round 3 role silhouette is a hood |
| Guard base (night security uniform) | guards | 4 (12 in extras) | 2/3 | M | peaked cap with a clear brim (the round 3 role silhouette), a lit torch always carried (round 3), radio, belt, keys; head separate for head-look |
| Kestle | guard | 1 | prologue | S | veteran, still; sits in a doorway |
| Brannock | guard | 1 | prologue | S | methodical, slow |
| Marrow | guard | 1 | c1-l2 | S | veteran, calm |
| Pike | guard | 1 | c1-l2 | S | rookie, jumpy, carries a torch |
| Captain variant | captain | 0 (1 in harbour-full) | extras | S | rank marks, different colour |
| Civilian base (office night worker) | civilians | 2 (6 in extras) | 2/3 | M | shoulder strap and bag (the round 3 role silhouette) |
| Noor | civilian, IT | 1 | prologue | S | headphones, laptop, noodles |
| Mags | civilian, cleaner | 1 | c1-l1 | S | cleaner outfit, hoover |
| Generic office civilians | civilians | 0 (5 in harbour-full) | extras | S x2 | |

### Written (chapters 1-2, maps not built)

| Asset | Mission | Tier |
|---|---|---|
| Sable, Teague, Lowell (guards) | c1-l3 | S x3 |
| Van driver (workwear civilian) | c1-l3 | S |
| Ashby, Corwin, Vane (guards) | c2-l1..l3 | S x3 |
| Captain Rudd (captain uniform base) | c2-l2 | M |
| Dena Quill, Bell (civilians) | c2-l2 | S x2 |
| HR clerks (generic office variants) | c2-l2 | S x3 |
| Merrin (switchboard operator, headset) | c2-l3 | S |
| Skiff (roof survey drone, hard-surface, rotors) | c2-l3 | M |

### Planned (chapters 3-5, see "Planned" below)

### Character totals

| Scope | L | M | S | Total assets | Rough days |
|---|---|---|---|---|---|
| Built (shipped + extras) | 1 | 2 | 9 | 12 | 18-34 |
| Written ch1-2 | 0 | 2 | 13 | 15 | 13-23 |
| Planned ch3-5 (incl. c5-l3 Day Rate) | 3 | 9 | 33 | 45 | 68-123 |
| **All 17 missions** | **4** | **13** | **55** | **72** | **99-180** |

## 2. Animations (humanoid, one shared skeleton)

Clips needed for the built game. "Lib" marks clips that a free library already in the repo covers at placeholder quality (Quaternius Universal Animation Library, 46 clips: idle, walk, jog, sprint, crouch idle and forward, interact, pickup from table, sitting set, death, hits, pistol aim/shoot/reload, punches, push loop, kneeling fix, idle talking, idle with torch).

### Shared locomotion (all humanoids)

| Clip | Lib | Notes |
|---|---|---|
| idle | yes | breathing |
| walk | yes | player and guards; guards use a patrol style |
| run | yes | chase |
| turn left / turn right in place | | 2 clips |
| cautious walk (investigate, 0.94 m/s with looking) | | guards |

5 + 1 = 6 clips.

### Player

| Clip | Lib | Notes |
|---|---|---|
| sneak (upright, fast, quiet) | | 2.34 m/s |
| crouch idle, crouch walk | yes | |
| stand to crouch, crouch to stand | | |
| crouch turn | | |
| drag-walk (pulling a body backwards) | partly (push loop) | 0.94 m/s |
| use at waist (terminal, door handle, device) | yes | |
| use high (light switch, fuse lever) | | |
| pick up from floor (coin, can) | | |
| pick up from desk (keycard, document, stub book) | yes | |
| door open, door close | | |
| peek: in, hold, out | | 3 clips |
| force a stuck door (3 s shoulder loop) | | |
| throw (wind-up and release) | | |
| read a document (hold paper) | | third person only |
| hide: enter container, exit container | | 2 |
| body: pick up, drop, stow in container | | 3 |
| takedown from behind: subdue (1.5 s), kill (2.5 s) | | paired with victim |
| ambush from a hiding spot: subdue, kill | | paired, 0.6 s / 1 s |
| ambush from a doorway: subdue, kill | | paired |
| reflex takedown from the front: subdue, kill (round 3; a guard frozen in his reaction beat) | | paired, 0.6 s / 1 s |
| aim; fire pistol; fire dart gun | yes (pistol) | |
| caught (grabbed, restrained) | | paired with the guard's grab |
| lockpick (kneel) | partly (kneeling fix) | issued in c1-l1 |
| listen (still, head tilted; the round 3 listen stance) | | idle variant |

36 clips. Every paired takedown plays in four beats (round 3): grab, struggle, a hit-stop, drop.

### Victim and body (any humanoid NPC)

subdue victim (struggle then slump), kill victim, ambush subdue victim, ambush kill victim, reflex subdue victim, reflex kill victim (front, round 3), KO lying loop (breathing), dead pose, dragged pose loop, wake up (groggy get-up), guard grab (catching the player). 11 clips (death partly in the library).

### Guard behaviours

look-around sweep, startle (0.4 s reaction beat), radio talk (upper-body layer; also the roll-call answer), point and shout (alarm), search a corner, yank a container open, kneel to check a body, post stand (at ease), sit at a post (Kestle in the doorway; library sitting set), idle fidgets x4 (sniff, cough, keys, check watch), stand-down sigh, talk with gestures (chatter exchanges), torch held (upper-body layer on every locomotion clip; library "idle with torch" helps), door-slam stagger (held 1 s by a door shut in his face, round 3), wedge a door open (Kestle props the side door, round 3). 18 clips. Re-used from above: relight (use high), fix printer (use at waist or kneel), pocket a coin (floor pickup), close a door.

### Civilian behaviours

seated typing (laptop), sit down / stand up (library), hoover push loop (Mags), panic run, shaken idle (cower), back off (witness stare), answer phone, drink from a mug. 8 clips (sitting partly in the library).

### Machines

Drone: hover idle, fly, dock, undock, scan sweep (mostly procedural, 5). Camera: sweep, track, alarm blink (procedural).

### Animation totals

| Group | Clips | Lib covered (placeholder) |
|---|---|---|
| Shared locomotion | 6 | 3 |
| Player | 36 | 6 |
| Victim and body | 11 | 1 |
| Guard behaviours | 18 | 3 |
| Civilian behaviours | 8 | 2 |
| **Humanoid total, built scope** | **79** | **15** |
| Machines | 5 (+ camera procedural) | 0 |
| Planned ch2-5 additions | about 51 | few |

Rough days, built scope: 15 library x 0.25 + 64 custom x 1-2 = about 68-132 (the 8 paired takedown sets, 4 modes x subdue and kill, dominate). First person: the 36 player clips become arms-only (about half the effort) plus a simple full-body set for shadows.

## 3. Props

### Placed on the shipped maps

| Prop | Placed (3 shipped) | Reuse | In extras | Variants | Tier | 3D notes |
|---|---|---|---|---|---|---|
| ceiling lamp | 51 | 3/3 | 64 | 3 (panel, tube, exit sign) | S | visible fixtures; emissive; flicker; warm white in offices |
| server rack | 35 | 2/3 | 34 | 4 | M | LED blades (emissive), target rack with a violet light |
| door (with frame) | 34 | 3/3 | 43 | 2 (solid, glass) | M | animated; states open, closed, locked, stuck; reader LED |
| chair | 33 | 3/3 | 63 | 4 | S | walk-through in the sim |
| shelf (with boxes) | 22 | 3/3 | 25 | 4 | S | tall, blocks sight |
| plant in pot | 19 | 3/3 | 33 | 4 | S | |
| note / paper | 19 | 3/3 | 14 | 8 paper kinds | S | decals or flat props: sticky, whiteboard, slip, label, sign, plan, rota, memo |
| hiding cabinet / locker | 11 | 3/3 | 19 | 4 | M | opening door, interior view, player fits inside |
| desk with monitor | 15 | 3/3 | 21 | 4 | S | kitbash desk + monitor + keyboard; screen emissive |
| partition panel | 13 | 3/3 | 22 | 4 | S | tall, blocks sight |
| crate | 13 | 3/3 | 26 | 4 | S | low cover |
| bin | 11 | 3/3 | 21 | 4 | S | |
| desk | 10 | 2/3 | 15 | 4 | S | low cover (model about 1 m with modesty panel) |
| light switch | 8 | 3/3 | 13 | 1 | S | toggle state |
| sofa | 6 | 3/3 | 12 | 4 | S | |
| table | 6 | 3/3 | 19 | 4 | S | |
| objective items | 6 | 3/3 | 2 | unique | S x4 | stub book, data drive, data chip (3 pieces of a torn slip), access log (rack-mounted, a 1.5 s unlatch); Fenn's master key goes in the same rack for c5-l3 |
| printer | 4 | 3/3 | 6 | 4 | S | jam state (blinking, paper) |
| water cooler | 3 | 2/3 | 6 | 4 | S | |
| coin | 4 | 3/3 | 0 | 1 | S | throwable, pickable |
| keycard | 2 | 2/3 | 3 | 1 | S | |
| can | 3 | 2/3 | 0 | 1 | S | throwable |
| fuse box / breaker | 2 | 1/3 | 0 | 2 | S | door and lever animation |
| terminal | 2 | 2/3 | 2 | 4 | S | screen emissive |
| lift | 1 | 1/3 | 0 | 1 | M | doors, call button |
| stairs exit | 5 | 3/3 | 4 | | (environment) | see kits |

**27 unique placed prop kinds; 345 placed entities on the 3 shipped maps (336 without spawns and characters), recounted from the map files after round 3** (488 more in the extras). Door states now include night-locked and propped.

### Needed by built systems but not placed yet

bottle (and shards), desk phone, radio, alarm clock, TV, coffee machine, CCTV camera (M: pan mount, lens light), alarm panel, keycard reader, floor vent, wall vent, laptop, headphones, hoover, guard torch (held, with a working light; round 3). **15 kinds**, mostly S.

### 3D-only dressing (2D never needed it)

Ceiling tiles and grid, wall clocks, fire extinguishers, exit and room signs, window blinds, skirting, notice boards, keyboards, mugs, paper stacks, cable trays, conduit, pipes, air vents in ceilings, door handles and kick plates, coat stands, filing trays, desk lamps, wall art, power sockets. About **25 kinds**, S each, high reuse. (Poly Haven CC0 already in `packs/art3d`: metal office desk, drawer cabinet, wooden bookshelf, school chair, laptop, desk arm lamp, notepads, binder, potted plant, plus floor, plaster wall and pine door textures and a night office HDRI.)

### Prop totals (built scope)

| | Kinds | Variant looks | Rough days |
|---|---|---|---|
| Placed | 27 | 45 extra variants (15 furniture kinds x 3) | 16-32 + variants 5-11 |
| System, unplaced | 15 | | 5-11 |
| 3D-only dressing | about 25 | | 6-13 |
| **Total** | **about 67** | | **about 32-67** |

## 4. Environment kits

### Built scope

| Kit | Used in | Pieces | Tier |
|---|---|---|---|
| Office interior (Harbour Street) | prologue, c1-l1, harbour-full | walls on a grid (straight, angled, curved), glass office walls with frames, door frames, ceilings with tiles and light panels, carpet, exterior windows, skirting, room signs | L |
| Back-of-house | prologue (storage), c1-l2 (electrical, UPS, lockers, tape library) | tile and concrete floors, utility walls, pipes, conduit, breaker panels, lockers | M |
| Server and data | prologue (server room), c1-l2 | raised metal floor tiles, rack rows, cable trays, cold-aisle pod, glass ops room with a diagonal corner | M |
| Stairwell | every level (exits), c1-l2 landing | stair flights, landings, railings, fire doors with push bars, exit signs, metal treads | M |
| Wet rooms | c1-l1 washroom, kitchen, break room, c1-l2 restroom | stalls, sinks, mirrors, counters, fridge, kettle | M |
| Lift lobby | c1-l1 | lift doors, call panel, reception desk | S |

**6 kits built scope; rough 32-63 days.**

### Planned (from the mission bible)

| Kit | Mission | Tier |
|---|---|---|
| Basement record stacks and vault (archive shelving, cage office, vault door, time-lock console, security desk, vending machine) | c1-l3 | M |
| Loading dock yard (half outdoor, canopy, ramp, gate, delivery van, pallets) | c1-l3 | M |
| Vertical annex (open stair core, thin floors, crawlable vents and ducts, cargo lift, boiler room) | c2-l1 | L |
| HR floor extension (badge desk, print hub, glass office ring) | c2-l2 | S (office kit) |
| Switch floor (cable corridors, junction cupboards, switch room) | c2-l3 | M |
| Open roof at dawn (plant huts, gutters, drone pad, ladders, skyline, wind) | c2-l3 | M |
| Cable tunnel (gallery sections, fire doors, cart track and carts, flooded sump, ladders) | c3-l1 | M |
| Round control hall (arc walls, desk ring, camera wall, shutters, gantry, crawl spaces) | c3-l2 | L |
| Coolant plant (pumps, exchangers, valves, steam vents, spine, culvert) | c3-l3 | L |
| Gala venue arrival (street facade and queue, grand foyer with symmetric stairs, cloakroom, terrace garden with hedges and lanterns) | c4-l1 | L |
| Ballroom, bar ring, mezzanine gallery, balcony, study | c4-l2 | L |
| Backstage, rigging gallery, wine cellar (two levels), kitchen, car bay | c4-l3 | L |
| Outdoor relay yard (angled fence, 4 buildings, ditches, floodlights, mast, storm) | c5-l1 | L |
| Cell block (cell grid, guard ring, evidence locker, roll-call yard, medical room, vehicle tunnel) | c5-l2 | M |
| Harbour Street by day (daylight pass over the built office and server kits: sun through windows, window blinds as working switches, audit partitions and tape, a sealed manager's office, an ops-room camera, lunch-hour lobby dressing) | c5-l3 Day Rate (plan only) | M |
| Broadcast tower (lattice, 4 outdoor decks, ladders, lift cage, transmitter room, jetty, gate) | c5-l4 | L |

**16 planned kits (1 S, 7 M, 8 L); rough 117-233 days.** Chapters 1-2 mostly reuse the office building; chapters 3-5 each need new kits, except Day Rate, which re-lights and re-dresses the chapter-1 maps.

## 5. VFX

| Effect | Built | Tier |
|---|---|---|
| Detection ring or bar over heads, ? and ! glyphs, stage pop | yes | M |
| Spotted flash, vignette, camera nudge | yes | S |
| Caught freeze and grab fade | yes | S |
| Noise ripple (optional, honest reach) | yes | S |
| Footstep pulse through walls | yes | S |
| Last-seen ghost silhouette | yes | S |
| Objective marker, halo, ping, outline highlight | yes | S |
| Light flicker presets (steady, buzz, dying, screen) and power-cut fade | yes | M |
| Emissive screens, rack LEDs, exit signs | yes | S |
| Dust motes in light | yes | S |
| Throw arc preview and landing puff | yes | S |
| Bottle shards and decal | yes | S |
| Pickup glint | yes | S |
| Unlock (reader LED, flash) | yes | S |
| Takedown dust | yes | S |
| Run dust | yes | S |
| Peek reveal | yes | S |
| Rewind (desaturate, scrub) | yes | M |
| Alarm beacons, lockdown lights | yes | S |
| Optional "show cones" floor decal assist | yes | M |
| Optional see-through outline (show all guards) | yes | M |
| Guard torch beam (real spotlight, matches the cone; round 3) | yes | M |
| Hidden-guard tracks: footprint decals with heading, torchlight under doors (round 3; footprints need an assist decision, see 2d-to-3d.md) | yes | S |
| LAST SEEN marker where a guard thinks the player is | yes | S |
| Exit glow and climbing chevrons | yes | S |
| Takedown beat: grab, struggle, hit-stop, drop (time and camera) | yes | S |
| Photo mode (free camera, HUD off) | yes | M |
| Caught replay (record and replay the last seconds) | yes | S |
| Planned: masks (steam, rain, plant noise haze, fireworks, smoke, wind debris), lightning flash, drone searchlights, EMP burst, stun arc, dawn light ramp, daylight sun shafts (Day Rate) | ch2-5 | 11 x S-M |

**About 28 effects built scope (rough 18-39 days) plus about 11 planned (11-28 days).**

## 6. UI art

| Item | Count | Tier |
|---|---|---|
| HUD panel set (paper-and-ink dossier style), high contrast variant | 1 set | M |
| Interactable class badges | 9 | S |
| Detection stage icons, pips, light band | 4 + 3 | S |
| Star filled and outline, hard-clear badge | 3 | S |
| Objective and exit markers, off-screen arrows | 4 | S |
| Key and pad glyphs (neutral pad shapes) | about 30 | S |
| Dossier card, receipt with carbon, caught card, debrief | 4 layouts | M |
| Document paper kinds (stubs, sticky, whiteboard, slip, label, sign, plan, rota, memo, log printout) | 10 | S |
| Map stills per level (the 2D renderer can produce these) | 17 | S |
| Round 3 HUD: alarm strip with countdown and next-action line, rewind charge pips, Lantern radio cards and strip, tips page, "Not yet" toast, room chip, LAST SEEN mark | 7 | S |
| Receipt extras: pencil amount column, uncounted line, "assisted" stamp, "never noticed" chip and per-level badges | 5 | S |
| Planned: facility clock strip (next step shown ahead), escort orders, earshot meter | 3 | S |
| Title and menu backgrounds | 3 | M |
| Fonts: UI font and Tally's hand font | 2 | (licence) |

Rough 18-36 days. Keeping the 2D renderer for the map screen and briefing stills saves most map art.

## 7. Audio (for completeness)

101 synthesised sounds, 11 ambience beds, 4 music tracks with per-level motifs, a murmur voice system, call-and-answer radio. In 3D: either keep the synth recipes (cheapest) or rebuild with recorded foley for realism (a sound designer pass; budget about 16-32 days for the built scope).

## 8. Planned characters (chapters 3-5)

| Asset | Mission | Tier |
|---|---|---|
| Ansel Veyne (VIP, many unique animations) | c4-l2, c4-l3 | L |
| Odile Fenn (escort, slow, hides on command) | c5-l2, c5-l4 | L |
| The hunter (the other Office operative, seeded since Open Plan) | c5-l4 | L |
| Bodyguard suit base + 2 bodyguards | c4-l2, c4-l3 | M + S x2 |
| Technician workwear base + 2 technicians | c3-l1 | M + S x2 |
| Masked guard (plant) | c3-l3 | M |
| Plant chief, junior worker, PA operator | c3 | S x3 |
| Guest formal bases (2) + 8 guest variants | c4-l1, c4-l2 | M x2 + S x8 |
| Host, door staff, waiter, bartender, security captain, stage crew x2, kitchen guard | c4 | S x8 |
| Outdoor guard (rain gear) base, fence captain | c5-l1 | M + S |
| Cell guards x2, locker clerk | c5-l2 | S x3 |
| Tactical reinforcement base | c5-l4 | M |
| Hunting drone (searchlight) | c5-l1, c5-l4 | M |
| Office cleanup crew base (polite contractors) + crew lead + 2 crew variants | c5-l3 Day Rate | M + S x3 |
| Kestle on the day desk (day outfit) | c5-l3 | S |
| Day office staff variants | c5-l3 | S x2 |

Planned animation additions (about 51): vent enter, crawl, exit; ladder up, down, top exit; photograph (raise, snap); plant a device; phone tap and talk; put on a lanyard; social station "working" idle; escort gestures (follow, wait, hide); Fenn's slow walk, short run, hide; captured cell idle and picking a lock with a nail; guest group idles (talk, drink, laugh, toast, walk in a group); waiter with tray; bodyguard formation walk and check-behind; VIP walk, talk, straighten tie, follow a note; hunter stalk, listen, climb; steam cough; technician fix camera on a ladder; stun use and victim (one tool since round 3); loud gun aim, fire, reload; accident victim (rigging); roll-call attention; hold-out interact loop; tactical run; Day Rate: crew inspects a trace (kneel, note), crew lead talks into a recorder, pull blinds. Cut in round 3: melee strike and victim, the separate taser and dart sets.

Planned props: about 115 new kinds across chapters 1-5 (about 8-10 per mission: vault door, van, vents, cargo lift, print hub, switchboard, carts and track, shutters, valves, lectern, place cards, chandeliers, wine racks, rigging, fence, floodlights, cell doors, transmitter, boat and more; round 3 adds Day Rate's working blinds, audit tape and partitions, the crew's recorder and trace list, a contractor's lanyard, and the other operative's traces: taped chips, a dry-cleaning ticket, a turned chair; and drops the door camera, radio jammer and melee weapon, and merges dart and taser into one stun). Rough 36-113 days.

Hero scenes (art round 3): one staged key-art scene per chapter (5), each about 1-2 days of staging and lighting in 3D: 5-10 days.

## 9. Grand totals

| Category | Built scope | Written + planned (ch1-5) | All |
|---|---|---|---|
| Characters (assets) | 12 (L1, M2, S9) | 60 (L3, M11, S46) | **72** |
| Unique props (kinds) | about 67 (27 placed + 15 system + 25 dressing) | about 115 | **about 182** |
| Environment kits | 6 | 16 | **22** |
| Humanoid animation clips | 79 | about 51 | **about 130** |
| VFX | about 28 | about 11 | **about 39** |
| Hero scenes | | 5 | **5** |
| Rough artist-days | about 200-405 | about 300-630 | **about 500-1035** |

Built-scope days = characters 18-34, animation 68-132, props 32-67, kits 32-63, VFX 18-39, UI 18-36, audio 16-32. Written + planned days = characters 81-146, animation about 51-102, props 36-113, kits 117-233, VFX 11-28, hero scenes 5-10. Round 3 moved the total up about 35-70 days (was about 465-965): the reflex takedown set, the guard torch, the hidden-guard and HUD effects, photo mode, and Day Rate's crew and daylight kit, partly offset by the cut tools. These ranges are planning assumptions (see "How to read this"), not quotes.

**Biggest cost drivers:** paired takedown animations (now 4 modes), the player character (third person), chapter 4 crowds (20+ guests with group behaviour), the 8 large planned kits (vertical annex, control hall, plant, gala venue, ballroom, backstage, outdoor yard, tower), and readable lighting in every level (including Day Rate's daylight pass and a real torch on every guard).

**Cheapest scope cut that keeps the game:** build chapters 1-2 (one office building, about 7 kits, about 27 characters) first; they reuse most props and need no crowds, outdoor weather or towers.
