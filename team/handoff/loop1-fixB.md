# Loop 1, fixer B: render, clarity and performance (2026-12-18)

Items B1-B12 from `team/critique/loop1/FIXLIST.md`. Evidence is in `team/critique/loop1/fixB/`:
- `perf/before.json`: the old default tier (medium, 1800x1125);
- `perf/before_native.json`: old high, which is native (2160x1350);
- `perf/step1.json`: B1-B5 in place;
- `perf/after.json`: everything in.
- `stills/after-*.png`:
  - opening;
  - lit and dark at default and max zoom, with `crop-*-100.png` 100% outline crops;
  - busy (desk room, crouched);
  - busy-routes (Z held);
  - marker;
  - van-1..3;
  - hud-tab.
- `scripts/`: perf.mjs, stills.mjs, progs.mjs, shot.mjs and probe-*.mjs.

## How it was measured

- **GPU:** the 780M through ANGLE GL.
- **Page:** 1440x900 at device scale 1.5, `demo.html?view=iso&level=c1-l3&seed=7&perf`.
- **Server:** its own vite on port 8898 (HMR and watch off).
- **Browsers:** one Chromium at a time.
- **Runs:** 3 repeats, median.
- **Per run:**
  - yard (13.5, 22.5): 3 s settle, then 10 probe reports and a 10 s frame log;
  - desk (15, 9.5): crouched, same as the yard;
  - a 10 s WASD walk.
- **GPU ms** are timer-query totals per pass. The page is vsync-locked at 60, so frame times cap at 16.7 ms and say nothing more.

## Before / after (GPU ms per frame, median of 3)

| Pass | Yard before (old default) | Yard before (native) | Yard after (native) | Desk before (old default) | Desk before (native) | Desk after (native) |
|---|---|---|---|---|---|---|
| total | 9.39 | 10.65 | **6.55** | 10.69 | 10.75 | **8.16** |
| set | 8.48 | 9.6 | 5.03 | 9.6 | 9.57 | 6.33 |
| moon shadow | 0.26 | | 0.29 | 0.35 | | 0.38 |
| overlay | 0.40 | | 0.38 | 0.42 | | 0.44 |
| look | 0.21 | | 0.29 | 0.18 | | 0.26 |
| mask + outline | (hull) | | 0.08 | (hull) | | 0.11 |
| post (FXAA) | - | | 0.46 | - | | 0.47 |
| frames > 25 ms in 10 s | 1 (rep 0) | 1 (rep 0) | **0** (all reps, walk too) | 1 (rep 0) | 0 | **0** |
| programs mid-play | +3 yard, +2 desk, +2 walk | | **+0** | | | **+0** |

## Items

| Item | What changed | Where |
|---|---|---|
| B1 | Tiers are low (dpr 1) and native (device ratio, the default). Old saved and URL names medium and high map to native. | `quality.ts` |
| B2 | The set renders into an sRGB RGBA8 target with a depth texture, then a compact FXAA pass goes to the canvas, always on. The target is flagged XR so materials keep the canvas program variant, and the bytes stay the same. | `set-post.ts` |
| B3 | Screen-space outline: a full-res mask of the characters (and the near interactable), depth-tested against the scene. The edge pass is per-object screen boxes, merged where they overlap, with a 20-tap ring search. It is `outlinePx = round(2 x dpr)` px wide (3 at 1.5), in the role colour x0.65. No blur, no inner rim. The inverted hull is gone, and the x-ray rim is kept for occluded bodies only. Cost 0.08-0.11 ms. | `set-post.ts`, `stealth-view.ts`, `iso-renderer.ts` |
| B4 | Warm-up at set load: `compileAsync` on the whole scene and a warm group. The group holds every character body (opaque and fading), the stealth pools, the cone, the rim for each role, stage glyphs and the last-seen texture, map-info badges, the floor marker, and the mask/edge/FXAA programs. It went from 24 to 75 programs in about 470 ms, and no program compiles in play. Cones use persistent `DynGeo` buffers; the fx spots are pooled; the route label reuses one canvas texture. | `iso-renderer.ts` (`addWarmer`, `maybeWarm`), `dyn-geo.ts`, `stealth-view.ts`, `anim-chars.ts`, `map-info.ts` |
| B5 | Unseen-room discard moved to the top of main, using a face normal from derivatives. Lamp loop skipped where the sim field is dark. The set lamp pool goes from 8 to 4 nearest, re-ranked after 1.5 tiles of movement. `look.ts` stays the source of the night. | `look.ts` (`SET_EARLY`, `gateLamps`), `light-mask.ts`, `set-scene.ts` |
| B6/B7 | The declutter, with its rules in `overlay-rules.ts`:<br>- **Room names:** 0.36 m (was 0.6) at alpha 0.26. The player's own room name is hidden; the objective's room is at 0.5.<br>- **Badges:** only within 3 tiles, or all on Tab. Never on what the player stands on.<br>- **Labels:** one floating label (last-seen outranks the route label).<br>- **Fps box:** only with `?isostats` or `?perf`.<br>- **Alarm chip:** speaks the meter's stage words (CURIOUS, SUSPICIOUS…, SPOTTED on a chase) and is hidden when calm and unaware. Facility tiers keep ALERT and LOCKDOWN.<br>- **Prompt card:** avoids the player and every visible guard with a stage icon. | `overlay-rules.ts`, `map-info.ts`, `stealth-view.ts`, `demo.ts`, `hud-place.ts` |
| B8/B10 | **B8:** warm key on the lit body, `[1.12, 0.95, 0.72]`, with a minimum luminance of 0.12 (0.16 read beige).<br>**B10:** lit is sampled at the feet from the sim field, with a 0.012 hysteresis. | `look.ts` |
| B9 | Unmerged vans are cut as a node: their y scale drops to 0.9 m. The behind test now uses the line through the waist, so standing at the van's back corner (the spawn) no longer cuts it. `__isoStats.vehicleCut` shows it. | `iso-renderer.ts` (`NodeCut`) |
| B11 | The ring and dotted path are depth-tested floor meshes; the SVG keeps only the "Can't reach" cross. | `marker-floor.ts`, `move-marker.ts`, `demo.ts` |
| B12 | `import.meta.env` is typed through a cast. | `dev-toggles.ts`, `perf-probe.ts` |

## Not met / left

- **Set pass at the desk:** 6.33 ms, against a target of 6 or less. The yard is 5.03. The rest of the desk cost is lit pixels: three pools on screen, each with lamp-mask lookups. The next cut would be a per-tile lamp list, so each pixel loops only over the lamps that reach it.
- **Texture count** still grows by 3-5 in the first seconds at a spot. These are HUD and FX canvases; programs stay flat and there are no long frames.
- **Lit player:** reads warm tan at the pool edge, not grey. Whether it is bright enough is the owner's call in the demo.
- **Interactable outline:** works only for unmerged props. A prop merged into static cells has no mesh of its own, so it gets no outline.

## Tests

- **New:**
  - `test/overlay-rules.test.ts`: priority, one label, badge distance, room names, alarm words, outline colour, prompt card avoiding guards, box merge;
  - `test/iso-warmup.test.ts`: the rim warm-up covers every character role; the lamp gate wraps only the point loop, for both chunk forms.
- **Updated:** `test/iso-quality.test.ts`, for the tiers and `outlinePx`.
- **Checks:** `pnpm typecheck` is clean. The full `pnpm test` did not finish: the disk filled during the run. The main agent re-ran it afterwards. vite (port 8898) and Chromium were stopped by their pids.
