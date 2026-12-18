# 3D asset inventory (for budgeting)

Source: entity counts from `game/maps/harbour-4b.json`, `c1-l1.json`, `c1-l2.json`, `c1-l3.json` (shipped) and `harbour-4.json`, `harbour-full.json`, `shapes-demo.json` (extras); `packs/art/manifest.json` (53 icons), `packs/art/states.json`, `packs/art/tokens.json` (fx, motion); `content/story/characters/`; `team/missions/CAMPAIGN-BIBLE.md` (17 missions, round 3), `content/story/LEDGER.md`; `content/audio/sounds.json`; `packs/art/STYLE.md` and `feel/hero.json` (round 3 figures, torch, tracks, photo mode, hero scenes); `packs/art3d/` (free assets already downloaded). Counts re-synced 2026-12-17 after the Records Vault (c1-l3) build. Budget rule (owner, 2026-12-17): zero money, free sources only; see 2d-to-3d.md "Free-only 3D pipeline".

## How to read this

- **Count**: how many are placed (shipped = prologue, c1-l1, c1-l2, c1-l3) or needed.
- **Reuse**: in how many of the 4 shipped levels it appears (rows written before c1-l3 count out of 3); high reuse = build once, place often.
- **Tier**: S simple (a variant, a recolour, a small prop, a library clip), M medium (a new base mesh or rig outfit, a moving or interactive prop, a custom clip), L large (a hero character, a big set piece, an environment kit with many pieces).
- **Rough effort guide** (a planning assumption for one mid-level artist in a stylised low-poly style, not measured): characters S 0.5-1 day, M 3-5, L 8-15; props S 0.25-0.5, M 1-2, L 3-5; animation clip from a library 0.25, custom 1-2, paired takedown set 3-5; environment kit S 2-3, M 5-10, L 10-20; VFX 0.5-2 each. Realistic PBR is about 2-3x; CC0 kits and mocap libraries can cut 30-50%. Level blockout, lighting and dressing time is not included.

## 0. Built by the forge so far (2026-12-17)

Source: `forge/out/manifest.json` and `forge/out/vfx-manifest.json` (counted 2026-12-17), `forge/DECISIONS.md` round 3 and 4 entries, DESIGN.md "2D retired" and "Forge merges into this repo". 2D is retired; these forge outputs are the game's art (see 2d-to-3d.md "Direction now"). Style: chunky, KayKit-like cartoon.

| Kind | Built in the forge | Needed (this file) | Still missing |
|---|---|---|---|
| Props and kit pieces | 86 manifest assets: about 45 props, 26 kit pieces (8 wall, 11 floor, 2 partition, stair, stairs, skirting, ground, marking) and 15 `dress.*` set-dressing items | about 79 prop kinds and 8 kits for the built scope; about 182 and 22 in all | the rest of the built-scope props; angle and arc wall pieces are mapped as stretched wall pieces for c1-l2 (a real arc piece is still wanted); every planned kit for chapters 2-5 |
| VFX | 13 (alarm beacon, takedown burst, torch beam, guard view cone, guard footprints, dust fall, hidden-guard ghost, exit glow, light under a door, last-seen marker, objective marker, warm light pool, sound pulse ring) | about 32 built scope, about 43 in all | about 19 for the built scope |
| Characters | 3 game characters on rig humanoid-v2 (in the game since 3D step 2): `guard.basic`, `civilian.basic`, `player.basic` (plus `guard.blocky`, kept only to compare). Chunky by proportion: mitten hands, thicker limbs, legs unchanged, 3.4-3.7k triangles. Since 2026-12-18: 1.70 m tall, head proportion 1.70 (was 1.9x, about 4.7 heads), merged into 2-3 primitives (below) | 16 built scope (L1, M2, S13), 72 in all | the named variants (outfit, head, hair, accessory) for every named character |
| Rig | humanoid-v2: 40 bones, VRM names, shoulders and two-joint fingers; v1 retired | one shared skeleton | none |
| Clips, main library | 50 clips in `anim/humanoid-v2.glb`: procedural and mocap-derived locomotion (walk, walk_guard, walk_brisk, walk_cautious, sneak, sneak_fast, jog, run, crouch_walk, drag_body), idles, 3 role overlays, the turn table (L/R at 90, 135, 180), **12 stop clips** (L/R per gait, feet planted at 0.00 m/s) and **18 simple single-character clips** (crouch in and out, peek L/R, hide in and out, body pick-up and drop, strike with an impact event, caught, listen, use high) | see section 2 | see section 2 |
| Clips, imported | 49 clips in `anim/humanoid-v2.imported.glb`, retargeted from free libraries (CC0, CMU, 100STYLE CC BY 4.0, credited) | | |

**Chapter-2 openers, first slice (`forge/DECISIONS.md`, 2026-12-17; request in CAMPAIGN-BIBLE 3a.5, catalogue in systems/difficulty.md):**

| Asset | State | Status |
|---|---|---|
| `sign.floor` (straight, crooked), `kettle.office` (idle, boiling; steam socket), `blinds.window` (open, shut), `pickup.bottle` and its shards, `radio.portable` (off, on) | new assets | built |
| `printer.basic` jammed; `dress.phone.desk` ringing and off-hook; `lift.basic` called plus a bell socket; `dress.lamp.desk` off and turned; office and basic chairs turned | new states on existing specs | built |
| steam VFX for the kettle | | to do |
| 5 lure rows in distractions.json (`kettle_boil`, `lift_bell`, `sign_crooked`, `lamp_moved`, `chair_moved`) | game data | to do |
| `clock.alarm`, `bell.desk`, `tv.wall` and the other 11 new assets of the request (chapters 3-5) | | to do |

- **Amber marks an active-lure state** on props (red clashes with the guard colour).
- Game-side needs: a sound ring or icon for the ringing phone (its key is 2-3 px at game zoom), switching the light off for the desk lamp, applying the state scale for the blinds.

**Asset gaps found by the 3D steps (`team/handoff/3d-step*.md`):**

- Sets: the c1-l3 vault lamps (`lamp-vault-1`, `-2`) have no light in `records-vault-full`; lamp placements need an entity id; c1-l2's set exists but is not wired to the game yet (untested).
- Clips: in-place stop clips (the sim owns position, so stops slide 0.2-0.8 m); crouch turns and crouch peeks; a drag idle; a standing player idle in the manifest idle table.
- VFX: sha256 per VFX in the manifest; a brighter hidden-guard ghost for night floors; a dashed route-path material; a thicker cone rim.
- Locomotion polish done (owner walk-mode feedback): wrist caps on every CMU-derived clip, an even mitten curl, a skin-clearance pass (hands 2 cm off the torso, 1 cm off the thighs), run elbow fold +40 to +10 deg, and a new `walk_player` clip at 2.0 m/s with stops (proposed in the manifest, not yet the game's gait table).

**Forge changes 2026-12-18 (scale fix, light-merge, lamp range, loop 1 art fixes, lamp stubs; `forge/DECISIONS.md`, `forge/critique/scale-fix.md`, `light-merge.md`, `loop1-art-fixes.md`):**

| Change | What a rebuild must keep |
|---|---|
| Characters 1.70 m, head 1.70 (was 1.92 m, head 1.9) | the scale and head rule; door leaf 0.90 x 2.20 m with a flush `wall.end.door` (0.92 m between casings); van 5.0 x 2.1 x 2.45 m on a 5x2 footprint |
| Gaits re-authored at speed set B, rates about 1.0 | `walk_guard` 0.9375 m/s (103 steps a minute, 0.55 m steps), `sneak_fast` 1.406 m/s (gait kind walk, never leaves the floor), `walk_cautious` 0.469 m/s (a searching creep), with regenerated stops; every gait at a rate in 0.8-1.25 or the feet slide |
| Characters merged | one vertex-coloured `char_body` plus glint, steel and lens (player 12 to 2 primitives, guard 14 to 3, civilian 10 to 2); an engine must multiply the body lift by the vertex colour; `char.guard.cap` and `char.guard.band` slots replace `char.guard.rose` |
| Movers are not merged | **`merge: false`** on `vehicle.van`, `van.doors`, `door.basic`, `door.vault`, `shutter.roll`, `gate.chain` in the map mapping: anything the sim moves or cuts stays its own node |
| Lamp `range` from the sim radius | hypot(radius, 2.4 m), intensity rescaled; `lamps.rangeFrom: "simRadius"` |
| Lamp occlusion mask | `extras.forge.lightMask` on scenes and lights: top-down per-lamp channels plus visibility polygons |
| **`lamp.stubs` contract** | per scene, `lamp-stubs-<material>` mesh nodes (`role: "lamp.stubs"`, `fadeOverCharacters`, `castShadow: false`, `merged.instances = { <lamp>: [firstIndex, indexCount] }`); per lamp a mesh-less `lamp-stub-<lamp>` anchor (`role: "lamp.stub"`, `lamp`, `entity` (not `entityId`, so it stays out of the set's entities), `light`, `materialState`, `radius: 0.11` (0.16 before loop 2; the anchor centre sits about 0.12 m higher since the rod), `fadeOverCharacters: true`, `meshes`); the scene's `extras.forge.lampStubs` states the fade rule (about 25% over about 0.15 s where the stub's screen disc covers a character). Stub material states server, vault and exit come from `lamps.materialStates`. Cost: +4 main draws in records-vault-full (12 lamps), 0 shadow draws |
| Floor grid removed | floors are one seamless undercut slab per tile; no separate `floor.grid` |
| Props under 0.45 m | cast no moon shadow |

**Forge changes 2026-12-18, loop 2 art fix (`forge/critique/loop2-art-fixes.md`, `forge/DECISIONS.md`):**

| Change | What a rebuild must keep |
|---|---|
| `lamp.stub` geometry | a 0.22 m disc (was 0.32) with a `metal.dark` ring and a 0.24 m dark drop rod above it, so it reads as hanging from the ceiling; lens `lit.lamp` #c89048 at emissive 0.55; 132 triangles (was 140); node contract unchanged (`lamp.stubs` merged nodes, `fadeOverCharacters`, `merged.instances`); anchor radius 0.11 m |
| Floor decals (new specs) | `decal.contact.edge` (0.25 m band at a wall foot), `decal.contact.side` (the east and west one, one decal layer up), `decal.contact.pad` (under props 0.5 m or taller, footprint + 0.12 m), `decal.scuff`, `decal.patch` (worn patch), `decal.drain`, `decal.tape` (bay-line T end) and `decal.tape.run` (bay-line run, 1-4 tiles, offset 0.3 across its tiles). Tagged `kit, decal, floor-mark`, never `floor` (a flat decal has no height, so it is exempt from the footprint-height check). Placed by the map converter: seeded per zone kind on free tiles (`dressing.decals` in the map mapping: pools per kind, contact rules, line rules). They merge into the floor's vertex-colour buckets, so they cost about +2 main draws per scene |
| Floor value variation | not an asset: a smooth +-8% value field (2.5 m value-noise cells, per vertex) applied to merged floor tiles at scene build (`engine/scene-floor.mjs`) |
| Box tones | 3 cardboard tones (base, `cardboard.grey`, `cardboard.dark`) built into `shelf.basic` and `shelf.tall` and as scatter props `dress.box.archive.grey` and `dress.box.archive.dark` |
| Player | hood #161413, 4 cm hood trim, 3 cm belt piping (art-direction.md) |

Marks placed: records-vault-full 246 contact bands, 44 pads, 19 scuffs, 6 patches, 5 drains, 44 bay-line pieces (main draws 457 -> 459; worst game view 263 -> 267, 409 -> 413 with shadows; +1.2k triangles). c1-l2-full 332 / 69 / 25 / 8 / 9 / 36 (main 656 -> 660; worst view 381 -> 386; +1.6k triangles).

Gaps above now closed: in-scale characters; the van as its own node. Not confirmed in the sources this round: whether the c1-l3 vault lamps and lamp entity ids are now in the set (the stub anchors carry `entity`). Still wanted: an optional blueprint tag on walls and props (so plan lines need not be rebuilt from art boxes); in-place stop clips; crouch turns and peeks; a drag idle; the steam VFX.

Other forge facts a rebuild needs: every output is standard glTF with forge data under `extras.forge`; the hub ships embedded `.gltf`; each scene also ships a static `<id>.set.glb` carrying the game's entity ids for the loader; hand poses are finger bone keys inside clips, not morph weights (`forge/DECISIONS.md`).

## 1. Characters

One shared humanoid skeleton for every person (the 3D prototype already proved CC0 bodies and an animation library share bones by name). Named characters are variants: outfit, head, hair, build, colour, one accessory.

### Built scope (shipped levels plus extras)

| Asset | Who | Count on maps | Reuse | Tier | Notes |
|---|---|---|---|---|---|
| Player (Tally) | player | 1 per level | 3/3 | L | third person: full hero body; first person: an arms rig (M) plus a body for shadows and mirrors. Original look, never shown close in 2D; the round 3 role silhouette is a hood |
| Guard base (night security uniform) | guards | 7 (12 in extras) | 3/4 | M | peaked cap with a clear brim (the round 3 role silhouette), a lit torch always carried (round 3), radio, belt, keys; head separate for head-look |
| Kestle | guard | 1 | prologue | S | veteran, still; sits in a doorway |
| Brannock | guard | 1 | prologue | S | methodical, slow |
| Marrow | guard | 1 | c1-l2 | S | veteran, calm |
| Pike | guard | 1 | c1-l2 | S | rookie, jumpy, carries a torch |
| Sable | guard | 1 | c1-l3 | S | supervisor; clipboard, watch |
| Teague | guard | 1 | c1-l3 | S | rover, snacker |
| Lowell | guard | 1 | c1-l3 | S | new, nervous; a torch for the dark |
| Osgood | civilian, van driver | 1 | c1-l3 | S | workwear, cigarette; older, unhurried |
| Captain variant | captain | 0 (1 in harbour-full) | extras | S | rank marks, different colour |
| Civilian base (office night worker) | civilians | 3 (6 in extras) | 3/4 | M | shoulder strap and bag (the round 3 role silhouette) |
| Noor | civilian, IT | 1 | prologue | S | headphones, laptop, noodles |
| Mags | civilian, cleaner | 1 | c1-l1 | S | cleaner outfit, hoover |
| Generic office civilians | civilians | 0 (5 in harbour-full) | extras | S x2 | |

### Written (chapter 2, maps not built)

| Asset | Mission | Tier |
|---|---|---|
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
| Built (shipped + extras) | 1 | 2 | 13 | 16 | 20-38 |
| Written ch2 | 0 | 2 | 9 | 11 | 11-19 |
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
| sneak (upright, fast, quiet) | | 1.41 m/s (speed set B; was 2.34) |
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

look-around sweep, startle (0.4 s reaction beat), radio talk (upper-body layer; also the roll-call answer), point and shout (alarm), search a corner, yank a container open, kneel to check a body, post stand (at ease), sit at a post (Kestle in the doorway; library sitting set), idle fidgets x4 (sniff, cough, keys, check watch), stand-down sigh, talk with gestures (chatter exchanges), torch held (upper-body layer on every locomotion clip; library "idle with torch" helps), door-slam stagger (held 1 s by a door shut in his face, round 3), wedge a door open (Kestle props the side door, round 3), write on a clipboard (Sable's count and signing, c1-l3), thump and feed a vending machine (Teague, c1-l3). 20 clips. Re-used from above: relight (use high), fix printer (use at waist or kneel), pocket a coin (floor pickup), close a door.

### Civilian behaviours

seated typing (laptop), sit down / stand up (library), hoover push loop (Mags), panic run, shaken idle (cower), back off (witness stare), answer phone, drink from a mug, smoking idle (Osgood, c1-l3), get into a vehicle cab (c1-l3). 10 clips (sitting partly in the library).

### Machines

Drone: hover idle, fly, dock, undock, scan sweep (mostly procedural, 5). Camera: sweep, track, alarm blink (procedural). Van (c1-l3): idle shake, rear doors, drive-off (procedural).

### Animation totals

| Group | Clips | Lib covered (placeholder) |
|---|---|---|
| Shared locomotion | 6 | 3 |
| Player | 36 | 6 |
| Victim and body | 11 | 1 |
| Guard behaviours | 20 | 3 |
| Civilian behaviours | 10 | 2 |
| **Humanoid total, built scope** | **83** | **15** |
| Machines | 5 (+ camera procedural) | 0 |
| Planned ch2-5 additions | about 51 | few |

Rough days, built scope: 15 library x 0.25 + 68 custom x 1-2 = about 72-140 (the 8 paired takedown sets, 4 modes x subdue and kill, dominate). First person: the 36 player clips become arms-only (about half the effort) plus a simple full-body set for shadows.

**Superseded by the simple scope (owner, 2026-12-17, `forge/DECISIONS.md` "keep animation simple").** The 83-clip count above assumed paired takedowns and complex choreography. The owner cut animation to simple clips only: walk, run, sneak, crouch, idle, turn, simple hide in and out, a simple peek, a simple drag, short simple reactions. **No paired takedowns:** a takedown is one short single-character strike plus the victim's existing fall, or a cut. The figures that now apply:

- Simple scope: about 63 humanoid clips (animation critic round 4). Before the round-4 fixer, about 37 of them (about 59%) were covered.
- The critic's plan for the gap: about 20 small clips, about 4-5 agent-days. The round-4 fixer then made 18 simple clips and 12 stop clips and completed the turn table (section 0).
- Still to make (character fixer round 4): crouch peeks and crouch turns, door close, point and shout, cower, seated typing and phone, the dragged victim pose. The c1-l3 behaviour clips above (clipboard, vending machine, smoking, van cab) and the planned ch2-5 additions still need a simple-scope recount.
- Owner feedback on the walk mode (DESIGN.md, 2026-12-17): walk and run need improvement and the hand movement looks weird; the locomotion polish pass has landed (section 0).
- Decided 2026-12-17: speed set B drops the player walk to 1.72 m/s (systems/movement-stances.md); a level retune is in progress. The 18 simple clips are wired in the game's animation driver (systems/animation-driver.md); peek, listen and use high still wait for the sim view to expose them.

## 3. Props

### Placed on the shipped maps

| Prop | Placed (3 shipped before c1-l3) | Reuse | In extras | Variants | Tier | 3D notes |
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

New with c1-l3 (73 entities on its map: 13 lamps, 8 tall shelves, 6 crates, 5 notes, 4 shelves, 4 mesh partitions, 2 doors, 2 documents, 2 chairs, 2 cabinets, and the kinds below):

| Prop | Placed | Tier | 3D notes |
|---|---|---|---|
| vault door with dial | 1 | M | 2 m wide heavy slab, hinge swing, dial with a moving pointer and 12 lit ticks |
| roll shutter | 1 | M | rolls into a drum housing; dust |
| chained gate | 1 | M | chain and padlock, gate swings open |
| delivery van (with rear doors as the exit) | 1 | M | 4 x 3 m; a crouchable interior (hide and spawn), cab door, idle shake, exhaust, drive-off |
| override console | 1 | S | hold-to-use, screen emissive |
| security desk | 1 | S | long desk with lamp |
| tall records shelf | 8 | S | 4 looks, blocks sight |
| locker row (incl. 2 usable hide lockers) | 4 | S | hide lockers open and fit the player |
| taped locker (Haskett's 14) | 1 | S | tape X, number plate; readable |
| vending machine | 2 | S | lit glass strip, buzzing light, 4 looks; lure target |
| dock plate | 1 | S | flat, hazard edge |
| mesh partition | 4 | S | see-through, solid; cross-hatch |

**39 unique placed prop kinds (27 before plus these 12); 418 placed entities on the 4 shipped maps (404 without spawns and characters), recounted from the map files after c1-l3** (488 more in the extras). Door states now include night-locked, propped and clock-locked. The stacks breaker uses a note stand-in; the existing fuse box mesh covers it.

### Needed by built systems but not placed yet

bottle (and shards), desk phone, radio, alarm clock, TV, coffee machine, CCTV camera (M: pan mount, lens light), alarm panel, keycard reader, floor vent, wall vent, laptop, headphones, hoover, guard torch (held, with a working light; round 3). **15 kinds**, mostly S.

### 3D-only dressing (2D never needed it)

Ceiling tiles and grid, wall clocks, fire extinguishers, exit and room signs, window blinds, skirting, notice boards, keyboards, mugs, paper stacks, cable trays, conduit, pipes, air vents in ceilings, door handles and kick plates, coat stands, filing trays, desk lamps, wall art, power sockets. About **25 kinds**, S each, high reuse. (Poly Haven CC0 already in `packs/art3d`: metal office desk, drawer cabinet, wooden bookshelf, school chair, laptop, desk arm lamp, notepads, binder, potted plant, plus floor, plaster wall and pine door textures and a night office HDRI.)

### Prop totals (built scope)

| | Kinds | Variant looks | Rough days |
|---|---|---|---|
| Placed | 39 | 45 extra variants (15 furniture kinds x 3) plus about 12 (tall shelf, locker row, vending machine) | 22-44 + variants 6-13 |
| System, unplaced | 15 | | 5-11 |
| 3D-only dressing | about 25 | | 6-13 |
| **Total** | **about 79** | | **about 39-81** |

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
| Basement record stacks and vault | c1-l3 | archive shelving, mesh cage office, vault door, override console, security desk, vending corner, locker room, dark service passage | M |
| Loading dock yard | c1-l3 | half outdoor: canopy, ramp with roll shutter, chained gate lane, floodlight, crates, concrete, the van | M |

**8 kits built scope; rough 42-83 days.**

### Planned (from the mission bible)

| Kit | Mission | Tier |
|---|---|---|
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

**14 planned kits (1 S, 5 M, 8 L); rough 107-213 days.** Chapters 1-2 mostly reuse the office building; chapters 3-5 each need new kits, except Day Rate, which re-lights and re-dresses the chapter-1 maps.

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
| Clock visuals (c1-l3): time-lock dial countdown, heavy door swing and shutter roll with dust, tube strike-on and light pulse, van idle and drive-off with exhaust | yes | 4 x S |
| Planned: masks (steam, rain, plant noise haze, fireworks, smoke, wind debris), lightning flash, drone searchlights, EMP burst, stun arc, dawn light ramp, daylight sun shafts (Day Rate) | ch2-5 | 11 x S-M |

**About 32 effects built scope (rough 20-47 days) plus about 11 planned (11-28 days).**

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
| Facility clock time card (built in c1-l3), leads list on the Tab view, map pins from notes, per-level badge chips | 4 | S |
| Planned: escort orders, earshot meter | 2 | S |
| Title and menu backgrounds | 3 | M |
| Fonts: UI font and Tally's hand font | 2 | (licence) |

Rough 18-36 days. Keeping the 2D renderer for the map screen and briefing stills saves most map art.

## 7. Audio (for completeness)

113 synthesised sounds, 15 ambience beds, 5 music tracks (incl. the menu) with per-level motifs, a murmur voice system, call-and-answer radio, a clock cue map. In 3D: keep the synth recipes (cheapest, and the zero-budget default) or rebuild with free CC0 foley for realism (a sound pass; about 18-36 days for the built scope).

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

Planned props: about 103 new kinds across chapters 2-5 (about 8-10 per mission; c1-l3's 12 kinds are now built: vault door, van and others; still planned: vents, cargo lift, print hub, switchboard, carts and track, shutters, valves, lectern, place cards, chandeliers, wine racks, rigging, fence, floodlights, cell doors, transmitter, boat and more; round 3 adds Day Rate's working blinds, audit tape and partitions, the crew's recorder and trace list, a contractor's lanyard, and the other operative's traces: taped chips, a dry-cleaning ticket, a turned chair; and drops the door camera, radio jammer and melee weapon, and merges dart and taser into one stun). Rough 30-101 days.

Hero scenes (art round 3): one staged key-art scene per chapter (5), each about 1-2 days of staging and lighting in 3D: 5-10 days.

## 9. Grand totals

| Category | Built scope | Written + planned (ch1-5) | All |
|---|---|---|---|
| Characters (assets) | 16 (L1, M2, S13) | 56 (L3, M11, S42) | **72** |
| Unique props (kinds) | about 79 (39 placed + 15 system + 25 dressing) | about 103 | **about 182** |
| Environment kits | 8 | 14 | **22** |
| Humanoid animation clips | 83 | about 51 | **about 134** |
| VFX | about 32 | about 11 | **about 43** |
| Hero scenes | | 5 | **5** |
| Rough artist-days | about 230-460 | about 285-595 | **about 515-1055** |

Built-scope days = characters 20-38, animation 72-140, props 39-81, kits 42-83, VFX 20-47, UI 18-36, audio 18-36. Written + planned days = characters 79-142, animation about 51-102, props 30-101, kits 107-213, VFX 11-28, hero scenes 5-10. The c1-l3 build moved c1-l3's 4 characters, 12 prop kinds and 2 kits from planned into built and added about 15-20 days (4 clips, 4 clock effects, 12 more sounds). Round 3 moved the total up about 35-70 days (was about 465-965): the reflex takedown set, the guard torch, the hidden-guard and HUD effects, photo mode, and Day Rate's crew and daylight kit, partly offset by the cut tools. These ranges are planning assumptions (see "How to read this"), not quotes. With the zero-budget rule they are days of our own work (agent plus the owner); free CC0 packs and libraries cut about 30-50 days of modelling and animation (see 2d-to-3d.md), and about 30-40% of the work still needs a human eye.

These totals predate the simple animation scope and the forge: the 83 / 134 clip rows and the animation days count paired takedown sets, which are now cut (section 2), and section 0 lists what the forge has already built. They have not been recounted yet.

**Biggest cost drivers:** paired takedown animations (cut 2026-12-17: simple scope only, see section 2), the player character (third person), chapter 4 crowds (20+ guests with group behaviour), the 8 large planned kits (vertical annex, control hall, plant, gala venue, ballroom, backstage, outdoor yard, tower), and readable lighting in every level (including Day Rate's daylight pass and a real torch on every guard).

**Cheapest scope cut that keeps the game:** build chapters 1-2 (one office building plus the basement and dock, about 9 kits, about 27 characters) first; they reuse most props and need no crowds, outdoor weather or towers.
