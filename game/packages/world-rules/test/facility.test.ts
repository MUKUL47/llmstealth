import { PluginManager, Scheduler, World, type ComponentType, type EntityId, type GameEvent, type Plugin } from "@llmstealth/core";
import { Health, Inventory, Light, Lockable, Role, Solid, Transform, bindLookup, bindOccupancy, spawnMap } from "@llmstealth/gameplay-base";
import { parseMap } from "../../schema/src/index.ts";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONTENT_PLUGINS, loadContent } from "../../headless/src/content-host.ts";
import {
  Alarm,
  AlarmPanel,
  Hidden,
  Circuit,
  CodeNote,
  Codelock,
  Codes,
  Fuse,
  Portal,
  alarmOf,
  createFacilityPlugin,
  createWorldRulesPlugin,
  isBodyVisible,
  type FacilityConfig,
  type InteractEvent,
} from "../src/index.ts";

const content = loadContent();
if (!content.ok) throw new Error(content.errors.join("\n"));
const registry = content.registry;
const rawMap = JSON.parse(readFileSync(new URL("../../../maps/harbour-4.json", import.meta.url), "utf8"));

const LOCKDOWN_DOORS = ["door-break-storage", "door-stair"];

// Every world-rules payload carries the tick it was emitted on; checked here once so the cases compare the rest.
function shown(e: GameEvent): readonly [string, unknown] {
  const { tick, ...rest } = e.payload as Record<string, unknown>;
  expect(tick).toBe(e.tick);
  return [e.type, rest] as const;
}

function facility(cfg: Partial<FacilityConfig> = {}, extra: ComponentType<unknown>[] = []) {
  const world = new World(1);
  const sched = new Scheduler(world);
  const pm = new PluginManager({
    registerComponent: (t) => world.register(t),
    hasComponent: (id) => world.componentType(id) !== undefined,
    registerSystem: (s, o) => sched.addSystem(s, o),
  });
  const stub: Plugin = {
    manifest: { id: "test.stub-body", version: "0.1.0", kind: "gameplay", requires: {}, provides: { components: extra.map((t) => t.id) } },
    install: (ctx) => extra.forEach((t) => ctx.registerComponent(t)),
  };
  const plugins = [...DEFAULT_CONTENT_PLUGINS.filter((p) => p.manifest.kind !== "content"), createWorldRulesPlugin(), createFacilityPlugin(cfg), ...(extra.length ? [stub] : [])];
  const r = pm.install(plugins);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  const map = parseMap(rawMap);
  const s = spawnMap(world, map, registry, (id) => world.componentType(id));
  if (!s.ok) throw new Error(s.errors.join("\n"));
  bindOccupancy(world, map);
  const id = (name: string) => s.index.get(name)!;
  const tags = new Map(s.assetTags);
  for (const n of LOCKDOWN_DOORS) tags.set(id(n), [...(tags.get(id(n)) ?? []), "lockdown"]);
  bindLookup(world, { index: s.index, assetTags: tags });
  const player = world.create();
  world.add(player, Transform, { x: 1.5, y: 9.5 });
  world.add(player, Role, { kind: "player" });
  world.add(player, Inventory);
  world.add(player, Solid, { blocks: "move", shape: "circle", radius: 90 });
  const events: GameEvent[] = [];
  sched.bus.on("*", (e) => void events.push(e));
  const send = <P>(type: string, payload: P) => {
    events.length = 0;
    sched.bus.emit<P>(type, payload);
    sched.step();
    sched.step();
    return events.filter((e) => e.type !== type).map(shown);
  };
  const act = (actor: EntityId, target: EntityId, verb: string) => send<InteractEvent>("interact", { actor, target, verb, tick: world.tick });
  const make = (): EntityId => {
    const e = world.create();
    world.add(e, Transform, { x: 2, y: 2 });
    return e;
  };
  // One step to get the alarm singleton created before tests poke it.
  sched.step();
  return { world, sched, id, player, act, send, make, events };
}

describe("power", () => {
  it("cutting a fuse turns off exactly its circuit's members and restoring brings them back", () => {
    const h = facility();
    const w = h.world;
    const lamps = Array.from({ length: 13 }, (_, i) => h.id(`lamp-${i + 1}`));
    // Lamps 1-4 on circuit a, 5-6 on b, the rest on none; lamp 2 starts switched off.
    lamps.slice(0, 4).forEach((e) => w.add(e, Circuit, { id: "a" }));
    lamps.slice(4, 6).forEach((e) => w.add(e, Circuit, { id: "b" }));
    lamps.forEach((e) => (w.get(e, Light)!.on = true));
    w.get(lamps[1]!, Light)!.on = false;
    const camera = h.make();
    w.add(camera, Circuit, { id: "a" });
    const box = h.make();
    w.add(box, Fuse, { circuit: "a" });
    const before = lamps.map((e) => w.get(e, Light)!.on);

    expect(h.act(h.player, box, "cut")).toEqual([["power_cut", { circuit: "a", box, actor: h.player }]]);
    lamps.forEach((e, i) => expect(w.get(e, Light)!.on).toBe(i < 4 ? false : before[i]));
    expect(w.get(camera, Circuit)!.powered).toBe(false);
    lamps.slice(4, 6).forEach((e) => expect(w.get(e, Circuit)!.powered).toBe(true));
    expect(h.act(h.player, box, "cut")).toEqual([]);

    expect(h.act(h.player, box, "restore")).toEqual([["power_restored", { circuit: "a", box, actor: h.player }]]);
    expect(lamps.map((e) => w.get(e, Light)!.on)).toEqual(before);
    expect(w.get(camera, Circuit)!.powered).toBe(true);
  });

  it("an NPC's npc_use restore or relight brings a cut circuit back; cut is not a reset verb", () => {
    const h = facility();
    const box = h.make();
    h.world.add(box, Fuse, { circuit: "a", powered: false });
    const guard = h.id("guard-post");
    expect(h.send("npc_use", { npc: guard, target: box, verb: "cut", tick: 0 })).toEqual([]);
    expect(h.send("npc_use", { npc: guard, target: box, verb: "restore", tick: 0 })).toEqual([["power_restored", { circuit: "a", box, actor: guard }]]);
    expect(h.send("npc_use", { npc: guard, target: box, verb: "restore", tick: 0 })).toEqual([]);
    h.act(h.player, box, "cut");
    expect(h.send("npc_use", { npc: guard, target: box, verb: "relight", tick: 0 })).toEqual([["power_restored", { circuit: "a", box, actor: guard }]]);
  });

  it("a breaker cuts every circuit it names, one event each, and resets itself after autoRestoreTicks", () => {
    const h = facility();
    const w = h.world;
    const [ups, hall] = [h.make(), h.make()];
    w.add(ups, Circuit, { id: "ups" });
    w.add(hall, Circuit, { id: "server-hall" });
    const box = h.make();
    w.add(box, Fuse, { circuit: "server-hall", also: "ups, server-hall", autoRestoreTicks: 10 });
    expect(h.act(h.player, box, "cut")).toEqual([
      ["power_cut", { circuit: "server-hall", box, actor: h.player }],
      ["power_cut", { circuit: "ups", box, actor: h.player }],
    ]);
    expect([w.get(ups, Circuit)!.powered, w.get(hall, Circuit)!.powered]).toEqual([false, false]);
    h.events.length = 0;
    for (let i = 0; i < 10; i++) h.sched.step();
    expect(h.events.filter((e) => e.type === "power_restored").map((e) => (e.payload as { circuit: string; actor: number }).circuit)).toEqual(["server-hall", "ups"]);
    expect([w.get(ups, Circuit)!.powered, w.get(hall, Circuit)!.powered, w.get(box, Fuse)!.powered]).toEqual([true, true, true]);
  });

  it("a fix before the reset cancels the timer", () => {
    const h = facility();
    const box = h.make();
    h.world.add(box, Fuse, { circuit: "a", autoRestoreTicks: 50 });
    h.act(h.player, box, "cut");
    h.send("npc_use", { npc: h.id("guard-post"), target: box, verb: "restore", tick: 0 });
    expect(h.world.get(box, Fuse)!.left).toBe(0);
  });

  it("an unpowered device refuses interaction", () => {
    const h = facility();
    const panel = h.make();
    h.world.add(panel, AlarmPanel);
    h.world.add(panel, Circuit, { id: "a", powered: false });
    expect(h.act(h.player, panel, "raise")).toEqual([["no_power", { actor: h.player, target: panel, circuit: "a" }]]);
    expect(alarmOf(h.world).level).toBe("calm");
  });
});

describe("alarm and lockdown", () => {
  it("N spots raise the alarm", () => {
    const h = facility({ spotsToAlarm: 3, spotMergeTicks: 0 });
    expect(h.send("spot", { observer: 1, target: h.player })).toEqual([]);
    expect(h.send("spot", { observer: 1, target: h.player })).toEqual([]);
    expect(h.send("spot", { observer: 1, target: h.player })).toEqual([["alarm_level", { level: "alert", prev: "calm", cause: "spots", actor: 0 }]]);
    expect(alarmOf(h.world)).toMatchObject({ level: "alert", spots: 0, raises: 1 });
  });

  it("spots within spotMergeTicks are one sighting", () => {
    const h = facility({ spotsToAlarm: 2, spotMergeTicks: 100 });
    expect(h.send("spot", { observer: 1, target: h.player })).toEqual([]);
    expect(h.send("spot", { observer: 2, target: h.player })).toEqual([]);
    expect(alarmOf(h.world).spots).toBe(1);
    for (let i = 0; i < 100; i++) h.sched.step();
    expect(h.send("spot", { observer: 1, target: h.player })).toEqual([["alarm_level", { level: "alert", prev: "calm", cause: "spots", actor: 0 }]]);
  });

  it("escalation tiers: a found body and a missing guard each raise one tier, and each tier decays one step", () => {
    const h = facility({ alertTicks: 30, lockdownTicks: 20, raisesToLockdown: 2 });
    const guard = h.id("guard-post");
    expect(h.send("body_found", { npc: guard, body: 99, x: 0, y: 0, tick: 0 })).toEqual([["alarm_level", { level: "alert", prev: "calm", cause: "body", actor: guard }]]);
    const up = h.send("guard_missing", { npc: guard, missing: 99, x: 0, y: 0, tick: 0 }).filter(([t]) => t === "alarm_level");
    expect(up).toEqual([["alarm_level", { level: "lockdown", prev: "alert", cause: "missing", actor: guard }]]);
    for (let i = 0; i < 20; i++) h.sched.step();
    expect(alarmOf(h.world).level).toBe("alert");
    for (let i = 0; i < 30; i++) h.sched.step();
    expect(alarmOf(h.world).level).toBe("calm");
  });

  it("critic round 4 G4-3: the alert does not time out while a guard reported missing is still down", () => {
    const FakeBrain: ComponentType<{ reported: boolean }> = { id: "brain", defaults: () => ({ reported: false }), schema: { reported: { kind: "bool" } } };
    const h = facility({ alertTicks: 30 }, [FakeBrain as ComponentType<unknown>]);
    const guard = h.id("guard-post");
    h.world.add(guard, FakeBrain, { reported: true });
    h.world.get(guard, Health)!.state = "knockedOut";
    h.send("guard_missing", { npc: 0, missing: guard, x: 0, y: 0, tick: 0 });
    for (let i = 0; i < 100; i++) h.sched.step();
    expect(alarmOf(h.world).level).toBe("alert");
    h.world.get(guard, Health)!.state = "alive";
    h.sched.step();
    expect(alarmOf(h.world).level).toBe("calm");
  });

  it("lockdown locks tagged doors, closes open ones, and ends after its timer", () => {
    const h = facility({ alertTicks: 50, lockdownTicks: 10 });
    const w = h.world;
    const doors = LOCKDOWN_DOORS.map(h.id).sort((a, b) => a - b);
    const [shut, open] = [h.id("door-break-storage"), h.id("door-stair")];
    const other = h.id("door-manager-side");
    expect(w.get(open, Solid)!.active).toBe(false);
    const out = h.send("alarm_raised", { npc: h.id("guard-post"), lockdown: true }).map(([t]) => t);
    expect(out).toEqual(["alarm_level", "alarm_level", "lockdown_started", "door_closed"]);
    expect(alarmOf(w).level).toBe("lockdown");
    for (const d of doors) expect(w.get(d, Lockable)!.locked).toBe(true);
    expect(w.get(open, Solid)!.active).toBe(true);
    expect(w.get(other, Lockable)!.locked).toBe(false);
    expect(h.act(h.player, shut, "open")).toEqual([["door_locked", { door: shut, actor: h.player, key: "" }]]);
    h.events.length = 0;
    for (let i = 0; i < 10; i++) h.sched.step();
    expect(h.events.map((e) => e.type)).toContain("lockdown_ended");
    expect(alarmOf(w).level).toBe("alert");
    for (const d of doors) expect(w.get(d, Lockable)!.locked).toBe(false);
  });

  it("a second raise during an alert escalates; the panel silences it", () => {
    const h = facility({ raisesToLockdown: 2 });
    const panel = h.make();
    h.world.add(panel, AlarmPanel);
    h.act(h.player, panel, "raise");
    expect(alarmOf(h.world).level).toBe("alert");
    h.act(h.player, panel, "raise");
    expect(alarmOf(h.world).level).toBe("lockdown");
    expect(h.act(h.player, panel, "silence").map(([t]) => t)).toEqual(["lockdown_ended", "alarm_level"]);
    expect(h.world.get(h.id("door-stair"), Lockable)!.locked).toBe(false);
    expect(h.world.query(Alarm)).toHaveLength(1);
  });
});

// Stand-in for combat's `body`, registered by id the way combat does, so this package's tests never import combat.
const StubBody: ComponentType<{ carrier: number; hidden: boolean; container: number; solid: boolean }> = {
  id: "body",
  defaults: () => ({ carrier: 0, hidden: false, container: 0, solid: false }),
  schema: {
    carrier: { kind: "number", int: true, min: 0 },
    hidden: { kind: "bool" },
    container: { kind: "number", int: true, min: 0 },
    solid: { kind: "bool" },
  },
};

describe("bodies", () => {
  it("installs next to a plugin that owns the `body` component", () => {
    const h = facility({}, [StubBody]);
    expect(h.world.componentType("body")).toBe(StubBody);
  });

  it("a downed guard is visible until stowed; carried counts as in sight (critic round 4 G4-4)", () => {
    const h = facility({}, [StubBody]);
    const w = h.world;
    const g = h.id("guard-post");
    expect(isBodyVisible(w, g)).toBe(false);
    w.get(g, Health)!.state = "knockedOut";
    expect(isBodyVisible(w, g)).toBe(true);
    const body = w.add(g, StubBody);
    expect(isBodyVisible(w, g)).toBe(true);
    body.carrier = h.player;
    expect(isBodyVisible(w, g)).toBe(true);
    body.carrier = 0;
    body.hidden = true;
    expect(isBodyVisible(w, g)).toBe(false);
    body.hidden = false;
    w.add(g, Hidden, { container: h.id("cabinet-hall") });
    expect(isBodyVisible(w, g)).toBe(false);
  });

  it("a downed actor's interact does nothing", () => {
    const h = facility();
    const g = h.id("guard-post");
    h.world.get(g, Health)!.state = "knockedOut";
    expect(h.act(g, h.id("door-break-storage"), "open")).toEqual([]);
  });
});

describe("floors and codes", () => {
  it("a portal moves the actor to the target floor tile", () => {
    const h = facility();
    const stairs = h.id("exit-stair");
    h.world.add(stairs, Portal, { toFloor: 1, toX: 4, toY: 7 });
    expect(h.act(h.player, stairs, "use")).toEqual([["floor_changed", { actor: h.player, portal: stairs, from: 0, to: 1 }]]);
    expect(h.world.get(h.player, Transform)).toMatchObject({ x: 4.5, y: 7.5, floor: 1 });
  });

  it("a key-locked portal needs the key", () => {
    const h = facility();
    const hatch = h.make();
    h.world.add(hatch, Portal, { toFloor: 2, toX: 1, toY: 1, key: "key.roof" });
    expect(h.act(h.player, hatch, "use")).toEqual([["portal_locked", { actor: h.player, portal: hatch, key: "key.roof", code: "" }]]);
    expect(h.world.get(h.player, Transform)!.floor).toBe(0);
    h.world.get(h.player, Inventory)!.keys.push("key.roof");
    expect(h.act(h.player, hatch, "use").map(([t]) => t)).toEqual(["floor_changed"]);
    expect(h.world.get(h.player, Transform)!.floor).toBe(2);
  });

  it("a code-locked portal and door open once a note with the code is read", () => {
    const h = facility();
    const lift = h.make();
    h.world.add(lift, Portal, { toFloor: 3, toX: 2, toY: 2 });
    h.world.add(lift, Codelock, { code: "code.lift" });
    const door = h.id("door-manager");
    h.world.add(door, Codelock, { code: "code.lift" });
    const note = h.make();
    h.world.add(note, CodeNote, { code: "code.lift" });
    expect(h.act(h.player, lift, "use").map(([t]) => t)).toEqual(["portal_locked"]);
    expect(h.act(h.player, door, "open").map(([t]) => t)).toEqual(["door_locked"]);
    expect(h.act(h.player, note, "read")).toEqual([["code_learned", { actor: h.player, source: note, code: "code.lift" }]]);
    expect(h.world.get(h.player, Codes)!.known).toEqual(["code.lift"]);
    expect(h.act(h.player, door, "open").map(([t]) => t)).toEqual(["door_unlocked", "door_opened"]);
    expect(h.act(h.player, lift, "use").map(([t]) => t)).toEqual(["floor_changed"]);
    expect(h.world.get(h.player, Transform)!.floor).toBe(3);
  });
});
