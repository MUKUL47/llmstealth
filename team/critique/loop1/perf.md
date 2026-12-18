# Loop 1, round 1: Performance critic (3D iso, c1-l3, AMD 780M)

Evidence: `capture/perf/*.json` (10 raw `__isoPerf` reports per config), `capture/perf/perf-summary.json`, `capture/motion/*/telemetry.csv` (`t_ms` frame intervals), `capture/INDEX.md`, `team/handoff/3d-perf.md`, `team/handoff/3d-look.md`, code in `game/apps/web/src/iso/` (read only). All GPU ms below are the mean of the 10 reports; "yard / desk" are the two spots.

**Overall performance: 4/10.** The mean frame fits under vsync, but the game freezes for 100-383 ms every few seconds while standing still. The default tier is a placebo that blurs the image. The set pass already takes 86% of the render budget, so the art fixes (native resolution, AA, outline) have no room. The perf numbers themselves disagree by 5 ms from one day to the next.

## 1. Score table

| Sub-area | Score | One-line reason |
|---|---|---|
| Mean GPU frame vs the 11.5 ms budget | 5 | Medium measures 10.71 / 10.41 ms (`gpuTotalMs_mean_of_1s_reports`). That is 93% of the budget with **no AA, no post and a sub-native image**. The reference games hold 60 at native with AA. |
| Tier honesty (low / medium / high) | 2 | Medium 10.71 ms vs high 10.66 ms (yard) and 10.41 vs 10.62 (desk). The default buys **0 ms** and pays with a 1.2x non-integer upscale (buffer 1800x1125 shown at 2160x1350). |
| Frame pacing / hitches | 3 | 12 of 14 perf runs have 1-5 frames over 25 ms per 10 s **in a static scene with no input**. The worst are 383.4 ms (`high_yard frameMs_max`) and 266.6 ms (`medium_look0_yard`). Motion runs show 40-57 ms pairs mid-walk (a1, a2, e7). The reference games: none visible. |
| CPU per frame | 5 | 3.6 ms measured (medium yard) to 5.3 ms (medium desk). Submit alone is 2.3-3.6 ms for 182-407 draws. Cone geometry is rebuilt every frame. HUD and GC are not measured. |
| Headroom for gameplay (director, more NPCs) | 4 | The 30% rule is applied to a GPU number, and there is no CPU budget split. stealth-view grows from 0.30 ms (yard) to 0.86-1.15 ms (desk, guards in view), so 10 NPCs in view would add about 3 ms. |
| Measurement trustworthiness | 3 | High: 15.8 ms (3d-perf.md) vs 10.66 ms (this capture). The set pass does not scale with pixels between medium and high. Hitches have no timestamps, so their cause cannot be attributed. |
| Load time and memory | unscored | Not captured at all: no load timing, JS heap, GPU memory or asset bytes (see section 6). |

## 2. Issues table (ranked by impact on the first 5 minutes)

| # | Issue | Severity | Evidence | Owner layer | Size | Concrete fix |
|---|---|---|---|---|---|---|
| 1 | **Freezes of 100-383 ms every few seconds while idle.** This is what "feel" loses first. The capture cannot attribute them: the probe logs no per-frame timestamps. | blocker | `perf-summary.json`: hitches_over_25ms 1-5 in 12/14 runs; frameMs_max 383.4 (high_yard), 266.6 (medium_look0_yard), 200 (5 runs). Motion: a1 57+53 ms at t=1133/1217, e7 56+49 ms, a2 44+40 ms, e_click_left 192 ms. | game iso | M | (a) Warm up every material variant at level load behind the briefing: `await renderer.compileAsync(scene, cam)` for the set, both character states, fade clones, cones, bands, icons, label and blueprint. (b) Set `renderer.debug.checkShaderErrors = false` outside dev, so a link does not force a sync status read. (c) Log `long-animation-frame` entries (LoAF, with script attribution) plus per-frame `programs/geometries/textures` and the JS heap, so every hitch has a named cause. |
| 2 | **Medium (the default) is a placebo that blurs.** dpr cap 1.25 renders 1800x1125, and the compositor stretches it 1.2x to the 2160x1350 output. It saves nothing measurable, and the art critic's "blurry outline" is this upscale. | blocker | medium_yard 10.71 vs high_yard 10.66 ms; medium_desk 10.41 vs high_desk 10.62; `dpr.renderer` 1.25, `buffer` [1800,1125]; `quality.ts` medium `dprCap: 1.25`. | game iso | S | Default to native (dpr = device, 2160x1350). Delete the 1.25 cap. Low = dpr 1.0 plus FXAA (−2.9 ms measured, honest). Only add a middle tier later if it uses cheaper **shading** (fewer lamps, no torch shadow), never a non-integer resample. |
| 3 | **No anti-aliasing at all on the set path.** The canvas is created with `antialias: false`, and with a set loaded the post chain (where the MSAA target lives) is bypassed. Every edge is raw pixel stairs, which is the "blocky" report. | blocker | `iso-renderer.ts:254` (`antialias: false`, comment says AA "comes from the multisampled scene target"); `:802` `if (this.post && !S) post.render(...) else gl.render(...)`; probe `post` 0 ms / 0 draws in every report. | game iso | M | Render the set into a single-sample RGBA8 target at native res, then one composite pass with FXAA, with tone mapping folded in (budget 0.9 ms incl. the resolve). SMAA only if FXAA is visibly too soft on the 1-2 px character rims (budget +1.0 ms). |
| 4 | **The set pass eats the budget: 9.4-9.9 ms of 10.4-10.7.** Every set fragment runs full forward PBR with an 8-lamp pool, the torch spot, the moon shadow and a 16-slot lamp-mask lookup. The night grade then **overwrites most of it** at `tonemapping_fragment`. Unseen-room fragments are fully lit and then `discard`ed. | major | `gpu.set.ms` 9.86 (medium_yard), 9.43 (medium_desk); look=0 saves 2.44 ms yard / 0.73 desk; `look.ts` SET_FRAG is injected at `#include <tonemapping_fragment>` with `discard` for unseen rooms; `light-mask.ts` MAX_MASKED 16; `set-scene.ts` fixed lamp pool. | game iso + forge | L | In order of cost to build: (a) move the blueprint `seen` test and `discard` to the top of `main()`, and branch dark fragments (`ngLit == 0`) around `lights_fragment_begin..end`. Dark cells are large and spatially coherent, so the branch is cheap. Estimate −2 to −3 ms. (b) Cut the per-fragment pool from 8 to 4 lamps, ranked by the focus room (masked lamps outside it contribute ~0). Estimate −1 ms. (c) Forge bakes static lamp light into the set (lightmap or vertex colour), and real-time lamps light only characters and movers. Estimate: set pass down to about 4 ms at native. |
| 5 | **The perf numbers are not measurements of cost.** The set pass reads 7.13 / 9.86 / 9.80 ms at 1.30 / 2.03 / 2.92 MP, which is impossible for a pass that 3d-perf.md calls fill-bound (dpr 0.5 → 2.4 ms) unless the GPU clock moved. High went from 15.8 (3d-perf.md) to 10.66 ms. | major | `perf-summary.json` set ms per tier; 3d-perf.md table (high 15.8 / set 14.7, look and mask "about 5 ms each at high"); now look=0 saves 2.44 and mask=0 saves 0.57 / −0.19; `look.ts` mtime 12:18 and `quality.ts` 12:22, both newer than the 3d-perf runs. | game iso (tooling) | S | Protocol for every perf capture: (1) pin the 780M clock (`power_dpm_force_performance_level` = `profile_standard`, owner runs as root), plus one `low` run for the battery case; (2) a second run with `--disable-gpu-vsync --disable-frame-rate-limit` for uncapped ms; (3) 3 repeats, report min/median/max; (4) no other agent's browser or tests on the GPU; (5) the same scripted route, not a teleport. |
| 6 | **Cones, rims and FX are rebuilt from new BufferGeometries every frame.** This means allocation churn (GC fuel, a prime hitch suspect) and CPU that scales with guards in view. | major | `stealth-view.ts:484-570` (`drawCones`: new BufferGeometry per fan, band and arc each frame, `clearCones` disposes); `iso-renderer.ts:1204-1225` (`updateFx` new Mesh/Geometry/Material per throw per frame); `render.geometries` flickers 257→260→258 in every desk run; `cpuMs.stealth-view` 0.30 yard vs 0.86 (medium) and 1.15 (high) desk. | game iso | M | One preallocated BufferGeometry per cone with max-size attributes. Rewrite in place with `setDrawRange` and `attr.needsUpdate`, and only when the polygon key (eye pose, meter band) changed. The same for bands and arcs. Pool the FX meshes. Target stealth-view ≤ 0.3 ms with 4 guards in view. |
| 7 | **Shaders compile and textures upload mid-play** when new things come into view (the first walk-in, fading props, new character variants). | major | Every yard run gains programs, geometries and textures between reports 9 and 10: medium 49→52 / 202→205 / 35→40, low 49→52, look0 45→47, mask0 54→57, outline0 46→49, shadows0 44→47. Desk runs gain textures at report 2 (51→54). Fade clones per instance: `iso-renderer.ts:1024`; character material clones: `anim-chars.ts:120`. | game iso | M | Covered by fix 1(a), plus: preload and `initTexture()` every forge asset at level load. Create the fade-variant materials up front, not on the first fade. Share character materials per role and state instead of cloning per instance. |
| 8 | **CPU submit is 2.3-3.6 ms**, much of it re-submitting the static moon-shadow casters every frame. 3d-perf skipped the shadow cache on a GPU-only argument (0.3 ms). The CPU saving is the real reason to build it. | major | `cpuMs.submit` 2.54 (medium_yard), 3.58 (medium_desk); `shadow:moon` 106-115 draws every frame; shadows=0 cuts submit to 2.28 / 2.67 ms (−0.26 / −0.91 ms) and draw calls 288→182 / 407→256. | game iso | M | Bake or cache the moon depth for static set geometry (`shadowMap.autoUpdate = false`, update on moon or camera-fit change), with characters and movers drawn into it each frame. Merge static set meshes by material in the forge sync. Target submit ≤ 1.8 ms at 400 draws. |
| 9 | **The budget model has no CPU split and no gameplay line.** "70% render / 30% gameplay" is quoted against a GPU timer. CPU and GPU run in parallel, so the rule protects neither. | major | DESIGN.md perf headroom entry (11.5 ms render); measured main-thread CPU 3.6-5.3 ms (sum of `cpuMs`) with HUD, DOM and GC unmeasured; `sim` 0.13-0.18 ms per frame avg at 20 Hz (≈0.45 ms on tick frames). | game sim + iso | S | Two budgets. **GPU** ≤ 9.5 ms target / 11.5 cap at native on a pinned clock. **Main thread** per frame: render CPU ≤ 4 ms, gameplay (sim, AI, director glue, UI) ≤ 5 ms, ≥ 6 ms slack for compositor and GC. The LLM director's snapshot building and JSON parsing go in a Worker; only the order list crosses to the main thread. |
| 10 | **Full-res 2D HUD canvas is cleared and redrawn every frame on top of WebGL.** It is outside the GPU timer, so its compositor cost (2 full-screen layers plus a 1.2x WebGL resample) is invisible to the probe. | minor | `iso-renderer.ts:733-734` (HUD canvas = CSS × device dpr = 2160x1350); `:1232` `clearRect` of the whole canvas per frame; the probe only wraps `renderBufferDirect`. | game iso | S | Redraw the HUD only on change (dirty flag), or clear dirty rects. Measure one run with `?skip` plus the HUD hidden to put a number on it. |
| 11 | **Per-frame program re-evaluation and texture churn in the stealth overlays.** | minor | `stealth-view.ts:610` sets `s.material.needsUpdate = true` for every stage icon every frame (program cache-key rebuild); `:773` creates a new 1024x64 CanvasTexture on every label text change (alloc plus upload). | game iso | S | Set `needsUpdate` only when the map really changes. Keep one label texture and redraw its canvas (`tex.needsUpdate = true`). |
| 12 | **Load time and memory are not measured.** Nobody knows how long Enter → first frame takes, how much the forge set weighs, or whether the heap grows over a mission. | major | No load, heap or GPU-memory field in any perf JSON or in INDEX.md; `render.textures` 28-54 and `geometries` 174-260 are the only resource counters. | game iso (tooling) | S | See section 6. |

One-line note: 3d-look.md's per-frame cone-shader recompile fix is visible on the 780M. `render.programs` holds at 57 across all 10 medium_desk reports, and that run had 0 hitches.

One-line note: the motion runs ran with a CDP screencast (JPEG q88 at 2160x1350, about 60 fps) on the same machine. Their 40-57 ms pairs may be partly harness load, which is why the next capture needs LoAF attribution.

## 3. Rulings on the five questions

| Question | Ruling |
|---|---|
| Frame budget per tier | low 7.81 / 9.23 ms, medium 10.71 / 10.41, high 10.66 / 10.62 (yard / desk). All are under the 11.5 cap **at the clock the GPU chose**, and p50 and p95 are pinned at vsync (16.7 / 16.8). |
| Is medium honest? | **No.** It saves 0.05 ms in the yard and **costs** 0.21 ms in the desk, both inside noise. It renders 69% of the pixels and then smears them 1.2x. Ship native as the default and low (dpr 1) as the only reduced tier until a real shading-cost tier exists. |
| Why high reads 10.7 here vs 15.8 in 3d-perf.md | Three causes. Ranked: **(1) GPU clock state.** The 780M's power governor picks clocks from load. Under vsync, a timer query reads busy time at that clock, not cost. Proof inside this capture: the set pass reads the same 9.8 ms at 2.03 and 2.92 MP. **(2) Code changed between runs.** `look.ts` (12:18) and `quality.ts` (12:22) are newer than 3d-perf's measurements; look=0 then saved 5 ms at high, now 2.4 ms at medium. **(3) Contention.** The 3d-perf runs shared the 780M with other agents' browsers and tests, and a timer query's elapsed time includes another context's time-sliced work. The ±1 ms stated in INDEX.md is far too optimistic: the real spread is ±5 ms until clocks are pinned. |
| Hitch causes (from CPU and resource fields) | **Shader compile and texture upload: proven present.** programs +2 to +3 and textures +3 to +5 inside the yard windows, plus 3 desk textures at report 2. **Per-frame allocation, so GC: strongly suspected.** geometries flicker 257-260 every desk run; cones, bands and FX are new objects each frame. **Not the cause:** forge-sync during play (no fetch fields to show it, but no asset count grows outside those events), route-ghost replays (budgeted per frame in `route-ghost.ts:168`; the Z-held run has one 26 ms frame), spot-fx (no allocation in its update). The worst 383 ms (high_yard) happened with programs, geometries and textures all flat (54/202/35 in every report), so it is **not** a compile. GC or a browser/GPU-process stall remains, and only LoAF plus a trace can name it. |
| Cost per pass and what is left | Night look 2.44 ms (yard) / 0.73 ms (desk). Mask 0.57 / ~0. Moon shadow 0.25-0.35. Overlays 0.34-0.36. Look plane 0.17-0.22. Hull and rim 0.00-0.01. Chars 0.02-0.06. **What is left to cut is the set's own lighting (≈7 ms of the 9.9)**, not the passes the toggles switch. |
| CPU per frame | medium yard: sim 0.15, scene 0.40, updaters (stealth-view 0.30, map-info 0.07, anim-chars 0.07), look 0.05, submit 2.54, total **3.58 ms**. medium desk: **5.31 ms** (stealth-view 0.86, submit 3.58). The probe's own per-draw wrapper inflates submit by an unknown share, so measure once with `?perf` off via `__isoStats.renderMs`. |
| Load time, memory | Missing (issue 12). |

## 4. Budget table (owner's 780M, native 2160x1350, after the art fixes)

The "now" column is medium at 1800x1125 (yard / desk). The target is for native res with AA and an outline, on a pinned clock.

| Pass | ms now | Target ms |
|---|---|---|
| set (incl. night-look and lamp-mask patches) | 9.86 / 9.43 | **6.0** (fixes 4a-4c; ~4.0 if lamps are baked) |
| night look share inside set (look=0 delta) | 2.44 / 0.73 | ≤ 0.8 (early-out, issue 4a) |
| lamp mask share inside set (mask=0 delta) | 0.57 / ~0 | ≤ 0.4 |
| shadow: moon | 0.25 / 0.34 | 0.35 (CPU saving via cache, issue 8) |
| shadow: torch | 0 / 0.07 | 0.10 |
| chars (skinned bodies) | 0.03 / 0.06 | 0.30 (room for 8+ NPCs on screen) |
| hull + rim (current outline) | 0.00 / 0.01 | 0 (replaced by the screen-space outline) |
| overlay (cones, bands, icons, route dots) | 0.36 / 0.34 | 0.50 |
| look plane (blueprint paper and lines) | 0.19 / 0.17 | 0.20 |
| scene target + composite and tone-map pass (new, needed for any post) | 0 | 0.40 |
| FXAA (new) | 0 | 0.50 (SMAA instead: 1.5) |
| screen-space outline, characters and interactables only (ID/stencil mask + one edge pass) | 0 | 0.60 (a full-scene normal+depth Sobel needs a normal pre-pass: 1.5-2.5, rejected) |
| HUD canvas and compositor (outside the timer) | unmeasured | ≤ 1.0 CPU+compositor, dirty-flag redraw |
| **GPU total** | **10.71 / 10.41** | **≤ 9.0 target, 11.5 hard cap** (2.5 ms margin for clock drops on battery and thermals) |
| Main-thread CPU, render side (scene, updaters, look, submit) | 3.43 / 5.13 | ≤ 4.0 at 10 NPCs in view |
| Main-thread CPU, gameplay (sim, AI, director glue) | 0.15 / 0.18 avg | ≤ 5.0 (the director's heavy work runs in a Worker) |

The AA and outline numbers are estimates scaled from published figures: SMAA T2x 1.3 ms at 1080p on a GTX 470 (SMAA paper), with FXAA a single pass. They must be replaced by a pinned-clock measurement in round 2. The verdict does not change: **native + FXAA + an outline fits only if the set pass loses about 4 ms first.**

## 5. Order of work (performance only)

| Step | Issues | Why first |
|---|---|---|
| 1 | 5, 12 (measurement protocol, LoAF, per-frame counters) | Every later number is noise without it. |
| 2 | 1, 7 (compileAsync warm-up, preload, no sync shader checks) | Hitches are what the owner feels. |
| 3 | 2, 3 (native default, FXAA composite) | It fixes the blur and blockiness reports. It needs step 4 in the same round, or the budget breaks. |
| 4 | 4a, 4b (early-out, 4-lamp pool) | The ms that pay for step 3. |
| 5 | 6, 8, 11 (allocation-free cones, shadow cache, overlay churn) | CPU headroom for NPCs and the director. |
| 6 | 4c (forge lamp bake) | The large win, forge work, after the slice is stable. |

## 6. What the next capture must record

| Item | How |
|---|---|
| Per-frame log: t, frame ms, `programs`, `geometries`, `textures`, `usedJSHeapSize` | Probe ring buffer dumped with the report; Chromium `--enable-precise-memory-info` |
| Hitch attribution | `PerformanceObserver({type: "long-animation-frame"})` entries with `scripts[]` (source, invoker, duration); one CDP trace (`v8.gc`, `devtools.timeline`, `gpu`) over a 10 s window with a hitch |
| Pinned-clock GPU numbers | `power_dpm_force_performance_level` = `profile_standard` (owner, root), plus a `low` run for battery; read the clock back during the run; 3 repeats, min/median/max; no other GPU clients |
| Uncapped cost | A second run with `--disable-gpu-vsync --disable-frame-rate-limit`: real ms per tier |
| Load time | Navigation → shell ready, Enter → first gameplay frame, set and forge fetch bytes and ms (Resource Timing), programs compiled before the first frame vs after |
| Memory | JS heap at load and every 10 s over a 3-minute scripted route (growth = leak); GPU memory estimate (textures × size, shadow maps, render targets) |
| Gameplay-scale load | One scripted 60 s route through yard → desk → vault with the cones of 4+ guards in view, plus one stress scene with 10 NPCs, reporting `cpuMs` per updater |
| Probe overhead | One run with `?perf` off, reading `__isoStats.renderMs` only, to size the probe's own inflation of `submit` |
| HUD cost | One run with the 2D HUD canvas hidden |

Sources: [three.js PR #19752: compileAsync / parallel compile](https://github.com/mrdoob/three.js/pull/19752); [MDN: KHR_parallel_shader_compile](https://developer.mozilla.org/docs/Web/API/KHR_parallel_shader_compile); [Khronos list: linkProgram can still stall in ANGLE](https://www.khronos.org/webgl/public-mailing-list/public_webgl/1904/msg00035.php); [SMAA paper (T2x 1.3 ms, 4x 2.6 ms at 1080p, GTX 470)](https://graphics.unizar.es/papers/SMAA-Enhanced-Subpixel-Morphological-Antialiasing.pdf); [Moebius-style post-processing: Sobel on depth+normal](https://blog.maximeheckel.com/posts/moebius-style-post-processing); [Surface-ID outlines](https://omar-shehata.medium.com/better-outline-rendering-using-surface-ids-with-webgl-e13cdab1fd94); [Chrome: Long Animation Frames API](https://developer.chrome.com/docs/web-platform/long-animation-frames); [kernel.org amdgpu power_dpm_force_performance_level](https://docs.kernel.org/6.10/gpu/amdgpu/thermal.html).
