# asset-forge critique, round 4 (final): visual quality (beauty and polish)

Critic: visual quality, round 4. The only question is whether it looks good next to the best free CC0 packs. Since round 3 the owner wants a **chunky, KayKit-style cartoon look**, so KayKit is now the main yardstick, with Quaternius and Kenney beside it and Synty POLYGON as the paid ceiling. Baseline: `critique/round3-visual.md` (5.5/10).

Shots are in `critique/shots-visual4/`. They are my own renders from `viewer/index.html` in one headless Chromium (SwiftShader), driven through the viewer's own hooks (`viewerScene`, `viewerPose`, list clicks), with the two full levels loaded one at a time:
- `c1-l2-full-*` and `records-vault-full-*`: the scene's file cameras `game`, `overview`, `close_objective`, `close_guard`;
- `c-*`: characters under the studio light (close and walk);
- `p-*`: props under the studio light;
- `20`-`22`: side-by-sides with KayKit store shots, shown small for comparison only.

I also read `previews/_sheet.png`, `_vfx_sheet.png`, `_characters.png`, `_r3c_after.png`, `_r3c_faces.png`, `_r3_after_*` and `_scene_*`.

## 1. Verdict

**Overall: 6.0/10. Trend 4.5 → 5.5 → 6.0. About 60% of KayKit quality.**

**Would a player think this is a finished indie game, a prototype or a jam game? A prototype.** At overview zoom the full levels pass for a strong jam entry. Up close, nobody would call it a finished indie game. Three things give it away:
- there is no AO or bloom, so everything floats and nothing glows;
- the characters are not cartoon characters but semi-realistic bodies with button eyes, which reads as uncanny next to chunky props;
- flat salmon x-ray figures stand on top of walls.

What landed this round, and it is a lot:
- The vault door, lockers and door leaves draw.
- Floors are now the lightest surface. The median value of the game shot went from 0.13 to 0.35, and almost nothing is crushed to black.
- Props went chunky.
- The dressing pack exists and is placed in the full levels: clocks, vents, notice boards, extinguishers, and a desk with a monitor showing text, a mug, a phone and a cactus.
- `c1-l2-full` reads as a real level with a dozen distinct rooms.
- The torch beam is now a soft cone with motes, and the view cone stops at walls.

| Area | R3 | R4 | Delta | % of KayKit | One line |
|---|---|---|---|---|---|
| Props | 6.5 | **7.0** | +0.5 | ~70% | Chunky bevels and hero features (monitor content, rack LEDs, van wheels) are KayKit-like. The palette is greyer and there's no AO. |
| Room kit | 5 | **6.0** | +1.0 | ~55% | Light floors and wall dressing exist now. The walls are still tall, dark green-grey slabs with a bright coping that outlines every room. |
| Characters | 5.5 | **5.0** | -0.5 | ~40% | Boots and belt are fixed, but the bodies are not chunky: realistic limbs, a small head, a wedge chin, no mouth. They're further from the new target than from the old one. |
| VFX | 5.5 | **6.0** | +0.5 | ~55% (vs Kenney Particle level) | Beam and clipped cone are good now. Beacon, footprints and ghost are unchanged for a third round. The x-ray fill is a flat salmon slab. |
| Cohesion | 5.5 | **5.5** | 0 | ~50% | Props and kit now share one chunky language. The characters split off harder than before, and the server room is a different, over-blue game. |
| Scene mood | 4.5 | **5.5** | +1.0 | ~50% | Readable, dressed full levels. Still no bloom or AO, still a level floating in a black void, and the tall walls swallow the close shots. |

The characters score lower because the bar moved, not because they got worse. Their finish improved (lathe boots, cut yoke, belt piping), but they were judged against Quaternius and are now judged against KayKit, and they are not KayKit.

**Measured** (own script, non-background pixels, HSV value):

| Shot | Frame covered | p10-p90 | Median | Pixels < 0.08 |
|---|---|---|---|---|
| R3 `s01` records-vault-night, game camera | 23% | 0.02-0.49 | 0.13 | 34% |
| `_scene_records-vault-night.png` (R4 build) | 25% | 0.15-0.71 | 0.38 | 1% |
| `c1-l2-full-game` | **54%** | 0.14-0.71 | 0.38 | 0% |
| `records-vault-full-game` | 52% | 0.13-0.58 | 0.35 | 0% |
| `c1-l2-full-overview` | 35% | 0.13-0.71 | 0.36 | 0% |
| `records-vault-full-close_guard` | 97% | 0.08-0.71 | 0.30 | 20% (walls) |

Brightness is solved. Framing is better but still leaves half the game frame as flat `#0b0e14`.

## 2. Side by side

- **KayKit Adventurers** (`20-vs-kaykit-adventurers.png`). This is the gap that matters most.
  - KayKit heads are about 35-40% of body height. Legs are short and thick, hands are mittens, and every edge is rounded.
  - The faces have a mouth line, brows and a nose bump on a round skull.
  - Clothing is three to four flat colour zones with modelled belts, collars and boots, all from one gradient atlas.
  - Ours keeps realistic leg length (deliberately, for the clips) with a 1.45x head, so the head is about 1/6 of the height.
  - The face is a long wedge with no mouth and two glinting button eyes (`previews/_r3c_faces.png`). On a realistic skull that reads as a mannequin, not a toy.
  - At game zoom the silhouette is "small realistic person", not "chunky cartoon".
- **KayKit Furniture Bits, Extra tier** (`21-vs-kaykit-furniture-desk.png`).
  - Our scattered desk is now close in content: monitor, keyboard, mug, plant and papers.
  - KayKit wins on three cheap things:
    - saturated warm colour (orange wood, sky blue, sunflower yellow) against our desaturated tan and grey-blue;
    - soft AO pooled under every object;
    - fatter rounded silhouettes on the small items: our mug and phone are tiny and flat.
- **KayKit Dungeon Remastered room** (`22-vs-kaykit-dungeon-room.png`: R4 left, R3 middle, KayKit right).
  - The R3 to R4 step is obvious: light floors, dressed walls, furniture in every room.
  - KayKit still reads instantly for two reasons:
    - its walls are **short and light**, so the floor dominates the frame;
    - its walls carry **big, readable features** (a door with iron, a shield, a banner, a window with gold).
  - Our walls are about 2.6 m of dark green-grey with small dressing at 30-60 px. They take 30-40% of every close shot and turn rooms into wells.
- **Quaternius Sci-Fi MegaKit** (round 3 ref `shots-visual3/21`). The server room in `c1-l2-full` is now bright, but in the wrong way:
  - royal-blue boxes with white tops on a sky-blue floor, with no LED rows showing at game zoom and no bloom;
  - Quaternius gets the same room from **dark metal with bloomed small emissives**: the light comes from the detail, not from the albedo.
- **Synty POLYGON Office** (round 3 refs `shots-visual3/22`-`23`). Dressing density is now about half of Synty's, up from about 10%. The remaining gap is repetition: two identical three-card notice boards side by side, identical box stacks on every shelf, and the same clock and vent in every room.

## 3. Findings

Severity: high (seen in every shot), med, low. Size: S (part of a day), M (about a day), L (more).

| ID | Finding | Evidence | Fix | Sev | Size |
|---|---|---|---|---|---|
| V4-1 | **The characters are not chunky.** <ul><li>Realistic limb lengths and a head at about 1/6 of body height (KayKit: about 1/2.7).</li><li>A long wedge face with no mouth; glinting button eyes on a realistic skull read as uncanny.</li><li>Hands are large dark claws.</li></ul> They are the one asset family that did not follow the owner's style switch, so they clash with the chunky props in every scene. | `20-vs-kaykit-adventurers.png`, `previews/_r3c_faces.png`, `c-*-close.png` | VI4-2 | high | M |
| V4-2 | **Still no AO and no bloom** (V3-2 carried for the second round). <ul><li>Props float: there is no contact shadow under the desk, shelves, van or racks.</li><li>Wall-floor creases are flat.</li><li>Emissives (exit chevrons, rack LEDs, objective ring, door status bars) are flat paint.</li></ul> The viewer has ACES tone mapping and nothing else. | `c1-l2-full-close_objective.png`, `21-vs-kaykit-furniture-desk.png` | VI4-1 | high | S-M |
| V4-3 | **X-ray silhouettes look like a bug.** <ul><li>Hidden body parts draw as a flat, opaque, saturated salmon fill: the brightest object in the frame.</li><li>A guard behind a tall block appears to stand on top of the wall.</li><li>A guard behind a wire-mesh partition turns half pink, because the mesh writes depth.</li></ul> | `records-vault-full-close_guard.png`, `c1-l2-full-close_guard.png` | VI4-5 | high | S |
| V4-4 | **Tall dark walls and a bright coping.** <ul><li>Walls take 30-40% of the close shots and hide the room behind the front wall: no cut-away outside the focus room.</li><li>The coping is the lightest line in the overview, so the level reads as a wire outline on black.</li><li>All wall runs are the same green-grey panel (V3-6 wall variants are still not done).</li></ul> | `records-vault-full-close_guard.png`, `c1-l2-full-overview.png` | VI4-3 | high | S |
| V4-5 | **The level floats in a void.** The game camera covers 52-54% of the frame and the overview 27-35%. There is no ground, street or apron outside the building. | `*-game.png`, `*-overview.png` | VI4-4 | med | S |
| V4-6 | **The server room is over-saturated.** In `c1-l2-full` the racks are royal-blue slabs with blown white tops on a sky-blue floor. The LED rows vanish at game zoom. It reads as a different game from the warm rooms next to it. | `c1-l2-full-close_objective.png`, `c1-l2-full-game.png` | Lower `lamp_server_*` to about 30 cd and warm them slightly; rack albedo to dark metal with saturation under 0.3; top bevel mid-grey, not white; bigger LED dots, 3 per unit, that bloom with VI4-1. | med | S |
| V4-7 | **The `close_objective` camera in `records-vault-full` frames a wall corner and a shelf.** No objective and no vault door are in shot. The hero shot of the level shows nothing. | `records-vault-full-close_objective.png` | Aim the camera at the objective instance's world position, with a scene test that the objective's screen bbox is inside the frame. | med | S |
| V4-8 | **Visible repetition in the dressing.** <ul><li>Identical notice boards side by side.</li><li>The same clock and vent in every room.</li><li>Identical box arrangements on every shelf.</li><li>Every cage desk carries the same paper and cactus.</li></ul> | `c1-l2-full-close_objective.png`, `records-vault-full-close_guard.png` | VI4-6 | med | S |
| V4-9 | **Character surface artefacts.** <ul><li>Dark chevron shading marks on the guard's chest.</li><li>A jagged edge where the pink yoke meets the navy.</li><li>A notch in the civilian's sleeve shading.</li><li>Faceting on the Taubin-softened faces.</li></ul> | `c-guard.basic-close.png`, `c-civilian.basic-close.png` | Recompute normals after the reshape (weighted, by face area), snap the yoke boundary to an edge loop, and assign colour zones per face, not per vertex. | med | S |
| V4-10 | **The props' palette is greyer than KayKit's.** Desk wood is pale tan; cabinets, racks, the vending machine and the vault door are blue-grey. There are few saturated accents. | `_sheet.png`, `21-vs-kaykit-furniture-desk.png` | VI4-7 | med | S |
| V4-11 | **VFX placeholders for the third round:** `beacon.alarm` bow-tie, `decal.footprints.guard` blobs, `ghost.guard.hidden` pill. | `previews/_vfx_sheet.png` | VI3-11 carried. | med | M |
| V4-12 | **Small prop misses:** <ul><li>the vending glass is blank (no product rows);</li><li>`dress.lamp.desk` reads as a floor lamp;</li><li>the mug and phone are too small to read at game zoom (KayKit makes desk items about 1.5x real size).</li></ul> | `p-vending.machine.png`, `p-dress.lamp.desk.png` | Add product rows on the vending machine; shorten the lamp with a bent arm; desk items at 1.4x scale under the `chunky` style. | low | S |

Closed since round 3: V3-1 (vault door draws), V3-5 (floors light, coping not periwinkle), V3-4 (dressing exists and is placed), V3-7 (soft beam, clipped cone), V3-9 (belt and hood), V3-10 (low-poly rack), V3-11 (most hero props), V3-14 (viewer black after scene).

## 4. Improvements

| ID | What | Learned from | Fit in the forge | Effort | Impact |
|---|---|---|---|---|---|
| VI4-1 | **Bake AO into vertex colour at scene build, and add bloom in the viewer.** The scene merge already bakes colour into `COLOR_0`. Multiply in a hemisphere AO term computed at build: about 16 rays per vertex against the merged cell plus neighbours, radius 0.6 m. This is engine-free and every engine gets it for free. Add one bloom pass (threshold 0.8) in the viewer, and a `post.bloom` hint in the light preset. | KayKit store renders (soft AO under every object); Quaternius MegaKit (bloomed small emissives) | `engine/scene-cli.mjs` merge step; viewer EffectComposer (vendored addons). | S-M | very high |
| VI4-2 | **Make the characters chunky for real, within the clip constraint:** <ul><li>head 1.45x → about 1.9x;</li><li>a rounder skull (sphere blend about 0.4);</li><li>a shorter, flatter face profile with a small mouth line and brows;</li><li>torso widened 1.2x;</li><li>forearms and shins 1.25x thicker;</li><li>hands as mittens (fingers merged visually, still rigged);</li><li>feet 1.3x longer.</li></ul> Leg length stays, so the clips still fit; the look comes from the head-to-body ratio and the thickness. | KayKit Adventurers (head ratio, mitten hands, mouth line); Kenney Mini Characters (round 2 ref) | `bases/ubc-chunky.json` numbers plus the face shape keys. | M | very high |
| VI4-3 | **Dollhouse walls:** <ul><li>a `cutHeight` per scene, so walls facing the camera drop to about 0.9 m everywhere, not only in the focus room;</li><li>back walls at full height;</li><li>a coping one step darker than the wall face (not lighter), so the outline stops glowing;</li><li>wall faces one step lighter and warmer.</li></ul> | KayKit Dungeon (short light walls, floor dominates); Two Point and The Sims cutaway convention | `scenes` cut extras plus `palettes/` slots. | S | high |
| VI4-4 | **Ground the level and fill the frame:** <ul><li>an exterior apron (pavement, kerb, a few grass strips, street lamps) generated from the level's outer bounds;</li><li>game camera `fit` to about 80%;</li><li>a soft radial-gradient background in the viewer.</li></ul> | KayKit and Quaternius store renders (diorama on a ground, on a gradient) | Scene builder plus the viewer background. | S | high |
| VI4-5 | **X-ray as an outline, not a slab:** a role-colour rim (fresnel or inverted hull) plus a 25% dithered fill, drawn only where a wall occludes. Mesh partitions and glass don't trigger it, by excluding them from the occluder depth. | Shadow Tactics and Desperados III (outline-only silhouettes); round 3 art critic's player-rim note | `viewer/scene-player.js` silhouette material; a `forge.occludes:false` extra on mesh partitions. | S | high |
| VI4-6 | **Seeded variety in dressing:** variants for the notice board, clock and box stacks; per-socket random pick, ±8% scale, ±6° yaw; never the same variant on adjacent sockets. | KayKit (many small variants of the same object); Synty Office | `make-dressing.mjs` variants; scatter fill rule. | S | med |
| VI4-7 | **KayKit palette pass on props:** <ul><li>warm orange-brown wood;</li><li>one saturated accent per prop (chair seat, cabinet handle strip, vending front);</li><li>saturation floor 0.35 on wood and fabric slots;</li><li>a lint that every prop has at least one slot above saturation 0.4.</li></ul> | KayKit Furniture Bits (orange wood, sky blue, yellow) | `palettes/` and the `look.mjs` lint. | S | med-high |
| VI4-8 | **Rest of VFX:** a beacon as a rotating light dome with a floor sweep, footprints as boot-shaped decals with fade, a ghost as the guard's silhouette mesh in role colour at 30%. | Kenney Particle Pack (CC0) [memory] | Existing VFX schema. | M | med |
| VI4-9 | **Objective-aimed close cameras** plus a frame test (objective bbox in frame, at least 10% of the width). | Store-shot practice: the hero is always centred | Scene cameras; `scene.test`. | S | med |

## 5. Top 5: the cheapest generator-level changes to move up one tier (prototype → finished-looking indie)

1. **VI4-1: baked vertex AO in the scene merge, plus bloom (S-M).** This is the largest single step from "floating models" to "KayKit diorama". It is engine-free because it lives in `COLOR_0`. Every emissive we already ship would start to glow.
2. **VI4-2: chunky character proportions in `bases/ubc-chunky.json` (M).**
   - Changes: head about 1.9x, round skull, a mouth line, mitten hands, thicker limbs, with leg length kept.
   - Without this the cast will never match the props, and players notice characters first.
3. **VI4-3: dollhouse walls and a darker coping (S).** Camera-facing walls drop to about 0.9 m and the coping stops outlining. The floors and dressing that already exist become visible, and close shots stop being wells.
4. **VI4-5: x-ray as an outline, not a salmon slab (S).** This removes the most bug-like thing on screen.
5. **VI4-4 + VI4-7: ground apron and frame fit, plus the warm palette pass (S).** The level sits on something, fills the frame, and gets KayKit's warmth instead of grey-blue.

Expected result if all five land: about 7.0-7.5/10, about 75% of KayKit, and a player would call it "an indie game in development", not a prototype.

## Sources (read 2026-12-17; store images in the shots are shown small, for comparison only)

- KayKit Adventurers (CC0; one gradient atlas at 1024², stylised low-poly, rigged): https://kaylousberg.itch.io/kaykit-adventurers ; store shot 1: https://img.itch.zone/aW1hZ2UvMjE2OTQ0MC8yMzgwODI0Ni5wbmc=/original/mz7N6v.png
- KayKit Furniture Bits (CC0; gradient atlas, cartoon isometric): https://kaylousberg.itch.io/furniture-bits ; Extra-tier desk shot: https://img.itch.zone/aW1hZ2UvMjIxMjkyNi8xMzM1NzA1MC5wbmc=/original/79AX9C.png
- Round 3 references reused: KayKit Dungeon Remastered, the Quaternius Modular Sci-Fi MegaKit render and Synty POLYGON Office (`critique/shots-visual3/20`-`23`); the Kenney kits and Kenney Mini Characters (`critique/shots-visual2/13`-`15`).
- Two web fetches this round (both pages above) and four image downloads. No web searches were needed.
