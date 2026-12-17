# Critic round 4: art and visuals (2026-12-17)

Played: a copy of `game/apps/web/dist` (built 16:52 today), served on 127.0.0.1:8853 with `?harness&seed=7`. I drove it in headless Chromium on the real GPU (Radeon 780M, ANGLE GL) with real keys and gamepads blocked. I covered Records Vault (c1-l3) in depth, then re-checked harbour-4, c1-l1 and c1-l2.

On c1-l3 I captured:
- the briefing, start, Tab and a whole-map photo-mode view at 1280 and 1920;
- the clock strip at every labelled step;
- frame runs at about 7 fps through the 04:00 vault opening (t3934-4109) and the 04:10 van leaving (t7742-8139);
- close-ups at DPR 2 of every new prop, and the dial countdown at zoom 2.4;
- the live `?hero=c1-l3` scene against the art team's still;
- a breaker prompt probe and a loud-route attempt (Teague knocked out) to reach the shutter drop.

Shots are in `team/critique/shots/r4-art-*.png`. Scripts and frames are in the scratchpad `art-r4/`.

Caveat: other critics ran browsers at the same time (load average 16). Frame-time numbers are noisy, so I give a range from two runs.

## 1. Verdict

Big round for the shared kit. Guards now carry a torch and a cap brim, and cones have a crisp reach arc, a dashed dark-reach arc and a red wedge that fills toward you. Heard steps leave footprints, Tab is a clean blueprint, and photo mode exists.

Records Vault's clock reads well in the HUD strip, and the 04:00 beat lands in real time: the dial ticks, the slab swings, the tubes stutter on.

But the people are still pills. The takedown is still two statues. At play zoom the mission's own props fail: the vault is a magenta hairline, the breaker is drawn as a note, the mesh cage is invisible, and the yard is an empty car park. The shipped hero scene misses its own moment.

**Score: 5.5 / 10 (round 3: 5).** **Records Vault art: 5 / 10.** The clock visuals exist and are correct. The mission's set pieces don't yet read as set pieces at 1x.

## 2. Round-3 check

| id | finding | status | evidence |
|---|---|---|---|
| A3-1 | Crouch unreadable, more saturated in the dark | half | Crouch now shrinks about 15% and has an inner ring. Crouched in the dark it is still brighter green than standing in the dark (grey head vs bright green head). `r4-art-player-crouch-sheet.png` |
| A3-2 | People are 24 px pills with an eyeball | half | Guards gained a white cap brim and a torch arm with a lit tip, a real role cue. The player is still a green pill with a teardrop "pin" head. `r4-art-close-c1-l3-dial-0359b.png`, `r4-art-player-crouch-sheet.png` |
| A3-3 | Cones look like lamp light | **fixed** | Crisp orange rim, a torch dot at the root, and a dashed dark-reach arc. Lamps are soft blobs with no rim. `r4-art-old-levels-start-sheet.png` |
| A3-4 | Civilian cones in guard amber | **fixed** | The driver's and Noor's cones are lavender-grey. `r4-art-c1-l3-1920-start.png` |
| A3-5 | Hidden-guard view invisible | half | Red heel-and-toe footprints now show heard steps through walls (harbour-4 HALL, c1-l1 MANAGER, c1-l2 UPS ROOM in `r4-art-old-levels-start-sheet.png`). Not seen: the ghost age ring, the last-cone wedge and under-door torchlight (not checked live) |
| A3-6 | Takedown has no body | **not** | 1.4 s hold: both figures stand 0.5 tile apart while only the card bar fills, then a one-frame swap. `r4-art-takedown-crouch-sheet.png` (td-01..06) |
| A3-7 | KO figure is a "crushed bug" | **not** | The same black torso, line limbs and ⊗ head. `r4-art-takedown-crouch-sheet.png` (td-07..15) |
| A3-8 | HUD cards on the player | half | The prompt now sits beside the player, not on him. It now covers the action instead: at 03:59 the "DOOR · TO NORTH SERVICE PASSAGE" card sits over the anteroom for the whole 04:00 beat. `r4-art-c1-l3-0359-prompt-over-anteroom.png` (A4-6) |
| A3-9 | Tab panel covers the map | **fixed, new problem** | No panel; the world zooms out. Labels now draw under props (A4-9). `r4-art-c1-l3-1920-tab.png` |
| A3-10 | Off-screen arrow reads as "7" | **fixed, new problem** | A real triangle now, but the distance prints twice ("32 m" at the arrow and again in the corner; "17 m" twice on c1-l2). `r4-art-c1-l3-1920-start.png` (A4-10) |
| A3-11 | Landed coins look like chatting people | half | The "•••" badge is gone. Coins and cans are mint discs with a halo, still in the player's hue. `r4-art-c1-l3-1920-start.png` (931,310), (769,715) |
| A3-12 | Rugs read as lit floor or tables | half | Office rugs are cooler. The c1-l3 locker-room mat and the cage rug read as empty table outlines. `r4-art-c1-l3-props-sheet-1.png` |
| A3-13 | Exit labels collide | half | No clash on c1-l3, but a lone "EXIT" floats 2 tiles from the locked gate from 03:50, over empty concrete. `r4-art-c1-l3-1920-wholemap-0350.png` (1130,898) |
| A3-14 | Minimap "YOU" is the old token | not checked | Pause screen not captured this round |
| A3-15 | Top-centre lane stacks chip, caption and bubbles | half | The clock strip now owns top centre. Captions moved right ("[footsteps]", c1-l1). Bubbles still overlap prompt cards ("Watch says the count's due" over the passage card, vault sheet t3934-3968) |
| A3-16 | Two identical stacked bubbles | not checked | No 2-guard spot staged |
| A3-17 | Spotted tint is a full-screen wash | **fixed** | Centre stays neutral (74,70,64 → 63,60,56) while the edge goes pink (22,23,25 → 63,40,46). `r4-art-fx-sp-08.png` |
| A3-18 | 1440p drops to 32-49 fps | **not** | 1440p: 46-51 fps (c1-l3 50.8, harbour-4 46-47, c1-l2 42). 1080p: 57.5-58.5 on a quiet run. `art-r4/perf-r4.txt` |
| A3-19 | Motes read as dirt specks | **not** | Grey specks are still everywhere, across the whole c1-l3 yard too. `r4-art-c1-l3-1920-start.png` |
| A3-20 | Deutan: player and guard both olive | **fixed by shape** | The cap brim and torch give a cue that doesn't depend on hue (not re-simulated) |
| A3-21 | No hero frame | **half** | F2 photo mode and `feel/hero.json` exist (owner Q4 done). The live c1-l3 hero misses its moment (A4-1) |

Tally: 5 fixed (2 with a new problem), 10 half, 4 not, 2 not checked.

## 3. New findings

RV = Records Vault.

| id | finding | evidence | fix | severity | size | class |
|---|---|---|---|---|---|---|
| A4-1 RV | **The shipped hero scene misses its own moment.** The staging script runs to tick 4004 with no frames drawn. The slab is already fully open, the vault tubes never strike, and both guards face away from the vault. The art team's still was taken on a copy of the map (tall vault shelves, slab mid-swing, tubes lit), so the still doesn't match the build | `r4-art-hero-c1-l3-1920.png` vs `packs/art/feel/shots/hero-c1-l3-vault-opening-1920.png` | The hero stage should freeze at tick 3998, then let real frames run about 0.9 s into the swing before photo mode freezes. Or add a `{ frames: ms }` hero step. Retake the still from the live build only | high | S | fix |
| A4-2 RV | **The vault door is a magenta hairline at play zoom.** The "vault" is a 0.15-tile bar the same thickness as any door, with a 14 px cog dial and a dark ⊕ wheel. Open, it is a blue door leaf. It has no mass, so the mission's title object reads as "locked door" | `r4-art-c1-l3-0359-prompt-over-anteroom.png`, `r4-art-c1-l3-vault-opening-sheet.png` | Draw the vault as a thick slab (0.45 tile) with a steel bevel and 4 bolt pins. Make the dial a 0.6-tile face on the anteroom side with the 12 ticks visible at 1x, and the slab's swing arc a solid fan, not the dashed door arc | high | M | fix |
| A4-3 RV | **The stacks breaker is drawn as a readable note.** `breaker-stacks` is a `note.readable` stand-in. Its prompt card says **"Readable note"** with the verbs cut and restore, right next to a second, identical note icon. Lantern says "Dark stacks pull somebody to the breaker", but there is no breaker on screen. The clever route's key prop is invisible | `r4-art-c1-l3-breaker-prompt.png`; harness `prompt()` = `{"name":"Readable note","primary":"cut"}`; sidecar `fuseBoxes[0].standIn` | Ship `fuse.box`: a wall box with a lever, a lit LED that goes dark when cut, and the class colour of a switch. Give it the item name "stacks breaker" | high | S | fix |
| A4-4 RV | The mesh cage doesn't read. Its 4 `partition.mesh` edges draw as a faint dotted strip (north) and nothing visible (west, behind the lift). The player walks into a wall he can't see. The mission makes "through the cage mesh Sable watches the corridor" a sightline | `r4-art-c1-l3-props-sheet-2.png` (cage), `r4-art-c1-l3-1280-alert.png` | Draw the mesh as a 2 px steel frame with a diamond cross-hatch at 35% alpha, plus posts at each end. It must read as a wall that light and sight pass through | medium | S | fix |
| A4-5 RV | The warned time fades out. The warn pulse runs the step's time opacity from 1.0 down to 0.36, so at the trough the most urgent number on screen has 1.7:1 contrast (rgb 191,164,130 on 224,217,199). Normal times have 11.9:1 | `r4-art-clock-strip-sheet.png`; computed-style samples every 150 ms in `art-r4/pulse.mjs` | Pulse the underline or the stamp's background, never the number. Keep the time at full ink, and make the urgency a colour swap to the accent | medium | S | fix |
| A4-6 RV | The prompt card covers the 04:00 beat. Crouched at the passage door, the player's door card sits over the anteroom centre from 03:59 to 04:01, with Sable's bubble stacked on it | `r4-art-c1-l3-vault-opening-sheet.png` (every frame) | Fade a prompt card to a small key chip when the player hasn't moved for 1.5 s. Or place it on the player's side away from any visible NPC | medium | S | fix |
| A4-7 RV | The clock shows HH:MM only. At 3x time the stamp stays on "03:54" for 20 real seconds while the steps show seconds ("ROLL CALL 03:51:30"). Waiting looks frozen, and you can't read "how long until" off the clock | strip samples t573 "03:51" vs step "03:51:30" | Show seconds in a lighter weight (03:54**:30**), or add a 12-segment sweep that fills each facility minute. The clock has to tick to make waiting tense | medium | S | fix |
| A4-8 RV | The van leaves badly. At 04:05 the driver "gets in the cab" but stands outside its east side with his cone. At 04:10 he pops out of existence. The van drives east and fades mid-yard, short of the opening gate. The van-door exit glyph stays floating on empty concrete after the van has gone | `r4-art-c1-l3-0409-driver-outside-cab.png`, `r4-art-c1-l3-van-leaving-sheet.png` (last 4 frames) | Hide the driver inside the van's view while in the cab (a silhouette behind the windscreen). Drive the van out through the gate before the fade, with headlights ahead of it. Drop the exit glyph when `exit-van` is disabled | medium | S | fix |
| A4-9 | Tab labels draw under props: "The van" is cut by the van, "Sup…" (memo) by the cage desk, "Ya d gate (lock…" by the gate stairs | `r4-art-close-tab-labels-c1-l3.png` | Labels in the top layer with a paper backing, placed by the free-spot search | medium | S | fix |
| A4-10 | The off-screen distance prints twice (at the arrow and again in the screen corner) on c1-l2 and c1-l3 | `r4-art-c1-l3-1920-start.png` ("32 m" ×2), `r4-art-old-levels-start-sheet.png` ("17 m" ×2) | One label, inside the arrow's inner side | low | S | fix |
| A4-11 RV | The yard is an empty 18 x 10 car park: flat dark concrete, motes, 6 crates and a van. There's no canopy overlay (asked for in the art spec), no parking lines, no bollards, no light falloff edge at the canopy. The first 60 s of the mission (the "first tense space") is the dullest frame in the campaign | `r4-art-c1-l3-1920-start.png`, `r4-art-c1-l3-1920-wholemap-0350.png` | Canopy band with posts and a soft shadow edge, painted bay lines with wear, a gate floodlight that throws the chain's shadow, wet patches that pick up the lamp. All mood-only | medium | M | fix |
| A4-12 RV | The yard gate exit is drawn as a staircase with an up arrow in a closet past the gate. You leave a yard on foot through a staircase | `r4-art-close-c1-l3-gate.png` (`exit-gate` uses `stairs.basic`) | A street exit glyph: a kerb line, the pavement beyond, and the EXIT sign on the gate post (lit only once unlocked) | low | S | fix |
| A4-13 RV | The cross-aisle "band of light" is three fog blobs. The mission's risky crossing doesn't read as a band, and the stacks (the main play space) are near-black with only the shelves visible. On the cross-aisle the meter says DIM, not LIT | `r4-art-c1-l3-1280-lit.png`, `r4-art-close-c1-l3-stacks-north.png` | Long tube fixtures over the aisle with an elongated pool (an ellipse along x), and a hard edge where shelves cut it | medium | S | fix |
| A4-14 RV | The vending machines read as fridges or filing cabinets: beige boxes with lines and a blue strip, no product grid, no front glow. Two grey `crate.small` looks in the yard read as safes | `r4-art-c1-l3-props-sheet-1.png` (vending), `r4-art-c1-l3-1920-start.png` (1660,958) | A 3x4 product grid behind glass, a coin slot, and a 1-tile cool glow pool on the floor in front (mood, plus the existing `light.vending`). Drop the metal crate variant in yards | low | S | fix |
| A4-15 | The caught card covers about 60% of the screen. The catch replay plays in the top third, with the player at the card's top edge, half hidden | `r4-art-c1-l3-1280-caughtfreeze.png` | Card at 40% height, docked right. The replay centres the pair in the free area. Move the card to the paper dossier style too (A24) | medium | S | fix |
| A4-16 | The clock strip is not in `hudRects()`, so the camera push and the prompt and bubble placement don't avoid it | harness `hud()` lists objective, keys, alarm, prompt, pin-arrow and light-meter only | Add `clock-strip` to `hudRects` | low | S | fix |
| A4-17 RV | The vault shelves in the live map are `shelf.basic` (low tables of boxes). The art still and STYLE show `shelf.tall` records stacks. The vault looks emptier than the stacks it guards | `r4-art-close-c1-l3-vault-open.png` vs the art still | Use `shelf.tall` in the vault, and give the ledger a lectern or desk so it isn't a halo on bare floor | low | S | fix |
| A4-18 RV | The shutter drop couldn't be seen live. After knocking out Teague at t69, his radio checks were missed at t650 and t1850, but no `guard_missing` came in 5,000 ticks (the body was found first, at t374). The shutter's roll-down and its dust were only seen in the art still | event log in `art-r4/shut2.mjs` output | Tech or levels: confirm `guard_missing` fires for a downed guard whose body is hidden. Art: add a red floor-line blink during the 30 s delay (in STYLE; not seen) | medium | S | fix |

Count: 0 blocker, 3 high, 10 medium, 5 low (18 findings; 13 Records Vault).

## 4. Improvements

| id | corner | improvement | inspired by (what it does) | how it fits ours | effort | impact |
|---|---|---|---|---|---|---|
| A4I-1 | clock | A **wall clock in the world**: a ring of 12 ticks drawn on the floor plan in each key room (desk, anteroom, yard canopy), with the minute hand sweeping. Near a step, the ticks before it glow in the step's colour | **Hitman (2016)**: the schedule lives in the world (people check watches, clocks), so you plan by looking, not by a menu. **Majora's Mask**: the clock tower is a landmark you read from anywhere | Turns the HUD strip into a place. Waiting in the passage cabinet becomes watching a hand creep. Original: it uses our plan-drawing language, not a clock face | M | high |
| A4I-2 | vault beat | **04:00 as a set piece**: an 80 ms hit-stop at the unlock, the dial flashes white, a dust ring falls off the slab, the swing in 3 stages (bolts withdraw, slab cracks, swing), and the tubes strike one after another along the room | **Payday 2**: the vault opening is a held, audible moment the crew gathers for. **Mark of the Ninja**: big state changes get a beat of stillness | Our only scheduled peak. It already has the parts (swing, tubes, ring). Sequencing and a stop frame make it the trailer shot | S | high |
| A4I-3 | vault / props | **A weight scale for doors**: plain door 0.15 tile, heavy door 0.3, vault 0.45 with a bevel. Thickness is the "how hard" read | **Into the Breach**: an object's importance is its silhouette weight. **Gunpoint**: doors and hatches read by build | One rule across the kit, so every heavy door in later missions reads at once | S | medium |
| A4I-4 | clock strip | **A timeline ribbon** under the strip: the 20 facility minutes as a thin bar, step marks as pins, "now" as a moving cursor, and the van as the right end | **Invisible Inc**: the alarm tracker is a dial you can see filling, so time pressure is a shape. **XCOM 2**: a mission timer shown as pips | Shows "how long until" and "how much is left" in one glance without reading numbers. It also works on the briefing dossier as a printed schedule | S | high |
| A4I-5 | briefing | A **printed shift schedule** on the dossier: a typed timetable (03:51:30 roll call … 04:10 van), with Lantern's pencil circles on 04:00 and 04:10 | **Papers, Please**: rules arrive as in-world paper. **Hitman** briefing: intel shown as photos and documents | Our dossier style already exists, and the clock is the mission's lesson. Teach it on paper before play | S | medium |
| A4I-6 | characters | Finish the figure job: the player gets a hood point that trails behind (heading), the head becomes a dark disc with a 2 px rim, not a teardrop, and crouch drops to 70% with a darker fill (never brighter) | **Hotline Miami**: one bold silhouette cue at tiny size. **Mark of the Ninja**: crouch reads as a clearly smaller, darker shape | Guards now have brim and torch. The player is the last pill on screen | M | high |
| A4I-7 | takedown | Grab, struggle, hit-stop, drop (carried over from AI-10). The KO figure becomes the same capsule lying on its side, desaturated | **Mark of the Ninja**: short, readable kills. **Sly Cooper**: a squash-and-stretch knockout reads in silhouette | In c1-l3 the takedown has a clock cost (the roll call), so the beat deserves weight | M | high |
| A4I-8 | yard | **A lit dock yard**: canopy posts, painted bays, a floodlight throwing the gate chain's long shadow, puddles that mirror the canopy lamp, and the van's headlights on from 04:09:30 | **Shadow Tactics**: outdoor maps are composed with light pools and props that make safe paths readable. **Desperados III**: night maps read through lamp pools and their edges | The yard is the mission's first and last frame. The headlights double as a clock warning without HUD | M | medium |
| A4I-9 | mesh and glass | A **see-through materials family**: glass (pale band, done), mesh (diamond hatch with posts), bars (vertical rods). Each casts its pattern softly onto the floor where a lamp is behind it | **Monaco**: materials read by pattern from far away. **Gunpoint**: glass and grates are distinct | A cage you can see is a sightline you can plan. The light pattern is a free mood layer from the existing lightmap | S | medium |
| A4I-10 | clock lights | When a circuit dies (the breaker), tubes **die** in the reverse of the strike (flicker, glow ends, out), and in the dark stacks a fixer's torch beam comes looking | **Alien: Isolation**: lights failing is a threat signal. **Mark of the Ninja**: light changes are the game state | Reuses `clockfx` strike code in reverse. Lowell's slow torch walk (not built) becomes the visible cost of the clever route | S | medium |
| A4I-11 | performance | Bake light, fog and contact layers at a fixed size and composite per frame (carried over from AI-19). Budget 60 fps at 1440p on this iGPU | **Monaco**: low-detail soft masks by design | 1440p still sits at 42-51 fps | M | medium |
| A4I-12 | hero / photo | A **"moment" button in photo mode**: step the sim ±1 tick while frozen, so anyone can find the frame where the slab is mid-swing. Hero scenes store a tick, not a script result | **Forza / Spider-Man photo modes**: scrub to the exact frame. **Hades**: store shots show one peak frame | Fixes A4-1 for every future hero scene and makes trailer capture repeatable | S | medium |

## 5. Corners checked

- Records Vault, at 1280 and 1920:
  - briefing, start, Tab, whole map, and the stacks on the cross-aisle;
  - alert, caught freeze and caught card;
  - the clock strip at t27, 573, 1941, 1966, 2021, 4116 and 8149, plus the warn pulse sampled every 150 ms;
  - the 04:00 vault opening (frames t3934-4109, with the dial at DPR 2 zoom 2.4 at t3860 and t3975), the tube strike and the unlock ring;
  - the 04:05 cab and the 04:10 van leave (frames t7742-8139), and the gate after;
  - the breaker prompt;
  - the shutter: tried through the loud route, not reached (A4-18);
  - every new prop at DPR 2: shelf.tall, locker.row, locker.hide, locker.taped (14), vending, console, desk.security, lift, mesh cage, shutter, dock plate, van, gate, vault before and after;
  - the hero `?hero=c1-l3` against the art still, and `?hero=c1` (Dead Hours).
- Older levels:
  - harbour-4, c1-l1 and c1-l2: start, lit, alert, caught;
  - player stand, crouch and crouch-walk, dark and lit (crouch held);
  - the takedown hold, KO, drag and carry (harbour-4, Noor);
  - spotted tint measured at centre and edge;
  - coin throw frames (too small to judge, not scored);
  - the footprints, torch, brim, reach arcs and fill-toward-player wedge.
- Frame time at 720p, 1080p and 1440p on c1-l3, c1-l2 and harbour-4 (two runs).

Not checked: the ghost age ring and last-cone wedge, under-door torchlight, the coin aim arc (AI-11), unlock flash on normal doors, reduced-motion variants, colour-vision sims, the pause screen and minimap, harbour-4-classic, shapes-demo.

## 6. Owner questions

1. **Make the 04:00 vault opening a held set piece (A4I-2, A4-2)?** A thick slab, a readable dial at 1x, a hit-stop, staged bolts, tubes striking in sequence. Visual only. *Recommend yes.* It is the mission's hook and its trailer frame, and today it reads as a door turning blue.
2. **A wall clock drawn in the world plus a timeline ribbon (A4I-1, A4I-4)?** The HUD strip stays. *Recommend yes, the ribbon first (S).* The clock is the mission's one new system, so it should be the most visible thing on screen, and waiting needs a moving hand.
3. **Retake hero stills only from the live build (A4-1, A4I-12)?** No more stills from copies of the map. *Recommend yes.* Today's still promises a frame the build cannot produce.

## 7. Top 5 (most score per change, in order)

1. **The vault reads as a vault, and its beat is held** (A4-2, A4-1, A4I-2, A4I-3, A4I-12): a thick slab, a 1x dial, a stop frame, and a live hero shot. Records Vault +1.5, overall +0.3.
2. **Ship the missing c1-l3 props** (A4-3, A4-4, A4-11, A4-12, A4-13, A4-17): a real breaker, visible mesh, a dressed yard with canopy, a gate exit, a cross-aisle tube band, tall vault shelves. Records Vault +1.
3. **A clock that ticks** (A4-5, A4-7, A4I-4, A4-16): seconds or a sweep, a pulse that never fades the number, a timeline ribbon. Records Vault +0.5, and waiting stops looking frozen.
4. **Finish the figures** (A3-1, A3-2, A3-6, A3-7, A4I-6, A4I-7): the player silhouette, a crouch that's darker and smaller, a takedown with a body, one lying-figure language. Overall +1.
5. **Nothing covers the action** (A4-6, A4-15, A4-9, A4-10, A4-8): prompt cards that step aside, a smaller caught card, labels on top, one distance label, a van and driver that leave properly. Overall +0.5.
