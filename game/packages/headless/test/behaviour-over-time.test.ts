import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Light, Transform } from "@llmstealth/gameplay-base";
import { loadDemoData } from "../src/profile.ts";
import { startDemo } from "../src/demo.ts";
import { loadLevel } from "../src/level-files.ts";
import { wireLevel } from "../src/level.ts";
import { runScript, type PlaySession } from "../src/play.ts";

// Behaviour over time (critic round 3 LI-20, owner Q5): the level tests checked a moment, so a guard who never left
// his tile (a bin on Kestle's step) and a breaker undone 0.2 s after the cut both passed. These play each level for a
// while and check what happens over that time.

interface Case { map: string; story: string; hide: string }
const CASES: Case[] = [
  { map: "harbour-4b", story: "harbour-4", hide: "cabinet-open-plan" },
  { map: "c1-l1", story: "c1-l1", hide: "cabinet-supply" },
  { map: "c1-l2", story: "c1-l2", hide: "cabinet-tech" },
];
const json = (rel: string) => JSON.parse(readFileSync(new URL(rel, import.meta.url), "utf8"));
const data = loadDemoData();
if (!data.ok) throw new Error(data.errors.join("\n"));

interface Wp { at: { x: number; y: number }; pause?: number }
interface RouteJson { id: string; waypoints: Wp[] }
interface Ent { id?: string; asset: string; at: { x: number; y: number }; overrides?: Record<string, unknown> }

function start(c: Case, seed = 1) {
  const raw = json(`../../../maps/${c.map}.json`);
  const lv = loadLevel(c.story, c.map);
  if (!lv.ok) throw new Error(lv.errors.join("\n"));
  const r = startDemo({ ...(data.ok ? data.data : (undefined as never)), mission: lv.level.mission }, raw, seed);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  const errs = wireLevel(r.demo.session, { ...lv.level, map: raw });
  if (errs.length) throw new Error(errs.join("\n"));
  return { s: r.demo.session, raw };
}

// The player waits in a cabinet out of every route, so the guards walk their routines undisturbed.
function hideAway(s: PlaySession, cabinet: string): void {
  const t = s.world.get(s.player, Transform)!;
  const ct = s.world.get(s.byName(cabinet)!, Transform)!;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    t.x = Math.floor(ct.x) + dx + 0.5;
    t.y = Math.floor(ct.y) + dy + 0.5;
    if (runScript(s, [{ use: cabinet }]).ok && s.world.has(s.player, s.world.componentType("hidden")!)) return;
  }
  throw new Error(`could not hide in ${cabinet}`);
}

const idle = (s: PlaySession, ticks: number) => {
  for (let i = 0; i < ticks; i++) {
    s.command("move", { ix: 0, iy: 0, mode: "crouch" });
    s.sched.step();
  }
};

// Ticks for one loop at a guard's walk (24 units a tick), with every pause at its jitter ceiling (+30%).
function loopTicks(r: RouteJson): number {
  let len = 0;
  r.waypoints.forEach((w, i) => {
    const n = r.waypoints[(i + 1) % r.waypoints.length]!;
    len += Math.abs(n.at.x - w.at.x) + Math.abs(n.at.y - w.at.y);
  });
  return Math.ceil((len * 256) / 24 + r.waypoints.reduce((a, w) => a + Math.ceil((w.pause ?? 0) * 1.3), 0));
}

describe("behaviour over time", () => {
  for (const c of CASES)
    it(`${c.map}: every route guard reaches each of his waypoints within 2 loops`, () => {
      const { s, raw } = start(c);
      const routes = (raw.routes ?? []) as RouteJson[];
      const guards = (raw.floors[0].entities as Ent[]).filter((e) => typeof e.overrides?.["routine.route"] === "string");
      expect(guards.length).toBeGreaterThan(0);
      hideAway(s, c.hide);
      const want = guards.map((g) => {
        const r = routes.find((x) => x.id === g.overrides!["routine.route"])!;
        return { id: g.id!, r, hit: r.waypoints.map(() => false), budget: 2 * loopTicks(r) + 40 };
      });
      const total = Math.max(...want.map((w) => w.budget));
      for (let i = 0; i < total; i++) {
        idle(s, 1);
        for (const w of want) {
          if (i > w.budget) continue;
          const t = s.world.get(s.byName(w.id)!, Transform)!;
          w.r.waypoints.forEach((p, k) => {
            if (Math.abs(t.x - (p.at.x + 0.5)) <= 0.75 && Math.abs(t.y - (p.at.y + 0.5)) <= 0.75) w.hit[k] = true;
          });
        }
      }
      for (const w of want) expect(w.r.waypoints.filter((_, k) => !w.hit[k]).map((p) => `${p.at.x},${p.at.y}`), `${w.id} never reached`).toEqual([]);
    }, 120_000);

  // Dead Hours' breaker (note-breaker): 30 s of dark that the fixer cannot cut short from across the floor.
  it("c1-l2: the UPS breaker keeps the server wing dark for 25 s or more; its fixer walks to the electrical box first", () => {
    const c = CASES[2]!;
    const { s } = start(c);
    const box = s.byName("breaker-ups")!;
    const bt = s.world.get(box, Transform)!;
    const t = s.world.get(s.player, Transform)!;
    t.x = Math.floor(bt.x) + 0.5;
    t.y = Math.floor(bt.y) + 1.4;
    const from = s.events.length;
    expect(runScript(s, [{ use: "breaker-ups", verb: "cut" }])).toMatchObject({ ok: true });
    const cut = s.events.slice(from).find((e) => e.type === "power_cut")!.tick;
    // The player leaves the room's sight at once: back into the hall's tape library corner is enough for this check.
    hideAway(s, "cabinet-tape");
    const lamp = s.world.get(s.byName("lamp-server-1")!, Light)!;
    let litAt = -1;
    const fixerPath: string[] = [];
    const pike = s.byName("guard-pike")!;
    const fuseBox = s.world.get(s.byName("fuse-box")!, Transform)!;
    let nearFuse = -1;
    let nearBreaker = -1;
    for (let i = 0; i < 700 && litAt < 0; i++) {
      idle(s, 1);
      if (lamp.on) litAt = s.world.tick;
      const pt = s.world.get(pike, Transform)!;
      if (nearFuse < 0 && Math.hypot(pt.x - fuseBox.x - 0.5, pt.y - fuseBox.y - 0.5) <= 2) nearFuse = s.world.tick;
      if (nearBreaker < 0 && Math.hypot(pt.x - bt.x - 0.5, pt.y - bt.y - 0.5) <= 2) nearBreaker = s.world.tick;
      fixerPath.push(`${pt.x.toFixed(0)},${pt.y.toFixed(0)}`);
    }
    expect(litAt - cut, "dark ticks").toBeGreaterThanOrEqual(500);
    const restore = s.events.slice(from).find((e) => e.type === "npc_use" && (e.payload as { target: number }).target === box);
    // A fix, if any, came from within reach of the box, after the electrical check.
    if (restore) expect(nearBreaker).toBeGreaterThan(0);
    expect(nearFuse, "Pike checks the electrical box").toBeGreaterThan(0);
    if (nearBreaker > 0) expect(nearFuse).toBeLessThan(nearBreaker);
  }, 120_000);

  // Dead Hours' fuse lure: Marrow walks to the box and works it (reset.ticks 500), so the hall is dark for that long.
  it("c1-l2: the fuse box lure keeps the server wing dark for 20 s or more", () => {
    const c = CASES[2]!;
    const { s } = start(c);
    const marrow = s.byName("guard-marrow")!;
    // Cut it during Marrow's pause by the log, inside the stimulus radius of the hall's middle (the clever route).
    idle(s, 1);
    for (let i = 0; i < 2000; i++) {
      const mt = s.world.get(marrow, Transform)!;
      if (Math.floor(mt.x) === 17 && Math.floor(mt.y) === 4) break;
      idle(s, 1);
    }
    const ft = s.world.get(s.byName("fuse-box")!, Transform)!;
    const t = s.world.get(s.player, Transform)!;
    t.x = Math.floor(ft.x) + 1.5;
    t.y = Math.floor(ft.y) + 0.5;
    const from = s.events.length;
    expect(runScript(s, [{ use: "fuse-box", verb: "cut" }])).toMatchObject({ ok: true });
    const cut = s.events.slice(from).find((e) => e.type === "power_cut")!.tick;
    hideAway(s, "cabinet-electrical");
    const lamp = s.world.get(s.byName("lamp-server-1")!, Light)!;
    let litAt = -1;
    for (let i = 0; i < 1500 && litAt < 0; i++) {
      idle(s, 1);
      if (lamp.on) litAt = s.world.tick;
    }
    expect(litAt < 0 ? Infinity : litAt - cut, "dark ticks").toBeGreaterThanOrEqual(400);
  }, 120_000);

  // The prologue's light lure: the corridor switch takes Kestle off post, and he props the side door on his way.
  it("harbour-4b: the open-plan lights lure takes Kestle off his post and leaves the side door propped open", () => {
    const c = CASES[0]!;
    const { s } = start(c);
    const sw = s.world.get(s.byName("switch-open-plan")!, Transform)!;
    const t = s.world.get(s.player, Transform)!;
    t.x = Math.floor(sw.x) + 0.5;
    t.y = Math.floor(sw.y) + 1.4;
    expect(runScript(s, [{ use: "switch-open-plan" }])).toMatchObject({ ok: true });
    hideAway(s, "cabinet-stair");
    const door = s.byName("door-manager-side")!;
    const solid = s.world.componentType("solid")!;
    let openAt = -1;
    for (let i = 0; i < 1200 && openAt < 0; i++) {
      idle(s, 1);
      if (!(s.world.get(door, solid) as { active: boolean }).active) openAt = s.world.tick;
    }
    expect(openAt).toBeGreaterThan(0);
  }, 120_000);

  it("harbour-4b: a glimpse does not pull Kestle off his post (3-tile leash)", () => {
    const c = CASES[0]!;
    const { s } = start(c);
    const k = s.byName("guard-post")!;
    // Stand in the lit aisle in his view for a moment, then back off into the lane's cabinet.
    const t = s.world.get(s.player, Transform)!;
    t.x = 9.5;
    t.y = 4.5;
    idle(s, 25);
    hideAway(s, "cabinet-open-plan");
    let far = 0;
    for (let i = 0; i < 600; i++) {
      idle(s, 1);
      const kt = s.world.get(k, Transform)!;
      const d = Math.min(Math.max(Math.abs(kt.x - 13.5), Math.abs(kt.y - 2.5)), Math.max(Math.abs(kt.x - 12.5), Math.abs(kt.y - 5.5)));
      far = Math.max(far, d);
    }
    expect(far).toBeLessThanOrEqual(3.6);
    const solid = s.world.componentType("solid")!;
    expect((s.world.get(s.byName("door-manager-side")!, solid) as { active: boolean }).active).toBe(true);
  }, 120_000);
});
