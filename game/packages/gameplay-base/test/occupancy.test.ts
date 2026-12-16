import { describe, expect, it } from "vitest";
import { PluginManager, Rng, Scheduler, World, applyDiff, stateHash, type ComponentType, type EntityId } from "@llmstealth/core";
import { parseMap, type MapData } from "../../schema/src/index.ts";
import { loadContent } from "../../headless/src/content-host.ts";
import { loadMapFixture } from "../../../test-utils/fixtures.ts";
import { Occupancy, Solid, Transform, basePlugin, bindOccupancy, occupancyOf, registerBase, solidCells, solidEdges, solidPlugin, spawnMap, type OccupancyMap } from "../src/index.ts";

const Door: ComponentType<{ open: boolean }> = { id: "door", defaults: () => ({ open: false }), schema: { open: { kind: "bool" } } };

const map = loadMapFixture("collision");

function newWorld(): World {
  const w = new World(1);
  registerBase(w);
  w.register(Solid as ComponentType<unknown>);
  w.register(Door as ComponentType<unknown>);
  return w;
}

function put(w: World, x: number, y: number, solid: Partial<Solid> = {}, rot = 0, floor = 0): EntityId {
  const e = w.create();
  w.add(e, Transform, { x, y, rot, floor });
  w.add(e, Solid, solid);
  return e;
}

const wallAt = (m: MapData, floor: number, tx: number, ty: number) =>
  tx >= 0 && ty >= 0 && tx < m.size.w && ty < m.size.h && m.floors.find((f) => f.id === floor)!.blocks.some((r) => tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h);

describe("blocks", () => {
  it("grid matches the map blocks on every tile, and reads outside the map as blocked", () => {
    const occ = new Occupancy(map);
    for (let ty = -2; ty < map.size.h + 2; ty++) {
      for (let tx = -2; tx < map.size.w + 2; tx++) {
        const inside = tx >= 0 && ty >= 0 && tx < map.size.w && ty < map.size.h;
        expect(occ.isBlock(0, tx, ty), `${tx},${ty}`).toBe(inside ? wallAt(map, 0, tx, ty) : true);
        expect(occ.isBlocked(0, tx, ty, "sight")).toBe(occ.isBlock(0, tx, ty));
      }
    }
    expect(occ.isBlock(9, 2, 2)).toBe(true);
  });

  it("keeps floors apart", () => {
    const two = loadMapFixture("two-floor");
    const occ = new Occupancy(two);
    for (const f of two.floors) for (let ty = 0; ty < two.size.h; ty++) for (let tx = 0; tx < two.size.w; tx++) expect(occ.isBlock(f.id, tx, ty)).toBe(wallAt(two, f.id, tx, ty));
    const w = newWorld();
    const e = put(w, 5, 5, {}, 0, two.floors[1]!.id);
    occ.rebuild(w);
    expect(occ.blockersAt(two.floors[1]!.id, 5, 5)).toEqual([e]);
    expect(occ.blockersAt(two.floors[0]!.id, 5, 5)).toEqual([]);
  });
});

const testMap = loadMapFixture("../test-map");

// Kind bits of the map's own runs per unit edge, the reference the grid is checked against.
function runBits(m: OccupancyMap, floor: number): Map<string, number> {
  const out = new Map<string, number>();
  const bits = { move: 1, sight: 2, both: 3 } as const;
  for (const e of m.floors.find((f) => f.id === floor)!.edges ?? [])
    for (let i = 0; i < e.len; i++) {
      const k = e.axis === "h" ? `h${e.x + i},${e.y}` : `v${e.x},${e.y + i}`;
      out.set(k, (out.get(k) ?? 0) | bits[e.blocks ?? "both"]);
    }
  return out;
}

describe("edges", () => {
  it("grid matches the map's runs on every unit edge, per kind, and reads outside the grid lines as blocked", () => {
    const occ = new Occupancy(testMap);
    const ref = runBits(testMap, 0);
    const { w, h } = testMap.size;
    for (let y = -1; y <= h + 1; y++)
      for (let x = -1; x <= w + 1; x++) {
        const inH = x >= 0 && x < w && y >= 0 && y <= h;
        const inV = x >= 0 && x <= w && y >= 0 && y < h;
        for (const [axis, inside] of [["h", inH], ["v", inV]] as const) {
          const bits = ref.get(`${axis}${x},${y}`) ?? 0;
          expect(occ.edgeBlocked(0, axis, x, y, "move"), `${axis}${x},${y}`).toBe(inside ? (bits & 1) !== 0 : true);
          expect(occ.edgeBlocked(0, axis, x, y, "sight"), `${axis}${x},${y}`).toBe(inside ? (bits & 2) !== 0 : true);
        }
      }
    expect(occ.edgeBlocked(9, "h", 2, 2)).toBe(true);
  });

  it("a move-only run (a window) blocks walking but not sight", () => {
    const occ = new Occupancy(testMap);
    expect([occ.edgeBlocked(0, "h", 5, 22, "move"), occ.edgeBlocked(0, "h", 5, 22, "sight")]).toEqual([true, false]);
    expect([occ.canStep(0, 5, 21, 0, 1, "move"), occ.canStep(0, 5, 21, 0, 1, "sight")]).toEqual([false, true]);
  });

  it("a map without edges has none, and the border lines are free unless drawn", () => {
    const occ = new Occupancy({ size: { w: 3, h: 3 }, floors: [{ id: 0, blocks: [] }] });
    for (let i = 0; i <= 3; i++) for (let j = 0; j < 3; j++) expect([occ.edgeBlocked(0, "h", j, i), occ.edgeBlocked(0, "v", i, j)]).toEqual([false, false]);
    // Free border edge, but the step still fails on the off-map tile.
    expect(occ.canStep(0, 0, 0, 0, -1)).toBe(false);
  });
});

describe("canStep", () => {
  // 5x5 open floor with an L of edge walls round tile (2,2): its top (h line y=2) and its right (v line x=3).
  const corner: OccupancyMap = {
    size: { w: 5, h: 5 },
    floors: [{ id: 0, blocks: [], edges: [{ x: 2, y: 2, len: 1, axis: "h" }, { x: 3, y: 2, len: 1, axis: "v" }] }],
  };
  const steps = (occ: Occupancy, tx: number, ty: number) => {
    const out: string[] = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && occ.canStep(0, tx, ty, dx, dy)) out.push(`${dx},${dy}`);
    return out;
  };

  it("checks all 8 directions round an edge corner from inside and outside", () => {
    const occ = new Occupancy(corner);
    // From inside the L: up and right are walled, so every diagonal touching them is shut.
    expect(steps(occ, 2, 2)).toEqual(["-1,0", "-1,1", "0,1"]);
    // From the outside corner tile (3,1): moving down-left would cut the corner where both walls meet.
    expect(steps(occ, 3, 1)).toEqual(["-1,-1", "0,-1", "1,-1", "-1,0", "1,0", "0,1", "1,1"]);
    // Across the top wall from above, and across the right wall from the right.
    expect(occ.canStep(0, 2, 1, 0, 1)).toBe(false);
    expect(occ.canStep(0, 3, 2, -1, 0)).toBe(false);
    // Diagonals that only graze the corner point from one side: one L path crosses a wall, so they are shut too.
    expect(occ.canStep(0, 1, 1, 1, 1)).toBe(false);
    expect(occ.canStep(0, 3, 3, -1, -1)).toBe(false);
    expect(occ.canStep(0, 2, 3, 1, -1)).toBe(false);
  });

  it("a lone edge stub blocks the diagonals that cross it at its end points, and a diagonal between two touching blocks is shut", () => {
    const stub = new Occupancy({ size: { w: 4, h: 4 }, floors: [{ id: 0, blocks: [], edges: [{ x: 1, y: 2, len: 1, axis: "h" }] }] });
    expect(stub.canStep(0, 0, 1, 1, 1)).toBe(false);
    expect(stub.canStep(0, 2, 1, -1, 1)).toBe(false);
    expect(stub.canStep(0, 0, 2, 1, -1)).toBe(false);
    expect(stub.canStep(0, 0, 1, 1, 0)).toBe(true);
    expect(stub.canStep(0, 2, 2, 1, -1)).toBe(true);
    const pinch = new Occupancy({ size: { w: 4, h: 4 }, floors: [{ id: 0, blocks: [{ x: 1, y: 1, w: 1, h: 1 }, { x: 2, y: 2, w: 1, h: 1 }] }] });
    expect(pinch.canStep(0, 1, 2, 1, -1)).toBe(false);
    expect(pinch.canStep(0, 0, 0, 1, 1)).toBe(false);
  });

  it("rejects deltas that are not one 8-neighbour step, and solid tiles count as blocked", () => {
    const occ = new Occupancy(corner);
    expect([occ.canStep(0, 1, 1, 0, 0), occ.canStep(0, 1, 1, 2, 0), occ.canStep(0, 1, 1, 0, -2)]).toEqual([false, false, false]);
    const w = newWorld();
    put(w, 1, 0);
    occ.rebuild(w);
    expect(occ.canStep(0, 1, 1, 0, -1)).toBe(false);
    expect(occ.canStep(0, 0, 1, 1, -1)).toBe(false);
    expect(occ.canStep(0, 1, 1, 0, -1, "sight")).toBe(false);
  });
});

describe("solid footprints", () => {
  const cells = (x: number, y: number, s: Partial<Solid>, rot = 0) => solidCells({ x, y, rot }, { ...Solid.defaults(), ...s }).map(([a, b]) => `${a},${b}`);

  it("covers a tile footprint from its top-left corner and swaps w and h at 90 and 270", () => {
    expect(cells(3, 4, { w: 2, h: 1 })).toEqual(["3,4", "4,4"]);
    expect(cells(3, 4, { w: 2, h: 1 }, 90)).toEqual(["3,4", "3,5"]);
    expect(cells(3, 4, { w: 2, h: 1 }, 270)).toEqual(["3,4", "3,5"]);
    expect(cells(3, 4, { w: 2, h: 1 }, 180)).toEqual(["3,4", "4,4"]);
  });

  it("covers every tile a footprint straddles when it sits between tiles", () => {
    expect(cells(3.5, 4, { w: 1, h: 1 })).toEqual(["3,4", "4,4"]);
    expect(cells(3.5, 4.5, { w: 1, h: 1 })).toHaveLength(4);
  });

  it("covers the tiles a circle overlaps by more than touching", () => {
    expect(cells(3.5, 3.5, { shape: "circle", radius: 64 })).toEqual(["3,3"]);
    expect(cells(4, 4, { shape: "circle", radius: 64 })).toEqual(["3,3", "4,3", "3,4", "4,4"]);
    expect(cells(3.5, 3.5, { shape: "circle", radius: 128 })).toEqual(["3,3"]);
    expect(cells(3.5, 3.5, { shape: "circle", radius: 129 })).toHaveLength(5);
  });

  const edges = (x: number, y: number, s: Partial<Solid>, rot = 0) => solidEdges({ x, y, rot }, { ...Solid.defaults(), shape: "edge", ...s }).map(([a, ex, ey]) => `${a}${ex},${ey}`);

  it("puts an edge on the top line of its tile at 0 and 180, on the left line at 90 and 270, w along it, and no tiles", () => {
    expect(edges(17, 22, {})).toEqual(["h17,22"]);
    expect(edges(17, 22, { w: 2 }, 180)).toEqual(["h17,22", "h18,22"]);
    expect(edges(17, 22, { w: 2 }, 90)).toEqual(["v17,22", "v17,23"]);
    expect(edges(17, 22, {}, 270)).toEqual(["v17,22"]);
    expect(edges(17.5, 22.75, {})).toEqual(["h17,22"]);
    expect(cells(17, 22, { shape: "edge" })).toEqual([]);
    expect(solidEdges({ x: 3, y: 3, rot: 0 }, Solid.defaults())).toEqual([]);
  });

  it("the component schema accepts the edge shape and nothing else new", () => {
    expect(applyDiff(Solid, { shape: "edge", w: 2 }).ok).toBe(true);
    expect(applyDiff(Solid, { shape: "wedge" }).ok).toBe(false);
  });
});

describe("occupancy from entities", () => {
  it("blocks the tiles of a solid and honours blocks=move, sight and both", () => {
    const w = newWorld();
    const occ = new Occupancy(map);
    const wall = put(w, 3, 3, { blocks: "move" });
    const glass = put(w, 4, 3, { blocks: "sight" });
    const crate = put(w, 5, 3, { blocks: "both" });
    occ.rebuild(w);
    expect(occ.isBlocked(0, 3, 3, "move")).toBe(true);
    expect(occ.isBlocked(0, 3, 3, "sight")).toBe(false);
    expect(occ.isBlocked(0, 4, 3, "move")).toBe(false);
    expect(occ.isBlocked(0, 4, 3, "sight")).toBe(true);
    expect(occ.isBlocked(0, 5, 3, "move") && occ.isBlocked(0, 5, 3, "sight")).toBe(true);
    expect([wall, glass, crate].map((e, i) => occ.blockersAt(0, 3 + i, 3, "sight").includes(e))).toEqual([false, true, true]);
  });

  it("lists several blockers on one tile in ascending id order", () => {
    const w = newWorld();
    const occ = new Occupancy(map);
    const a = put(w, 3, 3);
    const b = put(w, 3, 3);
    occ.rebuild(w);
    expect(occ.blockersAt(0, 3, 3)).toEqual([a, b]);
    w.destroy(a);
    occ.sync(w);
    expect(occ.blockersAt(0, 3, 3)).toEqual([b]);
  });

  it("moving a crate frees the old tile and blocks the new one", () => {
    const w = newWorld();
    const occ = bindOccupancy(w, map);
    const crate = put(w, 3, 3);
    expect(occ.sync(w)).toBe(1);
    expect(occ.isBlocked(0, 3, 3)).toBe(true);
    w.get(crate, Transform)!.x = 6;
    expect(occ.sync(w)).toBe(1);
    expect(occ.isBlocked(0, 3, 3)).toBe(false);
    expect(occ.isBlocked(0, 6, 3)).toBe(true);
    expect(occ.sync(w)).toBe(0);
  });

  it("rotating a 2x1 solid changes its footprint", () => {
    const w = newWorld();
    const occ = new Occupancy(map);
    const t = put(w, 3, 3, { w: 2, h: 1 });
    occ.rebuild(w);
    expect([occ.isBlocked(0, 4, 3), occ.isBlocked(0, 3, 4)]).toEqual([true, false]);
    w.get(t, Transform)!.rot = 90;
    occ.sync(w);
    expect([occ.isBlocked(0, 4, 3), occ.isBlocked(0, 3, 4)]).toEqual([false, true]);
  });

  it("a door opens and closes by toggling solid.active", () => {
    const w = newWorld();
    const occ = new Occupancy(map);
    const door = put(w, 11, 4, { blocks: "both" });
    w.add(door, Door);
    occ.rebuild(w);
    expect(occ.isBlocked(0, 11, 4, "sight")).toBe(true);
    const toggle = (open: boolean) => {
      w.get(door, Door)!.open = open;
      w.get(door, Solid)!.active = !open;
      occ.sync(w);
    };
    toggle(true);
    expect(occ.isBlocked(0, 11, 4)).toBe(false);
    toggle(false);
    expect(occ.isBlocked(0, 11, 4)).toBe(true);
  });

  it("clears the tiles when the entity is destroyed or loses its solid", () => {
    const w = newWorld();
    const occ = new Occupancy(map);
    const a = put(w, 3, 3);
    const b = put(w, 5, 3);
    occ.rebuild(w);
    w.destroy(a);
    w.remove(b, Solid);
    occ.sync(w);
    expect([occ.isBlocked(0, 3, 3), occ.isBlocked(0, 5, 3)]).toEqual([false, false]);
  });

  it("clips a footprint at the map edge and ignores an entity on an unknown floor", () => {
    const w = newWorld();
    const occ = new Occupancy(map);
    put(w, map.size.w - 1, 3, { w: 3 });
    put(w, 3, 3, {}, 0, 9);
    occ.rebuild(w);
    expect(occ.blockersAt(0, map.size.w - 1, 3)).toHaveLength(1);
    expect(occ.blockersAt(9, 3, 3)).toEqual([]);
  });

  it("incremental sync equals a full rebuild after random operations", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const rng = new Rng(seed);
      const w = newWorld();
      const inc = new Occupancy(map);
      const live: EntityId[] = [];
      for (let step = 0; step < 300; step++) {
        const op = rng.int(6);
        const pick = () => live[rng.int(live.length)]!;
        if (op === 0 || live.length === 0) {
          const circle = rng.int(3) === 0;
          live.push(put(w, rng.int(map.size.w * 4) / 4, rng.int(map.size.h * 4) / 4, { shape: circle ? "circle" : "tiles", radius: 1 + rng.int(300), w: 1 + rng.int(3), h: 1 + rng.int(3), blocks: (["move", "sight", "both"] as const)[rng.int(3)]! }, [0, 90, 180, 270][rng.int(4)]!));
        } else if (op === 1) {
          const t = w.get(pick(), Transform)!;
          t.x = rng.int(map.size.w * 4) / 4;
          t.y = rng.int(map.size.h * 4) / 4;
        } else if (op === 2) {
          const s = w.get(pick(), Solid)!;
          s.active = !s.active;
        } else if (op === 3) {
          const i = rng.int(live.length);
          w.destroy(live[i]!);
          live.splice(i, 1);
        } else if (op === 4) w.get(pick(), Transform)!.rot = [0, 90, 180, 270][rng.int(4)]!;
        else w.get(pick(), Solid)!.w = 1 + rng.int(3);
        if (step % 3 === 0) {
          inc.sync(w);
          const full = new Occupancy(map);
          full.rebuild(w);
          expect(inc.snapshot()).toBe(full.snapshot());
        }
      }
    }
  });
});

describe("edge solids", () => {
  it("a door on an edge blocks crossing its line, not its tile, and toggles with solid.active", () => {
    const w = newWorld();
    const occ = new Occupancy(testMap);
    const door = put(w, 17, 22, { shape: "edge", blocks: "both" });
    w.add(door, Door);
    occ.rebuild(w);
    expect(occ.edgeBlockersAt(0, "h", 17, 22)).toEqual([door]);
    expect([occ.edgeBlocked(0, "h", 17, 22, "move"), occ.edgeBlocked(0, "h", 17, 22, "sight")]).toEqual([true, true]);
    expect([occ.isBlocked(0, 17, 22), occ.isBlocked(0, 17, 21)]).toEqual([false, false]);
    expect(occ.canStep(0, 17, 21, 0, 1)).toBe(false);
    w.get(door, Solid)!.active = false;
    expect(occ.sync(w)).toBe(1);
    expect(occ.edgeBlocked(0, "h", 17, 22)).toBe(false);
    expect(occ.canStep(0, 17, 21, 0, 1)).toBe(true);
    // The gap is one tile, so the diagonal into it still clips the wall runs either side.
    expect(occ.canStep(0, 16, 21, 1, 1)).toBe(false);
    w.get(door, Solid)!.active = true;
    occ.sync(w);
    expect(occ.canStep(0, 17, 21, 0, 1)).toBe(false);
  });

  it("honours blocks=move and sight on an edge, and rotating moves it to the v line", () => {
    const w = newWorld();
    const occ = new Occupancy(testMap);
    const glass = put(w, 3, 5, { shape: "edge", blocks: "sight", w: 2 }, 90);
    occ.rebuild(w);
    expect([occ.edgeBlocked(0, "v", 3, 6, "move"), occ.edgeBlocked(0, "v", 3, 6, "sight")]).toEqual([false, true]);
    expect(occ.edgeBlockersAt(0, "v", 3, 6, "move")).toEqual([]);
    w.get(glass, Transform)!.rot = 0;
    occ.sync(w);
    expect([occ.edgeBlocked(0, "v", 3, 5, "sight"), occ.edgeBlocked(0, "h", 4, 5, "sight")]).toEqual([false, true]);
  });

  it("clips an edge at the map border and ignores one on an unknown floor", () => {
    const w = newWorld();
    const occ = new Occupancy(testMap);
    const e = put(w, testMap.size.w - 1, 3, { shape: "edge", w: 3 });
    put(w, 3, 3, { shape: "edge" }, 0, 9);
    occ.rebuild(w);
    expect(occ.edgeBlockersAt(0, "h", testMap.size.w - 1, 3)).toEqual([e]);
    expect(occ.snapshot().match(/ e\d+:/g)).toHaveLength(1);
  });

  it("incremental sync equals a full rebuild under random door toggles, moves, turns and resizes", () => {
    for (const seed of [11, 12, 13, 14, 15, 16]) {
      const rng = new Rng(seed);
      const w = newWorld();
      const inc = new Occupancy(testMap);
      const live: EntityId[] = [];
      const shapes = ["edge", "edge", "tiles", "circle"] as const;
      for (let step = 0; step < 300; step++) {
        const op = rng.int(7);
        const pick = () => live[rng.int(live.length)]!;
        if (op === 0 || live.length === 0) {
          const shape = shapes[rng.int(shapes.length)]!;
          live.push(put(w, rng.int(testMap.size.w * 2) / 2, rng.int(testMap.size.h * 2) / 2, { shape, radius: 1 + rng.int(300), w: 1 + rng.int(3), h: 1 + rng.int(3), blocks: (["move", "sight", "both"] as const)[rng.int(3)]! }, [0, 90, 180, 270][rng.int(4)]!, rng.int(4) === 0 ? 9 : 0));
        } else if (op === 1) {
          const t = w.get(pick(), Transform)!;
          t.x = rng.int(testMap.size.w * 2) / 2;
          t.y = rng.int(testMap.size.h * 2) / 2;
        } else if (op === 2 || op === 3) {
          const s = w.get(pick(), Solid)!;
          s.active = !s.active;
        } else if (op === 4) {
          const i = rng.int(live.length);
          w.destroy(live[i]!);
          live.splice(i, 1);
        } else if (op === 5) w.get(pick(), Transform)!.rot = [0, 90, 180, 270][rng.int(4)]!;
        else {
          const s = w.get(pick(), Solid)!;
          if (rng.int(2) === 0) s.w = 1 + rng.int(3);
          else s.shape = shapes[rng.int(shapes.length)]!;
        }
        if (step % 3 === 0) {
          inc.sync(w);
          const full = new Occupancy(testMap);
          full.rebuild(w);
          expect(inc.snapshot()).toBe(full.snapshot());
        }
      }
      expect(inc.snapshot()).toMatch(/ e\d+:/);
    }
  });

  it("the door asset spawns as an edge solid on the test map's door gap", () => {
    const loaded = loadContent();
    if (!loaded.ok) throw new Error(loaded.errors.join("\n"));
    const door = loaded.registry.get("door.basic")!;
    expect(door.components.solid).toMatchObject({ shape: "edge", w: door.editor!.footprint.w });
    const r = spawnMap(loaded.world, testMap, loaded.registry, (id) => loaded.world.componentType(id));
    if (!r.ok) throw new Error(r.errors.join("\n"));
    const before = stateHash(loaded.world);
    const occ = bindOccupancy(loaded.world, testMap);
    expect(stateHash(loaded.world)).toBe(before);
    const id = r.index.get("door-office")!;
    expect(occ.edgeBlockersAt(0, "h", 17, 22)).toEqual([id]);
    expect(occ.isBlocked(0, 17, 22)).toBe(false);
    expect([occ.canStep(0, 17, 21, 0, 1), occ.canStep(0, 16, 21, 0, 1), occ.canStep(0, 18, 21, 0, 1)]).toEqual([false, false, false]);
  });
});

describe("occupancy as derived data", () => {
  it("binding a grid does not change the state hash, and a rebuilt grid equals the live one", () => {
    const w = newWorld();
    put(w, 3, 3);
    put(w, 6, 6, { shape: "circle", radius: 100 });
    const before = stateHash(w);
    const occ = bindOccupancy(w, map);
    expect(stateHash(w)).toBe(before);
    expect(occupancyOf(w)).toBe(occ);
    const again = new Occupancy(map);
    again.rebuild(w);
    expect(again.snapshot()).toBe(occ.snapshot());
  });

  it("the base.solid plugin keeps a bound grid current from the move phase", () => {
    const w = newWorld();
    const sched = new Scheduler(w);
    const pm = new PluginManager({ registerComponent() {}, registerSystem: (s, order) => sched.addSystem(s, order) });
    expect(pm.install([basePlugin, solidPlugin]).ok).toBe(true);
    const crate = put(w, 3, 3);
    const occ = bindOccupancy(w, map);
    sched.step();
    w.get(crate, Transform)!.x = 7;
    expect(occ.isBlocked(0, 7, 3)).toBe(false);
    sched.step();
    expect([occ.isBlocked(0, 3, 3), occ.isBlocked(0, 7, 3)]).toEqual([false, true]);
  });

  it("the system does nothing, and needs no solid component, when no grid is bound", () => {
    const bare = new World(1);
    const sched = new Scheduler(bare);
    const pm = new PluginManager({ registerComponent() {}, registerSystem: (s, order) => sched.addSystem(s, order) });
    expect(pm.install([basePlugin, solidPlugin]).ok).toBe(true);
    expect(() => sched.run(3)).not.toThrow();
  });
});

describe("table asset", () => {
  it("spawns a solid that blocks movement only, with a footprint equal to its editor footprint", () => {
    const loaded = loadContent();
    if (!loaded.ok) throw new Error(loaded.errors.join("\n"));
    const table = loaded.registry.get("table")!;
    expect(table.components.solid).toMatchObject({ shape: "tiles", w: table.editor!.footprint.w, h: table.editor!.footprint.h });
    const m = parseMap({ ...map, floors: [{ ...map.floors[0], entities: [{ asset: "table", at: { x: 3, y: 3 }, rot: 90 }] }] });
    const r = spawnMap(loaded.world, m, loaded.registry, (id) => loaded.world.componentType(id));
    if (!r.ok) throw new Error(r.errors.join("\n"));
    const occ = bindOccupancy(loaded.world, m);
    expect([occ.isBlocked(0, 3, 3), occ.isBlocked(0, 3, 4), occ.isBlocked(0, 4, 3)]).toEqual([true, true, false]);
    expect(occ.isBlocked(0, 3, 3, "sight")).toBe(false);
  });
});
