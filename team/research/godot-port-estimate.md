# Godot port estimate: 3D presentation layer only, TS sim kept

Date: 2026-12-18. Read-only research; nothing in game/, forge/, content/ or migration/ was changed. Godot is not installed on this machine (`which godot` is empty), so no engine-side claim here was measured.

## TL;DR

| Option | Effort to reach today's c1-l3 iso | Risk | Verdict |
|---|---|---|---|
| Stay on Three.js | 2 critic+fix rounds left (loop 3-4), then the c1-l3 map pass | Low: pipeline works on the real 780M | **Keep** |
| (a) Godot web export, TS sim in the page via JavaScriptBridge | 22-32 agent-days + 2-3 critic rounds to get back to today's scores (4/4/5/5) | Medium: Compatibility renderer only, no FXAA, bigger download, a new bridge | Only option that keeps the web hub; parity at best |
| (b) Godot desktop + Node sidecar over WebSocket/stdio | 28-40 agent-days + 3 critic rounds (the DOM HUD must be rebuilt in Godot) | Medium-high: two processes, packaging Node, no browser hub | No (kills the hub) |
| (c) Embedded JS in Godot (GodotJS) | Unknown; custom engine build first | High: no releases, "still under testing", web export undocumented, last commit 2026-06-13 | No |
| (d) Port the sim to GDScript/C# (contrast) | 50-80 agent-days, then re-prove ~1,900 tests and every soak | Very high; C# cannot export to web in Godot 4 | No |
| When would Godot pay off? | The later first/third-person rebuild in migration/ (desktop, Forward+) | n/a | Re-decide then |
| Smallest spike | 3 agent-days, after the c1-l3 map pass | Low | Only if the owner wants proof |

**Recommendation, blunt: don't port.** Under the "must run in a browser" rule, Godot's web renderer is WebGL2, the same ceiling Three.js already hits, so the port buys no picture or speed the player can see, costs about 4-6 weeks of agent work to stand still, and breaks the capture/critic pipeline that is the team's main quality lever. Answer to the owner's question: for this game, with this sim, this team (agents) and the browser hub, Godot would **not** have been easier; Unity even less (C#-only sim or a bridge, heavy editor, licence terms, poor agent ergonomics). Godot would have saved some animation and lighting work up front, and lost on the bridge, the web build and headless capture.

## 1. Inventory of the current render and feel layer

Measured from `game/apps/web/src` (lines, including comments).

| Area | Files | LOC | Godot gives it built in? |
|---|---|---|---|
| Scene core, loader, post, perf | iso-renderer, forge, set-scene, set-merge, merged-cut, dyn-geo, shadow-cache, quality, perf-probe, post, set-post | 3,767 | Partly: glTF import, lights, shadows, MSAA, camera, quality tiers. The forge-contract binding (entity ids to nodes, cut-aways, merged ranges) stays custom |
| Look (custom shaders) | look, light-mask, cone-look, ghost-look, blueprint, lamp-stubs, occlusion | 1,384 | No. Night grade from the sim light field, baked lamp mask, body light, blueprint unseen rooms, stub fade and the 4 occlusion rules are all custom shaders in any engine. Godot's shader language is nicer than Three's `onBeforeCompile` string patching, but it is a rewrite |
| Animation | anim-driver, anim-chars, anim-view | 847 | Mostly: AnimationTree blend spaces, state machine, root rate scaling, BoneMap retarget (forge already ships `kits/godot/*.bonemap.tres`). Gait-from-sim and turn-clip rules stay custom (small) |
| Stealth overlays | stealth-view, noise-ring, move-marker, marker-floor, route-ghost, spot-fx, vfx, crouch-safe, sim-rules | 1,988 | No. Cones, noise rings, route ghost, spotted slow-mo, crouch-safe hatch are game rules. Their maths already lives in TS (conePolygon, sightSegments, rayCounts, ReplayFork), so in option (a) Godot would only draw polygons TS hands it |
| Camera, input, picking, click-to-move | follow-camera, camera-clamp, pick, view, click-path, route-danger | 817 | Camera3D and ray picking yes. Danger-weighted A* (guards ×20, cones ×10, light) is custom; Godot's AStarGrid2D supports per-cell weights but the weights come from sim state each 0.5 s, so it is still our code. Keeping it in TS is simpler |
| Map info and labels | map-info, overlay-rules, dev-toggles | 456 | No |
| Host: sim loop, DOM HUD, shell, captions, barks, audio, input | demo.ts (+ facing-rule, bark-gate, controls-table, hud-place, clock-fx, etc.) | 4,116 + ~550 | No. In option (a) the DOM HUD can stay as HTML over the Godot canvas; in (b) it is a rebuild in Control nodes |

Total iso render layer about 9,260 LOC; with the host about 13,800. Web tests: 18 files, 1,858 LOC, mostly pure rule modules (camera-clamp, pick, overlay-rules, route-ghost, look maths) that survive in option (a).

**What Godot would give for free that we built:** animation blending/turning (~600 LOC, already working), shader warm-up is *not* free on web (see 3), MSAA yes but FXAA no on Compatibility, outlines no (custom either way), editor placement of little use because levels are generated from sim maps by the forge converter (a hand-edited .tscn would be a second source of truth).

## 2. Where sim and render meet

The seam is already clean in data terms: the renderer draws a `Frame` (`packages/render-api/src/index.ts:147`): `WorldView` (EntityView per entity: tile x/y, rot, state, light, sightBox, coverBox, drag), camera, alpha, time, overlays, caught, photo. `IsoSim` only exposes `level()` and `nameOf()`. Input goes back as `MovePayload` (rotated by the 45° yaw in `iso/view.ts`), click tiles from `unproject`, and facing degrees.

It is not clean in process terms: demo.ts calls `iso.toScreen()` dozens of times per frame to place DOM labels, prompt cards and edge cues; `route-ghost.ts` and `sim-rules.ts` take the live `World` to fork and test the sim; click-path reads occupancy. All of that must stay on the TS side, so the bridge has to carry a snapshot in and a projection table back each frame.

## 3. Bridge options

| | (a) Web export + JavaScriptBridge | (b) Desktop + Node sidecar | (c) GodotJS (embedded V8/QuickJS) | (d) Port sim |
|---|---|---|---|---|
| Determinism | Unchanged (same TS, same browser) | Unchanged (Node) | Unchanged in principle; engine differs from Node/Chromium | Must be re-proven; GDScript floats are 64-bit, sim is integer so feasible but long |
| Tick sync | Godot pulls a snapshot per frame from JS; sim stays on the 20 Hz FixedStepper in JS | Sidecar pushes 20 Hz snapshots; Godot interpolates | In-process | Native |
| Latency | Same thread, synchronous callbacks; cost is marshalling | Localhost socket, sub-ms, plus one frame of buffering | Lowest | Lowest |
| Web export | Yes (the point) | No | Not documented (README lists "host Browser JS" as an engine, no web export guide) | GDScript yes, C# no |
| Debugging | Two worlds: Chrome devtools for TS, Godot remote debugger does not attach to a web build easily | Two processes, two debuggers | V8 inspector supported per README | One |
| HUD | DOM stays over the canvas | Rebuild in Godot UI | Rebuild | Rebuild |

Facts for (a), verified on the Godot docs page: JavaScriptBridge converts only numbers, bools and strings; `ArrayBuffer`/TypedArray come back as PackedByteArray; everything else is a JavaScriptObject proxy; callbacks must take exactly one Array argument and need a kept reference. So the practical bridge is: TS packs the Frame into a Float32Array or a JSON string (a few KB for ~50 entities) plus the light field as bytes; Godot decodes once per frame and returns a packed table of screen positions for the DOM. Cost of that marshalling on the 780M is unmeasured; it is the first thing the spike must measure.

Facts for (c), verified on GitHub: 782 stars, no releases, "essentially usable but still under testing", worker threads experimental, latest commit 2026-06-13 (six months quiet). Requires a custom engine/editor build; no evidence of a working web export. Not a base for a game.

## 4. Godot web export realities (verified on docs.godotengine.org, stable = 4.8; 4.6 released 2026-01-26)

- **Compatibility renderer only** (WebGL 2.0). Forward+ and Mobile do not run on the web.
- Compatibility lacks: SDFGI/VoxelGI/SSIL, volumetric fog, SSR, contact shadows, PCSS, **FXAA, TAA, SMAA**, compute shaders, subsurface scattering, light projectors, debanding. It has glow, SSAO, fog, tonemapping, screen/depth textures, MSAA 3D (no alpha-to-coverage). Default 8 omni/spot lights per mesh (raisable); shadowed lights use multi-pass blending. RGBA8 LDR colour, 24-bit depth without reverse Z.
- That is roughly Three.js's own WebGL2 feature set. Our look does not use any of the missing features except FXAA (fixer B: always-on FXAA, 0.46 ms), which would become a custom post shader or MSAA.
- **Shader stutter:** ubershaders and pipeline precompilation are Forward+/Mobile only; on Compatibility the docs say to pre-display materials in the frustum while loading. Same job as today's 75-shader warm-up.
- **Threads:** since 4.3 the single-threaded export is the default and needs no COOP/COEP headers (good for the hub page). Threaded export needs `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`. No-threads audio uses sample playback, described in 4.3 as experimental, with no bus effects.
- **C# cannot export to web** in Godot 4. GDScript only on web (or GDExtension compiled for wasm).
- **Size:** engine wasm about 40 MB raw, about 5 MB Brotli (4.3 figure, godotengine.org). Plus the .pck (forge/out is 58 MB raw today; imported .scn/.res often larger). Three.js today ships about 0.7 MB of library.
- **iGPU perf:** no source gives Godot web numbers on a 780M. Expectation (reasoned, not measured): similar GPU cost to Three.js for the same shaders, since both end in ANGLE/WebGL2; Godot's Compatibility renderer has a higher per-light scaling cost per the docs. Today's Three.js frame is already well under budget (uncapped GPU yard 2.39 ms, desk 3.42 ms vs the 11.5 ms rule), so there is no perf problem to solve.
- **Desktop vs web:** desktop Godot gets Forward+ on Vulkan (better lights, GI, fog), but the owner shares builds through the browser hub. Desktop only makes sense for the later first/third-person rebuild.

## 5. Agent and test pipeline in Godot

- `--headless` switches the rendering server to a dummy: no images (Godot Q&A, community-confirmed; not on the official page). Screenshots and video need a real window: Xvfb works but renders on Mesa llvmpipe, not the 780M, so GPU timings from it are worthless; real numbers need a real desktop session.
- **Movie Maker** (`--write-movie out.avi --fixed-fps 30 --quit-after N`, verified on docs) gives perfectly paced, non-real-time video. Good for critic motion review; useless for frame timing (the docs: "not designed for capturing real-time footage").
- **In option (a) none of this matters:** a Godot web build runs in the same headless Chromium setup the perf team already uses with the real 780M (`--headless=new --use-angle=gl --ignore-gpu-blocklist`). The capture pipeline survives; GPU timer queries from inside Godot would need a new probe (perf-probe.ts is Three-specific).
- **Agent ergonomics:** .tscn/.tres are text and diffable; GDScript is small and agents write it acceptably, but much less training data and tooling than TS (no type-checker run like `tsc`, weaker test runners: GUT/gdUnit4). C# has better typing but no web export. Several Godot MCP servers exist (godot-mcp-runtime, Beckett, godot-ai) for run/screenshot/scene-tree; self-reported, untested here.
- Unit tests for render rules: today vitest in the same repo; in (a) the rule modules stay TS, so tests stay.

## 6. glTF import of forge outputs

Checked against real files: `player.basic.glb` (46 nodes, 1 skin, sockets as node extras), `scenes/c1-l2-full.glb` (1,942 nodes, 369 meshes, `KHR_lights_punctual`, scene extras with lighting, rooms, units).

| Carries over natively | Needs the import script |
|---|---|
| Meshes, materials (PBR, emissiveFactor), skins, animations, KHR_lights_punctual, node hierarchy, node/material extras as `get_meta("extras")` (Godot 4.4+, confirmed by a forum thread on 4.4 stable; PR not located) | Vertex colour as albedo (forge bakes colour into COLOR_0) |
| Separate clip library (`anim/humanoid-v2.glb`) as an AnimationLibrary | Retarget via the forge BoneMap .tres (exists, untested) |
| | `castShadow`, `shadow`, `cutFor`/`cutBand`/`cutRooms` (cut-aways), `lightMask`, `fadeOverCharacters`, `merged.instances` index ranges for lamp-stub fade (needs a vertex attribute or per-range material trick; Godot has no draw-range fade), `entityId` binding, `bounds` → custom_aabb |
| | Scene ambient/environment and light units (cd/lx to Godot energy unless physical light units are on) |
| | No `EXT_mesh_gpu_instancing` in use; Godot's MultiMesh would be a re-pack, not an import |

`forge/kits/godot/forge_import.gd` already covers vertex colour, shadows, cut groups and character AABBs (hand-written, never run). Remaining script work: about 1-2 agent-days.

## 7. Estimate for option (a)

| Phase | Agent-days | Notes |
|---|---|---|
| Spike (below) | 3 | Proves or kills the bridge |
| Import script + set binding (entity ids, cut-aways, lamp stubs, light units) | 3-4 | Extends forge_import.gd |
| Characters: AnimationTree, gait from sim, turn clips, rate matching | 3-4 | Replaces anim-driver (578 LOC) |
| Look shaders: night grade from light field, lamp mask, body light, blueprint unseen rooms, stub fade, occlusion rules | 5-7 | Rewrite of 1,384 LOC of shader patches; each was tuned over 4 critic rounds |
| Stealth overlays: cones, noise rings, move marker, route path and ghost, spot FX, VFX | 3-4 | Geometry from TS, drawing in Godot |
| Camera, picking, input rotation, projection table back to the DOM HUD | 2-3 | |
| FXAA substitute, quality tiers, warm-up, perf probe, capture scripts | 2-3 | |
| Integration and regressions | 2-4 | |
| **Total to parity** | **22-32** | then **2-3 critic+fix rounds** to win back today's scores |

Throw away: ~9,300 LOC of iso code, the Three-specific perf probe, four rounds of shader tuning (the numbers survive in migration/ and DESIGN.md; the code does not). Keep: the whole sim, all ~1,900 package tests, the DOM HUD and shell, demo.ts's game logic (with a thinner render seam), the forge, migration/, the capture pipeline.

**Staying on Three.js:** loop 2 left open the desk set pass (6.43 ms, per-tile lamp list), the DIM ring at pool edges, the blueprint "remembered plan" revision (round 3 top item), quieter captions, the 75° tap/turn rule, the grab wind-up call, then the c1-l3 map pass. That is about 2 critic+fix rounds plus the map pass: roughly 5-8 agent-days. The port costs 3-5x that just to arrive where the Three.js build will already be.

**Risks of porting:** the bridge's per-frame marshalling cost (unmeasured), no FXAA on Compatibility (blur was the owner's top complaint once already), download grows by ~5 MB Brotli plus a bigger pck, single-threaded web audio is still young, GDScript agent output quality, two debuggers, and the risk that critics reopen solved items (outline, blur, stub fade) because the shaders are new.

## 8. Recommendation

**Don't port.** Not now, and not after the c1-l3 map pass either, unless the target changes. Godot is worth re-deciding only when the game moves to the first/third-person rebuild that migration/ is written for, and only if a desktop build becomes acceptable (Forward+, Vulkan). At that point option (b) or (d) is the real question, not (a).

**If the owner still wants proof, the smallest spike (after the map pass, 3 agent-days, one agent, while no other agent uses the GPU):**
c1-l3 set in a Godot 4.6+ single-threaded web export, loaded with `forge_import.gd`; player and one guard (Lowell) driven by TS sim snapshots through JavaScriptBridge; click-to-move with the route computed by the existing TS click-path; one lamp with the sim light-field night grade; DOM HUD label for the guard positioned from Godot's projection.

Pass bar (all must hold, measured with the existing headless Chromium 780M setup at native 2160x1350):
1. GPU frame within 120% of Three.js on the same view (yard ≤ 2.9 ms, desk ≤ 4.1 ms uncapped).
2. Bridge (snapshot in, projection table out) ≤ 1.0 ms CPU per frame at 60 fps.
3. 0 frames over 25 ms in 60 s after load.
4. Click-to-first-step latency no worse than Three.js by more than one frame.
5. Load ≤ current + 8 MB Brotli; cold start ≤ 3 s on localhost.
6. Edges as clean as today without FXAA (MSAA 4x), judged on the same capture by the art critic.
7. Same capture scripts work with only a URL change.

Fail any one: kill the port and close the question.

## Sources (verified on the primary source unless marked)

- Godot docs, Exporting for the Web (stable 4.8): Compatibility only, no-threads default since 4.3, COOP/COEP for threads, C# not exportable to web. https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html
- Godot docs, Overview of renderers: Compatibility feature gaps, 8 lights per mesh, no FXAA/TAA/SMAA. https://docs.godotengine.org/en/stable/tutorials/rendering/renderers.html
- Godot docs, JavaScriptBridge: type conversions, callbacks. https://docs.godotengine.org/en/stable/tutorials/platform/web/javascript_bridge.html
- Godot docs, Creating movies: `--write-movie`, `--fixed-fps`, `--quit-after`, non-real-time. https://docs.godotengine.org/en/stable/tutorials/animation/creating_movies.html
- Godot docs, Reducing stutter from shader compilations: ubershaders Forward+/Mobile only; Compatibility must pre-display materials (seen via search snippet of the 4.8 page). https://docs.godotengine.org/en/stable/tutorials/performance/pipeline_compilations.html
- Godot blog, Web export in 4.3: single-threaded builds, sample audio experimental, wasm ~40 MB / ~5 MB Brotli. https://godotengine.org/article/progress-report-web-export-in-4-3/
- Godot 4.6 release 2026-01-26 (search result, godotengine.org/releases/4.6). https://godotengine.org/releases/4.6/
- GodotJS README and commits API: status, engines, last commit 2026-06-13. https://github.com/godotjs/GodotJS
- Not primary: `--headless` uses the dummy renderer, no images (Godot Q&A). https://ask.godotengine.org/150510/godot-headless-not-same-godot-window-cant-render-the-backend
- Not primary: glTF extras as `get_meta("extras")` on 4.4 stable (forum). https://forum.godotengine.org/t/gltf-import-how-does-one-get-metadata-extras/105711
- Not primary: Godot MCP servers (self-reported READMEs): https://github.com/Erodenn/godot-mcp-runtime, https://forum.godotengine.org/t/beckett-zero-sidecar-mcp-server-for-godot-4-2-the-ai-sees-and-optionally-playtests-your-game/141177
- Local: DESIGN.md (3D entries 2026-12-17/18), team/critique/loop2/FIXLIST.md, migration/2d-to-3d.md, migration/open-questions-3d.md, forge/DECISIONS.md, forge/kits/godot/forge_import.gd, packages/render-api/src/index.ts.
