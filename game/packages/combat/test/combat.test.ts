import { describe, expect, it } from "vitest";
import { PluginManager, Scheduler, World, stateHash, tileToUnits, type ComponentType, type EntityId, type GameEvent, type Plugin } from "@llmstealth/core";
import { readFileSync } from "node:fs";
import { Container, Health, Interactable, Inventory, Lockable, Mover, Role, Solid, Transform, actorsPlugin, basePlugin, bindOccupancy, moverPlugin, objectsPlugin, solidPlugin } from "@llmstealth/gameplay-base";
import { ACTION_REFUSED, ActorAction, DEFAULT_ACTIONS_CONFIG, createActionsPlugin } from "@llmstealth/actions";
// Test only: the real hearing, so "unheard" is the game's rule and not a stand-in (combat does not depend on senses).
import { Observer, createHearingPlugin, createSensesPlugin, type DetectionConfig } from "../../senses/src/index.ts";
import { GUARD_SPEC } from "../../npc/src/spec.ts";
import { Body, COMBAT_EVENTS as EV, Carrying, Grabbed, combatOptions, createCombatPlugin, type BodyEvent, type NoiseEvent, type ShotEvent, type TakedownEvent } from "../src/index.ts";

// 16x12 room with border walls and one wall block at tiles (6..7, 2..3).
const rect = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
const map = {
  size: { w: 16, h: 12 },
  floors: [{ id: 0, blocks: [rect(0, 0, 16, 1), rect(0, 11, 16, 1), rect(0, 1, 1, 10), rect(15, 1, 1, 10), rect(6, 2, 2, 2)] }],
};

// Stand-in for world-rules' `hidden`, which combat finds by id only.
const FakeHidden: ComponentType<{ container: number; x: number; y: number; solid: boolean }> = {
  id: "hidden",
  defaults: () => ({ container: 0, x: 0, y: 0, solid: false }),
  schema: { container: { kind: "number", int: true, min: 0 }, x: { kind: "number" }, y: { kind: "number" }, solid: { kind: "bool" } },
};

// Stand-in for senses' `detection`, which combat reads by id only.
const FakeDetection: ComponentType<{ inSight: boolean; target: number }> = {
  id: "detection",
  defaults: () => ({ inSight: false, target: 0 }),
  schema: { inSight: { kind: "bool" }, target: { kind: "number", int: true, min: 0 } },
};

function setup(at = { x: 3, y: 6 }, over?: Parameters<typeof createCombatPlugin>[1], extra: Plugin[] = []) {
  const w = new World(1);
  const sched = new Scheduler(w);
  const pm = new PluginManager({ registerComponent: (t) => w.register(t), registerSystem: (s, order) => sched.addSystem(s, order) });
  const actions = createActionsPlugin();
  const combat = createCombatPlugin(actions.registry, over);
  expect(pm.install([basePlugin, solidPlugin, moverPlugin, objectsPlugin, actorsPlugin, actions.plugin, combat.plugin, ...extra])).toMatchObject({ ok: true });
  w.register(FakeHidden as ComponentType<unknown>);
  if (!w.componentType("detection")) w.register(FakeDetection as ComponentType<unknown>);
  const events: GameEvent[] = [];
  sched.bus.on("*", (e) => events.push(e));
  const character = (x: number, y: number, rot = 0) => {
    const e = w.create();
    w.add(e, Transform, { x, y, rot, floor: 0 });
    w.add(e, Mover, { radius: 77 });
    w.add(e, Solid, { blocks: "move", shape: "circle", radius: 77 });
    w.add(e, Health);
    return e;
  };
  // Player faces east (mover heading 0) until it moves.
  const player = character(at.x, at.y);
  w.add(player, ActorAction);
  w.add(player, Inventory);
  bindOccupancy(w, map);
  const cmd = (type: string, payload?: unknown, actor: EntityId = player) => sched.commands.push({ tick: w.tick, source: "input", actor, type, payload });
  const of = <P>(type: string) => events.filter((e) => e.type === type).map((e) => e.payload as P);
  const refusals = () => of<{ reason: string }>(ACTION_REFUSED).map((r) => r.reason);
  const health = (e: EntityId) => w.get(e, Health)!;
  const posU = (e: EntityId) => ({ x: tileToUnits(w.get(e, Transform)!.x), y: tileToUnits(w.get(e, Transform)!.y) });
  return { w, sched, player, character, cmd, of, refusals, health, posU, config: combat.config };
}

describe("take-downs", () => {
  it("subdue from behind knocks the target out for its koTicks and makes a little noise", () => {
    const g = setup();
    const guard = g.character(4, 6, 0); // one tile east, facing east: its back is to the player
    g.w.add(guard, Role, { kind: "guard" });
    g.cmd("subdue");
    g.sched.run(g.config.takedown.subdue.holdTicks - 1);
    expect(g.health(guard).state).toBe("alive");
    g.sched.step();
    // The wake countdown (rules phase) already ran once in the take-down tick.
    expect(g.health(guard)).toMatchObject({ state: "knockedOut", wakeIn: 1800 - 1 });
    const at = { ...g.posU(guard), role: "guard" };
    expect(g.of<TakedownEvent>(EV.takedown)).toEqual([{ actor: g.player, target: guard, kind: "subdue", ...at, tick: expect.any(Number) }]);
    expect(g.of(EV.knockedOut)).toEqual([{ actor: g.player, target: guard, source: "subdue", ...at, tick: expect.any(Number) }]);
    expect(g.of<NoiseEvent>(EV.noise)).toMatchObject([{ level: 20, radius: 384, source: "subdue", actor: g.player }]);
    expect(g.w.get(guard, Solid)!.active).toBe(false);
  });

  it("from the front it is refused", () => {
    const g = setup();
    const guard = g.character(4, 6, 180); // facing the player
    g.cmd("subdue");
    g.cmd("kill");
    g.sched.run(60);
    expect(g.health(guard).state).toBe("alive");
    expect(g.refusals()).toEqual(["not_behind", "not_behind"]);
  });

  it("the grabbed target cannot turn: a turn its brain makes is undone and the hold completes", () => {
    const g = setup();
    const guard = g.character(4, 6, 0);
    g.cmd("subdue");
    g.sched.run(10);
    expect(g.w.get(guard, Grabbed)).toMatchObject({ by: g.player, rot: 0 });
    g.w.get(guard, Transform)!.rot = 180;
    g.w.get(guard, Mover)!.heading = 8;
    g.sched.step();
    expect([g.w.get(guard, Transform)!.rot, g.w.get(guard, Mover)!.heading]).toEqual([0, 0]);
    g.sched.run(g.config.takedown.subdue.holdTicks);
    expect(g.health(guard).state).toBe("knockedOut");
    expect(g.w.has(guard, Grabbed)).toBe(false);
  });

  it("another observer seeing the attacker breaks the hold and lets go", () => {
    const g = setup();
    const guard = g.character(4, 6, 0);
    const other = g.character(10, 6, 180);
    g.cmd("subdue");
    g.sched.run(10);
    g.w.add(other, FakeDetection, { inSight: true, target: g.player });
    g.sched.run(40);
    expect(g.health(guard).state).toBe("alive");
    expect(g.of(EV.takedown)).toEqual([]);
    expect(g.w.has(guard, Grabbed)).toBe(false);
  });

  it("without the grab the old rule holds: the target turning round breaks it", () => {
    const g = setup(undefined, { takedown: { grab: false } });
    const guard = g.character(4, 6, 0);
    g.cmd("subdue");
    g.sched.run(10);
    g.w.get(guard, Transform)!.rot = 180;
    g.sched.run(40);
    expect(g.health(guard).state).toBe("alive");
    expect(g.of(EV.takedown)).toEqual([]);
  });

  it("kill holds longer and leaves the target dead", () => {
    const g = setup();
    const guard = g.character(4, 6, 0);
    g.cmd("kill");
    g.sched.run(g.config.takedown.subdue.holdTicks);
    expect(g.health(guard).state).toBe("alive");
    g.sched.run(g.config.takedown.kill.holdTicks - g.config.takedown.subdue.holdTicks);
    expect(g.health(guard)).toMatchObject({ state: "dead", wakeIn: 0 });
    expect(g.of<TakedownEvent>(EV.takedown)[0]!.kind).toBe("kill");
    expect(g.of(EV.kill)).toMatchObject([{ actor: g.player, target: guard, source: "kill" }]);
  });
});

describe("shooting", () => {
  it("a wall stops the shot; ammo is still spent", () => {
    const g = setup({ x: 4.5, y: 3 });
    const guard = g.character(10, 3, 0); // behind the wall block at x 6..7
    g.w.get(g.player, Inventory)!.items = ["pistol", "ammo.pistol", "ammo.pistol"];
    g.cmd("shoot");
    g.sched.step();
    expect(g.of<ShotEvent>(EV.shot)).toMatchObject([{ actor: g.player, hit: false, target: 0, lethal: true }]);
    expect(g.health(guard).state).toBe("alive");
    expect(g.w.get(g.player, Inventory)!.items).toEqual(["pistol", "ammo.pistol"]);
    expect(g.of<NoiseEvent>(EV.noise)).toMatchObject([{ level: 100, source: "pistol" }]);
  });

  it("hits the first character in line; a dart knocks out for the weapon's time", () => {
    const g = setup();
    const near = g.character(6, 6.2);
    const far = g.character(9, 6);
    g.w.get(g.player, Inventory)!.items = ["dart_gun", "ammo.dart"];
    g.cmd("shoot");
    g.sched.step();
    expect(g.of<ShotEvent>(EV.shot)).toMatchObject([{ target: near, hit: true, lethal: false }]);
    expect(g.health(near)).toMatchObject({ state: "knockedOut", wakeIn: 3600 - 1 });
    expect(g.health(far).state).toBe("alive");
    g.cmd("shoot");
    g.sched.step();
    expect(g.refusals()).toEqual(["no_ammo"]);
  });

  it("needs a weapon", () => {
    const g = setup();
    g.cmd("shoot");
    g.sched.step();
    expect(g.refusals()).toEqual(["no_weapon"]);
  });
});

describe("bodies", () => {
  function carrying() {
    const g = setup();
    const guard = g.character(4, 6, 0);
    g.cmd("subdue");
    g.sched.run(g.config.takedown.subdue.holdTicks);
    g.cmd("drag");
    g.sched.run(g.config.drag.pickupTicks);
    expect(g.w.get(g.player, Carrying)).toEqual({ body: guard });
    return { g, guard };
  }

  it("dragging slows the carrier and the body follows", () => {
    const { g, guard } = carrying();
    const x0 = g.posU(g.player).x;
    g.cmd("move", { ix: 127, iy: 0, mode: "run" });
    g.sched.run(4);
    expect(g.posU(g.player).x - x0).toBe(4 * g.config.drag.speed);
    expect(g.posU(guard)).toEqual(g.posU(g.player));
    expect(g.of<BodyEvent>(EV.bodyDragged)).toMatchObject([{ actor: g.player, body: guard }]);
  });

  it("dropping on the floor leaves it where the carrier stands", () => {
    const { g, guard } = carrying();
    g.cmd("drop");
    g.sched.run(g.config.drag.dropTicks);
    expect(g.w.has(g.player, Carrying)).toBe(false);
    expect(g.w.get(guard, Body)).toMatchObject({ carrier: 0, hidden: false });
    expect(g.of<BodyEvent>(EV.bodyDropped)).toMatchObject([{ actor: g.player, body: guard }]);
    const { level, radius } = g.config.drag.dropNoise;
    expect(g.of<NoiseEvent>(EV.noise).filter((n) => n.source === "body.drop")).toEqual([
      { ...g.posU(guard), level, radius, source: "body.drop", actor: g.player, tick: expect.any(Number) },
    ]);
  });

  it("dropping in front of a cabinet hides the body, which then never wakes", () => {
    const { g, guard } = carrying();
    const cabinet = g.w.create();
    g.w.add(cabinet, Transform, { x: 3.5, y: 5.5, rot: 0, floor: 0 }); // centre (4, 6): one tile in front
    g.w.add(cabinet, Container, { capacity: 1, hidesBody: true });
    g.cmd("drop");
    g.sched.run(g.config.drag.hideTicks);
    expect(g.w.get(guard, Body)).toMatchObject({ hidden: true, container: cabinet, carrier: 0 });
    expect(g.w.get(guard, FakeHidden)).toMatchObject({ container: cabinet });
    expect(g.of<BodyEvent>(EV.bodyHidden)).toMatchObject([{ body: guard, container: cabinet }]);
    expect(g.of<NoiseEvent>(EV.noise).filter((n) => n.source === "body.drop")).toEqual([]);
    expect(g.of<NoiseEvent>(EV.noise).filter((n) => n.source === "body.stow")).toMatchObject([{ actor: g.player, ...g.config.drag.stowNoise }]);
    g.health(guard).wakeIn = 2;
    g.sched.run(5);
    expect(g.health(guard).state).toBe("knockedOut");
  });

  // Critic round 4 G4-4: a body in your arms leaves no hand free.
  it("while carrying, hiding, pick-ups, devices and exits are refused; a door still works", () => {
    const { g } = carrying();
    const thing = (x: number, y: number, actions: string[]) => {
      const e = g.w.create();
      g.w.add(e, Transform, { x, y, rot: 0, floor: 0 });
      g.w.add(e, Interactable, { range: 512, actions });
      return e;
    };
    const cabinet = thing(3, 7, ["hide"]);
    g.w.add(cabinet, Container, { capacity: 1, hidesBody: true });
    const exit = thing(3, 4, ["use"]);
    const console_ = thing(2, 6, ["use"]);
    for (const target of [cabinet, exit, console_]) g.cmd("interact", { target });
    g.sched.run(3);
    expect(g.refusals()).toEqual(["carrying", "carrying", "carrying"]);
    const door = thing(3, 5, ["open"]);
    g.w.add(door, Solid, { blocks: "both", shape: "edge", w: 1, h: 0 });
    g.w.add(door, Lockable);
    g.cmd("interact", { target: door });
    g.sched.run(DEFAULT_ACTIONS_CONFIG.interact.defaultTicks + 2);
    expect(g.refusals()).toEqual(["carrying", "carrying", "carrying"]);
    expect(g.of("interact")).toMatchObject([{ target: door }]);
  });

  it("a container not meant for bodies (the van) is never a stow target", () => {
    const { g } = carrying();
    const van = g.w.create();
    g.w.add(van, Transform, { x: 3.5, y: 5.5, rot: 0, floor: 0 });
    g.w.add(van, Container, { capacity: 1, hidesBody: false });
    expect(combatOptions(g.w, g.player, g.config)[0]!.verb).toBe("drop");
  });

  it("a knocked-out body left in the open wakes after its time", () => {
    const g = setup();
    const guard = g.character(4, 6, 0);
    g.cmd("subdue");
    g.sched.run(g.config.takedown.subdue.holdTicks);
    g.health(guard).wakeIn = 3;
    g.sched.run(3);
    expect(g.health(guard).state).toBe("alive");
    expect(g.w.get(guard, Solid)!.active).toBe(true);
    expect(g.of(EV.woke)).toMatchObject([{ target: guard }]);
  });
});

describe("determinism", () => {
  it("the same commands give the same state hash", () => {
    const run = () => {
      const g = setup();
      g.character(4, 6, 0);
      g.character(9, 6, 90);
      g.w.get(g.player, Inventory)!.items = ["dart_gun", "ammo.dart"];
      g.cmd("subdue");
      g.sched.run(30);
      g.cmd("drag");
      g.sched.run(10);
      g.cmd("move", { ix: 100, iy: 30, mode: "walk" });
      g.sched.run(12);
      g.cmd("drop");
      g.sched.run(6);
      g.cmd("shoot");
      g.sched.run(5);
      return stateHash(g.w);
    };
    expect(run()).toBe(run());
  });
});

describe("critic round 2: take-downs you can land (G2, G3, G19, G20)", () => {
  it("unseen, the whole back half works; while the target sees the attacker only the narrow back arc does", () => {
    const g = setup();
    // Guard one tile east facing 67.5 degrees (south-south-east): the player due west is 67.5 degrees off its back.
    const guard = g.character(4, 6, 68);
    expect(combatOptions(g.w, g.player, g.config).map((o) => o.verb)).toEqual(["subdue", "kill"]);
    g.w.add(guard, FakeDetection, { inSight: true, target: g.player });
    g.sched.step();
    expect(combatOptions(g.w, g.player, g.config)).toEqual([]);
    g.w.get(guard, FakeDetection)!.inSight = false;
    g.cmd("subdue");
    g.sched.run(g.config.takedown.subdue.holdTicks);
    expect(g.health(guard).state).toBe("knockedOut");
  });

  it("from a cabinet: a guard passing in reach of the cabinet's front is taken whatever its facing, fast, and the player steps out", () => {
    const g = setup();
    // Hidden in a cabinet at (3,4); the player stood at (3,6) before hiding and strikes from there.
    const t = g.w.get(g.player, Transform)!;
    t.x = 3.5;
    t.y = 4.5;
    g.w.get(g.player, Solid)!.active = false;
    g.w.add(g.player, FakeHidden, { container: 99, x: 3, y: 6, solid: true });
    g.sched.step();
    const guard = g.character(4, 6, 180); // walking west, straight at the player's exit spot
    const opts = combatOptions(g.w, g.player, g.config);
    expect(opts[0]).toEqual({ verb: "subdue", target: guard, hold: g.config.takedown.ambush.subdueTicks, ambush: true });
    g.cmd("subdue");
    g.sched.run(g.config.takedown.ambush.subdueTicks - 1);
    expect(g.w.has(g.player, FakeHidden)).toBe(true);
    g.sched.step();
    expect(g.health(guard).state).toBe("knockedOut");
    expect(g.w.has(g.player, FakeHidden)).toBe(false);
    expect([g.w.get(g.player, Transform)!.x, g.w.get(g.player, Transform)!.y, g.w.get(g.player, Solid)!.active]).toEqual([3, 6, true]);
    expect(g.of("unhid")).toEqual([{ actor: g.player, container: 99, tick: expect.any(Number) }]);
    expect(g.config.takedown.ambush.subdueTicks).toBeLessThan(g.config.takedown.subdue.holdTicks);
  });

  it("from a cabinet: a released hold leaves the player hidden and the guard walking", () => {
    const g = setup();
    g.w.get(g.player, Transform)!.y = 4.5;
    g.w.add(g.player, FakeHidden, { container: 99, x: 3, y: 6, solid: true });
    g.sched.step();
    const guard = g.character(4, 6, 180);
    g.cmd("subdue");
    g.sched.run(4);
    g.cmd("cancel");
    g.sched.run(20);
    expect(g.health(guard).state).toBe("alive");
    expect(g.w.has(g.player, FakeHidden)).toBe(true);
    expect(g.w.has(guard, Grabbed)).toBe(false);
  });

  it("from a cabinet: nobody in reach of the exit spot, nothing offered", () => {
    const g = setup();
    g.w.add(g.player, FakeHidden, { container: 99, x: 3, y: 6, solid: true });
    g.sched.step();
    g.character(5, 6, 180);
    expect(combatOptions(g.w, g.player, g.config)).toEqual([]);
  });

  // A door on the vertical line x = 5 from y 6 to 7 (middle (5, 6.5)); the player stands against the wall north of it.
  function doorway(open: boolean) {
    const g = setup({ x: 4.7, y: 5.75 });
    const door = g.w.create();
    g.w.add(door, Transform, { x: 5, y: 6, rot: 90, floor: 0 });
    g.w.add(door, Solid, { blocks: "both", shape: "edge", w: 1, active: !open });
    g.w.add(door, Interactable, { range: 384, actions: ["open", "close"], enabled: true });
    // Coming through westward, facing west: the player is 70 degrees off its nose, outside the front cone.
    const guard = g.character(5, 6.6, 180);
    g.sched.step();
    return { ...g, guard };
  }

  it("from a doorway: a guard walking through an open door past the player is taken from the jamb, fast", () => {
    const g = doorway(true);
    expect(combatOptions(g.w, g.player, g.config)[0]).toMatchObject({ verb: "subdue", target: g.guard, ambush: true });
    g.cmd("subdue");
    g.sched.run(g.config.takedown.ambush.subdueTicks);
    expect(g.health(g.guard).state).toBe("knockedOut");
  });

  it("from a doorway: not through a closed door, and not when the guard sees the player", () => {
    const shut = doorway(false);
    shut.cmd("subdue");
    shut.sched.run(40);
    expect(shut.health(shut.guard).state).toBe("alive");
    const seen = doorway(true);
    seen.w.add(seen.guard, FakeDetection, { inSight: true, target: seen.player });
    seen.sched.step();
    expect(combatOptions(seen.w, seen.player, seen.config)).toEqual([]);
  });

  it("sneaking closes on a walking guard from 2.5 tiles, unheard, and the subdue lands", () => {
    const det = JSON.parse(readFileSync(new URL("../../../../content/design/detection.json", import.meta.url), "utf8")) as DetectionConfig;
    const g = setup({ x: 3, y: 6 }, undefined, [createSensesPlugin(det), createHearingPlugin(det)]);
    g.w.add(g.player, Role, { kind: "player" });
    const guard = g.character(5.5, 6, 0);
    g.w.add(guard, Role, { kind: "guard" });
    const o = det.observers.guard;
    g.w.add(guard, Observer, { kind: "guard", cosHalf: o.cosHalf, range: o.rangeUnits, active: true });
    g.cmd("move", { ix: 127, iy: 0, mode: "sneak" });
    const gap = () => Math.round((g.w.get(guard, Transform)!.x - g.w.get(g.player, Transform)!.x) * 256);
    let ticks = 0;
    while (gap() > g.config.takedown.reach - 32 && ticks < 200) {
      g.w.get(guard, Transform)!.x += GUARD_SPEC.walkSpeed / 256;
      g.sched.step();
      ticks++;
    }
    // (2.5 tiles - reach) at 30 - 24 = 6 units a tick: about 3.5 s.
    expect(ticks).toBeLessThan(120);
    expect(DEFAULT_ACTIONS_CONFIG.move.speeds.sneak - GUARD_SPEC.walkSpeed).toBeGreaterThanOrEqual(6);
    g.cmd("move", { ix: 0, iy: 0, mode: "sneak" });
    g.cmd("subdue");
    g.sched.run(g.config.takedown.subdue.holdTicks + 1);
    expect(g.of("heard")).toEqual([]);
    expect(g.health(guard).state).toBe("knockedOut");
  });
});

// Critic round 3 G3-1: a wall on the grid line x = 4 between the player (3.5) and a guard just past it (4.4). Every
// mode is in distance reach (0.9 tile < 1.25); only the line decides.
describe("reach needs a clear line (G3-1)", () => {
  const walled = (edges: Array<{ x: number; y: number; len: number; axis: "h" | "v" }>) => ({ ...map, floors: [{ ...map.floors[0]!, edges }] });
  const WALL = [{ x: 4, y: 4, len: 4, axis: "v" as const }];

  function across(wall: boolean, at = { x: 3.5, y: 6 }) {
    const g = setup(at);
    bindOccupancy(g.w, walled(wall ? WALL : []));
    return g;
  }

  it("behind: no subdue or kill through a wall, the same spot with no wall works", () => {
    for (const wall of [true, false]) {
      const g = across(wall);
      const guard = g.character(4.4, 6, 0);
      g.sched.step();
      expect(combatOptions(g.w, g.player, g.config).map((o) => o.verb)).toEqual(wall ? [] : ["subdue", "kill"]);
      g.cmd("subdue");
      g.sched.run(g.config.takedown.subdue.holdTicks + 1);
      expect(g.health(guard).state).toBe(wall ? "alive" : "knockedOut");
      if (wall) expect(g.refusals()).toContain("not_behind");
    }
  });

  it("behind: a door shutting mid-hold breaks the take-down", () => {
    const g = across(false);
    const door = g.w.create();
    g.w.add(door, Transform, { x: 4, y: 6, rot: 90, floor: 0 });
    g.w.add(door, Solid, { blocks: "both", shape: "edge", w: 1, active: false });
    const guard = g.character(4.4, 6, 0);
    g.sched.step();
    g.cmd("subdue");
    g.sched.run(5);
    g.w.get(door, Solid)!.active = true;
    g.sched.run(g.config.takedown.subdue.holdTicks);
    expect(g.health(guard).state).toBe("alive");
    expect(g.w.has(guard, Grabbed)).toBe(false);
  });

  it("behind: not through a closed door", () => {
    const g = across(false);
    const door = g.w.create();
    g.w.add(door, Transform, { x: 4, y: 6, rot: 90, floor: 0 });
    g.w.add(door, Solid, { blocks: "both", shape: "edge", w: 1, active: true });
    const guard = g.character(4.4, 6, 0);
    g.sched.step();
    expect(combatOptions(g.w, g.player, g.config)).toEqual([]);
    g.cmd("kill");
    g.sched.run(g.config.takedown.kill.holdTicks + 1);
    expect(g.health(guard).state).toBe("alive");
  });

  it("from a cabinet: no strike through a wall from the exit spot", () => {
    const g = across(true);
    g.w.get(g.player, Transform)!.y = 4.5;
    g.w.add(g.player, FakeHidden, { container: 99, x: 3.5, y: 6, solid: true });
    g.sched.step();
    const guard = g.character(4.4, 6, 180);
    expect(combatOptions(g.w, g.player, g.config)).toEqual([]);
    g.cmd("subdue");
    g.sched.run(g.config.takedown.ambush.subdueTicks + 1);
    expect(g.health(guard).state).toBe("alive");
    expect(g.w.has(g.player, FakeHidden)).toBe(true);
  });

  it("drag: a body across a wall is out of reach, and the nearer reachable one is taken instead", () => {
    const g = across(true);
    const through = g.character(4.4, 6, 0);
    const behind = g.character(2.4, 6, 0);
    for (const b of [through, behind]) {
      g.health(b).state = "knockedOut";
      g.health(b).wakeIn = 5000;
    }
    g.sched.step();
    expect(combatOptions(g.w, g.player, g.config)).toEqual([]);
    g.cmd("drag", { target: through });
    g.sched.run(g.config.drag.pickupTicks + 1);
    expect(g.w.has(g.player, Carrying)).toBe(false);
    expect(g.refusals()).toContain("no_body");
    g.cmd("move", { ix: -127, iy: 0 });
    g.sched.step();
    g.cmd("move", { ix: 0, iy: 0 });
    g.cmd("drag");
    g.sched.run(g.config.drag.pickupTicks + 1);
    expect(g.w.get(g.player, Carrying)?.body).toBe(behind);
  });

  it("hide body: not into a cabinet across a wall; the body drops on the player's side", () => {
    const g = across(true);
    const box = g.w.create();
    g.w.add(box, Transform, { x: 4, y: 5, rot: 0, floor: 0 });
    g.w.add(box, Container, { capacity: 1, hidesBody: true, key: "" });
    g.w.add(box, Solid, { blocks: "both", shape: "tiles", active: true });
    const body = g.character(3.2, 6, 0);
    g.health(body).state = "knockedOut";
    g.health(body).wakeIn = 5000;
    g.cmd("move", { ix: -127, iy: 0 });
    g.sched.step();
    g.cmd("move", { ix: 0, iy: 0 });
    g.cmd("drag");
    g.sched.run(g.config.drag.pickupTicks + 1);
    expect(g.w.get(g.player, Carrying)?.body).toBe(body);
    g.cmd("move", { ix: 127, iy: 0 });
    g.sched.step();
    g.cmd("move", { ix: 0, iy: 0 });
    expect(combatOptions(g.w, g.player, g.config).map((o) => o.verb)).toEqual(["drop"]);
    g.cmd("drop");
    g.sched.run(g.config.drag.hideTicks + 1);
    expect(g.of<BodyEvent>(EV.bodyHidden)).toEqual([]);
    expect(g.of<BodyEvent>(EV.bodyDropped).length).toBe(1);
    expect(g.w.get(body, Transform)!.x).toBeLessThan(4);
  });
});


// Critic round 3 GI-2 (owner yes): a guard frozen in his reaction beat can be struck from the front, fast, at a price.
describe("reflex take-down in the reaction beat", () => {
  const FakeBrain: ComponentType<{ state: string; react: number; target: number }> = {
    id: "brain",
    defaults: () => ({ state: "patrol", react: 0, target: 0 }),
    schema: { state: { kind: "string" }, react: { kind: "number", int: true }, target: { kind: "number", int: true } },
  };

  function facing(react: number) {
    const g = setup();
    g.w.register(FakeBrain as ComponentType<unknown>);
    // One tile east, facing west, straight at the player: no back to strike.
    const guard = g.character(4, 6, 180);
    g.w.add(guard, FakeBrain, { state: "chase", react: g.w.tick + react, target: g.player });
    g.sched.step();
    return { ...g, guard };
  }

  it("is offered and lands with the short hold while the beat runs, and the event says reflex", () => {
    const g = facing(10);
    expect(combatOptions(g.w, g.player, g.config)[0]).toMatchObject({ verb: "subdue", target: g.guard, reflex: true, hold: g.config.takedown.ambush.subdueTicks });
    g.cmd("subdue");
    g.sched.run(g.config.takedown.ambush.subdueTicks);
    expect(g.health(g.guard).state).toBe("knockedOut");
    expect(g.of<TakedownEvent>(EV.takedown)).toMatchObject([{ kind: "subdue", reflex: true }]);
  });

  it("is gone once the beat is over, and never through a wall", () => {
    const late = facing(0);
    expect(combatOptions(late.w, late.player, late.config)).toEqual([]);
    const walled = facing(10);
    bindOccupancy(walled.w, { ...map, floors: [{ ...map.floors[0]!, edges: [{ x: 4, y: 4, len: 4, axis: "v" }] }] });
    walled.w.get(walled.guard, Transform)!.x = 4.4;
    walled.w.get(walled.player, Transform)!.x = 3.5;
    expect(combatOptions(walled.w, walled.player, walled.config)).toEqual([]);
  });
});
