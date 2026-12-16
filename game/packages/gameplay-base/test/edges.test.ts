import { describe, expect, it } from "vitest";
import { DIR_SCALE, DIR_X, DIR_Y, HEADINGS, PluginManager, Rng, Scheduler, UNITS_PER_TILE as U, World, stateHash, tileToUnits, type ComponentType, type EntityId } from "@llmstealth/core";
import { loadMapFixture } from "../../../test-utils/fixtures.ts";
import {
  EDGE_HALF,
  MAX_MOVER_RADIUS,
  Mover,
  Occupancy,
  Solid,
  Transform,
  basePlugin,
  bindOccupancy,
  boxesFor,
  circleBlocked,
  circleHitsBox,
  edgeBox,
  moveCircle,
  moverPlugin,
  registerBase,
  solidPlugin,
  type OccupancyMap,
} from "../src/index.ts";

// Layout and coordinates: maps/fixtures/README.md, edges.json.
const map = loadMapFixture("edges");
const R = 90;
const E = EDGE_HALF;
const MAX_SPEED = (Mover.schema.speed as { max: number }).max;

function setup(m: OccupancyMap = map): { w: World; sched: Scheduler; occ: Occupancy; door: EntityId } {
  const w = new World(1);
  registerBase(w);
  w.register(Solid as ComponentType<unknown>);
  w.register(Mover as ComponentType<unknown>);
  const sched = new Scheduler(w);
  const pm = new PluginManager({ registerComponent() {}, registerSystem: (s, order) => sched.addSystem(s, order) });
  expect(pm.install([basePlugin, solidPlugin, moverPlugin]).ok).toBe(true);
  // door-south from the fixture: the h edge at the top of tile (19,8), closed.
  const door = w.create();
  w.add(door, Transform, { x: 19, y: 8, rot: 0, floor: 0 });
  w.add(door, Solid, { blocks: "both", shape: "edge", w: 1 });
  const occ = bindOccupancy(w, m);
  return { w, sched, occ, door };
}

function addMover(w: World, ux: number, uy: number, m: Partial<Mover>): EntityId {
  const e = w.create();
  w.add(e, Transform, { x: ux / U, y: uy / U, rot: 0, floor: 0 });
  w.add(e, Mover, { speed: 38, radius: R, ...m });
  return e;
}

const unitsOf = (w: World, e: EntityId) => {
  const t = w.get(e, Transform)!;
  return { x: tileToUnits(t.x), y: tileToUnits(t.y) };
};

const occ0 = new Occupancy(map);
const free = boxesFor(occ0, 0);
const move = (x: number, y: number, dx: number, dy: number, r = R) => moveCircle(x, y, dx, dy, r, free);

describe("box query", () => {
  it("lists tiles, then h edges, then v edges, and only those that block movement", () => {
    // Around the hall's south wall at x 5..9: wall (..5), window (5..7, move only), wall (7..9), then the doorway gap.
    const boxes = free.boxes(5 * U, 8 * U + 128, 9 * U, 9 * U + 40);
    expect(boxes.every((b) => b.y1 - b.y0 === 2 * E && b.x1 - b.x0 === U + 2 * E)).toBe(true);
    expect(boxes.map((b) => b.x0 + E)).toEqual([4, 5, 6, 7, 8].map((x) => x * U));
    expect(free.boxes(5 * U, 8 * U + 128, 9 * U, 9 * U + 40)).toEqual(boxes);
    const sightOnly: OccupancyMap = { size: { w: 4, h: 4 }, floors: [{ id: 0, blocks: [], edges: [{ x: 0, y: 2, len: 4, axis: "h", blocks: "sight" }] }] };
    expect(boxesFor(new Occupancy(sightOnly), 0).boxes(1, 1, 4 * U - 1, 4 * U - 1)).toEqual([]);
  });

  it("an edge outside the map makes no box, so nothing pokes into the map past its border", () => {
    const m: OccupancyMap = { size: { w: 4, h: 4 }, floors: [{ id: 0, blocks: [] }] };
    expect(boxesFor(new Occupancy(m), 0).boxes(0, 0, 4 * U - 1, 4 * U - 1).length).toBe(0);
  });
});

describe("contact against an edge", () => {
  it("stops 16 + r from the line, from both sides of an h edge", () => {
    // Free-standing h edge on y=6, x 3..6.
    expect(move(5 * U + 128, 4 * U + 128, 0, 400)).toEqual({ x: 5 * U + 128, y: 6 * U - E - R, hitX: false, hitY: true });
    expect(move(5 * U + 128, 7 * U + 128, 0, -400)).toEqual({ x: 5 * U + 128, y: 6 * U + E + R, hitX: false, hitY: true });
  });

  it("stops 16 + r from the line, from both sides of a v edge", () => {
    // Hall east wall x=11, y 1..4: hall side and yard side.
    expect(move(10 * U, 2 * U + 128, 400, 0)).toEqual({ x: 11 * U - E - R, y: 2 * U + 128, hitX: true, hitY: false });
    expect(move(12 * U + 128, 2 * U + 128, -400, 0)).toEqual({ x: 11 * U + E + R, y: 2 * U + 128, hitX: true, hitY: false });
  });

  it("a mover flush against an edge is not inside it, one unit closer is", () => {
    expect(circleBlocked(11 * U - E - R, 2 * U + 128, R, free)).toBe(false);
    expect(circleBlocked(11 * U - E - R + 1, 2 * U + 128, R, free)).toBe(true);
  });
});

describe("sliding along edges", () => {
  it("keeps the parallel component along an h edge and along a v edge", () => {
    const top = 1 * U + E + R;
    expect(move(3 * U, top, 40, -30)).toEqual({ x: 3 * U + 40, y: top, hitX: false, hitY: true });
    const east = 11 * U - E - R;
    expect(move(east, 2 * U, 30, 40)).toEqual({ x: east, y: 2 * U + 40, hitX: true, hitY: false });
  });

  it("is mirror symmetric across the free-standing edge", () => {
    const a = move(5 * U, 6 * U - E - R, 30, 40);
    const b = move(5 * U, 6 * U + E + R, 30, -40);
    expect([a.x, a.y - (6 * U - E - R)]).toEqual([b.x, 6 * U + E + R - b.y]);
  });

  it("slides the whole length of a wall made of many unit edges without catching on a seam", () => {
    let p = { x: 2 * U, y: 1 * U + E + R };
    for (let i = 0; i < 40; i++) {
      const r = move(p.x, p.y, 20, -20);
      expect(r.x - p.x, `tick ${i}`).toBe(20);
      p = { x: r.x, y: r.y };
    }
    expect(p.y).toBe(1 * U + E + R);
  });
});

describe("rolling round edge ends", () => {
  // Corners of free edge ends, with the outward diagonal (sx, sy): end of the free h edge, the T's stem end, the stub
  // hanging from the top wall, and the free ends of the doorway posts.
  const corners: Array<[number, number, number, number]> = [
    [3 * U - E, 6 * U - E, -1, -1], [3 * U - E, 6 * U + E, -1, 1], [6 * U + E, 6 * U - E, 1, -1], [6 * U + E, 6 * U + E, 1, 1],
    [4 * U - E, 8 * U + E, -1, 1], [4 * U + E, 8 * U + E, 1, 1],
    [8 * U - E, 4 * U + E, -1, 1], [8 * U + E, 4 * U + E, 1, 1],
    [11 * U - E, 4 * U + E, -1, 1], [11 * U - E, 5 * U - E, -1, -1],
  ];

  it.each(corners)("a diagonal push straight at corner (%i, %i) rolls round it and never overlaps", (cx, cy, sx, sy) => {
    let p = { x: cx + sx * 110, y: cy + sy * 110 };
    expect(circleBlocked(p.x, p.y, R, free)).toBe(false);
    const start = p;
    for (let i = 0; i < 6; i++) {
      const r = move(p.x, p.y, -sx * 30, -sy * 30);
      expect(circleBlocked(r.x, r.y, R, free), `tick ${i}`).toBe(false);
      expect(Math.abs(r.x - p.x) + Math.abs(r.y - p.y), `jammed at tick ${i}`).toBeGreaterThan(15);
      p = { x: r.x, y: r.y };
    }
    // Past the corner on one side: the far side of the edge end along one axis.
    expect(Math.abs(p.x - start.x) + Math.abs(p.y - start.y)).toBeGreaterThan(150);
  });

  it("rolls round the end of the free h edge the same way as round a block corner", () => {
    let x = 6 * U + E - 150;
    let y = 6 * U - E - 150;
    for (let i = 0; i < 30; i++) {
      const r = move(x, y, 30, 30);
      x = r.x;
      y = r.y;
      expect(circleBlocked(x, y, R, free)).toBe(false);
    }
    expect(x).toBeGreaterThan(6 * U + E);
    expect(y).toBeGreaterThan(6 * U + E);
  });
});

describe("T-junctions and inside corners", () => {
  it("stops in each inside corner of a T without jitter, then stays put", () => {
    // Stem v x=4 hangs below the free h edge (y=6); stub v x=8 hangs from the top wall (y=1).
    const cases: Array<[number, number, number, number]> = [
      [3 * U, 7 * U + 128, 4 * U - E - R, 6 * U + E + R],
      [5 * U, 7 * U + 128, 4 * U + E + R, 6 * U + E + R],
      [7 * U, 3 * U, 8 * U - E - R, 1 * U + E + R],
      [9 * U, 3 * U, 8 * U + E + R, 1 * U + E + R],
    ];
    for (const [sx, sy, ex, ey] of cases) {
      const dx = Math.sign(ex - sx) * 38;
      const dy = Math.sign(ey - sy) * 38;
      let p = { x: sx, y: sy };
      for (let i = 0; i < 60; i++) {
        const r = move(p.x, p.y, dx, dy);
        p = { x: r.x, y: r.y };
      }
      expect(p, `corner ${ex},${ey}`).toEqual({ x: ex, y: ey });
      const again = move(p.x, p.y, dx, dy);
      expect([again.x, again.y]).toEqual([p.x, p.y]);
    }
  });

  it("the L corner where the corridor turns south holds the mover at both walls", () => {
    let p = { x: 15 * U, y: 4 * U + 128 };
    for (let i = 0; i < 120; i++) {
      const r = move(p.x, p.y, 38, 38);
      p = { x: r.x, y: r.y };
    }
    // East wall x=20 stops x; y runs on down the south corridor until the closed door, which this grid has no entity
    // for, so the dead end at y=13 stops it.
    expect(p).toEqual({ x: 20 * U - E - R, y: 13 * U - E - R });
  });
});

describe("doorways", () => {
  // The one-tile doorway in the hall's south wall (h line y=9, gap x 9..10): hall above, open yard below.
  const cx = 9 * U + 128;
  const ly = 9 * U;
  const crosses = (h: number) => [2, 3, 4, 5, 6, 10, 11, 12, 13, 14].includes(h);

  it("the doorway leaves 224 units clear, enough for 180", () => {
    const near = free.boxes(cx - 128, ly - 1, cx + 128, ly + 1);
    const west = near.find((b) => b.x1 === 9 * U + E)!;
    const east = near.find((b) => b.x0 === 10 * U - E)!;
    expect(east.x0 - west.x1).toBe(224);
    expect(224).toBeGreaterThan(2 * R);
    expect(circleBlocked(cx, ly, R, free)).toBe(false);
  });

  it.each([...Array(HEADINGS).keys()])("heading %i at the one-tile doorway: never overlaps, crosses when within 45 degrees of the wall normal", (h) => {
    const { w, sched, occ } = setup();
    const dx = DIR_X[h]!;
    const dy = DIR_Y[h]!;
    // A crossing heading starts 1.5 tiles back so its straight path runs through the doorway's centre; the others start
    // in the doorway and head along or out of it.
    const back = crosses(h) ? U + 128 : 0;
    const sx = cx - Math.trunc((dx * back) / DIR_SCALE);
    const sy = ly - Math.trunc((dy * back) / DIR_SCALE);
    const e = addMover(w, sx, sy, { heading: h, moving: true });
    const q = boxesFor(occ, 0, e);
    expect(circleBlocked(sx, sy, R, q)).toBe(false);
    for (let t = 0; t < 30; t++) {
      sched.step();
      const p = unitsOf(w, e);
      expect(circleBlocked(p.x, p.y, R, q), `tick ${t}`).toBe(false);
    }
    const p = unitsOf(w, e);
    if (crosses(h)) {
      expect(Math.sign(p.y - ly)).toBe(Math.sign(dy));
      expect(Math.abs(p.y - ly)).toBeGreaterThan(E + R);
    }
  });

  it("closed door blocks, open door passes", () => {
    expect(map.floors[0]!.entities!.find((e) => e.id === "door-south")).toMatchObject({ asset: "door.basic", at: { x: 19, y: 8 }, rot: 0 });
    expect(occ0.isEdgeWall(0, "h", 19, 8)).toBe(false);
    const { w, sched, door } = setup();
    const e = addMover(w, 19 * U + 128, 6 * U, { heading: 4, moving: true });
    sched.run(40);
    expect(unitsOf(w, e)).toEqual({ x: 19 * U + 128, y: 8 * U - E - R });
    w.get(door, Solid)!.active = false;
    sched.run(40);
    expect(unitsOf(w, e)).toEqual({ x: 19 * U + 128, y: 13 * U - E - R });
    w.get(door, Solid)!.active = true;
    w.get(e, Mover)!.heading = 12;
    sched.run(40);
    expect(unitsOf(w, e).y).toBe(8 * U + E + R);
  });

  it("the window (blocks move only) stops movement", () => {
    expect(map.floors[0]!.edges!.find((e) => e.blocks === "move")).toEqual({ x: 5, y: 9, len: 2, axis: "h", blocks: "move" });
    expect(move(6 * U, 8 * U + 128, 0, 300)).toEqual({ x: 6 * U, y: 9 * U - E - R, hitX: false, hitY: true });
    expect(move(6 * U, 10 * U + 128, 0, -300)).toEqual({ x: 6 * U, y: 9 * U + E + R, hitX: false, hitY: true });
  });
});

describe("no tunnelling", () => {
  it("at max radius and max speed, a mover in the hall never overlaps a box and never leaves the hall", () => {
    const r = MAX_MOVER_RADIUS;
    expect(MAX_SPEED).toBe(4096);
    // r 127 needs 254 units, the doorways give 224, so the hall is closed to it: its centre never reaches a wall band.
    const inHall = (x: number, y: number) => x > U + E && x < 11 * U - E && y > U + E && y < 9 * U - E;
    for (let h = 0; h < HEADINGS; h++) {
      for (const [sx, sy] of [[2 * U, 2 * U], [6 * U, 3 * U], [9 * U + 100, 7 * U + 50], [2 * U + 10, 8 * U]] as const) {
        const { w, sched, occ } = setup();
        const e = addMover(w, sx, sy, { speed: MAX_SPEED, heading: h, moving: true, radius: r });
        const q = boxesFor(occ, 0, e);
        expect(circleBlocked(sx, sy, r, q)).toBe(false);
        for (let t = 0; t < 12; t++) {
          if (t % 3 === 2) w.get(e, Mover)!.heading = (h + 5 * t) % HEADINGS;
          sched.step();
          const p = unitsOf(w, e);
          expect(circleBlocked(p.x, p.y, r, q), `heading ${h} start ${sx},${sy} tick ${t}`).toBe(false);
          expect(inHall(p.x, p.y), `left the hall: heading ${h} start ${sx},${sy} tick ${t}`).toBe(true);
        }
      }
    }
  });

  it("a single max-speed step at a thin edge stops at contact", () => {
    expect(move(5 * U + 128, 3 * U, 0, MAX_SPEED, MAX_MOVER_RADIUS).y).toBe(6 * U - E - MAX_MOVER_RADIUS);
    expect(move(2 * U, 2 * U + 128, MAX_SPEED, 0, MAX_MOVER_RADIUS).x).toBe(8 * U - E - MAX_MOVER_RADIUS);
  });
});

describe("random walks", () => {
  const run = (seed: number) => {
    const { w, sched, occ, door } = setup();
    const rng = new Rng(seed);
    const starts: Array<[number, number]> = [[2 * U + 100, 2 * U + 60], [5 * U + 20, 4 * U + 128], [9 * U + 128, 7 * U + 40], [15 * U, 4 * U + 128], [19 * U + 128, 10 * U], [14 * U, 9 * U]];
    const movers = starts.map(([x, y]) => addMover(w, x, y, { speed: 20 + rng.int(300), moving: true }));
    for (let tick = 0; tick < 400; tick++) {
      for (const e of movers) {
        const m = w.get(e, Mover)!;
        if (rng.int(10) === 0) m.heading = rng.int(HEADINGS);
        // Analog intent wins over heading while set, so it is switched off again half the time.
        if (rng.int(12) === 0) {
          const on = rng.int(2) === 0;
          m.ix = on ? rng.int(255) - 127 : 0;
          m.iy = on ? rng.int(255) - 127 : 0;
        }
        if (rng.int(40) === 0) m.moving = !m.moving;
      }
      // A door never closes on someone standing in it; that rule belongs to the door system (C08), so the test keeps it.
      const doorSolid = w.get(door, Solid)!;
      const inDoor = movers.some((e) => circleHitsBox(unitsOf(w, e).x, unitsOf(w, e).y, R, edgeBox("h", 19, 8)));
      if (tick % 50 === 0 && (doorSolid.active || !inDoor)) doorSolid.active = !doorSolid.active;
      sched.step();
      for (const e of movers) {
        const p = unitsOf(w, e);
        expect(circleBlocked(p.x, p.y, R, boxesFor(occ, 0, e)), `seed ${seed} tick ${tick}`).toBe(false);
      }
    }
    return stateHash(w);
  };

  it("never end overlapping any box, and two runs hash the same", () => {
    for (const seed of [1, 2, 3, 4, 5]) expect(run(seed)).toBe(run(seed));
    expect(run(1)).not.toBe(run(2));
  });
});

describe("demo start", () => {
  it("the web demo's player start is clear of blocks and edges on the test map", () => {
    const m = loadMapFixture("../test-map");
    expect(circleBlocked(12 * U, 25 * U, R, boxesFor(new Occupancy(m), 0))).toBe(false);
  });
});

describe("timing", () => {
  it("50 movers for 1000 ticks on a 100x100 map with edge walls stay inside a soft budget", () => {
    // Rooms of 5x5 tiles, each wall line with a one-tile gap per room side.
    const edges: Array<{ x: number; y: number; len: number; axis: "h" | "v" }> = [];
    for (let l = 5; l < 100; l += 5)
      for (let s = 0; s < 100; s += 5) {
        edges.push({ x: s, y: l, len: 2, axis: "h" }, { x: s + 3, y: l, len: 2, axis: "h" });
        edges.push({ x: l, y: s, len: 2, axis: "v" }, { x: l, y: s + 3, len: 2, axis: "v" });
      }
    const big: OccupancyMap = { size: { w: 100, h: 100 }, floors: [{ id: 0, blocks: [], edges }] };
    const { w, sched, occ } = setup(big);
    const rng = new Rng(9);
    const movers: EntityId[] = [];
    for (let i = 0; i < 50; i++) movers.push(addMover(w, (5 * (i % 10) + 2) * U + 128, (5 * Math.floor(i / 10) + 2) * U + 128, { speed: 30 + rng.int(60), moving: true, heading: rng.int(HEADINGS) }));
    const t0 = performance.now();
    for (let tick = 0; tick < 1000; tick++) {
      for (const e of movers) if (rng.int(20) === 0) w.get(e, Mover)!.heading = rng.int(HEADINGS);
      sched.step();
    }
    const ms = performance.now() - t0;
    console.log(`timing: 50 movers x 1000 ticks on 100x100 with ${edges.length} edge runs: ${ms.toFixed(0)} ms (${((ms * 1000) / 50000).toFixed(1)} us per mover step)`);
    expect(ms).toBeLessThan(10_000);
    for (const [i, e] of movers.entries()) {
      const p = unitsOf(w, e);
      expect(circleBlocked(p.x, p.y, R, boxesFor(occ, 0, e))).toBe(false);
      expect(p, `mover ${i} never moved`).not.toEqual({ x: (5 * (i % 10) + 2) * U + 128, y: (5 * Math.floor(i / 10) + 2) * U + 128 });
    }
  });
});
