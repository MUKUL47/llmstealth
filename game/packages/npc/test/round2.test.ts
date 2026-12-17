import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PluginManager, STIMULUS_EVENT, Scheduler, World, stateHash, type ComponentType, type EntityId, type GameEvent } from "@llmstealth/core";
import { Health, Inventory, Transform, actorsPlugin, basePlugin, bindLookup, bindOccupancy, moverPlugin, objectsPlugin, solidPlugin } from "@llmstealth/gameplay-base";
import { Detection, createSensesPlugin, type DetectionConfig } from "@llmstealth/senses";
import { Brain, GUARD_SPEC, bindNpcWorld, createNpcPlugin, type BrainSpec, type NpcRoute } from "../src/index.ts";
import { OPEN_MAP, bind, character, makeSim, states, type Sim } from "./kit.ts";

// Critic round 2, npc side: close-range fairness, radio check-ins, the alarm tiers, the exit guard, errands, breakers.
const U = 256;
const cfg = JSON.parse(readFileSync(new URL("../../../../content/design/detection.json", import.meta.url), "utf8")) as DetectionConfig;
const of = (log: GameEvent[], type: string) => log.filter((e) => e.type === type);
const brain = (sim: Sim, e: EntityId) => sim.world.get(e, Brain)!;
const STILL: BrainSpec = { ...GUARD_SPEC, routine: { pauseJitterPermille: 0, startPhaseTicks: 0 } };
// Stand-ins for world-rules' components, read by id.
const Alarm: ComponentType<{ level: string }> = { id: "alarm", defaults: () => ({ level: "calm" }), schema: { level: { kind: "string" } } };
const Fuse: ComponentType<{ checkFirst?: number }> = { id: "fuse", defaults: () => ({}), schema: { checkFirst: { kind: "entityRef", optional: true } } };

function sensedSim(seed = 1, spec: BrainSpec = STILL) {
  const world = new World(seed);
  const sched = new Scheduler(world, 0.05);
  const pm = new PluginManager({
    registerComponent: (t) => world.register(t),
    hasComponent: (id) => world.componentType(id) !== undefined,
    registerSystem: (s, o) => sched.addSystem(s, o),
  });
  const r = pm.install([basePlugin, solidPlugin, moverPlugin, actorsPlugin, objectsPlugin, createSensesPlugin(cfg), createNpcPlugin(spec)]);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  world.register(Alarm as ComponentType<unknown>);
  const log: GameEvent[] = [];
  sched.bus.on("*", (e) => void log.push(e));
  return { world, sched, log, step: (n = 1) => sched.run(n), emit: (t: string, p: unknown) => void sched.bus.emit(t, p) };
}

describe("close-range fairness (G1, G5)", () => {
  it("bumping into a guard that has not noticed the player is a spot, never a catch, and the catch waits for the beat", () => {
    const sim = sensedSim();
    // Facing west (rot 180), the player touching him from behind: he cannot see the player at all.
    const g = character(sim.world, "guard", 5.5, 5.5, { rot: 180 });
    const p = character(sim.world, "player", 6.15, 5.5);
    bindOccupancy(sim.world, OPEN_MAP);
    bindNpcWorld(sim.world, { detection: cfg });
    for (let i = 0; i < 100 && of(sim.log, "caught").length === 0; i++) sim.step();
    const spot = of(sim.log, "spot")[0]!;
    const caught = of(sim.log, "caught")[0]!;
    expect(spot.payload).toMatchObject({ observer: g, target: p });
    expect(sim.log.findIndex((e) => e.type === "spot")).toBeLessThan(sim.log.findIndex((e) => e.type === "caught"));
    const chase = sim.log.find((e) => e.type === "state" && (e.payload as { to: string }).to === "chase")!;
    expect(caught.tick! - chase.tick!).toBeGreaterThanOrEqual(GUARD_SPEC.reaction.beatTicks);
    expect(states(sim.log, g)).toEqual(["curious", "chase", "detain"]);
  });

  it("a spot opens with a frozen reaction beat before the chase moves", () => {
    const sim = makeSim(1, STILL);
    const g = character(sim.world, "guard", 2.5, 5.5);
    const p = character(sim.world, "player", 9.5, 5.5);
    bind(sim, OPEN_MAP);
    sim.step(2);
    const x0 = sim.world.get(g, Transform)!.x;
    sim.emit("spot", { observer: g, target: p, x: 9 * U + 128, y: 5 * U + 128, tick: sim.world.tick });
    sim.step(GUARD_SPEC.reaction.beatTicks + 1);
    expect(brain(sim, g).state).toBe("chase");
    expect(sim.world.get(g, Transform)!.x).toBe(x0);
    sim.step(5);
    expect(sim.world.get(g, Transform)!.x).toBeGreaterThan(x0);
  });
});

describe("radio check-ins (G11)", () => {
  function pair(seed: number) {
    const sim = makeSim(seed, STILL);
    const a = character(sim.world, "guard", 2.5, 2.5);
    const b = character(sim.world, "guard", 15.5, 9.5);
    character(sim.world, "player", 18.5, 1.5);
    bind(sim, OPEN_MAP);
    return { sim, a, b };
  }

  it("a guard that is down misses its check-in, and its partner reports it missing graceTicks later and searches", () => {
    const { sim, a, b } = pair(1);
    sim.step(5);
    sim.world.get(b, Health)!.state = "knockedOut";
    const due = brain(sim, b).checkAt;
    sim.step(due - sim.world.tick + GUARD_SPEC.checkIn.graceTicks + 2);
    const missing = of(sim.log, "guard_missing");
    expect(missing).toHaveLength(1);
    expect(missing[0]!.payload).toMatchObject({ npc: a, missing: b, x: 15 * U + 128, y: 9 * U + 128 });
    expect(missing[0]!.tick).toBe(due + GUARD_SPEC.checkIn.graceTicks);
    expect(brain(sim, a).state).toBe("investigate");
    expect(brain(sim, a).wary).toBe(true);
    sim.step(3 * GUARD_SPEC.checkIn.everyTicks);
    expect(of(sim.log, "guard_missing")).toHaveLength(1);
  });

  it("guards who answer are never reported missing", () => {
    const { sim } = pair(2);
    sim.step(4 * GUARD_SPEC.checkIn.everyTicks);
    expect(of(sim.log, "guard_missing")).toEqual([]);
  });

  it("a body already found needs no missing report", () => {
    const { sim, b } = pair(3);
    sim.step(5);
    // In front of his partner, who faces east.
    Object.assign(sim.world.get(b, Transform)!, { x: 6.5, y: 2.5 });
    sim.world.get(b, Health)!.state = "knockedOut";
    sim.step(2);
    expect(of(sim.log, "body_found")).toHaveLength(1);
    sim.step(2 * GUARD_SPEC.checkIn.everyTicks);
    expect(of(sim.log, "guard_missing")).toEqual([]);
  });

  it("is deterministic per seed and varies across seeds", () => {
    const due = (seed: number) => {
      const { sim, b } = pair(seed);
      sim.step(2);
      return brain(sim, b).checkAt;
    };
    expect(due(7)).toBe(due(7));
    expect(new Set([1, 2, 3, 4, 5, 6].map(due)).size).toBeGreaterThan(1);
  });
});

describe("alarm tiers", () => {
  it("guards on their route take the tier's awareness and drop back when it decays", () => {
    const sim = sensedSim();
    const g = character(sim.world, "guard", 5.5, 5.5);
    character(sim.world, "player", 18.5, 10.5);
    bindOccupancy(sim.world, OPEN_MAP);
    bindNpcWorld(sim.world, { detection: cfg });
    const alarm = sim.world.create();
    sim.world.add(alarm, Alarm as ComponentType<unknown>);
    sim.step(2);
    const aw = () => sim.world.get(g, Detection)!.awareness;
    expect(aw()).toBe("calm");
    (sim.world.get(alarm, Alarm as ComponentType<unknown>) as { level: string }).level = "alert";
    sim.step();
    expect(aw()).toBe("wary");
    (sim.world.get(alarm, Alarm as ComponentType<unknown>) as { level: string }).level = "lockdown";
    sim.step();
    expect(aw()).toBe("searching");
    (sim.world.get(alarm, Alarm as ComponentType<unknown>) as { level: string }).level = "calm";
    sim.step();
    expect(aw()).toBe("calm");
  });

  it("check-ins come twice as often under an alert", () => {
    const sim = makeSim(1, { ...STILL, checkIn: { ...STILL.checkIn, jitterTicks: 0 } });
    sim.world.register(Alarm as ComponentType<unknown>);
    const a = character(sim.world, "guard", 2.5, 2.5);
    bind(sim, OPEN_MAP);
    const alarm = sim.world.create();
    sim.world.add(alarm, Alarm as ComponentType<unknown>, { level: "alert" });
    sim.step(2);
    expect(Math.abs(brain(sim, a).checkAt - sim.world.tick - GUARD_SPEC.checkIn.everyTicks / 2)).toBeLessThanOrEqual(2);
  });
});

describe("the exit guard", () => {
  function exitWorld(level?: string) {
    const sim = makeSim(1, STILL);
    sim.world.register(Alarm as ComponentType<unknown>);
    const g1 = character(sim.world, "guard", 5.5, 5.5);
    const g2 = character(sim.world, "guard", 14.5, 9.5);
    const p = character(sim.world, "player", 8.5, 5.5);
    sim.world.add(p, Inventory, { items: ["access-log"] });
    const exit = sim.world.create();
    sim.world.add(exit, Transform, { x: 18, y: 10, rot: 0 });
    bindOccupancy(sim.world, OPEN_MAP);
    bindLookup(sim.world, { index: new Map([["exit-a", exit]]), assetTags: new Map([[exit, ["exit"]]]) });
    bindNpcWorld(sim.world, { objectiveItems: ["access-log"] });
    if (level) sim.world.add(sim.world.create(), Alarm as ComponentType<unknown>, { level });
    sim.step(2);
    return { sim, g1, g2, p };
  }

  it("spotted carrying the objective: the spotter radios, a second guard holds the nearest exit", () => {
    const { sim, g1, g2, p } = exitWorld();
    sim.emit("spot", { observer: g1, target: p, x: 8 * U + 128, y: 5 * U + 128, tick: sim.world.tick });
    sim.step(2);
    expect(brain(sim, g2).order).toBe("post");
    expect(brain(sim, g2).orderPts).toEqual([18 * U + 128, 10 * U + 128]);
    expect(brain(sim, g1).order).toBe("");
    for (let i = 0; i < 400 && Math.floor(sim.world.get(g2, Transform)!.x) !== 18; i++) sim.step();
    expect([Math.floor(sim.world.get(g2, Transform)!.x), Math.floor(sim.world.get(g2, Transform)!.y)]).toEqual([18, 10]);
  });

  it("spotted without the objective sends nobody to the exit", () => {
    const { sim, g1, g2, p } = exitWorld();
    sim.world.get(p, Inventory)!.items = [];
    sim.emit("spot", { observer: g1, target: p, x: 8 * U + 128, y: 5 * U + 128, tick: sim.world.tick });
    sim.step(2);
    expect(brain(sim, g2).order).toBe("");
  });

  it("a lockdown posts one guard at the exit nearest the player", () => {
    const { sim, g1, g2 } = exitWorld();
    sim.emit("alarm_level", { level: "lockdown", prev: "alert", cause: "spots", actor: 0 });
    sim.step(2);
    expect(brain(sim, g2).order).toBe("post");
    sim.emit("alarm_level", { level: "lockdown", prev: "alert", cause: "spots", actor: 0 });
    sim.step(2);
    expect([g1, g2].filter((g) => brain(sim, g).order === "post")).toEqual([g2]);
  });
});

describe("timed leave from the post (route errand)", () => {
  it("leaves every everyTicks, stays stayTicks at the errand point, then returns to the route", () => {
    const sim = makeSim(1, STILL);
    const route: NpcRoute = {
      id: "post",
      mode: "loop",
      waypoints: [{ floor: 0, at: { x: 3, y: 3 }, pause: 80, face: 180 }, { floor: 0, at: { x: 3, y: 3 }, pause: 40, face: 90 }],
      errand: { at: { x: 10, y: 3 }, everyTicks: 300, stayTicks: 100, face: 0 },
    };
    const g = character(sim.world, "guard", 3.5, 3.5, { route: "post" });
    character(sim.world, "player", 18.5, 10.5);
    bind(sim, OPEN_MAP, [route]);
    const tile = () => [Math.floor(sim.world.get(g, Transform)!.x), Math.floor(sim.world.get(g, Transform)!.y)];
    sim.step(290);
    expect(tile()).toEqual([3, 3]);
    let arrived = -1;
    for (let i = 0; i < 600 && arrived < 0; i++) {
      sim.step();
      if (tile()[0] === 10) arrived = sim.world.tick;
    }
    expect(arrived).toBeGreaterThan(300);
    sim.step(60);
    expect(tile()).toEqual([10, 3]);
    for (let i = 0; i < 400 && tile()[0] !== 3; i++) sim.step();
    expect(tile()).toEqual([3, 3]);
    expect(brain(sim, g).errandAt).toBeGreaterThan(arrived + 100);
  });
});

describe("a breaker with checkFirst", () => {
  it("the fixer looks at the named panel first, then walks to the real box and resets it", () => {
    const sim = makeSim(1, STILL);
    sim.world.register(Fuse as ComponentType<unknown>);
    const g = character(sim.world, "guard", 2.5, 2.5);
    const decoy = sim.world.create();
    sim.world.add(decoy, Transform, { x: 2, y: 9, rot: 0 });
    const box = sim.world.create();
    sim.world.add(box, Transform, { x: 16, y: 3, rot: 0 });
    sim.world.add(box, Fuse as ComponentType<unknown>, { checkFirst: decoy });
    bindOccupancy(sim.world, OPEN_MAP);
    bindNpcWorld(sim.world, { stimuli: { power_cut: { soundRadius: 40 * U, responders: { investigators: 1 }, maxResponse: "investigate", attracts: ["guard"], reset: { action: "relight", ticks: 20 } } } });
    sim.step(2);
    sim.emit(STIMULUS_EVENT, { kind: "power_cut", x: 10 * U, y: 5 * U, floor: 0, source: box, actor: 0, priority: 5, repeat: 0, resetAction: "relight", tick: sim.world.tick });
    let nearDecoy = -1;
    for (let i = 0; i < 1500 && of(sim.log, "npc_use").length === 0; i++) {
      sim.step();
      const t = sim.world.get(g, Transform)!;
      if (nearDecoy < 0 && Math.abs(t.x - 2.5) < 1.1 && Math.abs(t.y - 9.5) < 1.1) nearDecoy = sim.world.tick;
    }
    expect(nearDecoy).toBeGreaterThan(0);
    const use = of(sim.log, "npc_use")[0]!;
    expect(use.payload).toMatchObject({ npc: g, target: box, verb: "relight" });
    expect(use.tick!).toBeGreaterThan(nearDecoy);
  });
});

describe("determinism", () => {
  it("a run with check-ins, a knock-out and a bump hashes the same twice", () => {
    const run = () => {
      const sim = sensedSim(5, GUARD_SPEC);
      const a = character(sim.world, "guard", 5.5, 5.5, { rot: 180 });
      const b = character(sim.world, "guard", 15.5, 9.5);
      character(sim.world, "player", 12.5, 2.5);
      bindOccupancy(sim.world, OPEN_MAP);
      bindNpcWorld(sim.world, { detection: cfg });
      sim.step(10);
      sim.world.get(b, Health)!.state = "knockedOut";
      sim.step(1000);
      return `${stateHash(sim.world)} ${of(sim.log, "guard_missing").map((e) => e.tick).join(",")} ${a}`;
    };
    expect(run()).toBe(run());
  });
});
