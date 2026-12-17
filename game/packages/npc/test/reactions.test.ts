import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PluginManager, Scheduler, World, stateHash, type EntityId, type GameEvent } from "@llmstealth/core";
import {
  Health,
  Interactable,
  Light,
  Solid,
  Switch,
  Transform,
  actorsPlugin,
  basePlugin,
  bindOccupancy,
  moverPlugin,
  objectsPlugin,
  occupancyOf,
  solidPlugin,
  type OccupancyMap,
} from "@llmstealth/gameplay-base";
import { Detection, createHearingPlugin, createSensesPlugin, type DetectionConfig } from "@llmstealth/senses";
import { Brain, CameraFeed, Carried, GUARD_SPEC, NPC_ROLE_SPECS, bindNpcWorld, createNpcPlugin, type NpcRoute } from "../src/index.ts";
import { OPEN_MAP, SPLIT_MAP, bind, character, door, makeSim, type Sim } from "./kit.ts";

const U = 256;
const cfg = JSON.parse(readFileSync(new URL("../../../../content/design/detection.json", import.meta.url), "utf8")) as DetectionConfig;

const of = (sim: Sim, type: string) => sim.log.filter((e) => e.type === type);
const brain = (sim: Sim, e: EntityId) => sim.world.get(e, Brain)!;
const statesOf = (sim: Sim, e: EntityId) =>
  of(sim, "state").filter((x) => (x.payload as { npc: number }).npc === e).map((x) => (x.payload as { to: string }).to);

function runUntil(sim: Sim, max: number, done: () => boolean): number {
  for (let i = 0; i < max; i++) {
    if (done()) return i;
    sim.step();
  }
  throw new Error(`condition not met in ${max} ticks`);
}

function lamp(world: World, x: number, y: number, group = ""): EntityId {
  const l = world.create();
  world.add(l, Transform, { x, y, rot: 0 });
  world.add(l, Light, { radius: 1024, group });
  return l;
}

function lightSwitch(world: World, x: number, y: number, group: string): EntityId {
  const sw = world.create();
  world.add(sw, Transform, { x, y, rot: 0 });
  world.add(sw, Switch, { group });
  world.add(sw, Interactable, { actions: ["switch"] });
  return sw;
}

describe("civilian", () => {
  it("witness -> flees to the nearest guard -> reports -> the guard investigates; panic decays back to work", () => {
    const sim = makeSim();
    const near = character(sim.world, "guard", 15.5, 5.5);
    const far = character(sim.world, "guard", 19.5, 11.5);
    const civ = character(sim.world, "civilian", 3.5, 5.5);
    const p = character(sim.world, "player", 1.5, 1.5);
    bind(sim, OPEN_MAP);
    sim.step(2);
    sim.emit("witness", { observer: civ, target: p, x: 2 * U, y: 2 * U, tick: sim.world.tick });
    runUntil(sim, 400, () => of(sim, "report").length > 0);
    expect(of(sim, "report")[0]!.payload).toMatchObject({ npc: civ, to: near, x: 2 * U, y: 2 * U });
    sim.step(2);
    expect(brain(sim, near).state).toBe("investigate");
    expect([brain(sim, near).px, brain(sim, near).py]).toEqual([2 * U, 2 * U]);
    expect(brain(sim, far).state).toBe("patrol");
    runUntil(sim, NPC_ROLE_SPECS.civilian.shakenTicks + 5, () => statesOf(sim, civ).at(-1) === "work");
    expect(statesOf(sim, civ)).toEqual(["flee", "shaken", "work"]);
  });

  it("a civilian who sees a body reports it", () => {
    const sim = makeSim();
    const g = character(sim.world, "guard", 1.5, 10.5, { rot: 90 });
    const civ = character(sim.world, "civilian", 10.5, 5.5, { rot: 0 });
    const body = character(sim.world, "guard", 13.5, 5.5);
    sim.world.get(body, Health)!.state = "knockedOut";
    bind(sim, OPEN_MAP);
    runUntil(sim, 600, () => of(sim, "report").length > 0);
    expect(of(sim, "report")[0]!.payload).toMatchObject({ npc: civ, to: g, x: 13 * U + 128, y: 5 * U + 128 });
  });

  it("works its schedule and an item it carries moves with it", () => {
    const sim = makeSim();
    const route: NpcRoute = { id: "day", mode: "loop", waypoints: [{ floor: 0, at: { x: 3, y: 3 }, pause: 20 }, { floor: 0, at: { x: 10, y: 3 }, pause: 20 }] };
    const civ = character(sim.world, "civilian", 3.5, 3.5, { route: "day" });
    const cart = sim.world.create();
    sim.world.add(cart, Transform, { x: 4, y: 3.5, rot: 0 });
    sim.world.add(cart, Carried, { by: civ, ox: 128, oy: 0 });
    bind(sim, OPEN_MAP, [route]);
    runUntil(sim, 600, () => Math.floor(sim.world.get(civ, Transform)!.x) === 10);
    sim.step();
    expect(sim.world.get(cart, Transform)!.x).toBe(sim.world.get(civ, Transform)!.x + 0.5);
    runUntil(sim, 600, () => Math.floor(sim.world.get(civ, Transform)!.x) === 3);
  });
});

describe("guard reactions to changes", () => {
  it("a light group switched off near its route -> walks to the switch and uses it", () => {
    const sim = makeSim();
    const g = character(sim.world, "guard", 9.5, 2.5);
    const l = lamp(sim.world, 6.5, 2.5, "office");
    const sw = lightSwitch(sim.world, 2.5, 2.5, "office");
    const p = character(sim.world, "player", 18.5, 10.5);
    bind(sim, OPEN_MAP);
    sim.step(2);
    // World rules flips the light and emits in the same tick; the brain sees both on the next.
    sim.emit("lights_switched", { group: "office", on: false, switch: sw, actor: p });
    sim.step();
    sim.world.get(l, Light)!.on = false;
    runUntil(sim, 600, () => of(sim, "npc_use").length > 0);
    expect(of(sim, "npc_use")[0]!.payload).toMatchObject({ npc: g, target: sw, verb: "switch" });
    expect(Math.floor(sim.world.get(g, Transform)!.x)).toBe(2);
    // The first lights-off of the mission earns a checking search and leaves the guard wary.
    expect(brain(sim, g).state).toBe("search");
    expect(brain(sim, g).wary).toBe(true);
  });

  it("lights dark from the start or switched off by an NPC are left alone", () => {
    const sim = makeSim();
    const g = character(sim.world, "guard", 9.5, 2.5);
    sim.world.get(lamp(sim.world, 6.5, 2.5, "dark"), Light)!.on = false;
    const l2 = lamp(sim.world, 7.5, 2.5, "npc");
    lightSwitch(sim.world, 2.5, 2.5, "dark");
    const sw = lightSwitch(sim.world, 3.5, 2.5, "npc");
    bind(sim, OPEN_MAP);
    sim.step(2);
    sim.emit("lights_switched", { group: "npc", on: false, switch: sw, actor: g });
    sim.step();
    sim.world.get(l2, Light)!.on = false;
    sim.step(200);
    expect(of(sim, "npc_use")).toEqual([]);
  });

  it("a door closed at start found open -> the guard walks over and closes it", () => {
    const sim = makeSim();
    const g = character(sim.world, "guard", 4.5, 4.5);
    const d = door(sim.world, 7, 4, false);
    const p = character(sim.world, "player", 12.5, 1.5);
    bind(sim, SPLIT_MAP);
    sim.step(2);
    sim.emit("door_opened", { door: d, actor: p });
    sim.step();
    sim.world.get(d, Solid)!.active = false;
    occupancyOf(sim.world)!.sync(sim.world);
    runUntil(sim, 600, () => of(sim, "npc_use").length > 0);
    expect(of(sim, "npc_use")[0]!.payload).toMatchObject({ npc: g, target: d, verb: "close" });
    expect(of(sim, "door_noticed").map((e) => e.payload)).toMatchObject([{ npc: g, door: d }]);
  });

  it("a door opened by an NPC is not tampering", () => {
    const sim = makeSim();
    const g = character(sim.world, "guard", 4.5, 4.5);
    const d = door(sim.world, 7, 4, false);
    bind(sim, SPLIT_MAP);
    sim.step(2);
    sim.emit("door_opened", { door: d, actor: g });
    sim.step();
    sim.world.get(d, Solid)!.active = false;
    occupancyOf(sim.world)!.sync(sim.world);
    sim.step(300);
    expect(of(sim, "npc_use")).toEqual([]);
  });

  it("a body seen -> one body_found, every guard lastingly wary, the finder investigates", () => {
    const sim = makeSim();
    const g = character(sim.world, "guard", 3.5, 5.5, { rot: 0 });
    const other = character(sim.world, "guard", 18.5, 1.5, { rot: 180 });
    const body = character(sim.world, "civilian", 7.5, 5.5);
    sim.world.get(body, Health)!.state = "knockedOut";
    bind(sim, OPEN_MAP);
    sim.step(4);
    expect(of(sim, "body_found").map((e) => e.payload)).toMatchObject([{ npc: g, body }]);
    expect(brain(sim, g).state).toBe("investigate");
    expect(brain(sim, g).wary && brain(sim, other).wary).toBe(true);
    sim.step(2000);
    expect(of(sim, "body_found").length).toBe(1);
    expect(brain(sim, g).state).toBe("patrol");
    expect(brain(sim, g).wary).toBe(true);
  });

  it("a body behind the guard is not seen", () => {
    const sim = makeSim();
    character(sim.world, "guard", 3.5, 5.5, { rot: 180 });
    const body = character(sim.world, "civilian", 7.5, 5.5);
    sim.world.get(body, Health)!.state = "dead";
    bind(sim, OPEN_MAP);
    sim.step(20);
    expect(of(sim, "body_found")).toEqual([]);
  });
});

// v walls across the whole height at x = 6, 8 and 10.
const WALLS: OccupancyMap = {
  size: { w: 16, h: 8 },
  floors: [{ id: 0, blocks: [], edges: [6, 8, 10].map((x) => ({ x, y: 0, len: 8, axis: "v" as const })) }],
};

function sensesWorld(map: OccupancyMap, hearing: boolean) {
  const world = new World(2);
  const sched = new Scheduler(world, 0.05);
  const pm = new PluginManager({ registerComponent: (t) => world.register(t), hasComponent: (id) => world.componentType(id) !== undefined, registerSystem: (s, o) => sched.addSystem(s, o) });
  const plugins = [basePlugin, solidPlugin, moverPlugin, actorsPlugin, objectsPlugin, createSensesPlugin(cfg), ...(hearing ? [createHearingPlugin(cfg)] : []), createNpcPlugin()];
  expect(pm.install(plugins).ok).toBe(true);
  const log: GameEvent[] = [];
  sched.bus.on("*", (e) => void log.push(e));
  return { world, sched, log, bind: () => (bindOccupancy(world, map), bindNpcWorld(world, { detection: cfg })) };
}

describe("hearing (senses heard events)", () => {
  it("a heard sound marked investigate sends the guard to its source", () => {
    const sim = makeSim();
    const g = character(sim.world, "guard", 3.5, 3.5);
    bind(sim, OPEN_MAP);
    sim.step(2);
    sim.emit("heard", { observer: g, x: 12 * U, y: 8 * U, level: 40, source: "pistol", actor: 0, investigate: true, tick: sim.world.tick });
    sim.step(2);
    expect(brain(sim, g).state).toBe("investigate");
    expect([brain(sim, g).px, brain(sim, g).py]).toEqual([12 * U, 8 * U]);
  });

  it("a faint heard sound only turns the guard toward it", () => {
    const sim = makeSim();
    const g = character(sim.world, "guard", 3.5, 3.5, { rot: 0 });
    bind(sim, OPEN_MAP);
    sim.step(2);
    sim.emit("heard", { observer: g, x: 3 * U + 128, y: 9 * U, level: 3, source: "footstep.run", actor: 0, investigate: false, tick: sim.world.tick });
    sim.step(30);
    expect(statesOf(sim, g)).toEqual(["curious"]);
    expect(sim.world.get(g, Transform)!.rot).toBe(90);
  });

  function noiseAt(x: number) {
    const s = sensesWorld(WALLS, true);
    const g = character(s.world, "guard", 5.5, 4.5, { rot: 180 });
    const p = character(s.world, "player", x, 4.5);
    s.bind();
    s.sched.run(2);
    s.sched.bus.emit("noise", { x: Math.floor(x * U), y: 4 * U + 128, radius: 6 * U, level: 100, source: "test", actor: p });
    s.sched.run(3);
    return { ...s, g };
  }

  it("with the real hearing: a noise through one wall reaches the guard, through three walls it does not", () => {
    const one = noiseAt(7.5);
    expect(one.log.filter((e) => e.type === "heard").map((e) => (e.payload as { observer: number }).observer)).toEqual([one.g]);
    expect(one.world.get(one.g, Brain)!.state).not.toBe("patrol");
    const three = noiseAt(10.5);
    expect(three.log.filter((e) => e.type === "heard")).toEqual([]);
    expect(three.world.get(three.g, Brain)!.state).toBe("patrol");
  });
});

describe("camera and operator", () => {
  function camSim(before?: (sim: Sim, cam: EntityId) => void) {
    const sim = makeSim();
    const op = character(sim.world, "operator", 2.5, 2.5);
    const cam = sim.world.create();
    sim.world.add(cam, Transform, { x: 10.5, y: 1.5, rot: 90 });
    sim.world.add(cam, CameraFeed, { circuit: "east" });
    const p = character(sim.world, "player", 10.5, 5.5);
    bind(sim, OPEN_MAP);
    sim.step(2);
    before?.(sim, cam);
    sim.step(1);
    const at = sim.world.tick;
    sim.emit("spot", { observer: cam, target: p, x: 10 * U, y: 5 * U, tick: at });
    return { sim, op, cam, at };
  }

  it("a camera spot raises the alarm through the operator after the confirm delay", () => {
    const { sim, op, cam, at } = camSim();
    runUntil(sim, 200, () => of(sim, "alarm_raised").length > 0);
    const ev = of(sim, "alarm_raised")[0]!;
    expect(ev.payload).toMatchObject({ npc: op, camera: cam, x: 10 * U, y: 5 * U });
    expect(ev.tick - at).toBeGreaterThanOrEqual(NPC_ROLE_SPECS.operator.confirmTicks);
    expect(ev.tick - at).toBeLessThanOrEqual(NPC_ROLE_SPECS.operator.confirmTicks + 2);
  });

  it("no alarm from a looped feed, a feed looped during the confirm, or a camera without power", () => {
    const looped = camSim((sim, cam) => sim.emit("feed_looped", { camera: cam }));
    looped.sim.step(200);
    expect(of(looped.sim, "alarm_raised")).toEqual([]);
    const late = camSim();
    late.sim.step(20);
    late.sim.emit("feed_looped", {});
    late.sim.step(200);
    expect(of(late.sim, "alarm_raised")).toEqual([]);
    const dark = camSim((sim) => sim.emit("power_cut", { circuit: "east" }));
    dark.sim.step(200);
    expect(of(dark.sim, "alarm_raised")).toEqual([]);
  });

  it("no alarm when the operator is down", () => {
    const { sim, op } = camSim();
    sim.world.get(op, Health)!.state = "knockedOut";
    sim.step(200);
    expect(of(sim, "alarm_raised")).toEqual([]);
  });
});

describe("drone", () => {
  it("stays docked until the alarm level reaches alert, then patrols; docks again when it falls", () => {
    const sim = makeSim();
    const route: NpcRoute = { id: "sky", mode: "loop", waypoints: [{ floor: 0, at: { x: 10, y: 2 } }, { floor: 0, at: { x: 10, y: 8 } }] };
    const d = character(sim.world, "drone", 2.5, 2.5, { route: "sky" });
    bind(sim, OPEN_MAP, [route]);
    sim.step(100);
    expect(sim.world.get(d, Transform)!.x).toBe(2.5);
    sim.emit("alarm_level", { level: "calm", prev: "calm", cause: "", actor: 0 });
    sim.step(50);
    expect(sim.world.get(d, Transform)!.x).toBe(2.5);
    sim.emit("alarm_level", { level: "alert", prev: "calm", cause: "camera", actor: 0 });
    runUntil(sim, 600, () => Math.floor(sim.world.get(d, Transform)!.x) === 10);
    sim.emit("alarm_level", { level: "calm", prev: "alert", cause: "decay", actor: 0 });
    runUntil(sim, 800, () => statesOf(sim, d).at(-1) === "docked");
    expect(Math.floor(sim.world.get(d, Transform)!.x)).toBe(2);
  });
});

describe("radio", () => {
  it("a guard that spots calls guards in radio range: they come to look; far ones do not", () => {
    const sim = makeSim();
    const caller = character(sim.world, "guard", 3.5, 3.5);
    const near = character(sim.world, "guard", 9.5, 3.5);
    const far = character(sim.world, "guard", 19.5, 11.5);
    const p = character(sim.world, "player", 5.5, 8.5);
    bind(sim, OPEN_MAP);
    sim.step(2);
    sim.emit("spot", { observer: caller, target: p, x: 5 * U, y: 8 * U, tick: sim.world.tick });
    sim.step(2);
    expect(of(sim, "radio_call").map((e) => e.payload)).toMatchObject([{ npc: caller, to: [near] }]);
    expect(brain(sim, near).state).toBe("investigate");
    expect(brain(sim, far).state).toBe("patrol");
  });

  it("with the real senses: the called guard's meter rises to just past suspicious and it is searching", () => {
    const world = new World(2);
    const sched = new Scheduler(world, 0.05);
    const pm = new PluginManager({ registerComponent: (t) => world.register(t), hasComponent: (id) => world.componentType(id) !== undefined, registerSystem: (s, o) => sched.addSystem(s, o) });
    expect(pm.install([basePlugin, solidPlugin, moverPlugin, actorsPlugin, objectsPlugin, createSensesPlugin(cfg), createNpcPlugin()]).ok).toBe(true);
    const caller = character(world, "guard", 3.5, 3.5, { rot: 180 });
    const near = character(world, "guard", 9.5, 3.5, { rot: 0 });
    const p = character(world, "player", 5.5, 10.5);
    bindOccupancy(world, OPEN_MAP);
    bindNpcWorld(world, { detection: cfg });
    sched.run(3);
    sched.bus.emit("spot", { observer: caller, target: p, x: 5 * U, y: 10 * U, tick: world.tick });
    sched.run(2);
    const raised = Math.floor((cfg.units.meterMax * GUARD_SPEC.radio.meterPermille) / 1000);
    // One tick of drain may follow the raise (the target is out of sight).
    expect(world.get(near, Detection)!.meter).toBeGreaterThanOrEqual(raised - cfg.observers.guard.drainPerTick);
    expect(world.get(near, Detection)!.awareness).toBe("searching");
  });
});

describe("determinism", () => {
  function trace(seed: number): string {
    const sim = makeSim(seed);
    const route: NpcRoute = { id: "r", mode: "pingpong", waypoints: [{ floor: 0, at: { x: 2, y: 2 }, pause: 30 }, { floor: 0, at: { x: 12, y: 2 } }] };
    character(sim.world, "guard", 2.5, 2.5, { route: "r" });
    const g2 = character(sim.world, "guard", 15.5, 9.5);
    const civ = character(sim.world, "civilian", 6.5, 8.5, { route: "r" });
    character(sim.world, "operator", 1.5, 10.5);
    const cam = sim.world.create();
    sim.world.add(cam, Transform, { x: 10.5, y: 1.5, rot: 90 });
    sim.world.add(cam, CameraFeed, {});
    const p = character(sim.world, "player", 18.5, 5.5);
    const body = character(sim.world, "civilian", 12.5, 6.5);
    sim.world.get(body, Health)!.state = "dead";
    bind(sim, OPEN_MAP, [route]);
    sim.step(40);
    sim.emit("witness", { observer: civ, target: p, x: 18 * U, y: 5 * U, tick: sim.world.tick });
    sim.emit("spot", { observer: cam, target: p, x: 18 * U, y: 5 * U, tick: sim.world.tick });
    sim.step(100);
    sim.emit("heard", { observer: g2, x: 14 * U, y: 4 * U, level: 50, source: "test", actor: p, investigate: true, tick: sim.world.tick });
    sim.step(1500);
    return `${sim.log.map((e) => `${e.tick}:${e.type}:${JSON.stringify(e.payload)}`).join("\n")}\n${stateHash(sim.world)}`;
  }

  it("same seed gives the same trace and state hash with civilians, operator and reactions", () => {
    const a = trace(9);
    expect(a).toBe(trace(9));
    expect(a).toContain(":report:");
    expect(a).toContain(":alarm_raised:");
  });
});
