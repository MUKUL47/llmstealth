# Map fixtures

Small maps for tests only. Load them with `loadFixture(name)` or `loadMapFixture(name)` from `test-utils/fixtures.ts`.
Coordinates are tiles, `(x, y)` with y growing downward. Do not edit a tile listed here without updating the tests that rely on it.
All are map schema v3. room, collision and two-floor have walls of whole solid tiles (`blocks`) and no `edges`, so collision numbers stay those of tile walls; edges.json is the edge-wall twin of collision.json.

## room.json (8x8, one floor)

Smallest valid map: one room, four walls, one door gap, one zone, the player spawn.

- Room interior: x 1..6, y 1..6. Blocks: the border ring of the 8x8 map.
- Door gap: exactly one tile at (7,3) in the east wall; (7,2) and (7,4) are wall. The gap is in the zone `room`, so it is not an unzoned hole.
- `player-start` (`player.spawn`) at (3,3). Zone `room`, public, light 1.

## collision.json (22x14, one floor)

Everything C03 collision and movement tests need on one floor.

- Hall: x 1..10, y 1..8, open floor. `player-start` at (2,4), `desk-a` (`desk.basic`, solid once C03 adds `solid`) at (6,3). Row y=4 from x=2 to x=10 is clear, so a straight run to the doorway passes one tile below the desk.
- Doorway of exactly one tile: (11,4). (11,3) and (11,5) are wall; the east wall x=11 runs y 1..8.
- Corridor one tile wide, running east: (12..19, 4). Wall above at y=3, wall below at y=5 (x 12..18).
- L-shaped corner: the corridor turns south at (19,4). Inner corner is wall tile (18,5); outer corner is wall tile (20,3).
- Corridor continues south: (19, 5..12), one tile wide, closed at the south end by the border wall at y=13. (19,12) is the dead end.
- Open tiles are only the hall (80), (11,4), (12..19,4) and (19,5..12); every other tile of the 22x14 grid is wall, so tests may treat "not in a wall rect" as walkable.
- One zone `block` covers all of the open tiles.

## edges.json (22x14, one floor)

The collision.json layout drawn with edge walls (walls on grid lines, no blocks), for C03.L9 edge collision tests.
An edge wall collides as its grid line +-16 units, ends extended 16 units. Every tile is floor; outside the hall and
corridors is open yard.

- Hall: x 1..10, y 1..8. Walls: h y=1 x 1..11; v x=1 y 1..9; east v x=11 y 1..4 and y 5..9 (gap y 4..5 is the
  doorway to the corridor); south h y=9: wall x 1..5, window x 5..7 (`blocks: "move"`), wall x 7..9, doorway gap x 9..10,
  wall x 10..11. Both doorways leave 224 units clear.
- In the hall: free-standing h edge y=6 x 3..6 with a stem v x=4 y 6..8 hanging from its middle (a T-junction, free stem
  end at y=8); a stub v x=8 y 1..4 hanging from the top wall (T-junction with the wall, free end at y=4).
- Corridor east: tiles (11..19, 4), h y=4 x 11..20 above, h y=5 x 11..19 below. L corner: it turns south at (19,4);
  east wall v x=20 y 4..13.
- Corridor south: tiles (19, 5..12), west wall v x=19 y 5..13, dead end h y=13 x 19..20.
- `door-south` (`door.basic`, rot 0) at (19,8): the h edge y=8 x 19..20, across the south corridor.
- `player-start` at (2,4). One zone `site` covers the whole map.

## two-floor.json (12x10, floors 0 and 1)

Multi-floor movement, connector and route tests.

- Floor 0 `Ground` (elevation 0): room `hall` x 1..5, y 1..5, zone `hall` covering x 1..7, y 1..5. `player-start` at (2,2).
- Floor 1 `Upper` (elevation 1): room `loft` x 1..5, y 1..5, unlit, zone `loft` (light 0.3) covering x 1..7, y 1..5.
- Stairs `stairs-a`: floor 0 (7,2) to floor 1 (7,2), two-way.
- Vent `vent-a` (tag `crawl`): same floor, both ends on floor 1: (8,3) and (10,8).
- Route `r-cross` (loop) spans floors: floor 0 (3,3) -> (7,2), then floor 1 (7,2) -> (3,3). The steps (7,2) -> (7,2) are the stairs.

## v1/test-map.v1.json

Frozen legacy-shape map (`version: 1`) kept to test migration (v1 to v2 to v3). Never edit it. It is the test map as
it was before schema v3: one-tile walls and five-tile door gaps. maps/test-map.json is now drawn with edge walls, so the
two no longer match.
