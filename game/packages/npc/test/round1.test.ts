import { describe, expect, it } from "vitest";
import { STIMULUS_EVENT, stateHash, type ComponentType, type EntityId, type World } from "@llmstealth/core";
import { Container, Health, Interactable, Light, Mover, Solid, Switch, Transform } from "@llmstealth/gameplay-base";
import { Brain, GUARD_SPEC, bindNpcWorld, npcOrderPort, type NpcRoute } from "../src/index.ts";
import { OPEN_MAP, bind, character, makeSim, states, type Sim } from "./kit.ts";

// Critic round 1, npc side: escape window, grab, memory, wake reports, director orders, footsteps.
const U = 256;
const of = (sim: Sim, type: string) => sim.log.filter((e) => e.type === type);
const brain = (sim: Sim, e: EntityId) => sim.world.get(e, Brain)!;

function runUntil(sim: Sim, max: number, done: () => boolean): void {
  for (let i = 0; i < max; i++) {
    if (done()) return;
    sim.step();
  }
  throw new Error(`condition not met in ${max} ticks`);
}

// Stand-ins for world-rules' hidden and combat's grabbed components, matched by id as npc reads them.
const Hidden: ComponentType<{ container: number }> = { id: "hidden", defaults: () => ({ container: 0 }), schema: { container: { kind: "number", int: true, min: 0 } } };
const Grabbed: ComponentType<{ by: number }> = { id: "grabbed", defaults: () => ({ by: 0 }), schema: { by: { kind: "number", int: true, min: 0 } } };

function cabinet(world: World, x: number, y: number): EntityId {
  const k = world.create();
  world.add(k, Transform, { x, y, rot: 0 });
  world.add(k, Solid, { blocks: "both", shape: "tiles", w: 1, h: 1 });
  world.add(k, Container, {});
  return k;
}

// Spot, then lose the player at (lx, ly) tiles: senses reports lost sight, then lost track, and the guard searches.
function loseAt(sim: Sim, g: EntityId, p: EntityId, lx: number, ly: number): void {
  sim.emit("spot", { observer: g, target: p, x: lx * U + 128, y: ly * U + 128, tick: sim.world.tick });
  sim.step();
  sim.emit("lost_sight", { observer: g, target: p, lastX: lx * U + 128, lastY: ly * U + 128, tick: sim.world.tick });
  sim.step(20);
  sim.emit("lost_track", { observer: g, target: p, x: lx * U + 128, y: ly * U + 128, tick: sim.world.tick });
}

describe("escape window", () => {
  it("lost sight: the guard searches the last-seen point first, then goes back to its route wary", () => {
    const sim = makeSim();
    const g = character(sim.world, "guard", 2.5, 5.5);
    const p = character(sim.world, "player", 18.5, 10.5);
    bind(sim, OPEN_MAP);
    sim.step(2);
    loseAt(sim, g, p, 8, 5);
    runUntil(sim, 3, () => brain(sim, g).state === "search");
    expect(brain(sim, g).plan.slice(0, 3)).toEqual([8, 5, 0]);
    expect(brain(sim, g).hunted).toBe(true);
    runUntil(sim, 3000, () => brain(sim, g).state === "patrol");
    expect(states(sim.log, g)).toEqual(["chase", "search", "return", "patrol"]);
    expect(brain(sim, g).wary).toBe(true);
    expect(of(sim, "caught")).toEqual([]);
  });

  it("a guard who saw the player get into a container (hide_seen) pulls the player out", () => {
    const sim = makeSim();
    sim.world.register(Hidden);
    const g = character(sim.world, "guard", 2.5, 5.5);
    const p = character(sim.world, "player", 8.5, 5.5);
    const k = cabinet(sim.world, 9, 5);
    bind(sim, OPEN_MAP);
    sim.step(2);
    sim.world.add(p, Hidden, { container: k });
    sim.world.get(p, Solid)!.active = false;
    sim.world.get(p, Transform)!.x = 9.5;
    sim.emit("hide_seen", { observer: g, target: p, container: k, x: 8 * U + 128, y: 5 * U + 128, meter: 0, tick: sim.world.tick });
    runUntil(sim, 1500, () => of(sim, "caught").length > 0);
    expect(of(sim, "caught")[0]!.payload).toMatchObject({ npc: g, target: p });
  });

  it("a player who hid unseen survives the search, even in a cabinet beside the last-seen point", () => {
    const sim = makeSim();
    sim.world.register(Hidden);
    const g = character(sim.world, "guard", 2.5, 5.5);
    const p = character(sim.world, "player", 8.5, 5.5);
    const k = cabinet(sim.world, 9, 5);
    bind(sim, OPEN_MAP);
    sim.step(2);
    sim.world.add(p, Hidden, { container: k });
    sim.world.get(p, Solid)!.active = false;
    sim.world.get(p, Transform)!.x = 9.5;
    loseAt(sim, g, p, 8, 5);
    runUntil(sim, 3000, () => brain(sim, g).state === "patrol");
    expect(of(sim, "caught")).toEqual([]);
  });
});

describe("fix errands", () => {
  it("a cut fuse is restored after its reset time, even when the walk there is long", () => {
    const sim = makeSim();
    const g = character(sim.world, "guard", 1.5, 1.5);
    const fuse = sim.world.create();
    sim.world.add(fuse, Transform, { x: 18.5, y: 10.5, rot: 0 });
    bind(sim, OPEN_MAP);
    bindNpcWorld(sim.world, {
      stimuli: { power_cut: { soundRadius: 40 * U, responders: { investigators: 1 }, maxResponse: "search", attracts: ["guard"], reset: { action: "relight", ticks: 500 } } },
    });
    sim.step(2);
    sim.emit(STIMULUS_EVENT, { kind: "power_cut", x: 18 * U + 128, y: 10 * U + 128, floor: 0, source: fuse, resetAction: "relight" });
    runUntil(sim, 1500, () => of(sim, "npc_use").length > 0);
    expect(of(sim, "npc_use")[0]!.payload).toMatchObject({ npc: g, target: fuse, verb: "relight" });
    expect(of(sim, "npc_use")[0]!.tick).toBeGreaterThan(GUARD_SPEC.states.investigate.ticks);
  });
});

describe("take-down grab", () => {
  it("a grabbed guard keeps no routine, does not turn and ignores what it hears", () => {
    const route: NpcRoute = { id: "r", mode: "pingpong", waypoints: [{ floor: 0, at: { x: 2, y: 2 } }, { floor: 0, at: { x: 12, y: 2 } }] };
    const sim = makeSim();
    sim.world.register(Grabbed);
    const g = character(sim.world, "guard", 5.5, 2.5, { route: "r" });
    const p = character(sim.world, "player", 4.5, 2.5);
    bind(sim, OPEN_MAP, [route]);
    sim.step(5);
    sim.world.add(g, Grabbed, { by: p });
    sim.step(2);
    const t = sim.world.get(g, Transform)!;
    const before = { x: t.x, y: t.y, rot: t.rot, heading: sim.world.get(g, Mover)!.heading };
    sim.emit("heard", { observer: g, x: 4 * U, y: 2 * U, level: 30, investigate: true, tick: sim.world.tick });
    sim.step(40);
    expect({ x: t.x, y: t.y, rot: t.rot, heading: sim.world.get(g, Mover)!.heading }).toEqual(before);
    expect(states(sim.log, g)).toEqual([]);
    sim.world.remove(g, Grabbed);
    sim.step(20);
    expect(sim.world.get(g, Transform)!.x).not.toBe(before.x);
  });
});

describe("guard memory", () => {
  function lightsWorld() {
    const sim = makeSim();
    const g = character(sim.world, "guard", 9.5, 2.5);
    const l = sim.world.create();
    sim.world.add(l, Transform, { x: 6.5, y: 2.5, rot: 0 });
    sim.world.add(l, Light, { radius: 1024, group: "office" });
    const sw = sim.world.create();
    sim.world.add(sw, Transform, { x: 2.5, y: 2.5, rot: 0 });
    sim.world.add(sw, Switch, { group: "office" });
    sim.world.add(sw, Interactable, { actions: ["switch"] });
    const p = character(sim.world, "player", 18.5, 10.5);
    bind(sim, OPEN_MAP);
    sim.step(2);
    return { sim, g, l, sw, p };
  }
  const switchOff = (sim: Sim, l: EntityId, sw: EntityId, p: EntityId) => {
    sim.emit("lights_switched", { group: "office", on: false, switch: sw, actor: p });
    sim.step();
    sim.world.get(l, Light)!.on = false;
  };

  it("one checking detour per cause: the first lights-off gets a search, the second only the fix", () => {
    const { sim, g, l, sw, p } = lightsWorld();
    switchOff(sim, l, sw, p);
    runUntil(sim, 600, () => of(sim, "npc_use").length === 1);
    sim.world.get(l, Light)!.on = true;
    sim.emit("lights_switched", { group: "office", on: true, switch: sw, actor: g });
    sim.step();
    expect(brain(sim, g).state).toBe("search");
    expect(brain(sim, g).timer).toBeLessThanOrEqual(GUARD_SPEC.memory.detourTicks);
    expect(brain(sim, g).wary).toBe(true);
    runUntil(sim, 2000, () => brain(sim, g).state === "patrol");
    switchOff(sim, l, sw, p);
    runUntil(sim, 600, () => of(sim, "npc_use").length === 2);
    sim.step();
    expect(brain(sim, g).state).toBe("return");
    expect(brain(sim, g).memo).toEqual(["lights"]);
  });

  it("a coin gone from its start spot makes the passing guard wary and sends it to look once", () => {
    const sim = makeSim();
    const route: NpcRoute = { id: "r", mode: "pingpong", waypoints: [{ floor: 0, at: { x: 2, y: 5 } }, { floor: 0, at: { x: 16, y: 5 } }] };
    const g = character(sim.world, "guard", 2.5, 5.5, { route: "r" });
    const coin = sim.world.create();
    sim.world.add(coin, Transform, { x: 12.5, y: 6.5, rot: 0 });
    sim.world.add(coin, (sim.world.componentType("pickup") as ComponentType<{ item: string; kind: string }>), { item: "coin", kind: "gadget" });
    bind(sim, OPEN_MAP, [route]);
    sim.step(2);
    expect(brain(sim, g).clues.length).toBe(4);
    sim.world.destroy(coin);
    runUntil(sim, 600, () => brain(sim, g).state === "investigate");
    expect([brain(sim, g).px, brain(sim, g).py]).toEqual([12 * U + 128, 6 * U + 128]);
    expect(brain(sim, g).wary).toBe(true);
    expect(brain(sim, g).memo).toEqual(["missing"]);
    expect(brain(sim, g).clues).toEqual([]);
  });
});

describe("F29: waking up", () => {
  it("a knocked-out civilian does nothing, then wakes, goes to the nearest guard and reports; that guard searches", () => {
    const sim = makeSim();
    const guard = character(sim.world, "guard", 15.5, 5.5);
    const civ = character(sim.world, "civilian", 4.5, 5.5);
    bind(sim, OPEN_MAP);
    sim.step(2);
    sim.world.get(civ, Health)!.state = "knockedOut";
    sim.step(100);
    expect(of(sim, "report")).toEqual([]);
    expect(sim.world.get(civ, Transform)!.x).toBe(4.5);
    sim.world.get(civ, Health)!.state = "alive";
    runUntil(sim, 600, () => of(sim, "report").length > 0);
    expect(of(sim, "report")[0]!.payload).toMatchObject({ npc: civ, to: guard, x: 4 * U + 128, y: 5 * U + 128 });
    runUntil(sim, 1500, () => brain(sim, guard).state === "search");
  });

  it("a woken guard radios the nearest other guard, who comes to look", () => {
    const sim = makeSim();
    const a = character(sim.world, "guard", 3.5, 5.5);
    const b = character(sim.world, "guard", 15.5, 5.5);
    bind(sim, OPEN_MAP);
    sim.step(2);
    sim.world.get(a, Health)!.state = "knockedOut";
    sim.step(50);
    sim.world.get(a, Health)!.state = "alive";
    sim.step(3);
    expect(of(sim, "report")[0]!.payload).toMatchObject({ npc: a, to: b, x: 3 * U + 128, y: 5 * U + 128 });
    expect(brain(sim, a).state).toBe("search");
    expect(brain(sim, b).state).toBe("investigate");
  });
});

describe("director orders (NpcOrderPort)", () => {
  it("a held post is not replaced by a noise; seeing the intruder interrupts it, and it reads idle once calm", () => {
    const sim = makeSim();
    const g = character(sim.world, "guard", 2.5, 2.5);
    const p = character(sim.world, "player", 18.5, 10.5);
    bind(sim, OPEN_MAP);
    sim.step(2);
    expect(npcOrderPort.assign(sim.world, g, { kind: "post", x: 10 * U + 128, y: 2 * U + 128, face: { x: 10 * U + 128, y: 8 * U } }, sim.world.tick)).toBe(true);
    sim.step(5);
    sim.emit("heard", { observer: g, x: 2 * U, y: 9 * U, level: 30, investigate: true, tick: sim.world.tick });
    sim.emit("door_opened", { door: 0, actor: p });
    runUntil(sim, 400, () => Math.floor(sim.world.get(g, Transform)!.x) === 10 && brain(sim, g).hold > 0);
    expect(["patrol", "return"]).toContain(brain(sim, g).state);
    expect(npcOrderPort.status(sim.world, g)).toBe("working");
    sim.emit("notice", { observer: g, target: p, x: 14 * U, y: 6 * U, tick: sim.world.tick });
    sim.step(2);
    expect(npcOrderPort.status(sim.world, g)).toBe("interrupted");
    runUntil(sim, 3000, () => brain(sim, g).state === "patrol" || brain(sim, g).state === "return");
    expect(npcOrderPort.status(sim.world, g)).toBe("idle");
  });

  it("a sweep visits each point and reports done; release hands the guard back", () => {
    const sim = makeSim();
    const g = character(sim.world, "guard", 2.5, 2.5);
    bind(sim, OPEN_MAP);
    sim.step(2);
    npcOrderPort.assign(sim.world, g, { kind: "sweep", room: "hall", points: [{ x: 6 * U + 128, y: 2 * U + 128 }, { x: 6 * U + 128, y: 6 * U + 128 }] }, sim.world.tick);
    runUntil(sim, 800, () => npcOrderPort.status(sim.world, g) === "done");
    expect(Math.floor(sim.world.get(g, Transform)!.y)).toBe(6);
    npcOrderPort.release(sim.world, g);
    expect(npcOrderPort.status(sim.world, g)).toBe("idle");
    expect(npcOrderPort.assign(sim.world, g, { kind: "hold", x: 0, y: 0 }, sim.world.tick)).toBe(true);
    sim.world.get(g, Health)!.state = "knockedOut";
    sim.step();
    expect(npcOrderPort.status(sim.world, g)).toBe("down");
  });
});

describe("footsteps", () => {
  it("a walking guard makes one player-only footstep noise per stride", () => {
    const route: NpcRoute = { id: "r", mode: "loop", waypoints: [{ floor: 0, at: { x: 2, y: 2 } }, { floor: 0, at: { x: 14, y: 2 } }] };
    const sim = makeSim();
    const g = character(sim.world, "guard", 2.5, 2.5, { route: "r" });
    bind(sim, OPEN_MAP, [route]);
    sim.step(200);
    const steps = of(sim, "noise").map((e) => e.payload as { source: string; actor: number; audience: string });
    expect(steps.length).toBeGreaterThan(5);
    expect(steps.every((s) => s.actor === g && s.source === "footstep.walk" && s.audience === "player")).toBe(true);
  });
});

describe("determinism", () => {
  it("same seed, same hash through a hunt and a search", () => {
    const run = () => {
      const sim = makeSim(5);
      sim.world.register(Hidden);
      const g = character(sim.world, "guard", 2.5, 5.5);
      const p = character(sim.world, "player", 18.5, 10.5);
      cabinet(sim.world, 9, 7);
      bind(sim, OPEN_MAP);
      sim.step(2);
      loseAt(sim, g, p, 8, 5);
      sim.step(800);
      return `${of(sim, "state").map((e) => `${e.tick}:${JSON.stringify(e.payload)}`).join("\n")}\n${stateHash(sim.world)}`;
    };
    expect(run()).toBe(run());
  });
});
