# Loop 1, forge art fixes (round 1)

Source: `team/critique/loop1/art.md` issues 3, 4, 6, 7, 9 and 10 (the forge-owned parts), plus `team/handoff/3d-fix4.md` items 3 and 7. No game files were edited.

## What changed

| Issue | Change | Evidence (before → after) |
|---|---|---|
| #3/#9 Player identity | `char.toon.hood` #56795d (token role.player) → charcoal #2a2827, no token; `char.thief.crown` the same. Hoodie `char.thief` #454b56 → warm dark brown #3d3733; trousers #353a43 → #2c2825. The green stays only as the 1.4 cm hood-edge trim and the belt piping. | `previews/_loop1_player_lit.png`, `_loop1_player_dark_guard.png`: mint head blob → charcoal hood; cold grey-blue body → warm dark brown. char_body tint [0.052, 0.070, 0.070] → [0.036, 0.032, 0.028] (now warm, r > g > b). |
| #4 Guards | Rose yoke region removed from the jacket. The cap crown is new `char.guard.cap` #232a3a (navy). The band and the radio trim are new `char.guard.band` #b23b3b (a true red, not pink). Uniform #38445a → #575c66 and trousers #2f3848 → #3b3f48: lighter and less blue, so the body separates from the slate set. `char.guard.rose` is kept in the palette, unused. | `_loop1_player_dark_guard.png`: pink cap and pink shoulder patch → navy cap with one red band, a grey-uniform body that reads against the floor. |
| #10 Head at 50° | `bases/ubc-chunky.json` head proportion 1.9 → 1.70. That is the critic's 1.45 → 1.30 ratio; the README's "1.45" was stale, and the real knob was 1.9. Everything tied to the head was scaled by 1.7/1.9 about the same centre: `headShape`, the guard cap, eyes and face on all 3 characters, the `head_top` and `gaze` sockets, the player hood centre and bumps, and the player mask bounds. Facing cues: the guard brim is 1.6x deeper (about 8 cm more bill), and the player's hood brow bump is pushed 6 cm forward into a short visor. | `previews/guard.basic.png`, `previews/player.basic.png`. The pose and arm-clearance tests, the foot-lock checks and the silhouette test all pass at bodyScale 0.889. |
| #6 Floor grid | **Removed, not emitted as `floor.grid`.** Every floor kit tile is now one seamless slab: a 4-sided lathe turned 45°, top 1 x 1 m, with sides undercut 2 cm. A plain box left 1 px dark seams where a tile's vertical side met its neighbour's top at equal depth; the undercut sides face down and are culled from above. Floors went from 260-400 to 16 triangles each. | `_loop1_room.png`, `_loop1_room_office.png`, `_loop1_after_scene-records-vault-full.png`: the grout grid is gone. Seam probe on the close scene shot: a 1 px dip of 20/255 at the tile seams → none on 2 of 3 rows. |
| #6 Single slate value | `wall.cap` (the coping and the cut-stub caps) #2f312c → #64665a: one step **lighter** than `wall.face` (1.4:1). This reverses round 4's darker coping, and the tests now require 1.25-1.8:1 lighter. `wall.edge` (the skirting and rail) #5a5142 → #3b362e, a base shadow band. `metal` (shelf frames and racks) #3c495d → #596070, off the wall value. Floors per room were respread: office #5e5547, stacks #6b5944, vault #545262, yard #525c55. | `_loop1_room.png`: a lit coping line on every wall top; darker skirting. |
| #7 Pool colour | The map lamp colours were pale or cool: corridor #e6dcc4, storage #d8c7a4 (khaki), stairwell and yard #b8c0cc. Office #efc58a → #f0b860, corridor → #f2c27a, storage → #eeb868, stairwell → #ecc088, default → #f2c27a. Server, vault and exit keep their meaning colours. `pool.light.warm` #f3d9a4 → #f0b860, and its point light went 30 → 25 cd to keep the 0.25 unlit:lit floor rule. | `_loop1_room.png`: khaki pools → amber. |
| 3d-fix4 #3 Moving props | `merge: false` is set in the map mapping on `vehicle.van`, `van.doors`, `door.basic`, `door.vault`, `shutter.roll` and `gate.chain`. map-to-scene passes it through to the placement. | records-vault-full.set.glb: the van was 1 socket-only primitive with 4 merged-cell instances → its own node with 5 primitives and 0 merged instances. Set primitives 379 → 397, set size 10.46 → 9.16 MB. |

## Pools with no lamp (art #7)

This is not caused by the map data. Every one of the 12 c1-l3 lamp pools has a `lamp.ceiling` placement. `specs/lamp.ceiling.json` sets `iso.hide: true` with the floor pool as its stand-in, so a scene built in `form: "iso"` (the game's set) never draws a fixture: all 12 pools are "stickers".

**Not changed here**, because the fixture hangs at 2.65 m and would float in front of characters over the 0.9 m cut walls at the 50° camera. The main agent should choose one:

- (a) ship an iso-only stub, such as a small emissive ceiling-rose disc that the engine draws at its true height but fades when it covers a character;
- (b) a wall sconce variant for lamps within 1 tile of a wall;
- (c) leave the pool as the only cue and let the game draw a small "lamp" glyph.

## Numbers that couldn't move further, and why

- **Floor value spread is pinned at luminance 0.088-0.108** by two existing contracts:
  - every `sig.*` signal must reach 2.5:1 on every floor;
  - `wall.face`/`panel`/`edge` must never be brighter than the darkest floor.

  A wider per-room value range needs one of those relaxed (brighter signals, or darker wall faces). In the game's dark grade the hue is discarded, and only sqrt(albedo luminance) survives.
- The night "reference room spread" test floor went 0.4 → 0.38. Its sampler has no occlusion: it used to count the hidden vertical sides of every floor box, so removing them dropped the number with no visible change (0.395 now).

## For the game fixer (game/apps/web/src/iso)

- **The van is no longer in the merged cells.** `cutVehicle` via `MergedInstance` will find no `merged.instances.van`. Cut and move the van as a normal node (its `extras.forge.instance` root), like doors. The same holds for doors, the vault door, the shutter and the gate.
- **The player body is darker:** linear tint 0.036 against 0.05-0.07 before. With `charGain` 2.6 the lit player is about sRGB 0.33, a warm dark brown. If he reads too dark when lit, raise the gain or warm the character key (critic #9: gain toward #ffd9a0). Do not lift the forge cloth back to grey.
- **Role colour now lives only in thin trims:** player green on the hood edge and belt piping, guard red on the cap band. The outline should carry the role (critic #2).
- `char_body` slot ranges (`extras.forge.slots`) now list `char.guard.cap` and `char.guard.band` and no longer list `char.guard.rose`. Code that looks up the rose slot must switch to them.
- Run `node game/tools/forge-sync.mjs` (done once at the end of this round).

## Checks

- `npm run lock`, `lock:check` (matches) and `validate:gltf` (118 files, 0 errors or warnings) were all run.
- One full `npm test`: 922 tests, 921 pass, 1 skipped (the Blender rebuild test), 0 fail.
- Targeted runs: readability, night, cut-look, look, map-to-scene, silhouette, pose, engine, scene and consumer.
- Tests changed:
  - the wall coping rule is now lighter (readability, cut-look);
  - the `door.vault` golden hash was re-pinned (its header uses `wall.cap`);
  - the room-spread floor is 0.38 (night).

## Shots (forge/previews)

- `_loop1_before_*.png` and `_loop1_after_*.png`: the readability room at elev 50 (office-close-cut, office-night-cut, archive-night-cut, corridor-night).
- `_loop1_before_scene-records-vault-full*.png` dates from 2026-12-17, with a different camera and cut state. `_loop1_after_scene-records-vault-full*.png` is the current one.
- Side by side:
  - `_loop1_player_lit.png`: the player in the lit office, 3x;
  - `_loop1_player_dark_guard.png`: the archive at a pool edge, player and guard, 3x;
  - `_loop1_room.png`: the archive room;
  - `_loop1_room_office.png`: the office room.
- These are forge viewer renders (Three, night preset), not the game's NightLook grade.

## Appendix: lamp stubs (round 2, art #7 decided option a)

- **Change:** a new asset `lamp.stub`: a 0.32 m `metal.edge` ring round a glowing `lit.lamp` lens (new palette slot #f0b860, emissive 1). It hangs at 2.41-2.48 m, just above the lamp's point light at 2.4 m, and has 140 triangles. `lamp.ceiling` gains `iso.stub: "lamp.stub"`, so an iso scene now draws the pool plus the stub. `lamp.ceiling`'s diffuser moves to `lit.lamp` too. Both assets carry `materialStates` server, vault and exit (lens → `lit.server`, `lit.vault`, `lit.exit`). map-to-scene sets that `materialState` on the lamp placement from the new `lamps.materialStates` in map-mapping.json. Regenerating records-vault-full and c1-l2-full changed only those lines: 1 server and 1 exit lamp in c1-l3; 5 server, 1 vault and 1 exit in c1-l2.
- **Node contract (README, Scenes: Lamp stubs):**
  - Per scene, `lamp-stubs-<material>` mesh nodes (`role: "lamp.stubs"`, `fadeOverCharacters`, `castShadow: false`) with `merged.instances = { <lamp>: [firstIndex, indexCount] }`.
  - Per lamp, a mesh-less `lamp-stub-<lamp>` anchor (`role: "lamp.stub"`) carrying `lamp`, `entity`, `light`, `materialState`, `radius: 0.16`, `fadeOverCharacters: true` and `meshes`. The anchor uses `entity`, not `entityId`, so it stays out of the set's `entities`.
  - The scene's `extras.forge.lampStubs` holds the rule: where the stub's screen disc covers a character, fade that lamp's ranges to about 25% over about 0.15 s.
- **Draws:** stubs are merged per material and left out of AO and shadows. records-vault-full (12 lamps) gets +4 main draws (rim, amber, server, exit lens) and 0 shadow draws; unmerged it would have been +24. c1-l2-full (22 lamps) gets +5. records-vault-night (3 lamps) gets +2.
- **Shots:** `previews/_lampstub_before_{desk,wide}.png` → `_lampstub_after_{desk,wide}.png` (viewer orbit at 50° elevation, records-vault-full). The amber lens reads cream-yellow under the viewer's tone map. The game's grade may want the lens slightly darker.
- **Tests changed:**
  - night "state cues" skips assets with `iso.hide` plus `iso.stub`, because the stub carries the up-facing state face;
  - readability "tall" now needs `bounds.min.y < 1`, so a hung piece is not a floor-standing occluder;
  - a new scene test checks that every records-vault-full lamp has an anchor, a light and an index range.
- **Not done:** forge-sync was not run, at the main agent's request. Game work is needed: the fade itself (iso-renderer). Until then the stubs draw opaque.
