import { PluginManager, Scheduler, World, type EntityId, type GameEvent } from "@llmstealth/core";
import { Inventory, Light, Role, Solid, Transform, bindLookup, bindOccupancy, spawnMap } from "@llmstealth/gameplay-base";
import { parseMap } from "../../schema/src/index.ts";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONTENT_PLUGINS, loadContent } from "../../headless/src/content-host.ts";
import { DOOR_REQUEST_EVENT, Hidden, NPC_USE_EVENT, createWorldRulesPlugin, type DoorRequest, type InteractEvent, type WorldRulesOptions } from "../src/index.ts";

const content = loadContent();
if (!content.ok) throw new Error(content.errors.join("\n"));
const registry = content.registry;
const rawMap = JSON.parse(readFileSync(new URL("../../../maps/harbour-4.json", import.meta.url), "utf8"));

// Every world-rules payload carries the tick it was emitted on; checked here once so the cases compare the rest.
function shown(e: GameEvent): readonly [string, unknown] {
  const { tick, ...rest } = e.payload as Record<string, unknown>;
  expect(tick).toBe(e.tick);
  return [e.type, rest] as const;
}

// harbour-4 spawned through the content host's plugins plus world rules, with a player placed by hand (the map only
// holds a spawn marker).
function harbour(opts: WorldRulesOptions = {}) {
  const world = new World(1);
  const sched = new Scheduler(world);
  const pm = new PluginManager({
    registerComponent: (t) => world.register(t),
    hasComponent: (id) => world.componentType(id) !== undefined,
    registerSystem: (s, o) => sched.addSystem(s, o),
  });
  const plugins = [...DEFAULT_CONTENT_PLUGINS.filter((p) => p.manifest.kind !== "content"), createWorldRulesPlugin(opts)];
  const r = pm.install(plugins);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  const map = parseMap(rawMap);
  const s = spawnMap(world, map, registry, (id) => world.componentType(id));
  if (!s.ok) throw new Error(s.errors.join("\n"));
  const occ = bindOccupancy(world, map);
  bindLookup(world, { index: s.index, assetTags: s.assetTags });
  const id = (name: string) => s.index.get(name)!;
  const player = world.create();
  world.add(player, Transform, { x: 1.5, y: 9.5 });
  world.add(player, Role, { kind: "player" });
  world.add(player, Inventory);
  world.add(player, Solid, { blocks: "move", shape: "circle", radius: 90 });
  const events: GameEvent[] = [];
  sched.bus.on("*", (e) => void (e.type !== "interact" && events.push(e)));
  const act = (actor: EntityId, target: EntityId, verb: string) => {
    events.length = 0;
    sched.bus.emit<InteractEvent>("interact", { actor, target, verb, tick: world.tick });
    // Delivered at the end of this step, applied in the next one's rules phase, its events delivered after it.
    sched.step();
    sched.step();
    return events.map(shown);
  };
  const use = (npc: EntityId, target: EntityId, verb: string) => {
    events.length = 0;
    sched.bus.emit(NPC_USE_EVENT, { npc, target, verb, tick: world.tick });
    sched.step();
    sched.step();
    return events.filter((e) => e.type !== NPC_USE_EVENT).map(shown);
  };
  const request = (npc: EntityId, door: EntityId) => {
    events.length = 0;
    sched.bus.emit<DoorRequest>(DOOR_REQUEST_EVENT, { npc, door });
    sched.step();
    sched.step();
    return events.filter((e) => e.type !== DOOR_REQUEST_EVENT).map(shown);
  };
  return { world, occ, id, player, act, request, use };
}

describe("world rules on harbour-4", () => {
  it("opens and closes a door, flipping solid.active and the occupancy edge", () => {
    const h = harbour();
    const door = h.id("door-break-storage"); // v edge at x 9, y 14, closed
    expect(h.occ.edgeBlocked(0, "v", 9, 14)).toBe(true);
    expect(h.act(h.player, door, "open")).toEqual([["door_opened", { door, actor: h.player }]]);
    expect(h.world.get(door, Solid)!.active).toBe(false);
    expect(h.occ.edgeBlocked(0, "v", 9, 14)).toBe(false);
    expect(h.act(h.player, door, "close")).toEqual([["door_closed", { door, actor: h.player }]]);
    expect(h.world.get(door, Solid)!.active).toBe(true);
    expect(h.occ.edgeBlocked(0, "v", 9, 14)).toBe(true);
  });

  it("refuses to close on a character standing in the door, then closes once they step away", () => {
    const h = harbour();
    const door = h.id("door-open-plan-e"); // h edge at y 9, x 10, open
    const t = h.world.get(h.player, Transform)!;
    t.x = 10.5;
    t.y = 9;
    expect(h.act(h.player, door, "close")).toEqual([["door_refused", { door, actor: h.player, blocker: h.player }]]);
    expect(h.world.get(door, Solid)!.active).toBe(false);
    t.y = 9.5;
    expect(h.act(h.player, door, "close")).toEqual([["door_closed", { door, actor: h.player }]]);
  });

  it("a locked door stays shut without its key, and opens once the keycard is picked up", () => {
    const h = harbour();
    const door = h.id("door-manager");
    const card = h.id("keycard-manager");
    expect(h.act(h.player, door, "open")).toEqual([["door_locked", { door, actor: h.player, key: "key.manager" }]]);
    expect(h.world.get(door, Solid)!.active).toBe(true);
    expect(h.act(h.player, card, "pick_up")).toEqual([["item_picked", { actor: h.player, pickup: card, item: "key.manager", kind: "key" }]]);
    expect(h.world.get(h.player, Inventory)).toMatchObject({ keys: ["key.manager"], items: [] });
    expect(h.world.isAlive(card)).toBe(false);
    expect(h.act(h.player, door, "open").map(([t]) => t)).toEqual(["door_unlocked", "door_opened"]);
    expect(h.world.get(door, Solid)!.active).toBe(false);
  });

  it("an NPC door request opens an unlocked door, and a locked one only with the key", () => {
    const h = harbour();
    const guard = h.id("guard-post");
    const plain = h.id("door-break-storage");
    expect(h.request(guard, plain)).toEqual([["door_opened", { door: plain, actor: guard }]]);
    expect(h.world.get(plain, Solid)!.active).toBe(false);
    // Already open: nothing happens and nothing is emitted.
    expect(h.request(guard, plain)).toEqual([]);
    const locked = h.id("door-manager");
    expect(h.request(guard, locked)).toEqual([["door_locked", { door: locked, actor: guard, key: "key.manager" }]]);
    expect(h.world.get(locked, Solid)!.active).toBe(true);
    h.world.add(guard, Inventory, { keys: ["key.manager"] });
    expect(h.request(guard, locked)).toEqual([
      ["door_unlocked", { door: locked, actor: guard }],
      ["door_opened", { door: locked, actor: guard }],
    ]);
  });

  it("an NPC's npc_use relights a light group and closes a door, from wherever it stands", () => {
    const h = harbour();
    const guard = h.id("guard-post");
    const sw = h.id("switch-manager");
    const group = Array.from({ length: 13 }, (_, i) => h.id(`lamp-${i + 1}`)).filter((e) => h.world.get(e, Light)!.group === "manager");
    expect(group.every((e) => !h.world.get(e, Light)!.on)).toBe(true);
    expect(h.use(guard, sw, "switch")).toEqual([["lights_switched", { group: "manager", on: true, switch: sw, actor: guard }]]);
    expect(group.every((e) => h.world.get(e, Light)!.on)).toBe(true);
    // A second guard sent to the same switch must not put the lights out again.
    expect(h.use(guard, sw, "switch")).toEqual([]);
    expect(h.use(guard, sw, "relight")).toEqual([]);
    h.act(h.player, sw, "toggle");
    expect(h.use(guard, sw, "relight")).toEqual([["lights_switched", { group: "manager", on: true, switch: sw, actor: guard }]]);
    const door = h.id("door-open-plan-e");
    expect(h.use(guard, door, "close")).toEqual([["door_closed", { door, actor: guard }]]);
    expect(h.world.get(door, Solid)!.active).toBe(true);
    // Verbs other plugins own (device resets) are left alone.
    expect(h.use(guard, door, "fix")).toEqual([]);
  });

  it("a switch flips exactly the lights of its group", () => {
    const h = harbour();
    const sw = h.id("switch-manager");
    const lamps = Array.from({ length: 13 }, (_, i) => h.id(`lamp-${i + 1}`));
    const before = lamps.map((e) => h.world.get(e, Light)!.on);
    expect(h.act(h.player, sw, "toggle")).toEqual([["lights_switched", { group: "manager", on: true, switch: sw, actor: h.player }]]);
    const after = lamps.map((e) => h.world.get(e, Light)!.on);
    lamps.forEach((e, i) => {
      const inGroup = h.world.get(e, Light)!.group === "manager";
      expect(after[i]).toBe(inGroup ? !before[i] : before[i]);
    });
    expect(lamps.filter((e) => h.world.get(e, Light)!.group === "manager")).toHaveLength(2);
    expect(h.act(h.player, sw, "toggle")[0]![1]).toMatchObject({ on: false });
  });

  it("hides in a cabinet and comes back out on the same spot", () => {
    const h = harbour();
    const cab = h.id("cabinet-hall");
    const t = h.world.get(h.player, Transform)!;
    t.x = 18.5;
    t.y = 8.5;
    expect(h.act(h.player, cab, "hide")).toEqual([["hid", { actor: h.player, container: cab }]]);
    expect(h.world.get(h.player, Hidden)).toEqual({ container: cab, x: 18.5, y: 8.5, solid: true });
    expect(h.world.get(h.player, Solid)!.active).toBe(false);
    expect([t.x, t.y]).toEqual([18.5, 9.5]);
    expect(h.act(h.player, h.id("switch-manager"), "toggle")).toEqual([]);
    expect(h.act(h.player, cab, "hide")).toEqual([["unhid", { actor: h.player, container: cab }]]);
    expect(h.world.has(h.player, Hidden)).toBe(false);
    expect(h.world.get(h.player, Solid)!.active).toBe(true);
    expect([t.x, t.y]).toEqual([18.5, 8.5]);
  });

  it("the exit counts only with the required item", () => {
    const h = harbour({ requiredItem: "key.manager" });
    const exit = h.id("exit-stair");
    expect(h.act(h.player, exit, "use")).toEqual([["exit_denied", { actor: h.player, exit, item: "key.manager" }]]);
    h.act(h.player, h.id("keycard-manager"), "pick_up");
    expect(h.act(h.player, exit, "use")).toEqual([["exit_reached", { actor: h.player, exit, item: "key.manager" }]]);
  });
});
