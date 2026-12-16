import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EventBus, Scheduler, World, checkEventWiring, type Plugin } from "@llmstealth/core";
import { PLUGIN_EVENT_OVERLAY, attachEventChecks, buildEventCatalog, renderKnownEventsDoc, type EventCheckMode } from "@llmstealth/plugins";
import { loadDetection, loadProfile } from "../src/profile.ts";
import { playHash, runScript, startPlay } from "../src/play.ts";
import { HARBOUR4_MAP_URL, HARBOUR4_WALKTHROUGH } from "../src/walkthrough.ts";

const EVENTS_MD = new URL("../../../docs/EVENTS.md", import.meta.url);

const plugin = (id: string, emits: string[], listens: string[] = [], systems: string[] = []): Plugin => ({
  manifest: { id, version: "0.1.0", emits, listens, provides: { systems } },
  install: () => {},
});

describe("event catalog", () => {
  it("is valid, and every name a plugin overlay uses is declared", () => {
    const cat = buildEventCatalog();
    const issues = checkEventWiring(cat, Object.entries(PLUGIN_EVENT_OVERLAY).map(([id, events]) => ({ id, events })));
    expect(issues.filter((i) => i.level === "error")).toEqual([]);
  });

  it("flags missing, wrong-type and undeclared payload fields and unknown events", () => {
    const cat = buildEventCatalog();
    expect(cat.check("spot", { observer: 3, target: 1, x: 10, y: 20, tick: 5 })).toEqual([]);
    expect(cat.check("spot", { observer: 3, target: "1", y: 20, tick: 5, z: 1 })).toEqual([
      "spot.target: must be an entity id, got \"1\"",
      "spot.x: missing",
      "spot.z: not declared",
    ]);
    expect(cat.check("alarm_level", { level: 2, prev: "calm", cause: "npc", actor: 0, tick: 1 })).toEqual(["alarm_level.level: must be one of calm, alert, lockdown, got number"]);
    expect(cat.check("spotted", {})).toEqual(['unknown event "spotted"']);
  });

  it("wiring: events nobody listens to and listeners nobody feeds are warnings", () => {
    const issues = checkEventWiring(buildEventCatalog(), [
      { id: "a.one", events: { emits: ["spot"], listens: ["heard", "nope_event"] } },
    ]);
    expect(issues.map((i) => [i.level, i.code, i.event])).toEqual([
      ["error", "unknown_event", "nope_event"],
      ["warning", "no_consumer", "spot"],
      ["warning", "no_producer", "heard"],
    ]);
  });
});

describe("dev-mode emit checks", () => {
  function run(mode: EventCheckMode) {
    const world = new World(1);
    const sched = new Scheduler(world);
    const p = plugin("test.emitter", ["spot"], [], ["test.emit"]);
    const checks = attachEventChecks(sched.bus, [p, plugin("test.listener", [], ["spot", "notice"])], mode);
    sched.addSystem(
      {
        id: "test.emit",
        phase: "sense",
        run: (t) => {
          t.bus.emit("spot", { observer: 2, target: 1, x: 0, tick: t.tick });
          t.bus.emit("notice", { observer: 2, target: 1, x: 0, y: 0, tick: t.tick });
          t.bus.emit("spotted", {});
        },
      },
      0,
    );
    sched.run(1);
    return { checks, bus: sched.bus };
  }

  it("catches a mismatched payload, an undeclared emitter and an unknown event", () => {
    const { checks } = run("dev");
    expect(checks.issues.map((i) => [i.level, i.code, i.event, i.plugin])).toEqual([
      ["warning", "no_producer", "notice", undefined],
      ["error", "bad_payload", "spot", "test.emitter"],
      ["error", "undeclared_emit", "notice", "test.emitter"],
      ["error", "unknown_event", "spotted", "test.emitter"],
    ]);
  });

  it("production attaches nothing and checks nothing", () => {
    const { checks, bus } = run("production");
    expect(bus.check).toBeUndefined();
    expect(checks.issues).toEqual([]);
  });

  it("detach restores a plain bus", () => {
    const bus = new EventBus(() => 0);
    attachEventChecks(bus, [], "dev").detach();
    expect(bus.check).toBeUndefined();
  });
});

describe("dev checks and determinism", () => {
  const detection = loadDetection();
  if (!detection.ok) throw new Error(detection.errors.join("\n"));

  function walk(mode: EventCheckMode) {
    const p = loadProfile("play");
    if (!p.ok) throw new Error(p.errors.join("\n"));
    const r = startPlay(p.plugins, JSON.parse(readFileSync(HARBOUR4_MAP_URL, "utf8")), { detection: detection.ok ? detection.config : undefined });
    if (!r.ok) throw new Error(r.errors.join("\n"));
    const checks = attachEventChecks(r.session.sched.bus, p.plugins, mode);
    runScript(r.session, HARBOUR4_WALKTHROUGH);
    return { hash: playHash(r.session), events: JSON.stringify(r.session.events), checks };
  }

  it("the harbour-4 walkthrough hashes the same with and without dev checks", () => {
    const dev = walk("dev");
    const prod = walk("production");
    expect(dev.hash).toBe(prod.hash);
    expect(dev.events).toBe(prod.events);
    expect(prod.checks.issues).toEqual([]);
  });
});

describe("docs/EVENTS.md", () => {
  it("is up to date (run pnpm events)", () => {
    expect(readFileSync(EVENTS_MD, "utf8")).toBe(renderKnownEventsDoc());
  });
});
