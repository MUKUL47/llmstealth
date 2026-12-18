# Loop 3, Art critic (round 3)

Judged only from `team/critique/loop3/capture/`, with round 2's files in `loop2/capture/` and the pairs in `side-by-side/`. Bar: Shadow Tactics, Desperados III, Shadow Gambit, Mark of the Ninja, Invisible Inc, Commandos: Origins (5 = clearly amateur, 7 = decent indie, 9 = the references). Fixer handoffs are claims only. Pixel values are sRGB, sampled from the lossless `crop100_*.png` files or from the q90 stills where noted. "Void %" means the share of the frame that is the flat colour (22,29,45) ±6, measured on a 540x338 downscale.

## 1. Scores (fresh)

| Sub-area | Score | One-line reason |
|---|---|---|
| Overall look and mood | 5 | The lit yard and desk shots now look like a game. The full frame doesn't: 43-55% of it is a flat navy void with blue lines (`02`, `67_blueprint_opening_zoom0_7`), and the hero is a black hole with a green sticker round it. |
| Lighting and night grade | 6 | The two-value read works now: pool body (224,169,89) on slate floor (57,69,95) in `02`. The stacks pools are still octagons, and their centres clip to 255. |
| Pools | 6 | The yard and desk pools are a solid amber plateau with a soft edge (`side-by-side/pool_yard_room.png`). The stacks pools are 8-sided and blown out (`10_room_stacks` at 1700,610: 255,226,126). |
| Lamp stubs | 4 | They are smaller pendants now and fade over the player, but they still float about 150 px from their pools, the lens is cream (251,211,160), and the faded stub gets its own green outline inside the player's body (`crop300nearest_21b`, `_22b`). |
| Vision cones | 6 | The hazard tape is gone: a thin rim, a soft fill, and a stage-4 red wedge that reads (`61_cone_stage4`). On lit floor the stage 0-2 cones lose their rim and read as a shadow, not a gaze (`62_pools_desk_zoom1_8`). |
| Outlines | 5 | The green is visible now. But it reads as a sticker. A cream fringe inside it makes edges look blurry, it traces stubs and occluder fragments, and the hands are serrated (`crop300nearest_20`, `_21b`, `62_pools_desk`). |
| Character readability | 4 | The player is never in colour. In the dark he is the darkest pixel on screen, (10,14,26) on (57,69,94) in `crop100_20`. In light he is a dark-brown silhouette, faceless. Guards read, but their legs carry a dirty pale halo (`crop300nearest_53_..._guard`). |
| Materials, floors and props | 4 | Paint lines and a few decals were added. The vault and stacks floors are still one value (`10_room_vault`), and the new scuff decals read as pairs of dark leaves (`10_room_stacks`, `63_noise_ring_hard_floor_run_yard`). |
| Blueprint unseen rooms | 3 | Unseen rooms are the same colour as the space outside the level (22,29,45), so the level looks unrendered. Void is 43% of `02`, 55% of `67_..._zoom0_7`, 72% of `10_room_vault` and 85% of `60_cone_closeup` (see issue 1). The hatch is gone, which helps. |
| Composition at the default camera | 5 | `02`: the player and the civilian sit lower-left, the HUD fills the top-left, and the right half is blueprint void. Your eye goes to the emptiness. |
| Visual noise | 6 | Calmer than round 2: no pucks, a single-row clock, small room names. One guard still carries a "?" ring, a bubble and a ground ring together (`31_busy_Z_held`). |
| Style consistency | 5 | Four looks fight: flat-shaded chunky props, characters with a soft glow fringe, crisp vector blueprint, and pools that look like flat orange paint. |
| **Art overall** | **5** | Better pools and cones, and the player is found faster in light. Still "clearly amateur": half the frame looks missing and the player has no colour state. |

## 2. Owner complaints: ruling

| Complaint | Ruling | Evidence |
|---|---|---|
| "Ugly" | **Still ugly at frame level.** It is no longer ugly inside the lit rooms. | The lit yard and desk read well (`61_cone_stage4`, `62_pools_yard_zoom1_8`). But `02` is 43% void, and the player is a black cut-out (`crop100_20`). |
| "Graphics gone" (blueprint rooms) | **Justified, and the worst art problem in the build** | Unseen floor = off-level void = (22,29,45) (`67_blueprint_opening_zoom0_7` at 1700,500 and 200,600). The owner's shot matches `67_blueprint_owner_framing_zoom0_85`. |
| Outlines "blurry and blocky" | **Both still true, for new reasons** | Blurry: a 3-6 px cream rim fringe inside the outline (`crop300nearest_21b`, `_50`, `_53_..._guard` legs). Blocky: serrated hands (`crop300nearest_20` at 720,540) and the outline tracing stub discs and occluder scraps (`crop300nearest_22b`; `62_pools_desk` at 985,635). |
| "Too many things going on" | **Mostly fixed** | No pucks, one-row clock, faint labels (`side-by-side/busiest_Z_Tab.png`). What remains is issue 14. |
| Player as a black cut-out | **Not fixed** | `crop100_20` body (10,14,26); `25` body (17,18,27) while overlapping the pool; `60_cone_closeup` |

## 3. Issues (ranked by impact on the first 5 minutes)

| # | Issue | Severity | Evidence | Owner layer | Size | Concrete fix |
|---|---|---|---|---|---|---|
| 1 | **Unseen rooms render as nothing.** The unseen floor is the exact colour of the space outside the level, so known rooms look unbuilt: only thin blue lines and a few prop rectangles. At the default framing it is the largest thing on screen. | blocker | Void 43% of `02_opening_after_3s_hud_start`, 55% of `67_blueprint_opening_zoom0_7`, 46% of `67_blueprint_owner_framing_zoom0_85`, 72% of `10_room_vault`. Sampled (22,29,45) both inside unseen rooms and outside the level. `60_cone_closeup_teague_zoom1_8`: 85% void, and the player stands in an unrendered room 0.4 s after a teleport (staged, but it shows the reveal does not cover the player's own room). `team/critique/loop3-owner-shot-blueprint.png` | game iso (+ forge for a "memory" material) | M | Render a "remembered plan". See the recommendation below the table. |
| 2 | **The player is a pure black cut-out in the dark.** He is the darkest object on screen: a hole with a green sticker round it. No form, cloth or facing. The lit state is also a silhouette (dark brown), so he never shows colour. | blocker | `crop100_20`: body (10,14,26), floor (57,69,94), so the body is about 0.1x floor luminance. `contrast.json` 25: (17,18,27). `20_player_maxzoom_dark`, `10_room_vault`, `63_noise_ring_hard_floor_run_yard`, owner shot | game iso (look.ts dark clamp) + forge (albedo) | S+S | Dark: shade the body with the moon term and clamp its minimum to about 0.55x the local floor luminance (target about (34,40,58) on (57,69,94)). Keep the shading and add a 1 px cool rim (#9fb4e0) on moon-facing normals only. Lit: show real albedo (charcoal hoodie, olive trousers, green trim) at 2-3:1 darker than the pool, not a flat brown. Mark of the Ninja's rule: same shape, colour lit, cool dark. |
| 3 | **A cream fringe inside every character outline reads as blur.** D2's "warm rim" lands as a 3-6 px pale halo on all silhouette edges, including the dark side and the guards' legs. It looks like a bad matte, and it is most of why the owner calls the outlines blurry. | major | `crop300nearest_21b` (hood and arm edges), `crop300nearest_50` (shoulder and hood), `crop300nearest_53_..._guard` (legs: pale smudge from knee to boot), `crop300nearest_02` | game iso | S | Gate the rim by N·L > 0.35 toward the lamp, width ≤ 1 px × dpr, colour #ffd9a0 at ≤ 0.5. None on the far side. If it can't be gated, drop it: the 5.3:1 lit contrast already does the job. |
| 4 | **The outline traces things that aren't the character.** A green ring circles the faded lamp stub inside the player's torso. A floating green scrap and a black blob draw on the desk when the player crouches behind it. The hand edges are serrated. | major | `crop300nearest_21b` and `_22b` (ring round the stub at the waist); `62_pools_desk_zoom1_8` (985,635 scrap; black hood shape on the desk top at 1000-1090, 500-610); `crop300nearest_20` (hand at 700-780, 520-570) | game iso | S | Build the mask from character IDs only, so stub and prop depth never cut it. Draw occluded parts as one 30% role-colour x-ray fill with a 1 px dashed rim, never opaque black. Dilate with a round kernel plus a 1 px blur on the mask to remove the serration. |
| 5 | **Cones vanish on lit floors at stages 0-2.** The rim isn't drawn on amber, and the fill darkens the pool, so the cone reads as a cast shadow, not a gaze. Most guards stand in light, so this hits most cones. | major | `62_pools_desk_zoom1_8`: cone (165,123,65) inside pool (241,185,100), no rim. `61_cone_stage2` (Lowell's cone is an amber wedge on amber). `side-by-side/cone_lowell_desk_closeup.png` | game iso | S | Always draw the 2 px rim. On lit floor, fill with a cool tint (lavender #b9a8e8 at 20%) rather than darkening the pool. Stage ramp: lavender → amber → red, so stage 1-2 differ from the floor in hue, not only in value. |
| 6 | **The body still draws black on a pool edge.** D5's feet sample is not in the build. The body is near-black while half of it stands on amber, and the meter says DARK. | major | `crop300nearest_25` (body 17,18,27 overlapping the pool); `10_room_stacks` (player at 1420,350 on the pool edge, "LIGHT DARK") | game iso | S | One sample point (the torso) for both the meter and the body grade. In the band 0.35-0.65, blend the body grade and show "DIM". |
| 7 | **Lamp stubs are still detached, and cream.** Each stub floats about 150 px above its pool with nothing tying them together. Some hang over dark floor. The lens is cream, not pool amber. | major | `10_room_stacks`: stub (1700,460) vs pool (1700,610), stub (1365,200) vs pool (1330,350). `62_pools_desk_zoom1_8`: stub at (520,357) over dark floor, lens (251,211,160) | forge (lens) + game iso | S | Lens #c89048, emissive 0.55. Add a faint light shaft from the stub to the pool centre (additive, 6% amber, 0.3 m wide at the top widening to the pool) so the pair reads as one lamp. If that's not done next round, hide the stubs. |
| 8 | **The stacks pools are octagons and blown out.** The yard and desk pools are fixed, but the stacks use the old 8-segment shape, and their centres clip. | major | `10_room_stacks` pools at (1700,610) and (1330,350): visible 8-sided outline, centre (255,226,126); `32_busy_Z_and_Tab_held` (top pools) | game iso | S | Use the same analytic or ≥32-segment pool path as the yard. Use the soft shoulder from issue 11 so centres peak at about 235. |
| 9 | **Floors are still trays, and the new decals read as leaves.** The vault and stacks floors are one value. The scuff decal is a repeated pair of dark lens shapes that reads as leaves or footprints, including inside pools. | major | `10_room_vault` (floor flat off the bay lines); `10_room_stacks` (820,250), (1225,450), (1160,500); `63_noise_ring_hard_floor_run_yard` (1580,1130), (900,1190); `crop300nearest_21b` (pair beside the player) | forge | M | Replace the lens scuff with irregular low-contrast blotches (±4% value, 0.5-1.5 m, no symmetry). Add 2x2 m slab joints in the vault and stacks, a 25 cm darker wall-base band, and three cardboard tones on the shelves. |
| 10 | **The player is faceless, and the guard's brim is a side flap.** The hood is a bean from above with no facing cue. The guard's brim reads as a dark ear-flap. | minor | `crop300nearest_21b`, `_50` (hood); `crop300nearest_53_..._guard`, `_23_..._guard` (brim flap left of the face) | forge | M | Player: a pale cream mask band 3-4 cm at the hood front. Guard: brim narrowed to a 100° bill, tilted 10° down, centred on the face. |
| 11 | **Lit tops and pool centres clip to white.** | minor | `crop100_53_..._guard` desk top (250,248,181); `10_room_stacks` pool centre (255,226,126); `62_pools_desk` lamp (230,201,131) | game iso | S | Add a soft shoulder in `look.ts`: compress above 0.8 toward 0.92 so the peak is about 235. |
| 12 | **The magenta lock icon is still off-palette.** It is the most saturated purple on screen. | minor | `10_room_vault` (1315,535); `32_busy_Z_and_Tab_held` (2165,180; 2435,548 in the pair) | game iso | S | A cream glyph on a dark disc; amber for "locked, opens at". |
| 13 | **Behind the van, the player draws as an opaque black figure on the roof.** It reads as standing on the van, not behind it. | minor | `54_van_cut_1` (player silhouette at 1060,600 over the roof) | game iso | S | Use the x-ray style from issue 4: 30% role fill and a dashed rim. |
| 14 | **One guard still stacks cues.** The "?" ring, the speech bubble and the yellow ground ring sit within about 150 px, next to the player's prompt card. | minor | `31_busy_Z_held` (1170-1580, 440-610), `61_cone_stage2` | game iso | S | Count the bubble as the entity's one label: while it shows, hide the ground ring. |

### Blueprint unseen rooms: the look to build (issue 1)

References: **Invisible Inc** (known but unseen tiles keep their real floor and props in a cool, dim "memory" tint; only the unexplored space is black) and **Monaco: What's Yours Is Mine** (out-of-sight areas are a line-drawn plan of the real walls and furniture, never empty).

| Element | Value |
|---|---|
| Off-level void | Darken to (12,15,24), so rooms separate from "nothing" by at least 1.6:1 |
| Unseen floor | Real floor mesh, no lights, no shadows, albedo × 0.35, saturation 0.15, then lerp 40% toward #26324d. Target about (38,46,66) |
| Unseen walls | Real walls, cut to 1.0 m (same cut as the van), same grade. Wall caps 10% lighter than the floor, so the plan reads |
| Unseen props | Real props, same grade, no emissives, no pools or stubs. Drop the drawn prop rectangles once the meshes show |
| Plan lines | Wall-top and doorway lines only, 1.5 px × dpr, #8aa2d6 at 55% alpha. Keep the amber line for doors and objectives |
| Live info | None: no guards, cones, pools or noise rings. Room names at the current 0.26 alpha |
| Reveal | Cross-fade memory → live over 250 ms. The player's own room is always live (see `60_cone_closeup`) |

## 4. Fix-check (round 2 art issues and loop2 FIXLIST items in scope; status from loop3 capture only)

| Previous issue | Status | Evidence |
|---|---|---|
| Art #1: stubs opaque over the player | partly | The fade works (`stills3-log` lamp_gate 0.25; `crop300nearest_21b`), but the faded stub gets its own green outline inside the body, and the stubs stay offset (issue 7) |
| Art #2: lit player camouflaged; outline invisible | fixed | `contrast.json` 21b 5.30:1 (was 1.15), 22b 2.78:1. The bright green outline shows on slate and amber (`crop300nearest_20`, `_21b`). New look problems are issues 2-4 |
| Art #3: cones hazard tape | partly | Thin rim and soft fill (`side-by-side/cone_lowell_desk_closeup.png`, `61_cone_stage4`). On lit floor at stages 0-2 they are lost (issue 5) |
| Art #4: floors have no material | partly | Bay lines and paint lines are visible (`57`, `crop300nearest_21b`). The vault and stacks are flat, and the decals read as leaves (issue 9) |
| Art #5: pools muddy and octagonal | partly | The yard and desk pools are a solid amber plateau (`02` 224,169,89). The stacks are still octagons (`10_room_stacks`) |
| Art #6: body black on a pool edge | failed | `crop300nearest_25` (17,18,27); `10_room_stacks` "LIGHT DARK" on the edge |
| Art #7: blueprint hatch reads as rain | fixed | No diagonals in `67_*`, `10_room_vault`, `57`. (The void it leaves is issue 1) |
| Art #8: labels stack on one guard | partly | The ROUTINE label moved off the busy guard, but the "?" ring, bubble and ground ring still stack (`31_busy_Z_held`) |
| Art #9: player faceless; guard brim flap | failed | `crop300nearest_21b`, `crop300nearest_53_..._guard` |
| Art #10: lit tops clip white | failed | `crop100_53` desk top (250,248,181); stacks pool centre 255 |
| Art #11: magenta lock | failed | `10_room_vault` (1315,535) |
| Art #12: van cut squash | partly | The squash is gone (`54_van_cut_1` van at full height), but the player draws as an opaque black figure on the roof (issue 13) |
| D1: stub fade | partly | As art #1 |
| D2: lightened outline, warm rim, lit ≥2:1 | partly | ≥2:1 met (5.30 / 2.78). The outline is visible. The warm rim lands as a halo on every edge (issue 3). The dark state is still black (issue 2) |
| D3: thin rim, smooth arc, softer fill | partly | Met on slate. The rim is absent on lit floor (issue 5) |
| D4: amber to 70%, smooth circles | partly | Yard and desk yes; stacks no (`10_room_stacks`) |
| D5a: feet light sample | failed | `crop300nearest_25` |
| D5b: calmer hatch | fixed | `67_blueprint_opening_zoom0_7`: no hatch |
| D5c: one label per entity | partly | `31_busy_Z_held` |
| D11: floor grade so detail survives | partly | Paint lines read (`crop300nearest_21b` line (255,240,150) on the pool; `57` bay lines). Material breakup is lost in the vault and stacks |
| Forge: stub lens darker amber, smaller | partly | Smaller pendant with a dark ring (`62_pools_desk` 520,357), but the lens is (251,211,160), cream |
| Forge: player trim about 4 cm, hood darker | partly | The hood is darker than the hoodie (`crop100_21b` 65,55,44 vs 114,104,80). The green trim is still a 1-2 px belt arc (`crop300nearest_21b`) |
| Forge: floor variation, wall band, decals | partly | Decals present but leaf-shaped; no visible wall-base band in `10_room_vault` |
| Carry-over: blueprint rooms render real geometry | failed (not attempted, disclosed) | `67_*`, `10_room_vault`, issue 1 |
| Carry-over: player black cut-out in the dark | failed | `crop100_20` (10,14,26) |

**Counts:** 25 items checked:
- **3 fixed:** art #2, art #7, D5b.
- **15 partly.**
- **7 failed:** art #6, #9, #10, #11; D5a; both carry-over items.
- **0 not visible.**

## Notes (one line each)
- Score movement: pools 5→6 and cones 4→6 on the evidence above, and stubs 3→4 because of the fade. The overall score stays at 5 because the blueprint void and the black cut-out dominate every full frame.
- The player is found faster now: in light by value (5.3:1), in the dark by the green outline. The art debt is that he has no colour state; Mark of the Ninja's "colour lit / dark silhouette" is inverted here (silhouette in both).
- Shadow Tactics and Desperados III never show more than a sliver of off-level void at default zoom. Ours shows 43%: darken the outside and fill the known rooms (issue 1).
- No web research this round. The Invisible Inc and Monaco references for the blueprint look are from the shipped games' known look.
