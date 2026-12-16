# Walls proposal: edge walls (tech lead, 2026-12-16)

Status: proposal only. No engine code changed.

## Summary for the owner

Today a wall fills a whole square of the map grid. Drawn thin, that square shows as a dark strip between rooms, which looks
wrong. It also wastes space: in a small 3x3 room, wall squares take almost half the floor plan.

Recommendation: **walls sit on the lines between squares, not in them.** Two rooms next to each other then share one
thin wall, drawn exactly as thick as it is to bump into (1/8 of a square). Doors sit on those lines too, so a locked door
is just a wall piece that can open. We keep solid squares as well, for pillars, thick outer walls and "nothing here"
areas, and every existing map turns into those solid squares automatically, so nothing breaks.

Cost: four small engine lessons (map format, blocking grid, collision, drawing). Pathfinding, vision, light, sound, doors
and the editor are not built yet, so they get the new form from the start at no extra cost. The recorded game hash
used to catch accidental changes does not move.

## The problem in numbers

- 1 tile = 256 units. Player circle radius 90 (diameter 180 = 0.7 tile). Mover radius is capped at 127.
- `FloorData.walls: TileRect[]` (packages/schema/src/map.ts) expands into a `Uint8Array` per floor in
  `Occupancy` (packages/gameplay-base/src/occupancy.ts). Collision (`collision.ts`) treats each wall tile as a
  256x256 box via `circleHitsTile`.
- Usable floor with one-tile walls: a row of 3x3 rooms repeats every 4 tiles, so 9/16 = 56% of the plan is floor.
  With walls on edges: 100%. For 2x2 rooms: 44% vs 100%. Dense small rooms are exactly where tile walls hurt most.

## Options compared

### A. Edge walls (walls on the lines between tiles), plus solid tiles

Map JSON (schema v3), per floor:

```json
"blocks": [{ "x": 0, "y": 0, "w": 80, "h": 1 }],
"edges":  [{ "x": 3, "y": 5, "len": 4, "axis": "h" }, { "x": 7, "y": 1, "len": 4, "axis": "v", "blocks": "move" }]
```

- `blocks` is today's `walls` renamed: whole solid tiles (pillars, thick outer walls, void).
- An `h` edge lies on grid line y, from x to x+len; a `v` edge on grid line x, from y to y+len. Grid line coordinates
  run 0..w and 0..h. Optional `blocks: "both" | "move" | "sight"` (default both) gives windows (block move, not
  sight) and low railings for free.
- Doors are entities, as now. `door.basic` already says `"snap": "edge"` in content/test-assets/door.basic.json. Rule:
  rot 0 = the h edge at the top of tile `at`, rot 90 = the v edge at its left; footprint `w` = width in tiles along
  the edge. A door must sit on an edge that has no wall run.

Collision: each edge becomes a thin box, the grid line +-16 units (32 thick = 0.125 tile), extended 16 units past both
ends so corners close square. Circle vs box is the same clamp-and-distance test as `circleHitsTile`, so the collision
code generalises from "blocked tiles" to "a list of boxes near the circle" (tiles, solids and edges all become boxes).
Sliding (`moveAxis`, x then y) and corner rolling (`cornerNormal`, nearest box corner) keep their logic. The sub-step
guarantee still holds: a blocked region in move space is at least 32 + 2r wide, more than one sub-step of r. All
values stay integer; box edges are multiples of 16. Clear doorway or corridor width: 256 - 32 = 224 units, player needs
180, so a one-tile corridor still fits.

Occupancy and pathfinding (C06): two byte grids per floor, `h` (w x (h+1)) and `v` ((w+1) x h), about 20 KB per floor
at 100x100. New `edgeBlocked(floor, x, y, axis, kind)` and `canStep(floor, tx, ty, dir)`. A* stays on tiles (10k nodes
at 100x100). Diagonal step allowed only if both L-shaped two-step paths are open, so guards never cut a wall corner.
Door entities get `Solid.shape: "edge"` and are tracked per edge cell exactly like tile solids are tracked per tile
now (sync and rebuild stay comparable through `snapshot`).

Line of sight and vision cones (C09), light (C04): walls are already segments. Rays test against the same 32-unit
boxes as collision, so no "peek through the corner" leaks where two edges meet at a grid point. Visibility polygons
for cones and lights: merge collinear runs (a 100x100 map has a few hundred), sweep by angle using integer cross
products (coordinates up to 25,600 units, products stay below 2^53, exact in JS numbers), no `atan2` in the sim.
Static lights compute their polygon once and again only when a door on their area toggles.

Sound: flood fill over tiles where `canStep` is the connection test; a closed door or wall edge adds attenuation by
edge kind instead of stopping the sound outright. The numbers are a design call (to design).

Editor (C15): a "wall" tool drags along grid lines and snaps to the nearest line within 0.25 tile; a "room" brush can
draw a rect with walls on its perimeter; the door tool snaps to edges (already declared). Saving merges touching
collinear runs and sorts them, so the same drawing always gives the same file and the same content hash.

Multi-floor: edges are per floor, like walls today. Stairs and vents stay tile-based connectors.

Performance at 100x100: a mover touches at most 3x3 tiles, so under about 30 boxes per test; a full step with sub-steps
and binary search is a few thousand integer ops per mover per tick. Fine for 50 movers at a fixed tick.

Determinism: integer units only, boxes gathered in a fixed order (tile row, column, then h before v), no floats in
the sim. Same as the current collision rules.

### B. Sub-tile walls (occupancy at 2x or 4x)

- JSON: walls as rects in half- or quarter-tile cells (`"res": 4`). Migration multiplies each rect by the factor, lossless.
- Collision: the cheapest change, `UNITS_PER_TILE` in collision becomes a cell size (128 or 64), the sub-step argument
  still holds.
- But at 2x a wall is still half a tile thick; only 4x (0.25 tile) looks thin, and then the grid has 16x the cells
  (160k per floor at 100x100). A* either runs on the fine grid (16x nodes) or derives tile-to-tile blocking, which is
  option A computed the hard way.
- Ambiguity everywhere: which quarter row does a wall between two rooms use? Rooms, zones, routes and entities stay in
  whole tiles while walls do not, so room rects never match wall lines exactly. Doors must cover a matching run of
  sub-cells. The editor paints at a resolution the player never sees.
- Vision and light work on a fine grid but must still extract segments for drawing.

### C. Keep tile walls, change only the look

- C1: draw wall tiles as solid filled blocks (dark mass with a lit rim). No engine change, no migration. Honest look
  (what you see is what blocks), but every wall still costs a full tile: the "rooms too big" problem stays, and the
  owner already called this thick.
- C2: draw a thin line in the middle of the wall tile and extend the floor colour into it. The player then stops
  about 0.4 tile short of the drawn wall, guards' sight edges do not match the drawing: dishonest, rejected.
- C3: keep tile walls in the file but collide as a thin centre line. Hidden meaning that every later system
  (pathfinding, sight, sound, editor) would have to repeat; rejected.

### Side by side

| | A edges + blocks | B sub-tile 4x | C1 solid tiles |
|---|---|---|---|
| Looks thin and solid | yes, 0.125 tile, drawn = collision | 0.25 tile | no, 1 tile |
| Floor lost per wall | none | 0.25 tile | 1 tile |
| Migration of v2 maps | rename `walls` to `blocks`, exact | scale rects, exact | none |
| Collision change | tiles to box list, same algorithm | cell size only | none |
| Pathfinding | tile A* + edge checks | 16x grid or derived edges | as now |
| Vision / light | segments, natural | fine grid + segment extraction | tile edges as segments |
| Doors and locks | door = blocking edge entity | multi-cell solid, alignment rules | tile in a gap, as now |
| Editor | line tool + tile tool | quarter-cell painting | as now |
| Windows, glass doors | per-edge `blocks` kind | per-cell kind | per-tile kind |

## Recommendation

Option A, with whole solid tiles kept as `blocks`. It is the only option that makes walls both thin and honest without
multiplying the grid, it matches what doors already declare (`snap: "edge"`), and the systems it touches most
(pathfinding, sight, light, sound, editor) are not built yet. Keeping `blocks` makes the migration a pure rename, so no
existing map, test or collision number changes until someone draws edges.

## Migration plan (lesson-sized)

Each lesson ends green: `pnpm typecheck`, `pnpm test`, sim goldens unchanged.

**C01.L12 Map schema v3: edges and blocks** (schema only)
- `map.ts`: `FloorData.blocks: TileRect[]`, `FloorData.edges?: EdgeRun[]`; `schemaVersion: 3`.
- `migrate.ts`: append step 2 to 3: `walls` to `blocks`, no edges. v1 maps chain v1 to v2 to v3.
- `hash.ts` DEFAULTS: `floors.*.edges` = [], `floors.*.edges.*.blocks` = "both", so absent and empty hash alike.
- `validate.ts`: edges in bounds (x 0..w, y 0..h, len >= 1), no two runs of one axis overlap (abutting is a warning:
  merge them), rooms vs `blocks` as today, routes and connectors "inside wall" becomes "inside block" (routes.ts,
  connectors.ts), tile solids from entities must not straddle a blocking edge, edge-snapped door must sit on an edge
  with no wall run.
- Files: maps/test-map.json, maps/fixtures/*.json rewritten to v3 (the migration does it; v1/test-map.v1.json stays
  frozen). README of fixtures updated.
- Tests: migrate.test (v2 to v3, v1 to v3, input untouched, newer-than-build error says 3), map.test and validate cases
  for each new rule, fixtures.test.
- Goldens that move, on purpose: `GOLDEN_TEST_MAP` (04ae51da6b46f5df) in schema/test/migrate.test.ts, and
  `map.contentHash` in fixtures/recording.v1.json (checked by fixtures.test.ts). Level hash c58948a009cd5e2d does
  not move. Sim goldens 95abae818554ce40 / 4307f4685fa8d9e9 must not move: `simulate()` binds no map.

**C03.L8 Edge occupancy**
- `Occupancy`: h and v grids per floor from `edges`, `blocks` grid as today (`isWall` renamed `isBlock`, old name kept
  one lesson as an alias), `edgeBlocked`, `canStep` with the diagonal rule. Out-of-map edges and tiles stay blocked.
- `Solid.shape: "edge"` (w along the edge), tracked per edge cell; `snapshot()` lists edge cells.
- Tests: grid from runs, out-of-bounds, `canStep` all 8 directions round a corner, door toggle sync equals rebuild
  (the existing property style), solid component schema test for the new shape.
- Goldens: none move.

**C03.L9 Collision against boxes**
- `collision.ts`: `TileBlocked` becomes a box query; `circleHitsTile` becomes `circleHitsBox`; `cornerNormal` uses box
  corners. Edge box: line +-16, ends extended 16. `tileBlockerFor` in mover.ts becomes `boxesFor`.
- New fixture `maps/fixtures/edges.json`: the collision.json layout drawn with edges (hall, one-tile doorway, one-tile
  corridor, L corner, dead end), plus one closed door and one window edge.
- Tests: every existing collision.test case passes with unchanged numbers on collision.json (blocks); on edges.json,
  contact at 16 + 90 units from the line, sliding along an edge, rolling round a convex edge corner, passing a 224-wide
  doorway, a closed door edge stops, a window edge stops; random-walk property test (fixed seed) that no mover ever
  overlaps a box at max speed and max radius 127.
- Goldens: none move. Add a small timing check (100x100 map, 50 movers, 1000 ticks) as a soft budget, not a hash.

**C04 (inside the art and render lessons) Draw edges and blocks**
- render-canvas2d and apps/web/src/demo.ts: edges as 32-unit bands centred on the line (exact collision size),
  blocks as solid mass, closed doors as edge pieces. Replaces the face-band code that reads `isWall`.
- Screenshot check against the owner's feel target room (C04.F1).

Later chapters only consume the API: C06 pathfinding uses `canStep`; C08 doors and locks toggle edge solids; C09
vision and C04 light use box segments; sound uses `canStep` plus edge kind; C15 gets the line tool.

## Open risks

1. Art already specified 0.14-tile face bands inside wall tiles. Edge walls want 0.125 tile centred on the line, so the
   drawing equals collision. Needs art's agreement (message below).
2. Every map content hash moves once. Only one recording fixture exists, so the cost is small now and grows later:
   better to do this before the level designer builds campaign maps.
3. Existing maps migrate to solid tiles, so they still look thick until redrawn. test-map.json should be redrawn with
   edges by levels or tech; no automatic "collapse one-tile walls" in the migration, because it would move rooms.
4. Pathfinding diagonal rule and sight at exact grid corners are where edge systems usually leak. Both are covered by
   using the same boxes for sight and collision and by explicit corner tests in C03.L8 and L9.
5. Collision refactor touches the most-tested code in the engine. Mitigation: blocks-only fixtures must keep every
   current number before any edge test is added.
6. Sound attenuation per edge kind and door state is a design rule, not decided here.
7. ROADMAP.md text still shows C01 and C03 lessons as todo while hub/chapters.json marks them done; the new lesson
   ids (C01.L12, C03.L8, C03.L9) reopen two done chapters. Producer and orchestrator to confirm placement.

## Messages

- to art: please move wall drawing to 0.125-tile bands centred on grid lines (edge walls), solid fill for block tiles; doors as edge pieces.
- to levels: plan campaign rooms on grid lines (walls between tiles, doors on lines), one-tile corridors fit (224 of 256 units clear).
- to design: need attenuation values for sound through wall edges, closed doors, open doors and windows.
- to producer: three new engine lessons (C01.L12, C03.L8, C03.L9) before C06/C08/C09 build on walls.
