import { describe, expect, it } from "vitest";
import { PluginManager, resolvePlugins, validateManifest, type Plugin, type PluginManifest } from "../src/plugin.ts";
import { World, type ComponentType } from "../src/world.ts";

const plugin = (id: string, version = "1.0.0", requires?: Record<string, string>, install: Plugin["install"] = () => {}): Plugin => ({
  manifest: { id, version, ...(requires ? { requires } : {}) },
  install,
});

function ids(r: ReturnType<typeof resolvePlugins>): string[] {
  if (!r.ok) throw new Error(r.errors.join("\n"));
  return r.order.map((p) => p.manifest.id);
}

describe("validateManifest", () => {
  it("accepts a full manifest", () => {
    const m: PluginManifest = {
      id: "base.doors",
      version: "1.2.0-beta.1",
      requires: { "base.core": "^1.2.0" },
      provides: { components: ["door"], systems: ["doors"], actions: ["open"], assets: ["door.wood"] },
      kind: "gameplay",
    };
    expect(validateManifest(m)).toEqual({ ok: true, manifest: m });
  });

  it("reports every problem with its path", () => {
    const r = validateManifest({
      id: "Doors",
      version: "1.2",
      requires: { "base.core": "^^", nodot: "1.0.0", "base.x": 3 },
      provides: { components: ["a", "a", 4], bogus: [] },
      kind: "weird",
      extra: 1,
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors).toEqual([
      'manifest.extra: unknown field',
      'manifest.id: "Doors" must be namespaced lowercase like "base.doors"',
      'manifest.version: "1.2" is not a semver version like "1.2.0"',
      'manifest.requires.base.core: "^^" is not a valid semver range',
      'manifest.requires.nodot: dependency id must be namespaced lowercase like "base.core"',
      'manifest.requires.base.x: range must be a string, got number',
      'manifest.provides.components[1]: duplicate id "a"',
      'manifest.provides.components[2]: must be a non-empty string id',
      'manifest.provides.bogus: unknown field',
      'manifest.kind: must be one of gameplay, content, render, input, ui, audio, director, got "weird"',
    ]);
  });

  it("rejects non-objects, a missing id and self dependency", () => {
    expect(validateManifest(null)).toEqual({ ok: false, errors: ["manifest: must be an object"] });
    expect(validateManifest({ version: "1.0.0" })).toEqual({ ok: false, errors: ["manifest.id: must be a string, got undefined"] });
    const r = validateManifest({ id: "a.b", version: "1.0.0", requires: { "a.b": "*" } });
    expect(r).toEqual({ ok: false, errors: ["manifest.requires.a.b: a plugin cannot require itself"] });
  });
});

describe("resolvePlugins", () => {
  it("orders dependencies first, ties by id", () => {
    const set = [
      plugin("z.last", "1.0.0", { "a.first": "*" }),
      plugin("m.mid", "1.0.0", { "a.first": "*" }),
      plugin("a.first"),
      plugin("b.alone"),
    ];
    expect(ids(resolvePlugins(set))).toEqual(["a.first", "b.alone", "m.mid", "z.last"]);
  });

  it("gives the same order for every input permutation", () => {
    const set = [
      plugin("base.core", "1.3.0"),
      plugin("base.doors", "1.0.0", { "base.core": "^1.2.0" }),
      plugin("base.keys", "1.0.0", { "base.doors": "1.x", "base.core": "~1.3.0" }),
      plugin("ui.hud", "2.0.0", { "base.core": "*" }),
      plugin("audio.sfx", "0.1.0"),
    ];
    const perms = <T,>(a: T[]): T[][] => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])));
    const expected = ["audio.sfx", "base.core", "base.doors", "base.keys", "ui.hud"];
    const all = perms(set);
    expect(all.length).toBe(120);
    for (const p of all) expect(ids(resolvePlugins(p))).toEqual(expected);
  });

  it("reports a missing dependency", () => {
    const r = resolvePlugins([plugin("base.doors", "1.0.0", { "base.core": "^1.2.0" })]);
    expect(r).toEqual({ ok: false, errors: ["base.doors requires base.core ^1.2.0, but base.core is not installed"] });
  });

  it("reports a version mismatch", () => {
    const r = resolvePlugins([plugin("base.core", "2.0.0"), plugin("base.doors", "1.0.0", { "base.core": "^1.2.0" })]);
    expect(r).toEqual({ ok: false, errors: ["base.doors requires base.core ^1.2.0, found 2.0.0"] });
  });

  it("rejects duplicate ids", () => {
    const r = resolvePlugins([plugin("base.core"), plugin("a.b"), plugin("base.core", "2.0.0")]);
    expect(r).toEqual({ ok: false, errors: ["plugins[2]: duplicate plugin id base.core (already declared at plugins[0])"] });
  });

  it("reports a bad manifest and a missing install function", () => {
    const r = resolvePlugins([{ manifest: { id: "x", version: "1.0.0" }, install() {} }, { manifest: { id: "a.b", version: "1.0.0" } }, 5]);
    expect(r).toEqual({
      ok: false,
      errors: [
        'plugins[0].manifest.id: "x" must be namespaced lowercase like "base.doors"',
        "plugins[1].install: must be a function",
        "plugins[2]: must be an object {manifest, install}",
      ],
    });
  });

  it("names the cycle path, from the smallest id", () => {
    const set = [plugin("c.c", "1.0.0", { "a.a": "*" }), plugin("a.a", "1.0.0", { "b.b": "*" }), plugin("b.b", "1.0.0", { "c.c": "*" }), plugin("ok.ok")];
    const expected = { ok: false, errors: ["dependency cycle: a.a -> b.b -> c.c -> a.a"] };
    expect(resolvePlugins(set)).toEqual(expected);
    expect(resolvePlugins([...set].reverse())).toEqual(expected);
  });

  it("does not blame a plugin that merely depends on a cycle", () => {
    const set = [plugin("a.a", "1.0.0", { "b.b": "*" }), plugin("b.b", "1.0.0", { "a.a": "*" }), plugin("c.c", "1.0.0", { "a.a": "*" })];
    expect(resolvePlugins(set)).toEqual({ ok: false, errors: ["dependency cycle: a.a -> b.b -> a.a"] });
  });

  it("collects every kind of error in one result", () => {
    const r = resolvePlugins([
      plugin("a.a", "1.0.0", { "b.b": "*" }),
      plugin("b.b", "1.0.0", { "a.a": "*" }),
      plugin("c.c", "1.0.0", { "d.d": "^2.0.0", "e.e": "*" }),
      plugin("d.d", "1.0.0"),
      plugin("d.d", "1.1.0"),
      { manifest: { id: "BAD", version: "x" }, install() {} },
    ]);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors).toEqual([
      "plugins[4]: duplicate plugin id d.d (already declared at plugins[3])",
      'plugins[5].manifest.id: "BAD" must be namespaced lowercase like "base.doors"',
      'plugins[5].manifest.version: "x" is not a semver version like "1.2.0"',
      "c.c requires d.d ^2.0.0, found 1.0.0",
      "c.c requires e.e *, but e.e is not installed",
      "dependency cycle: a.a -> b.b -> a.a",
    ]);
  });
});

describe("PluginManager", () => {
  const Pos: ComponentType<{ x: number }> = { id: "pos", defaults: () => ({ x: 0 }), schema: { x: { kind: "number" } } };

  it("installs in dependency order with a context and installs nothing on error", () => {
    const w = new World(1);
    const pm = new PluginManager({ registerComponent: (t) => w.register(t), registerSystem() {} });
    const log: string[] = [];
    const mk = (id: string, requires?: Record<string, string>): Plugin => plugin(id, "1.0.0", requires, (ctx) => {
      log.push(`${id}:${ctx.pluginId}`);
      return () => log.push(`dispose ${id}`);
    });
    const bad = pm.install([mk("b.b", { "z.z": "*" })]);
    expect(bad.ok).toBe(false);
    expect(log).toEqual([]);

    const posPlugin: Plugin = { ...plugin("a.pos", "1.0.0", undefined, (ctx) => ctx.registerComponent(Pos)), manifest: { id: "a.pos", version: "1.0.0", provides: { components: ["pos"] } } };
    const r = pm.install([mk("c.c", { "b.b": "*" }), mk("b.b", { "a.pos": "*" }), posPlugin]);
    expect(r).toEqual({ ok: true, order: ["a.pos", "b.b", "c.c"] });
    expect(log).toEqual(["b.b:b.b", "c.c:c.c"]);
    expect(w.componentIds()).toEqual(["pos"]);
    expect(pm.installed).toEqual(["a.pos", "b.b", "c.c"]);

    expect(pm.install([posPlugin])).toEqual({ ok: false, errors: ["a.pos: already installed"] });
    pm.dispose();
    expect(log.slice(2)).toEqual(["dispose c.c", "dispose b.b"]);
    expect(pm.installed).toEqual([]);
  });
});

describe("PluginManager install robustness", () => {
  const host = () => {
    const systems: string[] = [];
    return { systems, pm: new PluginManager({ registerComponent() {}, registerSystem: (s) => void systems.push(s.id) }) };
  };

  it("returns errors instead of throwing when install() throws", () => {
    const { pm } = host();
    const r = pm.install([plugin("a.a", "1.0.0", undefined, () => { throw new Error("boom"); })]);
    expect(r).toEqual({ ok: false, errors: ["a.a: install threw: boom"] });
    expect(pm.installed).toEqual([]);
  });

  it("runs the disposers of already-installed plugins in reverse order when a later install throws", () => {
    const { pm, systems } = host();
    const log: string[] = [];
    const ok = (id: string) => plugin(id, "1.0.0", undefined, () => () => void log.push(`dispose ${id}`));
    const bad = plugin("d.d", "1.0.0", undefined, () => { throw new Error("late"); });
    const r = pm.install([ok("a.a"), ok("b.b"), ok("c.c"), bad]);
    expect(r.ok).toBe(false);
    expect(log).toEqual(["dispose c.c", "dispose b.b", "dispose a.a"]);
    expect(systems).toEqual([]);
    expect(pm.installed).toEqual([]);
  });

  it("keeps running disposers when one throws and reports it", () => {
    const { pm } = host();
    const log: string[] = [];
    const a = plugin("a.a", "1.0.0", undefined, () => () => void log.push("dispose a.a"));
    const b = plugin("b.b", "1.0.0", undefined, () => () => { throw new Error("stuck"); });
    const c = plugin("c.c", "1.0.0", undefined, () => { throw new Error("late"); });
    const r = pm.install([a, b, c]);
    expect(r).toEqual({ ok: false, errors: ["c.c: install threw: late", "dispose threw during rollback: stuck"] });
    expect(log).toEqual(["dispose a.a"]);
  });

  it("ignores ctx calls made after install returned", () => {
    const { pm, systems } = host();
    let kept: Parameters<Plugin["install"]>[0] | undefined;
    const a: Plugin = {
      manifest: { id: "a.a", version: "1.0.0", provides: { systems: ["a.tick"] } },
      install(ctx) {
        kept = ctx;
        ctx.registerSystem({ id: "a.tick", phase: "rules", run() {} });
      },
    };
    const b = plugin("b.b", "1.0.0", undefined, () => {
      kept!.registerSystem({ id: "a.late", phase: "rules", run() {} });
    });
    expect(pm.install([a, b])).toEqual({ ok: true, order: ["a.a", "b.b"] });
    expect(systems).toEqual(["a.tick"]);
  });
});
