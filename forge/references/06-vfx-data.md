# 06 VFX as data

Markers: **[verified]** read this session; **[ours]** our mapping.

The forge's VFX files today are baked meshes plus glTF animation (layers of blobs, discs, polygons). That is portable. These rules add an optional **emitter** and **decal** description that maps onto engine particle and decal systems for when the game wants real particles.

## Rules we adopt

1. **Keep the baked mesh + animation as the default output** (works in any glTF viewer). Add an optional `emitter` block per particle layer that engines can use instead. [ours]
2. **Every particle property is one of: constant, random range `[min, max]`, or curve over normalised life `t ∈ [0, 1]`.** This is Unity's model (constant / curve / random between two constants) and Godot's (`*_min`/`*_max` + `*_curve`). [verified]
3. **Colour over life is a gradient of stops `{t, rgba}` in linear colour, t = 0 birth, t = 1 death;** final colour = start colour × gradient (Unity multiplies colour modules per channel; Godot has `color` × `color_ramp`, plus `color_initial_ramp` for per-particle random start). [verified]
4. **Emitter fields (generic):** `shape` (point, sphere, sphereSurface, box, ring + size), `rate` (particles/s) or `burst` `{count, at}`, `lifetime` `[min,max]` s, `direction` (vec3) + `spreadDeg`, `speed` `[min,max]` m/s, `gravity` vec3 m/s², `damping` `[min,max]`, `size` `[min,max]` m + `sizeOverLife` curve, `angularVelocityDeg` `[min,max]`, `colorOverLife` gradient, `alphaOverLife` curve, `blend` (alpha | additive), `oneShot` bool, `localSpace` bool. These map 1:1 onto Godot ParticleProcessMaterial and the Unity built-in Particle System modules. [verified mapping for Godot; Unity module names partly [memory]]
5. **Rate vs amount:** Godot specifies `amount` + `lifetime`; rate = amount × amount_ratio ÷ lifetime. Store `rate` and `lifetime`; the Godot exporter computes `amount = ceil(rate × lifetimeMax)`. [verified formula]
6. **Default gravity 0 in the forge** (most of our effects are UI-ish rings and glows). Godot's default is (0, −9.8, 0), so always write gravity explicitly. [verified Godot default]
7. **Decals are boxes that project along local −Y** (Godot), size given as full extents (w, h, d), with `upperFade`/`lowerFade` (Godot default 0.3), `normalFade` (0 = project on any angle; near 1 = only surfaces facing the projector), optional `distanceFade {begin, length}`. Decal textures: albedo (+ optional normal, ORM, emission); albedo or emission required. For the iso game, ground decals project straight down. [verified]
8. **Lifetimes and fades are seconds; angles degrees in the manifest** (convert to radians only where glTF needs it). [ours]

## Numbers (Godot defaults, for reference)

| Field | Default |
|---|---|
| `direction` / `spread` | (1, 0, 0) / 45° |
| `gravity` | (0, −9.8, 0) |
| `initial_velocity_min/max` | 0 / 0 |
| `scale_min/max` | 1 / 1 |
| `turbulence_noise_strength` / `scale` | 1.0 / 9.0 |
| Decal `size` | (2, 2, 2), min 0.001 per axis |
| Decal `upper_fade` / `lower_fade` | 0.3 / 0.3 |
| Decal `normal_fade` | 0.0 |
| Decal `distance_fade_begin` / `length` | 40 / 10 (disabled by default) |

## Sources

- https://docs.godotengine.org/en/stable/classes/class_particleprocessmaterial.html : emitter fields and defaults, sub-emitter modes, collision modes.
- https://docs.godotengine.org/en/latest/classes/class_gpuparticles3d.html : lifetime, emission rate formula.
- https://docs.godotengine.org/en/stable/classes/class_decal.html : decal fields, −Y projection, defaults.
- https://docs.unity3d.com/Manual/varying-particle-system-properties-over-time.html : constant / curve / random-between-two-constants.
- https://docs.unity3d.com/Manual/PartSysColorOverLifeModule.html : colour-over-lifetime gradient, left = birth, right = death; colour modules multiply.
- Unreal Niagara was not read this session; mapping to Niagara modules is unverified.
