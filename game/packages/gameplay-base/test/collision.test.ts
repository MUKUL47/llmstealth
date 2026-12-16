import { describe, expect, it } from "vitest";
import { parseMap } from "../../schema/src/index.ts";
import { readFileSync } from "node:fs";
import { HEADINGS, PluginManager, Rng, Scheduler, UNITS_PER_TILE as U, World, stateHash, stepAlong, tileToUnits, type ComponentType, type EntityId } from "@llmstealth/core";
import { Mover, Solid, Transform, basePlugin, Occupancy, bindOccupancy, boxesFor, circleBlocked, type Disc, circleHitsTile, moveCircle, moverPlugin, registerBase, solidPlugin, stepMover } from "../src/index.ts";

// 12x12 room: border walls, one wall block at tiles (6..7, 3..4), a 2x1 table at (3,7).
const rect = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
const map = {
  size: { w: 12, h: 12 },
  floors: [{ id: 0, blocks: [rect(0, 0, 12, 1), rect(0, 11, 12, 1), rect(0, 1, 1, 10), rect(11, 1, 1, 10), rect(6, 3, 2, 2)] }],
};
const R = 90;

function setup(): { w: World; sched: Scheduler; occ: Occupancy; table: EntityId } {
  const w = new World(1);
  registerBase(w);
  w.register(Solid as ComponentType<unknown>);
  w.register(Mover as ComponentType<unknown>);
  const sched = new Scheduler(w);
  const pm = new PluginManager({ registerComponent() {}, registerSystem: (s, order) => sched.addSystem(s, order) });
  expect(pm.install([basePlugin, solidPlugin, moverPlugin]).ok).toBe(true);
  const table = w.create();
  w.add(table, Transform, { x: 3, y: 7, rot: 0, floor: 0 });
  w.add(table, Solid, { blocks: "move", w: 2, h: 1 });
  const occ = bindOccupancy(w, map);
  return { w, sched, occ, table };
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

describe("circle against tile", () => {
  it("overlap is strict: resting flush against a tile edge is not a hit", () => {
    expect(circleHitsTile(2 * U - R, U / 2, R, 2, 0)).toBe(false);
    expect(circleHitsTile(2 * U - R + 1, U / 2, R, 2, 0)).toBe(true);
  });

  it("uses the corner distance, not the bounding box, near a tile corner", () => {
    const c = 2 * U - 70;
    expect(circleHitsTile(c, -70, R, 2, 0)).toBe(false);
    expect(circleHitsTile(c, -10, R, 2, 0)).toBe(true);
  });

  it("circleBlocked looks at every tile the circle can reach", () => {
    const blocked = (tx: number, ty: number) => tx === 3 && ty === 3;
    expect(circleBlocked(3 * U - 50, 3 * U + 128, R, blocked)).toBe(true);
    expect(circleBlocked(3 * U - R, 3 * U + 128, R, blocked)).toBe(false);
    expect(circleBlocked(5 * U, 5 * U, R, blocked)).toBe(false);
  });
});

describe("moveCircle", () => {
  const wallBlocked = (tx: number, ty: number) => tx < 0 || tx >= 4 || ty < 0 || ty >= 4;
  it("stops at contact with the east wall and keeps the position valid", () => {
    const r = moveCircle(3 * U, 2 * U, 200, 0, R, wallBlocked);
    expect(r).toEqual({ x: 4 * U - R, y: 2 * U, hitX: true, hitY: false });
  });

  it("keeps the parallel component while sliding along a wall", () => {
    const r = moveCircle(4 * U - R, 2 * U, 30, 40, R, wallBlocked);
    expect([r.x, r.y, r.hitX, r.hitY]).toEqual([4 * U - R, 2 * U + 40, true, false]);
  });

  it("is mirror symmetric: west and east, north and south give mirrored results", () => {
    const e = moveCircle(4 * U - R, 2 * U, 30, 40, R, wallBlocked);
    const wst = moveCircle(R, 2 * U, -30, 40, R, wallBlocked);
    expect([wst.x, wst.y]).toEqual([R, e.y]);
    const n = moveCircle(2 * U, R, 40, -30, R, wallBlocked);
    expect([n.x, n.y]).toEqual([2 * U + 40, R]);
  });

  it("does not tunnel through a one-tile wall at a speed far above the radius", () => {
    const thin = (tx: number) => tx === 3;
    const r = moveCircle(2 * U, U / 2, 5 * U, 0, R, (tx) => thin(tx));
    expect(r.x).toBe(3 * U - R);
    expect(r.hitX).toBe(true);
  });

  it("slides round an outward corner instead of sticking on it", () => {
    const block = (tx: number, ty: number) => tx === 5 && ty === 5;
    let x = 5 * U - 150;
    let y = 5 * U - 150;
    for (let i = 0; i < 30; i++) {
      const r = moveCircle(x, y, 30, 30, R, block);
      x = r.x;
      y = r.y;
      expect(circleBlocked(x, y, R, block)).toBe(false);
    }
    expect(x).toBeGreaterThan(6 * U);
    expect(y).toBeGreaterThan(6 * U);
  });

  it("stops in an inside corner without jitter, then stays put", () => {
    let p = { x: 2 * U, y: 2 * U };
    for (let i = 0; i < 40; i++) {
      const r = moveCircle(p.x, p.y, 38, 38, R, wallBlocked);
      p = { x: r.x, y: r.y };
    }
    expect(p).toEqual({ x: 4 * U - R, y: 4 * U - R });
    const again = moveCircle(p.x, p.y, 38, 38, R, wallBlocked);
    expect([again.x, again.y]).toEqual([p.x, p.y]);
  });

  it("a mover that starts inside a blocked tile can leave only to a free spot", () => {
    const block = (tx: number, ty: number) => tx === 5 && ty === 5;
    const stuck = moveCircle(5 * U + 128, 5 * U + 128, 10, 0, R, block);
    expect([stuck.x, stuck.y]).toEqual([5 * U + 128, 5 * U + 128]);
    const deeper = moveCircle(6 * U + R - 10, 5 * U + 128, -5, 0, R, block);
    expect(deeper.x).toBe(6 * U + R - 10);
    const out = moveCircle(6 * U + R - 10, 5 * U + 128, 20, 0, R, block);
    expect(out.x).toBe(6 * U + R + 10);
  });
});

describe("collision system", () => {
  it("no mover crosses a wall or the table at any of 16 headings and several speeds", () => {
    for (const speed of [6, 38, 90, 400, 1500]) {
      for (let h = 0; h < HEADINGS; h++) {
        for (const [sx, sy] of [[2 * U, 2 * U], [5 * U, 9 * U], [9 * U + 100, 6 * U], [3 * U + 10, 5 * U + 200]] as const) {
          const { w, sched, occ, table } = setup();
          const e = addMover(w, sx, sy, { speed, heading: h, moving: true });
          for (let tick = 0; tick < 60; tick++) {
            sched.step();
            const p = unitsOf(w, e);
            const blocked = (tx: number, ty: number) => occ.isBlock(0, tx, ty) || occ.blockersAt(0, tx, ty, "move").some((b) => b !== e);
            expect(circleBlocked(p.x, p.y, R, blocked), `speed ${speed} heading ${h} start ${sx},${sy} tick ${tick}`).toBe(false);
          }
          expect(w.get(table, Transform)!.x).toBe(3);
        }
      }
    }
  });

  it("stops at the table and walks on around it by sliding", () => {
    const { w, sched, occ } = setup();
    const e = addMover(w, 4 * U, 5 * U, { heading: 4, moving: true });
    sched.run(30);
    expect(unitsOf(w, e)).toEqual({ x: 4 * U, y: 7 * U - R });
    expect(occ.isBlocked(0, 4, 7)).toBe(true);
    w.get(e, Mover)!.heading = 3;
    sched.run(40);
    const p = unitsOf(w, e);
    expect(p.x).toBeGreaterThan(5 * U + R);
    expect(p.y).toBeGreaterThanOrEqual(7 * U - R);
  });

  it("a mover does not collide with its own solid", () => {
    const { w, sched } = setup();
    const e = addMover(w, 8 * U, 8 * U, { heading: 0, moving: true });
    w.add(e, Solid, { blocks: "both", shape: "circle", radius: 64 });
    sched.run(20);
    expect(unitsOf(w, e).x).toBeGreaterThan(8 * U + 500);
  });

  it("another mover's solid blocks it", () => {
    const { w, sched } = setup();
    const a = addMover(w, 8 * U, 8 * U, { speed: 0 });
    w.add(a, Solid, { blocks: "move" });
    const b = addMover(w, 5 * U, 8 * U + 128, { heading: 0, moving: true });
    sched.run(60);
    expect(unitsOf(w, b).x).toBeLessThanOrEqual(8 * U - R);
  });

  it("idle movers and a world without a bound grid do nothing", () => {
    const { w, sched } = setup();
    const e = addMover(w, 3 * U, 3 * U, { heading: 0 });
    sched.run(5);
    expect(unitsOf(w, e)).toEqual({ x: 3 * U, y: 3 * U });
    const bare = new World(1);
    registerBase(bare);
    bare.register(Mover as ComponentType<unknown>);
    const s2 = new Scheduler(bare);
    new PluginManager({ registerComponent() {}, registerSystem: (s, o) => s2.addSystem(s, o) }).install([basePlugin, solidPlugin, moverPlugin]);
    addMover(bare, 3 * U, 3 * U, { heading: 0, moving: true });
    expect(() => s2.run(3)).not.toThrow();
  });

  it("unit positions round-trip exactly through the tile floats", () => {
    const { w, sched } = setup();
    const e = addMover(w, 3 * U + 1, 3 * U + 3, { speed: 37, heading: 1, moving: true });
    sched.run(7);
    const t = w.get(e, Transform)!;
    expect(t.x * U).toBe(Math.floor(t.x * U));
    expect(t.y * U).toBe(Math.floor(t.y * U));
    const { dx, dy } = stepAlong(1, 37);
    expect(tileToUnits(t.x)).toBe(3 * U + 1 + 7 * dx);
    expect(tileToUnits(t.y)).toBe(3 * U + 3 + 7 * dy);
  });

  it("seeded random walks never end inside a blocked tile, and two runs hash the same", () => {
    const run = (seed: number) => {
      const { w, sched, occ } = setup();
      const rng = new Rng(seed);
      const movers = [2, 5, 9].map((tx) => addMover(w, tx * U + 100, 2 * U + 60, { speed: 20 + rng.int(300), moving: true }));
      for (let tick = 0; tick < 400; tick++) {
        for (const e of movers) {
          const m = w.get(e, Mover)!;
          if (rng.int(10) === 0) m.heading = rng.int(HEADINGS);
          if (rng.int(40) === 0) m.moving = !m.moving;
        }
        sched.step();
        for (const e of movers) {
          const p = unitsOf(w, e);
          const blocked = (tx: number, ty: number) => occ.isBlock(0, tx, ty) || occ.blockersAt(0, tx, ty, "move").some((b) => b !== e);
          expect(circleBlocked(p.x, p.y, R, blocked), `seed ${seed} tick ${tick}`).toBe(false);
        }
      }
      return stateHash(w);
    };
    for (const seed of [1, 2, 3, 4, 5]) expect(run(seed)).toBe(run(seed));
    expect(run(1)).not.toBe(run(2));
  });

  it("stepMover on its own matches the system", () => {
    const { w, occ } = setup();
    const t = { x: 2, y: 2, rot: 0, floor: 0 };
    stepMover(occ, t, { speed: 64, heading: 0, ix: 0, iy: 0, moving: true, radius: R });
    expect(t.x).toBe(2.25);
    void w;
  });
});

describe("characters collide as circles", () => {
  const character = (w: World, ux: number, uy: number, m: Partial<Mover>) => {
    const e = addMover(w, ux, uy, m);
    w.add(e, Solid, { blocks: "move", shape: "circle", radius: R });
    return e;
  };
  const gap2 = (w: World, a: EntityId, b: EntityId) => {
    const p = unitsOf(w, a);
    const q = unitsOf(w, b);
    return (p.x - q.x) ** 2 + (p.y - q.y) ** 2;
  };
  const discsOnly = (ds: Disc[]) => ({ boxes: () => [], discs: () => ds });

  it("a mover walks up to exactly r1 + r2 from a character, closer than the old whole-tile block allowed", () => {
    const { w, sched } = setup();
    const b = character(w, 8 * U + 128, 8 * U + 128, { speed: 0 });
    const a = character(w, 8 * U + 128 - 2 * R - 38 * 10, 8 * U + 128, { speed: 38, ix: 127, moving: true });
    sched.run(10);
    expect(unitsOf(w, a)).toEqual({ x: 8 * U + 128 - 2 * R, y: 8 * U + 128 });
    expect(gap2(w, a, b)).toBe((2 * R) ** 2);
  });

  it("two characters walking head-on never overlap and slide round each other", () => {
    const { w, sched, occ } = setup();
    const a = character(w, 3 * U, 8 * U + 128, { speed: 30, ix: 127, moving: true });
    const b = character(w, 9 * U, 8 * U + 128, { speed: 30, ix: -127, moving: true });
    for (let t = 0; t < 120; t++) {
      sched.step();
      expect(gap2(w, a, b), `tick ${t}`).toBeGreaterThanOrEqual((2 * R) ** 2);
      for (const e of [a, b]) expect(circleBlocked(unitsOf(w, e).x, unitsOf(w, e).y, R, boxesFor(occ, 0, e)), `tick ${t}`).toBe(false);
    }
    expect(unitsOf(w, a).x).toBeGreaterThan(unitsOf(w, b).x);
  });

  it("an oblique push slides round a standing character", () => {
    const r = moveCircle(1000, 1000 + 60, 400, 0, R, discsOnly([{ x: 1300, y: 1000, r: R }]));
    expect(r.x).toBeGreaterThan(1300 - 2 * R);
    expect(r.y).toBeGreaterThan(1060);
    expect((r.x - 1300) ** 2 + (r.y - 1000) ** 2).toBeGreaterThanOrEqual((2 * R) ** 2);
  });

  it("no tunnelling through a thin character at max speed", () => {
    const head = moveCircle(1000, 5000, 4096, 0, 127, discsOnly([{ x: 3000, y: 5000, r: 1 }]));
    expect(head.x).toBeLessThan(3000);
    // Off-centre hits may roll round the rim with the leftover motion; they must still end clear.
    for (const dy of [0, 40, -90, 127]) {
      const r = moveCircle(1000, 5000 + dy, 4096, 0, 127, discsOnly([{ x: 3000, y: 5000, r: 1 }]));
      expect((r.x - 3000) ** 2 + (r.y - 5000) ** 2, `offset ${dy}`).toBeGreaterThanOrEqual(128 ** 2);
    }
  });

  it("walls and tile solids still block a character as boxes", () => {
    const { w, sched } = setup();
    const e = character(w, 4 * U, 5 * U, { speed: 38, iy: 127, moving: true });
    sched.run(30);
    expect(unitsOf(w, e)).toEqual({ x: 4 * U, y: 7 * U - R });
    const f = character(w, 9 * U, 5 * U, { speed: 38, ix: 127, moving: true });
    sched.run(60);
    expect(unitsOf(w, f).x).toBe(11 * U - R);
  });

  it("the tile grid still lists a character for other readers, but movers see only its circle", () => {
    const { w, occ } = setup();
    const b = character(w, 8 * U, 8 * U, { speed: 0 });
    occ.sync(w);
    expect(occ.blockersAt(0, 7, 7)).toEqual([b]);
    expect(boxesFor(occ, 0).boxes(7 * U, 7 * U, 9 * U - 1, 9 * U - 1)).toEqual([]);
    expect(boxesFor(occ, 0).discs!(7 * U, 7 * U, 9 * U - 1, 9 * U - 1)).toEqual([{ id: b, floor: 0, x: 8 * U, y: 8 * U, r: R, blocks: "move" }]);
    expect(boxesFor(occ, 0, b).discs!(0, 0, 12 * U, 12 * U)).toEqual([]);
  });

  it("seeded crowds never overlap walls or each other, and replay to the same hash", () => {
    const run = (seed: number) => {
      const { w, sched, occ } = setup();
      const rng = new Rng(seed);
      const movers = [[2, 2], [5, 2], [9, 2], [2, 9], [9, 9], [5, 6]].map(([tx, ty]) => character(w, tx! * U + 100, ty! * U + 60, { speed: 20 + rng.int(200), moving: true }));
      for (let tick = 0; tick < 400; tick++) {
        for (const e of movers) {
          const m = w.get(e, Mover)!;
          if (rng.int(10) === 0) m.heading = rng.int(HEADINGS);
          if (rng.int(40) === 0) m.moving = !m.moving;
        }
        sched.step();
        for (const e of movers) {
          const p = unitsOf(w, e);
          expect(circleBlocked(p.x, p.y, R, boxesFor(occ, 0, e)), `seed ${seed} tick ${tick}`).toBe(false);
        }
      }
      return stateHash(w);
    };
    for (const seed of [1, 2, 3]) expect(run(seed)).toBe(run(seed));
  });
});

describe("demo start", () => {
  it("the web demo's player start is clear of walls on the test map", () => {
    const m = parseMap(JSON.parse(readFileSync(new URL("../../../maps/test-map.json", import.meta.url), "utf8")));
    const occ = new Occupancy(m);
    expect(circleBlocked(12 * U, 25 * U, R, (tx, ty) => occ.isBlock(0, tx, ty))).toBe(false);
  });
});
