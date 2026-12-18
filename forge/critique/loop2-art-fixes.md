# Loop 2, forge art fixes (round 2)

Source: `team/critique/loop2/art.md` (art 5/10). Forge parts of #1, #2 and #4 are done here; #9 is not. No game files were edited.

## What changed

| Issue | Change | Evidence (before → after) |
|---|---|---|
| #1 Lamp stubs (lemon pucks) | **`lamp.stub`:** <br>- size 0.32 → 0.22 m; <br>- ring `metal.edge` (light grey, the coin rim) → `metal.dark`; <br>- a new 0.24 m dark drop rod rises from the disc, so it reads as hanging from the ceiling. <br>**`lit.lamp`:** #f0b860 at emissive 1 → #c89048 at emissive 0.55, which is the critic's value. <br>The node contract is unchanged (`lamp.stubs` nodes, `fadeOverCharacters`, `merged.instances`). The anchor `radius` is 0.16 → 0.11, and the anchor centre rises about 0.12 m because of the rod. | **Lens emission:** linear luminance 0.54 → 0.18 (3x lower). Hue 37° → 34°: pool amber, and no longer pushed to the yellow it clipped to. <br>**Disc area:** -53%. <br>**Triangles:** 140 → 132. <br>**Shots:** `_loop2_before_stub_stacks.png` (a big cream coin) → `_loop2_after_stub_stacks.png` (a small amber pendant on a dark rod). `_loop2_*_stacks.png` shows it at room zoom. |
| #2 Player identity (forge half) | **Hood:** `char.toon.hood` #2a2827 → #161413. <br>**Hood-opening trim:** 1.4 → 4 cm. <br>**Belt piping:** 1 → 3 cm, moved down under the hoodie hem (at 3.5 cm on the old line, the hem hid half of it). A 1.7 cm dark belt band stays below it. <br>The hoodie stays warm brown #3d3733. | **Previews:** `_loop2_before_player_preview.png` → `_loop2_after_player_preview.png`: a thick green ring round the face, a near-black hood over the brown body, and a visible green belt line. <br>**Contrast:** see the table below. |
| #4 Featureless floors | **Value field:** the merged floor tiles take smooth value noise at scene build (2.5 m cells, ±8%, read per vertex), in `engine/scene-floor.mjs`. A 2 m per-slab step was tried first and dropped: it drew a 2 m checker under lamp light. <br>**Contact shade:** the map converter adds a 0.25 m dark band on every walled tile side, and a pad under each standing prop (its footprint + 0.12 m). <br>**Decals by zone kind:** seeded, on free tiles. Pieces: scuff, worn patch, drain, and bay lines 1-4 tiles long ending in a T bar. <br>- stacks: scuff, bay lines, patch; <br>- vault: drain, scuff, bay lines; <br>- yard: all four; <br>- other zone kinds: `dressing.decals` in map-mapping.json. <br>**Box tones:** stacks shelves get 3 cardboard tones, both built into `shelf.basic`/`shelf.tall` and as new `dress.box.archive.grey`/`.dark` scatter. | **Marks placed (records-vault-full):** 246 contact bands, 44 pads, 19 scuffs, 6 patches, 5 drains, 44 bay-line pieces. c1-l2-full gets 332, 69, 25, 8, 9 and 36. <br>**Draws:** <br>- records-vault-full: main 457 → 459; worst game view 263 → 267 main, 409 → 413 with shadows; <br>- c1-l2-full: main 656 → 660; worst view 381 → 386. <br>Triangles +1.2k and +1.6k. <br>**Shots:** `_loop2_before_{stacks,vault,desk,yard}.png` → `_loop2_after_*`. |

## Lit player against the pool (game formula)

These numbers come from the game's `CHAR_FRAG` (look.ts: gain 2.6, lift to `charMinLum` 0.12 capped at 3x, top-face key, `charWarm`). The pool values are the critic's samples. The model gives the lit hoodie (114,96,78); the critic measured (96,85,73).

| Lit part | Lit sRGB | vs pool body (112,97,69) | vs pool centre (243,208,140) |
|---|---|---|---|
| Hood before (#2a2827) | 109,97,83 | **1.00:1** | 4.1:1 |
| Hood after (#161413) | 77,66,55 | **1.62:1** | 6.6:1 |
| Hoodie (unchanged) | 114,96,78 | 1.00:1 | 4.1:1 |
| Green trim | 186,255,167 | 7.7:1 | 1.9:1 |

- **Hood vs hoodie when lit:** 1.00 → 1.62:1, so the head now reads.
- **Body vs pool:** the forge can't move it. `charMinLum` lifts any cloth darker than linear luminance about 0.046 to the same 0.12. Hood and hoodie both read 96-111 for this reason.
- **What the game needs:** for the hoodie to sit 1.5:1 darker than the pool body, set `charGain` 2.6 → about 1.6 and `charMinLum` 0.12 → about 0.06. Under those values the hoodie lands at L 0.066, against 0.124 for the pool body. The hood stays darker still.

## Why floor marks show mostly in the pools (game handoff)

In the dark, the game's `SET_FRAG` keeps `ngBlue * (0.7 + 0.6 * sqrt(albedo luminance))`. Every floor albedo therefore lands within a few sRGB levels on screen:

| Surface | Albedo luminance | Dark sRGB (no moon term) |
|---|---|---|
| floor.stacks | 0.107 | 53 |
| mark.contact | 0.033 | 50 |
| paint.line | 0.288 | 56 |

In a lamp pool the marks show at full ratio (contact 0.31x, paint 2.7x). To let floor material read in the dark, the game could weight the albedo more, for example `0.45 + 1.6 * sqrt(al)`. That gives the same mean on the stacks floor (0.97 against 0.90), with the contact band at -24% and the paint at +35%.

## Not done

- **#9 facing cues (M):**
  - the player's pale mask band and pushed-back hood;
  - the guard's narrower, tilted bill.

  The wider green ring round the face now gives a forward cue. The guard bill is untouched.
- **#10 (clipping), #5 (pool shape), #3 (cones), #11, #12:** game-owned.
- **B13 stub fade:** still game-owned. The stubs draw opaque until it lands, but they are now small dark-ringed pendants, not cream discs.

## Tests and checks

- **Build and validation:** `npm run lock` (241 files), `lock:check` (matches), `validate:gltf` (129 files, 0 errors or warnings).
- **Targeted tests:** readability, night, look, forge, build-guards, map-to-scene, scene, character, silhouette, pose, consumer, lightmask, lock. All pass.
- **One full `npm test`:** 978 tests, 977 pass, 1 skipped, 0 fail.
- **Test change:** `validate/forge.test.mjs` exempts assets tagged `decal` from the footprint-height fill check, because a flat decal has no height. Decals are tagged `kit, decal, floor-mark`, not `floor`. The floor-kit contract (`look.test`, a slab under y = 0) stays as it was for real floor tiles.
- **Kept rules:**
  - signals ≥ 2.5:1 on every floor and walls not brighter than the darkest floor both pass; no `floor.*` slot changed.
  - new slots: `mark.*` (no token), `paint.line`, `cardboard.grey(.edge)` and `cardboard.dark(.edge)`. All are inside the saturation caps.
- **Exports:**
  - Hub exports were run in order: props, characters, vfx and scenes, overwriting only.
  - `node ../game/tools/forge-sync.mjs` was run at the end. It ran twice more after a last vault tweak; it only overwrites, so this does no harm.
- **Shots:**
  - `previews/_loop2_{before,after}_{stacks,vault,stub_stacks,player_lit,desk,yard}.png` are the forge viewer at a 50° orbit, not the game grade.
  - Also `_loop2_after_player_front.png`, `_loop2_before_player_preview.png` and `_loop2_after_player_preview.png`.

## Files

- **New:**
  - `engine/scene-floor.mjs`;
  - specs `decal.contact.edge`, `decal.contact.side`, `decal.contact.pad`, `decal.scuff`, `decal.patch`, `decal.drain`, `decal.tape`, `decal.tape.run`, `dress.box.archive.grey`, `dress.box.archive.dark`.
- **Changed:**
  - `specs/lamp.stub.json`, `specs/shelf.basic.json`, `specs/shelf.tall.json`;
  - `palettes/llm-stealth.json`, `characters/player.basic.json`;
  - `engine/scene-cli.mjs` (the value field in `bakeArrays`);
  - `tools/map-to-scene.mjs` (the floor marks pass), `scenes/mapping/map-mapping.json` (`dressing.decals`, the box-tone pools);
  - regenerated `scenes/records-vault-full.json` and `scenes/c1-l2-full.json`;
  - `validate/forge.test.mjs`, README (Lamp stubs, Floor marks, Floor value field, player line), DECISIONS.
