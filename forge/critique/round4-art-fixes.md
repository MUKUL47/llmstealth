# asset-forge round 4 art, visual and scene-look fixes

Fix log for `critique/round4-art.md` (A4, AI4) and `critique/round4-visual.md` (V4, VI4). Owner defaults: walls down, caps tinted, both cone and beam kept, browser (Three.js) is the game's renderer, so `viewer/scene-player.js` is the reference look. Characters, rigs, clips, patrol timing and the exporter's motion code belong to the other fixers.

Evidence is in `critique/shots-art4-fixes/`: `before-*` and `after-*` shots, plus `_stats-<scene>.json`. The harness is the critic's (`critique/shots-art4/_harness.html`), copied to `_jobs/harness.html` with three additions: `bench` (frame cost), cut-mode and hull toggles, and the bloom hook. Previews are `previews/_r4_before_*.png` and `previews/_r4_after_*.png`; `_sheet.png` is refreshed.

## Numbers (1920×1080, SwiftShader, the scene's default focus)

| measure | records-vault-full before → after | c1-l2-full before → after |
|---|---|---|
| room floor visible, mean of rooms (0.3 m grid) | **0.33 → 0.73** | **0.20 → 0.63** |
| worst room | 0.00 → 0.54 (passage) | 0.00 → 0.35 (ops_2) |
| player Michelson, game camera | **-0.20 → +0.21** | **-0.14 → +0.27** |
| guards Michelson, game and overview | -0.22 to +0.53 → +0.18 to +0.54 | -0.15 to 0.00 → +0.15 to +0.40 |
| civilian Michelson | -0.68 → +0.01 (reads by its lavender outline) | n/a |
| frame spread p10-p90 | 0.49 → 0.35 | 0.60 → 0.49 |
| frame covered (not background) | 0.53 → 0.84 | 0.55 → 0.79 |
| draw calls, game view (Three `info.render.calls`) | 685 → 549 | 916 → 671 |
| paired frame cost, same session: round-3 look → round-4 look | 612-757 → 535-574 ms | 1295-1310 → 1069-1112 ms |
| with bloom on | +100-150 ms | +430 ms |

- **Frame cost.** The load average was 15-21 during the runs (other agents), so absolute SwiftShader times swing two to three times from run to run. Only the paired rows compare like with like: one session, alternating. Walls down is cheaper than focus-only, because the hidden `_low` parts draw nothing. The outline hulls add 5 skinned draws.
- **SwiftShader frame rate.** About 1.7-1.9 fps (records-vault-full) and 0.9 fps (c1-l2-full) at full HD. That is software rasterising: the cost is fill times the 17-26 point lights every lit fragment shades. The tech fixer's 8-lights-per-view rule is the lever.
- **Frame spread.** It fell because the ground apron now fills the iso corners with one dark tone, and dark pixels count in the quantiles. The play space itself keeps its range (close-up spread 0.64 → 0.66).

## Status

**Fixed (13):**

1. **A4-1, AI4-1, VI4-3: walls down.**
   - **Data.** Every cut spec gains `cut.low: 0.9`. The build splits each cut node again at 0.9 into `<node>_low` (manifest `cut.low.nodes`, schemas updated). The scene exporter tags those nodes and merged buckets `extras.forge.cutBand: "low"` and writes `cutPolicy` in the scene extras.
   - **Player.** In `walls-down` (the default), `scene-player.js` hides every `low` node level-wide and the focus room's whole cut. `setCutMode('walls-up')` brings back focus-only. The viewer has a "Walls down" checkbox.
   - **Result.** Camera-side walls and tall props stand at 0.9 m on every room, and back walls stay full height. Guards in other rooms show body, torch and cone (overview shots). The coping is now one step darker than the face (`wall.cap #2f312c`).
2. **A4-2, AI4-2: tinted caps.** The default cap is `"own"`: each cap face takes its cut solid's slot, shaded 0.78. Walls keep `wall.cap`, the coping tone. The lift, racks, hide cabinets and vault door now cut to their own darker colour, not to black.
3. **V4-3, VI4-5, A4-6, AI4-4: x-ray as an outline, plus visible outlines.**
   - **X-ray.** Hidden parts draw as a role-colour fresnel rim with a 1-in-4 dither: opaque with discard, so it never covers the body's own far side.
   - **Visible bodies.** Each one gets a 5 cm inverted-hull outline in its role colour, and a 0.6 self-lit share of its own colour. That moves them one value step above the night floor.
   - **Where.** Both live in `roleMaterial()` (MeshNormalMaterial plus `onBeforeCompile`, so skinning is kept).
4. **V4-2, VI4-1: baked AO** (`engine/scene-ao.mjs`, called from the merged-statics step).
   - **Why scene build.** I chose scene build over per-prop generation because the AO that matters is between objects: a desk on the floor, a cabinet against a wall. A prop on its own cannot know those. Per-prop contact shading already exists in `bakeShade`.
   - **Method.** A 0.1 m voxel grid, then 12 cosine-weighted hemisphere rays per vertex, radius 0.6 m, strength 0.65, floor 0.45. It is multiplied into `COLOR_0`, so it works in any engine. Mean AO is 0.69. It adds under a second per level build.
5. **VI4-1: bloom** (`viewer/scene-post.js`: HDR target, bright pass, quarter-size blur, tone-mapping composite). Settings are in `lights/night.json` `post.bloom` (schema updated). It is **off by default**: it costs 100-430 ms on SwiftShader, far over the 1 ms rule. The viewer has a "Bloom" checkbox.
6. **A4-4, A3-6: lamps off walls.** A lamp on a tile with a wall side moves half a tile away from it, so its pool is at least 1 m from the wall. One-tile corridors are left alone. This lives in `map-to-scene` and is logged in the report as `adjusted`.
7. **A4-3: exit glow.** It sits on the free floor tile at the foot of a tall exit (the stair, the van), never under the mesh, with a 3 cd pool light (`mapping.exits.light`). The c1-l2 main exit now shows its chevrons and pool (`after-l2-exit-main-zoom`).
8. **V4-7, VI4-9: `close_objective` camera.** It is aimed at the objective from the diagonal whose first wall is farthest, at 6.5 m high and 3 m back. records-vault-full now frames the ledger and its ring (`after-rv-close-objective`).
9. **V4-5, VI4-4: ground apron and camera fit.**
   - **Apron.** New asset `ground.apron`: one asphalt slab at y -0.03, scaled to the map plus 3 m, with palette slot `ground.apron`.
   - **Camera.** The game camera is clamped to the map's screen bounds plus 1 m, as the game will clamp it. Frame coverage went from 0.53-0.55 to 0.79-0.84. It also fills the A4-9 void blocks with ground, not black.
10. **V4-6: server room.**
    - **Light.** The server light is desaturated (`#8ea2c2`) and set to 0.6× (`lamps.intensityByColor`).
    - **Racks.** Rack body `metal.dark #3a3d43` and top `metal.edge #979ca4`: dark neutral metal, not royal blue.
11. **V4-10, VI4-7: warm palette pass, within the readability lints.**
    - **Woods and card.** Warmer woods, door and card, each at saturation 0.44-0.45.
    - **Accents.** Teal, sky-blue and red accents, plus cream plastic and greener foliage.
    - **Limits.** One saturated accent per object still holds. Signals, role and state slots are unchanged. Night targets pass.
12. **A4-7, AI4-5: angled and arc walls.**
    - **Mechanism.** Scene placements accept `scale` (schema, bounds, occluders and cut use the scaled bounds). `map-to-scene` maps map `segments` and `arcs` (sixteenths of a tile, the game's own arc formula) to `wall.straight` or `wall.glass` stretched along X. Arc chords overlap 6%.
    - **c1-l2.** 1 diagonal glass and 12 arc chords; c1-l2 now converts with **0 unmapped**.
13. **A3-12: archivist.** He now stands at the cage desk's east end facing its monitor, on the camera side, so the game camera sees him whole (`scenes/records-vault-night.json`).

**Also done:**
- **A4-5.** The cone is a committed fill: opacity 0.14 → 0.24.
- **Test.** New `validate/cut-look.test.mjs` checks walls down, no background caps, a darker coping and the c1-l2 angled walls.

**Not done or half:**
- **Civilian contrast.** Polarity is now neutral (M about 0), not positive. The outline carries the read.
- **A4-8.** X-ray is not yet restricted to occluders of 1.2 m or more. With walls at 0.9 m it fires far less.
- **A4-10.** The van windscreen glare is unchanged.
- **A4-11 and VI4-6.** Dressing variety is not touched.
- **A1-18.** No deletes were allowed.
- **Wall pieces.** These are stretched straight pieces, not dedicated `wall.angle` or `wall.arc` meshes. Trims scale with the chord, and arc outer corners rely on the overlap.

## Contract changes

- **Spec.** `cut.low`, and `cut.cap: "own"` (the default). Manifest `cut.low { at, nodes }`.
- **Scene.**
  - Placement `scale` and `merge.ao`.
  - Scene extras: `cutPolicy` and `ao`.
  - Node extras: `cutBand`.
- **Lights and styles.**
  - Lights schema: `post.bloom`.
  - Style `chunky` budget caps: kit 1100 → 1300, prop 2500 → 3200. The second cut adds faces.
  - Per-spec triangle budgets raised on the 19 cut assets.
- **Palette.**
  - `wall.cap` is now darker than `wall.face`.
  - New slot `ground.apron`.
  - Warm pass slots listed above.
- **Mapping table.**
  - `lamps.intensityByColor` and `lamps.wallOffset`.
  - `exits.light`.
  - `walls.angled`, `cameras.clampMarginM`, `cameras.objective` and `apron`.
- **Tests updated to the round-4 contract.**
  - The readability coping rule ("darker coping", replacing "light top band").
  - The calm-saturation cap (0.62 for warm wood, card, door, clay and paint).
  - The cut-stub cap check accepts `own` caps.
  - The `door.vault` golden hash, re-pinned.

**Shared files touched:**
- `engine/scene-cli.mjs`. The tech fixer was editing this file at the same time (budget per view). I made no changes to patrol, timing or motion code. My changes:
  - the `cutBand` tagging in `copyTree` and `toBucket`;
  - `scaledBounds` and placement `scale`;
  - `bakeArrays` and `writeBaked`, split out of `bakeParts`;
  - the `bakeSceneAO` call;
  - two scene-extras keys.
- `engine/build.mjs`: `applyLowCut`, own caps and cap shading.

## Runs

- `npm run build:scenes`: all 3 scenes build, none refused.
- `npm run lock` (205 files), then `lock:check` clean.
- `validate:gltf`: 111 files clean.
- `smoke:scenes`: Blender 5.3.1, 3 scenes, 0 issues.
- Full `npm test`: **868 pass, 0 fail**, 1 skipped.
- Hub synced: 86 props and 3 scenes.

## Sources (3 searches)

- **Per-vertex hemisphere AO, cosine-weighted rays, and voxel grids to cut ray cost:**
  - NVIDIA OptiX Prime baking sample: https://developer.nvidia.com/optix-prime-baking-sample
  - Fewes VertexColorBaker: https://github.com/Fewes/VertexColorBaker
  - Delt06 vertex-ao: https://github.com/Delt06/vertex-ao
  - Cesium, AO baked in the glTF pipeline: https://cesium.com/blog/2016/08/08/ambient-occlusion
- **Desperados III / Shadow Tactics cut-away.** No source documents an automatic wall or roof cut. A gamepressure guide describes manual camera rotation around buildings: https://www.gamepressure.com/desperados-iii/ . The walls-down choice rests on the critic's sources (Invisible Inc., Shadow Tactics' near-perfect information) and the owner's default.
- **KayKit palette.** No palette documentation was found, only the general gradient-atlas technique (e.g. https://marblekeepers.itch.io/gradient-atlas-maker). The warm values follow the visual critic's KayKit Furniture Bits comparison (round4-visual.md).
