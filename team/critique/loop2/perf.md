# Loop 2, round 2: Performance critic (3D iso, c1-l3, AMD 780M)

Evidence: `capture/perf/{low,native,native_look0,native_mask0,native_shadows0,native_outline0,native_uncapped}.json` (3 repeats each; yard, desk and walk windows of 10 s), `capture/perf/long60s.json` and `long60s-frames.csv`, `capture/INDEX.md`. Code read only to name causes: `game/apps/web/src/iso/{iso-renderer,post,set-post,quality,look,perf-probe}.ts`. A "window" is one 10 s frame log. All GPU ms are vsync-capped medians unless marked "uncapped".

**Overall performance: 5/10.** The default tier is now honest (native, 2160x1350, FXAA and outline in) and costs 2.6 / 3.5 ms GPU at full clock. But the game still drops frames: 33-233 ms freezes about once every 12 s across the capped runs. Nobody can name the cause yet, and fixB's "0 frames over 25 ms" claim does not reproduce. About 43% of GPU memory goes to a post chain that the set path never draws.

## 1. Score table

| Sub-area | Score | One-line reason |
|---|---|---|
| GPU cost vs budget | 7 | Native with FXAA and outline: 6.56 / 8.14 ms capped and 2.58 / 3.45 ms uncapped (`native*.json gpuTotalMs_median`), against an 11.5 cap, at 1.44x round 1's pixels. |
| Tier honesty | 7 | Low (1440x900) costs 3.40 / 4.22 ms, 48% less than native, and the set pass scales about 2x with 2.25x the pixels (2.55 to 5.03), so the tier is now really fill-bound. There are only two tiers, and low saves no CPU (submit 2.53 / 3.53). |
| Frame pacing / hitches | 4 | 46 frames over 25 ms across the 54 capped windows (540 s), worst 233.3 ms (`native walk max_all`, `look0 desk`, `mask0 walk`). Native: 8 in 90 s. long60s: 1 in 60 s (83.4 ms). The reference games show none. Round 1's worst was 383 ms, so the hitches are smaller but not gone. |
| CPU per frame | 5 | Sum of `cpu_rep0`: 3.55 ms yard, 4.67 ms desk (round 1: 3.58 / 5.31). At full clock the frame is **CPU-bound**: uncapped frames take 4.4-6.2 ms (`frameMs_mean_all`) while the GPU takes 2.5-3.5 ms. Submit is 2.64-3.75 ms for 338-411 draws. |
| Headroom for gameplay | 6 | The GPU has more than 50% spare at either clock. On the CPU, stealth-view goes 0.17 → 0.56 ms from 1 to 3 guards in view (about 0.2 ms per guard), and no 10-NPC stress run exists. |
| Measurement trust | 6 | 3 repeats agree within 0.01 ms (6.55-6.56). An uncapped run, LoAF entries and per-frame counters are in. Still missing: a pinned clock, a trace, and a probe-off run. `&perf` is on in every run, and the fixer's hitch claim did not survive a re-run. |
| Load time | 6 | 2,492 ms to briefing ready and 5-17 ms from Enter to the first frame. The main thread is blocked for 1,466 ms in one LoAF (983 ms of it blocking), including a 693 ms `view.ts` import. This is a dev server with unbundled modules, so the production load is unmeasured. |
| Memory | 5 | 243.5 MB GPU estimate, of which about 105 MB is a dead post chain. The JS heap holds at 93 MB from start to end over 60 s (no leak), but it churns 45 MB/s and peaks at 207 MB. |

One-line note: the score rises from 4 because of `gpuTotalMs` 10.71 → 6.56 at more pixels, AA and an outline in the default, `programs` flat in all 63 windows plus the 60 s run, and load and memory now measured. The hitches hold it at 5.

## 2. Issues table (ranked by impact on the first 5 minutes)

| # | Issue | Severity | Evidence | Owner layer | Size | Concrete fix |
|---|---|---|---|---|---|---|
| 1 | **Freezes of 33-233 ms still happen, idle and walking, in every tier and toggle.** They are not shader compiles or uploads. Of the 39 capped hitches of 50 ms or more, **14 have no LoAF entry at all**: the main thread was free and no frame was scheduled. **11 have a LoAF with no script of 40 ms or more**, so the time went to rendering or commit. **14 sit inside `demo.ts frame`** (53-243 ms of script) with `programs`, `geometries` and `textures` flat. That pattern fits a blocking GL call waiting on a stalled GPU process. | blocker | All 46 long frames are exact multiples of 16.67 ms (missed vsyncs). Native has 8 over 25 ms (yard 5/0/1, walk 0/0/2, worst 233.3). Low has 5 (183.3). Every toggle has them (look0 12, mask0 8, shadows0 8, outline0 5). Uncapped has only 4, max 72.8 ms. `long60s`: 1 in 60 s. fixB claimed 0. | game iso (tooling first) | M | Isolate before fixing, in this order. (a) 3 reps with no `&perf` and no WebGL wrappers, logging only rAF deltas and LoAF: if the hitches vanish, the probe is the cause. (b) A **headed** run on the owner's real display (DevTools Performance with the GPU track, or chrome://tracing with `gpu,viz,v8.gc,devtools.timeline`) to rule out headless synthetic BeginFrames. (c) One CDP trace over a window with a hitch. Code suspects to remove anyway: the per-frame texture re-uploads in `look.ts:316` (`visTex.needsUpdate`) and the `fieldTex` repacks, and full-size DynGeo uploads when the cone has not changed. Gate: 0 frames over 50 ms in 3 × 60 s windows, headed. |
| 2 | **The frame is CPU-bound at full clock, and the moon shadow re-submits about 155 static draws every frame.** Draws went up from round 1 (288 → 344 in the yard). | major | Uncapped: frame 4.41-6.22 ms vs GPU 2.54-3.52 ms. `submit` 2.64 / 3.30 capped, 2.75 / 3.75 uncapped. shadows=0 cuts draws 344 → 189 and 411 → 254, and submit by 0.31 / 0.84 ms. | game iso + forge | M | Cache the moon depth for the static set (`shadowMap.autoUpdate = false`, re-render on a moon or camera-fit change, draw the movers into it each frame). Merge static set meshes by material at forge-sync. Target: submit ≤ 1.8 ms at 400 draws, uncapped frame ≤ 4 ms. |
| 3 | **About 105 MB of GPU memory is a post chain the set path never draws.** `TIERS.native.post = "high"` makes `Post` build a 2x-multisampled RGBA16F target with a depth texture (`post.ts:229`). `iso-renderer.ts:870` bypasses it whenever a set is loaded. **MSAA is not on under FXAA**: `sceneRT` is `samples: 0` (`set-post.ts:155`), so this costs memory, not bandwidth or frame time. | major | `long60s.json gpu.renderbuffers` [46.7, 23.3]: 2160×1350×8 B×2 samples = 46.7 MB colour, ×4 B×2 = 23.3 MB depth. `topTextures` "2160x1350 fmt 0x881a" (RGBA16F) 23.3 MB resolve, plus one 2160x1350 depth 11.7 MB. 105 of 243.5 MB = 43%. | game iso | S | Build `Post` only for set-less levels, and dispose it when a set loads. Target: GPU memory ≤ 140 MB at native. |
| 4 | **Load blocks the main thread for 1.5 s, in one 700 ms task.** | minor | `longtasks_during_load`: 139, **696**, 248, 56, 307 and 88 ms. LoAF at t=17: 1,466 ms (blocking 983), `view.ts import.then` 693 ms, `demo.ts` eval 140 ms. First render frame (`demo.ts frame`): 307 ms. Briefing ready at 2,492 ms. glb: 16 files, 15.2 MB uncompressed. | game iso + forge | M | Measure the production build (`vite build` + preview); dev numbers (246 JS files, 18.6 MB) are not the shipped load. Yield between set cells in the view.ts build (`scheduler.yield()`) so no task tops 100 ms. Meshopt-compress the glb at forge-sync (gltfpack `-cc`). Show a live progress bar during load. |
| 5 | **The budget is stated in governor-dependent numbers.** The capped "GPU ms" are busy time at whatever clock the 780M picked under vsync. They are not cost, and they are not comparable between sessions. | major | Capped/uncapped ratio: 2.54x yard (6.56 / 2.58), 2.36x desk (8.14 / 3.45). The set pass is 5.03 capped vs 1.81 uncapped. | game iso (tooling) | S | Report three numbers on every gate: uncapped GPU ms, uncapped frame ms (CPU-bound), and capped ms against the 11.5 cap. Gate regressions on the uncapped pair. Get one pinned-clock run (`profile_standard`) from the owner. See §4. |
| 6 | **JS heap churns 45 MB/s (about 0.75 MB per frame).** Minor GCs run every ~0.6 s and free 25 MB each. The heap climbs to 207 MB before a major GC. No hitch lines up with a GC in this capture. | minor | `long60s-frames.csv`: 106 drops of about −25 MB; a major GC at 22,253 ms (206.2 → 85.6 MB) with frames of 16.6-16.8 ms around it; start/end 94 / 93 MB. The probe and the WebGL wrappers are part of the churn, by an unknown share. | game iso | S | Take one allocation-sampling profile with the probe off. Remove per-frame allocations (`new THREE.Vector3` at `iso-renderer.ts:862`, spread report objects, per-frame arrays). Target ≤ 5 MB/s. On a weaker CPU a 200 MB major GC will not be free. |
| 7 | **The look=0 toggle no longer measures the look; it raises the cost.** fixB's B5 early-out (`SET_EARLY` discard) and the dark-lamp gate (`gateLamps`) are injected only by the look patch (`look.ts:262`, which skips when `!enabled`). Turning the look off therefore removes the savings too. | minor | `native_look0`: set 5.03 → 5.57 (yard) and 6.33 → 6.78 (desk); total 6.56 → 6.76 and 8.14 → 8.34. The night grade's own cost is now unmeasurable. | game iso | S | Move the early-out and the lamp gate into a set patch of their own, independent of the look toggle. Then look=0 shows only the grade's cost (expected ≤ 0.8 ms). |
| 8 | **The desk set pass misses its target.** The desk adds 1.6 ms over the yard, from lit pixels with lamp-mask lookups. | minor | Set 6.33 desk vs ≤ 6.0 target (yard 5.03). mask=0 saves 0.44 / 0.55 vs a ≤ 0.4 target. Uncapped desk set is 2.48. | game iso + forge | M | Per-tile lamp list (each pixel loops only over the lamps that reach its tile), or the forge lamp bake (round 1 fix 4c). Not urgent at 2.48 ms uncapped. |
| 9 | **Shadow maps take 67 MB, with two 2048² pairs.** Only one moon pass is timed. Each map carries an RGBA8 colour beside its depth. | minor | `topTextures`: 2× "2048x2048 fmt 0x8058" (RGBA8) and 2× "fmt 0x81a6" (DEPTH24), 16.8 MB each. The `shadow:torch` pass is 0-0.08 ms, at a 512 map size in code. | game iso | S | Find the owner of the second 2048 pair: a stale map, a set key light, or the moon's own. Keep one. Check whether r187's PCF path needs the colour attachment. Try a 1024 moon map at native (low already uses 1024). |
| 10 | **Textures are still uploaded mid-play**: +3-6 in every 10 s window. | minor | `textures` 42 → 47 (yard), 59 → 62 (desk), 63 → 69 (walk). At every long frame the count is flat, so it is not the hitch cause here. | game iso | S | Create the HUD and FX canvases and their textures at warm-up, and pool them. |
| 11 | **The capture can't close issue 1**: no probe-off run, no trace, no headed run, no pinned clock, no HUD-hidden run, no 10-NPC stress run. | major | INDEX.md "Known gaps"; `&perf` is in every `query`; the INDEX says "No CDP trace was taken". | game iso (tooling) | S | See §6. |

One-line note: none of the brief's suspects is the hitch cause. MSAA under FXAA is not drawn on the set path (issue 3). Render-target resizes are gated on a viewport change (`iso-renderer.ts:786`), and the buffer reads 2160x1350 in every report. Neither readPixels nor `gl.finish()` runs while timer queries exist (`perf-probe.ts:168,200` only without the extension). A probe stall cannot be ruled out until issue 1(a) is run.

## 3. Fix-check table (round 1 perf issues, FIXLIST B items in scope, §6)

| Previous issue | Status | Evidence |
|---|---|---|
| perf 1 / **B4**: freezes of 100-383 ms; compileAsync warm-up; target 0 frames over 25 ms in a 10 s idle run | **partly** | Warm-up works: `programs` are flat in all 63 windows and in long60s (80 → 80), and `__isoWarm` takes 97 ms at 2,098 ms. **The target fails**: native yard 5/0/1 over 25 ms (183.3 ms) and walk 0/0/2 (233.3 ms). fixB's "0" does not reproduce. |
| perf 2 / **B1**: medium is a placebo; native by default | **fixed** | `buffer` [2160,1350] by default; low [1440,900] at 3.40 vs 6.56 ms. |
| perf 3 / **B2**: no AA on the set path; FXAA always on | **fixed** (perf side) | `post` 0.46 / 0.47 ms on set levels (budget 0.5). Image quality is the art critic's call. |
| **B3**: screen-space outline about 0.6 ms | **fixed** (cost) | mask + outline 0.08 / 0.12 ms; outline=0 saves 0.06 / 0.11 ms. |
| perf 4 / **B5**: set pass 9.4-9.9 ms; target ≤ 6 | **partly** | Yard 5.03 (met); **desk 6.33 (missed)**. The early-out now depends on the look toggle (issue 7). |
| perf 5: perf numbers are not measurements | **partly** | 3 repeats (spread 0.01 ms), an uncapped run, and low scales with pixels. No pinned clock, and the probe is on in every run. |
| perf 6: cones and FX rebuilt every frame | **partly** | `geometries` steady at 266 for the last 35 s of long60s (no per-frame flicker); stealth-view desk 0.56 ms (round 1: 0.86-1.15). The heap still churns 45 MB/s (issue 6). |
| perf 7: shader compiles and uploads mid-play | **partly** | Compiles are gone. Textures still grow 3-6 per window (issue 10). |
| perf 8: submit 2.3-3.6 ms; moon shadow cache | **failed** (not done) | Submit 2.64 / 3.30 ms; draws up to 344 / 411; shadows=0 still saves 155 / 157 draws. |
| perf 9: no CPU budget split | **not visible** | No CPU budget in the capture or the handoff. |
| perf 10: HUD canvas redrawn every frame | **not visible** | No HUD-hidden run. |
| perf 11: per-frame needsUpdate on icons; new label texture | **not visible** | `programs` are flat (consistent with the fix), but no run isolates it. |
| perf 12: load and memory not measured | **fixed** | `long60s.json` `load`, `snapshots_every_10s.gpu`, heap per frame. |
| §6 per-frame log with counters and heap | **fixed** | `long60s-frames.csv`; `frames.long[]` in every run. |
| §6 LoAF attribution | **fixed** | `loaf[]` with `scripts[]` in every window. |
| §6 CDP trace | **failed** | Not taken (INDEX). |
| §6 pinned clock | **failed** | Not done (needs root). |
| §6 uncapped run, 3 repeats | **fixed** | `native_uncapped.json`; `repeats` 3. |
| §6 3-minute memory route | **partly** | 60 s, not 3 min. No growth (94 → 93 MB). |
| §6 4+ cones in view; 10-NPC stress | **partly / failed** | 3 guards (the level's maximum, `guardsInView` 3); no stress scene. |
| §6 probe-off run; HUD-hidden run | **failed** | Not done (INDEX "Known gaps"). |

Counts (21 rows): fixed 7, partly 7, failed 4, not visible 3. The 4+ cones / 10-NPC row counts as partly.

## 4. Rulings on the six questions

| Question | Ruling |
|---|---|
| 1. Hitch cause | **Outside the JS logic, most likely a stalled GPU process or compositor that surfaces as a missed vsync. The exact cause is unproven.** Evidence: every long frame is an exact multiple of 16.67 ms. 14 of 39 hitches of 50 ms or more have no LoAF at all (the main thread was idle and no frame was scheduled). 11 more spent their time outside script. The 14 inside `demo.ts frame` have flat programs, geometries and textures, which fits a GL call blocked on a busy GPU process. They happen at low tier (4x fewer pixels) and with every pass switched off, so neither one pass's cost nor bandwidth is the cause. Uncapped runs have half as many, and shorter (4, max 72.8 ms), which points at the vsync and present path. **Ruled out:** MSAA (not drawn on set levels), render-target resizes (gated; buffer constant), readPixels/finish (absent with timer queries), GC (the 206 → 86 MB major GC at 22.3 s caused no long frame). **Still possible:** the probe's 12+ timer queries per frame, headless synthetic BeginFrames, desktop GPU contention on the owner's PC, radeonsi (LLVM) compiling a shader variant that `programs` cannot see, and amdgpu power-state changes. Issue 1(a)-(c) decides it. |
| 2. Honest budget statement | "At native 2160x1350 with FXAA and the outline, the 780M at full clock spends **2.6 ms (yard) / 3.5 ms (desk)** of GPU per frame. The frame is **CPU-bound at about 4.4-6.2 ms**, mostly draw submission. Under vsync the governor clocks the GPU down until it is busy 6.6 / 8.1 ms, which is still 30-43% under the 11.5 ms cap. Capped numbers are the governor's choice, not cost." Until a pinned-clock run exists, gate on uncapped GPU ≤ 4.5 ms and uncapped frame ≤ 6 ms (desk), plus capped ≤ 11.5 ms. |
| 3. Load | **Acceptable for now, but not measured where it matters.** 2.5 s to a briefing is well inside the reference games' loads, and Enter → play is 5-17 ms. The issues are the 1.47 s unresponsive stretch (`view.ts` 693 ms, first frame 307 ms) and a dev-server measurement. Fixes are in issue 4: production-build measurement, yielding set build, meshopt glb, a live progress bar. |
| 4. Memory (244 MB) | **Fine on a 780M in absolute terms; 43% of it is waste.** −105 MB from the dead post chain (issue 3) and up to −34 MB from the second shadow pair (issue 9) give about 105-140 MB. No JS leak over 60 s; the churn is issue 6. |
| 5. Why look=0 raises the cost | The B5 early-out discard and the dark-pixel lamp gate are injected by the look patch (`look.ts:262`, `SET_EARLY`, `gateLamps`), so look=0 removes the savings along with the grade. The set pass rises 0.54 / 0.45 ms. The night grade's own cost is smaller than the early-out's saving and cannot be read until the two are split (issue 7). |
| 6. What the next capture lacks | See §6. The decisive ones are a probe-off run, a headed run with a trace, and a pinned clock. |

## 5. Budget table (780M, native 2160x1350, FXAA + outline)

| Pass | Round 1 (medium 1800x1125, capped) yard / desk | Round 2 capped yard / desk | Round 2 uncapped yard / desk | Target |
|---|---|---|---|---|
| set (incl. look and mask patches) | 9.86 / 9.43 | 5.03 / 6.33 | 1.81 / 2.48 | capped ≤ 6.0; uncapped ≤ 2.2 |
| night look share (look=0 delta) | 2.44 / 0.73 | −0.20 / −0.20 (unmeasurable, issue 7) | n/a | ≤ 0.8 once split |
| lamp mask share (mask=0 delta) | 0.57 / ~0 | 0.44 / 0.55 | n/a | ≤ 0.4 |
| shadow: moon | 0.25 / 0.34 | 0.29 / 0.38 | 0.23 / 0.30 | 0.35 GPU; CPU via cache (issue 2) |
| shadow: torch | 0 / 0.07 | 0 / 0.08 | 0 / 0.04 | 0.10 |
| chars | 0.03 / 0.06 | 0.03 / 0.06 | 0.01 / 0.02 | 0.30 |
| overlay | 0.36 / 0.34 | 0.38 / 0.44 | 0.14 / 0.17 | 0.50 |
| look plane | 0.19 / 0.17 | 0.29 / 0.26 | 0.13 / 0.13 | 0.30 |
| mask + outline | 0 (hull) | 0.08 / 0.12 | 0.03 / 0.05 | 0.60 ✓ |
| post (FXAA) | 0 | 0.46 / 0.47 | 0.22 / 0.24 | 0.50 ✓ |
| **GPU total** | **10.71 / 10.41** | **6.56 / 8.14** | **2.58 / 3.45** | capped ≤ 9.0 (11.5 cap) ✓; uncapped ≤ 4.5 ✓ |
| Main-thread CPU, render side (scene, updaters, look, submit) | 3.43 / 5.13 | 3.40 / 4.50 | 3.27 / 4.69 | ≤ 4.0 at 10 NPCs (desk misses at 3) |
| of which submit | 2.54 / 3.58 | 2.64 / 3.30 | 2.75 / 3.75 | ≤ 1.8 (issue 2) |
| Main-thread CPU, gameplay (sim) | 0.15 / 0.18 | 0.15 / 0.17 | 0.04 / 0.05 | ≤ 5.0 (director in a Worker) |
| Frame interval | 16.7 (vsync) | 16.7 (p95 16.7-16.8) | 4.41-5.00 / 5.70-6.22 (p95 5.4-7.3) | uncapped ≤ 6 |
| Frames over 25 ms per 10 s (native) | 1-5 | 0-5 (8 in 90 s; max 233) | 0-2 (max 73) | **0 over 50 ms in 3 × 60 s, headed** |
| GPU memory | unmeasured | 243.5 MB | same | ≤ 140 MB (issues 3, 9) |
| JS heap churn / peak | unmeasured | 45 MB/s / 207 MB | n/a | ≤ 5 MB/s / ≤ 130 MB |
| Load: nav → briefing ready / longest task | unmeasured | 2,492 ms / 696-710 ms (dev) | n/a | prod ≤ 2,000 ms / no task > 100 ms |
| Enter → first gameplay frame | unmeasured | 5-17 ms | n/a | ≤ 100 ms ✓ |

One-line note: the render-side CPU is the sum of `cpu_rep0` without sim. The probe's per-draw wrapper inflates submit by an unknown share until the probe-off run exists.

## 6. What the next capture must record

| Item | How |
|---|---|
| **Probe-off hitch run** (decides issue 1) | 3 × 60 s idle plus walk with no `&perf` and no WebGL wrappers. Log only rAF deltas and LoAF; read `__isoStats.renderMs` for CPU. |
| **Headed run on the real display** | The owner's Chrome on the 780M, with DevTools Performance and the GPU track over 60 s, or chrome://tracing with `gpu,viz,v8.gc,devtools.timeline,disabled-by-default-devtools.timeline.frame`. It shows whether the hitches exist outside headless. |
| CDP trace over a hitch | Same categories, one 10 s capped window that contains a hitch of 100 ms or more. |
| Pinned clock | `power_dpm_force_performance_level` = `profile_standard` (owner, as root); read `pp_dpm_sclk` during the run; native and low, 3 repeats. |
| GPU contention log | Note the other GPU clients during the run (desktop compositor, browsers, video), or run from a bare TTY session. |
| HUD cost | One run with the 2D HUD canvas hidden. |
| Stress | 10 NPCs in view, `cpuMs` per updater, uncapped frame ms. |
| Production load | `vite build` + preview: nav → briefing, longest task, transfer bytes (glb, js), cold and warm cache. |
| Memory after fixes | GPU estimate after issue 3, a 3-minute route, an allocation-sampling profile with the probe off. |
