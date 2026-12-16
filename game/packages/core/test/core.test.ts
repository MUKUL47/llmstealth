import { describe, expect, it } from "vitest";
import {
  CommandQueue,
  EventBus,
  Registry,
  Rng,
  Scheduler,
  World,
  stateHash,
  type ComponentType,
} from "../src/index.ts";

const Pos: ComponentType<{ x: number }> = { id: "pos", defaults: () => ({ x: 0 }), schema: { x: { kind: "number" } } };
const Tag: ComponentType<{ t: string }> = { id: "tag", defaults: () => ({ t: "" }), schema: { t: { kind: "string" } } };

function world(seed = 1) {
  const w = new World(seed);
  w.register(Pos);
  w.register(Tag);
  return w;
}

describe("ecs", () => {
  it("queries in ascending id order regardless of insertion order", () => {
    const w = world();
    const ids = [w.create(), w.create(), w.create(), w.create()];
    for (const i of [3, 1, 0, 2]) w.add(ids[i]!, Pos);
    w.add(ids[2]!, Tag);
    w.add(ids[0]!, Tag);
    expect(w.query(Pos)).toEqual(ids);
    expect(w.query(Pos, Tag)).toEqual([ids[0], ids[2]]);
  });

  it("defers destroy until the end of the phase", () => {
    const w = world();
    const ids = [w.create(), w.create(), w.create()];
    ids.forEach((e) => w.add(e, Pos));
    const seen: number[] = [];
    w.beginPhase();
    for (const e of w.query(Pos)) {
      seen.push(e);
      w.destroy(ids[2]!);
      expect(w.get(ids[2]!, Pos)).toBeDefined();
    }
    w.endPhase();
    expect(seen).toEqual(ids);
    expect(w.get(ids[2]!, Pos)).toBeUndefined();
    expect(w.isAlive(ids[2]!)).toBe(false);
  });

  it("scheduler flushes structural changes between phases", () => {
    const w = world();
    const e = w.create();
    w.add(e, Pos);
    const s = new Scheduler(w);
    const log: boolean[] = [];
    s.addSystem({ id: "a", phase: "intent", run: () => w.destroy(e) });
    s.addSystem({ id: "b", phase: "intent", run: () => log.push(w.isAlive(e)) });
    s.addSystem({ id: "c", phase: "action", run: () => log.push(w.isAlive(e)) });
    s.step();
    expect(log).toEqual([true, false]);
  });
});

describe("rng", () => {
  it("is reproducible for a seed", () => {
    const a = new Rng(5);
    const b = new Rng(5);
    expect([a.next(), a.next(), a.next()]).toEqual([b.next(), b.next(), b.next()]);
  });

  it("streams are independent of each other and of the root", () => {
    const a = new Rng(5);
    const b = new Rng(5);
    a.stream("ai").next();
    a.stream("ai").next();
    a.next();
    expect(b.stream("loot").next()).toBe(a.stream("loot").next());
    const c = new Rng(5);
    const first = c.stream("ai").next();
    expect(new Rng(5).stream("ai").next()).toBe(first);
    expect(new Rng(5).stream("loot").next()).not.toBe(first);
  });
});

describe("bus", () => {
  it("delivers at flush, in listener registration order, with cause and hop", () => {
    let tick = 3;
    const bus = new EventBus(() => tick);
    const log: string[] = [];
    bus.on("*", (e) => log.push(`all:${e.type}`));
    bus.on("x", (e) => log.push(`x:${e.hop}`));
    const root = bus.emit("x", 1);
    const child = bus.emit("y", 2, root);
    expect(log).toEqual([]);
    expect(child.cause).toBe(root.cause);
    expect([root.hop, child.hop, root.tick]).toEqual([0, 1, 3]);
    tick = 4;
    bus.flush();
    expect(log).toEqual(["all:x", "x:0", "all:y"]);
  });

  it("delivers events from the tick only after all systems ran", () => {
    const w = world();
    const s = new Scheduler(w);
    const log: string[] = [];
    s.bus.on("ping", () => log.push("heard"));
    s.addSystem({ id: "emit", phase: "intent", run: (c) => (c.bus.emit("ping", 0), log.push("emitted")) });
    s.addSystem({ id: "late", phase: "objective", run: () => log.push("late") });
    s.step();
    expect(log).toEqual(["emitted", "late", "heard"]);
  });
});

describe("commands", () => {
  it("drains in tick then insertion order and keeps future commands", () => {
    const q = new CommandQueue();
    q.push({ tick: 2, source: "p", actor: 1, type: "b" });
    q.push({ tick: 1, source: "p", actor: 1, type: "a" });
    q.push({ tick: 2, source: "p", actor: 1, type: "c" });
    q.push({ tick: 5, source: "p", actor: 1, type: "later" });
    expect(q.drain(2).map((c) => c.type)).toEqual(["a", "b", "c"]);
    expect(q.drain(4)).toEqual([]);
    expect(q.drain(5).map((c) => c.type)).toEqual(["later"]);
  });
});

describe("registry", () => {
  it("rejects duplicate ids", () => {
    const r = new Registry<{ id: string }>("plugin");
    r.register({ id: "a" });
    expect(() => r.register({ id: "a" })).toThrow(/duplicate plugin id: a/);
  });
});

describe("stateHash", () => {
  function build(seed: number, keyOrder: boolean) {
    const w = world(seed);
    const e = w.create();
    w.add(e, Pos, { x: 2 });
    w.add(e, Tag, keyOrder ? { t: "a" } : { t: "a" });
    w.rng.stream("ai").next();
    return w;
  }

  it("is stable and sensitive to state", () => {
    expect(stateHash(build(1, true))).toBe(stateHash(build(1, false)));
    expect(stateHash(build(1, true))).toMatch(/^[0-9a-f]{16}$/);
    expect(stateHash(build(2, true))).not.toBe(stateHash(build(1, true)));
    const w = build(1, true);
    w.get(1, Pos)!.x = 3;
    expect(stateHash(w)).not.toBe(stateHash(build(1, true)));
  });

  it("ignores object key order", () => {
    const Loose: ComponentType<Record<string, number>> = { id: "loose", defaults: () => ({}), schema: {} };
    const mk = (init: Record<string, number>) => {
      const w = new World(1);
      w.register(Loose);
      w.add(w.create(), Loose, init);
      return stateHash(w);
    };
    expect(mk({ a: 1, b: 2 })).toBe(mk({ b: 2, a: 1 }));
  });
});
