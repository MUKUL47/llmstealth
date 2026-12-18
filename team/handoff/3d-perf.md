# 3D perf: GPU timing probe, render-scale cap (2026-12-18)

## Owner guide (read this first)

1. Run the dev server as usual and open:
   `http://127.0.0.1:8830/demo.html?view=iso&level=c1-l3&perf`
2. Start the level and play about 10 seconds. A dark box at the top right shows:
   - GPU ms for each pass;
   - CPU ms for the sim, the scene update, each updater module, and the render submit;
   - the frame time and the backing-store size (`buf`).
3. Open the console (F12), run `copy(JSON.stringify(__isoPerf.report()))`, and paste the result back.
4. Then open the same URL with each of these added, and paste the report from each:
   - `&gfx=high`, `&gfx=medium`, `&gfx=low` (graphics tier: render scale);
   - `&look=0`, `&mask=0`, `&shadows=0`, `&outline=0` (the look agent's per-pass switches);
   - `&skip=overlay`, `&skip=look`, `&skip=hull,rim`, `&skip=shadow` (the probe drops every draw of that pass);
   - `&dpr=1` (forces the render scale).
5. Shift+F3 in game cycles low, medium and high. The choice is saved.

Read `gpuTotalMs` against the 11.5 ms render budget. `frameMs` is capped by vsync at 16.7.

## Real GPU in headless Chromium (for critics)

This machine has two GPUs. ANGLE on OpenGL picks the **780M** (the owner's GPU), and Vulkan picks the RX 6700 XT.

| Flags (Playwright `chromium.launch`) | WebGL renderer | Timer queries |
|---|---|---|
| `args: ["--headless=new", "--use-angle=gl", "--ignore-gpu-blocklist"], ignoreDefaultArgs: ["--headless"]` | **AMD Radeon 780M (radeonsi phoenix), OpenGL 4.6** | yes |
| same with `--use-angle=gl-egl` | 780M, OpenGL ES 3.2 | yes |
| `--headless=new --use-angle=vulkan --enable-features=Vulkan --ignore-gpu-blocklist` | RX 6700 XT (RADV), the wrong GPU for owner numbers | yes |
| `--headless=new --use-gl=egl` | SwiftShader | no |

- **Use the first row for critics.** Real fps and smooth motion come out of it: 59-60 fps at 1600x900 dpr 1.
- The executable is `/home/mukul/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome`. `ignoreDefaultArgs: ["--headless"]` is needed so Playwright's old-headless flag does not override `--headless=new`.
- The probe script is at `scratchpad/perf/run.mjs`. It takes the mode (`gpu`), extra URL params, width, height, device scale and a screenshot path.

## Measured on the 780M (headless, c1-l3 yard, start of level)

At 1440x900 CSS, device scale 1.5 (like a HiDPI laptop):

| URL | Backing store | GPU ms | set pass | fps |
|---|---|---|---|---|
| `gfx=high` (old default) | 2160x1350 | **15.8** | 14.7 | 46 |
| `gfx=medium` (**new default**) | 1800x1125 | **11.5** | 10.7 | 59 |
| `gfx=low` | 1440x900 | 7.7 | 7.0 | 60 |
| `gfx=high&look=0` | 2160x1350 | 10.8 | 10.1 | 60 |
| `gfx=high&mask=0` | 2160x1350 | 10.8 | 10.0 | 60 |

The rest is small in every run:
- moon shadow 0.25-0.3 ms (106 draws);
- overlays 0.3-0.5 ms;
- look/hatch plane 0.15-0.3 ms;
- characters and hull under 0.1 ms;
- CPU: sim 0.2 ms, scene update 0.4-0.6 ms, stealth-view 0.3-0.5 ms, submit 3-5 ms.

**What costs:** the set's own fragment shading. It is fill-bound: dpr 0.5 drops it to 2.4 ms. Two shader patches add to it:
- the night look's patch (`look.ts` on set materials): about 5 ms at high;
- the lamp mask: about 5 ms at high.

Those two patches are the next targets, and they belong to the look owner. Shadows, draws, overlays and outlines are not the problem. That is why the moon shadow cache was **not** built: it would save at most 0.3 ms.

Caveats:
- An iGPU clocks down when it idles under vsync, so light-load runs read a little high.
- Without timer queries (`timer` in the report says `finish-fenced`), the numbers are shares only.

## What changed

- `game/apps/web/src/iso/perf-probe.ts` (new). With `?perf` (dev, or a build with `?isostats`):
  - wraps `renderer.renderBufferDirect` and `shadowMap.render`, so every draw is billed to a pass: `shadow:moon|torch|lamp`, `set`, `chars`, `hull`, `rim`, `overlay`, `look`, `post`, `other`;
  - times passes with `EXT_disjoint_timer_query_webgl2`, or a `gl.finish` fence when that is missing;
  - `?skip=` drops passes;
  - adds the overlay and `window.__isoPerf.report()`;
  - `perfCpu(name, ms)` is a no-op without `?perf`.
- `game/apps/web/src/iso/quality.ts` (new): graphics tiers.
  - low: dpr cap 1, low post;
  - medium (default): dpr cap 1.25;
  - high: dpr cap 2, the old look;
  - `?gfx=`, the old `?isoq=`, then the saved choice; `?dpr=` override.
- `iso-renderer.ts` (small hooks):
  - pixel ratio from `renderPixelRatio`;
  - `setTier` / `graphicsTier`; `cycleQuality` now cycles three tiers (Shift+F3, saved in the old localStorage key);
  - the probe is created in `mount`; set root, cones, fx and look group are tagged;
  - CPU laps for the scene update, each updater (labelled by module) and the look; probe begin/end around the render.
- `demo.ts`: one `perfCpu("sim", ...)` around the sim step loop.
- `test/iso-quality.test.ts`: tier mapping and draw billing, 5 tests pass. The web typecheck is clean.

## Not done (time box, owner change of plan)

- No shell Settings entry for the tier yet. It needs `DisplaySettings.graphics` in `packages/shell/src/save.ts` and a `choice` in `screens/settings.ts` Display tab, wired in `demo.ts applySettings` to `iso.r.setTier`. For now it is Shift+F3 or `?gfx=`.
- Moon shadow caching (static depth cached, dynamic casters on top): skipped. The measurement says 0.3 ms.
- Moon shadow size per tier: `TIERS.moonShadow` is defined but not applied; `ForgeSet` sets 2048 itself.
- Cheaper look or mask patches on medium and low: these are the real wins (about 5 ms each at high). The look agent owns them.
- SwiftShader relative runs were dropped, because the real-GPU path made them pointless.
