# Lamp occlusion and character draw merge (2026-12-18)

This round fixes two items from the 3D critic round 1 (team/critique/3d-r1/REPORT.md): B6 (the light meter) and W6 (perf). The handoff it follows is team/handoff/3d-fix1.md §4. The decisions below are for the main agent to record in DECISIONS.md.

## 1. Lamp light behind tall blockers

**Problem.** Set lamps cast no real-time shadow, because the shadow budget of 2 goes to the moon and one torch. So the desk lamp lit the floor east of the service lift, where the sim's `lightAt` reads 0: `sightBlocked` stops it at tiles 18-19 x 11-12.

**Research (4 searches):**
- **Unity's Shadowmask mode** bakes the occlusion of mixed lights into a texture, one light per RGBA channel. Lights whose bounds never overlap share a channel, so one channel can serve many lights. Static objects then never render into shadow maps. (docs.unity3d.com, Manual/LightMode-Mixed-Shadowmask)
- **The usual advice for many lights** (Khronos forum, "deferred lighting and shadows") is that most lights shouldn't cast shadows. They can be treated as regular point lights, as projected textured lights, or baked into a light texture.
- **2D visibility polygons** are the standard top-down way to find what a torch lights. They are used for 2D lighting, fog of war and stealth line of sight. (Red Blob Games, "2d Visibility"; ncase "Sight & Light")
- **Three.js** has cookie textures on spot lights only. A point light needs its own term through `onBeforeCompile` (three.js forum, "Extending PointLight uniforms").

**Options weighed:**

| Option | Real-time shadow lights | Engine-agnostic | Verdict |
|---|---|---|---|
| A spot-light shadow for the focus room's lamp | +1, over the cap of 2 | yes | rejected: the budget |
| Darken the floor COLOR_0 behind blockers (an AO-style bake) | 0 | yes | rejected: it also darkens the moon and ambient, the floor is a few large quads, and characters standing there stay lit |
| A per-lamp cube cookie | 0 | weak (Three has no point cookie) | rejected |
| `lightBlockers` footprints only, and the game builds its own mask | 0 | yes | kept as a partial: shipped as each lamp's `polygon` |
| **Chosen:** a top-down shadowmask (world-XZ texture, one lamp per channel, overlapping lamps never share a channel) plus a visibility polygon per lamp | 0 | yes: a core glTF texture plus extras, readable by any engine | **chosen** |

**Why top-down rather than lightmap UV:** the sim's light rule is 2D. A tall solid on the line from the lamp's tile blocks the light. One world-XZ texel then serves the floor, the props and the characters standing there. It needs no UVs, and the 3D matches the sim's lit and dark split.

**Shipped (engine/scene-lightmask.mjs, wired in engine/scene-cli.mjs):**
- **Blockers:** placements standing on the floor that reach 1.8 m or are tagged `blocks-sight`.
  - Footprints come from the physics boxes, so the canopy counts only its columns.
  - Left out: assets tagged `door` (doors, shutters, gates), `glass` or `mesh` (partitions), structures tagged `exit`, and every `item`.
  - On c1-l3 that gives 787 boxes: walls, the lift, the van, tall shelves, lockers, cabinets and the vending machine.
- **Mask:** 8 texels/m with 2x2 supersampling, so edges are soft.
  - c1-l3 needs 4 channels in 2 RGB layers: a 320x496 PNG of 5.5 KB embedded in the BIN chunk.
  - It covers 15 static point lights (12 lamps and 3 glows). Torches attach to characters and keep their real-time rules.
  - A point inside a blocker ignores that blocker, so the face toward the lamp stays lit.
- **Polygon:** 720 rays per lamp, simplified to 24-57 points.
- **Cost:** about 2.4 s per c1-l3 build variant, and nothing at run time beyond one texture fetch per point light per fragment.
- **Contract:** README "Scenes: Lamp occlusion". The scene extras' `lightMask.rule` and scenes.json `lightMask` carry it too.
- **Reference implementation:** `createLightMask` in viewer/scene-player.js.
  - It patches `lights_fragment_begin` through `onBeforeCompile`.
  - It maps Three's per-frame point-light index to a channel: visible point lights in scene order, shadow casters first.

**Check:** validate/lightmask.test.mjs reads the set glb.
- The desk lamp is lit at (17.5, 11.5) and (17.5, 12.5).
- It is dark at (20.5, 11.5), (20.5, 12.5) and (21.5, 12.2), in both the texture and the polygon. That matches the sim's values in the handoff.
- No two lamps that share a channel overlap.
- There are still at most 2 shadow lights.

## 2. Character draws

**Problem.** Each character had 9-14 primitives, one per palette slot. The game draws each one 4 times (body, hull, rim, shadow), so the characters were most of the 669 draws in the desk room.

**Shipped (engine/char-merge.mjs, run by backends/blender/cli.mjs after canonicalize):**
- Every matte slot (roughness 0.6 or more, not emissive) merges into one `char_body` primitive.
  - It has a white base, the linear slot colours in COLOR_0 (float VEC3), roughness at the area-weighted mean, and metallic 0.
  - `extras.forge.tint` is the area-weighted mean colour, the single-colour fallback for the lift.
  - `extras.forge.slots` gives each slot's index range, so per-slot tools still work.
- A glossy slot (the eye glint at 0.3, steel_edge at 0.45) stays as its own primitive.
- Each emissive slot (the lit_torch lens) stays apart, because core glTF can't put an emissive colour in COLOR_0.
- The merge is idempotent, and the build stays byte-stable (lock:check matches).
- The hull and rim are unchanged: they share the body geometry and read only normals.

**The lift blocker, solved:** the body value lift moves from the material colour to the vertex colour. On a vertex-coloured material, emissive is set to the scalar lift, and the shader computes `totalEmissiveRadiance = emissive * vColor.rgb`. That is `liftBody` in viewer/scene-player.js. The result matches the old `emissive = color x 0.6`, per slot. An engine that can only take one colour uses `tint x lift`.

**Measured:**

| | Before | After |
|---|---|---|
| Primitives: player.basic / guard.basic / civilian.basic / guard.blocky | 12 / 14 / 10 / 9 | **2 / 3 / 2 / 3** |
| Game draws per character (x4: body, hull, rim, shadow): player / guard | 48 / 56 | 8 / 12 |
| Viewer, walk mode at the game camera, c1-l3 desk room, player at (17.5, 11.5): WebGL draw calls per frame, shadow passes, hull, rim, cones and VFX included | 572-580 | **347-357** |
| Same, cage beside the lift, player at (20.6, 12.2) | 528 | **336** |
| Forge per-view estimate, worst c1-l3 view (room:desk): main / with shadows | 285 / 466 | **252 / 389** |
| Character glb size | 140-169 KB | 157-190 KB (float COLOR_0) |

The lamp mask adds no draws. The game's 669 is not re-measured here. By the x4 rule, the characters in the desk room should drop by about 150-170 draws.

## Shots (previews/)

- `_merge_{before,after}_desk.png` and `_light_{before,after}_desk.png`: the same walk-mode frame in the desk room. The bodies keep their colours after the merge.
- `_light_{before,after}_lift.png`: the cage beside the lift.
- `_light_{lift,stacks}_mask-{off,on}.png`: one build, mask uniform off and on. In the cage, the floor east of the lift loses the desk lamp. In the stacks, shelf shadow wedges appear.
- `_light_mask_desk.png` and `_light_mask_cross_w.png`: one lamp's channel (white lit, black blocked) with blocker outlines in red and the lamp in green.
- `_light_mask_layer{0,1}.png`: the raw mask layers.

## What the game must change (for the main agent's game brief)

1. **Run forge-sync.** The characters, the sets and the scenes changed. The set glb now carries one image, one texture and one sampler. GLTFLoader reads them as they are.
2. **Body lift.** Where the game sets `emissive = material.color x BODY_LIFT` on character materials, it must branch on `material.vertexColors`:
   - true: `emissive.setScalar(BODY_LIFT)`, and patch the fragment shader `vec3 totalEmissiveRadiance = emissive;` to `... = emissive * vColor.rgb;`;
   - false: keep the old line.

   Copy `liftBody` from forge/viewer/scene-player.js. Without this, merged bodies glow white.
3. **Lamp mask.** Port `createLightMask`:
   - get the texture with `gltf.parser.getDependency('texture', extras.lightMask.texture)`, with flipY off and NoColorSpace;
   - run `patch` on every set and character MeshStandardMaterial, after the existing clipping copies;
   - call `update(scene)` each frame before render (or on any lamp visibility change). The light pool changes which lamps are visible, so it changes Three's point-light indices.

   The game's own point lights without `extras.forge.lightMask` stay unmasked. `ForgeSet.fitLight` can stay: the mask does not depend on range.
4. **Light meter (optional).** Each lamp's `extras.forge.lightMask.polygon` is the lit area in world XZ, so a CPU check can compare 3D against the sim without reading the texture.
5. **Forge follow-up still open:** author each lamp's `range` from the sim radius (handoff §4), so `fitLight` becomes a no-op. Not done this round.

## Housekeeping

- `forge/viewer/light-mask.js` is now a one-line re-export shim. The code was folded into scene-player.js, because the hub scenes export copies scene-player.js only. The character hub export copies every viewer .js, so the shim also landed in `hub/live/forge/viewer/light-mask.js`. Both are safe to delete. Nothing was deleted this round, by rule.
- Hub: characters and scenes re-exported, overwriting only. The hub's viewer .js files are refreshed by the character export.
