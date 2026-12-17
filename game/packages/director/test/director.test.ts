import { describe, expect, it } from "vitest";
import { Scheduler, World, stateHash, type ComponentType, type EntityId, type GameEvent } from "@llmstealth/core";
import {
  DEFAULT_BRAKES,
  DEFAULT_TRIGGERS,
  DIRECTOR_EVENT_DECLS,
  DIRECTOR_MANIFEST,
  DirectorStateC,
  admit,
  buildShortlist,
  createDirector,
  createMockBackend,
  createRemoteBackend,
  freshBrakes,
  matchTrigger,
  replayInto,
  rulesBackend,
  serverSnapshot,
  validatePick,
  type Answer,
  type DirectorBackend,
  type DirectorWorld,
  type NpcOrderPort,
  type OrderStatus,
  type OrderTask,
  type RecordedDecision,
  type TriggerHit,
} from "../src/index.ts";
import { EventCatalog, validateManifest } from "@llmstealth/core";

// A tiny stand-in world: four rooms, four guards, an exit, an objective, a fuse box and a locker. Guards carry their
// order in a component so orders show up in the state hash.
interface G {
  name: string;
  x: number;
  y: number;
  room: string;
  state: "calm" | "wary" | "busy" | "alert";
  seeing: boolean;
  down: boolean;
  task: string;
  progress: number;
}
const Guard: ComponentType<G> = {
  id: "t_guard",
  defaults: () => ({ name: "", x: 0, y: 0, room: "", state: "calm", seeing: false, down: false, task: "", progress: 0 }),
  schema: {
    name: { kind: "string" }, x: { kind: "number" }, y: { kind: "number" }, room: { kind: "string" }, state: { kind: "string" },
    seeing: { kind: "bool" }, down: { kind: "bool" }, task: { kind: "string" }, progress: { kind: "number" },
  },
};
const Site: ComponentType<{ kind: string; x: number; y: number; room: string; off: boolean }> = {
  id: "t_site",
  defaults: () => ({ kind: "", x: 0, y: 0, room: "", off: false }),
  schema: { kind: { kind: "string" }, x: { kind: "number" }, y: { kind: "number" }, room: { kind: "string" }, off: { kind: "bool" } },
};
const Player: ComponentType<{ x: number; y: number }> = { id: "t_player", defaults: () => ({ x: 0, y: 0 }), schema: { x: { kind: "number" }, y: { kind: "number" } } };

const ROOMS = [
  { id: "Hall", centre: { x: 1000, y: 1000 }, neighbours: ["Office", "Store", "Vault"], sweep: [{ x: 900, y: 1000 }, { x: 1100, y: 1000 }] },
  { id: "Office", centre: { x: 200, y: 1000 }, neighbours: ["Hall"], sweep: [{ x: 150, y: 1000 }, { x: 250, y: 1000 }] },
  { id: "Store", centre: { x: 1000, y: 200 }, neighbours: ["Hall"], sweep: [{ x: 1000, y: 150 }, { x: 1000, y: 250 }] },
  { id: "Vault", centre: { x: 1800, y: 1000 }, neighbours: ["Hall"], sweep: [{ x: 1750, y: 1000 }, { x: 1850, y: 1000 }] },
];
const roomAt = (p: { x: number; y: number }) => (p.x < 600 ? "Office" : p.x > 1500 ? "Vault" : p.y < 600 ? "Store" : "Hall");

interface Sim {
  world: World;
  sched: Scheduler;
  guards: EntityId[];
  player: EntityId;
  fuse: EntityId;
  locker: EntityId;
  unreachable: Set<string>;
  events: GameEvent[];
}

function makeWorld(seed = 7) {
  const world = new World(seed);
  for (const c of [Guard, Site, Player, DirectorStateC]) world.register(c as ComponentType<unknown>);
  const guards = [
    ["G1", 200, 1000],
    ["G2", 1000, 1000],
    ["G3", 1000, 200],
    ["G4", 1800, 1000],
  ].map(([name, x, y]) => {
    const e = world.create();
    world.add(e, Guard, { name: name as string, x: x as number, y: y as number, room: roomAt({ x: x as number, y: y as number }) });
    return e;
  });
  const site = (kind: string, x: number, y: number) => {
    const e = world.create();
    world.add(e, Site, { kind, x, y, room: roomAt({ x, y }) });
    return e;
  };
  site("exit", 100, 1000);
  site("objective", 1850, 1050);
  const fuse = site("fuse", 1000, 300);
  const locker = site("locker", 1050, 250);
  const player = world.create();
  world.add(player, Player, { x: 300, y: 300 });
  return { world, guards, player, fuse, locker };
}

function viewOf(world: World, unreachable: Set<string> = new Set()): DirectorWorld {
  const sites = (kind: string) =>
    world.query(Site as ComponentType<unknown>).filter((e) => world.get(e, Site)!.kind === kind).map((e) => ({ id: e, ...world.get(e, Site)! }));
  return {
    guards: () =>
      world.query(Guard as ComponentType<unknown>).map((e) => {
        const g = world.get(e, Guard)!;
        return { id: e, name: g.name, trait: "careful", room: g.room, x: g.x, y: g.y, state: g.state, seeing: g.seeing, down: g.down };
      }),
    rooms: () => ROOMS.map((r) => ({ ...r, containers: sites("locker").filter((s) => s.room === r.id).map((s) => s.id) })),
    roomAt,
    positionOf: (e) => {
      const g = world.get(e, Guard) ?? world.get(e, Site);
      return g ? { x: g.x, y: g.y } : undefined;
    },
    exits: () => sites("exit"),
    objectives: () => sites("objective"),
    powerOff: () => sites("fuse").filter((s) => s.off),
    reachable: (_g, p) => !unreachable.has(`${p.x},${p.y}`),
  };
}

// Stand-in for the npc order API: a sweep or check is done after 40 ticks per point, a restore after 60 ticks.
const port: NpcOrderPort = {
  assign(world, guard, task) {
    const g = world.get(guard, Guard)!;
    if (g.down || g.seeing) return false;
    g.task = JSON.stringify(task);
    g.progress = 0;
    return true;
  },
  release(world, guard) {
    world.get(guard, Guard)!.task = "";
  },
  status(world, guard): OrderStatus {
    const g = world.get(guard, Guard)!;
    if (g.down) return "down";
    if (g.seeing) return "interrupted";
    if (!g.task) return "idle";
    const t = JSON.parse(g.task) as OrderTask;
    const need = t.kind === "sweep" ? 40 * t.points.length : t.kind === "check" ? 40 * t.targets.length : t.kind === "restore" ? 60 : Infinity;
    return g.progress >= need ? "done" : "working";
  },
};

type Script = Array<[number, (s: Sim) => void]>;

function makeSim(opts: { backend?: DirectorBackend; mode?: "live" | "replay"; record?: RecordedDecision[]; script?: Script; timeoutTicks?: number; replay?: RecordedDecision[] }): Sim & { director: ReturnType<typeof createDirector> } {
  const w = makeWorld();
  const sched = new Scheduler(w.world);
  const unreachable = new Set<string>();
  const sim: Sim = { ...w, sched, unreachable, events: [] };
  const director = createDirector({
    view: (world) => viewOf(world, unreachable),
    orders: port,
    commands: sched.commands,
    backend: opts.backend,
    mode: opts.mode,
    record: opts.record,
    timeoutTicks: opts.timeoutTicks,
  });
  if (opts.replay) replayInto(sched.commands, opts.replay);
  const script = opts.script ?? [];
  sched.addSystem({
    id: "test.script",
    phase: "intent",
    run: ({ tick }) => {
      for (const [t, f] of script) if (t === tick) f(sim);
    },
  });
  sched.addSystem({
    id: "test.walk",
    phase: "move",
    run: ({ world }) => {
      for (const e of world.query(Guard as ComponentType<unknown>)) {
        const g = world.get(e, Guard)!;
        if (g.task && !g.seeing) g.progress++;
      }
    },
  });
  sched.addSystem(director.system);
  for (const t of ["director_decision", "director_skipped"]) sched.bus.on(t, (e) => void sim.events.push(e));
  return { ...sim, director };
}

const emit = (type: string, payload: Record<string, unknown>) => (s: Sim) => void s.sched.bus.emit(type, { ...payload, tick: s.world.tick });
const decisions = (s: Sim) => s.events.filter((e) => e.type === "director_decision").map((e) => e.payload as Record<string, unknown>);
const skips = (s: Sim) => s.events.filter((e) => e.type === "director_skipped").map((e) => e.payload as Record<string, unknown>);

const bodyAt = (s: Sim) => emit("body_found", { npc: s.guards[1], body: 99, x: 1000, y: 1000 })(s);

describe("triggers and brakes", () => {
  it("maps trigger events by data and ignores the rest", () => {
    const { world, fuse, guards } = makeWorld();
    const v = viewOf(world);
    const ev = (type: string, payload: unknown): GameEvent => ({ type, tick: 5, cause: "c0", hop: 0, payload });
    expect(matchTrigger(DEFAULT_TRIGGERS, ev("noise", { x: 1, y: 1 }), v)).toBeUndefined();
    const body = matchTrigger(DEFAULT_TRIGGERS, ev("body_found", { npc: guards[1], body: 99, x: 1000, y: 1000 }), v)!;
    expect(body).toMatchObject({ kind: "body_found", cause: "body_found:99", room: "Hall", finder: guards[1] });
    const p1 = matchTrigger(DEFAULT_TRIGGERS, ev("power_cut", { circuit: "a", box: fuse, actor: 0 }), v)!;
    expect(p1).toMatchObject({ kind: "power_out", room: "Store" });
    expect(p1.cause).toBe(`power_out:${fuse}@5`);
  });

  it("one call per cause, a shared cooldown, one in flight, queue with priority and a cap", () => {
    const s = freshBrakes();
    const cfg = DEFAULT_BRAKES;
    const hit = (kind: TriggerHit["kind"], cause: string, tick: number): TriggerHit => ({ kind, cause, tick, at: { x: 0, y: 0 }, room: "Hall", finder: 0, ref: 0, text: "" });
    expect(admit(s, cfg, DEFAULT_TRIGGERS, hit("body_found", "b1", 0), 0)).toEqual({ go: true });
    s.causes.push("b1");
    s.lastCall = 0;
    s.inflight = "r1";
    expect(admit(s, cfg, DEFAULT_TRIGGERS, hit("body_found", "b1", 1), 1)).toMatchObject({ go: false, queued: false });
    expect(admit(s, cfg, DEFAULT_TRIGGERS, hit("door_left_open", "d1", 2), 2)).toMatchObject({ go: false, queued: true, why: "another call is in flight" });
    s.inflight = "";
    expect(admit(s, cfg, DEFAULT_TRIGGERS, hit("power_out", "p1", 3), 3)).toMatchObject({ queued: true, why: expect.stringContaining("shared cooldown") });
    admit(s, cfg, DEFAULT_TRIGGERS, hit("guard_missing", "m1", 4), 4);
    const v = admit(s, cfg, DEFAULT_TRIGGERS, hit("body_found", "b2", 5), 5);
    expect(s.pending.map((p) => p.cause)).toEqual(["b2", "p1", "m1"]);
    expect(v).toMatchObject({ dropped: { hit: { cause: "d1" }, why: "queue full, lowest priority dropped" } });
  });

  it("in the sim: duplicates are skipped and logged, a queued trigger runs after the cooldown", () => {
    const sim = makeSim({
      backend: createMockBackend(),
      script: [
        [1, bodyAt],
        [5, bodyAt],
        [10, (s) => {
          s.world.get(s.fuse, Site)!.off = true;
          emit("power_cut", { circuit: "a", box: s.fuse, actor: 0 })(s);
        }],
      ],
    });
    sim.sched.run(400);
    expect(skips(sim)).toEqual([expect.objectContaining({ trigger: "body_found", why: "already called for this cause" })]);
    const d = decisions(sim);
    expect(d.map((x) => x.trigger)).toEqual(["body_found", "power_out"]);
    // body_found flushed at the end of tick 1 -> seen at 2, answered at 3; power_out queued until 2 + 300.
    expect(d.map((x) => x.tick)).toEqual([3, 303]);
    expect(d[1]!.kind).toBe("restore");
  });
});

describe("shortlist", () => {
  const hitOf = (world: World, sim: { guards: EntityId[] }, type: string, payload: Record<string, unknown>) =>
    matchTrigger(DEFAULT_TRIGGERS, { type, tick: 1, cause: "c", hop: 0, payload }, viewOf(world))!;

  it("3 to 4 options, hold always last, positional options first when guards are alert", () => {
    const w = makeWorld();
    const hit = hitOf(w.world, w, "body_found", { npc: w.guards[1], body: 99, x: 1000, y: 1000 });
    const calm = buildShortlist({ view: viewOf(w.world), hit, takenTags: new Set(), ordered: new Set() });
    expect(calm.length).toBeGreaterThanOrEqual(3);
    expect(calm.length).toBeLessThanOrEqual(4);
    expect(calm.at(-1)!.kind).toBe("hold");
    expect(calm.map((o) => o.id)).toEqual(calm.map((_, i) => `o${i + 1}`));
    for (const g of w.guards.slice(0, 2)) w.world.get(g, Guard)!.state = "alert";
    const alert = buildShortlist({ view: viewOf(w.world), hit, takenTags: new Set(), ordered: new Set() });
    expect(alert.map((o) => o.kind)).toEqual(["pair_sweep", "post_objective", "post_exit", "hold"]);
  });

  it("never depends on the player's position, even when an event carries it", () => {
    const lists: string[] = [];
    for (const [px, py] of [[300, 300], [1850, 1050], [1000, 1000]] as const) {
      const w = makeWorld();
      w.world.get(w.player, Player)!.x = px;
      w.world.get(w.player, Player)!.y = py;
      // A suspicion payload carrying the intruder's position: the hit must be placed at the observer instead.
      const hit = hitOf(w.world, w, "disguise_suspected", { observer: w.guards[2], target: w.player, x: px, y: py });
      expect(hit.at).toEqual({ x: 1000, y: 200 });
      lists.push(JSON.stringify(buildShortlist({ view: viewOf(w.world), hit, takenTags: new Set(), ordered: new Set() })));
    }
    expect(new Set(lists).size).toBe(1);
  });
});

describe("validator", () => {
  it("rejects impossible orders", () => {
    const w = makeWorld();
    w.world.get(w.fuse, Site)!.off = true;
    const unreachable = new Set<string>();
    const view = viewOf(w.world, unreachable);
    const hit = matchTrigger(DEFAULT_TRIGGERS, { type: "power_cut", tick: 1, cause: "c", hop: 0, payload: { box: w.fuse } }, view)!;
    const opts = buildShortlist({ view, hit, takenTags: new Set(), ordered: new Set() });
    const restore = opts.find((o) => o.kind === "restore")!;
    expect(validatePick(view, restore.id, opts, new Set()).why).toBe("");
    expect(validatePick(view, "o9", opts, new Set()).why).toMatch(/not in the shortlist/);
    expect(validatePick(view, restore.id, opts, new Set([restore.tag])).why).toMatch(/already covered/);
    unreachable.add("1000,300");
    expect(validatePick(view, restore.id, opts, new Set()).why).toMatch(/cannot reach/);
    unreachable.clear();
    w.world.get(restore.assignments[0]!.guard, Guard)!.down = true;
    expect(validatePick(view, restore.id, opts, new Set()).why).toMatch(/is down/);
    w.world.get(restore.assignments[0]!.guard, Guard)!.down = false;
    w.world.get(w.fuse, Site)!.off = false;
    expect(validatePick(view, restore.id, opts, new Set()).why).toMatch(/already back on/);
  });
});

describe("fallback", () => {
  const run = (backend: DirectorBackend, ticks = 200) => {
    const sim = makeSim({ backend, timeoutTicks: 100, script: [[1, bodyAt]] });
    sim.sched.run(ticks);
    return decisions(sim);
  };

  it("a backend that never answers times out into the rule default", () => {
    const d = run(createMockBackend("silent"));
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ backend: "fallback", tick: 102, kind: "pair_sweep", rejected: ["no answer within 100 ticks"] });
  });

  it("an async backend that never resolves times out the same way", () => {
    const d = run({ name: "remote", sync: false, decide: () => new Promise<Answer>(() => {}) });
    expect(d[0]).toMatchObject({ backend: "fallback", tick: 102 });
  });

  it("an error, or two rejected picks, fall back", () => {
    expect(run(createMockBackend("throw"))[0]).toMatchObject({ backend: "fallback", rejected: ["backend failed: mock: forced error"] });
    const twice = run(createMockBackend("invalid"))[0]!;
    expect(twice).toMatchObject({ backend: "fallback", tick: 4 });
    expect(twice.rejected).toEqual(["o9 is not in the shortlist", "second pick rejected: o9 is not in the shortlist"]);
  });

  it("a missing remote server becomes a failed command, not a hang", async () => {
    const remote = createRemoteBackend({ fetch: () => Promise.reject(new Error("connect ECONNREFUSED")) });
    const sim = makeSim({ backend: remote, script: [[1, bodyAt]] });
    sim.sched.run(5);
    await new Promise((r) => setTimeout(r, 0));
    sim.sched.run(5);
    expect(decisions(sim)[0]).toMatchObject({ backend: "fallback", tick: 5, rejected: ["backend failed: connect ECONNREFUSED"] });
  });

  it("the remote request is the shape director/server.mjs expects", () => {
    const w = makeWorld();
    const view = viewOf(w.world);
    const hit = matchTrigger(DEFAULT_TRIGGERS, { type: "body_found", tick: 40, cause: "c", hop: 0, payload: { npc: w.guards[1], body: 99, x: 1000, y: 1000 } }, view)!;
    const options = buildShortlist({ view, hit, takenTags: new Set(), ordered: new Set() });
    const s = serverSnapshot({ id: "r1", tick: 40, attempt: 1, hit, options, history: [], guards: view.guards() });
    expect(s).toMatchObject({ trigger: "body_found", event: "G2 found a body in the Hall", t: 2 });
    expect((s.options as unknown[]).length).toBe(options.length);
    expect(JSON.stringify(s)).not.toMatch(/player/);
  });
});

describe("orders", () => {
  it("post lasts 60 s, a sweep ends when covered, an interrupted order resumes", () => {
    const sim = makeSim({
      backend: createMockBackend("post_exit"),
      script: [
        [1, (s) => emit("disguise_suspected", { observer: s.guards[2], target: s.player })(s)],
        [50, (s) => void (s.world.get(s.guards[0]!, Guard)!.seeing = true)],
        [60, (s) => {
          const g = s.world.get(s.guards[0]!, Guard)!;
          g.seeing = false;
          // What npc does after a chase: drops the order and goes back to its own brain.
          g.task = "";
        }],
      ],
    });
    sim.sched.run(55);
    const order = () => sim.director.stateOf(sim.world).orders[0];
    expect(order()).toMatchObject({ kind: "post_exit", guard: sim.guards[0], suspended: true, until: 3 + 1200 });
    sim.sched.run(10);
    expect(order()).toMatchObject({ suspended: false });
    expect(sim.world.get(sim.guards[0]!, Guard)!.task).toContain('"post"');
    sim.sched.run(1203 - 65 + 1);
    expect(sim.director.stateOf(sim.world).orders).toHaveLength(0);
    expect(sim.world.get(sim.guards[0]!, Guard)!.task).toBe("");

    const sweep = makeSim({ backend: createMockBackend("pair_sweep"), script: [[1, bodyAt]] });
    sweep.sched.run(10);
    expect(sweep.director.stateOf(sweep.world).orders).toHaveLength(2);
    sweep.sched.run(80);
    expect(sweep.director.stateOf(sweep.world).orders).toHaveLength(0);
  });
});

describe("determinism", () => {
  const script: Script = [
    [1, bodyAt],
    [30, (s) => emit("power_cut", { circuit: "a", box: s.fuse, actor: 0 })(s)],
    [40, (s) => void (s.world.get(s.fuse, Site)!.off = true)],
    [400, (s) => emit("door_noticed", { npc: s.guards[0], door: s.locker })(s)],
    [700, (s) => emit("body_found", { npc: s.guards[3], body: 98, x: 1800, y: 1000 })(s)],
  ];

  it("sync backends: same seed gives the same hash", () => {
    const a = makeSim({ backend: rulesBackend, script });
    const b = makeSim({ backend: rulesBackend, script });
    a.sched.run(1000);
    b.sched.run(1000);
    expect(stateHash(a.world)).toBe(stateHash(b.world));
  });

  it("an async backend answering at arbitrary times replays exactly from the record, with no backend call", async () => {
    // Answers land whenever the host lets them; the live run is the one with the "network" in it.
    const pendingAnswers: Array<() => void> = [];
    const live: DirectorBackend = {
      name: "remote",
      sync: false,
      decide: (req) => new Promise<Answer>((res) => pendingAnswers.push(() => res({ pick: req.options[req.id === "r2" ? 0 : 1]!.id, radio: "r", reason: "net" }))),
    };
    const record: RecordedDecision[] = [];
    const a = makeSim({ backend: live, script, record });
    const delays = [17, 3, 41, 9];
    for (let t = 0; t < 1000; ) {
      const n = delays[t % delays.length]!;
      a.sched.run(n);
      t += n;
      while (pendingAnswers.length) pendingAnswers.shift()!();
      await new Promise((r) => setTimeout(r, 0));
    }
    expect(record.length).toBeGreaterThanOrEqual(3);
    const liveHash = stateHash(a.world);

    let calls = 0;
    const spy: DirectorBackend = { name: "spy", sync: true, decide: () => (calls++, undefined) };
    const b = makeSim({ backend: spy, mode: "replay", replay: record, script });
    b.sched.run(1000);
    expect(calls).toBe(0);
    expect(stateHash(b.world)).toBe(liveHash);
    expect(decisions(b)).toEqual(decisions(a));
  });
});

describe("events and manifest", () => {
  it("declarations build a catalog and the manifest is valid", () => {
    expect(EventCatalog.build([...DIRECTOR_EVENT_DECLS]).ok).toBe(true);
    expect(validateManifest(DIRECTOR_MANIFEST).ok).toBe(true);
    const cat = EventCatalog.build([...DIRECTOR_EVENT_DECLS]);
    if (!cat.ok) throw new Error("catalog");
    expect(cat.catalog.check("director_skipped", { trigger: "power_out", cause: "x", why: "y", tick: 1 })).toEqual([]);
  });
});

