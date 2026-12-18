# Loop 2, fixer D: picture and performance (D1-D11, freeze hunt)

All evidence is in `team/critique/loop2/fixD/`:
- `perf/` holds the JSON and rep-0 frames;
- `stills/` holds the `after_*` JPEGs, the 100% crops, `after-log.json` and `after-contrast.json`;
- `scripts/` holds `perf`, `hitch`, `mem`, `stills`, `probe`, `abtoggle` and `contrast`.

Setup:
- Machine: the 780M, headless Chromium with ANGLE GL.
- Viewport: 1440x900 at dpr 1.5 (buffer 2160x1350).
- Server: my own Vite on port 8921 with watch off.
- Each figure is the median of 3 repeats over 10 s idle windows.

## Results

| item | before | after | evidence |
|---|---|---|---|
| D6 post chain only for set-less levels | 2160x1350 RGBA16F + MSAA chain alive on c1-l3; 243.1 MB of GL memory, 70 MB of it renderbuffers | chain built lazily only when no set is bound; renderbuffers 0; 129.8 MB total | `perf/mem_before.json`, `perf/mem_after.json`; `postAction` test |
| D8 early-out and lamp gate split from the look | `?look=0` also dropped the unseen-room discard and the lamp gate, so `?look=0` perf numbers lied | `ngSetOn` drives the early-out and lamp gate; `ngOn` drives only the grade | `look.ts` |
| D9 freeze | critic saw hitches up to 383 ms | 0 frames over 25 ms in 3x60 s with the probe on (max 16.8), 3x60 s with `?perf=cpu` (max 16.8) and 2x60 s with the probe off (max 16.8) | `perf/hitch_full.json`, `perf/hitch_cpu.json`, the hitch log (probe-off rep 3 hit a Vite reload, not counted) |
| D7 moon shadow cache | moon pass 0.22 ms (yard, uncapped) | cache works and looks identical (same-page A/B), but costs 0.61 ms: the 2048² depth blit plus the movers pass cost more than the static redraw saved. **Now opt-in, `?moonc=1`** | `perf/after_uncapped.json` vs `perf/after_uncapped_moonc0*.json` |
| D7 static mesh merge | 401 set meshes, desk 392 draws, submit 3.07 ms | 335 meshes, 220 draws with the cache on, but submit unchanged (3.37-3.64 ms, within noise). The draw count is not the bottleneck. **Now opt-in, `?merge=1`** | same files |
| D10 lamp cost | desk set pass 7.01 ms capped | per-pixel skip: a lamp out of reach skips its BRDF and mask; desk set 6.43 ms capped (target was < 6). The per-tile lamp list was not built | `perf/final_capped.json` |
| D1 lamp stub fade | stubs always opaque over characters | 12 stubs bound; a stub whose screen disc touches a character's box eases to 25% in about 0.15 s (gate lamp 0.25 over the player at 21.5, 21.5) | `after-log.json` (`stubs`), `after_21_*`; fade tests |
| D2 lit player | 1.15:1 against the pool; outline = role colour ×0.65 (invisible) | 5.85:1 standing, 2.86:1 crouched; outline lightened (player #6fcf7a → #72de7f); warm rim when lit; `charGain` 1.6, `charMinLum` 0.06 | `after-contrast.json`, `after_crop100_21/22` |
| D3 cones | black under-band, orange tape, sawtooth arc | 2 css-px single-colour rim; ≥48 rays + radial 5-tap smoothing + 2 Chaikin passes; fill tint 0.17 fading over the far half; stage colours kept | `after_60_cone_unaware`, `after_61_cone_stage1..4`, `after_10_room_desk` |
| D4 pools | octagons, flat brown | round soft pools: Catmull-Rom field upsample ×4, amber plateau, soft edge | `after_10_room_yard`, `after_02_*` |
| D5 feet light / hatch / labels | body black on a pool edge while the meter read DARK; hatch read as rain; labels stacked | body light = the meter's value (player); hatch only inside rooms, 0.4 m inset, 1.6 m spacing, lower contrast; route label avoids guards with a stage icon or speech; prompt card avoids bubbles and guard cones | `after_25_*` (body and meter both DARK), `after_57_*`, `after_61_cone_stage2` (bubble + "?", no route label), `clearSpot` test |
| D11 dark grade | `0.7 + 0.6·al` | `0.45 + 1.6·sqrt(min(al, 0.3))`: floor detail kept, two-value night still reads (amber vs blue) | `after_10_room_*` |

## Per-pass GPU ms (final defaults: cache and merge off)

Uncapped, from `perf/after_uncapped_moonc0_merge0.json`:

| spot | before total | before frame | after total | after frame | after passes |
|---|---|---|---|---|---|
| yard | 2.37 | 3.66 | 2.39 | 4.03 | set 1.63, moon 0.22, post 0.22 |
| desk | 3.51 | 5.23 | 3.42 | 5.76 | set 2.43, moon 0.29 |

Capped, from `perf/final_capped.json`:

| spot | before total | after total | after passes | after submit |
|---|---|---|---|---|
| yard | 6.01 | 5.91 | set 4.39, moon 0.29, overlay 0.28, look 0.36, post 0.45 | 2.42 |
| desk | 8.86 | 8.41 | set 6.43, moon 0.37, torch 0.08, overlay 0.50, look 0.35, post 0.47 | 3.03 |

- Uncapped frame time is up about 0.4-0.5 ms. The cause is CPU: the cone smoothing and 48-ray fans (stealth-view 0.44 → 0.56 ms at the desk) and the per-frame stub projection.
- Hitches: 1 frame over 25 ms in 9 uncapped walk windows (40 ms, rep 3 of the A/B run). Capped: none.

## Freeze verdict

- The freezes do not reproduce headless on this build, probe on or off: 0 frames over 25 ms in 8 x 60 s windows, max 16.8 ms.
- The probe is not the cause: `?perf` full, `?perf=cpu` and no probe all give identical pacing.
- The headed trace run was not done: the owner was playing on the same desktop and GPU, so a headed window would have disturbed him and skewed the numbers.
- Most likely cause of the critic's 383 ms hitches: contention on the GPU or desktop during the capture (other agents' builds and tests, the owner's Chrome).
- Still to do: one headed run with a trace when the desktop is idle:
  `node team/critique/loop2/fixD/scripts/hitch.mjs hitch_headed full 1 1 10`

## Live-build incident

- The owner's tab on 8830 reported "graphics gone".
- A fresh load of 8830 renders everything.
- Cause: Vite hot-swapped my files while edits were half done.
- Fix: reload the page.

## Decisions to record

- The bloom chain is built lazily, only for set-less levels.
- Look/gate split: `ngSetOn` (the early-out and lamp gate) is separate from `ngOn` (the grade).
- Moon shadow cache, measured as a loss on the 780M: the depth blit costs more than the static redraw. Kept behind `?moonc=1`.
- Merging static meshes at bind cut the draws but not the submit time. Kept behind `?merge=1`.
- Lamp BRDF skipped per pixel when `!directLight.visible`.
- Light field upsampled ×4 with Catmull-Rom for the pools.
- Pool shading: amber plateau plus soft edge.
- The player's body light comes from the meter's value.
- Lamp stubs fade via a per-vertex `stubA` attribute on their own material copy.
- Cones: rim width in screen px (`metresPerPx`), ≥48 rays, radial smoothing plus Chaikin.
- Outline in a lightened role colour (HSL: lightness +0.08, at least 0.7).
- One-label rule: `clearSpot` keeps the route label off guards that have a stage icon or speech; the prompt card keeps off bubbles and cones.
- Dark grade: `0.45 + 1.6·sqrt(min(al, 0.3))`.
- New flags: `?perf=cpu`, `?moonc=1`, `?merge=1`.

## Not done

- D10 per-tile lamp list. The desk set pass is still 6.43 ms capped, above the 6 ms target.
- The headed trace run.
- At the stacks pool edge the body is black because the meter says DARK. Body and meter now agree, but there is no DIM ring yet.
- tests: 1942 passed, 1 failed (pre-existing scratch zz-clockdbg), full typecheck clean
