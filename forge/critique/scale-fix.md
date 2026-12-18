# Scale fix (2026-12-18)

From the 3D critic round 1 (team/critique/3d-r1/REPORT.md, S1-S3 and W6). For the main agent to record in DECISIONS.md.

## 1. Characters at 1.70 m

| | Before | After |
|---|---|---|
| Standing height (player / guard with cap / civilian) | 1.912 / 1.918 / 1.918 m | 1.699 / 1.705 / 1.705 m |
| Head (neck joint to crown) | 0.44 m, 23% of height (about 4.4 heads) | 0.39 m, 23% (unchanged ratio) |
| Shoulders | about 0.56 m | about 0.50 m |
| Hip joint | 0.95 m | 0.84 m |
| Door height / character | 2.07 / 1.92 = 1.08 | 2.20 / 1.70 = 1.29 |

**Decision: uniform scale 0.889, no head trim.**
- The owner's complaint is absolute size against the world, and a uniform scale fixes that alone.
- At about 4.4 heads the body sits in the stylised band for small on-screen figures:
  - chibi is 2-3 heads and semi-chibi 3-4 (Pixune, "What is Chibi Art Style?");
  - 2D sprites plan on 4 heads, and 6-7 heads needs a closer camera to read (DX Town art-style notes);
  - at a distance, silhouette and colour do most of the work, and the head and face carry the read (Unity, "How to design a recognizable character").
- Players push back on heads that look like bobble-heads (Destructoid on Expedition 33), but our head share is unchanged and only the absolute size drops.
- A trim would cost a second Blender reshape and re-tune the clearance tests for a gain the scale already gives. If the owner still finds the head big after the demo, the next knob is `proportions` head 1.45 to 1.35 in bases/ubc-chunky.json.

**How the scale works:**
- `rigs/humanoid-v2.json` holds the shipped size and `bodyScale: 0.889`. The schema has the new field; `tools/make-rig-v2.mjs` has `BODY_SCALE`.
- Every generator authors at the old size and scales on write. `engine/skeleton.mjs` holds `authoringRig` and `scaleClip`. A uniform scale about the floor origin leaves every rotation unchanged, so foot locks, arm IK and the stride maths hold by construction.
- The character build fits the body, role props and sockets at the authoring size, and Blender scales the finished character (`job.scale`, `bls()` in build_character.py).
- The manifest scales sockets, footprint and the physics capsule (radius 0.27 becomes 0.24, height 1.64).
- `clips-imported/` was re-cleaned from the raw takes at the new size (`retarget-clean`). `style_crouch_idle` and `style_dark_idle` are skipped by retarget-clean ("no full left-foot cycle"), so they were scaled once in place. `retarget.py` un-scales the rig, so raw takes stay at the authoring size.
- Tests with absolute heights now multiply by `bodyScale`: keyclips strike, caught, use_high and pickup; the pose torch carry; the character socket check. The speed-band step limit uses a height of 1.70. The stale keyclips `guard.walk` 1.875 is now 0.9375.

**Gait speeds (coordinator: near rate 1.0 at the fixed game speeds).** The game-tied gaits are authored at the game speed (`ship`), which makes the stride about 12% longer for the leg. Feet re-lock at 0 mm.

| Game gait | Game m/s | Clip | Clip m/s (was) | Rate | Effective spm, step |
|---|---|---|---|---|---|
| player.crouch | 0.78 | crouch_walk | 0.800 (0.90) | 0.977 | 98, 0.48 m |
| player.sneak | 1.41 | sneak_fast | 1.406 (1.406) | 1.000 | 129, 0.66 m |
| player.walk | 1.72 | walk_player | 1.719 (2.00) | 1.000 | 138, 0.74 m |
| player.run / guard.run | 3.44 | run | 3.4375 (3.4375), 21 frames (was 22) | 1.000 | 171, 1.20 m |
| guard.walk | 0.94 | walk_guard | 0.9375 | 1.000 | 103, 0.55 m |
| guard.cautious | 0.47 | walk_cautious | 0.469 | 1.000 | 90, 0.31 m |
| civilian.walk | 1.56 | walk | 1.5625 (1.35), 28 frames (was 32) | 1.000 | 129, 0.73 m |
| civilian.run | 3.13 | jog | 2.85 (3.03) | 1.096 | 172, 1.09 m |
| player.drag | 0.94 | drag_body | 0.9375 | 1.000 | 124, 0.45 m |

- The jog is not at 3.125 because its stop clips can't reach at that stride (two-bone IK refused). At 2.85 it plays at 1.10, inside the 140-175 spm jog band.
- Other clips scale uniformly: sneak 0.534, walk_brisk 1.867, and every key clip's root deltas.
- **Game-side, after the forge sync:** set `ISO_DEV.charScale` (the S1 trial in game/apps/web/src/iso/anim-chars.ts) back to 1, or the characters shrink twice. The driver reads speeds and rates from the manifest.

## 2. Doors: leaf 0.90 x 2.20 m in the 1 m tile

- door.basic, door.frame and door.leaf:
  - 0.90 x 2.20 m leaf;
  - 10 mm gaps;
  - 40 mm casings at ±0.48 m (outer face on the grid points);
  - head at 2.21-2.25 m;
  - header wall to 2.78 m and cap to 2.80 m.
- The reader is now on the casing face; the hinge socket is at -0.45.
- The trade-off:
  - The old 0.875 m gap came from wall.end running 0.0625 m past the grid point into the door gap. A 0.90 m leaf can't fit in that gap.
  - **Chosen:** a new `wall.end.door` piece, flush at the grid point. map-to-scene picks it where the end faces a door edge (mapping `walls.endDoor`), and keeps wall.end for free ends. c1-l3 now has 4 of them and c1-l2 has 24.
  - **Clear opening:** 0.92 m between the casings, about 0.88 m past the open leaf.
  - **Standard:** ADA 404.2.3 asks for 815 mm clear, which a 36 in (914 mm) leaf gives (US Access Board, Chapter 4; 521 CMR 26.5).
  - **Rejected:** a thinner frame inside the old gap. It would need 0.86 m or narrower.
- The vault (1.9 m clear opening, 2.25 m slab), the shutter (4 m, 2.5 m guides) and the chain gate are already above the new door in both directions. They are left as they are, and now meet flush wall ends.

## 3. Van: 5.0 x 2.1 x 2.45 m

- vehicle.van:
  - body 4.8 m plus bumpers, 1.9 m body width;
  - wheels at a 3.15 m wheelbase;
  - mirrors and hubcaps reach ±1.05 m;
  - roof at 2.45 m;
  - a cab windscreen at about 31°.
- The manifest footprint is `{ w: 2.1, d: 5, h: 2.45 }`: a 5x2-tile slot, with the mirrors 5 cm over each side.
- van.doors is rebuilt for the 1.9 m rear: two leaves of 0.92 x 1.80 m.
- **Map pass needed (game):**
  - c1-l3 still gives the van a 4x3 slot (mapping `vehicle.van.footprint [4, 3]`).
  - The 5 m van centred in it overhangs 0.5 m at each end.
  - The exit van.doors prop at x 7.5 now sits inside the van's rear, so only the van's own rear shows.
  - The fix is a 5x2 slot, with the doors placed on the new rear.

## 4. Perf: c1-l3 desk-room view

| Count (forge per-view estimate, game camera, 2 shadow lights) | Before | After |
|---|---|---|
| Desk view, every node counted (cut pieces too) | 393 main, 695 total | 399 main, 684 total |
| Desk view at the default cut (walls-down: low band and the focus room's cut nodes hidden) | n/a | 285 main, **466 total** |
| Worst c1-l3 view | 695 (room:desk) | 466 |

- The ruler: `engine/scene-budget.mjs` now models the default cut policy, as `applyCut` does in the viewer and the game, and inherits `castShadow` down the tree as they do.
  - It used to count 125 wall-band primitives that walls-down never draws, in the main pass and in the moon pass.
  - The 669 the critic measured in the game already excluded them. That figure is mostly characters: 10-14 primitives each, drawn as body, hull and rim, plus shadow.
- The real cut, about 11 draws: a shadow-caster cull. Props under 0.45 m (papers, mugs, notes, binders) no longer cast. Their moon shadows are a few pixels at game zoom.
- Viewer-measured (three.js, walk mode in the cage/desk shot): 381 before, 366 after.
- **Next big cut, not done:** merge each character's materials into 2-3 primitives (vertex colour by finish). With body, hull, rim and shadow, that is about 40 draws per character in the game.
  - Caveat: the body value lift sets emissive from `material.color`, which becomes white under vertex colour. The lift has to move to the vertex colour first.
  - Size: M, forge and game.
- c1-l2-full's worst view is 668 at the default cut. It was out of this brief.

## Shots

`previews/_scale_{before,after}_{door_desk,van,door}.png`:
- The walked player in records-vault-full under the walk-mode game camera.
- The door shot is the open stair door. The walls-down cut leaves only its stub, so the door/character ratio is easier to read from the numbers above.
- `viewer/walk-mode.js` has a new `teleport(x, z, yawDeg, zoom)` for scripted stills.

## Not done

- The hub props were not exported, by brief: no new hub files, and export-hub.mjs would add `wall.end.door`. So the hub's door and van entries in the props list keep the old size, while the scenes in the hub show the new ones.
- `game/tools/forge-sync.mjs` has not run, since game/ is out of scope.
