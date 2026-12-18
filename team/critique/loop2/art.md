# Loop 2, Art critic (round 2)

Judged only from `team/critique/loop2/capture/`. Bar: Shadow Tactics, Desperados III, Shadow Gambit, Mark of the Ninja, Invisible Inc, Commandos: Origins (5 = clearly amateur, 7 = decent indie, 9 = the references). Fixer handoffs were read as claims only. Pixel values are sRGB, sampled from the lossless `crop100_*.png` files or from the q90 stills where noted.

## 1. Scores (fresh)

| Sub-area | Score | One-line reason |
|---|---|---|
| Overall look and mood | 5 | Calmer and sharper than round 1: the grid, the pink and the smear are gone. It is still a dark slate expanse with amber blobs, and new cream pucks float over them. The lit player now disappears into the floor. |
| Two-value night (slate dark, warm pools) | 6 | Pool centres are a real amber (243,208,140; `10_room_yard`). Most of each pool is still mud (113,98,69, sat 0.24), and the stacks pools are visible octagons (`10_room_stacks`). |
| Palette and value structure | 5 | Guards now separate from the set. The lit player is brown on a brown pool at about 1.15:1 luminance (`crop100_21`: body 96,85,73, floor 112,97,69). The magenta lock and the lemon stub lenses are off-palette. |
| Characters (silhouette, readability) | 5 | The guard went from toy to guard (navy cap, red band, brim, visible face; `crop300nearest_23_..._guard`). The player is still a faceless hooded bean. The civilian is the most readable figure on screen, and that is backwards. |
| Outlines | 6 | The screen-space edge is clean: a constant 3 px with 1 px of AA and no whiskers (`crop100_02` row 60). But it uses role colour ×0.65, which is nearly invisible: dark green (23,63,31) on slate (58,70,94), and a 1-2 px maroon on guards. |
| AA and FXAA softness | 7 | No visible smear. Geometry edges resolve in 1-2 px (`crop100_53_..._guard`, desk edge column 300: 246→236→197 in 3 px). The only loss is lit tops clipping to 247 white. |
| Blueprint unseen rooms | 5 | Labels are smaller and fainter. The hatch is unchanged: screen-long diagonals over half the frame (`10_room_vault`, `57_zoom_min_yard_opening`). |
| Cones (visual design) | 4 | Untouched. Still black-and-orange hazard tape, with sawtooth far arcs at max zoom (`50_lamp_stub_over_player_maxzoom`, civilian cone; `10_room_desk`). |
| Visual clutter | 5 | Floor names, badges and the fps box are fixed. In their place: 12 cream pucks, plus stacked labels on one guard (`31_busy_Z_held`). |
| Environment (walls, floors, props) | 4 | The grid is gone and the coping line is lighter. Floors are now one flat value with no material at all. The stacks and vault are featureless slate trays (`10_room_vault`, `n_free_play_60s` frames 6-16). |
| Lamp stubs | 3 | An opaque cream disc sits on the player's waist or head in 4 stills, and each stub sits about 145 px above its pool. They read as pickups, not lamps. |
| **Art overall** | **5** | Up one point, on sharpness, guards and the removed grid (evidence above). It is still "clearly amateur": the player, cones, stubs and floors are the gap to 7. |

## 2. Owner complaints: ruling

| Complaint | Ruling | Evidence |
|---|---|---|
| "Blurry" | **Fixed** | Buffer is native 2160x1350 (INDEX tier). Edges have a 1-2 px transition (`crop100_53_..._guard` desk edge; `crop100_02` outline). `side-by-side/player_closeup_lit_maxzoom.png` no longer smears. |
| "Blocky outline" | **Mostly fixed** | Hull whiskers and stair-steps are gone, and the width is a constant 3 px. Small notches are left at the hands and shoulders (`crop300nearest_20` hand at 720,560; `crop300nearest_53_..._guard` shoulder at 430,580). New problem: the outline is too dark to read (issue 2). |
| "Ugly" | **Partly** | The mint head, pink caps and graph paper are gone (`side-by-side/opening.png`). New ugliness: cream pucks on the player (`21`, `22`, `30`, `31`), a mud-brown player on mud-brown light, and featureless floors. |
| "Too many things going on" | **Partly** | Floor names are at about 0.26 alpha, badges show only near, and the fps box is gone (`10_room_stacks`, `side-by-side/busiest_Z_Tab.png`). Added: 12 lamp pucks. One guard in `31_busy_Z_held` still carries "?" ring + ROUTINE label + speech bubble + prompt card. |

## 3. Issues (ranked by impact on the first 5 minutes)

| # | Issue | Severity | Evidence | Owner layer | Size | Concrete fix |
|---|---|---|---|---|---|---|
| 1 | **Lamp stubs draw as opaque cream discs over the player.** B13's fade is not in the build. The lens is lemon (255,255,183; hue 57-60), not the pool amber (hue 40), so it reads as a coin or pickup. Each stub floats about 145 px above its pool with nothing tying it to the pool. | blocker | `crop300nearest_21_..._lit_player.png` (disc on the waist); `crop300nearest_22_...crouched`; `30_hud_mid_mission_spotted` (963,663) and `31_busy_Z_held` (1055,595) (disc on the head); `10_room_stacks`: stub (1197,330) vs pool (1190,480), stub (1535,590) vs pool (1535,740); `n_free_play_60s/sheet-player-crop.jpg` t=16964 (puck next to the move ring) | game iso (fade) + forge (lens) | S+S | Game: implement B13. Each frame, test each stub's screen disc (anchor `radius` 0.16 projected) against the character mask boxes the outline pass already builds. Fade that lamp's `merged.instances` range to 0.2 over 0.15 s. Simplest form: per-vertex alpha in one dynamic attribute. Forge: lens `lit.lamp` → #c89048 at emissive 0.55 so it grades to pool amber, not lemon; radius 0.32 → 0.22 m; ring `metal.edge` darkened so the stub reads as a fixture, not a coin. If both are not done next round, turn stubs off: no source beats a fake pickup. |
| 2 | **The lit player is camouflaged, and the outline is too dark to carry him.** Lit body (96,85,73) on pool floor (112,97,69) is about 1.15:1. The outline is role ×0.65 = (23,63,31), which is invisible on slate (58,70,94) and weak on amber. The green trim is a 1 px sliver that shimmers. In light, the player is the hardest figure to find on screen, while guards and the civilian pop. | blocker | `crop100_21_..._lit_player.png` samples; `crop300nearest_21`, `_22` (lime 1 px belt arc); `23_guard_maxzoom_teague.jpg` (player at left vs guard); `31_busy_Z_held`, `30_hud_mid_mission_spotted` (player in the vending corner) | game iso (outline, lit gain) + forge (trim, hood value) | S+M | Game: outline colour = role colour **lightened** (player #7be39a, guard #ff5a5a), not ×0.65. When lit, add a 1 px warm inner rim (#ffd9a0) so "you are in light" shows on the body. Raise lit body gain so the cloth sits at least 1.5:1 darker than the pool. Darken the cloth under light instead of lifting it, aiming for about (60,50,42) on (160,135,90). Forge: hood #2a2827 must stay visibly darker than the hoodie (now both read 96-111 brown). Hood-edge trim 1.4 cm → 4 cm and belt piping 2 cm → 4 cm, so the green reads at zoom 1. |
| 3 | **Cones are still hazard tape.** A thick black under-band plus an orange or lavender ribbon, with sawtooth steps on the far arc. This was round 1 #8; it never reached the FIXLIST. | major | `10_room_desk` (desk cone, wiggly bottom edge at 900-1000,1000); `50_lamp_stub_over_player_maxzoom` (civilian cone jag, 1200-1400 x 1030-1200); `57_zoom_min_yard_opening` | game iso | S | Use the round 1 fix, unchanged. Rim: one screen-space line 2 px × dpr in the role colour, no black band. Chaikin-smooth the clipped polygon (2 passes) before stroking. Fill: 15-18% role tint fading to 0 over the far half. |
| 4 | **Floors and rooms have no material.** Removing the grid left one flat value per room. The stacks, lockers and vault are slate trays with lumps in them. Nothing between pools holds the eye for 60 s of free play. | major | `10_room_vault`; `10_room_stacks` (floor 37,47,72 everywhere off-pool); `n_free_play_60s/sheet-player-crop.jpg` frames t=6964-18964 | forge | M | Add value breakup that is not a grid: large-format 2×2 m slabs with a 3-5% vertex-colour variance, a darker 25 cm contact band where floors meet walls and shelf bases, and 2-3 decal kinds (scuffs, drain, painted bay line) per room. Shelves get box-colour variety (3 cardboard tones) so the stacks read as a records store. Keep the luminance contract (0.088-0.108) as the room mean, and let local variance go ±10%. |
| 5 | **Pools: the body is mud and some are octagons.** Only the inner ~30% is amber. The rest is sat 0.24, about 1.2x the value of the unlit floor. The stacks pools have visible 8-sided outlines. | major | `10_room_yard` (243,208,140 centre vs 113,98,69 body vs 70,82,106 dark); `10_room_stacks` pools at (1190,480), (1535,740); `n_free_play_60s` t=24964, t=29031 (octagons) | game iso | S | Reshape the falloff: a flat plateau to 70% of the radius at sat ≥ 0.55 (#e0a95a), then a smoothstep over the last 0.2 m to the dark floor. Draw the pool boundary with at least 32 segments, or analytically (distance to lamp, clipped by the `lightMask` visibility polygon), not the 8-segment polygon. |
| 6 | **The body still draws black while touching a visible pool.** B10 claims feet sampling, but the stacks still shows the player overlapping a pool, drawn pure black with the meter on DARK. | major | `10_room_stacks` (player at 1260,480 over the pool edge, "LIGHT DARK") | game iso | S | Use one sample point for both the meter and the body (the torso, which is what the player sees). In the band 0.35-0.65 of the threshold, blend the body value and show a thin amber ring under the feet ("DIM"). |
| 7 | **The blueprint hatch reads as rain or scratches.** Unchanged from round 1. Long diagonals cross whole unseen regions, including the empty void outside the level. | minor | `10_room_vault` (left half); `57_zoom_min_yard_opening` (right half); `54_van_cut_1` (top left) | game iso | S | Clip the hatch to room polygons with a 0.4 m inset. Draw no hatch outside rooms. Cap lines at 3 m and break them at prop footprints. Halve the line alpha. |
| 8 | **Labels still stack on one guard.** The "?" ring, the ROUTINE label (drawn under the icon), a speech bubble and the ROLL SHUTTER prompt card all sit within about 250 px. The card covers the guard's cone. | minor | `31_busy_Z_held` (1130-1690 x 340-610); `30_hud_mid_mission_spotted` | game iso | S | The one-label rule must count speech bubbles and the prompt card as labels. When a guard has a stage icon or speech, hide the ROUTINE label and slide the prompt card to the side away from the cone. |
| 9 | **The player is still faceless from 50°.** The hood is a brown bean from above, and the forward visor bump does not read. The guard brim reads as a sideways flap. | minor | `crop300nearest_21`, `_20` (no facing cue on the hood); `crop300nearest_23_..._guard` (brim as a flat disc to the side) | forge | M | Player: open the hood front into a pale cream mask band (3-4 cm, `char.skin` or a cream cloth) so facing reads from above, and push the hood back 4 cm off the crown. Guard: narrow the brim to a 100° bill and tilt it down 10°, so it reads as a peak, not a plate. |
| 10 | **Lit tops and walls clip to white.** The desk top is 247/255 and the stub lens is 255. Lit cream fights the cream HUD cards and loses all material. | minor | `crop100_53_..._guard` (desk top 247 flat over 30+ rows); `53_lamp_stub_over_lowell_maxzoom`; `50_lamp_stub_over_player_maxzoom` (back wall) | game iso | S | Add a soft shoulder to the lit term in `look.ts`: compress output above 0.8 toward 0.92 so lit surfaces peak at about 235 and keep their albedo. |
| 11 | **The magenta lock icon is off-palette.** It is the only saturated purple in the frame and pulls the eye more than any threat cue. | minor | `21_player_maxzoom_lit` (1665,645); `10_room_vault` (1315,535) | game iso | S | Recolour to the two-value palette: cream glyph on a dark disc, with amber for "locked, pickable". |
| 12 | **The van cut is a vertical squash.** At y 0.9 m the van becomes a flat slab with squashed wheels. It works for visibility but reads as a crushed toy. | minor | `54_van_cut_1.jpg`, `54_van_cut_2.jpg` vs `54_van_cut_0_reference_not_behind.jpg` | game iso | M | Cut with a clipping plane at 0.9 m plus a darker cap colour (the same treatment as walls), not a y scale. |

## 4. Fix-check (round 1 art issues, FIXLIST items in scope, forge art round)

| Previous issue | Status | Evidence |
|---|---|---|
| Art #1: frame soft (1.2x upscale, no AA) | fixed | Native 2160x1350 buffer (INDEX). `crop100_02` outline: 1 px transition, 2 px core, 1 px transition. `side-by-side/player_closeup_lit_maxzoom.png` |
| Art #2: inverted hull outline (whiskers, 2-7 px, inner rim) | fixed (shape); the colour is a new problem, see issue 2 | `crop300nearest_20`, `_21`, `_23_..._guard`: constant width, no whiskers, no inner pale rim |
| Art #3: player swaps identity between light and dark | partly | The mint head is gone, and the shape is the same lit and dark. Lit is now camouflaged brown (96,85,73 on 112,97,69); dark is pure black (10,14,26). `crop100_20` vs `crop100_21` |
| Art #4: guards read as pink hats | fixed | `crop300nearest_23_..._guard`, `crop300nearest_53_..._guard`: navy cap, red band, grey uniform, separates from the set |
| Art #5: overlay clutter | partly | Room names small and faint, badges near-only, fps box gone (`10_room_stacks`, `side-by-side/busiest_Z_Tab.png`). Labels still stack in `31_busy_Z_held`, and the new stub pucks add clutter |
| Art #6: flat slate on graph paper | partly | The grid is gone (`side-by-side/opening.png`) and the coping line is lighter (`10_room_desk` wall tops). There is still one slate value and floors are now featureless (`10_room_vault`) |
| Art #7: pools lumpy, muddy, no lamp | partly | Edges are smooth and centres amber (`10_room_yard`). Bodies are still mud, octagons in the stacks, and the "lamps" are opaque offset pucks (issues 1 and 5) |
| Art #8: cone hazard tape | failed (not attempted) | `10_room_desk`, `50_lamp_stub_over_player_maxzoom` |
| Art #9: lit player cold grey | partly | No longer cold (`crop100_21`: warm brown, r>g>b), but now too close in value to the pool (issue 2) |
| Art #10: hood blob, no facing cue | partly | Guard: the brim and face read (`crop300nearest_23_..._guard`). Player: no facing cue from above (`crop300nearest_21`) |
| Art #11: blueprint hatch as scratches | failed | `10_room_vault`, `57_zoom_min_yard_opening` |
| Art #12: body value wobble at pool edges | failed | `10_room_stacks`: body black over the pool edge, meter DARK |
| B1: native resolution default | fixed | INDEX tier "native", buffer 2160x1350; sharp crops |
| B2: FXAA always on | fixed | perf pass split post (FXAA) 0.46 ms. Edges are clean with no blur halo (`crop100_53_..._guard` column profile) |
| B3: screen-space outline | fixed (mechanism); colour fails readability | perf mask+outline 0.08 ms; `crop100_02` profile; issue 2 |
| B6: declutter | partly | See art #5 |
| B8: warm light tint on body | partly | Warm, yes (`crop100_21`), but no separation from the warm floor |
| B9: van cut as a node | fixed | `54_van_cut_1..3` (k 0.37, player visible behind the van). The squash look is issue 12 |
| B10: lit body darker, sampled at feet | partly | Lit reads warm, but `10_room_stacks` still shows a black body on a pool edge |
| B11: click marker depth-tested | fixed | `56_click_marker_behind_van_t1_85s`: the dotted path goes around the van, nothing drawn on the roof |
| B13: stub fade over characters | failed | `crop300nearest_21`, `_22`, `30_hud_mid_mission_spotted`, `31_busy_Z_held` |
| Forge: hood charcoal, green only as trim | partly | No mint mass (`crop300nearest_21`). The hood is not visibly darker than the hoodie, and the trim is a 1 px sliver |
| Forge: guard cap, band and uniform | fixed | `crop300nearest_23_..._guard` |
| Forge: head 1.70 and brim | partly | Guard brim reads; the player's visor does not |
| Forge: floor grid removed | fixed | `side-by-side/opening.png` |
| Forge: environment value steps (coping, skirting, metal) | partly | The coping line is visible. Skirting and metal steps are lost at zoom 1 (`10_room_stacks` shelves still one value) |
| Forge: warm pool colour #f0b860 | partly | Centre (243,208,140); body (113,98,69) |
| Forge: lamp stubs as pool sources | failed as shipped | Offset pucks, lemon lens, opaque over characters (issue 1) |

**Counts:** 28 items checked:
- **10 fixed:** art #1, #2 (shape), #4; B1, B2, B3, B9, B11; forge guard; forge grid.
- **13 partly.**
- **5 failed:** art #8, #11, #12; B13; lamp stubs as shipped.
- **0 not visible.**

## Notes (one line each)
- Mark of the Ninja's rule (full colour lit, silhouette dark, same shape) is now half met: the shape matches, but "full colour lit" landed as mud, so the lit state does not shout.
- Shadow Tactics and Desperados III keep their floors busy with painted material at low contrast. Ours has zero, which is why the dark reads as empty rather than as night.
- No web research was needed this round. The round 1 sources still hold.
