import { describe, expect, it } from "vitest";
import { PluginManager, Scheduler, UNITS_PER_TILE as U, World, tileToUnits, type EntityId, type GameEvent } from "@llmstealth/core";
import { Interactable, Mover, Solid, Transform, basePlugin, bindOccupancy, moverPlugin, objectsPlugin, solidPlugin } from "@llmstealth/gameplay-base";
import { ACTION_REFUSED, ActorAction, CANCEL_COMMAND, DEFAULT_ACTIONS_CONFIG, Facing, PEEK_EVENT, Stance, degToVec, INTERACT_EVENT, createActionsPlugin, findInteractTarget, type ActionsConfig, type DeepPartial, type InteractEvent, type PeekEvent } from "../src/index.ts";

// 12x12 room with border walls and one wall block at tiles (6..7, 3..4).
const rect = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
const map = {
  size: { w: 12, h: 12 },
  floors: [{ id: 0, blocks: [rect(0, 0, 12, 1), rect(0, 11, 12, 1), rect(0, 1, 1, 10), rect(11, 1, 1, 10), rect(6, 3, 2, 2)] }],
};

function setup(over?: DeepPartial<ActionsConfig>) {
  const w = new World(1);
  const sched = new Scheduler(w);
  const pm = new PluginManager({ registerComponent: (t) => w.register(t), registerSystem: (s, order) => sched.addSystem(s, order) });
  const actions = createActionsPlugin(over);
  const r = pm.install([basePlugin, solidPlugin, moverPlugin, objectsPlugin, actions.plugin]);
  expect(r).toMatchObject({ ok: true });
  const events: GameEvent[] = [];
  sched.bus.on("*", (e) => events.push(e));
  const player = w.create();
  w.add(player, Transform, { x: 3, y: 6, rot: 0, floor: 0 });
  w.add(player, Mover, { radius: 90 });
  w.add(player, ActorAction);
  bindOccupancy(w, map);
  const cmd = (type: string, payload?: unknown, actor: EntityId = player) => sched.commands.push({ tick: w.tick, source: "input", actor, type, payload });
  const pos = (e: EntityId = player) => ({ x: tileToUnits(w.get(e, Transform)!.x), y: tileToUnits(w.get(e, Transform)!.y) });
  const slot = () => w.get(player, ActorAction)!;
  const prop = (x: number, y: number, actions = ["use"], extra?: (e: EntityId) => void) => {
    const e = w.create();
    w.add(e, Transform, { x, y, rot: 0, floor: 0 });
    w.add(e, Interactable, { range: 256, actions, enabled: true });
    extra?.(e);
    return e;
  };
  const interacts = () => events.filter((e) => e.type === INTERACT_EVENT).map((e) => e.payload as InteractEvent);
  return { w, sched, player, cmd, pos, slot, prop, events, interacts, actions };
}

describe("move action", () => {
  it("follows the intent at the speed of each mode", () => {
    for (const [mode, speed] of [["crouch", 10], ["sneak", 26], ["walk", 31], ["run", 44]] as const) {
      const g = setup();
      const x0 = g.pos().x;
      g.cmd("move", { ix: 127, iy: 0, mode });
      g.sched.run(4);
      expect(g.pos().x - x0).toBe(4 * speed);
      expect(g.slot().current).toBe("move");
    }
  });

  it("crouch sets the stance, holds it standing still, and any other gait stands up", () => {
    const g = setup();
    g.cmd("move", { ix: 0, iy: 0, gait: "crouch" });
    g.sched.step();
    expect(g.w.get(g.player, Stance)).toEqual({ crouched: true });
    expect(g.slot().current).toBe("");
    g.cmd("move", { ix: 127, iy: 0, gait: "crouch" });
    g.sched.step();
    g.cmd("move", { ix: 0, iy: 0, gait: "crouch" });
    g.sched.run(3);
    expect(g.w.get(g.player, Stance)!.crouched).toBe(true);
    g.cmd("move", { ix: 0, iy: 0, gait: "walk" });
    g.sched.step();
    expect(g.w.get(g.player, Stance)!.crouched).toBe(false);
  });

  it("never adds a stance to an actor that has not crouched", () => {
    const g = setup();
    g.cmd("move", { ix: 127, iy: 0, mode: "run" });
    g.sched.run(2);
    expect(g.w.has(g.player, Stance)).toBe(false);
  });

  it("speeds are data", () => {
    const g = setup({ move: { speeds: { walk: 20 } } });
    const x0 = g.pos().x;
    g.cmd("move", { ix: 127, iy: 0 });
    g.sched.step();
    expect(g.pos().x - x0).toBe(20);
  });

  it("keeps moving without new commands, updates in place, and stops on a zero intent", () => {
    const g = setup();
    g.cmd("move", { ix: 127, iy: 0 });
    g.sched.run(2);
    const a = g.pos();
    g.cmd("move", { ix: 0, iy: 127 });
    g.sched.step();
    const b = g.pos();
    expect(b.x).toBe(a.x);
    expect(b.y - a.y).toBe(31);
    g.cmd("move", { ix: 0, iy: 0 });
    g.sched.step();
    const c = g.pos();
    g.sched.run(3);
    expect(g.pos()).toEqual(c);
    expect(g.slot().current).toBe("");
    expect(g.w.get(g.player, Mover)!.moving).toBe(false);
  });

  it("collides with walls through the shared mover", () => {
    const g = setup();
    g.cmd("move", { ix: -127, iy: 0, mode: "run" });
    g.sched.run(60);
    // West wall ends at x = 1 tile; the mover's radius keeps it off by 90 units.
    expect(g.pos().x).toBe(1 * U + 90);
  });

  it("refuses a bad intent and an actor without a mover", () => {
    const g = setup();
    const crate = g.w.create();
    g.w.add(crate, Transform, { x: 2, y: 2, rot: 0, floor: 0 });
    g.cmd("move", { ix: 500, iy: 0 });
    g.cmd("move", { ix: 127, iy: 0 }, crate);
    g.sched.step();
    expect(g.events.filter((e) => e.type === ACTION_REFUSED).map((e) => (e.payload as { reason: string }).reason)).toEqual(["bad_intent", "cannot_move"]);
  });

  it("is deterministic", () => {
    const run = () => {
      const g = setup();
      g.cmd("move", { ix: 90, iy: -60, mode: "run" });
      g.sched.run(30);
      return g.pos();
    };
    expect(run()).toEqual(run());
  });
});

describe("interact target", () => {
  it("picks the nearest in reach and in front", () => {
    const g = setup();
    // Player at (3,6) facing east (heading 0). Tile props: centre at +0.5.
    const near = g.prop(3, 5.5); // centre (3.5, 6.0): 0.5 tiles east
    g.prop(3.2, 5.5); // centre (3.7, 6.0): farther, in front
    g.prop(1.7, 5.5); // centre (2.2, 6.0): behind, nearer than 1 tile
    g.prop(5, 5.5); // centre (5.5, 6.0): out of reach
    expect(findInteractTarget(g.w, g.player, 500)).toEqual({ target: near, verb: "use" });
  });

  it("breaks a tie by the lower entity id", () => {
    const g = setup();
    // Same distance, mirrored above and below the facing line.
    const a = g.prop(3.125, 5.25);
    g.prop(3.125, 5.75);
    expect(findInteractTarget(g.w, g.player, 500)?.target).toBe(a);
  });

  it("skips disabled targets and targets with no verbs", () => {
    const g = setup();
    g.prop(3, 5.5, ["use"], (e) => (g.w.get(e, Interactable)!.enabled = false));
    g.prop(3.1, 5.5, []);
    const ok = g.prop(3.2, 5.5);
    expect(findInteractTarget(g.w, g.player, 500)?.target).toBe(ok);
  });

  it("measures reach to the centre of a tile footprint", () => {
    const g = setup();
    // 2x1 desk anchored at (3,5): centre (4, 5.5) is 286 units away, so a 256 range misses it (its anchor tile centre would not).
    const desk = g.prop(3, 5, ["search"], (e) => g.w.add(e, Solid, { w: 2, h: 1, blocks: "move" }));
    expect(findInteractTarget(g.w, g.player, 500)).toBeUndefined();
    g.w.get(desk, Interactable)!.range = 300;
    expect(findInteractTarget(g.w, g.player, 500)?.target).toBe(desk);
  });
});

describe("interact without exact facing (F11)", () => {
  const { facingCos, wideCos } = DEFAULT_ACTIONS_CONFIG.interact;

  it("a lone target 90 degrees to the side is still picked, one behind is not", () => {
    const g = setup();
    // Player at (3,6) faces east; a prop due south (centre (3, 6.75)).
    const side = g.prop(2.5, 6.25);
    expect(findInteractTarget(g.w, g.player, facingCos)).toBeUndefined();
    expect(findInteractTarget(g.w, g.player, facingCos, wideCos)?.target).toBe(side);
    g.w.get(side, Transform)!.x = 1.75; // centre (2.25, 6.75): about 135 degrees off
    expect(findInteractTarget(g.w, g.player, facingCos, wideCos)).toBeUndefined();
  });

  it("a target under the player counts whatever the facing, for the prompt and the use", () => {
    const g = setup();
    // The note's centre (3.35, 6.35) is 0.49 tiles off diagonally, under the player, who faces west, away from it.
    g.w.add(g.player, Facing, { deg: 180 });
    const note = g.prop(2.85, 5.85, ["read"]);
    expect(findInteractTarget(g.w, g.player, facingCos, wideCos)?.target).toBe(note);
    g.sched.step();
    expect(g.slot().promptTarget).toBe(note);
    g.cmd("interact");
    g.sched.run(DEFAULT_ACTIONS_CONFIG.interact.defaultTicks + 1);
    expect(g.interacts().map((e) => e.target)).toEqual([note]);
    expect(g.events.some((e) => e.type === ACTION_REFUSED)).toBe(false);
  });

  it("the one in front wins over a nearer one at the side", () => {
    const g = setup();
    g.prop(2.5, 4.9); // centre (3, 5.4): 0.6 tiles, due north
    const front = g.prop(3.3, 5.5); // centre (3.8, 6): 0.8 tiles, straight ahead
    expect(findInteractTarget(g.w, g.player, facingCos, wideCos)?.target).toBe(front);
  });

  it("the use command and the prompt use the wide cone", () => {
    const g = setup();
    const side = g.prop(2.5, 6.25);
    g.sched.step();
    expect(g.slot().promptTarget).toBe(side);
    g.cmd("interact");
    g.sched.run(DEFAULT_ACTIONS_CONFIG.interact.defaultTicks + 1);
    expect(g.interacts().map((e) => e.target)).toEqual([side]);
  });
});

describe("peek", () => {
  // A closed door on the vertical grid line x = 4 next to the player at (3, 6), offering peek.
  function doorScene(open = false) {
    const g = setup();
    const door = g.prop(4, 6, ["open", "close", "peek"], (e) => {
      g.w.get(e, Transform)!.rot = 90;
      g.w.add(e, Solid, { blocks: "both", shape: "edge", w: 1, active: !open });
      // The door's middle is (4, 6.5), 286 units from the player.
      g.w.get(e, Interactable)!.range = 320;
    });
    return { ...g, door };
  }
  const peeks = (events: GameEvent[]) => events.filter((e) => e.type === PEEK_EVENT).map((e) => e.payload as PeekEvent);

  it("starts at a closed door, emits peek with the side the actor stands on, and lasts peek.ticks", () => {
    const g = doorScene();
    g.cmd("peek");
    g.sched.step();
    expect(peeks(g.events)).toEqual([{ actor: g.player, door: g.door, side: "west", ticks: 40, tick: expect.any(Number) }]);
    g.sched.run(DEFAULT_ACTIONS_CONFIG.peek.ticks - 2);
    expect(g.slot().current).toBe("peek");
    g.sched.step();
    expect(g.slot().current).toBe("");
  });

  it("is refused at an open door, and ends early when the door opens", () => {
    const g = doorScene(true);
    g.cmd("peek");
    g.sched.step();
    expect(peeks(g.events)).toEqual([]);
    expect(g.events.some((e) => e.type === ACTION_REFUSED && (e.payload as { reason: string }).reason === "no_door")).toBe(true);
    const c = doorScene();
    c.cmd("peek");
    c.sched.run(5);
    c.w.get(c.door, Solid)!.active = false;
    c.sched.step();
    expect(c.slot().current).toBe("");
  });

  it("moving cancels it", () => {
    const g = doorScene();
    g.cmd("peek");
    g.sched.run(3);
    g.cmd("move", { ix: 0, iy: -127, mode: "walk" });
    g.sched.step();
    expect(g.slot().current).toBe("move");
  });
});

describe("interact prompt and action", () => {
  it("prompt follows facing", () => {
    const g = setup();
    const east = g.prop(3, 5.5, ["open"]);
    const west = g.prop(2, 5.5, ["take"]); // centre (2.5, 6.0)
    g.sched.step();
    expect(g.slot()).toMatchObject({ promptTarget: east, promptVerb: "open" });
    g.cmd("move", { ix: -127, iy: 0, mode: "sneak" });
    g.sched.step();
    expect(g.slot()).toMatchObject({ promptTarget: west, promptVerb: "take" });
    g.w.get(west, Interactable)!.enabled = false;
    g.sched.step();
    expect(g.slot()).toMatchObject({ promptTarget: 0, promptVerb: "" });
  });

  it("emits interact once, after its duration", () => {
    const g = setup({ interact: { ticks: { open: 5 } } });
    const door = g.prop(3, 5.5, ["open"]);
    const t0 = g.w.tick;
    g.cmd("interact");
    g.sched.run(4);
    expect(g.interacts()).toEqual([]);
    g.sched.step();
    expect(g.interacts()).toEqual([{ actor: g.player, target: door, verb: "open", tick: t0 + 4 }]);
    g.sched.run(10);
    expect(g.interacts()).toHaveLength(1);
    expect(g.slot().current).toBe("");
  });

  it("uses the requested verb, and refuses one the target does not offer", () => {
    const g = setup({ interact: { defaultTicks: 1 } });
    const panel = g.prop(3, 5.5, ["open", "lock"]);
    g.cmd("interact", { verb: "lock" });
    g.sched.step();
    expect(g.interacts()).toMatchObject([{ target: panel, verb: "lock" }]);
    g.cmd("interact", { verb: "smash" });
    g.sched.step();
    expect(g.events.filter((e) => e.type === ACTION_REFUSED).map((e) => e.payload)).toMatchObject([{ action: "interact", reason: "verb_not_offered" }]);
  });

  it("uses a named target in reach even when another one is in front, and refuses one out of reach", () => {
    const g = setup({ interact: { defaultTicks: 1 } });
    g.prop(3, 5.5, ["open"]);
    const side = g.prop(2, 5.5, ["take"]);
    const far = g.prop(9, 5.5, ["take"]);
    g.cmd("interact", { target: side });
    g.sched.step();
    expect(g.interacts()).toMatchObject([{ target: side, verb: "take" }]);
    g.cmd("interact", { target: far });
    g.sched.step();
    expect(g.events.filter((e) => e.type === ACTION_REFUSED).map((e) => e.payload)).toMatchObject([{ reason: "no_target" }]);
  });

  it("refuses with nothing in reach", () => {
    const g = setup();
    g.cmd("interact");
    g.sched.run(10);
    expect(g.interacts()).toEqual([]);
    expect(g.events.filter((e) => e.type === ACTION_REFUSED).map((e) => e.payload)).toMatchObject([{ reason: "no_target" }]);
  });

  it("cancel stops it before the event", () => {
    const g = setup();
    g.prop(3, 5.5, ["open"]);
    g.cmd("interact");
    g.sched.run(2);
    g.cmd(CANCEL_COMMAND);
    g.sched.run(10);
    expect(g.interacts()).toEqual([]);
    expect(g.slot().current).toBe("");
  });

  it("moving interrupts it; releasing the stick does not", () => {
    const g = setup();
    g.prop(3, 5.5, ["open"]);
    g.cmd("interact");
    g.cmd("move", { ix: 0, iy: 0 });
    g.sched.step();
    expect(g.slot().current).toBe("interact");
    g.cmd("move", { ix: -127, iy: 0 });
    g.sched.run(10);
    expect(g.interacts()).toEqual([]);
    expect(g.slot().current).toBe("move");
  });

  it("fails when the target is switched off mid-use", () => {
    const g = setup();
    const door = g.prop(3, 5.5, ["open"]);
    g.cmd("interact");
    g.sched.step();
    g.w.get(door, Interactable)!.enabled = false;
    g.sched.run(10);
    expect(g.interacts()).toEqual([]);
  });

  it("starting to interact stops movement", () => {
    const g = setup();
    g.prop(3.2, 5.5, ["open"]);
    g.cmd("move", { ix: 127, iy: 0, mode: "sneak" });
    g.sched.step();
    g.cmd("interact");
    g.sched.step();
    const p = g.pos();
    g.sched.run(3);
    expect(g.pos()).toEqual(p);
  });
});

describe("face action", () => {
  it("sets heading and facing from an integer degree, deterministically, without taking the slot", () => {
    const run = () => {
      const g = setup();
      g.cmd("face", { deg: 270 });
      g.sched.step();
      const a = { rot: g.w.get(g.player, Transform)!.rot, fx: g.slot().fx, fy: g.slot().fy, current: g.slot().current };
      g.cmd("face", { deg: 135 });
      g.sched.step();
      return [a, { rot: g.w.get(g.player, Transform)!.rot, fx: g.slot().fx, fy: g.slot().fy, deg: g.w.get(g.player, Facing)!.deg }];
    };
    const r = run();
    expect(r[0]).toEqual({ rot: 270, fx: 0, fy: -1024, current: "" });
    expect(r[1]).toEqual({ rot: 135, fx: -724, fy: 724, deg: 135 });
    expect(run()).toEqual(r);
    expect(degToVec(0)).toEqual({ fx: 1024, fy: 0 });
    expect(degToVec(90)).toEqual({ fx: 0, fy: 1024 });
  });

  it("refuses a heading that is not an integer 0..359", () => {
    const g = setup();
    for (const deg of [360, -1, 12.5, "90"]) g.cmd("face", { deg });
    g.sched.step();
    expect(g.events.filter((e) => e.type === ACTION_REFUSED)).toHaveLength(4);
    expect(g.w.has(g.player, Facing)).toBe(false);
  });

  it("interact target follows facing, not the walking direction", () => {
    const g = setup();
    const east = g.prop(3, 5.5, ["open"]);
    const west = g.prop(2, 5.5, ["take"]);
    g.cmd("face", { deg: 180 });
    g.sched.step();
    expect(g.slot().promptTarget).toBe(west);
    // Walking north while still aiming west keeps the west target. (Walking east would put the east one under the
    // player, which counts whatever the facing.)
    g.cmd("move", { ix: 0, iy: -40, mode: "crouch" });
    g.sched.run(2);
    expect(g.slot().promptTarget).toBe(west);
    g.cmd("face", { deg: 0 });
    g.sched.step();
    expect(g.slot().promptTarget).toBe(east);
  });
});

describe("config", () => {
  it("rejects non-integer data", () => {
    expect(() => createActionsPlugin({ move: { speeds: { run: 51.5 } } })).toThrow(/move.speeds.run/);
    expect(() => createActionsPlugin({ interact: { defaultTicks: 0 } })).toThrow(/defaultTicks/);
  });
});
