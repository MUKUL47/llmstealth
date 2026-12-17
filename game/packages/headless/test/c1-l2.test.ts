import { describe, expect, it } from "vitest";
import { Interactable, Light, Role, Transform } from "@llmstealth/gameplay-base";
import { Fuse } from "@llmstealth/world-rules";
import { loadDemoData } from "../src/profile.ts";
import { startDemo } from "../src/demo.ts";
import { runScript, type PlayStep } from "../src/play.ts";
import { Brain } from "@llmstealth/npc";
import { loadLevel } from "../src/level-files.ts";
import { wireLevel } from "../src/level.ts";
import { designOf, loadStatic, missionOf, planSteps, rawMap, runRoute, storyOf, type Plan } from "./c1-helpers.ts";

const ID = "c1-l2";
const st = loadStatic(ID);
const design = designOf(ID);
const story = storyOf(ID);
const start = st.entAt("player-start")!;

function play(seed = 1) {
  const data = loadDemoData();
  if (!data.ok) throw new Error(data.errors.join("\n"));
  const r = startDemo({ ...data.data, mission: missionOf(ID) }, rawMap(ID), seed);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  const lv = loadLevel(ID);
  if (!lv.ok) throw new Error(lv.errors.join("\n"));
  const errs = wireLevel(r.demo.session, lv.level);
  if (errs.length) throw new Error(errs.join("\n"));
  return r.demo;
}

// The fuse route from the sidecar: wait at the box for Marrow's pause by the log (the cut only draws a guard within
// the stimulus' sound radius of the hall's middle), cut, then in by the west door while he walks the long way round.
const WALKTHROUGH = (design.routes.find((r) => r.id === "route-clever") as unknown as { plan: Plan[] }).plan;

describe("maps/c1-l2.json (Dead Hours)", () => {
  it("validates with no errors or warnings and spawns every entity", () => {
    const v = st.validate();
    expect(v.ok ? v.warnings : v.errors).toEqual([]);
    expect(st.s.entities).toHaveLength(st.ents.length);
  });

  it("has the story's two guards on routes, one spawn and two exits", () => {
    const guards = st.ents.filter((e) => e.asset === "guard.basic");
    expect(guards.map((g) => g.id).sort()).toEqual(["guard-marrow", "guard-pike"]);
    for (const g of guards) expect(st.map.routes!.some((r) => r.id === g.overrides?.["routine.route"]), g.id).toBe(true);
    expect(st.ents.filter((e) => e.asset === "stairs.basic").map((e) => e.id).sort()).toEqual([...design.exits].sort());
  });

  it("wires the mission to the story ids", () => {
    const m = missionOf(ID) as { objectives: Array<{ id: string }> };
    expect(m.objectives.map((o) => o.id).sort()).toEqual(Object.keys(story.objectivesText).sort());
  });

  it("every free tile is reachable from the start, and the log and both exits too", () => {
    const { d } = st.dist(start);
    const missed: string[] = [];
    for (let y = 0; y < st.H; y++) for (let x = 0; x < st.W; x++) if (st.free(x, y) && !d.has(st.key(x, y))) missed.push(st.key(x, y));
    expect(missed).toEqual([]);
    for (const id of [design.objective.entity, ...design.exits]) expect(st.pathLen(start, id), id).toBeLessThan(Infinity);
  });

  it("walks quiet, clever and loud routes through 2+ hall entries and 2+ escapes to different exits", () => {
    const toObj = design.routes.filter((r) => r.to === "objective");
    expect(new Set(toObj.map((r) => r.kind))).toEqual(new Set(["quiet", "clever", "loud"]));
    expect(new Set(toObj.map((r) => r.entry)).size).toBeGreaterThanOrEqual(2);
    for (const r of design.routes) {
      let total = 0;
      for (let i = 1; i < r.waypoints.length; i++) total += st.dist(r.waypoints[i - 1]!).d.get(st.key(r.waypoints[i]!.x, r.waypoints[i]!.y)) ?? Infinity;
      expect(total, r.id).toBeLessThan(Infinity);
    }
    expect(new Set(design.routes.filter((r) => r.kind === "escape").map((r) => r.to)).size).toBeGreaterThanOrEqual(2);
  });

  it("gives each guard 1-3 lures 4-8 path tiles from a route pause, each with a cabinet within 8 (D-1, D-3, C-3)", () => {
    const lures = design.lures as Array<{ source: string; for: string; hide: string }>;
    for (const g of st.ents.filter((e) => e.asset === "guard.basic")) {
      const route = st.map.routes!.find((r) => r.id === g.overrides?.["routine.route"])!;
      const anchors = route.waypoints.filter((p) => (p.pause ?? 0) > 0).map((p) => p.at);
      const mine = lures.filter((l) => l.for === g.id);
      expect(mine.length >= 1 && mine.length <= 3, g.id).toBe(true);
      for (const l of mine) {
        const n = Math.min(...anchors.map((a) => st.pathLen(a, l.source)));
        expect(n >= 4 && n <= 8, `${l.source} is ${n} from ${g.id}`).toBe(true);
        const h = Math.min(...st.useTiles(l.source).map((t) => st.pathLen(t, l.hide)));
        expect(h, `${l.hide} from ${l.source}`).toBeLessThanOrEqual(8);
      }
    }
  });

  it("lists a purpose for every object and has a non-rectangular room", () => {
    const missing = st.ents.filter((e) => !(e.id && design.purposeById[e.id]) && !design.purposeByAsset[e.asset]).map((e) => `${e.asset}@${e.at.x},${e.at.y}`);
    expect(missing).toEqual([]);
    expect(st.floor.zones!.find((z) => z.id === "server")!.rects.length).toBeGreaterThan(1);
  });

  it("leaves the landing stair open until the log is taken; the escape is the service stair (night lock, owner Q3)", () => {
    const s = play().session;
    expect(s.world.get(s.byName("exit-main")!, Interactable)!.enabled).toBe(true);
    const esc = (design.mission.objectives as Array<{ id: string; params: { target?: string } }>).find((o) => o.id === "escape")!;
    expect(esc.params.target).toBe("exit-service");
  });

  it("taking the log posts Marrow by row A for the sidecar's seconds if he is on his round (onObjective guard_post), then frees him", () => {
    const hook = (design.onObjective as Array<{ guard?: string; seconds?: number }>).find((h) => h.guard === "guard-marrow")!;
    const s = play().session;
    const marrow = s.byName("guard-marrow")!;
    s.sched.run(5);
    s.sched.bus.emit("objective_done", { id: "take-log", type: "steal", optional: false, tick: s.world.tick });
    s.sched.run(2);
    expect(s.world.get(marrow, Brain)!.order).toBe("post");
    s.sched.run(hook.seconds! * 20 + 5);
    expect(s.world.get(marrow, Brain)!.order).toBe("");
  });

  it("cutting the fuse darkens the server wing and leaves the rest lit", () => {
    const demo = play();
    const s = demo.session;
    const res = runScript(s, planSteps(st, start, [{ to: "fuse-box", verb: "cut" }]));
    expect(res).toMatchObject({ ok: true });
    expect(s.events.some((e) => e.type === "power_cut")).toBe(true);
    for (const id of ["lamp-server-1", "lamp-server-2", "lamp-server-3", "lamp-server-4", "lamp-server-5", "lamp-ops"]) expect(s.world.get(s.byName(id)!, Light)!.on, id).toBe(false);
    expect(s.world.get(s.byName("lamp-landing")!, Light)!.on).toBe(true);
  });

  it("the UPS breaker (note-breaker) darkens the UPS room and the server wing, sends the fixer to electrical first, and resets itself after 30 s", () => {
    const demo = play();
    const s = demo.session;
    const box = s.byName("breaker-ups")!;
    expect(s.world.get(box, Fuse)).toMatchObject({ circuit: "ups", also: "server-wing", autoRestoreTicks: 600, checkFirst: s.byName("fuse-box") });
    const res = runScript(s, planSteps(st, start, [{ to: "breaker-ups", verb: "cut" }]));
    expect(res).toMatchObject({ ok: true });
    const lit = (id: string) => s.world.get(s.byName(id)!, Light)!.on;
    for (const id of ["lamp-server-1", "lamp-server-5", "lamp-ops", "lamp-ups"]) expect(lit(id), id).toBe(false);
    expect(lit("lamp-landing")).toBe(true);
    const cut = [...s.events].reverse().find((e) => e.type === "power_cut")!.tick;
    s.sched.run(cut + 600 + 2 - s.world.tick);
    expect(lit("lamp-server-1")).toBe(true);
  });

  it("a scripted run cuts the fuse, slips in while Marrow walks to the box, takes the log and leaves by the service stair unseen", () => {
    const demo = play();
    const s = demo.session;
    const steps = planSteps(st, start, WALKTHROUGH) as PlayStep[];
    // The route waits on guards (watch steps), which only runRoute plays.
    const res = runRoute(s, steps, (s2, st2) => runScript(s2, st2 as PlayStep[]), { Transform } as never);
    if (!res.ok) {
      const at = (e: number) => { const t = s.world.get(e, Transform)!; return `${t.x.toFixed(1)},${t.y.toFixed(1)}`; };
      const guards = s.world.query(Role).filter((e) => s.world.get(e, Role)!.kind === "guard").map((e) => `${s.nameOf(e)}@${at(e)}`);
      throw new Error(`${JSON.stringify(res)} step ${JSON.stringify(steps[(res as unknown as { step: number }).step])} player@${at(s.player)} ${guards.join(" ")}`);
    }
    const out = demo.mission.result();
    expect(out.phase).toBe("won");
    // The onObjective hook locked the landing behind the log.
    expect(s.world.get(s.byName("exit-main")!, Interactable)!.enabled).toBe(false);
    expect(out.stats.spots).toBe(0);
    const marrow = s.byName("guard-marrow");
    expect(s.events.some((e) => e.type === "state" && (e.payload as { npc: number; to: string }).npc === marrow && (e.payload as { to: string }).to === "investigate")).toBe(true);
  });
});
