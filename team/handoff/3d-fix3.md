# 3D fix round 3 (game, iso view): merged characters and lamp occlusion

Status 2026-12-18: the game now reads the forge's merged character bodies and its baked lamp occlusion (forge/critique/light-merge.md, "What the game must change"). All edits are in game/apps/web. No package, map, sim, test-suite or forge files were edited.

## 1. forge-sync

`node game/tools/forge-sync.mjs` ran once with no errors: the models, set c1-l3 (`scenes/records-vault-full.set.glb`, now with the mask PNG), 4 characters and 2 animation libraries.

## 2. Merged characters (`iso/light-mask.ts` `liftBody`, `iso/anim-chars.ts`)

- The game had no body lift before. It now has the forge's lift (`BODY_LIFT` 0.6).
  - On a vertex-coloured body, emissive is set to the scalar lift and the shader uses `emissive * vColor.rgb`.
  - On a single-colour material, emissive is `color x lift`.
- **Applied after the per-instance `material.clone()` in `make()`.** `clone()` drops `onBeforeCompile` and JSON-copies `userData`. The patch registry and the "lifted" flag are kept in a WeakMap and a WeakSet, not in userData, so a clone never looks patched when it isn't. The forge's version keeps them in userData.
- Emissive slots (the torch lens) are skipped, so they keep their own glow. The glint primitive is lifted, as the forge does.
- **Checked live:**
  - Merged materials report `char_body`, vertexColors true, program key `lamp-mask+lift-vc`; the glint reports `lamp-mask`.
  - Bodies keep their slot colours (`fix3-char-close.png`: navy body, green hood). In the desk shot the guards have navy uniforms and white caps. Nothing glows white.
  - A player standing right under a lamp pool reads pale grey: the dark navy is lit hard. The forge preview shows the same.
  - The role-colour hull and the x-ray rim still attach to every primitive. They are MeshNormalMaterial and ignore COLOR_0.
  - The anim driver plays idle, crouch_idle and walk_cautious on the merged rigs.
- No per-slot material was needed, so `extras.forge.slots` is unused.

## 3. Lamp occlusion (`iso/light-mask.ts` `LampMask`)

- **One `LampMask` per renderer, outliving sets.** Materials are patched once. A set load only swaps the mask texture, rect and layer count. With no set, every index reads unmasked, so the map-built level and its lamp rig are unchanged.
- **Patched materials:**
  - the set tree after `new ForgeSet` (the `?walls=` clipped copies included);
  - every material copy that `ForgeSet.setMaterialState` makes, through the new `ForgeSet.onMaterial` hook;
  - every character material, through `IsoRenderer.litMaterial()` from `anim-chars.make()`.
- **Each frame:** `lampMask.update(scene)` runs right before `gl.render`. It maps Three's point-light index to a mask channel. Visible point lights are in scene order, shadow casters first, matching the stable sort in WebGLLights. That is the pure helper `maskSlots`. The light pool's visibility changes are covered.
- `ForgeSet.fitLight` is kept.
- **Dev hooks (dev builds, or with `?isostats`):**

  | Hook | What it does |
  |---|---|
  | `window.__isoLampMask.enabled = false` | Draws the lamps unmasked, for comparison |
  | `__isoProject(x, y, h)` | Gives the CSS px of a floor point |
  | `__isoSimLight(x, y)` | Gives the sim's light field at a point |
  | `__isoStats.maskedLamps` | Counts the masked lights in the pool |

### Checked against the sim (cage area, mask off and on within one Z-held moment, mean luminance of a 6x6 px floor patch, sim light field 0..1)

| Point | 3D off | 3D on | Sim |
|---|---|---|---|
| 16.5,11.5 (desk side, lit) | 153.9 | 153.8 | 0.55 |
| 17.5,10.5 (desk) | 82.6 | 82.6 | 0.55 |
| 17.5,11.5 | 63.9 | 59.0 | 0.43 |
| 18.5,11.5 / 19.5,11.5 (the lift itself) | 27.0 / 20.3 | 27.0 / 20.3 | 0 / 0 |
| 18.5,12.5 (behind the lift) | 20.0 | 16.2 | 0 |
| 18.5,13.5 (behind the lift) | 30.7 | 23.2 | 0 |
| 19.5,12.5 / 20.5,12.5 / 20.5,13.5 | 16.3 / 16.1 / 23.8 | same | 0 / 0.07 / 0 |
| 21.5,12.5 (cage, the ramp lamp blocked) | 133.3 | 119.1 | 0.29 |

- **The spot behind the service lift reads dark in 3D**, matching the sim's 0, and the desk side stays lit (`fix3-desk-lit.png`).
- **Most of the darkness there comes from `fitLight`, not the mask.** After the fit, the desk lamp's 4.0 m range ends before the floor east of the lift (about 4.8 m away). The mask adds the shadow wedges of lamps whose range does cross a blocker: the ramp lamp's wedge in the cage beside the lift, wall faces and a patch in the yard (`fix3-lift-maskdiff.png`, red = darkened by the mask).
- **What will change once the forge authors lamp range from the sim radius:** the fit becomes a no-op, and the mask carries the lift shadow on its own.

## 4. Draws (`window.__isoStats.draws`, c1-l3 desk room, SwiftShader 1600x900, shadows on: 2/2)

| | Draws |
|---|---|
| Before (3d-fix2.md, the old 9-14-primitive characters) | about 630 (669 in critic round 1) |
| After, focus room desk (4 samples) | **444-450** |
| After, cage | 407 |

- This is under the 600 target.
- The game is still about 95 draws over the forge viewer's ~352. The game adds its own overlays: cones with ribbons and arcs, route rings, badges, labels and the stand-in props.
- The mask adds no draws: the desk room reads 441-455 both on and off.

## Shots (`team/critique/3d-r1/`)

| File | What it shows |
|---|---|
| `fix3-lift-dark.png` | Cage and lift area, mask on |
| `fix3-lift-maskoff.png` | The same moment, mask off |
| `fix3-lift-maskdiff.png` | Where the mask darkened the frame (red). The HUD differences are noise. |
| `fix3-desk-lit.png` | The desk room lit, guards in merged bodies |
| `fix3-char-close.png` | Zoomed player close-up: correct slot colours and the green hull |

## Tests and checks

- **New:** `apps/web/test/light-mask.test.ts` (7).
  - `maskSlots` order.
  - Vertex-colour lift.
  - Single-colour lift.
  - Re-lift after clone.
  - Mask and lift patches combined, with the cache key.
  - Unlit materials skipped.
  - `update` on a real Three scene: a hidden lamp, a shadow torch first.
- **Targeted run:** apps/web/test gives 50/50. Web `tsc --noEmit` is clean.
- **Vendor stub:** `three.module.d.ts` gained `Vector4`, `NoColorSpace` and `ShaderChunk`.
- **Browser:** my own vite on 8862 with HMR and watch off (`scratchpad/fix3/vite.fix3.config.mjs`), restarted after each edit. vite and Chromium were stopped by their own pids or `browser.close()`. Two probe runs were stopped early by their node pid; no Chromium was left behind.

## Notes for the migration scribe

- Character bodies are one vertex-coloured primitive, plus a glossy glint and any emissive slot. The body lift reads the vertex colour.
- Lamp occlusion is a baked top-down mask. Each masked point light's direct term is multiplied by its channel at the shaded point's world XZ. It applies to set and character materials. Ambient, the moon and the torches are unmasked.
- `fitLight` stays until the forge authors lamp range from the sim radius.
