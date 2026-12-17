# 3D switch, step 1: loader and static level (handoff)

Status 2026-12-17: c1-l3 (Records Vault) draws the forge set `records-vault-full` in the game's iso view (F3, or `?view=iso`), running the real sim. The 2D view is still the debug view, and layer 0 is untouched.

Shots:
- `3d-step1-game-c1-l3.png`: the game at 1920x1080 on SwiftShader.
- `3d-step1-side-by-side.png`: the game next to `forge/previews/_r4_after_records-vault-full-game.png`.
- `3d-step1-2d-debug.png`: F3 back to the 2D view.

## What changed

- **Loader:** Three r187's standard `GLTFLoader` is vendored from `forge/viewer/vendor` (byte-identical Three build) into `game/apps/web/src/iso/vendor/`, with `BufferGeometryUtils.js`, `SkeletonUtils.js` and a loose `GLTFLoader.d.ts`. It reads:
  - normalised 8/16-bit `COLOR_0` (sets `vertexColors`);
  - quantised accessors (KHR_mesh_quantization, normalised SHORT and so on);
  - `extras` into `userData` (so `userData.forge.*` holds sockets, pivots, entityId, cut flags and shadow flags);
  - KHR_lights_punctual.
- **Hand parser gone:** `iso/forge.ts` no longer has its hand-written top-mesh parser. `ForgeLib` parses each prop with GLTFLoader and clones the whole glTF scene, so props now carry their vertex colours. `forge-map.json` still maps sprites to forge models for levels without a set, and it gained `sets` (level id to set file).
- **Set module:** `iso/set-scene.ts` holds `ForgeSet`, the runtime rules from `forge/viewer/scene-player.js`:
  - walls-down plus the focus-room cut;
  - the moon's shadow box fitted to the focus room + `shadowFit.margin`;
  - the fixed pool of 8 lamps nearest the player, re-ranked only when the focus room changes;
  - vfx material blending;
  - the hemisphere fill from `extras.forge.lighting.ambient`.

  It also holds the pure `collectSetNodes` and `bindEntities`.
- **Sync:** `game/tools/forge-sync.mjs` also copies each set listed in `forge-map.json` `sets`, checking its sha256 against `scenes.json`.
- **Draw path:** with a set bound, the map-built floor, walls, old lamp rig and post chain step aside. The renderer draws direct with ACES at the set's exposure and background, because the set has baked AO in `COLOR_0`. Levels without a set are unchanged.

## Binding

- The game names come from `session.nameOf(id)`, passed in through `IsoView.bindSim({ level, nameOf })` in `demo.ts`. A set node binds when `extras.forge.entityId === name`.
- Lamps have no entityId in the set. They bind through their light's `extras.forge.for`, the placement instance, which is the map id with `_` for `-` (`lamp-cross-w` to `lamp_cross_w`).
- Binding runs once per map object, so a restart, rewind or level change binds again.
- **c1-l3 counts:** 48 named map entities.
  - 41 bound: all 29 set entity ids plus 12 lamps through their lights. 0 set ids are orphaned.
  - 7 unbound:
    - player-start: a marker;
    - the 3 guards and civ-driver: characters, drawn by the game;
    - lamp-vault-1 and lamp-vault-2: the set has no light for them (a forge gap, below).
- **Per frame, for each bound entity:**
  - **Door-like (edge) entities:** `active === false` blends the pivots from the manifest's `states.closed` to `states.open` (doors, vault slab, shutter curtain, gate leaves).
  - **Material states:** chosen as open, else locked, else unlocked. They are applied only if the asset's `materialStates` has that key, and the entity gets its own material copies first.
  - **Lamps:** `light.on` sets the set light's intensity (0 when off, so the lit count never changes) and hides the lamp's floor-pool stand-in.
  - **Visibility:** an entity that leaves the view (a pickup taken) hides its node.
  - **Movement:** a sim move or turn (the van) shifts the node by the same delta.
  - **Current objectives:** get a pulsing floor ring.
- Non-character entities that existed at bind time are drawn by the set, never twice. Anything spawned later keeps the old box or forge-prop path.
- Characters keep the current capsule stand-ins.

## Public functions (IsoRenderer, `iso/iso-renderer.ts`)

Get the renderer from `IsoView`, through `iso.renderer` (after the view has been on once) or `await iso.whenReady()`.

| Function | Returns |
|---|---|
| `sceneRoot()` | the Three `Scene` |
| `setRoot()` | the bound set's root `Object3D`, or undefined (no set, or not bound yet) |
| `characterNode(id: EntityId)` | the group placed at that character's sim position and facing every frame; `userData.body` is the capsule stand-in to hide when a skinned mesh goes in |
| `characterNodes()` | `Map<EntityId, Object3D>` of all drawn characters |
| `boundEntities()` | `ReadonlyMap<name, Bound>`, where `Bound = { name, id, node?, lights[] }` |
| `bindReport()` | `{ bound, unbound, orphans }` |
| `addUpdater(fn)` | a remover function |

## Per-frame updaters

`addUpdater(fn)` registers `fn({ dt, time, frame, renderer })`. It runs every drawn iso frame, after entities, lights, cones and effects are placed and before the render call. The remover it returns takes the updater off again.

The animation driver should hang its mixer step here: find the node with `characterNode(id)`, add the skinned mesh as its child, and hide `userData.body`. Don't set the group's position or rotation; the renderer sets them from the sim each frame.

## Budget and readout

- At most 2 shadow lights while a set is bound: the moon and the nearest guard's torch (`SET_TORCH_SHADOWS = 1`). The torch pool is cut to 2 lights.
- The lamp pool is the set's `lightPool.size` (8).
- A debug corner (bottom right) shows fps, draw calls (shadow passes included), triangles and the CPU time of the render call. It also shows the lit pool, shadow lights, bound and unbound counts and the focus room. It is on in dev builds or with `?isostats`, and the same figures are in `window.__isoStats`. `window.__isoSet` lists bound, unbound and orphan names.
- **SwiftShader (software GL, not a GPU figure):** about 3 fps at 1920x1080, 274 draws, 227k triangles, 8 lamps lit, 1 shadow light (no guard torch in view at start).
  - 274 draws is above the 250 main-view limit, but that count includes the moon's shadow pass, against the 600 limit with shadows.
  - The 11.5 ms rule must be measured on the 780M; SwiftShader's render time is CPU rasterisation and means nothing for it.

## Gaps for the forge

1. `lamp-vault-1` and `lamp-vault-2` have no light or lamp node in `records-vault-full`, so the vault is lit only by the moon and fill.
2. Lamp placements carry no `extras.forge.entityId`, so the game binds them through `for` and a `-`/`_` name rule. An `entityId` on lamp roots and on their lights would remove the rule.
3. No `.set.glb` keeps the map's player-start marker or any character placements. That is fine for the game, but note that set vs map entity counts differ for that reason.
4. Hide spots (cabinets, lockers) have open states, but the sim exposes no "occupied" or "opening" state for the renderer. They stay as the set placed them.

## Not done here (next steps)

- Skinned characters and the animation driver (`iso/anim-driver.ts`, a separate agent).
- The owner's 4 occlusion rules: traces for unknown guards, x-ray outlines and known-only cones. Today the walls-down cut is level-wide and every guard the sim view lists is drawn.
- `c1-l2` has a set too (`scenes/c1-l2-full.set.glb`). Adding `"c1-l2": "scenes/c1-l2-full.set.glb"` to `forge-map.json` `sets` and running forge-sync should be enough, but this is untested.
- The sim light field no longer tints the floor while a set is bound. The set's own lamps give the lit and dark read.
