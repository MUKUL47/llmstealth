import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PluginManager, Scheduler, World, type GameEvent } from "@llmstealth/core";
import { Light, Mover, Transform, actorsPlugin, basePlugin, bindOccupancy, moverPlugin, objectsPlugin, solidPlugin } from "@llmstealth/gameplay-base";
import { Observer, createSensesPlugin, type DetectionConfig } from "@llmstealth/senses";
import { Brain, GUARD_SPEC, bindNpcWorld, createNpcPlugin } from "../src/index.ts";
import { OPEN_MAP, character, states } from "./kit.ts";
import type { OccupancyMap } from "@llmstealth/gameplay-base";

const cfg = JSON.parse(readFileSync(new URL("../../../../content/design/detection.json", import.meta.url), "utf8")) as DetectionConfig;

describe("with the real senses plugin", () => {
  it("a guard gets an observer, spots a player standing in front of it, chases and catches", () => {
    const world = new World(3);
    const sched = new Scheduler(world, 0.05);
    const pm = new PluginManager({
      registerComponent: (t) => world.register(t),
      hasComponent: (id) => world.componentType(id) !== undefined,
      registerSystem: (s, o) => sched.addSystem(s, o),
    });
    const r = pm.install([basePlugin, solidPlugin, moverPlugin, actorsPlugin, objectsPlugin, createSensesPlugin(cfg), createNpcPlugin()]);
    expect(r.ok).toBe(true);
    const log: GameEvent[] = [];
    sched.bus.on("*", (e) => void log.push(e));
    const g = character(world, "guard", 5.5, 5.5);
    character(world, "player", 6.75, 5.5);
    bindOccupancy(world, OPEN_MAP);
    bindNpcWorld(world, { detection: cfg });
    sched.run(2);
    expect(world.get(g, Observer)?.kind).toBe("guard");
    for (let i = 0; i < 600 && !log.some((e) => e.type === "caught"); i++) sched.run(1);
    expect(log.some((e) => e.type === "spot")).toBe(true);
    expect(states(log, g)).toEqual(["curious", "investigate", "chase", "detain"]);
  });

  // Loop 2 S1: the chase runs at about 90% of the player's run, so a runner spotted at 2 tiles who flees in a straight
  // line on open, lit floor gains ground and can lose the guard. At chase = run speed the gap only held.
  it("a player who runs from a chase opens a gap and is never caught on open floor", () => {
    const RUN = 44;
    expect(GUARD_SPEC.chaseSpeed).toBeLessThan(RUN);
    const world = new World(3);
    const sched = new Scheduler(world, 0.05);
    const pm = new PluginManager({
      registerComponent: (t) => world.register(t),
      hasComponent: (id) => world.componentType(id) !== undefined,
      registerSystem: (s, o) => sched.addSystem(s, o),
    });
    expect(pm.install([basePlugin, solidPlugin, moverPlugin, actorsPlugin, objectsPlugin, createSensesPlugin(cfg), createNpcPlugin()]).ok).toBe(true);
    const log: GameEvent[] = [];
    sched.bus.on("*", (e) => void log.push(e));
    const g = character(world, "guard", 4.5, 5.5);
    const p = character(world, "player", 6.5, 5.5);
    for (let x = 2.5; x < 60; x += 3) {
      const l = world.create();
      world.add(l, Transform, { x, y: 5.5, rot: 0 });
      world.add(l, Light, { radius: 1024, intensity: 100 });
    }
    bindOccupancy(world, { size: { w: 60, h: 12 }, floors: [{ id: 0, blocks: [] }] });
    bindNpcWorld(world, { detection: cfg });
    const chasing = () => log.some((e) => e.type === "state" && (e.payload as { npc: number; to: string }).npc === g && (e.payload as { to: string }).to === "chase");
    for (let i = 0; i < 200 && !chasing(); i++) sched.run(1);
    expect(chasing()).toBe(true);
    const gap = () => world.get(p, Transform)!.x - world.get(g, Transform)!.x;
    const gaps: number[] = [];
    for (let i = 1; i <= 100; i++) {
      world.get(p, Transform)!.x += RUN / 256;
      sched.run(1);
      if (i % 20 === 0) gaps.push(gap());
    }
    expect(log.some((e) => e.type === "caught")).toBe(false);
    // From 1 s to 4 s in, the runner gains at least (44 - chaseSpeed) units a tick: 0.94 tiles at 40 (1.78 measured;
    // 0.31 when the chase ran at 44).
    expect(gaps[3]! - gaps[0]!).toBeGreaterThan(0.75);
  });

  // Loop 3 (S4, S5): a guard 2 tiles west spots a player in the light; the player then moves on its own mover along
  // `legs` (tile points, in order) at `speed` units a tick. Lamps light the tiles listed in `lamps`.
  function flee(opts: { speed: number; legs: [number, number][]; lamps: [number, number][]; map?: OccupancyMap; ticks: number }) {
    const world = new World(3);
    const sched = new Scheduler(world, 0.05);
    const pm = new PluginManager({
      registerComponent: (t) => world.register(t),
      hasComponent: (id) => world.componentType(id) !== undefined,
      registerSystem: (s, o) => sched.addSystem(s, o),
    });
    expect(pm.install([basePlugin, solidPlugin, moverPlugin, actorsPlugin, objectsPlugin, createSensesPlugin(cfg), createNpcPlugin()]).ok).toBe(true);
    const log: GameEvent[] = [];
    sched.bus.on("*", (e) => void log.push(e));
    const g = character(world, "guard", 4.5, 5.5);
    const p = character(world, "player", 6.5, 5.5);
    world.add(p, Mover, { radius: 90 });
    for (const [x, y] of opts.lamps) {
      const l = world.create();
      world.add(l, Transform, { x, y, rot: 0 });
      world.add(l, Light, { radius: 1024, intensity: 100 });
    }
    bindOccupancy(world, opts.map ?? { size: { w: 60, h: 12 }, floors: [{ id: 0, blocks: [] }] });
    bindNpcWorld(world, { detection: cfg });
    const state = () => world.get(g, Brain)?.state;
    for (let i = 0; i < 200 && state() !== "chase"; i++) sched.run(1);
    expect(state()).toBe("chase");
    const start = world.tick;
    const gx: number[] = [];
    let leg = 0;
    for (let k = 0; k < opts.ticks && !log.some((e) => e.type === "caught"); k++) {
      const t = world.get(p, Transform)!;
      while (leg < opts.legs.length && Math.hypot(opts.legs[leg]![0] - t.x, opts.legs[leg]![1] - t.y) < 0.1) leg++;
      const m = world.get(p, Mover)!;
      if (leg < opts.legs.length) {
        const [lx, ly] = opts.legs[leg]!;
        const d = Math.hypot(lx - t.x, ly - t.y);
        Object.assign(m, { speed: Math.min(opts.speed, Math.round(d * 256)), ix: Math.round(((lx - t.x) / d) * 127), iy: Math.round(((ly - t.y) / d) * 127), moving: true });
      } else Object.assign(m, { speed: 0, moving: false });
      sched.run(1);
      gx.push(world.get(g, Transform)!.x);
    }
    const at = (type: string) => log.find((e) => e.type === type && (e.payload as { npc?: number }).npc === g)?.tick;
    return { world, log, g, p, start, gx, state, at };
  }
  const lit: [number, number][] = Array.from({ length: 20 }, (_, i) => [2.5 + 3 * i, 5.5]);

  it("S5: on a straight the chaser holds his full chase speed, at least 88% of the player's run", () => {
    const RUN = 44;
    expect(GUARD_SPEC.chaseSpeed / RUN).toBeGreaterThanOrEqual(0.88);
    const r = flee({ speed: RUN, legs: [[58, 5.5]], lamps: lit, ticks: 140 });
    // From 1 s to 6 s into the chase (past the reaction beat): before the fix he lost a partial tick on every tile
    // centre and covered 91% of his own speed (2.86 of 3.13 tiles/s).
    const units = (r.gx[119]! - r.gx[19]!) * 256;
    expect(units / 100).toBeGreaterThanOrEqual(GUARD_SPEC.chaseSpeed * 0.98);
  });

  it("S5: running into the dark does not lose him; only past his track range or a wall does", () => {
    // Lit only round the start: the rest of the row is dark, where his plain sight reaches 1.8 tiles.
    const r = flee({ speed: 44, legs: [[58, 5.5]], lamps: [[5.5, 5.5]], ticks: 120 });
    expect(r.at("caught")).toBeUndefined();
    expect(r.state()).toBe("chase");
  });

  it("S4: a walking flee is caught by a grab with a tell, about 2 s into the chase", () => {
    // q3: the player walked back at 1.88 tiles/s (24 units a tick) and was trailed at 0.74 tiles for 6.5 s.
    const r = flee({ speed: 24, legs: [[58, 5.5]], lamps: lit, ticks: 200 });
    const grab = r.at("grab")!;
    const caught = r.log.find((e) => e.type === "caught")!.tick;
    expect(caught - grab).toBe(GUARD_SPEC.grab.windupTicks);
    expect(caught - r.start).toBeGreaterThanOrEqual(30);
    expect(caught - r.start).toBeLessThanOrEqual(60);
  });

  it("S4: a player frozen after a spot at 2 tiles gets a grab tell before the catch", () => {
    const r = flee({ speed: 0, legs: [], lamps: lit, ticks: 100 });
    const grab = r.at("grab")!;
    const caught = r.log.find((e) => e.type === "caught")!.tick;
    expect(caught - grab).toBe(GUARD_SPEC.grab.windupTicks);
    // Was 17 ticks (0.85 s) from the chase to the catch.
    expect(caught - r.start).toBeGreaterThanOrEqual(25);
  });

  it("S5: a clean run that breaks the line of sight still escapes", () => {
    // Corridor east along row 5, a turn north up column 12, then east along row 1: two corners.
    const open = new Set<string>();
    for (let x = 0; x <= 12; x++) open.add(`${x},5`);
    for (let y = 1; y <= 5; y++) open.add(`12,${y}`);
    for (let x = 12; x < 40; x++) open.add(`${x},1`);
    const blocks: { x: number; y: number; w: number; h: number }[] = [];
    for (let y = 0; y < 8; y++) for (let x = 0; x < 40; x++) if (!open.has(`${x},${y}`)) blocks.push({ x, y, w: 1, h: 1 });
    const r = flee({
      speed: 44,
      legs: [[12.5, 5.5], [12.5, 1.5], [39.5, 1.5]],
      lamps: [[2.5, 5.5], [5.5, 5.5], [8.5, 5.5]],
      map: { size: { w: 40, h: 8 }, floors: [{ id: 0, blocks }] },
      ticks: 300,
    });
    expect(r.at("caught")).toBeUndefined();
    expect(r.log.some((e) => e.type === "lost_track" && (e.payload as { observer: number }).observer === r.g)).toBe(true);
  });
});
