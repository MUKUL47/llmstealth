# asset-forge critique, round 3: visual quality (beauty and polish)

Critic: visual quality, round 3. The only question is whether it looks good next to the best free CC0 packs (Quaternius, KayKit, Kenney), with Synty POLYGON as the paid ceiling. Round 2 baseline: `critique/round2-visual.md` (4.5/10).

Shots are in `critique/shots-visual3/`. All of them are my own renders from `viewer/index.html`, driven in one headless Chromium through the viewer's own hooks (`viewerScene`, `viewerPose`, list clicks):
- `s01`-`s15`: the `records-vault-night` scene, through the game camera and orbit close-ups;
- `c-*`: characters under the studio light;
- `p-*`: props under the studio light;
- `20`-`23`: side-by-sides with the packs' store shots, shown small for comparison only.

The scene glb I rendered is the 20:36 build, so it is newer than `previews/_scene_*.png` (20:21) and has the round 2 character fixes.

## 1. Verdict

**Overall: 5.5/10 (round 2: 4.5, +1.0). About 55% of Quaternius/KayKit quality.**

Round 2's fixes landed, and they show:
- Props now carry bevels and a baked gradient. The desk, sofa, locker, shelf and cooler would pass in a Kenney kit.
- Walls have skirting, wainscot and coping.
- Floors are real tiles and planks.
- The faces are the best thing in the forge: proper eyes, and the player finally has a face.

The night scene is the new test, and it is not yet a game you'd want to play:
- **The vault door, the scene's hero, does not render.** The locker and door leaves are missing too (V3-1).
- The scene fills under a quarter of the frame.
- A third of what is visible is near-black.
- The emissives don't bloom and nothing has ambient occlusion.
- The rooms are almost empty.

The good moments are the torch beam sweeping the anteroom, the warm lamp pools and the blue rack glow. They show the mood is reachable.

| Area | R2 | R3 | Delta | vs Quaternius/KayKit | One line |
|---|---|---|---|---|---|
| Props | 5 | **6.5** | +1.5 | ~65% | Bevels and gradient make them Kenney-tier. Still no hero features (vending, van, monitors) and no clutter. |
| Room kit | 3.5 | **5** | +1.5 | ~50% | Real trim now, but every wall is the same tall grey panel. Murky khaki floors. Nothing on the walls. |
| Characters | 4 | **5.5** | +1.5 | ~55% | Eyes and faces fixed. Still brick shoes, a visible crotch and plank epaulettes, and the player's neon belt reads as briefs. |
| VFX | 5 | **5.5** | +0.5 | ~55% (vs Kenney Particle level) | Burst improved. Beacon, sound ring, footprints and ghost are unchanged. The torch beam is a flat paper wedge. |
| Cohesion | 4 | **5.5** | +1.5 | ~55% | Props and rooms now share one language. The characters and the 20k `.hi` racks are still apart. |
| Scene mood (new) | – | **4.5** | – | ~45% | The lighting ideas are right. The missing vault door, empty rooms, no bloom or AO and a tiny frame make it a lit greybox. |

**Measured** (own script, non-background pixels, HSV value):

| Shot | Frame covered | p10-p90 | Median | Pixels < 0.08 |
|---|---|---|---|---|
| `s01` game camera | **23%** | 0.02-0.49 | 0.13 | **34%** |
| `s15` anteroom at game zoom | 81% | 0.04-0.49 | 0.18 | 18% |
| `s09` vault racks | 99% | 0.01-0.27 | **0.08** | **50%** |
| R2 `_r2_after_office-night-cut` | 14% | 0.00-0.41 | 0.11 | 45% |

The spread is healthier than round 2. The vault, the payoff room, sits at a median value of 0.08, so it is half black.

## 2. Side by side

- **KayKit Dungeon Remastered, room diorama** (`20-vs-kaykit-dungeon-room.png`):
  - KayKit's room has the same build as ours: a cutaway with thick coping on a light floor.
  - It reads instantly because of three things we lack: the **floor is the lightest surface**, **every wall carries something** (timber beams, inset stones, a banner, a shield, a window), and **props cluster on every surface** (coins, candles, plates).
  - Ours has the coping and the cutaway, but a dark floor, blank walls, one chair and one note per room.
- **Quaternius Modular Sci-Fi MegaKit** (`21-vs-quaternius-megakit.png`):
  - This is the right reference for our vault: dark and moody, yet rich.
  - Emissive strips bloom and spill colour onto the floor, metal panels catch rim light, and there are hazard accents, a central lit hero object, and AO in every crease.
  - Our racks are eight black monoliths, each with one green strip and no bloom. The hero, the vault door, is missing.
  - The mood gap is mostly **post (bloom, AO) and light placement**, not modelling.
- **Synty POLYGON Office** (`22-vs-synty-office-desk.png`, `23-vs-synty-office-density.png`; paid ceiling):
  - A Synty desk carries a monitor with screen content, mugs, a vase, binders, papers, a phone, a bag and a chair. Ours carries a blank-blue monitor, a keyboard and one paper.
  - Synty walls carry signs, clocks, vents, blinds and frames. Ours carry nothing.
  - Synty characters have a 3-4 colour zone outfit with modelled collars, ties and shoes.
  - Density and dressing are what sell their rooms, at about the same triangle budget per prop as ours.
- **Kenney Furniture and Building kits** (round 2 refs `13`/`14`, still valid): our props now match Kenney on rounding and shading. The remaining Kenney lesson is the **one signature feature per piece**, which we still lack on the vending machine, van, cooler and bin. Their trim lesson (proud frames, sills, plinths) has been learned.

## 3. Findings

Severity: high (seen in every shot), med, low. Size: S (part of a day), M (about a day), L (more).

| ID | Finding | Evidence | Fix | Sev | Size |
|---|---|---|---|---|---|
| V3-1 | **Pivot child meshes don't draw in Scenes.** The vault door slab (with its wheel, dial and ticks) is absent, so the anteroom looks into the vault through an empty frame. The hiding locker beside the player has no door. The propped and open door leaves are missing. The glb data is sound: node `door_vault-slab` (147) is in the scene tree, with finite positions, in-range indices and no animation track. The asset viewer (own parser) draws the same door fine. So the fault is in the scene load or draw path (GLTFLoader plus `scene-player.js`), not in the data. | `s10-vault-door.png`, `s13-vaultdoor-from-vault.png`, `s14-vaultdoor-high.png`, vs `p-door.vault.png` | Find out why `extras.pivot` nodes vanish under GLTFLoader, and add a scene-smoke check that every instance's pivot meshes are drawn (a pixel probe at the door's screen position). | high | S |
| V3-2 | **No bloom, no AO in the scene view.** Emissive strips, LEDs, the objective ring and the exit chevrons are flat paint. Props don't sink into floors, and wall-floor corners have no darkening. The game has a post pass (`post.ts`); the scene contract and the viewer do not. | `s09`, `s01`, `21-vs-quaternius-megakit.png` | Add `post` to the lighting preset (bloom threshold and strength on emissive, SSAO or a GTAO radius) in the scene extras, and apply it in the viewer. | high | S-M |
| V3-3 | **The scene fills 23% of the game camera frame**, and the rest is flat `#0b0e14`. It reads as a model on a table, not a game view. | `s01`, `s02`, `s03` | Fit the game camera to the play area, or crop the still; use a subtle radial gradient background in the viewer (KayKit store renders sit on a gradient). | med | S |
| V3-4 | **Empty rooms.** The anteroom has one chair and a note. The passage has a cabinet. The vault has racks and two shelves of identical dark boxes. No wall dressing anywhere: no signs, exit sign, clock, vent, pipe run, notice board, fire extinguisher or wall lamp. VI2-8 is still deferred. | `s15`, `23-vs-synty-office-density.png`, `20-vs-kaykit-dungeon-room.png` | A dressing pack plus scatter sockets (VI3-3). | high | M |
| V3-5 | **Floor and wall colours are murky.** The anteroom's `floor.lobby` lights to olive-khaki, the passage floor is near-black, and the vault floor is navy-black. Walls are one neutral grey panel everywhere, with a saturated periwinkle coping that reads as an outline, not stone or plaster. The floor is never the lightest surface, unlike KayKit and Kenney. | `s01`, `s15`, `s12` | Warm-grey or terrazzo floors one step lighter than walls; a hue on walls (green-grey institutional, or teal) per room type; a coping that is a lighter wall tone. | high | S |
| V3-6 | **Walls are all one piece.** In the scene every run is `wall.straight`: the same tall panel, the same seam rhythm, no variant. No visible light source on any wall: the cutaway removes the ceiling, so lamp pools have no fixture. | `s04-orbit-wide.png`, `s15` | Wall variants (vent, pipe, notice board, sconce, door casing, column), picked by a seeded hash in `run`; a `lamp.wall` sconce so each light has a source. | med | M |
| V3-7 | **The torch beam is a flat paper wedge.** It is a pale opaque-looking triangle at chest height that ends in a hard edge. **The view cone is an unclipped yellow outline** that cuts through the vault wall. Both look like debug overlays in a mood shot. | `s12-close-default.png`, `s15`, `s03` | Beam: nested additive cones with an alpha falloff to 0 along the length and a soft rim, plus a few dust motes. Cone: apply the `runtime.occlusion` recipe in the scene and viewer, and fill it with a radial gradient, not an outline. | med | M |
| V3-8 | **Characters still have unfinished edges:** <ul><li>shoes are faceted slabs, worst on the guard;</li><li>trouser crotch and thigh shape still show, front and back;</li><li>the guard's shoulder boards are flat planks sticking out sideways, the uniform has no collar, placket or pockets, and the neckline is jagged;</li><li>sleeve cuffs flare like bells;</li><li>the civilian bag is still a box, and the shirt hem has notches at the back;</li><li>all three share one build.</li></ul> | `c-contact.png`, `s05-guard-face.png`, `s11-guard-hands.png` | See VI3-6. | high | M |
| V3-9 | **The player reads wrong.** The neon green belt sits low and wide and, in a crouch, reads as green briefs. The green hood crown looks like a beanie worn over the hood. | `s07-player-crouch.png`, `s09`, `c-player.basic-full.png` | Dark belt with a thin green piping; the crown blended into the hood (a gradient or only the hood rim in green); the signal moved to the hood edge and gloves. | high | S |
| V3-10 | **The vault racks are black monoliths at night.** Each rack is one green strip on near-black; tops and sides merge. `server.rack.hi` (20k triangles each, ×8 in the scene) pays for detail nobody sees. | `s09`, `21-vs-quaternius-megakit.png` | Lighter frame edge (`metal.edge` up), LED dot rows in 2-3 colours, a light top bevel; use a med tier in scenes. | med | S |
| V3-11 | **No hero features yet** (V2-12 carried). The vending machine is a blank glass slab, the van a box with hidden wheels, monitors flat pale blue with no screen content, and the bin and cooler have no signature. | `p-vending.machine.png`, `p-vehicle.van.png`, `p-desk.monitor.png` | Hero checklist per prop kind (VI2-6). | med | M |
| V3-12 | **VFX placeholders remain:** `beacon.alarm` bow-tie, `ring.sound.pulse` hairline, footprint blobs, `ghost.guard.hidden` pill. `burst.takedown` is now grey puffs: better, but grey, with no impact colour. | `previews/_vfx_sheet.png` | See VI2-9; the burst gets the role colour on the core flash. | med | M |
| V3-13 | **Repetition.** The vault shelf boxes are identical dark cubes in rows; size and rotation jitter in `repeat` is still missing. | `s09`, `s04` | VI2-7 rest. | low | S |
| V3-14 | **Viewer hook renders black after a scene.** `viewerPose` called after `viewerScene` renders with the studio lights still off, because `sceneLook` is only reset inside the animation loop's `sceneFrame`. Interactive use is fine (the loop fixes it next frame), but automated character shots after a scene come out black. Possibly related to the owner's "goes black on click". | `c-*-gamezoom.png` (black, kept as evidence) | Call `sceneFrame(0)` (or restore the studio look) at the start of `viewerPose` and in `load`/`loadVfx`. | low | S |

## 4. Improvements

| ID | What | Learned from | Fit in the forge | Effort | Impact |
|---|---|---|---|---|---|
| VI3-1 | **Draw pivot meshes in scenes**, with a pixel-probe scene smoke test for each instance's pivots. | Every pack: the hero object must be there. | `viewer/scene-player.js` and GLTFLoader path; `validate/scene-smoke.mjs`. | S | very high (bug) |
| VI3-2 | **Post in the scene contract:** bloom on emissive (threshold about 0.8, small radius) and SSAO/GTAO (radius about 0.5 m), carried in the lighting preset's extras and applied by the viewer. Engines map it to their own post. | Quaternius MegaKit renders (bloomed strips, AO creases); KayKit store renders (soft AO under every prop) | `scenes/lighting/*.json` gains `post`; the viewer adds EffectComposer passes (vendored three addons). | S-M | very high |
| VI3-3 | **Dressing pack and scatter:** about 15 item-budget pieces (paper stack, binder row, mug, desk lamp, phone, archive box variants, cable run, sticky note, clipboard) plus wall pieces (exit sign, clock, notice board, vent, pipe run, extinguisher, sconce). A `scatter` socket on desks, shelves and walls, filled by a seeded pick in scenes. | Synty POLYGON Office (dense desks and walls); KayKit Dungeon (clutter on every surface, wall hangings) | New specs; `scatter` sockets; the scene builder fills them deterministically. | M | very high |
| VI3-4 | **Room palette pass:** the floor is the lightest surface in each room (warm grey or terrazzo), walls get a per-room hue, the coping is a lighter wall tone (not periwinkle), and there is a value-order lint (floor > wall > dark props) per room under the night preset. | KayKit Dungeon (light floor, mid walls, dark wood); Kenney Building Kit (one hue family per building) | `palettes/` slots and `look.mjs` lint; floors and walls only. | S | high |
| VI3-5 | **Wall variants in `run`:** a seeded choice among plain, vent, pipe, notice, sconce, column and casing, with a per-room mix. | KayKit Dungeon (broken, window, banner and timber wall variants) | `tools/make-room-kit.mjs` plus a `run.variants` field. | M | high |
| VI3-6 | **Character finishing:** <ul><li>lathe-profile shoes (toe spring, heel, welt line);</li><li>crotch bridge on trousers;</li><li>epaulettes that follow the shoulder curve;</li><li>uniform collar, placket and two breast-pocket insets;</li><li>cuffs cut straight;</li><li>a soft shoulder bag;</li><li>one build preset per role (V2-11).</li></ul> | Synty characters (collars, ties, shoes and pockets as simple modelled shapes); Quaternius Modular Outfits (garments that hide anatomy, boots) | Blender backend only. | M | high |
| VI3-7 | **Player signal rework:** dark belt with green piping, crown merged into the hood, signal on the hood rim and glove backs. | Kenney Mini Characters (one clear colour split, no odd blocks) | Character spec colour slots. | S | high |
| VI3-8 | **Light effects that look like light:** a volumetric-style torch beam (nested additive cones with falloff and dust motes) and the view cone clipped with a radial gradient fill. | Quaternius MegaKit (light shafts and floor spill) | VFX specs plus the `runtime.occlusion` recipe applied in the viewer. | M | med-high |
| VI3-9 | **Night-readable hero props:** racks with a lighter frame and LED dot rows plus a med tier; vending with lit product rows; monitors with emissive screen content; van wheel arches. | Quaternius MegaKit (lit panels); Synty Office (screens with content); Kenney (one signature per piece) | Spec edits; VI2-6 checklist. | M | med-high |
| VI3-10 | **Scene still framing:** the game camera fits the play area to about 80% of the frame, and the background is a soft radial gradient. | KayKit and Quaternius store renders | Scene camera `fit` option; viewer background. | S | med |
| VI3-11 | **The rest of the VFX:** beacon, sound ring, footprints, ghost silhouette, burst colour. | Kenney Particle Pack (CC0) [memory] | Existing VFX schema. | M | med |
| VI3-12 | **Repeat jitter:** size ±8%, yaw ±4°, look index. | KayKit (many small crate and barrel variants) | `repeat` modifier. | S | low-med |

## 5. Top 5 by visual impact per effort

1. **VI3-1 Draw the vault door (S).** The scene is named for a vault, and the vault door is invisible, along with the locker and door leaves. Fix it and add a test.
2. **VI3-2 Bloom and AO in the scene contract (S-M).** The single biggest step from "lit greybox" to "moody game". Every emissive strip, LED, marker and exit sign we already have would start working.
3. **VI3-4 Room palette pass (S).** Floors become the lightest surface, walls get a hue, and the periwinkle coping goes. This fixes the khaki and black floors and makes rooms read at game zoom.
4. **VI3-3 Dressing pack and scatter (M).** Empty rooms are now the largest gap to Synty and KayKit. Desks, shelves and walls need things on them.
5. **VI3-7 + VI3-6 Character finishing, player belt and hood first (S, then M).** The belt-as-briefs and beanie crown are cheap and visible in every shot. Shoes, crotch and epaulettes follow.

## Sources (read 2026-12-17; images in shots are store renders, shown small for comparison)

- KayKit Dungeon Remastered (CC0), store screenshots: https://kaylousberg.itch.io/kaykit-dungeon-remastered
- KayKit Furniture Bits (CC0): https://kaylousberg.itch.io/furniture-bits
- Quaternius Modular Sci-Fi MegaKit (CC0), store render: https://quaternius.com/assets/images/fullres/modularscifimegakit.jpg
- Synty POLYGON Office Pack (paid ceiling), store screenshots 01-08: https://syntystore.com/products/polygon-office-pack
- Kenney Furniture Kit and Building Kit, Kenney Mini Characters: round 2 references (`critique/shots-visual2/13`-`15`).
