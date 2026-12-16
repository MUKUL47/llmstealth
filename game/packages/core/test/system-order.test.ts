import { describe, expect, it } from "vitest";
import { PluginManager, type Plugin } from "../src/plugin.ts";
import { Scheduler, resolveSystemOrder, type Phase, type System, type SystemEntry } from "../src/scheduler.ts";
import { World } from "../src/world.ts";

const sys = (id: string, phase: Phase = "rules", after?: string[]): System => ({ id, phase, ...(after ? { after } : {}), run() {} });
const entry = (id: string, order = 0, phase: Phase = "rules", after?: string[]): SystemEntry => ({ system: sys(id, phase, after), order });

function names(entries: SystemEntry[], phase: Phase = "rules"): string[] {
  const r = resolveSystemOrder(entries);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  return r.order[phase].map((s) => s.id);
}

function errorsOf(entries: SystemEntry[]): string[] {
  const r = resolveSystemOrder(entries);
  if (r.ok) throw new Error("expected errors");
  return r.errors;
}

function shuffle<T>(a: T[], seed: number): T[] {
  const out = [...a];
  let s = seed;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

describe("resolveSystemOrder", () => {
  it("orders by after", () => {
    expect(names([entry("a.c", 0, "rules", ["a.b"]), entry("a.b", 0, "rules", ["a.a"]), entry("a.a")])).toEqual(["a.a", "a.b", "a.c"]);
  });

  it("breaks ties by plugin install order, then system id", () => {
    expect(names([entry("a.z", 0), entry("a.y", 0), entry("b.a", 1), entry("c.a", -1)])).toEqual(["c.a", "a.y", "a.z", "b.a"]);
  });

  it("a later plugin can still be forced ahead with after", () => {
    expect(names([entry("a.x", 0, "rules", ["b.x"]), entry("b.x", 1)])).toEqual(["b.x", "a.x"]);
  });

  it("is identical for every registration order", () => {
    const all = [
      entry("a.one", 0),
      entry("a.two", 0, "rules", ["b.one"]),
      entry("b.one", 1, "rules", ["c.one"]),
      entry("b.two", 1),
      entry("c.one", 2),
      entry("c.two", 2, "rules", ["a.one"]),
    ];
    const first = names(all);
    for (let seed = 1; seed <= 25; seed++) expect(names(shuffle(all, seed))).toEqual(first);
    expect(names(all)).toEqual(first);
  });

  it("orders each phase on its own", () => {
    const r = resolveSystemOrder([entry("a.m", 0, "move"), entry("a.i", 0, "intent"), entry("a.r", 0, "rules", ["a.q"]), entry("a.q", 0, "rules")]);
    expect(r.ok && r.order.intent.map((s) => s.id)).toEqual(["a.i"]);
    expect(r.ok && r.order.rules.map((s) => s.id)).toEqual(["a.q", "a.r"]);
    expect(r.ok && r.order.move.map((s) => s.id)).toEqual(["a.m"]);
  });

  it("errors on an unknown after id", () => {
    expect(errorsOf([entry("a.x", 0, "rules", ["a.nope"])])).toEqual(["a.x runs after a.nope, but no such system is registered"]);
  });

  it("errors on an after id in another phase", () => {
    expect(errorsOf([entry("a.x", 0, "rules", ["a.y"]), entry("a.y", 0, "move")])).toEqual([
      "a.x (phase rules) runs after a.y (phase move); after only orders systems within one phase",
    ]);
  });

  it("reports a cycle readably", () => {
    expect(errorsOf([entry("b.y", 0, "rules", ["a.x"]), entry("a.x", 0, "rules", ["b.y"])])).toEqual([
      "system cycle in phase rules: a.x -> b.y -> a.x",
    ]);
  });

  it("reports a self cycle", () => {
    expect(errorsOf([entry("a.x", 0, "rules", ["a.x"])])).toEqual(["system cycle in phase rules: a.x -> a.x"]);
  });

  it("collects every error: cycles in two phases, unknown and cross-phase ids", () => {
    const errs = errorsOf([
      entry("a.p", 0, "rules", ["a.q"]),
      entry("a.q", 0, "rules", ["a.p"]),
      entry("a.r", 0, "move", ["a.s"]),
      entry("a.s", 0, "move", ["a.r"]),
      entry("a.t", 0, "sense", ["a.ghost", "a.p"]),
    ]);
    expect(errs).toEqual([
      "system cycle in phase move: a.r -> a.s -> a.r",
      "system cycle in phase rules: a.p -> a.q -> a.p",
      "a.t runs after a.ghost, but no such system is registered",
      "a.t (phase sense) runs after a.p (phase rules); after only orders systems within one phase",
    ]);
  });
});

describe("Scheduler uses the resolved order", () => {
  it("runs systems in resolved order regardless of registration order", () => {
    const log: string[] = [];
    const s = new Scheduler(new World(1));
    const mk = (id: string, after?: string[]): System => ({ id, phase: "rules", ...(after ? { after } : {}), run: () => void log.push(id) });
    s.addSystem(mk("a.late", ["a.early"]));
    s.addSystem(mk("a.early"));
    s.step();
    s.step();
    expect(log).toEqual(["a.early", "a.late", "a.early", "a.late"]);
  });

  it("resolve() returns errors and step() refuses to run", () => {
    const s = new Scheduler(new World(1));
    s.addSystem(sys("a.x", "rules", ["a.x"]));
    expect(s.resolve()).toEqual(["system cycle in phase rules: a.x -> a.x"]);
    expect(() => s.step()).toThrow(/system order is invalid/);
  });

  it("resolves once, not per tick", () => {
    const s = new Scheduler(new World(1));
    let reads = 0;
    s.addSystem({ id: "a.x", phase: "rules", get after() { reads++; return []; }, run() {} });
    s.step();
    s.step();
    s.step();
    expect(reads).toBe(1);
  });
});

describe("PluginManager registerSystem", () => {
  const mkPlugin = (id: string, declared: string[] | undefined, registered: string[], after: Record<string, string[]> = {}): Plugin => ({
    manifest: { id, version: "1.0.0", ...(declared ? { provides: { systems: declared } } : {}) },
    install: (ctx) => {
      for (const sid of registered) ctx.registerSystem({ id: sid, phase: "rules", ...(after[sid] ? { after: after[sid] } : {}), run() {} });
    },
  });
  const setup = () => {
    const sched = new Scheduler(new World(1));
    const mgr = new PluginManager({ registerComponent() {}, registerSystem: (s, o) => sched.addSystem(s, o) });
    return { sched, mgr };
  };

  it("passes install position through so ties follow plugin order", () => {
    const { sched, mgr } = setup();
    const r = mgr.install([mkPlugin("zeta.p", ["zeta.s"], ["zeta.s"]), mkPlugin("alpha.p", ["alpha.s"], ["alpha.s"], {})]);
    expect(r.ok && r.order).toEqual(["alpha.p", "zeta.p"]);
    expect(sched.resolve()).toEqual([]);
    const log: string[] = [];
    for (const s of sched.systems.list()) s.run = () => void log.push(s.id);
    sched.step();
    expect(log).toEqual(["alpha.s", "zeta.s"]);
  });

  it("errors when a declared system is not registered", () => {
    const { sched, mgr } = setup();
    expect(mgr.install([mkPlugin("a.p", ["a.s", "a.t"], ["a.s"])])).toEqual({ ok: false, errors: ["a.p: provides system a.t but did not register it"] });
    expect(sched.systems.list()).toEqual([]);
    expect(mgr.installed).toEqual([]);
  });

  it("errors when a registered system is not declared, including when provides is absent", () => {
    const { mgr } = setup();
    expect(mgr.install([mkPlugin("a.p", undefined, ["a.s"])])).toEqual({
      ok: false,
      errors: ["a.p: registered system a.s but does not declare it in provides.systems"],
    });
  });

  it("errors on a non-namespaced or duplicate system id, leaving nothing registered", () => {
    const { sched, mgr } = setup();
    const r = mgr.install([mkPlugin("a.p", ["a.s"], ["a.s"]), mkPlugin("b.p", ["a.s", "Bad"], ["a.s", "Bad"])]);
    expect(r).toEqual({
      ok: false,
      errors: ['b.p: duplicate system id a.s', 'b.p: system id "Bad" must be namespaced lowercase like "base.doors"'],
    });
    expect(sched.systems.list()).toEqual([]);
  });

  it("rejects a duplicate id registered by a plugin installed in an earlier call", () => {
    const { mgr } = setup();
    expect(mgr.install([mkPlugin("a.p", ["a.s"], ["a.s"])]).ok).toBe(true);
    expect(mgr.install([mkPlugin("b.p", ["a.s"], ["a.s"])])).toEqual({ ok: false, errors: ["b.p: duplicate system id a.s"] });
  });
});
