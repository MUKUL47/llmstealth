# 08 Scenes: lights and cameras in glTF

Researched 2026-12-17 for `scenes/` and `engine/scene-cli.mjs`.

## Rules we adopt

1. **Lights use `KHR_lights_punctual`**, listed in `extensionsUsed` and never in `extensionsRequired`, so a loader without it still opens the scene (Epic: a file that *requires* an extension it lacks cannot be loaded). It is the only extension in forge output, and only in scenes. [verified]
2. **Units:** point and spot `intensity` in candela (lm/sr), directional in lux (lm/m²); `color` linear RGB, default white. [verified]
3. **Direction:** spot and directional lights shine down the node's local −Z; the node's rotation aims them. A light hung on a socket (+Z = facing) gets a 180° turn about Y. [verified, ours]
4. **Range:** point and spot only, > 0, omitted = infinite; inside it, inverse-square falloff with the window `max(min(1 − (d/range)⁴, 1), 0) / d²`. [verified]
5. **Spot cones:** `innerConeAngle` ≥ 0 and < `outerConeAngle` ≤ π/2 (defaults 0 and π/4); engines with one angle use the outer. [verified]
6. **Scale** on a light's node moves it but never changes intensity, range or cone. [verified]
7. **Ambient is not in glTF** (core or the extension): it travels in the scene's `extras.lighting.ambient`. [verified by absence, ours]
8. **Cameras are core:** `orthographic` takes `xmag`, `ymag` (half the view's width and height in metres), `znear` ≥ 0 and `zfar` > 0 and > `znear`; `perspective` takes `yfov` (radians), `znear`, optional `zfar` and `aspectRatio`. Cameras look down their node's −Z with +Y up. [schema verified; half-extent wording from gltf-transform; −Z [memory]]

## Engines

| Engine | Lights | Cameras | Notes |
|---|---|---|---|
| Godot 4 | point → OmniLight3D, spot → SpotLight3D, directional → DirectionalLight3D | yes | intensity "converted to a unitless multiplier" (formula not documented); colour converted to sRGB; no-range lights clamp to 4096. [verified docs] |
| Unity (glTFast 6.x) | import and export | yes (not with Entities/DOTS instantiation) | [verified docs] |
| Unreal 5 (built-in importer) | not documented for import (Epic's page lists the extension for its exporter) | not documented | glTFRuntime (third party) loads both. [verified: absence] |
| Blender 5.3 | point, spot, sun | yes | measured here: every skin gathered into one armature; one action holds the scene loop. [ours, measured] |
| Three.js r187 GLTFLoader | point/spot intensity = candela, decay 2, distance = range | yes | the viewer. [measured] |

## Sources

- https://raw.githubusercontent.com/KhronosGroup/glTF/main/extensions/2.0/Khronos/KHR_lights_punctual/README.md : types, units, −Z, range and falloff, cone limits, scale.
- https://raw.githubusercontent.com/KhronosGroup/glTF/main/specification/2.0/schema/camera.orthographic.schema.json : orthographic fields and limits.
- https://app.unpkg.com/@gltf-transform/core@4.3.0/files/src/properties/camera.ts : ymag is half the view height.
- https://docs.godotengine.org/en/4.8/classes/class_gltflight.html : Godot's light import (types, unitless conversion, colour, range clamp).
- https://docs.unity3d.com/Packages/com.unity.cloud.gltfast@6.8/manual/features.html and @6.6 : glTFast lights and cameras, Entities caveat.
- https://dev.epicgames.com/documentation/unreal-engine/gltf-file-format-support-in-unreal-engine : exporter extensions, required-extension rule.
- https://github.com/rdeioris/glTFRuntime-docs : runtime loader with cameras and lights for UE.
