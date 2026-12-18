import { describe, expect, it } from "vitest";
import { Interactable, Light, Lockable, Routine, Solid, Transform } from "@llmstealth/gameplay-base";
import { Fuse } from "@llmstealth/world-rules";
import { Brain } from "@llmstealth/npc";
import type { GameEvent } from "@llmstealth/core";
import { loadDemoData } from "../src/profile.ts";
import { startDemo } from "../src/demo.ts";
import { runScript, type PlaySession, type PlayStep } from "../src/play.ts";
import { loadLevel } from "../src/level-files.ts";
import { wireLevel } from "../src/level.ts";
import { CheckpointTracker } from "../src/checkpoint.ts";
import { designOf, loadStatic, planSteps, rawMap, runRoute, storyOf, type Plan } from "./c1-helpers.ts";

// c1-l3 "Records Vault": the map, its facility clock (E1) and the scripted routes (golden, clever).
const ID = "c1-l3";
const st = loadStatic(ID);
const design = designOf(ID);
const story = storyOf(ID);
const start = st.entAt("player-start")!;
// Facility time to sim ticks: start 03:50, 400 ticks a facility minute.
const T = (hhmmss: string) => {
  const [h, m, s = 0] = hhmmss.split(":").map(Number);
  return ((h! * 3600 + m! * 60 + s - (3 * 3600 + 50 * 60)) * 400) / 60;
};

const data = loadDemoData();
if (!data.ok) throw new Error(data.errors.join("\n"));
const lv = loadLevel(ID);
if (!lv.ok) throw new Error(lv.errors.join("\n"));
const level = lv.level;

type Inject = { tick: number; type: string; payload: (s: PlaySession) => Record<string, unknown> };

function play(seed = 1, injects: Inject[] = []) {
  const r = startDemo({ ...(data.ok ? data.data : (undefined as never)), mission: level.mission, parTimeSeconds: level.parTimeSeconds }, rawMap(ID), seed);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  const errs = wireLevel(r.demo.session, { ...level, map: rawMap(ID) });
  if (errs.length) throw new Error(errs.join("\n"));
  if (injects.length > 0)
    r.demo.session.sched.addSystem({
      id: "test.inject",
      phase: "react",
      run: (ctx) => {
        for (const j of injects) if (j.tick === ctx.tick) ctx.bus.emit(j.type, { ...j.payload(r.demo.session), tick: ctx.tick });
      },
    });
  return r.demo;
}

// The player sits in the van's hide while the facility runs, so nobody reacts to her.
function parked(seed = 1, injects: Inject[] = []) {
  const demo = play(seed, injects);
  const res = runScript(demo.session, [{ use: "van" }]);
  if (!res.ok) throw new Error(JSON.stringify(res));
  return demo;
}

const runTo = (s: PlaySession, tick: number) => {
  while (s.world.tick < tick) {
    s.command("move", { ix: 0, iy: 0, mode: "crouch" });
    s.sched.step();
  }
};
const steps = (s: PlaySession, id: string) => s.events.filter((e) => e.type === "clock_step" && (e.payload as { step: string }).step === id) as Array<GameEvent<{ step: string; skipped?: boolean }>>;
const routeOf = (s: PlaySession, n: string) => s.world.get(s.byName(n)!, Routine)!.route;
const tileOf = (s: PlaySession, n: string) => {
  const t = s.world.get(s.byName(n)!, Transform)!;
  return [Math.floor(t.x), Math.floor(t.y)];
};

export function routeSteps(id: string): PlayStep[] {
  const r = design.routes.find((x) => x.id === id) as unknown as { plan: Plan[] };
  return planSteps(st, start, r.plan);
}

export function playRoute(id: string, seed = 1) {
  const demo = play(seed);
  const res = runRoute(demo.session, routeSteps(id), (s2, st2) => runScript(s2, st2 as PlayStep[]), { Transform } as never);
  return { demo, res, result: demo.mission.result() };
}

describe("maps/c1-l3.json (Records Vault)", () => {
  it("validates with no errors or warnings and spawns every entity", () => {
    const v = st.validate();
    expect(v.ok ? v.warnings : v.errors).toEqual([]);
    expect(st.s.entities).toHaveLength(st.ents.length);
  });

  it("has the story's cast (three guards and the driver), one spawn and the two exits", () => {
    expect(st.ents.filter((e) => e.asset === "guard.basic").map((e) => e.id).sort()).toEqual(["guard-lowell", "guard-sable", "guard-teague"]);
    expect(st.ents.filter((e) => e.asset === "civilian.basic").map((e) => e.id)).toEqual(["civ-driver"]);
    expect(st.ents.filter((e) => e.asset === "player.spawn")).toHaveLength(1);
    expect(design.exits).toEqual(["exit-van", "exit-gate"]);
    expect(st.ents.find((e) => e.id === "exit-van")!.asset).toBe("van.doors");
    for (const id of ["ledger", "memo", "note-vending", "note-breaker", "time-lock", "roll-call", "haskett-locker", "console-vault", "breaker-stacks", "vending-2", "door-vault", "door-ramp-shutter", "exit-van", "exit-gate", "gate-yard", "van"])
      expect(st.entAt(id), id).toBeDefined();
  });

  it("wires the mission to the story ids; the escape takes the van or the gate", () => {
    const ids = (design.mission.objectives as Array<{ id: string }>).map((o) => o.id).sort();
    expect(ids).toEqual(Object.keys({ ...story.objectivesText, ...story.optionalText }).sort());
    const esc = (design.mission.objectives as Array<{ id: string; params: { targets?: string[] } }>).find((o) => o.id === "escape")!;
    expect(esc.params.targets).toEqual(["exit-van", "exit-gate"]);
  });

  it("every free tile is reachable from the van once the vault is open, and the vault is shut before", () => {
    const { d } = st.dist(start, [""]);
    const missed: string[] = [];
    for (let y = 0; y < st.H; y++) for (let x = 0; x < st.W; x++) if (st.free(x, y) && !d.has(st.key(x, y))) missed.push(st.key(x, y));
    expect(missed).toEqual([]);
    expect(st.pathLen(start, "ledger")).toBe(Infinity);
    expect(st.pathLen(start, "ledger", [""])).toBeLessThan(Infinity);
  });

  it("lists a purpose for every object", () => {
    const missing = st.ents.filter((e) => !(e.id && design.purposeById[e.id]) && !design.purposeByAsset[e.asset]).map((e) => `${e.asset}@${e.at.x},${e.at.y}`);
    expect(missing).toEqual([]);
  });

  it("tags the passage as the safe room, and the sidecar turns its checkpoint on", () => {
    const zones = (rawMap(ID).floors[0].zones as Array<{ id: string; safeRoom?: boolean }>).filter((z) => z.safeRoom).map((z) => z.id);
    expect(zones).toEqual(["passage"]);
    expect(new CheckpointTracker(rawMap(ID), level.parTimeSeconds, level.checkpoints).enabled).toBe(true);
  });
});

describe("c1-l3 facility clock", () => {
  it("fires each step on its facility time: roll calls every 3 minutes, shift 03:55, vault 04:00, cab 04:05, van 04:10", () => {
    const s = parked().session;
    const vault = s.byName("door-vault")!;
    runTo(s, T("04:00") - 1);
    expect(s.world.get(vault, Lockable)!.locked).toBe(true);
    expect(s.world.get(s.byName("lamp-vault-1")!, Light)!.on).toBe(false);
    runTo(s, T("04:10") + 2);
    const at = (id: string) => steps(s, id).map((e) => e.tick);
    expect(at("roll")).toEqual([900, 2100, 3300, 4500, 5700, 6900]);
    expect(at("shift")).toEqual([T("03:55")]);
    expect(at("lock")).toEqual([T("04:00")]);
    expect(at("lowell-desk")).toEqual([T("04:00:15")]);
    expect(at("cab")).toEqual([T("04:05")]);
    expect(at("van")).toEqual([T("04:10")]);
    expect(s.world.get(vault, Lockable)!.locked).toBe(false);
    expect(s.world.get(vault, Solid)!.active).toBe(false);
    expect(s.world.get(s.byName("lamp-vault-1")!, Light)!.on).toBe(true);
    expect(s.world.get(s.byName("exit-van")!, Interactable)!.enabled).toBe(false);
    expect(s.world.get(s.byName("exit-gate")!, Interactable)!.enabled).toBe(true);
    expect(s.byName("civ-driver")).toBeUndefined();
    expect(s.events.some((e) => e.type === "clock_warn" && (e.payload as { step: string }).step === "van" && e.tick === T("04:09:30"))).toBe(true);
  }, 120_000);

  it("swaps route sets on the clock and Sable watches, then signs in, the opening vault", () => {
    const s = parked().session;
    runTo(s, T("03:55") - 1);
    expect([routeOf(s, "guard-teague"), routeOf(s, "guard-lowell")]).toEqual(["r-teague-early", "r-lowell-desk"]);
    runTo(s, T("03:55") + 1);
    expect([routeOf(s, "guard-teague"), routeOf(s, "guard-lowell")]).toEqual(["r-teague-late", "r-lowell-ante"]);
    runTo(s, T("04:00") - 5);
    expect(tileOf(s, "guard-sable")).toEqual([28, 5]);
    runTo(s, T("04:00:30"));
    expect(tileOf(s, "guard-sable")).toEqual([32, 5]);
    expect(routeOf(s, "guard-lowell")).toBe("r-lowell-desk");
    runTo(s, T("04:01:30"));
    expect(tileOf(s, "guard-sable")[0]).toBeLessThan(30);
    runTo(s, T("04:05") + 1);
    expect(routeOf(s, "civ-driver")).toBe("r-driver-cab");
  }, 120_000);

  it("every guard reaches every waypoint of each of his route sets within 2 loops", () => {
    const s = parked().session;
    const routes = rawMap(ID).routes as Array<{ id: string; waypoints: Array<{ at: { x: number; y: number } }> }>;
    const watch = (from: number, to: number, who: Record<string, string>) => {
      const want = Object.entries(who).map(([g, r]) => ({ g, route: routes.find((x) => x.id === r)!, hit: new Set<number>() }));
      runTo(s, from);
      while (s.world.tick < to) {
        runTo(s, s.world.tick + 1);
        for (const w of want) {
          const t = s.world.get(s.byName(w.g)!, Transform)!;
          w.route.waypoints.forEach((p, k) => {
            if (Math.abs(t.x - (p.at.x + 0.5)) <= 0.75 && Math.abs(t.y - (p.at.y + 0.5)) <= 0.75) w.hit.add(k);
          });
        }
      }
      for (const w of want) expect(w.route.waypoints.filter((_, k) => !w.hit.has(k)).map((p) => `${p.at.x},${p.at.y}`), `${w.g} on ${w.route.id}`).toEqual([]);
    };
    watch(0, T("03:55") - 1, { "guard-sable": "r-sable", "guard-teague": "r-teague-early", "guard-lowell": "r-lowell-desk", "civ-driver": "r-driver" });
    watch(T("03:55"), T("03:59:25"), { "guard-sable": "r-sable", "guard-teague": "r-teague-late", "guard-lowell": "r-lowell-ante" });
    watch(T("04:00:15"), T("04:05") - 1, { "guard-sable": "r-sable", "guard-lowell": "r-lowell-desk" });
    watch(T("04:05"), T("04:09"), { "civ-driver": "r-driver-cab" });
  }, 180_000);

  it("Teague fixes the stacks breaker on either shift", () => {
    const fixer = (tick: number) => {
      const demo = parked(1, [{ tick, type: "interact", payload: (s) => ({ actor: s.player, target: s.byName("breaker-stacks")!, verb: "cut" }) }]);
      const s = demo.session;
      runTo(s, tick + 1);
      return s.world.get(s.byName("breaker-stacks")!, Fuse)!.fixer === s.byName("guard-lowell") ? "lowell" : "teague";
    };
    expect(fixer(1000)).toBe("teague");
    expect(fixer(2400)).toBe("teague");
    // And he walks to it: cut by the player's own hand before the shift change (the passage is still locked, so she
    // backs off into the dark north-west corner).
    const s = play(1).session;
    const res = runScript(s, planSteps(st, start, [{ tile: [6, 19], mode: "crouch" }, { tile: [1, 8], mode: "crouch" }, { tile: [12, 8], mode: "crouch" }, { tile: [12, 3], mode: "crouch" }, { to: "breaker-stacks", verb: "cut", mode: "crouch" }, { tile: [1, 0], mode: "crouch" }]));
    expect(res).toMatchObject({ ok: true });
    expect(s.world.get(s.byName("lamp-ante")!, Light)!.on).toBe(false);
    let near = false;
    for (let i = 0; i < 400 && !near; i++) {
      runTo(s, s.world.tick + 1);
      const [x, y] = tileOf(s, "guard-teague");
      near = Math.abs(x! - 12) + Math.abs(y! - 0) <= 2;
    }
    expect(near).toBe(true);
    expect(tileOf(s, "guard-lowell")).toEqual([16, 10]);
  }, 120_000);

  it("Lowell will not sit in a dark anteroom: he walks back to the lit desk and returns with the lights", () => {
    const cut = T("03:56");
    const demo = parked(1, [{ tick: cut, type: "interact", payload: (s) => ({ actor: s.player, target: s.byName("breaker-stacks")!, verb: "cut" }) }]);
    const s = demo.session;
    runTo(s, cut - 1);
    expect(routeOf(s, "guard-lowell")).toBe("r-lowell-ante");
    // 400 ticks: at 0.94 m/s (speed set B) the 9-tile walk back takes him about 10 s.
    runTo(s, cut + 400);
    expect(routeOf(s, "guard-lowell")).toBe("r-lowell-desk");
    expect(tileOf(s, "guard-lowell")[0]).toBeLessThan(20);
    // Teague fixes it (the late fixer), and Lowell goes back to his chair.
    let back = false;
    for (let i = 0; i < 1600 && !back; i += 20) {
      runTo(s, s.world.tick + 20);
      back = s.world.get(s.byName("lamp-ante")!, Light)!.on && routeOf(s, "guard-lowell") === "r-lowell-ante";
    }
    expect(back).toBe(true);
  }, 120_000);

  it("a missed roll call locks the staff stair 30 facility seconds later and posts Lowell at the vault; a missing Sable raises the tier", () => {
    const at = 2500;
    const demo = parked(1, [{ tick: at, type: "guard_missing", payload: (s) => ({ npc: s.byName("guard-teague")!, missing: s.byName("guard-sable")!, x: 0, y: 0 }) }]);
    const s = demo.session;
    const stair = s.byName("door-stair")!;
    runTo(s, at + 199);
    expect(s.world.get(stair, Lockable)!.locked).toBe(false);
    runTo(s, at + 202);
    expect(steps(s, "stair").map((e) => e.tick)).toEqual([at + 200]);
    expect(s.world.get(stair, Lockable)!.locked).toBe(true);
    expect(s.world.get(stair, Solid)!.active).toBe(true);
    expect(routeOf(s, "guard-lowell")).toBe("r-lowell-alert");
    expect(steps(s, "sable-missing")).toHaveLength(1);
    expect(demo.mission.result().stats.alarms).toBe(1);
  }, 60_000);

  it("a body found first locks the stair too (no roll call needed)", () => {
    const at = 2500;
    const demo = parked(1, [{ tick: at, type: "body_found", payload: (s) => ({ npc: s.byName("guard-lowell")!, body: s.byName("guard-teague")!, x: 0, y: 0 }) }]);
    const s = demo.session;
    runTo(s, at + 202);
    expect(steps(s, "stair-body").map((e) => e.tick)).toEqual([at + 200]);
    expect(s.world.get(s.byName("door-stair")!, Lockable)!.locked).toBe(true);
  }, 60_000);

  it("the passage door opens at the shift change; Teague checks the nook then, and the passage cabinet before 04:00", () => {
    const s = parked().session;
    const door = s.byName("door-passage")!;
    runTo(s, T("03:55") - 1);
    expect(s.world.get(door, Lockable)!.locked).toBe(true);
    runTo(s, T("03:55") + 1);
    expect(s.world.get(door, Lockable)!.locked).toBe(false);
    const near = (until: number, x: number, y: number) => {
      let hit = false;
      while (s.world.tick < until && !hit) {
        runTo(s, s.world.tick + 5);
        const [tx, ty] = tileOf(s, "guard-teague");
        hit = Math.abs(tx! - x) + Math.abs(ty! - y) <= 1;
      }
      return hit;
    };
    const nook = st.entAt("cabinet-nook")!;
    const cab = st.entAt("cabinet-passage")!;
    expect(near(T("03:56"), nook.x, nook.y)).toBe(true);
    runTo(s, T("03:58:30"));
    expect(near(T("03:59:50"), cab.x, cab.y)).toBe(true);
  }, 120_000);

  it("the override console unlocks the vault early; the next roll call reads it: alert, the ghost star gone, Sable hurries to the vault", () => {
    const demo = parked(1, [{ tick: 1500, type: "interact", payload: (s) => ({ actor: s.player, target: s.byName("console-vault")!, verb: "use" }) }]);
    const s = demo.session;
    runTo(s, 1510);
    expect(s.world.get(s.byName("door-vault")!, Lockable)!.locked).toBe(false);
    expect(steps(s, "sheet")).toHaveLength(0);
    runTo(s, 2102);
    expect(steps(s, "sheet").map((e) => e.tick)).toEqual([2100]);
    expect(demo.mission.result().stats.alarms).toBe(1);
    // A sheet alert costs the star but not the stair: that lock is for runs that were spotted.
    runTo(s, 2100 + 220);
    expect(s.world.get(s.byName("door-stair")!, Lockable)!.locked).toBe(false);
    runTo(s, T("04:00") + 1);
    expect(s.world.get(s.byName("console-vault")!, Interactable)!.enabled).toBe(false);
  }, 60_000);

  it("without the override the sheet never fires", () => {
    const s = parked().session;
    runTo(s, T("04:02"));
    expect(steps(s, "sheet")).toHaveLength(0);
  }, 60_000);
});

describe("c1-l3 routes", () => {
  for (const r of design.routes.filter((x) => (x as unknown as { plan?: unknown }).plan))
    it(`${r.id} (${r.kind}) wins on seed 1`, () => {
      const { res, result, demo } = playRoute(r.id);
      if (!res.ok || result.phase !== "won") {
        const s = demo.session;
        const at = (n: string) => tileOf(s, n).join(",");
        throw new Error(`${JSON.stringify(res)} phase ${result.phase} tick ${s.world.tick} player@${(() => { const t = s.world.get(s.player, Transform)!; return `${t.x.toFixed(1)},${t.y.toFixed(1)}`; })()} ${["guard-sable", "guard-teague", "guard-lowell"].map((g) => `${g}@${s.byName(g) ? at(g) : "-"}:${s.byName(g) ? s.world.get(s.byName(g)!, Brain)?.state : ""}`).join(" ")}`);
      }
      expect(result.phase).toBe("won");
    }, 120_000);

  it("the golden and clever routes are ghosts (no spot, no alarm, no takedown); the clever one cuts the breaker", () => {
    for (const id of ["route-golden", "route-clever"]) {
      const { result, demo } = playRoute(id);
      expect(result.stats, id).toMatchObject({ spots: 0, bodiesFound: 0, kills: 0, alarms: 0 });
      expect(result.extras.takedownsNonLethal, id).toBe(0);
      expect(result.starsEarned, id).toBe(3);
      if (id === "route-clever") expect(demo.session.events.some((e) => e.type === "interact" && (e.payload as { verb?: string }).verb === "cut")).toBe(true);
    }
  }, 240_000);
});
