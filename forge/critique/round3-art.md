# asset-forge critique, round 3: art, style and game fit

Critic: blunt art, style and game-fit critic, round 3, 2026-12-17. Scope: re-check every A2 and AI2 item, then judge the game view for real on the new scene `records-vault-night` (`scenes/records-vault-night.json`, `out/scenes/records-vault-night.glb`), plus `tools/readability/room.html`. Judged against `llm-stealth/migration/art-direction.md`.

Evidence: shots in `critique/shots-art3/`, numbers in `critique/shots-art3/_stats.json`.

- **Scene shots** come from a small harness, `critique/shots-art3/_harness-scene.html`. It loads the scene `.glb` through `viewer/scene-player.js` (Three r187 GLTFLoader, the scene's own lights, preset and cameras, as the viewer does). It adds: per-character masks (visible pixels at the camera, local contrast, saturated share), floor luminance samples at fixed world points, light multipliers, simulated cuts and an x-ray mock.
- **Game camera** is the scene's own `game` camera at 1920×1080, so 1 m is about 76 px.
- **Two sets.** `01`-`11` are the scene **as shipped**. `12`-`16` and `x2-*` are the same scene with one byte-level patch in the harness: `extras.pivot` renamed so Three does not misread it (A3-1). Without that patch you can't judge the scene, because every door is missing.
- **Room shots** `r-*` are `tools/readability/room.html` at its own settings, rendered by my script into this folder (not `previews/`).

## 1. Verdict

**Score: 6/10** (round 1: 5, round 2: 6).

**Assets: up.** These round-2 items are real at game zoom:

- light wall caps on cut stubs;
- the trim (skirting, wainscot, rail, coping);
- the bevels and the baked shading;
- the rose guard and the lavender civilian;
- the grounded objective marker;
- floor decals that show;
- the vault ticks and the locked badges.

The props now look like one kit, and the guard reads instantly by his cap.

**Scene: down.** As a stealth game view, the scene fails its first job.

1. **Every door, leaf and hatch is missing in the scene.** The forge writes `extras.pivot: "slab"`. Three r187's GLTFLoader treats `userData.pivot` as its own GLTFExporter pivot array, subtracts `"slab"[0]` from the node position and gets NaN. So the time-lock vault door is an empty frame (11a, 11b). The hiding locker and cabinet have no doors, and the propped door has no leaf. The game vendors the same r187 (`game/apps/web/src/iso/vendor/three.core.js`), so moving the game to GLTFLoader, which round 2 recommended, breaks every door in the game too.
2. **At the game camera you can't find the player: 0 of 2,847 player pixels are visible.** The two hide spots are hidden too. The scene cuts a fixed "south and east" wall set. But the anteroom's east wall is also the vault's west wall, and the corridor's north wall is also the passage's south wall. Both stand at 2.8 m between the camera and the player's room (12, 12b).
3. **Even uncovered, the player is a dark hole.** Michelson contrast is -0.49 against the local floor, and the green is 7% of the figure (14).
4. **The night is darker than the art direction allows.** The unlit passage is 13% of a pool-lit floor and the vault 2%; the target is about 33%.

Fix A3-1 to A3-4 and the scene becomes good. Shot `x2-amb4lamp15.png` (pivot patch, the anteroom's east wall cut, ambient ×4, lamps ×1.5) already reads as a night stealth level. You find the player next to the locker, the guard's torch and cone point at the vault door, and the mood stays cool and dark.

## 2. Re-verification of round 2

| id | status | evidence |
|---|---|---|
| A2-1 floor height | **Fixed** | `r-decals`: footprints, pools, rings, chevrons and cones show in both rows. The note and ledger read on the scene floor (12). `conventions.floorTop: 0`. |
| A2-2 player is a hole | **Half** | Up close the hoodie is a lifted grey with a muted green crown, and it reads (14b, `r-office-close-cut`). At game zoom under the night preset it is still darker than its floor: Michelson -0.49 unoccluded, green 6.9% of its pixels (14). The `rubber` slot (L 0.007) still covers 2,778 triangles. See A3-3. |
| A2-3 role value and colour | **Fixed** | The guard has a rose crown and shoulder boards with a dark brim; the brim no longer looks like a blindfold (03b). The civilian shirt went from L 0.237 to 0.119, so the civilian no longer outshines anything. Under the warm lamp the lavender reads blue-violet (03b), which is acceptable. |
| A2-4 cut stubs | **Fixed** | `wall.cap` light lines run along every cut stub at the game camera (12). The taped locker keeps its X and "14" on the stub (`r-signals-cut`). |
| A2-5 `server.rack.hi` | **Fixed** | It has a cut and a proxy, and the scene draws the flat proxy in `iso` form. |
| A2-6 objective anchor | **Fixed** | Ring, stem and diamond sit at 0.65 m. In the scene it is the clearest object in the frame (12). |
| A2-7 states from above | **Half** | The door row reads: locked magenta badge, vault lintel and ticks violet to light (`r-doors-night`). In the scene, the vault door's lintel bar, ticks, dial and badge all face the anteroom, away from the camera, so the camera sees a blank slab (12, 14b). See A3-8. The padlock attachment is not placed in any shot. |
| A2-8 light units | **Half** | Candela and lux are in the data. But there are now two "night" presets that disagree (A3-5). |
| A2-9 view cone | **Half** | The recipe is data only. In the scene the cone crosses the vault's west wall and the racks (12), and at t = 2 the fan and the beam hang over the void outside the cut corridor wall (01-t2). See A3-7. |
| A2-10 takedown burst | **Fixed** | The puffs no longer read as cobbles (`r-decals`). At rest it is still a ring of dots, which is minor. |
| A2-11 ghost | **Half** | It is dimmer but still a pill (`r-office-close-cut`, right). |
| A2-12 honest harness | **Half** | `room.html` now poses characters, draws effects through the player, keeps emissive at 1 and uses the presets. It has no contrast or role-share pass rules, and nothing tests scenes. That is how A3-1 and A3-2 shipped. |
| A2-13 hood "cat ears" | **Fixed** | Soft hood, falling back (14b). |
| A2-14 signal gaps | **Fixed** | Manifest: printer and vending machine are lure, van is hide, vault is locked, lift and stair are use. |
| A1-18 stale per-state files | **Not fixed** | `out/cabinet.hide.open.glb` and the others are still there. |
| AI2-1 faction masses | Fixed (guard, civilian), half (player) | 03b; 14. |
| AI2-2 cut-safe rule | Fixed | `r-signals-cut`; 12. |
| AI2-3 floor contract | Fixed | |
| AI2-4 cone occlusion recipe | Half | Data only (A3-7). |
| AI2-5 top-view states | Half | One-sided (A3-8). |
| AI2-6 honest room | Half | No pass rules, no scene test. |
| AI2-7 dressing pack | Not done | The anteroom holds one chair and one note (12). |
| AI2-8 night preset as data | Half | Two presets (A3-5). |

**Checked and fine at game zoom:**

- **Wall trim** (skirting, two-tone wainscot, rail, seams, coping): reads cleanly and gives the walls scale (13, 14b).
- **Bevel highlights** on desks, racks, the locker and door frames: catch the lamp light without noise.
- **Floor tile and plank layouts:** visible, not busy.
- **Cut-wall caps:** draw the plan's wall line.
- **Racks:** blue LED glow plus edge lights read as "server" at a glance.
- **Characters' scale against props:** right.

## 3. Findings

Severity: Critical / High / Med / Low. Size: S (under 2 h), M (half a day), L (more).

| id | finding | evidence | fix | sev | size |
|---|---|---|---|---|---|
| A3-1 | **`extras.pivot` collides with Three r187's GLTFLoader, so every pivot part vanishes.** GLTFLoader line ~4392 reads `node.userData.pivot` as GLTFExporter's pivot vector. It subtracts `"slab"[0]` from the position (NaN) and zeroes the first child. In the scene that removes 57 nodes, including:<br>• the vault slab, wheel and pointer;<br>• every door leaf;<br>• the locker and cabinet doors.<br>The asset viewer uses its own loader, so previews look fine. The viewer's scene code already works around "NaN bounds" (`loadScene`), which hid the cause. The game's iso vendor is r187, so switching the game to GLTFLoader breaks every door there too. | 09 and 11a/11b (empty vault frame, player seen through it) against 13 and 13b (patched). Node probe: `door_vault-slab` position NaN at rest, with no animation applied. | Namespace the forge's extras: `extras.forge = { pivot, node, socket, ... }`, or at least `forgePivot`. Bump the manifest contract. Extend `validate/consumer.test.mjs`: after GLTFLoader, every node's world matrix must be finite and every placed instance's bounds must match the manifest footprint. Remove the NaN workaround in the viewer so the next such bug shows. | Critical | S |
| A3-2 | **Static cut-away hides the player and both hide spots at the game camera.** The scene cuts south and east walls. But `wall_vault_w1` (x 30, z 1-4) and the vault door are the anteroom's camera-side wall, and `wall_corridor_n` is the passage's camera-side wall. At 35° a 2.8 m wall hides about 4 m of floor behind it. Results:<br>• the crouched player: 0 px visible (patched) or 53%, seen through the empty door frame (shipped);<br>• `locker_ante`: hidden;<br>• `cabinet_passage` and the whole dark service passage: mostly hidden.<br>A level built around "crouch by the hide spot" shows neither the player nor the hide spot. | 12 and 12b (player 0/2,847 px). 14 (east wall and door cut: 2,464 px). 07 (the game's 0.6 height squash only lets the head peek over). | Cut by focus room, not by compass. The scene, and the game later, list each room's camera-side walls, including shared ones, and cut the set for the rooms of interest (the player's room plus the room under the cursor). Add an x-ray silhouette for characters behind any occluder (mock: 15, 15b). Add a scene test: the player's visible pixels at the game camera are at least 60% of their unoccluded pixels at sampled loop times unless the player is `hidden`. | High | M |
| A3-3 | **The player still reads as a hole under the night light.** Uncovered at game zoom:<br>• player mean luminance 0.021 against 0.061 around them (Michelson -0.49);<br>• saturated pixels 6.9% of the figure;<br>• under the viewer's neutral rig still -0.22.<br>The lifted `char.thief` (0.07) is right, but `rubber` (0.007, 2,778 triangles) and `char.thief.dark` (0.042) pull the figure under the floor. The art direction asks for a "dark body with a bright role rim", and there is no rim. | 14, 14b, `x2-*` stats. | Lift `rubber` on the player to about `char.thief.dark`. Ship the rim as data: `extras.outline: "role.player"` per character, for the game's outline pass, plus an optional thin Fresnel emissive band in the role hue for engines without one. Add a lint: player Michelson ≥ +0.15 or role-rim pixels ≥ 15% at game zoom. | High | S-M |
| A3-4 | **The night crushes the darks below the art direction's one-third rule.** Floor luminance at the game camera:<br>• anteroom pool 0.082;<br>• dark passage 0.011 (13%);<br>• vault floor 0.0016 (2%);<br>• vault aisle 0.0003, which is black.<br>The vault, the objective room, is a black box lit only by the rack glow, so the route to the ledger is invisible apart from the marker. | 12, 12c (grey), `_stats.json` samples. | Raise the preset's ambient from 1.2 to about 4-5 lx and the lamps ×1.5. `x2-amb4lamp15`: passage 18% of pool, frame spread 0.53, player contrast -0.31, still a night. Give the vault a weak cool fill (a low 6-10 cd point light, or ambient). Lint at the game camera: unlit floor ≥ 0.25 × pool floor. | High | S |
| A3-5 | **Two "night" presets disagree.** `lights/night.json`: hemisphere 0.55, moon 0.5 lx, shadows. `scenes/lighting/night.json`: ambient 1.2 lx, moon 0.8 lx, a different schema. The readability room and the scene therefore render different nights, and "the same night for the viewer, this room and the game" is no longer true. | Both files. | Keep one preset and one schema, and have scenes reference `lights/night.json`. | Med | S |
| A3-6 | **The brightest large thing on screen is a wall.** The cage and corridor lamps sit about 0.5 m from the corridor's north wall and blow it to near-white (12 top-left, 12c). The baked `COLOR_0` gradient also makes every wall lighter toward the top. On 2.8 m back walls that pulls the eye up and away from the floor, where play happens. | 12, 12c, 13. | Walls: invert the height gradient for kit walls (lightest at the wainscot rail, darker toward the coping, keep the cap line light). Lamps: a placement rule (at least 1 m from a wall) or a scene lint on wall luminance near lamps. | Med | S |
| A3-7 | **The view cone and the torch beam pass through walls, doors and off the map.** In the scene:<br>• the cone fan lies across the vault interior behind a closed time-lock door (12);<br>• the beam's translucent cylinder sits inside the vault (12, 14b);<br>• at t = 2 the fan and the beam hang over the void outside the corridor's cut wall (01-t2).<br>Art direction: "clipped by walls, full only where the guard really sees". For a demo scene this misinforms: it says the guard can see into the vault. | 01-t2, 12, 14b. | For static scenes, have the exporter bake the cone as a ray fan clipped against the scene's walls and doors at each patrol key, or clip it to the floor polygon at least. The game keeps the shadow-map recipe. Clip the beam mesh at the first wall hit. | Med | M |
| A3-8 | **Door state cues are one-sided.** The vault door's lintel bar, 12 ticks, dial, wheel and `sig_locked` badge are all on the front (local +Z). Placed facing the anteroom, the camera sees a blank dark slab, so "locked, time-lock" does not read. Any door whose front faces away from the fixed camera has the same problem. | 12, 13b against `r-doors-night`. | Put the state colour on surfaces the camera always sees: the lintel cap, the leaf's top edge and a badge on both sides. Or mirror the lintel bar to the back. Lint: every `materialStates` slot has at least one up-facing face. | Med | S |
| A3-9 | **Tall props in the middle of a room hide the floor.** The two 2.3 m rack rows hide the aisle between them (luminance 0.0003), and the south row is not cut. | 12, 08. | Extend the focus-room cut to tall props in the focus room (cut, or a dither fade when a character or the cursor is behind one). Scenes: cut the camera-side rack row by default. | Med | S |
| A3-10 | **Characters against props: fits at game zoom, clashes up close.** At 76 px per metre the smooth CC0-based bodies sit fine with the bevelled kit: same scale, palette and lighting. In the close camera, textured eyes and realistic faces next to flat props still look like two products (04, 11a). | 04, 11a, 14b. | Leave it for now. If close-ups matter (photo mode), flatten face shading (no eye texture past about 5 m, flat skin). | Low | M |
| A3-11 | **The rooms read as a test map.** The anteroom has a chair and a note; the vault has racks, one shelf and the ledger. There is no desk lamp, signage, clutter or rug, so nothing says "records basement". | 12. | Dressing pack (AI2-7, still open). | Low | M |
| A3-12 | **Small staging slips.** The archivist "works late" standing, with no chair, behind a monitor that faces away from him (03b). The anteroom's `fabric.teal` chair is the most saturated prop in the room, near the cyan family the signals use (12). | 03b, 12. | Add a chair and turn the monitor. Use a neutral fabric variant for chairs in signal-heavy rooms. | Low | S |

Not a finding: I tested whether cut walls leak lamp light into the next room. With only `lamp_ante` on, the vault floor beyond the cut stub gets 2% of the anteroom pool (16, 16b), which is negligible.

## 4. Improvements

| id | what | inspired by | fit with this forge | effort | impact |
|---|---|---|---|---|---|
| AI3-1 | **Focus-room cut-away plus character x-ray.** Rooms know their camera-side walls, shared ones included. The focus rooms are cut. Characters behind any occluder draw as a flat role-colour silhouette (depth test "greater", no depth write). Mock: 15 and 15b. | Isometric stealth practice: Shadow Tactics and Desperados III keep units readable behind buildings [memory; I did not find a developer source]. The Sims cutaway modes (round 1). Stencil silhouettes in GDQuest and Godot (round 2 sources). | Scene schema: a `rooms[]` with wall lists and a `focus`. The x-ray is a game or viewer pass, and the forge ships the role colour as `extras.outline`. | M | High |
| AI3-2 | **Night targets, not just night values.** Lint the scene at the game camera:<br>• unlit floor ≥ 0.25 × pool floor;<br>• frame p10 ≥ 0.06 and p90 ≥ 0.6;<br>• player and guard contrast \|M\| ≥ 0.25;<br>• role-hue share ≥ 10%. | Clint Hocking (Splinter Cell) on modern lighting hurting stealth readability (PC Gamer, gamedev.net). Shadow Tactics as "a game of almost perfect information" (Game Developer deep dive). | Lift `_harness-scene.html`'s masks and samples into `validate/`, and run it on every scene. | S | High |
| AI3-3 | **Role rim as data.** Each character carries an outline colour (`role.*`) and an optional thin emissive rim band. The game draws an outline, and engines without one get the band. | Art direction ("dark body with a bright role rim"). Shadow Gambit's one-colour faction read (dev diary #3, round 2). | Character spec field plus one material slot. | S | High |
| AI3-4 | **Two-sided and top-face state cues.** Every state colour has a face the fixed camera always sees: lintel cap, leaf top edge, badges on both sides. | Hitman GO's board read from above (round 1). Monument Valley: the plane facing the camera carries the information, and tops are the lightest planes [memory]. | Spec convention plus a lint over `materialStates`. | S | Med |
| AI3-5 | **Wall value for an iso camera.** Light rail, darker upper wall, light cap line. Lamps kept off the walls. | KayKit City Builder and Kenney Building Kit: mid-value walls with light trims (round 2 visual sources). | Swap the shading gradient for class `kit` walls only. | S | Med |
| AI3-6 | **Baked clipped cone for static scenes.** The exporter ray-casts the fan against the scene's walls and doors and writes the clipped fan per patrol key. | Shadow Tactics' wall-clipped cones (round 2 source). | The exporter already knows walls and patrols. | M | Med |
| AI3-7 | **Dressing pack** (carried over): desk lamp as a pool source, wall clock, binders, boxes, exit sign, notice board, room-name floor stencils. | Kenney Furniture Kit (CC0) as the checklist. | Item budget. | M | Med |

**The brightness spread** (owner's question: 0.29 against the packs' 0.60-0.69). Three things:

1. **The 0.29 measures something else.** It is the office under neutral light. The same metric (HSV value p10-p90 of non-background pixels) on `records-vault-night` gives:
   - 0.36 under neutral light;
   - 0.455 under its night.
2. **The packs' 0.60-0.69 are daylight store shots**, so they are the wrong target for a night frame.
3. **What closes most of the gap is light, not palette.**

| light change | spread | dark:lit (passage) |
|---|---|---|
| ambient ×4 + lamps ×1.5 | 0.53 | 18% |
| ambient ×5 + lamps ×2 | 0.58 | 20% |

Both changes keep the frame visibly a night (`x2-amb4lamp15`). The rest comes from:

- lifting the darkest character slots (A3-3);
- keeping walls from being the brightest planes (A3-6);
- dressing with a few light accents: paper, signage, desk lamps (AI3-7).

Set the night target as AI3-2, not 0.6.

## 5. Owner questions

1. **Rename `extras.pivot` to a namespaced `extras.forge.*` (a contract change)?** Recommendation: yes, now. It is the reason every door is missing in Three, and the game uses the same Three version (A3-1).
2. **Cut-away by focus room (player's room plus cursor room), plus x-ray silhouettes for characters behind walls?** Recommendation: yes. A compass-based cut can't work in stacked rooms: today the player and both hide spots are invisible (A3-2, shot 15).
3. **Brighten the night: ambient about 4-5 lx, lamps ×1.5, a cool fill in the vault?** Recommendation: yes. It meets the one-third rule better and keeps the mood (A3-4, `x2-amb4lamp15`).
4. **Replace the "0.60-0.69 like the packs" goal with a night target at the game camera (spread ≥ 0.5, dark:lit ≥ 0.25, character contrast ≥ 0.25)?** Recommendation: yes. Daylight store shots are the wrong yardstick.
5. **Player rim: game-side outline pass, or a baked emissive rim in the forge?** Recommendation: outline in the game, with the forge shipping the colour as data and a thin emissive band as a fallback (A3-3).
6. **Clip the view cone in exported scenes (baked ray fan), or hide the cone in scenes until the game clips it?** Recommendation: bake the clipped fan. The demo should show what the guard really sees (A3-7).
7. **Delete the stale per-state files?** Recommendation: yes. Still open since round 1.

## 6. Top 5

1. **A3-1:** namespace `extras.pivot`, plus a finite-transform and footprint check through GLTFLoader. One small change brings back every door, hatch and vault slab, in the viewer, on the hub and in a future game loader.
2. **A3-2, A3-9, AI3-1:** focus-room cut-away (walls and tall props) and a character x-ray, with a scene test that the player is visible.
3. **A3-4, A3-5, A3-6, AI3-2:** one night preset with brighter darks (about a third of lit), a cool fill in the vault, walls that don't outshine the floor, and night targets as a lint.
4. **A3-3, AI3-3:** a player that reads at night: lift the `rubber` slot, a role rim or outline as data, and a contrast lint.
5. **A3-7, A3-8, AI3-4:** cones and beams clipped in scenes, and door states readable from the camera side (lintel cap, leaf top, two-sided badges).

## Shots

As shipped (pivots broken):

- `01-game-t2`, `01-game-t11.7`: the game camera at two loop times.
- `02-game-grey-t11.7`: greyscale.
- `03-player-zoom3x-t11.7`: the player seen through the empty vault frame.
- `03b-guard-civ-zoom3x-t2`: guard and civilian, 3× crop.
- `04-close-t11.7`: the scene's `close` camera.
- `06-game-neutral`: the viewer's neutral rig.
- `07-squash06`: the game's 0.6 height squash.
- `08-vault-zoom`: the vault.
- `09-doors-zoom`: door leaves missing.
- `10a`, `10b`: torch only; the beam lights the vault through the missing door.
- `10c`: anteroom lamp only.
- `11a`, `11b`: the vault door from both sides, an empty frame.
- `x-mix`: an early light test.

Pivot-patched:

- `12-fixed-game-t11.7`, `12b-fixed-game-t2`: the player is hidden.
- `12c-fixed-game-grey-t11.7`: greyscale.
- `13-fixed-doors-zoom-t2`, `13b-fixed-vaultdoor-from-ante`: doors back.
- `14-cut-w1-game-t11.7`, `14b-cut-w1-zoom3x-t11.7`: the anteroom's east wall cut.
- `15-xray-game-t11.7`, `15b-xray-zoom3x-t11.7`: x-ray mock.
- `05`, `05b`: torch only; it now stops at the door.
- `16`, `16b`: lamp-leak test (negligible).
- `x2-amb4lamp15`: the proposed night.

Readability room:

- `r-doors-night`, `r-signals-cut`, `r-decals`, `r-office-close-cut`, `r-office-sil-cut`, `r-corridor-night`.

Harness: `_harness-scene.html` (load with `?fixpivot=1` for the patch). Numbers: `_stats.json`.

## Sources (read 2026-12-17; 4 searches)

- Three.js GLTFLoader r187 source, vendored at `viewer/vendor/GLTFLoader.js` lines 4390-4410 (pivot reconstruction from `userData.pivot`). Background on extras becoming userData: https://github.com/mrdoob/three.js/issues/18445 ; https://threejs.org/docs/pages/GLTFLoader.html
- Shadow Tactics detection deep dive ("almost perfect information", one view cone at a time): https://gamedeveloper.com/design/game-design-deep-dive-dynamic-detection-in-i-shadow-tactics-i-
- Clint Hocking on modern lighting and stealth readability: https://pcgamer.com/games/sim/the-director-of-the-best-splinter-cell-game-reckons-that-modern-lighting-engines-are-making-stealth-games-so-much-harder-to-read ; https://gamedev.net/news/3499-splinter-cell-designer-says-modern-lighting-has-made-stealth-games-harder-to/
- Desperados III line-of-sight striping (partial view areas): https://www.gamepressure.com/desperados-iii/exploration-and-sneaking/zdd045
- Round 2 sources still used: Shadow Gambit dev diary #3, the Shadow Tactics cone recipe, GDQuest and Godot stencil silhouettes, and the KayKit and Kenney packs.

Not verified: no developer source was found for how Desperados III or Shadow Gambit show characters behind buildings or cut interiors (two searches). The x-ray recommendation rests on genre practice [memory] and the stencil tutorials. Monument Valley's plane-value rule is [memory].
