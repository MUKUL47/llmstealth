# asset-forge round 2 art and visual fixes (props, room kit, VFX, readability room)

Fix log for `critique/round2-art.md` and `critique/round2-visual.md`. Owner rule: go with the critics' recommendations. Characters are out of scope here; they belong to the character and animation fixer.

## Status

**Fixed (18):**

- **A2-1, AI2-3:** floor kit tops are now at y = 0, with the slab from -0.02 to 0. The manifest's `conventions` gain `floorTop: 0` and `decalLift: 0.005`. Floor badges dropped from 0.024 to 0.006. `validate/look.test.mjs` places every item and every floor-anchored effect against every floor kind.
- **A2-4, AI2-2:** cut walls are capped in `wall.cap`, the plan's light line (spec `cut.cap`). A `"stub": true` part stays on the stub, so the taped locker shows its X and "14" on the cut cap. `cut.keep` makes the build refuse an asset whose listed slot is lost. The manifest's `cut` gains `cap` and `stub`. The lint checks the wall cap, the signal on the stub and the identity slots.
- **A2-5:** `server.rack.hi` has a cut. Its rail holes and vents were thinned to stay under 20k triangles.
- **A2-6:** the objective marker has a floor ring and a stem, and the diamond sits at 0.65 m instead of 1.35 m.
- **A2-7, AI2-5:** states read from above:
  - door locked: the leaf top edge and the badge turn magenta, and a `lock` socket takes the new `lock.padlock` attachment;
  - `gate.chain` has a `locked` state;
  - vault `unlocked` and `open`: the 12 ticks and a new lintel status bar turn from violet to exit green, and the badge turns from locked to use;
  - switch `off`: the badge goes to `lit.off`.
- **A2-8, AI2-8:** effect lights are in candela (`unit`). Pool 20, torch 40, alarm 30, exit 2, objective 1.5. The light presets are data in `lights/night.json` and `lights/neutral.json`, with a schema.
- **A2-10:** `burst.takedown` is now 8 round, taller puffs that rise, plus an additive core flash. The ring is gone by 0.25 s.
- **A2-14:** new signals:
  - printer: lure;
  - vending machine: lure;
  - van: hide;
  - vault: locked;
  - lift: use (with a stub decal);
  - stair flight: use.
- **V2-2, VI2-1:** baked `COLOR_0` shading:
  - a height gradient from a cool shade to a warm light;
  - floor contact on faces that don't face up;
  - part-touch darkening;
  - per-part jitter;
  - a lighter chamfer.

  Glowing slots and caps stay at 1. The Blender smoke test now checks that `COLOR_0` arrives as a colour attribute.
- **V2-3, VI2-2:** auto-bevel on every box. Chamfers use weighted normals, so the big faces stay flat and the edges blend with a lighter tint.
- **V2-4, VI2-4:** `tools/make-room-kit.mjs` gives walls a skirting, a two-tone wainscot (`wall.panel`), a rail, an overhanging coping and a panel seam. `wall.window` has a proud frame and a deep sill. Floors have bevelled 2 × 2 tiles over grout, carpet tiles, staggered planks (lobby), raised panels or two concrete bays.

**Half (15):**

- **A2-9 and AI2-4:** `cone.view.guard` gets a `runtime.occlusion` recipe (shadowmap or rayfan) as data. The mesh is still an unclipped fan.
- **A2-11:** the ghost is dimmer (opacity 0.2, emissive 0.45). It is still a pill.
- **A2-12 and AI2-6:** the critic's `room2.html` is now `tools/readability/room.html`, with:
  - characters posed;
  - effects drawn through the player;
  - emissive at 1.0;
  - lights from the presets;
  - lamps as assets;
  - an `archive` scene;
  - a value-spread stat per shot.

  Not added: the figure-to-floor contrast and role-share pass rules, which depend on the characters.
- **V2-1 and VI2-3:** body slots are lifted about 22%, edges 12% and darks 15%. Slots that characters use are untouched. Warm and cool ramp ends come through `COLOR_0`. `validate/look.test.mjs` checks the spread and allows one accent per object. The office under neutral light went from 0.177 to 0.294, which is still short of the packs' 0.60-0.69.
- **V2-5:** floors have tile jitter, bevels and planks. Decal variants (rug, scuff, drain) are not done.
- **V2-13:** one bevel and edge language across props. The characters still differ.
- **V2-14 and VI2-10:** the rack's `metal.dark` is lifted and the rack has a cut. No LED rows and no med tier.
- **V2-15 and VI2-9:** the burst and the ghost are done. The beacon, the sound ring and the footprints are not.
- **V2-16 and VI2-7:** per-copy value jitter only. No size or rotation jitter in `repeat`.

**Deferred (4 here, 13 to the character fixer):**

- Deferred here: AI2-7 and VI2-8 (dressing pack), V2-12 and VI2-6 (a hero feature per prop).
- To the character fixer: A2-2, A2-3, A2-13, AI2-1, V2-6 to V2-11, V2-17 and VI2-5.
- A1-18 (stale per-state files): deleting files under `~/mukul` is not allowed in this run.

## Contract changes

- New style `lowpoly-soft` (fields `autoBevel`, `bevelNormals`, `shade`). Every prop spec moved to it. Its class caps:

  | class | cap |
  |---|---|
  | kit | 1000 |
  | item | 300 |
  | prop | 2500 |
  | structure | 3000 |
  | vehicle | 3000 |

  `detailed-smooth` gains `shade`. `lowpoly-flat` is unchanged, and characters still use it.
- Props carry `COLOR_0` (VEC3 float, 0-1, multiplies the base colour). This lifts the props' "no vertex colours" rule.
- `box` accepts `bevel`; `bevel: 0` opts out of the auto-bevel.
- Spec changes:
  - parts take `stub`;
  - `cut` takes `keep`;
  - the cut cap slot is per spec, and walls use `wall.cap`.
- The manifest's `conventions` gain `floorTop` and `decalLift`; its `cut` gains `cap` and `stub`.
- The floor kit lies under y = 0. The fit check and `forge.test` allow this for assets tagged `floor`.
- VFX `runtime.light.unit` is `candela`. New `runtime.occlusion` block.
- New asset `lock.padlock`. New palette slot `wall.panel`. Lifted palette slots: `steel`, `metal(.dark/.edge)`, `putty*`, `plastic`, `plastic.edge`, `plastic.light*`, `fabric*`, `olive*`, `wood*`, `cardboard*`, `foliage*`, `clay*`, `door`.
- New tools:
  - `tools/make-room-kit.mjs` and `tools/format-spec.mjs`;
  - `validate/look.mjs` and `validate/look.test.mjs`;
  - `lights/` and `schema/lights.schema.json`.

## Evidence

All under `previews/`:

- Before and after shots: `_r2_before_*.png` and `_r2_after_*.png` (office night cut, office close cut, office neutral, archive neutral, doors, signals cut, decals).
- Each set's spread: `_r2_before_stats.json` and `_r2_after_stats.json`.
- Sheets: `_sheet.png` and `_vfx_sheet.png`.

Frame value spread (p10-p90) under neutral light:

| shot | before | after |
|---|---|---|
| office | 0.177 | 0.294 |
| archive | 0.180 | 0.212 |
| decals at night (floor effects were buried) | 0.09 | 0.286 |

The night shots are not comparable before to after: the "before" set used the critic room's own 18-30 point lights, and the "after" set uses the forge lights in candela.

Per-asset spread from `validate/look.mjs`: the prop mean is 0.354 and the median of all assets is 0.275.

Sources: the critics' references. KayKit City Builder and Dungeon gave the gradient atlas, the bevelled and smooth-shaded edges, trims, and tile and plank variants. Kenney Building Kit gave the coping, plinth, proud frames and one accent. glTF 2.0 `COLOR_0` and `KHR_lights_punctual` units came from `references/04-lowpoly-look.md`. No new web searches were made.
