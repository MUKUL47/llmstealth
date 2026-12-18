# 3D look direction (bold moves 1-3, critic 3d-r2) — handoff

Stopped early on the owner's change of plan, in a stable state: the page loads and plays, the web typecheck is clean, and the targeted tests pass. No effect is half-applied. All passes are on by default; each one has a URL switch to turn it off for measuring or comparing.

## Built (game/apps/web, iso view, set path)

### 1. Two-value night (`src/iso/look.ts`, class NightLook)
- The value of every set surface comes from the sim's own light field, packed into an RGBA8 texture with linear filtering. That is the same cell-centre bilinear read as `lightAtField`.
- Lit vs dark is split at the meter's dark band (`detection.json` light.bands.dark = 150 permille). So the 3D floor always agrees with the LIGHT meter: anything that is not DARK on the meter is warm.
- **Lit surfaces:** pulled toward one warm hue, keeping their own luminance and form. The warm pools were kept as the owner asked.
- **Dark surfaces:** one low-saturation slate (#2b3a57). After the owner's 780M screenshot it was moved off the saturated navy, and it now has a value range inside the hue:
  - a fixed moon shades the faces;
  - the forge's own shading rides on top;
  - tops above 0.5 m get a lighter coping.
- **Characters:** they read lit or dark on the body. In the dark: near-black with a cool rim. In the light: albedo × key light. Each is eased per character.
  - The player's value comes from detect.hud.light.
  - Other characters' value comes from the field at their feet.

### 2. Unseen rooms as a blueprint (`src/iso/blueprint.ts` plus NightLook.buildPlan)
- A room counts as seen if the player is in it, or if any of its tiles passes the sim's PlayerView sight rule (`lineBlocked(..., "sight")`). This is recomputed every 0.25 s or after a 0.5-tile move.
- Unseen rooms discard their set geometry. A paper plane and a line mesh draw them instead:
  - walls and edge bands come from buildFloorGeometry;
  - doors come from edge entities;
  - prop footprints come from the art body box.
- Hatching was made sparse and quiet after the owner's screenshot: one thin line per 0.9 m. It is drawn only inside the map and fades to 30% within about 1.2 tiles of seen floor.
- Unseen guards still show only as traces; this is unchanged.

### 3. Trustworthy cones (`src/iso/cone-look.ts`, `src/iso/crouch-safe.ts`, `src/iso/sim-rules.ts`, stealth-view.ts)
- **Fill:** a flat, premultiplied darken-and-tint, so it holds on both warm and blue floors. The edge is hard: a dark under-ribbon plus a bright rim.
- **Crouch-safe hatch:** this is the sim's own rule, the senses `rayCounts` ground-vantage low-prop test, sampled over the cone on a 0.125 m grid. It is cached by eye pose, with at most 1 recompute a frame. Overhead eyes (cameras) have none.
- **Alert:** a fill that grows from the eye with the meter (meter × distance to the player). It replaces the old separate meter wedge.
- "All known cones at once" and wall clipping are unchanged.
- Cone materials are now cached per cone and band colour, not recreated every frame. Disposing one each frame dropped its program and made Three recompile the cone shader every frame. That was a real per-frame hitch, independent of the GPU.

### 4. Camera at 50°
- Applied after 3d-fix4.md landed. DEFAULT_ELEV_DEG in `src/iso/dev-toggles.ts` is now 50.
- The fix-4 clamp, picking and projection all take elevDeg from the same constant, so the clamp follows automatically. The camera-clamp tests still pass.
- `?cam=35` gives the old view for comparison. The `?walls=` cut and its clipping code are removed.

## URL switches (dev server; on a build only together with `?isostats`)

| Flag | Turns off |
|---|---|
| `?look=0` | night grade and blueprint (the set as the forge lit it) |
| `?bp=0` | blueprint only (unseen rooms drawn as normal rooms) |
| `?mask=0` | lamp occlusion mask |
| `?outline=0` | character hull and x-ray rim |
| `?shadows=0` | real-time shadow maps |
| `?cam=35` | camera pitch (20..75) |

**For the owner on the 780M:** open `demo.html?view=iso&isostats` and read the "render ms" with each flag, one at a time.

## Measured pass costs (SwiftShader, 1600×900, desk spot, frozen sim, median of 11 frames with a readPixels sync)

| Variant | Frame ms | Render CPU ms | Draws | Tris |
|---|---|---|---|---|
| default | 485 | 5.7 | 408 | 362k |
| look=0 | 458 | 8.4 | 406 | 362k |
| bp=0 | 560 | 6.6 | 406 | 362k |
| outline=0 | 569 | 6.7 | 397 | 348k |
| mask=0 | 436 | 6.8 | 408 | 362k |
| shadows=0 | 525 | 6.2 | 262 | 204k |

- SwiftShader noise is ±15% run to run. No single look pass stands out above that noise. Night grade plus blueprint cost about 2 draws and are within noise. Shadows are the largest draw and triangle saver (−146 draws, −158k tris).
- The 24.7 ms on the 780M is therefore not explained by one of these passes. Prime suspects for the perf agent: devicePixelRatio, shadow-map renders (they double the draws), and overall triangle count.
- The cone shader recompile fix above should remove per-frame hitches. It needs confirming on the 780M.
- Draw counts compared with before the round (the camera was 35° then and 50° now, so the views differ):

  | Spot | Before | After (35°) | After (50°) |
  |---|---|---|---|
  | desk | 455 | 443-447 | 405 |
  | yard | 316 | 340 | 315 |
  | corridor | 404 | 402 | 384 |

  All are under 600.

## Not finished / caveats
- **Colours** were tuned on SwiftShader. The new slate and hatch values come from the owner's 780M screenshot feedback and have only one confirming re-shot (look-after-*).
- **The player lit under a strong lamp** reads as his own albedo; his clothes are dark grey, so it reads as grey-blue. A warmer key on characters may be wanted: a critic item.
- **Edge of the light field:** it is 8-bit, so a point within 1/255 of the band edge can flip. This is invisible in practice.
- **Room sight** ignores peeks. The map-built (non-set) path is not graded.
- The perf agent (3d-perf) may add its own per-pass flags. Merge with the flags above, don't duplicate them.

## Shots (team/critique/3d-r2/)
- `look-before-{desk,desk-crouch,yard,corridor}.png`
- `look-wip-*.png`: mid-round, at 35°.
- `look-after-{desk,crouch-safe,yard,corridor,player-lit,player-dark}.png`: the final state, at 50°.

## Tests
`apps/web/test/look.test.ts` has 11 tests:
- the packed field classifies exactly like `lightAtField`/`isLit` at the meter band;
- the crouch-safe zone equals the senses detection result, crouched behind a table in a real sim world;
- there is no safe zone without a low prop, or for an overhead eye;
- safeGrid geometry;
- alert reach;
- the blueprint room mask and visible rooms.

These run together with camera-clamp and stealth-view: 20 pass. The web tsc is clean.

## For the coordinator's shared records
- **DESIGN.md (product):**
  - Night is two-valued: warm where the meter says not DARK, and one cool slate otherwise.
  - Unseen rooms are drawn as a quiet blueprint.
  - Cones carry a crouch-safe hatch from the sim's rule, and an alert fill from the eye.
  - The camera is at 50°, and the wall cut is removed.
- **software-learnings, 13-game-npc-llm.md (technical):**
  - Drive the 3D grade from the sim light field texture, so the view can't disagree with the meter.
  - Derive the UI safe zones by sampling the sim's own senses function, never a copy of the rule.
  - In Three, never create and dispose a ShaderMaterial every frame: the program loses its last user and recompiles. Cache the material and re-feed its uniforms.
  - SwiftShader frame timing is too noisy (±15%) to rank passes that cost under 10%. Use per-pass URL flags on the real GPU.
- **Migration notes (for the scribe):**
  - a two-value grade keyed to the sim light band (150 permille);
  - blueprint rules: what counts as seen, and line styles (wall #7088b4, door #c9a462, prop #3d5175, paper #161e2e);
  - the cone layers: fill, crouch-safe hatch, alert-from-eye, dark-under rim;
  - camera elevation 50°.
- **Forge needs (not done; forge was not touched):**
  - warm lamp colours and ranges from the sim radius;
  - an optional blueprint tag on walls and props, so that plan lines need not be rebuilt from the art boxes.
