# 3D critic, round 1: c1-l3 in the iso view (2026-12-18)

Demo checkpoint after 3D steps 1-4. The owner's verdict was "massive improvement needed; the player models are relatively bigger than the rest". This report covers that, plus a whole-game pass.

How it was checked:
- Headless Chromium on SwiftShader, 1600x900, `?view=iso&level=c1-l3&isostats&seed=7`. The owner's server on 8830 was down, so the run used its own vite on 8851, stopped afterwards.
- Glb bounds and joints were measured with the forge's vendored GLTFLoader, from `game/apps/web/public/forge/`.
- fps on SwiftShader is not real. Perf is judged by draws and triangles only.
- Another agent was retuning sim speeds in game/packages during the run, so gait rates seen here (guard `walk_cautious` at 0.91-0.96) may move.
- Read-only: no code or assets were edited.

Screenshots are in this folder:

| File | What it shows |
|---|---|
| 01-start.png | The van, and the player beside it |
| 02-desk-room.png, 03-desk-room-zoom.png | Three guards, the green player blob, and a guard standing on a chair |
| 04-corridor-guards.png | Cones |
| 05-route-ghost.png | Z held |
| 06-passage-1tile.png | The player fills the 1-tile passage |
| 07-crouch-walk.png | Two player figures playing different clips |
| 08-anteroom.png | The anteroom |
| 09-2d-anteroom.png, 10-2d-desk-room.png | The same spots in the 2D view, for what got lost |
| 11-run-yard.png | The player beside the van at nearly van height. The run itself was not captured: my teleport put the player inside the van. |

## 1. Scale: measured

### Is the scale mismatched? No.

The coordinator asked whether a 1.25 vs 1.0 m-per-tile mismatch is the cause. It is not.
- `forge/out/manifest.json`, the game's copy and `targets/ghost-ledger-characters.json` all say `metresPerTile: 1`.
- The set `records-vault-full.set.glb` spans -3..39 x -3..29 m. That is 36x26 tiles plus a 3 m apron, so 1 m per tile.
- Doors sit at tile centres (door-cage centre x 22.52).
- The DECISIONS "1.25 applied" line (animation critic round 1) was replaced by the "Scale settled: 1.0 m per tile" entry a few lines later.
- The game puts characters at sim tile coordinates as metres, with no scale on the character node (`anim-chars.ts` and `iso-renderer.ts` have none).
- `forge-map.json` `yScale: 0.6` applies only to per-prop forge models on levels without a set. c1-l3 draws the set at 1:1.

### Measured sizes (metres)

| Item | Forge | Real reference | Ratio |
|---|---|---|---|
| Character height (player, guard, civilian) | 1.91-1.92 | ~1.75 adult male | **1.10** |
| Hip joint | 0.95 | ~0.92 | 1.03 |
| Head (neck joint 1.47 to crown) | 0.44 tall, 0.33-0.40 wide | ~0.23 tall, ~0.155 wide | **1.9 tall, 2.1-2.6 wide** |
| Shoulders (upper-arm joints ±0.21 plus the arm) | ~0.56 | ~0.46 | ~1.2 |
| Head share of total height | 23% | 13% | about 4.4 heads tall |
| Door leaf | 2.07 x 0.77 (frame 0.94 wide, 2.80 with lintel) | 2.03-2.10 x 0.82-0.91 | 1.0 tall, **0.85-0.94 wide** |
| Wall | 2.80, cut to 0.90 level-wide | 2.7-3.0 | 1.0 |
| Desk | 0.77 high | 0.73-0.76 | 1.03 |
| Locker, vending, server rack | 2.06 / 1.83 / 2.01 | 1.83 / 1.83 / 2.0 | 1.0-1.13 |
| **Van** | **3.94 L x 2.70 W x 2.18 H** | Transit class ~5.5 x 2.0 x 2.5 | **0.72 L, 1.35 W, 0.87 H** |
| Passage (c1-l3 `passage`, 1 tile) | ~0.81 clear | 0.9 minimum, office 1.5-1.8 | 0.5-0.9 |
| Main corridors (2 tiles) | ~1.81 clear | 1.5-1.8 | 1.0 |
| Tile | 1.0 | - | - |

Ratios to the character:
- **Door height to character height:**
  - ours: 2.07 / 1.92 = **1.08**;
  - real: 2.03 / 1.75 = 1.16;
  - game guides: 230 / 180 = 1.28 (World of Level Design, UE4) and 108 / 72 = 1.5 (Valve, HL2/CS:S).
  - Our doors are tighter than real life, and much tighter than games.
- **Corridor width to character height:**
  - ours: passage 0.42, main corridors 0.94;
  - Valve: 64 / 72 = 0.89.

On screen (ortho, zoom 1):
- 57.4 px per metre. This comes from `__demo.screen` deltas: 40.6, 23.3 px per tile, and 23.3 / 40.6 = sin 35°, which confirms the iso projection.
- A 1.92 m figure is 1.92 × cos 35° × 57.4 = **90 px**, about 10% of a 900 px screen. That matches the screenshots (about 95 px with the outline).
- A 1 m floor tile is 47 px tall on screen, so a person stands **about 1.9 tiles tall**. In 2D the same person was a 0.7-tile disc.

### Root cause

Four factors stack. None of them is a wrong scale applied by the game.

1. **The characters are too big in absolute terms (forge character).** The legs and hips are realistic (hip 0.95). But the Quaternius "superhero" base is a tall 1.80 m body, and the 1.9x head adds about 0.12 m on top, which gives 1.92 m. At iso zoom the eye reads the top of the silhouette, the head and shoulders, and those are 1.2-2.6x real size. So the figure reads as over 2 m.
2. **Everything around them is cut low or shrunk.** This is the biggest reason the player reads as bigger *than the rest*.
   - Walls-down cuts every camera-side wall to 0.90 m.
   - Desks are 0.77 m and counters about 1.1 m.
   - The van was built to the 2D 4x3-tile footprint, so it is 3.94 m long and only 2.18 m tall. The player stands at 88% of the van's height (01 and 11 shots).
   - In almost every frame the character is the tallest object on screen. The only taller things are the 2.8 m back walls, which read as dark slabs, not as scale cues.
3. **The 2D-era layout (game maps).**
   - 1-tile passages (about 0.81 m clear) and 0.77 m door leaves suited a 0.35 m-radius disc seen from above.
   - In 3D, a 1.92 m, 0.56 m-wide body fills the passage edge to edge (06).
4. **The iso camera amplifies it.**
   - At 35° elevation, a vertical metre shows cos 35 / sin 35 = **1.43x** as tall on screen as a metre of floor depth.
   - Standing things look tall in every true-iso game, so the character-to-room ratio has to make up for it. Today it does the opposite.

### What games do

- Game spaces are built **larger than real**. Valve's HL2 metrics put a 1.83 m player against 2.74 m doors and 1.63 m corridors. The World of Level Design guide starts from a 230 cm door for a 180 cm character. Third-person developers report that real-size doors are hard to navigate (sources 1, 2, 3).
- Orthographic and iso views forgive scale mismatches more than perspective views do (source 4).
- RTS art guides go the other way and shrink buildings relative to units. That suits armies, not a single-protagonist stealth game where the room must read as a room (source 4).
- I found no published numbers for Mimimi's games. The searches turned up only readability statements (source 5).

### Fix, with numbers

| # | Fix | Owner | Size |
|---|---|---|---|
| S1 | **Characters to 1.70 m** (uniform ×0.885 on rig, mesh and hips travel): hip 0.84, head about 0.39, chunky ratio kept. The authored gait speeds scale with it: `walk_player` 2.0 becomes 1.77 m/s against the game's 1.72 (rate about 0.97), and `run` 3.44 becomes 3.04 against 3.44 (rate 1.13, inside 0.8-1.25). `validate/speed-band.test.mjs` must still pass, since cadence rises about 13%; check the step-length rule. | forge (character + manifest locomotion) | M |
| S1-trial | The same before the forge rebuild: scale the skinned model under `characterNode` by 0.885 and divide the driver's gait speeds by 0.885, so the owner can judge it in one demo. Delete it once S1 lands. | game | S |
| S2 | **Door leaf 0.90 x 2.20 m** (opening close to the full 1 m tile). Door/character becomes 2.2 / 1.7 = **1.29**, the guide value. Wall height 2.8 stays. | forge kit | S |
| S3 | **Van 5.0 x 2.1 x 2.45 m**, with a footprint of 5x2 tiles instead of 4x3. The c1-l3 yard is 18x10, so it fits. | forge + game (asset footprint, map) | S-M |
| S4 | **Minimum corridor 2 tiles** for main paths, as a level rule. Widen c1-l3 `passage` (14-26, y 0) to 2 tiles, or keep it as an intentional squeeze and dress it as one. This means a soak retune. | game (maps, level validator) | M |
| S5 | Experiment: walls-down cut at 1.1 m instead of 0.9 m, so the walls reach about 65% of the new character height and frame the rooms. The x-ray covers the legs. | forge (`cut.low`) | S |
| S6 | Experiment: camera elevation 35° → 45°. Screen height per standing metre drops from 1.43x to 1.0x floor depth (-30% on how tall everything looks), and walls hide less. It costs some of the iso look. | game camera + forge scene cameras | S |

The order is S1-trial, then S2 and S3, then demo, then S1, then S4.
- S1 and S2 alone take the door/character ratio from 1.08 to 1.29 and the passage/character ratio from 0.42 to 0.48. With S4 it reaches 1.06.

## 2. Whole-game critique (3D against the 2D design)

| Area | Score | Top 3 problems |
|---|---|---|
| **Readability** (guards, cones, player, light/dark) | **4** | 1. The player is a translucent green blob, not a character (03, 04, 08). The player is drawn twice (ids -1 and 79), and the x-ray rim (`GreaterDepth`) of one copy draws through the other, so the rim shows on an unoccluded player all the time. 2. The cones are faint orange fans with 1 px rims that wash out on warm floors (02, 04). In 2D they are crisp and long with a range ring (10). 3. In 02 the player stands in the warm desk-lamp pool while the meter says **LIGHT DARK**. The set's lamps, not the sim's light field, now paint the floor, so what you see may not be what the sim uses. Verify this. |
| **Camera and controls** | **6** | 1. No on-screen hint for Z (route ghost), click-to-move or wheel zoom: the strip still says "WASD move · C crouch · E use · Tab". 2. The camera shows large empty voids off the map (01: the left 40% of the screen is black). 3. At the default zoom the character is 90 px, which together with the scale issue makes the figure the loudest thing on screen. Follow lag and look-ahead feel right in the shots. Click-to-move was not tested this round. |
| **Animation in play** | **5** | 1. Two player figures play different clips at once: `sneak_fast@0.25` and `crouch_walk@0.61` during crouch-walk, so the limbs double (07). 2. **A guard stands on a chair** at the security counter (02, 03, 04): the guard's post tile has a chair entity on it. 3. Stop clips slide 0.2-0.8 m because root motion is stripped, and hide in/out never plays (known from the step 2 handoff). Guard patrol, idle overlays and `turn_180` play correctly. |
| **HUD over 3D** | **6** | 1. The route-ghost label "ROUTINE next 6 s" floats over the player's head and covers the figure (05). 2. Speech bubbles and the caption box sit on top of characters and cones (02 "Sign for it", 11). 3. The key-hint strip overlaps the debug stats corner (02, dev only), and the cream 2D cards take the top 14% of the screen over a 3D scene that now needs vertical room. The off-screen distance arrow ("17 m") carried over and works. |
| **The 4 occlusion rules in practice** | **6** | Rule 1 works: in 06 and 07 the guards out of sight are not drawn, and only ghosts and torches under doors show. Rule 4 works: every known cone draws at once. Problems: 1. The route ghost (rule 2) draws a red dotted path that starts away from any guard, with no colour or tie to its guard (05), so it can't be read as "this guard goes there". 2. The last-seen ghosts are full-height pale bodies (06, 08) that read as real people standing there, not as memories. 3. Rule 3 (lure) is a hook only and can't be tried. The x-ray is not limited to real occlusion (A4-8 is still open). |
| **Level look** | **6** | It is a cohesive chunky night diorama, and the stacks room reads well. 1. The 2.8 m back walls are dark unlit slabs that dominate every frame, while the camera-side walls are 0.9 m: the rooms read as pits. 2. Props are small against the characters (scale, above), and the security counter block in the desk room is an unreadable dark slab (03). 3. Large empty floors with the tile grid drawn everywhere, and the dressing is sparse between the hero props. |
| **What got lost from 2D** | **4** | Compare 10 with 03. 1. **Room names** (SECURITY DESK, SUPERVISOR'S CAGE, VAULT ANTEROOM) are gone. 2. **Interactable icons** are gone: notes, documents, the memo, the terminal and the vending machines had icons, and in 3D the memo is a few pixels of white paper on a desk. 3. **Door state**: the lock icon, the swing arc and the blue open-door colour, along with the cone range ring, the guard's facing dot and the labelled LAST SEEN circle. The 3D view tells the player less than the 2D view did. |
| **Perf budget** | **5** | Draws, shadow passes included: 349-669; triangles 219k-386k. 1. In the desk room, with 2 shadow lights, the frame hits **669 draws, over the 600 limit** and 1.6x the 70% tier (420). 2. The duplicate player costs a second skinned mesh, mixer and outline every frame. 3. Route-ghost replay cost grows with run length (no sim snapshot), and nothing has been measured on the 780M yet. |

## 3. Ranked fix list

### Blockers before the owner's next demo

| # | Fix | Owner | Size |
|---|---|---|---|
| B1 | Stop drawing the sim player entity (79) next to the view's -1. This fixes the green blob, the doubled limbs and the double cost in one go. | game | S |
| B2 | The S1-trial character scale to 1.70 m (×0.885 with the gait speeds), so the owner judges the scale in the next demo. | game | S |
| B3 | The x-ray rim only on occluded parts, behind occluders of 1.2 m or more (A4-8), so a visible player shows its real colours. | game | S |
| B4 | No characters on chairs: move the chair or the post tile on c1-l3, and add a level check "guard post tile has no seat or prop". | game (map + validator) | S |
| B5 | Hints for Z, click-to-move and wheel zoom in the key strip (the `routeGhost` input binding). | game | S |
| B6 | Check the light meter against the visible lamps (02). If they disagree, fit each set light's range and pool to the sim lamp radius. | game, then forge | S-M |

### Big wins

| # | Fix | Owner | Size |
|---|---|---|---|
| W1 | Door leaf 0.90 x 2.20 m (S2), the van at 5.0 x 2.1 x 2.45 m with a 5x2 footprint (S3). | forge + game | S |
| W2 | The permanent 1.70 m character with re-scaled locomotion and the speed-band test (S1). | forge | M |
| W3 | Cone readability: a thick ribbon rim, fill opacity about 0.45 at rest, and a range arc as in 2D. | forge VFX + game | S |
| W4 | Bring back the 2D info: floor room labels at the room centre, icons over interactables (note, document, key, terminal), a lock icon and colour on locked doors, a labelled LAST SEEN marker. | game | M |
| W5 | Route ghost: start the path at the guard, one colour per guard, the label at the path's end and never over the player. | game | S |
| W6 | Perf: keep the desk room under 420 draws with shadows (drop the torch shadow when 2 casters are in view, merge the dressing), then measure on the 780M. | game + forge | M |
| W7 | The c1-l3 passage at 2 tiles, or a deliberate squeeze (S4), followed by the soak retune. | game (maps) | M |
| W8 | Last-seen ghost as a dashed outline or a low-alpha flat shape, so it can't be mistaken for a person. | forge VFX | S |

### Polish

| # | Fix | Owner | Size |
|---|---|---|---|
| P1 | Clamp the camera to the map so no black void shows, and try a default zoom of 1.2 once the characters are smaller. | game | S |
| P2 | Try walls-down at 1.1 m (S5) and camera elevation at 45° (S6), shown side by side. | forge + game | S |
| P3 | Back walls: a lit top edge or coping, and lower full-height walls on the map border, so they stop reading as black slabs. | forge | S |
| P4 | In-place stop clips (no slide); hide in and out kept in the view. | forge + game | M |
| P5 | Move speech bubbles and captions off the characters' heads, anchored to the side away from the cones. | game | S |

## Sources

1. Valve Developer Wiki, Dimensions (Half-Life 2 and Counter-Strike: Source): https://developer.valvesoftware.com/wiki/Dimensions_%28Half-Life_2_and_Counter-Strike%3A_Source%29
2. World of Level Design, UE4 guide to scale and dimensions: https://worldofleveldesign.com/categories/ue4/ue4-guide-to-scale-dimensions.php
3. GamesRadar, "Why are the doors so big in video games?": https://www.gamesradar.com/why-are-the-doors-so-big-in-video-games-some-developers-explain. Only the search summary was read; the page body did not load.
4. itch.io devlog, "CSI: character scale investigation" (orthographic views forgive scale): https://itch.io/devlog/878093/csi-character-scale-investigation-the-wright-files-chronicles.amp
5. Shadow Gambit dev diary #3 (readability drove the style change): https://www.shadowgambit.com/?p=809
6. Unreal forum, scale thread (character 180 cm, doors 210-230 cm): https://forums.unrealengine.com/t/what-scale-to-use-when-designing-and-creating-a-game/44875/6
