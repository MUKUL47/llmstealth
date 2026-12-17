import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PluginManager, Scheduler, World, type GameEvent, type System } from "@llmstealth/core";
import { MissionRun, createMissionsPlugin, evaluateBadges, parShown, parseMission, scoreRun, testConds, type MissionOptions, type ScoringConfig } from "../src/index.ts";

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const harbour = read("../../../../content/story/missions/harbour-4.json");
const scoring = read("../../../../content/design/scoring.json") as ScoringConfig & { examples: any[] };
const spotMergeTicks = (read("../../../../content/design/detection.json") as { spotMergeTicks: number }).spotMergeTicks;

const PLAYER = 1;
const NAMES: Record<number, string> = { 50: "exit-stair", 60: "terminal-server", 70: "desk-note" };
const opts = (over: Partial<MissionOptions> = {}): MissionOptions => ({
  scoring,
  spotMergeTicks,
  difficulty: "normal",
  parTimeSeconds: 180,
  isPlayer: (e) => e === PLAYER,
  nameOf: (e) => NAMES[e],
  ...over,
});

type Step = [tick: number, type: string, payload: Record<string, unknown>];
const ev = ([tick, type, payload]: Step, i: number): GameEvent => ({ type, tick, cause: `c${i}`, hop: 0, payload });

function play(steps: Step[], o = opts()) {
  const parsed = parseMission(harbour, Object.keys(scoring.stars.kinds));
  if (!parsed.ok) throw new Error(parsed.errors.join("\n"));
  const run = new MissionRun(parsed.mission, o);
  const emitted = [...run.begin(0)];
  steps.forEach((s, i) => emitted.push(...run.handle(ev(s, i))));
  return { run, emitted, result: run.result() };
}

const steal: Step = [100, "item_picked", { actor: PLAYER, pickup: 9, item: "stub-book", kind: "document" }];
const escape = (t = 2000): Step => [t, "exit_reached", { actor: PLAYER, exit: 50, item: "" }];
const readLog: Step = [300, "interact", { actor: PLAYER, target: 60, verb: "use" }];
const spot = (t: number): Step => [t, "spot", { observer: 20, target: PLAYER, x: 0, y: 0, tick: t }];

describe("mission definition", () => {
  it("parses harbour-4", () => {
    const r = parseMission(harbour, Object.keys(scoring.stars.kinds));
    expect(r.ok, JSON.stringify(r)).toBe(true);
    if (!r.ok) return;
    expect(r.mission.objectives.map((o) => [o.id, o.type, o.optional, o.requires])).toEqual([
      ["take-stub-book", "steal", false, []],
      ["escape", "escape", false, ["take-stub-book"]],
      ["read-backup-log", "interact", true, []],
    ]);
    expect(r.mission.stars.map((s) => [s.id, s.kind])).toEqual([["s2", "ghost"], ["s3", "allOptional"]]);
    expect(r.mission.pay?.fee).toBe(2000);
  });

  it("rejects unknown types, missing requires and cycles", () => {
    const bad = {
      id: "m",
      objectives: [
        { id: "a", type: "fly", params: {} },
        { id: "b", type: "reach", params: { zone: "z" }, requires: ["c"] },
        { id: "c", type: "reach", params: { zone: "z" }, requires: ["b", "nope"] },
        { id: "d", type: "steal", params: {} },
      ],
      stars: [{ star: 2, kind: "sparkle" }],
    };
    const r = parseMission(bad, Object.keys(scoring.stars.kinds));
    expect(r.ok).toBe(false);
    const msg = r.ok ? "" : r.errors.join("\n");
    for (const s of ["unknown type", "unknown objective \"nope\"", "requires cycle", "params.item: required for steal", "unknown star kind"]) expect(msg).toContain(s);
  });
});

describe("scripted runs", () => {
  it("steal then escape wins", () => {
    const { result, emitted } = play([steal, escape()]);
    expect(result.phase).toBe("won");
    expect(emitted.map((e) => e.type)).toEqual(["mission_started", "objective_done", "objective_done", "mission_won"]);
    expect(result.stats.ticks).toBe(2000);
    expect(result.stars.map((s) => [s.id, s.met])).toEqual([["finish", true], ["s2", true], ["s3", false]]);
    expect(result.receipt).toEqual({ variant: "ghost", key: "harbour4.receipt.ghost" });
  });

  it("escape without the item does not win", () => {
    const { result } = play([escape(500)]);
    expect(result.phase).toBe("playing");
    expect(result.objectives.every((o) => !o.done)).toBe(true);
    expect(play([escape(500), steal, escape(900)]).result.phase).toBe("won");
  });

  it("an exit used before its requirements says what is missing (G14)", () => {
    const { emitted } = play([escape(500)]);
    expect(emitted.filter((e) => e.type === "objective_blocked").map((e) => e.payload)).toEqual([{ id: "escape", missing: ["take-stub-book"], tick: 500 }]);
    expect(play([steal, escape()]).emitted.some((e) => e.type === "objective_blocked")).toBe(false);
  });

  it("counts notices on the player and badges a won run nobody noticed (G3-3)", () => {
    const notice = (t: number, target = PLAYER): Step => [t, "noticed", { npc: 20, target, count: 1, tick: t }];
    const seen = play([steal, notice(150), notice(400), notice(500, 2), escape()]).result;
    expect(seen.stats.noticed).toBe(2);
    expect(seen.badges).toEqual([]);
    // A notice is not a spot: the ghost star stays.
    expect(seen.stars.find((s) => s.kind === "ghost")!.met).toBe(true);
    expect(play([steal, escape()]).result.badges).toEqual(["never-noticed"]);
    expect(play([steal]).result.badges).toEqual([]);
  });

  it("level badges: conditions on stats and on what the player used, won runs only", () => {
    const cut: Step = [150, "interact", { actor: PLAYER, target: 70, verb: "cut" }];
    const notice: Step = [160, "noticed", { npc: 20, target: PLAYER, count: 1, tick: 160 }];
    const defs = [
      { id: "lights-out", used: ["desk-note:cut"] },
      { id: "never-noticed", when: [{ stat: "noticed", op: "==" as const, value: 0 }] },
    ];
    const used = play([steal, cut, escape()]).result;
    expect(used.used).toEqual(expect.arrayContaining(["desk-note", "desk-note:cut"]));
    expect(evaluateBadges(scoring, defs, used.stats, used.used)).toEqual(["lights-out", "never-noticed"]);
    const seen = play([steal, notice, escape()]).result;
    expect(evaluateBadges(scoring, defs, seen.stats, seen.used)).toEqual([]);
    // Someone else working the box does not count, and an unfinished run earns nothing.
    const other = play([steal, [150, "interact", { actor: 2, target: 70, verb: "cut" }], escape()]).result;
    expect(evaluateBadges(scoring, defs, other.stats, other.used)).toEqual(["never-noticed"]);
    const lost = play([steal, cut]).result;
    expect(evaluateBadges(scoring, defs, lost.stats, lost.used)).toEqual([]);
  });

  it("a reflex take-down costs the ghost star; an ordinary one does not (GI-2)", () => {
    const td = (reflex: boolean): Step => [150, "takedown", { actor: PLAYER, target: 20, kind: "subdue", ...(reflex ? { reflex: true } : {}) }];
    const plain = play([steal, td(false), escape()]).result;
    expect(plain.stars.find((s) => s.kind === "ghost")!.met).toBe(true);
    const quick = play([steal, td(true), escape()]).result;
    expect(quick.stats.reflexTakedowns).toBe(1);
    expect(quick.stars.find((s) => s.kind === "ghost")!.met).toBe(false);
    expect(quick.receipt?.variant).toBe("nonLethal");
  });

  it("critic round 4 G4-4: a found body never leaves a run at 3 stars, whatever the level's star kinds", () => {
    const parsed = parseMission({ ...harbour, stars: [{ id: "s2", kind: "nonLethal" }, { id: "s3", kind: "noAlarm" }] }, Object.keys(scoring.stars.kinds));
    if (!parsed.ok) throw new Error(parsed.errors.join("\n"));
    const runWith = (steps: Step[]) => {
      const r = new MissionRun(parsed.mission, opts());
      r.begin(0);
      steps.forEach((s, i) => r.handle(ev(s, i)));
      return r.result();
    };
    expect(runWith([steal, escape()]).starsEarned).toBe(3);
    const found = runWith([steal, [150, "takedown", { actor: PLAYER, target: 20, kind: "subdue" }], [400, "body_found", { body: 20, npc: 21 }], escape()]);
    expect(found.starsEarned).toBe(2);
    expect(found.stars.at(-1)).toMatchObject({ met: false, capped: "bodyFound" });
  });

  it("another actor's events do not count", () => {
    const { result } = play([[100, "item_picked", { actor: 2, pickup: 9, item: "stub-book" }], escape()]);
    expect(result.phase).toBe("playing");
  });

  it("optional interact counts", () => {
    const { result } = play([steal, readLog, escape()]);
    expect(result.stats.optionalDone).toBe(1);
    expect(result.stats.optionalTotal).toBe(1);
    expect(result.starsEarned).toBe(3);
    expect(result.pay).toEqual({ fee: 2000, bonuses: [{ kind: "ghost", amount: 600, earned: true }, { kind: "allOptional", amount: 400, earned: true }], total: 3000 });
    expect(play([steal, [300, "interact", { actor: PLAYER, target: 70 }], escape()]).result.stats.optionalDone).toBe(0);
  });

  it("caught fails and ignores later events; restart goes back to briefing", () => {
    const { run, result, emitted } = play([steal, [400, "caught", { npc: 20, target: PLAYER, tick: 400 }], escape()]);
    expect(result.phase).toBe("failed");
    expect(result.failReason).toBe("caught");
    expect(result.stats.completed).toBe(0);
    expect(result.stars.every((s) => !s.met)).toBe(true);
    expect(result.receipt).toBeNull();
    expect(emitted.at(-1)).toEqual({ type: "mission_failed", payload: { mission: "harbour-4", reason: "caught", tick: 400 } });
    run.restart();
    expect(run.phase).toBe("briefing");
    expect(run.result().stats.ticks).toBe(0);
  });

  it("ghost star lost on a spot", () => {
    const { result } = play([steal, spot(200), escape()]);
    expect(result.phase).toBe("won");
    expect(result.stars.find((s) => s.kind === "ghost")!.met).toBe(false);
    expect(result.receipt?.variant).toBe("nonLethal");
  });

  it("non-lethal star lost on a kill, not on a knock-out", () => {
    const m = { ...harbour, stars: [{ star: 2, kind: "nonLethal" }, { star: 3, kind: "ghost" }] };
    const parsed = parseMission(m, Object.keys(scoring.stars.kinds));
    if (!parsed.ok) throw new Error(parsed.errors.join());
    const runWith = (steps: Step[]) => {
      const r = new MissionRun(parsed.mission, opts());
      r.begin(0);
      steps.forEach((s, i) => r.handle(ev(s, i)));
      return r.result();
    };
    const ko = runWith([steal, [150, "takedown", { kind: "subdue", target: 21, role: "guard" }], [150, "knocked_out", { target: 21, role: "guard" }], escape()]);
    expect(ko.stars.find((s) => s.kind === "nonLethal")!.met).toBe(true);
    expect(ko.extras.takedownsNonLethal).toBe(1);
    // A lethal takedown and the kill event for the same victim are one kill.
    const killed = runWith([steal, [150, "takedown", { kind: "kill", target: 21, role: "guard" }], [150, "kill", { target: 21, role: "guard" }], escape()]);
    expect(killed.stats.kills).toBe(1);
    expect(killed.stars.find((s) => s.kind === "nonLethal")!.met).toBe(false);
    expect(killed.stars.find((s) => s.kind === "ghost")!.met).toBe(false);
    expect(killed.receipt?.variant).toBe("lethal");
    expect(killed.extras.takedownsLethal).toBe(1);
    // A shot kill has no takedown; the kill event alone counts it.
    const shot = runWith([steal, [150, "kill", { target: 22, role: "guard" }], escape()]);
    expect(shot.stats.kills).toBe(1);
    expect(shot.extras.takedownsLethal).toBe(0);
  });

  it("civilian harm comes from the victim's role", () => {
    const { result } = play([[100, "knocked_out", { target: 30, role: "civilian" }], [120, "kill", { target: 31, role: "civilian" }], [130, "kill", { target: 30, role: "civilian" }]]);
    const s = result.stats;
    expect(s.civiliansHarmed).toBe(2);
    expect(s.civiliansKilled).toBe(2);
    expect(s.kills).toBe(0);
  });

  it("merges spots within spotMergeTicks of the last counted one", () => {
    const t = spotMergeTicks;
    const { result } = play([spot(10), spot(10 + t - 1), spot(10 + t), spot(10 + t + 1), spot(10 + 3 * t)]);
    expect(result.extras.spotsRaw).toBe(5);
    expect(result.stats.spots).toBe(3);
  });

  it("counts a civilian witness as seen, merged like spots, and the unseen star tests it", () => {
    const t = spotMergeTicks;
    const w = (tick: number, target = PLAYER): Step => [tick, "witness", { observer: 21, target, x: 0, y: 0, tick }];
    const { result } = play([w(10), w(10 + t - 1), w(10 + t), w(20, 99)]);
    expect(result.stats.witnessed).toBe(2);
    expect(result.stats.spots).toBe(0);
    const unseen = scoring.stars.kinds.unseen!.when;
    const base = { ...result.stats, completed: 1 };
    expect(testConds(scoring, unseen, { ...base, witnessed: 0 })).toBe(true);
    expect(testConds(scoring, unseen, base)).toBe(false);
    expect(testConds(scoring, unseen, { ...base, witnessed: 0, spots: 1 })).toBe(false);
  });

  it("bodies count once each, alarms each time", () => {
    const { result } = play([
      [10, "body_found", { body: 30, finder: 20 }],
      [20, "body_found", { body: 30, finder: 22 }],
      [30, "alarm_raised", {}],
      [40, "alarm_raised", {}],
    ]);
    expect(result.stats.bodiesFound).toBe(1);
    expect(result.stats.alarms).toBe(2);
  });
});

describe("scoring", () => {
  // Same numbers as validate-scoring.mjs, so the engine and the design file cannot drift apart.
  for (const ex of scoring.examples) {
    it(`example ${ex.id}`, () => {
      const s = scoreRun(scoring, ex.stats, ex.difficulty, ex.level.parTimeSeconds);
      const rows = Object.fromEntries(s.rows.filter((r) => r.points !== 0).map((r) => [r.id, r.points]));
      expect(rows).toEqual(ex.expect.rows);
      expect(s.total).toBe(ex.expect.total);
    });
  }
});

describe("time score (critic round 3 L3-9)", () => {
  const ex = scoring.examples.find((e) => e.stats.spots === 0)!;
  const timeRow = (spots: number) => scoreRun(scoring, { ...ex.stats, spots }, ex.difficulty, ex.level.parTimeSeconds).rows.find((r) => r.id === "time")?.points ?? 0;

  it("counts only on unspotted runs, so a sprint past the guards cannot buy it", () => {
    expect(timeRow(0)).toBeGreaterThan(0);
    expect(timeRow(1)).toBe(0);
  });

  it("par shows only after the first clear", () => {
    expect(parShown(scoring, false)).toBe(false);
    expect(parShown(scoring, true)).toBe(true);
    expect(parShown({}, false)).toBe(true);
  });
});

describe("determinism", () => {
  const stream: Step[] = [steal, spot(120), spot(150), [200, "alarm_raised", {}], readLog, [500, "body_found", { body: 3 }], escape(1700)];

  it("same stream, same result", () => {
    expect(JSON.stringify(play(stream).result)).toBe(JSON.stringify(play(stream).result));
  });

  it("through the plugin and scheduler, events and result repeat", () => {
    const once = () => {
      const w = new World(1);
      const sched = new Scheduler(w);
      const pm = new PluginManager({ registerComponent: (t) => w.register(t), registerSystem: (s, order) => sched.addSystem(s, order) });
      const { plugin, controller } = createMissionsPlugin(harbour, opts());
      const script: System = {
        id: "test.script",
        phase: "intent",
        run: ({ bus, tick }) => stream.filter((s) => s[0] === tick).forEach(([, type, payload]) => bus.emit(type, payload)),
      };
      expect(pm.install([plugin]).ok).toBe(true);
      sched.addSystem(script);
      const seen: string[] = [];
      sched.bus.on("*", (e) => {
        if (e.type.startsWith("mission_") || e.type === "objective_done") seen.push(`${e.tick}:${e.type}:${JSON.stringify(e.payload)}`);
      });
      sched.run(1800);
      return { seen, result: controller.result() };
    };
    const a = once();
    expect(a.result.phase).toBe("won");
    expect(a.result.stats.ticks).toBe(1700);
    expect(a.result.stats.spots).toBe(1);
    expect(a).toEqual(once());
  });

  it("an invalid mission throws at plugin creation", () => {
    expect(() => createMissionsPlugin({ id: "x", objectives: [] }, opts())).toThrow(/objectives/);
  });
});

describe("counted steal objectives", () => {
  const chips = {
    id: "chips",
    objectives: [
      { id: "take", type: "steal", params: { item: "drive" } },
      { id: "find-chips", type: "steal", optional: true, params: { item: "chip", count: 3 } },
    ],
  };
  const pick = (t: number, item: string): Step => [t, "item_picked", { actor: PLAYER, pickup: t, item, kind: "document" }];

  it("needs every pickup before it is done, and reports progress", () => {
    const parsed = parseMission(chips, Object.keys(scoring.stars.kinds));
    if (!parsed.ok) throw new Error(parsed.errors.join("\n"));
    const run = new MissionRun(parsed.mission, opts());
    run.begin(0);
    const done = (steps: Step[]) => steps.flatMap((s, i) => run.handle(ev(s, i))).filter((e) => e.type === "objective_done").map((e) => (e.payload as { id: string }).id);
    expect(done([pick(10, "chip"), pick(20, "chip")])).toEqual([]);
    expect(run.result().objectives.find((o) => o.id === "find-chips")).toMatchObject({ done: false, got: 2 });
    expect(done([pick(30, "chip")])).toEqual(["find-chips"]);
    expect(run.result().objectives.find((o) => o.id === "find-chips")).toMatchObject({ done: true, got: 3 });
  });

  it("rejects a count on a non-steal objective or a bad number", () => {
    const bad = parseMission({ id: "m", objectives: [{ id: "a", type: "reach", params: { zone: "z", count: 2 } }, { id: "b", type: "steal", params: { item: "x", count: 0 } }] }, []);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors.join("\n")).toMatch(/only steal objectives count[\s\S]*positive integer/);
  });
});

describe("escape by either exit (c1-l3 van or gate) and run facts", () => {
  const NAMED: Record<number, string> = { 80: "exit-van", 81: "exit-gate", 82: "exit-other" };
  const vault = {
    id: "vault",
    objectives: [
      { id: "take-ledger", type: "steal", params: { item: "ledger" } },
      { id: "escape", type: "escape", params: { targets: ["exit-van", "exit-gate"] }, requires: ["take-ledger"] },
    ],
  };
  const run = (steps: Step[]) => {
    const parsed = parseMission(vault, Object.keys(scoring.stars.kinds));
    if (!parsed.ok) throw new Error(parsed.errors.join("\n"));
    const r = new MissionRun(parsed.mission, opts({ nameOf: (e) => NAMED[e] }));
    r.begin(0);
    steps.forEach((s, i) => r.handle(ev(s, i)));
    return r.result();
  };
  const take = (t: number): Step => [t, "item_picked", { actor: PLAYER, pickup: 9, item: "ledger", kind: "document" }];
  const out = (t: number, exit: number): Step => [t, "exit_reached", { actor: PLAYER, exit }];
  const clock = (t: number, step: string, skipped?: boolean): Step => [t, "clock_step", { clock: "c1-l3", step, tick: t, ...(skipped ? { skipped } : {}) }];

  it("wins by the van or by the gate, never by another exit; the gate is a clear with no star lost", () => {
    const van = run([take(4500), out(6000, 80)]);
    expect(van.phase).toBe("won");
    expect(van.facts).toMatchObject({ missedVan: false, exitUsed: "exit-van", objectiveTick: { "take-ledger": 4500, escape: 6000 } });
    const gate = run([take(4500), out(8100, 81)]);
    expect(gate.phase).toBe("won");
    expect(gate.facts.missedVan).toBe(true);
    expect(gate.stars.map((s) => s.met)).toEqual(van.stars.map((s) => s.met));
    expect(run([take(4500), out(6000, 82)]).phase).toBe("playing");
  });

  it("counts missed roll calls and the console opening the vault early, as stats badges can test", () => {
    const r = run([clock(600, "roll"), [700, "radio_check", { npc: 3, missed: true }], [710, "radio_check", { npc: 4 }], clock(3000, "override"), take(3200), clock(4000, "lock", true), out(4300, 80)]);
    expect(r.facts).toMatchObject({ rollCallsMissed: 1, openedEarly: true });
    expect(r.stats).toMatchObject({ rollCallsMissed: 1, openedEarly: 1, missedVan: 0, "objectiveTick.take-ledger": 3200 });
    const defs = [{ id: "before-four", when: [{ stat: "objectiveTick.take-ledger", op: ">" as const, value: 0 }, { stat: "objectiveTick.take-ledger", op: "<" as const, value: 4000 }] }, { id: "on-the-count", when: [{ stat: "rollCallsMissed", op: "==" as const, value: 0 }] }];
    expect(evaluateBadges(scoring, defs, r.stats, r.used)).toEqual(["before-four"]);
    const late = run([clock(4000, "lock"), take(4500), out(6000, 80)]);
    expect(late.facts.openedEarly).toBe(false);
    expect(evaluateBadges(scoring, defs, late.stats, late.used)).toEqual(["on-the-count"]);
  });

  it("critic round 4 G4-3: a missed roll call or the alert it raises costs the ghost star (the loud route is not full pay)", () => {
    const td: Step = [150, "takedown", { actor: PLAYER, target: 20, kind: "subdue" }];
    expect(play([steal, td, escape()]).result.stars.find((s) => s.kind === "ghost")!.met).toBe(true);
    const loud = play([steal, td, [700, "radio_check", { npc: 20, missed: true }], escape()]).result;
    expect(loud.stars.find((s) => s.kind === "ghost")!.met).toBe(false);
    const alert = run([[800, "alarm_level", { level: "alert", prev: "calm", cause: "missing" }], take(4500), out(6000, 80)]);
    expect(alert.stats.alarms).toBe(1);
  });

  it("rejects targets on a non-escape objective and target with targets", () => {
    const bad = parseMission({ id: "m", objectives: [{ id: "a", type: "reach", params: { zone: "z", targets: ["x"] } }, { id: "b", type: "escape", params: { target: "x", targets: ["y"] } }] }, []);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors.join("\n")).toMatch(/only escape objectives take targets[\s\S]*not both/);
  });
});
