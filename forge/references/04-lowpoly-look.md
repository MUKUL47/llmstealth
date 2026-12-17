# 04 Stylised low-poly look in core glTF

Markers: **[verified]** read this session; **[memory]** not re-read; **[community]** forum/vendor figure.

## Rules we adopt

1. **Colour lives in `baseColorFactor` per material or in `COLOR_0` per vertex; both are linear.** The palette is hex sRGB, so convert sRGB → linear before writing (`c ≤ 0.04045 ? c/12.92 : ((c+0.055)/1.055)^2.4`). Writing hex values straight in makes everything look washed out. Only base colour *textures* are sRGB-encoded. [verified that COLOR_0 and factors are linear multipliers; formula is standard sRGB [memory]]
2. **COLOR_0 multiplies base colour.** So baked AO goes in COLOR_0 (grey values ≤ 1) on top of `baseColorFactor`, or COLOR_0 holds palette colour × AO with `baseColorFactor` = 1. Values must be clamped to [0, 1]; VEC3 means alpha 1. Use VEC4 only if vertex alpha is really needed. [verified]
3. **Always set `metallicFactor: 0` explicitly**; the glTF default is 1 (fully metal), which renders matte props dark and mirror-like. Roughness 0.8–0.9 for matte (style already uses 0.85). [default value [memory] from the glTF schema]
4. **Flat shading = split vertices per face with the face normal written to NORMAL.** The spec says a client must compute flat normals when NORMAL is missing, but don't rely on every importer; write them. Smooth parts share vertices, with a crease angle. [verified]
5. **No unlit, toon or outline extensions.** `KHR_materials_unlit` is an extension, not core; leave it out so every engine renders the same lit material. [verified that it is not core]
6. **Outlines without extensions: inverted hull.** Add a second primitive: the mesh pushed out along *smoothed* (averaged) normals by the outline width, with triangle winding reversed, `doubleSided: false`, and a near-black matte material. Back-face culling then shows it only around the silhouette. With a fixed iso camera, a world-space width is fine (no screen-space correction needed). Cost: doubles triangles, so use it only on characters and key props. Flat-shaded meshes tear if you push along per-face normals; use averaged normals for the hull. [verified technique and the tearing caveat]
7. **Triangle budgets** (iso camera, small on screen): characters 1,000–1,500 tris including gear; small items ≤ 200; props ≤ 800; structures ≤ 1,500 (current style budgets are in line). Outline hulls count toward the budget. [community figures; style file numbers are the forge's]
8. **AO bake in Blender must end up in COLOR_0:** Blender's glTF exporter (4.1+) writes vertex colours only when the material's node tree uses the colour attribute; a mesh without such a material loses COLOR_0. Validate that every baked mesh has COLOR_0 after export. [verified, forum report]
9. **Silhouette first:** at iso distance, read comes from silhouette and value contrast, not detail. Give each role one shape cue (hat/cap, coat length, backpack, torch) and one value contrast (dark vs light) — and test by rendering the character as a flat black silhouette at game zoom. [ours / common practice, not sourced this session]
10. **Details as thin decals, offset 2 mm** (style already has `decalOffset: 0.002`), not as extra geometry. [forge choice]

## Numbers

| Item | Value | Source |
|---|---|---|
| COLOR_0 range | [0, 1], VEC3 → alpha 1 | glTF 2.0 spec |
| COLOR_0 component types | float, normalized ubyte, normalized ushort | glTF 2.0 spec |
| metallicFactor / roughnessFactor default | 1 / 1 | glTF schema [memory] |
| alphaMode / alphaCutoff default | OPAQUE / 0.5 | glTF schema [memory] |
| Mobile low-poly character | ~500–1,500 tris | Adobe Substance guide, Polycount threads [community] |
| "Low-poly style" ceiling | < 1,000 tris per model | Polycount [community] |

## Sources

- https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html and https://raw.githubusercontent.com/KhronosGroup/glTF/main/specification/2.0/Specification.adoc : COLOR_n types/range, linear multipliers, COLOR_0 multiplies base colour, base colour texture sRGB, flat normals when NORMAL missing, doubleSided culling, alpha modes.
- https://bnpr.gitbook.io/bnpr/outline/inverse-hull-method : inverted hull recipe.
- https://members.gamedev.net/articles/visual-arts/reverse-normal-3d-outline-tutorial-r4979 : no-shader version, fine for very low poly.
- https://github.com/Delt06/urp-toon-shader/wiki/Outline and https://forum.godotengine.org/t/inverse-hull-outlines-on-meshes-with-custom-normals/145554 : smoothed normals for hard-edged meshes.
- https://forum.babylonjs.com/t/read-this-if-you-use-vertex-colors-and-have-plans-to-update-to-blender-4-1/49611 : Blender 4.1+ drops vertex colours without a material that uses them.
- https://polycount.com/discussion/comment/2067123 , https://www.adobe.com/products/substance3d/discover/how-to-create-low-poly-3d-models-and-characters.html : triangle budget figures (community).
