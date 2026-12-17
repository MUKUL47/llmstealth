import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PluginManager, Scheduler, World, stateHash, type ComponentType, type EntityId, type GameEvent } from "@llmstealth/core";
import { Role, Solid, Transform, actorsPlugin, basePlugin, bindOccupancy, moverPlugin, objectsPlugin, solidPlugin, type OccupancyMap } from "@llmstealth/gameplay-base";
import { Observer, createHearingPlugin, createSensesPlugin, detectionOf, hearLevel, hearingCap, type DampingKind, type DetectionConfig, type HeardEvent, type NoiseEvent, type ObserverKind } from "../src/index.ts";

interface HearExample {
  id: string;
  observer: ObserverKind;
  source: string;
  distanceUnits: number;
  crossings: Partial<Record<DampingKind, number>>;
  expect: { heard: boolean; level: number; investigate: boolean; meter: number };
}

const raw = JSON.parse(readFileSync(new URL("../../../../content/design/detection.json", import.meta.url), "utf8")) as DetectionConfig & { hearing: { examples: HearExample[] } };
const cfg: DetectionConfig = raw;
const h = cfg.hearing!;
const U = 256;
const centre = (t: number) => t * U + U / 2;

const Stance: ComponentType<{ crouched: boolean }> = { id: "stance", defaults: () => ({ crouched: false }), schema: { crouched: { kind: "bool" } } };

function rig(edges: NonNullable<OccupancyMap["floors"][number]["edges"]> = []) {
  const w = new World(7);
  const sched = new Scheduler(w);
  const pm = new PluginManager({ registerComponent: (t) => w.register(t), registerSystem: (s, order) => sched.addSystem(s, order) });
  const r = pm.install([basePlugin, solidPlugin, moverPlugin, actorsPlugin, objectsPlugin, createSensesPlugin(cfg), createHearingPlugin(cfg)]);
  expect(r.ok, JSON.stringify(r)).toBe(true);
  w.register(Stance as ComponentType<unknown>);
  const events: GameEvent[] = [];
  sched.bus.on("*", (e) => events.push(e));
  const map: OccupancyMap = { size: { w: 24, h: 24 }, floors: [{ id: 0, blocks: [], edges }] };
  const bind = () => bindOccupancy(w, map);
  const heard = () => events.filter((e) => e.type === "heard").map((e) => e.payload as HeardEvent);
  return { w, sched, events, bind, heard };
}

// Facing away (rot 180, west) from everything east of it, so sight never fills and the meter is hearing's alone.
function addObserver(w: World, kind: ObserverKind, ux: number, uy: number): EntityId {
  const e = w.create();
  w.add(e, Transform, { x: ux / U, y: uy / U, floor: 0, rot: 180 });
  const o = cfg.observers[kind];
  w.add(e, Observer, { kind, cosHalf: o.cosHalf, range: o.rangeUnits, active: true });
  return e;
}

function addPlayer(w: World, ux: number, uy: number): EntityId {
  const e = w.create();
  w.add(e, Transform, { x: ux / U, y: uy / U, floor: 0, rot: 0 });
  w.add(e, Role, { kind: "player" });
  return e;
}

// Observer east of the player, player walks north so the distance barely changes.
function walk(speed: number, ticks: number, distance: number, crouched = false) {
  const r = rig();
  const obs = addObserver(r.w, "guard", centre(4) + distance, centre(20));
  const p = addPlayer(r.w, centre(4), centre(20));
  if (crouched) r.w.add(p, Stance, { crouched: true });
  r.bind();
  r.sched.step();
  for (let i = 0; i < ticks; i++) {
    r.w.get(p, Transform)!.y -= speed / U;
    r.sched.step();
  }
  r.sched.step();
  const noises = r.events.filter((e) => e.type === "noise").map((e) => e.payload as NoiseEvent);
  return { ...r, obs, noises };
}

function noiseAcross(edges: NonNullable<OccupancyMap["floors"][number]["edges"]>, source: string, from: number, to: number, kind: ObserverKind = "guard", setup?: (w: World) => void) {
  const r = rig(edges);
  const obs = addObserver(r.w, kind, to, centre(6));
  setup?.(r.w);
  r.bind();
  const s = h.sources[source]!;
  r.sched.bus.emit<NoiseEvent>("noise", { x: from, y: centre(6), level: s.level, radius: s.radius, source });
  r.sched.run(2);
  return { ...r, obs, got: r.heard() };
}

const wall = (x: number) => ({ x, y: 0, len: 24, axis: "v" as const, blocks: "both" as const });

describe("hearing.examples in detection.json", () => {
  for (const ex of raw.hearing.examples) {
    it(ex.id, () => {
      const cost = Object.entries(ex.crossings).reduce((a, [k, n]) => a + h.damping[k as DampingKind] * (n ?? 0), 0);
      const s = h.sources[ex.source]!;
      const level = hearLevel(h, ex.observer, s.radius, s.level, ex.distanceUnits, cost);
      expect(level > 0).toBe(ex.expect.heard);
      expect(level).toBe(ex.expect.level);
    });
  }
});

describe("footsteps by gait", () => {
  const runR = h.sources["footstep.run"]!.radius;

  // Critic round 3 G3-2: a run step on a hard floor (no surface bound reads as tile) always sends the guard to look.
  it("running is heard just inside its radius and on tile always investigated; walking at that distance is not heard", () => {
    const run = walk(51, 8, runR - 64);
    expect(run.noises.map((n) => n.source)).toContain("footstep.run");
    expect(run.heard().length).toBeGreaterThan(0);
    expect(run.heard()[0]).toMatchObject({ observer: run.obs, source: "footstep.run", investigate: true });
    expect(detectionOf(cfg, run.w, run.obs)!.meter).toBeGreaterThan(0);

    const w = walk(22, 13, runR - 64);
    expect(w.noises.map((n) => n.source)).toContain("footstep.walk");
    expect(w.heard()).toEqual([]);
  });

  it("crouching makes no noise at all", () => {
    const c = walk(10, 60, 128, true);
    expect(c.noises).toEqual([]);
    expect(c.heard()).toEqual([]);
  });

  it("the move mode by component id sets the gait", () => {
    const Action: ComponentType<{ mode: string }> = { id: "action", defaults: () => ({ mode: "walk" }), schema: { mode: { kind: "string" } } };
    const r = rig();
    r.w.register(Action as ComponentType<unknown>);
    const p = addPlayer(r.w, centre(4), centre(20));
    r.w.add(p, Action, { mode: "sneak" });
    r.bind();
    r.sched.step();
    // One sneak stride (strideByGait.sneak 320) at 31 units a tick.
    for (let i = 0; i < 11; i++) {
      r.w.get(p, Transform)!.y -= 31 / U;
      r.sched.step();
    }
    expect(r.events.filter((e) => e.type === "noise").map((e) => (e.payload as NoiseEvent).source)).toEqual(["footstep.sneak"]);
  });
});

describe("damping", () => {
  // Noise half a tile west of grid line 4, guard on the far side, 1.5 tiles apart.
  const from = 4 * U - 192;
  const near = 4 * U + 192;

  it("one wall is quieter than open floor; three walls stop a run", () => {
    const open = noiseAcross([], "footstep.run", from, near).got;
    const one = noiseAcross([wall(4)], "footstep.run", from, near).got;
    expect(open).toHaveLength(1);
    expect(one).toHaveLength(1);
    expect(one[0]!.level).toBeLessThan(open[0]!.level);
    expect(noiseAcross([wall(4), wall(5), wall(6)], "footstep.run", from, 6 * U + 64).got).toEqual([]);
  });

  it("a closed door damps more than an open one", () => {
    const door = (active: boolean) => (w: World) => {
      const e = w.create();
      w.add(e, Transform, { x: 4, y: 6, floor: 0, rot: 90 });
      w.add(e, Solid, { blocks: "both", shape: "edge", w: 1, active });
    };
    const closed = noiseAcross([], "door.close", from, near, "guard", door(true)).got[0]!;
    const opened = noiseAcross([], "door.close", from, near, "guard", door(false)).got[0]!;
    const none = noiseAcross([], "door.close", from, near).got[0]!;
    expect(closed.level).toBeLessThan(opened.level);
    expect(opened.level).toBeLessThan(none.level);
  });

  it("a shot is heard across rooms and sends the guard to look", () => {
    const got = noiseAcross([wall(4), wall(6)], "pistol", centre(1), centre(8)).got;
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ source: "pistol", investigate: true, x: centre(1) });
  });

  it("cameras do not hear, even point blank", () => {
    expect(noiseAcross([], "pistol", centre(4), centre(4) + 64, "camera").got).toEqual([]);
  });
});

describe("meter", () => {
  it("hearing raises the meter at most to its cap and never spots", () => {
    const r = noiseAcross([], "pistol", centre(4), centre(5));
    expect(detectionOf(cfg, r.w, r.obs)!.meter).toBe(hearingCap(cfg));
    for (let i = 0; i < 5; i++) r.sched.bus.emit<NoiseEvent>("noise", { x: centre(4), y: centre(6), source: "pistol" });
    r.sched.run(2);
    expect(detectionOf(cfg, r.w, r.obs)!.meter).toBe(hearingCap(cfg));
    expect(r.events.some((e) => e.type === "spot")).toBe(false);
  });

  it("a quiet sound adds level x meterPerLevel, then holds and drains like sight", () => {
    const r = noiseAcross([wall(4)], "footstep.run", 4 * U - 192, 4 * U + 192);
    const m = detectionOf(cfg, r.w, r.obs)!.meter;
    expect(m).toBe(r.got[0]!.level * h.meterPerLevel);
    r.sched.run(cfg.observers.guard.holdTicks);
    expect(detectionOf(cfg, r.w, r.obs)!.meter).toBe(m);
    r.sched.run(cfg.observers.guard.holdTicks);
    expect(detectionOf(cfg, r.w, r.obs)!.meter).toBe(0);
  });

  it("an NPC's footsteps are ignored, its gunshot is not", () => {
    const r = rig();
    addObserver(r.w, "guard", centre(6), centre(6));
    const npc = r.w.create();
    r.w.add(npc, Transform, { x: 4.5, y: 6.5, floor: 0, rot: 0 });
    r.w.add(npc, Role, { kind: "guard" });
    r.bind();
    r.sched.bus.emit<NoiseEvent>("noise", { x: centre(4), y: centre(6), source: "footstep.run", actor: npc });
    r.sched.bus.emit<NoiseEvent>("noise", { x: centre(4), y: centre(6), source: "pistol", actor: npc });
    r.sched.run(2);
    expect(r.heard().map((e) => e.source)).toEqual(["pistol"]);
  });
});

it("is deterministic: same script, same events and state hash", () => {
  const run = () => {
    const r = walk(51, 30, 600);
    return { hash: stateHash(r.w), ev: r.events.map((e) => `${e.tick}:${e.type}:${JSON.stringify(e.payload)}`) };
  };
  const a = run();
  expect(run()).toEqual(a);
  expect(a.ev.some((e) => e.includes(":heard:"))).toBe(true);
});
