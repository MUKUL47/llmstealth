# asset-forge round 1 art fixes

Fix log for `critique/round1-art.md`. Owner rule: follow the critic's recommendations, including the recommended answer to every owner question.

## Status

**Fixed (19):**

- A1-1: signal slots and a badge visible from above on every interactable.
- A1-2: hides get a sloped lid, a `sig.hide` trim and a floor badge.
- A1-3: light edges are added and linted.
- A1-4: wall faces are dark (`wall.face`) under a light `wall.cap`.
- A1-5: cut-ready kit.
- A1-6: wall controls get a floor badge and a cut node.
- A1-7: `lamp.ceiling` has `iso.hide` with the `pool.light.warm` stand-in.
- A1-9: metallic is 0 everywhere.
- A1-11: pickups are read-scaled to at least 0.2 m.
- A1-12: `locker.taped` gets a lid tape X and "14".
- A1-13: wood, cardboard and clay edges are calmer, and the can is neutral with a lure lid.
- A1-19: the stylisation rules are written into the README.
- AI-1, AI-2, AI-3, AI-5, AI-6, AI-8.
- AI-3 is `npm run readability`.

**Half (7):**

- **A1-8:** floors are lifted to 1.55-1.93:1 on the background and are distinct, with a minimum OKLab distance of 0.016. The per-kind patterns at real scale and the room-name stencils are not done.
- **A1-10:** the hi-poly assets get `proxy` notes that point to `server.rack` and `chair.basic`. There is no flat medium tier. The game's `forge-map.json` still maps to the hi assets, and changing that is game-side.
- **A1-14:** done:
  - door `propped` (30°) and `locked`;
  - the reader LED and the floor badge go magenta when locked, through `materialStates`;
  - the switch and fuse LEDs go off through `materialStates`;
  - the vault gets a frame, a lintel and a header up to 2.8 m;
  - `locker.hide` is a hollow shell.

  Not done: a padlock mesh (glTF core has no node visibility, so a default-hidden padlock would show in every engine that ignores states), and a separate clock-locked look (it uses `locked`).
- **A1-16:** the 4 looks per material family exist as palette `variants`, from the game's tokens. The dressing pack is not started.
- **A1-17:** the readability room renders night, cut, silhouette and close views, plus a pixel-size table. There is no per-asset game-light sheet.
- **AI-4:** looks are palette data. There is no per-instance `look` index in the manifest.
- **AI-9:** proxy only (see A1-10).

**Deferred (4):**

- **A1-15:** coplanar seams at the 1 m joins. This is low priority, and the vertex-piece rework touches every map.
- **A1-18:** deleting the retired spec and output files needs the owner's OK, and this agent may not delete.
- **AI-7:** the dressing pack.
- The VFX tweak for `burst.takedown`.

## Owner questions (recommended answers applied)

1. **True metres plus cut-ready pieces.** Walls stay 2.8 m, and the game hides `cut.nodes` instead of using yScale. Testing a steeper camera is game-side and not done.
2. **Dark faces with a light top band.** Yes.
3. **Both.** The forge bakes the badge. The hold-to-highlight key is game-side.
4. **One read-scale rule.** Yes: at least 0.2 m, tested.
5. **Lamps hidden in iso.** Yes, using `iso.hide` and `standIn`.
6. **Hi-poly models in photo mode only.** Yes, using `proxy`. The flat medium tier is deferred.
7. **Looks now, as palette data.** Yes, as `variants`.

## Contract changes

1. **Spec and manifest fields** (schema and README "Readability contract"):
   - `signal`
   - `cut: { at }`, which becomes `cut: { at, nodes }` in the manifest
   - `iso: { hide, standIn, note }`
   - `materialStates` (in the spec, state → slot → slot; in the manifest, resolved to material name → linear factors)
   - `proxy: { id, use, note }`

   All of them are engine-agnostic: node names, slots and numbers.
2. **Engine.** `buildAsset` applies `cut`. It splits faces at the plane, moves what is above into `<node>_upper` nodes with an identity transform, and caps each cut solid. Solids are tracked by a per-part `solid` id on faces. Assets without `cut` are byte-identical (the `vehicle.van` golden did not move). `door.vault` and `locker.taped` goldens are re-pinned because their specs changed.
3. **Palette `llm-stealth`.** All changes are additive except the corrections:
   - New slots: `wall.face`, `wall.cap`, `cut.cap`, `sig.{key,switch,lure,hide,doc,locked,objective,use,exit}` (emissive 0.3), `lit.locked`, `lit.off`.
   - `metallic` is removed from `steel`, `steel.edge`, `metal.edge`, `brass` and `floor.server`, with roughness 0.45 instead.
   - The 11 floors are lifted.
   - `wood.edge`, `cardboard.edge`, `brass` and `clay.edge` are calmer.
   - New `variants` block (the schema now allows it).
   - No slot is renamed. Character slots keep their colours. Only `steel.edge` lost its metallic, and the guard still validates.
4. **Spec changes:**
   - All walls, doors, gates, shutters, the lift, the vault, van doors, the exit and tall props have `cut`.
   - The wall kit uses `wall.face` and `wall.cap`.
   - `door.basic` footprint d is now 0.4, for the floor badges either side.
   - Pickups are resized: the coin is 0.2 m across, and the can is 0.2 m tall.
   - The `light.switch` plate is 0.13 × 0.2 m.
   - Hides are taller, with lids up to 2.0-2.1 m.
   - Budgets: wall.corner and wall.cross 160, gate.chain 1100, locker.hide 500, sofa 560.
5. **New test** `validate/readability.test.mjs` (in `npm test`): palette value bands and contrast, signal on top, cut invariants, pickup size, light edges. Helpers are in `validate/color.mjs`: WCAG contrast, OKLab and HSV saturation.
6. **New tool** `tools/readability/` (`room.html`, `shoot.mjs`), run with `npm run readability`. It is the critic's test room. It now hides `cut.nodes` (and falls back to the Y-squash for old outputs), draws `iso.standIn` effects and applies `materialStates`. It serves the forge itself and runs one Chromium.

## Shots

- **Before:** `previews/_readability_before_{office-night-full,office-night-cut,office-silhouette-cut,archive-night-cut,archive-silhouette-cut}.png`
- **After:** `previews/_readability_{same names, plus office-close-cut}.png`
- **Sizes:** `previews/_readability_sizes.json`

## Sources

- **Interactable hues and the colour-blind set:** `llm-stealth/migration/art-direction.md` (interactable classes; Okabe-Ito) and the game's `packs/art/tokens.json` (material looks).
- **Contrast:** WCAG 2 contrast ratio with the 0.05 flare term (w3.org WCAG 2.x, relative luminance) [memory].
- **OKLab:** Björn Ottosson, "A perceptual color space for image processing" (2020) [memory]. The JND of about 0.02 is a community rule of thumb (https://keithcirkel.co.uk/too-much-color), not a measured threshold. Floors also differ by pattern.
- **Cut-away, poché, the hold-key highlight and the read-from-above board look:** the critic's sources in `round1-art.md` (Sims cutaway, Hitman GO, Desperados III).
