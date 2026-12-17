# asset-forge round 3 art and visual fixes (props, room kit, palette, lights, VFX)

Fix log for `critique/round3-art.md` (A3, AI3), `critique/round3-visual.md` (V3, VI3) and the tech critic's T3-1/TI3-6. Owner rule: the critics' recommendations answer the owner questions. Characters, rigs, clips, the scene runtime and performance belong to other fixers.

## Settled first: forge extras namespace (A3-1, T3-1, TI3-6)

Every forge key in glTF `extras` on props, kit pieces and effects now lives under `extras.forge`. `manifestVersion` and `vfxManifestVersion` are both 2.

| where | before | now |
|---|---|---|
| asset root node | `extras.{id, footprint, palette}` | `extras.forge.{id, footprint, palette}` |
| socket node | `extras.socket` | `extras.forge.socket` |
| pivot and `_upper` cut node | `extras.pivot` | `extras.forge.pivot` |
| prop material | `extras.slot` | `extras.forge.slot` |
| VFX root node | `extras.{vfx, category}` | `extras.forge.{vfx, category}` |
| VFX layer node | `extras.{layer, material}` | `extras.forge.{layer, material}` |
| VFX material | `extras.vfx.{blend, depthWrite, color}` | `extras.forge.vfx.{blend, depthWrite, color}` |
| VFX animation | `extras.{loop, duration}` | `extras.forge.{loop, duration}` |

Not changed here (owned elsewhere): character and animation-library extras (`engine/character.mjs`), and the keys `engine/scene-cli.mjs` adds to scene nodes (`instance`, `node`, `id`, `state`, `cut`, `light`, `camera`, ...). Scene nodes copied from assets carry the asset's `extras.forge` through the spread. Readers accept both forms where characters still use the old keys (`gltf-validate.mjs`, `vfx-player.js`, `scene-player.js` line 18: one-token read of `userData.forge?.vfx ?? userData.vfx`).

Checks: `gltf-validate.mjs` refuses a plain `extras.pivot` (`FORGE_EXTRAS_RESERVED`, also a `targetNames` count mismatch), with a tamper case in `gltf.test.mjs`. `validate/consumer.test.mjs` now compares every node's world matrix after Three r187's GLTFLoader with the file's own TRS (1e-5), asserts finite world matrices and mesh bounds, checks every asset's loaded bounds against the manifest and every pivot's loaded position against the manifest `nodes`, and loads every built scene. Before the rename it failed on the 10 pivot props and the scene (`door_ante_w-leaf` NaN); after it, 0 NaN nodes.

## Status

**Fixed (14):**

- **A3-1, T3-1, TI3-6, V3-1, VI3-1:** the namespace above, readers updated (`viewer/index.html`, `viewer/vfx-player.js`, `renderers/three-preview/viewer.html`, `tools/readability/room.html`, `engine/physics.mjs`, validators, tests, README). The doors, vault slab, locker and cabinet doors draw through GLTFLoader again.
- **A3-5, AI2-8:** one night preset. `lights/night.json` is `lightsVersion` 2 (`ambient` + `lights[]`, the scene vocabulary), `lights/neutral.json` follows. `engine/scene-cli.mjs` reads `lights/<preset>.json` (one line, line 229); `scenes/lighting/night.json` is retired (deletes not allowed).
- **A3-4 (data), owner Q3:** ambient 1.2 -> 6 lx (x5, the critic's table; x4 left the unlit floor at 21% of a pool floor), pool lamp 20 -> 30 cd, scene lamps x1.5 (36/42/48 cd), a cool 8 cd `vault_fill` in the vault. Scene spec edits are additive (`scenes/records-vault-night.json` lights only).
- **AI3-2, owner Q4 (partly):** `targets` in the preset (spread 0.5, dark:lit 0.25, character contrast 0.25) and `validate/night.test.mjs`: unlit floor = 0.26 of a pool-lit floor (passes); a reference night room's spread 0.42 (asserted at 0.40, gap printed). The readability room's office at night measures **0.58** (was 0.42), corridor 0.48, doors 0.44.
- **A3-6, AI3-5:** kit walls are darker than every floor (palette check) and their face is split at the rail so the baked gradient darkens toward the coping (test).
- **V3-5, VI3-4:** palette pass. Floors lifted to luminance 0.094-0.108 (warm grey, terrazzo, plank), wall faces and trims at or below the darkest floor with a green-grey hue, coping a lighter wall tone (no periwinkle), brighter warmer prop slots. Signals still meet 2.5:1 on every floor (`sig.use`, `sig.switch`, `sig.locked`, `lit.locked` lifted). Character-shared slots untouched.
- **A3-8, AI3-4:** vault status bars on the lintel top on both faces of the header and the floor badge on both sides; reader LED, fuse box and switch get an up-facing `lit.ok` cue; new lint: every `materialStates` slot has an up-facing face.
- **V3-7 (beam):** `cone.torch.beam` is an outer soft cone, a brighter core and seven dust motes, all additive and fading to nothing along the length.
- **Owner style switch (props, kit):** new default style `chunky` (see README "Finish: style chunky"): small parts dropped, thin panels thickened across X/Z, chamfers up to 5 cm, a softer KayKit-style gradient, chunkier wall trims. All 68 prop and kit specs rebuilt; signals, cuts, states, stand-ins and physics sidecars unchanged in contract and all tests green.
- **V3-11, VI3-9 (six props):** hero features on vending machine, desk monitor, cooler, bin, low-poly rack (LED rows in three colours, light frame) and van (proud wheels, hubcaps).
- **V3-10 (low-poly rack):** lighter frame and top.
- **AI2-7, AI3-7, VI3-3, V3-4 (pack):** 15 `dress.*` items (`tools/make-dressing.mjs`) and `scatter_<n>` sockets on desk.basic, desk.monitor, desk.security, table, shelf.basic and shelf.tall.
- **V3-12 (part):** sound ring thicker; takedown burst flash in the player's role green.

**Half (5):**

- **A3-11, V3-4:** the pack exists, but no scene places it yet; filling `scatter_*` sockets is scene-runtime work (tech fixer).
- **A3-7, V3-7 (cone):** the view cone is still unclipped; baking a ray fan is scene export work.
- **V3-12:** beacon, footprints and ghost unchanged.
- **AI3-2:** the spread target 0.5 is met in the readability room's night office (0.58) but not in the build's reference room (0.42); the scene frame was not re-measured in a browser this round.
- **V3-10 (`server.rack.hi`):** unchanged; a med tier in scenes belongs to the tech fixer.

**Not mine / deferred:** A3-2, A3-9, AI3-1 (focus-room cut, x-ray: scene runtime), A3-3, AI3-3 (player rim: characters), A3-10, A3-12 (scene staging), V3-2 (bloom, AO), V3-3, V3-6 (wall variants in `run`), V3-13 (repeat jitter), A1-18 (deletes not allowed).

## Owner questions (answered by the critic's recommendations)

1. Namespace the extras: **done**, `extras.forge.*`, manifest 2.
2. Focus-room cut and x-ray: yes; scene runtime, handed on.
3. Brighter night: **done** (ambient 6 lx, lamps x1.5, vault fill).
4. Night targets: **done** as data plus a build check (spread 0.5, dark:lit 0.25, contrast 0.25).
5. Player rim: game outline plus forge colour data; character fixer.
6. Clip the cone in scenes: yes; scene export, handed on.
7. Delete stale per-state files: yes, but deletes are not allowed in this run.

## Contract changes

- `manifestVersion` 2 and `vfxManifestVersion` 2 (extras namespace).
- `lightsVersion` 2 schema (`ambient`, `lights[]`, `targets`); scenes read `lights/`.
- Style schema: `chunk` and `shade.wall`; spec parts accept `"chunk": false`. Lint skips parts the style drops.
- New palette slot `paint.red`; the slots listed above changed colour.
- Wall kit footprints 0.2 m deep; `skirting.straight` 0.185 x 0.16; kit cap 1100 in `chunky`; `wall.corner` 800, `wall.cross` 1100, `wall.glass` 300 triangles; `bin.waste` 0.5 m tall.
- New tests: `validate/night.test.mjs`; consumer transform checks; `FORGE_EXTRAS_RESERVED`. Golden hashes in `validate/engine.test.mjs` re-pinned (door.vault, locker.taped, vehicle.van).
- Shared files touched, minimal and additive, for the tech fixer: `engine/scene-cli.mjs` (preset path), `viewer/scene-player.js` (vfx read), `scenes/records-vault-night.json` (lamp candela, `vault_fill`).

## Evidence

- `previews/_r3_before_*` (old style, old night via `--query amb=0.55`) and `previews/_r3_after_*` with `_stats.json`: office night cut 0.42 -> 0.58, office close 0.24 -> 0.45, archive close 0.17 -> 0.29, doors 0.32 -> 0.44, signals 0.28 -> 0.46, corridor 0.35 -> 0.48.
- `previews/_sheet.png` (85 assets) and `previews/_vfx_sheet.png` rebuilt; hub synced (props, VFX, scene).
- Runs: `npm run lock` (196 files), `lock:check` clean, `validate:gltf` 106 files clean, `smoke:blender` props clean (the two issues are the animation libraries), scene rebuilt (2.43 MB, 50k triangles, 8 lights) and scene + consumer tests pass. Full `npm test` at integration: my areas green; the failures were the character fixer's in-flight rig v2 and the stale scene, which passes after the rebuild.

## Sources

- KayKit City Builder Bits (CC0, one gradient atlas, low-poly): https://kaylousberg.itch.io/city-builder-bits ; https://www.godotengine.org/asset-library/asset/2123
- KayKit Furniture Bits (CC0, interiors): https://kaylousberg.itch.io/furniture-bits ; https://www.godotengine.org/asset-library/asset/2125
- Mimimi, readability first (Shadow Gambit dev diary #3, on Shadow Tactics and Desperados III): https://www.shadowgambit.com/why-shadow-gambit-the-cursed-crew-looks-so-different-from-desperados-iii-dev-diary-3/ . No Mimimi GDC talk on Desperados III readability was found.
- The critics' round-3 sources (Three r187 GLTFLoader pivot reconstruction, Shadow Tactics detection, Clint Hocking on lighting) and the Kenney kits from round 2. Three web searches this round.
