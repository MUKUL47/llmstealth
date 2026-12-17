# 3D asset inventory (for budgeting)

Source: entity counts from `game/maps/harbour-4b.json`, `c1-l1.json`, `c1-l2.json` (shipped) and `harbour-4.json`, `harbour-full.json`, `shapes-demo.json` (extras); `packs/art/manifest.json` (39 icons), `packs/art/states.json`, `packs/art/tokens.json` (fx, motion); `content/story/characters/`; `team/missions/CAMPAIGN-BIBLE.md` (planned); `content/audio/sounds.json`; `packs/art3d/` (free assets already downloaded). Counts re-synced 2026-12-17.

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
| Player (Tally) | player | 1 per level | 3/3 | L | third person: full hero body; first person: an arms rig (M) plus a body for shadows and mirrors. Original look, never shown close in 2D |
| Guard base (night security uniform) | guards | 4 (12 in extras) | 2/3 | M | radio, torch, belt, keys; head separate for head-look |
| Kestle | guard | 1 | prologue | S | veteran, still; sits in a doorway |
| Brannock | guard | 1 | prologue | S | methodical, slow |
| Marrow | guard | 1 | c1-l2 | S | veteran, calm |
| Pike | guard | 1 | c1-l2 | S | rookie, jumpy, carries a torch |
| Captain variant | captain | 0 (1 in harbour-full) | extras | S | rank marks, different colour |
| Civilian base (office night worker) | civilians | 2 (6 in extras) | 2/3 | M | |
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
| Planned ch3-5 | 3 | 8 | 27 | 38 | 61-112 |
| **All 16 missions** | **4** | **12** | **49** | **65** | **92-169** |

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
| aim; fire pistol; fire dart gun | yes (pistol) | |
| caught (grabbed, restrained) | | paired with the guard's grab |
| lockpick (kneel) | partly (kneeling fix) | issued in c1-l1 |

33 clips.

### Victim and body (any humanoid NPC)

subdue victim (struggle then slump), kill victim, ambush subdue victim, ambush kill victim, KO lying loop (breathing), dead pose, dragged pose loop, wake up (groggy get-up), guard grab (catching the player). 9 clips (death partly in the library).

### Guard behaviours

look-around sweep, startle (0.4 s reaction beat), radio talk (upper-body layer), point and shout (alarm), search a corner, yank a container open, kneel to check a body, post stand (at ease), sit at a post (Kestle in the doorway; library sitting set), idle fidgets x4 (sniff, cough, keys, check watch), stand-down sigh, talk with gestures (chatter exchanges). 15 clips. Re-used from above: relight (use high), fix printer (use at waist or kneel), pocket a coin (floor pickup), close a door.

### Civilian behaviours

seated typing (laptop), sit down / stand up (library), hoover push loop (Mags), panic run, shaken idle (cower), back off (witness stare), answer phone, drink from a mug. 8 clips (sitting partly in the library).

### Machines

Drone: hover idle, fly, dock, undock, scan sweep (mostly procedural, 5). Camera: sweep, track, alarm blink (procedural).

### Animation totals

| Group | Clips | Lib covered (placeholder) |
|---|---|---|
| Shared locomotion | 6 | 3 |
| Player | 33 | 6 |
| Victim and body | 9 | 1 |
| Guard behaviours | 15 | 2 |
| Civilian behaviours | 8 | 2 |
| **Humanoid total, built scope** | **71** | **14** |
| Machines | 5 (+ camera procedural) | 0 |
| Planned ch2-5 additions | about 50 | few |

Rough days, built scope: 14 library x 0.25 + 57 custom x 1-2 = about 60-118 (the 6 paired takedown sets dominate). First person: the 33 player clips become arms-only (about half the effort) plus a simple full-body set for shadows.

## 3. Props

### Placed on the shipped maps

| Prop | Placed (3 shipped) | Reuse | In extras | Variants | Tier | 3D notes |
|---|---|---|---|---|---|---|
| ceiling lamp | 51 | 3/3 | 64 | 3 (panel, tube, exit sign) | S | visible fixtures; emissive; flicker |
| server rack | 36 | 2/3 | 34 | 4 | M | LED blades (emissive), target rack with a violet light |
| door (with frame) | 34 | 3/3 | 43 | 2 (solid, glass) | M | animated; states open, closed, locked, stuck; reader LED |
| chair | 33 | 3/3 | 63 | 4 | S | walk-through in the sim |
| shelf (with boxes) | 21 | 3/3 | 25 | 4 | S | tall, blocks sight |
| plant in pot | 19 | 3/3 | 33 | 4 | S | |
| note / paper | 17 | 3/3 | 14 | 8 paper kinds | S | decals or flat props: sticky, whiteboard, slip, label, sign, plan, rota, memo |
| hiding cabinet / locker | 16 | 3/3 | 19 | 4 | M | opening door, interior view, player fits inside |
| desk with monitor | 15 | 3/3 | 21 | 4 | S | kitbash desk + monitor + keyboard; screen emissive |
| partition panel | 13 | 3/3 | 22 | 4 | S | tall, blocks sight |
| crate | 11 | 3/3 | 26 | 4 | S | low cover |
| bin | 11 | 3/3 | 21 | 4 | S | |
| desk | 10 | 2/3 | 15 | 4 | S | low cover (model about 1 m with modesty panel) |
| light switch | 8 | 3/3 | 13 | 1 | S | toggle state |
| sofa | 6 | 3/3 | 12 | 4 | S | |
| table | 6 | 3/3 | 19 | 4 | S | |
| objective items | 6 | 3/3 | 2 | unique | S x4 | stub book, data drive, data chip, access log (rack-mounted) |
| printer | 4 | 3/3 | 6 | 4 | S | jam state (blinking, paper) |
| water cooler | 3 | 2/3 | 6 | 4 | S | |
| coin | 3 | 2/3 | 0 | 1 | S | throwable, pickable |
| keycard | 2 | 2/3 | 3 | 1 | S | |
| can | 2 | 2/3 | 0 | 1 | S | throwable |
| fuse box / breaker | 2 | 1/3 | 0 | 2 | S | door and lever animation |
| terminal | 2 | 2/3 | 2 | 4 | S | screen emissive |
| lift | 1 | 1/3 | 0 | 1 | M | doors, call button |
| stairs exit | 5 | 3/3 | 4 | | (environment) | see kits |

**27 unique placed prop kinds, 346 placed entities on the 3 shipped maps** (488 more in the extras).

### Needed by built systems but not placed yet

bottle (and shards), desk phone, radio, alarm clock, TV, coffee machine, CCTV camera (M: pan mount, lens light), alarm panel, keycard reader, floor vent, wall vent, laptop, headphones, hoover. **14 kinds**, mostly S.

### 3D-only dressing (2D never needed it)

Ceiling tiles and grid, wall clocks, fire extinguishers, exit and room signs, window blinds, skirting, notice boards, keyboards, mugs, paper stacks, cable trays, conduit, pipes, air vents in ceilings, door handles and kick plates, coat stands, filing trays, desk lamps, wall art, power sockets. About **25 kinds**, S each, high reuse. (Poly Haven CC0 already in `packs/art3d`: metal office desk, drawer cabinet, wooden bookshelf, school chair, laptop, desk arm lamp, notepads, binder, potted plant, plus floor, plaster wall and pine door textures and a night office HDRI.)

### Prop totals (built scope)

| | Kinds | Variant looks | Rough days |
|---|---|---|---|
| Placed | 27 | 45 extra variants (15 furniture kinds x 3) | 16-32 + variants 5-11 |
| System, unplaced | 14 | | 5-10 |
| 3D-only dressing | about 25 | | 6-13 |
| **Total** | **about 66** | | **about 32-66** |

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
| Broadcast tower (lattice, 4 outdoor decks, ladders, lift cage, transmitter room, jetty, gate) | c5-l3 | L |

**15 planned kits (1 S, 6 M, 8 L); rough 112-223 days.** Chapters 1-2 mostly reuse the office building; chapters 3-5 each need new kits.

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
| Planned: steam, rain, lightning flash, drone searchlights, smoke grenade, EMP burst, fireworks, taser arc, dawn light ramp, wind debris | ch2-5 | 10 x S-M |

**About 21 effects built scope (rough 13-30 days) plus about 10 planned (10-25 days).**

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
| Map stills per level (the 2D renderer can produce these) | 16 | S |
| Title and menu backgrounds | 3 | M |
| Fonts: UI font and Tally's hand font | 2 | (licence) |

Rough 15-30 days. Keeping the 2D renderer for the map screen and briefing stills saves most map art.

## 7. Audio (for completeness)

96 synthesised sounds, 7 ambience beds, 4 music tracks, a murmur voice system. In 3D: either keep the synth recipes (cheapest) or rebuild with recorded foley for realism (a sound designer pass; budget about 15-30 days for the built scope).

## 8. Planned characters (chapters 3-5)

| Asset | Mission | Tier |
|---|---|---|
| Ansel Veyne (VIP, many unique animations) | c4-l2, c4-l3 | L |
| Odile Fenn (escort, slow, hides on command) | c5-l2, c5-l3 | L |
| The hunter (the Office's operative) | c5-l3 | L |
| Bodyguard suit base + 2 bodyguards | c4-l2, c4-l3 | M + S x2 |
| Technician workwear base + 2 technicians | c3-l1 | M + S x2 |
| Masked guard (plant) | c3-l3 | M |
| Plant chief, junior worker, PA operator | c3 | S x3 |
| Guest formal bases (2) + 8 guest variants | c4-l1, c4-l2 | M x2 + S x8 |
| Host, door staff, waiter, bartender, security captain, stage crew x2, kitchen guard | c4 | S x8 |
| Outdoor guard (rain gear) base, fence captain | c5-l1 | M + S |
| Cell guards x2, locker clerk | c5-l2 | S x3 |
| Tactical reinforcement base | c5-l3 | M |
| Hunting drone (searchlight) | c5-l1, c5-l3 | M |

Planned animation additions (about 50): vent enter, crawl, exit; ladder up, down, top exit; photograph (raise, snap); plant a device; phone tap and talk; put on a lanyard; social station "working" idle; escort gestures (follow, wait, hide); Fenn's slow walk, short run, hide; captured cell idle and picking a lock with a nail; guest group idles (talk, drink, laugh, toast, walk in a group); waiter with tray; bodyguard formation walk and check-behind; VIP walk, talk, straighten tie, follow a note; hunter stalk, listen, climb; steam cough; technician fix camera on a ladder; taser use and victim; melee strike and victim; loud gun aim, fire, reload; accident victim (rigging); roll-call attention; hold-out interact loop; tactical run.

Planned props: about 110 new kinds across chapters 1-5 (about 8-10 per mission: vault door, van, vents, cargo lift, print hub, switchboard, carts and track, shutters, valves, lectern, place cards, chandeliers, wine racks, rigging, fence, floodlights, cell doors, transmitter, boat and more). Rough 35-110 days.

## 9. Grand totals

| Category | Built scope | Written + planned (ch1-5) | All |
|---|---|---|---|
| Characters (assets) | 12 (L1, M2, S9) | 53 (L3, M10, S40) | **65** |
| Unique props (kinds) | about 66 (27 placed + 14 system + 25 dressing) | about 110 | **about 176** |
| Environment kits | 6 | 15 | **21** |
| Humanoid animation clips | 71 | about 50 | **about 121** |
| VFX | about 21 | about 10 | **about 31** |
| Rough artist-days | about 185-370 | about 280-595 | **about 465-965** |

Built-scope days = characters 18-34, animation 60-118, props 32-66, kits 32-63, VFX 13-30, UI 15-30, audio 15-30. These ranges are planning assumptions (see "How to read this"), not quotes.

**Biggest cost drivers:** paired takedown animations, the player character (third person), chapter 4 crowds (20+ guests with group behaviour), the 8 large planned kits (vertical annex, control hall, plant, gala venue, ballroom, backstage, outdoor yard, tower), and readable lighting in every level.

**Cheapest scope cut that keeps the game:** build chapters 1-2 (one office building, about 7 kits, about 27 characters) first; they reuse most props and need no crowds, outdoor weather or towers.
