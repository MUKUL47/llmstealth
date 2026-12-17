import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PluginManager, Scheduler, World, type ComponentType, type EntityId, type GameEvent } from "@llmstealth/core";
import { Inventory, Transform, actorsPlugin, basePlugin, bindLookup, bindOccupancy, moverPlugin, objectsPlugin, solidPlugin } from "@llmstealth/gameplay-base";
import { createSensesPlugin, type DetectionConfig } from "@llmstealth/senses";
import { Brain, ESCALATION_SPEC, GUARD_SPEC, Noticed, bindNpcWorld, createNpcPlugin, npcOrderPort, type BrainSpec, type NpcRoute } from "../src/index.ts";
import { SPLIT_MAP, OPEN_MAP, character, door } from "./kit.ts";

// Critic round 3, escalation side: notices count (G3-3), a door slammed in a chaser's face (G3-7, GI-4), and the
// exit post that beats director orders and never takes a post guard (G3-4).
const U = 256;
const cfg = JSON.parse(readFileSync(new URL("../../../../content/design/detection.json", import.meta.url), "utf8")) as DetectionConfig;
const STILL: BrainSpec = { ...GUARD_SPEC, routine: { pauseJitterPermille: 0, startPhaseTicks: 0 } };
const Alarm: ComponentType<{ level: string }> = { id: "alarm", defaults: () => ({ level: "calm" }), schema: { level: { kind: "string" } } };
const of = (log: GameEvent[], type: string) => log.filter((e) => e.type === type);

function sim(seed = 1) {
  const world = new World(seed);
  const sched = new Scheduler(world, 0.05);
  const pm = new PluginManager({ registerComponent: (t) => world.register(t), hasComponent: (id) => world.componentType(id) !== undefined, registerSystem: (s, o) => sched.addSystem(s, o) });
  const r = pm.install([basePlugin, solidPlugin, moverPlugin, actorsPlugin, objectsPlugin, createSensesPlugin(cfg), createNpcPlugin(STILL)]);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  world.register(Alarm as ComponentType<unknown>);
  const log: GameEvent[] = [];
  sched.bus.on("*", (e) => void log.push(e));
  return { world, sched, log, step: (n = 1) => sched.run(n), emit: (t: string, p: unknown) => void sched.bus.emit(t, p) };
}

describe("notices count (G3-3)", () => {
  it("one per guard per merge window; every second one is half an alarm step", () => {
    const s = sim();
    // Facing away and far: the guards never see the player on their own, only the emitted notices count.
    const g1 = character(s.world, "guard", 2.5, 2.5, { rot: 180 });
    const g2 = character(s.world, "guard", 2.5, 9.5, { rot: 180 });
    const p = character(s.world, "player", 18.5, 5.5);
    bindOccupancy(s.world, OPEN_MAP);
    bindNpcWorld(s.world, { detection: cfg });
    s.step(2);
    const notice = (g: EntityId) => s.emit("notice", { observer: g, target: p, x: 18 * U, y: 5 * U, tick: s.world.tick });
    notice(g1);
    s.step();
    notice(g1);
    s.step(5);
    expect(of(s.log, "noticed").map((e) => e.payload)).toEqual([{ npc: g1, target: p, count: 1, tick: expect.any(Number) }]);
    expect(of(s.log, "alarm_nudge")).toEqual([]);
    notice(g2);
    s.step(2);
    expect(of(s.log, "alarm_nudge").map((e) => e.payload)).toEqual([{ cause: "notices", actor: p, tick: expect.any(Number) }]);
    s.step(ESCALATION_SPEC.noticeMergeTicks);
    notice(g1);
    s.step(2);
    expect(s.world.get(p, Noticed)!.count).toBe(3);
  });

  it("a take-down in the reaction beat is half an alarm step", () => {
    const s = sim();
    const g = character(s.world, "guard", 2.5, 2.5);
    const p = character(s.world, "player", 3.5, 2.5);
    bindOccupancy(s.world, OPEN_MAP);
    bindNpcWorld(s.world, { detection: cfg });
    s.step();
    s.emit("takedown", { actor: p, target: g, kind: "subdue", x: 0, y: 0, role: "guard", reflex: true, tick: s.world.tick });
    s.emit("takedown", { actor: p, target: g, kind: "subdue", x: 0, y: 0, role: "guard", tick: s.world.tick });
    s.step(3);
    expect(of(s.log, "alarm_nudge").map((e) => (e.payload as { cause: string }).cause)).toEqual(["reflex"]);
  });
});

describe("a door slammed in a chaser's face (G3-7)", () => {
  function chase(slamOpen: boolean) {
    const s = sim();
    // Door on the v line x = 7 at row 4 (SPLIT_MAP's gap); the guard chases from the west, the player just east.
    const d = door(s.world, 7, 4, true);
    const g = character(s.world, "guard", 5.5, 4.5);
    const p = character(s.world, "player", 8.5, 4.5);
    bindOccupancy(s.world, SPLIT_MAP);
    bindNpcWorld(s.world, { detection: cfg });
    s.step(2);
    s.emit("spot", { observer: g, target: p, x: 8 * U + 128, y: 4 * U + 128, tick: s.world.tick });
    s.step(GUARD_SPEC.reaction.beatTicks + 2);
    expect(s.world.get(g, Brain)!.state).toBe("chase");
    if (!slamOpen) s.world.get(d, (s.world.componentType("solid") as ComponentType<{ active: boolean }>))!.active = true;
    s.emit("door_closed", { door: d, actor: p });
    s.step(2);
    return { s, g };
  }

  it("holds the chaser a beat when the shut door stands between them", () => {
    const { s, g } = chase(false);
    expect(s.world.get(g, Brain)!.react).toBeGreaterThanOrEqual(s.world.tick + ESCALATION_SPEC.slamTicks - 2);
  });

  it("does nothing while the line between them is still open", () => {
    const { s, g } = chase(true);
    expect(s.world.get(g, Brain)!.react).toBeLessThan(s.world.tick);
  });
});

describe("the exit post (G3-4)", () => {
  function world(post: boolean) {
    const s = sim();
    const routes: NpcRoute[] = [{ id: "post", mode: "loop", leash: 2, waypoints: [{ floor: 0, at: { x: 14, y: 9 }, pause: 100 }] }];
    const g1 = character(s.world, "guard", 5.5, 5.5);
    const g2 = character(s.world, "guard", 14.5, 9.5, post ? { route: "post" } : {});
    const p = character(s.world, "player", 8.5, 5.5);
    s.world.add(p, Inventory, { items: [] });
    const exit = s.world.create();
    s.world.add(exit, Transform, { x: 18, y: 10, rot: 0 });
    bindOccupancy(s.world, OPEN_MAP);
    bindLookup(s.world, { index: new Map([["exit-a", exit]]), assetTags: new Map([[exit, ["exit"]]]) });
    bindNpcWorld(s.world, { routes, detection: cfg });
    s.step(2);
    return { s, g1, g2 };
  }

  it("beats a director order: the guard drops his sweep and takes the post", () => {
    const { s, g2 } = world(false);
    expect(npcOrderPort.assign(s.world, g2, { kind: "sweep", room: "r", points: [{ x: 3 * U, y: 3 * U }] }, s.world.tick)).toBe(true);
    s.step(2);
    s.emit("alarm_level", { level: "lockdown", prev: "alert", cause: "spots", actor: 0 });
    s.step(2);
    expect(s.world.get(g2, Brain)!.order).toBe("post");
    expect(of(s.log, "exit_post").map((e) => (e.payload as { npc: number }).npc)).toEqual([g2]);
  });

  it("never pulls a post guard off his post: the next guard goes instead", () => {
    const { s, g1, g2 } = world(true);
    s.emit("alarm_level", { level: "lockdown", prev: "alert", cause: "spots", actor: 0 });
    s.step(2);
    expect(s.world.get(g2, Brain)!.order).toBe("");
    expect(s.world.get(g1, Brain)!.order).toBe("post");
  });
});

describe("radio roll call (audio SI-10)", () => {
  it("control calls each guard in turn, stagger apart, once per 45-90 s; a downed guard's call goes unanswered", () => {
    const s = sim(3);
    const g1 = character(s.world, "guard", 2.5, 2.5);
    const g2 = character(s.world, "guard", 15.5, 9.5);
    character(s.world, "player", 18.5, 1.5);
    bindOccupancy(s.world, OPEN_MAP);
    bindNpcWorld(s.world, { detection: cfg });
    s.step(2 * (GUARD_SPEC.checkIn.everyTicks + GUARD_SPEC.checkIn.jitterTicks) + 200);
    const calls = of(s.log, "radio_check").map((e) => ({ npc: (e.payload as { npc: number }).npc, tick: e.tick! }));
    expect(calls.map((c) => c.npc)).toEqual([g1, g2, g1, g2]);
    expect(calls[1]!.tick - calls[0]!.tick).toBe(ESCALATION_SPEC.rollCallStaggerTicks);
    const gap = calls[2]!.tick - calls[0]!.tick;
    expect(gap).toBeGreaterThanOrEqual(45 * 20);
    expect(gap).toBeLessThanOrEqual(90 * 20 + ESCALATION_SPEC.rollCallStaggerTicks);
    s.world.get(g2, (s.world.componentType("health") as ComponentType<{ state: string }>))!.state = "knockedOut";
    s.step(GUARD_SPEC.checkIn.everyTicks + GUARD_SPEC.checkIn.jitterTicks + 200);
    const missed = of(s.log, "radio_check").filter((e) => (e.payload as { missed?: boolean }).missed);
    expect(missed.length).toBeGreaterThanOrEqual(1);
    expect(new Set(missed.map((e) => (e.payload as { npc: number }).npc))).toEqual(new Set([g2]));
    expect(of(s.log, "guard_missing").map((e) => (e.payload as { missing: number }).missing)).toEqual([g2]);
  });
});
