import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  EventCatalog,
  PluginManager,
  STIMULUS_DECL,
  Scheduler,
  World,
  createEmitCheck,
  stateHash,
  type ComponentType,
  type EntityId,
  type EventDecl,
  type EventField,
  type EventFieldType,
  type EventIssue,
  type GameEvent,
  type StimulusEvent,
} from "@llmstealth/core";
import { Interactable, Inventory, Light, Mover, Pickup, Role, Solid, Transform, actorsPlugin, basePlugin, bindOccupancy, moverPlugin, objectsPlugin, solidPlugin } from "@llmstealth/gameplay-base";
import { ActorAction, Facing, createActionsPlugin } from "@llmstealth/actions";
import {
  DEFAULT_DISTRACTIONS_CONFIG,
  DISTRACTION_EVENTS as EV,
  DISTRACTION_EVENT_DECLS,
  Device,
  Mark,
  createDistractionsPlugin,
  type DeviceRefusedEvent,
  type DeviceStoppedEvent,
  type LandedEvent,
  type NoiseEvent,
  type PocketedEvent,
} from "../src/index.ts";

// 16x12 room with border walls and a wall block at tile column 6, rows 5..7.
const rect = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
const map = {
  size: { w: 16, h: 12 },
  floors: [{ id: 0, blocks: [rect(0, 0, 16, 1), rect(0, 11, 16, 1), rect(0, 1, 1, 10), rect(15, 1, 1, 10), rect(6, 5, 1, 3)] }],
};

// Stand-in for world-rules' facility `circuit`, which distractions reads by id only.
const FakeCircuit: ComponentType<{ id: string; powered: boolean; lightOn: boolean }> = {
  id: "circuit",
  defaults: () => ({ id: "", powered: true, lightOn: true }),
  schema: { id: { kind: "string" }, powered: { kind: "bool" }, lightOn: { kind: "bool" } },
};

const u = (tile: number) => tile * 256;

// The events distractions emits and listens to, as the plugins catalog declares them (copied: distractions does not
// depend on plugins). Every emit in every test is checked against them, as the dev-mode check does in the game.
const e = (type: EventFieldType, optional = false): EventField => ({ type, optional });
const CATALOG: EventDecl[] = [
  STIMULUS_DECL,
  ...DISTRACTION_EVENT_DECLS,
  { name: "noise", version: 1, category: "stimulus", description: "sound", payload: { x: e("int"), y: e("int"), source: e("string"), level: e("int", true), radius: e("int", true), actor: e("entity", true), floor: e("int", true), tick: e("int", true) } },
  { name: "interact", version: 1, category: "action", description: "use", payload: { actor: e("entity"), target: e("entity"), verb: e("string"), tick: e("int") } },
  { name: "npc_use", version: 1, category: "npc", description: "npc use", payload: { npc: e("entity"), target: e("entity"), verb: e("string"), tick: e("int") } },
  { name: "lights_switched", version: 1, category: "rule", description: "lights", payload: { group: e("string"), on: e("bool"), switch: e("entity"), actor: e("entity") } },
  { name: "power_cut", version: 1, category: "rule", description: "power", payload: { circuit: e("string"), box: e("entity"), actor: e("entity") } },
  { name: "action_refused", version: 1, category: "action", description: "refused", payload: { actor: e("entity"), action: e("string"), reason: e("string"), tick: e("int") } },
];

function setup(items: string[] = []) {
  const w = new World(1);
  const sched = new Scheduler(w);
  const pm = new PluginManager({ registerComponent: (t) => w.register(t), registerSystem: (s, order) => sched.addSystem(s, order) });
  const actions = createActionsPlugin();
  const d = createDistractionsPlugin(actions.registry);
  expect(pm.install([basePlugin, solidPlugin, moverPlugin, objectsPlugin, actorsPlugin, actions.plugin, d.plugin])).toMatchObject({ ok: true });
  const built = EventCatalog.build(CATALOG);
  if (!built.ok) throw new Error(built.errors.join("\n"));
  const issues: EventIssue[] = [];
  const own = new Set([...(d.plugin.manifest.emits ?? []), "action_refused", "interact"]);
  const systems = new Set(d.plugin.manifest.provides!.systems);
  sched.bus.check = createEmitCheck({
    catalog: built.catalog,
    // Throws run inside actions.run, so their events come attributed to the actions host.
    pluginOf: (s) => (systems.has(s) ? d.plugin.manifest.id : s === "actions.run" ? "base.actions" : undefined),
    emitsOf: () => own,
    report: (i) => void issues.push(i),
  });
  w.register(FakeCircuit as ComponentType<unknown>);
  const events: GameEvent[] = [];
  sched.bus.on("*", (e) => events.push(e));
  const player = w.create();
  w.add(player, Transform, { x: 3.5, y: 6.5, rot: 0, floor: 0 });
  w.add(player, Mover, { radius: 90 });
  w.add(player, Solid, { blocks: "move", shape: "circle", radius: 90 });
  w.add(player, ActorAction);
  w.add(player, Inventory, { items: [...items], keys: [], capacity: 8 });
  bindOccupancy(w, map);
  const cmd = (type: string, payload?: unknown) => sched.commands.push({ tick: w.tick, source: "input", actor: player, type, payload });
  const of = <P>(type: string) => events.filter((e) => e.type === type).map((e) => e.payload as P);
  const device = (kind: string, powered = true) => {
    const e = w.create();
    w.add(e, Transform, { x: 10, y: 8, rot: 0, floor: 0 });
    w.add(e, Device, { kind });
    w.add(e, Interactable, { range: 384, actions: [DEFAULT_DISTRACTIONS_CONFIG.devices[kind]!.triggerVerb], enabled: true });
    w.add(e, FakeCircuit, { id: "c1", powered, lightOn: true });
    return e;
  };
  return { w, sched, player, cmd, of, events, device, issues, config: d.config };
}

// Every test ends by checking that each emit matched the catalog.
const clean = (g: ReturnType<typeof setup>) => expect(g.issues).toEqual([]);

describe("throwing", () => {
  it("a coin lands at the target and makes a noise and a stimulus with the coin's radius", () => {
    const g = setup(["coin"]);
    g.cmd("throw", { x: 896, y: 640 });
    g.sched.run(30);
    const [landed] = g.of<LandedEvent>(EV.landed);
    expect(landed).toMatchObject({ item: "coin", x: 896, y: 640, broke: false, actor: g.player });
    expect(g.of<NoiseEvent>(EV.noise)).toEqual([{ x: 896, y: 640, level: 30, radius: 1024, source: "coin_land", actor: g.player, floor: 0, tick: expect.any(Number) }]);
    expect(g.of<StimulusEvent>(EV.stimulus)).toEqual([
      { kind: "coin_land", x: 896, y: 640, floor: 0, soundRadius: 1024, sightCue: "none", priority: 4, category: "distraction", source: landed!.entity, actor: g.player, repeat: 0, resetAction: "pickup" },
    ]);
    expect(g.w.get(g.player, Inventory)!.items).toEqual([]);
    clean(g);
  });

  it("a range clamp pulls a far aim back along the line", () => {
    const g = setup(["coin"]);
    g.cmd("throw", { x: 896, y: 1664 - u(20) });
    g.sched.run(30);
    // Straight north 8 tiles (coin range) would be y = -384: the outer wall row stops it first.
    expect(g.of<LandedEvent>(EV.landed)[0]).toMatchObject({ x: 896, y: 256 + 32 });
    clean(g);
  });

  it("a wall in the way stops it short, inside the last open tile", () => {
    const g = setup(["coin"]);
    g.cmd("throw", { x: u(10) + 128, y: 1664 });
    g.sched.run(30);
    expect(g.of<{ blocked: boolean }>(EV.thrown)[0]!.blocked).toBe(true);
    expect(g.of<LandedEvent>(EV.landed)[0]).toMatchObject({ x: u(6) - 1 - 32, y: 1664 });
    clean(g);
  });

  it("a landed coin is a pickup the player's use reaches again; an NPC's pickup pockets it", () => {
    const g = setup(["coin"]);
    g.cmd("throw", { x: 896, y: 640 });
    g.sched.run(30);
    const coin = g.of<LandedEvent>(EV.landed)[0]!.entity;
    expect(g.w.get(coin, Pickup)).toMatchObject({ item: "coin", kind: "gadget" });
    const t = g.w.get(g.player, Transform)!;
    t.x = 3.5;
    t.y = 2.5;
    g.cmd("interact");
    g.sched.run(20);
    // world-rules' pickup path turns this interact into the item going back to the bag.
    expect(g.of("interact")).toMatchObject([{ actor: g.player, target: coin, verb: "take" }]);
    const npc = g.w.create();
    g.sched.bus.emit("npc_use", { npc, target: coin, verb: "pickup", tick: g.w.tick });
    g.sched.run(2);
    expect(g.of<PocketedEvent>(EV.pocketed)).toMatchObject([{ npc, entity: coin, item: "coin" }]);
    expect(g.w.isAlive(coin)).toBe(false);
    clean(g);
  });

  it("a bottle breaks: louder, seen, leaves shards, cannot be picked up", () => {
    const g = setup(["bottle"]);
    g.cmd("throw", { x: 896, y: 640 });
    g.sched.run(30);
    const landed = g.of<LandedEvent>(EV.landed)[0]!;
    expect(landed.broke).toBe(true);
    expect(g.w.get(landed.entity, Mark)).toMatchObject({ kind: "shards", item: "bottle" });
    expect(g.w.has(landed.entity, Pickup)).toBe(false);
    expect(g.w.has(landed.entity, Interactable)).toBe(false);
    expect(g.of<NoiseEvent>(EV.noise)[0]).toMatchObject({ level: 60, radius: 1792 });
    const [s] = g.of<StimulusEvent>(EV.stimulus);
    expect(s).toMatchObject({ kind: "bottle_smash", sightCue: "object", source: landed.entity });
    expect(s!.resetAction).toBeUndefined();
    clean(g);
  });

  it("nothing to throw is refused", () => {
    const g = setup([]);
    g.cmd("throw", { x: 896, y: 640 });
    g.sched.run(10);
    expect(g.of<{ reason: string }>("action_refused").map((r) => r.reason)).toEqual(["nothing_to_throw"]);
    clean(g);
  });

  it("the same trick again inside the window counts a repeat and loses priority", () => {
    const g = setup(["can", "can", "can"]);
    for (let i = 0; i < 3; i++) {
      g.cmd("throw", { x: 896, y: 640 });
      g.sched.run(30);
    }
    expect(g.of<StimulusEvent>(EV.stimulus).map((s) => [s.repeat, s.priority])).toEqual([
      [0, 4],
      [1, 3],
      [2, 2],
    ]);
    clean(g);
  });
});

describe("devices", () => {
  const interact = (g: ReturnType<typeof setup>, target: EntityId, verb: string) => g.sched.bus.emit("interact", { actor: g.player, target, verb, tick: g.w.tick });

  it("a triggered printer pulses until its duration ends, then cools down", () => {
    const g = setup();
    const p = g.device("printer");
    interact(g, p, "jam");
    const spec = g.config.devices.printer!;
    g.sched.run(spec.durationTicks + 10);
    const noises = g.of<NoiseEvent>(EV.noise);
    expect(noises).toHaveLength(spec.durationTicks / spec.pulseTicks);
    expect(noises[0]).toMatchObject({ x: u(10) + 128, y: u(8) + 128, level: 35, radius: 768, source: "printer_jam" });
    expect(g.of<StimulusEvent>(EV.stimulus)[0]).toEqual({ kind: "printer_jam", x: u(10) + 128, y: u(8) + 128, floor: 0, soundRadius: 768, sightCue: "none", priority: 2, category: "ambient", source: p, actor: g.player, repeat: 0, resetAction: "fix" });
    expect(g.of<DeviceStoppedEvent>(EV.deviceStopped)).toMatchObject([{ device: p, why: "duration" }]);
    expect(g.w.get(p, Device)!.state).toBe("cooldown");
    clean(g);
  });

  it("can be started through the interact action", () => {
    const g = setup();
    const p = g.device("printer");
    const t = g.w.get(g.player, Transform)!;
    t.x = 9.8;
    t.y = 8.5;
    g.cmd("interact", { verb: "jam" });
    g.sched.run(20);
    expect(g.of(EV.deviceStarted)).toHaveLength(1);
    expect(g.w.get(p, Device)!.state).toBe("on");
    clean(g);
  });

  it("an unpowered printer cannot start", () => {
    const g = setup();
    const p = g.device("printer", false);
    interact(g, p, "jam");
    g.sched.run(60);
    expect(g.of(EV.deviceStarted)).toEqual([]);
    expect(g.of<DeviceRefusedEvent>(EV.deviceRefused)).toMatchObject([{ device: p, reason: "no_power" }]);
    expect(g.of(EV.noise)).toEqual([]);
    clean(g);
  });

  it("losing power stops a running printer", () => {
    const g = setup();
    const p = g.device("printer");
    interact(g, p, "jam");
    g.sched.run(30);
    g.w.get(p, FakeCircuit)!.powered = false;
    g.sched.run(5);
    expect(g.of<DeviceStoppedEvent>(EV.deviceStopped)).toMatchObject([{ device: p, why: "power" }]);
    clean(g);
  });

  it("an NPC's npc_use with the stimulus's reset verb stops it, and the noise ends", () => {
    const g = setup();
    const p = g.device("printer");
    const npc = g.w.create();
    interact(g, p, "jam");
    g.sched.run(50);
    const verb = g.of<StimulusEvent>(EV.stimulus)[0]!.resetAction!;
    g.sched.bus.emit("npc_use", { npc, target: p, verb, tick: g.w.tick });
    g.sched.run(2);
    const heard = g.of(EV.noise).length;
    g.sched.run(200);
    expect(g.of<DeviceStoppedEvent>(EV.deviceStopped)).toMatchObject([{ device: p, actor: npc, why: "reset" }]);
    expect(g.of(EV.noise)).toHaveLength(heard);
    clean(g);
  });

  it("a radio with no duration plays until reset; an alarm clock waits its delay", () => {
    const g = setup();
    const radio = g.device("radio");
    interact(g, radio, "tune");
    g.sched.run(2000);
    expect(g.w.get(radio, Device)!.state).toBe("on");
    const clock = g.device("alarm_clock");
    interact(g, clock, "set");
    g.sched.run(2);
    expect(g.w.get(clock, Device)!.state).toBe("armed");
    const before = g.of<StimulusEvent>(EV.stimulus).filter((s) => s.source === clock).length;
    g.sched.run(g.config.devices.alarm_clock!.delayTicks);
    expect(before).toBe(0);
    expect(g.w.get(clock, Device)!.state).toBe("on");
    clean(g);
  });
});

describe("lights", () => {
  it("switching a room dark emits a light cue at the middle of its lights; a guard switching does not", () => {
    const g = setup();
    const lamp = (x: number, y: number) => {
      const e = g.w.create();
      g.w.add(e, Transform, { x, y, rot: 0, floor: 0 });
      g.w.add(e, Light, { group: "office" });
    };
    lamp(2, 2);
    lamp(4, 2);
    const sw = g.w.create();
    g.w.add(sw, Transform, { x: 1, y: 3, rot: 0, floor: 0 });
    g.sched.step();
    g.sched.bus.emit("lights_switched", { group: "office", on: false, switch: sw, actor: g.player });
    g.sched.run(2);
    expect(g.of<StimulusEvent>(EV.stimulus)).toEqual([
      { kind: "lights_off", x: u(3) + 128, y: u(2) + 128, floor: 0, soundRadius: 0, sightCue: "light", priority: 3, category: "tamper", source: sw, actor: g.player, repeat: 0, resetAction: "relight" },
    ]);
    expect(g.of(EV.noise)).toEqual([]);
    const guard = g.w.create();
    g.w.add(guard, Role, { kind: "guard" });
    g.sched.step();
    g.sched.bus.emit("lights_switched", { group: "office", on: false, switch: sw, actor: guard });
    g.sched.bus.emit("lights_switched", { group: "office", on: true, switch: sw, actor: g.player });
    g.sched.run(2);
    expect(g.of<StimulusEvent>(EV.stimulus)).toHaveLength(1);
    clean(g);
  });
});

describe("data and determinism", () => {
  it("engine defaults match content/design/distractions.json", () => {
    const json = JSON.parse(readFileSync(new URL("../../../../content/design/distractions.json", import.meta.url), "utf8"));
    expect(json.engine).toEqual(JSON.parse(JSON.stringify(DEFAULT_DISTRACTIONS_CONFIG)));
  });

  it("a coin never leads to a full search", () => {
    expect(DEFAULT_DISTRACTIONS_CONFIG.stimuli.coin_land!.maxResponse).not.toBe("search");
  });

  it("the same throws and devices give the same state hash and events", () => {
    const run = () => {
      const g = setup(["coin", "bottle", "can"]);
      const p = g.device("printer");
      g.sched.bus.emit("interact", { actor: g.player, target: p, verb: "jam", tick: 0 });
      g.cmd("throw", { x: u(10) + 128, y: 1664 });
      g.sched.run(20);
      g.cmd("throw", { x: 896, y: 640, item: "bottle" });
      g.sched.run(20);
      g.cmd("throw", { x: u(2), y: u(9) });
      g.sched.run(100);
      clean(g);
      return { hash: stateHash(g.w), events: JSON.stringify(g.events) };
    };
    const a = run();
    const b = run();
    expect(a.hash).toBe(b.hash);
    expect(a.events).toBe(b.events);
  });
});

describe("coin recovery with the real world rules (critic round 2 G12)", () => {
  // Test only: world-rules turns the take into the bag again (distractions does not depend on it).
  async function rig() {
    const { worldRulesPlugin } = await import("../../world-rules/src/index.ts");
    const w = new World(1);
    const sched = new Scheduler(w);
    const pm = new PluginManager({ registerComponent: (t) => w.register(t), registerSystem: (s, order) => sched.addSystem(s, order) });
    const actions = createActionsPlugin();
    const d = createDistractionsPlugin(actions.registry);
    expect(pm.install([basePlugin, solidPlugin, moverPlugin, objectsPlugin, actorsPlugin, actions.plugin, d.plugin, worldRulesPlugin])).toMatchObject({ ok: true });
    const events: GameEvent[] = [];
    sched.bus.on("*", (e) => events.push(e));
    const player = w.create();
    w.add(player, Transform, { x: 3.5, y: 6.5, rot: 0, floor: 0 });
    w.add(player, Mover, { radius: 90 });
    w.add(player, ActorAction);
    w.add(player, Inventory, { items: ["coin"], keys: [], capacity: 8 });
    bindOccupancy(w, map);
    const cmd = (type: string, payload?: unknown) => sched.commands.push({ tick: w.tick, source: "input", actor: player, type, payload });
    const landed = () => events.filter((e) => e.type === EV.landed).map((e) => e.payload as LandedEvent);
    return { w, sched, player, cmd, landed, events };
  }

  it("a thrown coin nobody pocketed goes back in the bag from the next tile over, and throws again", async () => {
    const g = await rig();
    g.cmd("throw", { x: u(3) + 128, y: u(2) + 128 });
    g.sched.run(30);
    expect(g.w.get(g.player, Inventory)!.items).toEqual([]);
    const coin = g.landed()[0]!.entity;
    // One tile below the coin's tile (critic round 2 G6: the next tile is in reach).
    const t = g.w.get(g.player, Transform)!;
    t.x = 3.5;
    t.y = 3.55;
    g.w.add(g.player, Facing, { deg: 270 });
    g.cmd("interact");
    g.sched.run(20);
    expect(g.w.isAlive(coin)).toBe(false);
    expect(g.w.get(g.player, Inventory)!.items).toEqual(["coin"]);
    g.cmd("throw", { x: u(10), y: u(3) });
    g.sched.run(30);
    expect(g.landed()).toHaveLength(2);
  });

  it("a coin a guard pocketed is gone for good", async () => {
    const g = await rig();
    g.cmd("throw", { x: u(3) + 128, y: u(2) + 128 });
    g.sched.run(30);
    const coin = g.landed()[0]!.entity;
    g.sched.bus.emit("npc_use", { npc: 99, target: coin, verb: "pickup", tick: g.w.tick });
    g.sched.run(2);
    expect(g.w.isAlive(coin)).toBe(false);
    g.w.get(g.player, Transform)!.y = 3.55;
    g.cmd("interact");
    g.sched.run(20);
    expect(g.w.get(g.player, Inventory)!.items).toEqual([]);
  });
});
