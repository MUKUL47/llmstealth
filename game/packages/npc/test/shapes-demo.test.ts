import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { tileToUnits, type EntityId, type World } from "@llmstealth/core";
import { Mover, Role, Transform, occupancyOf } from "@llmstealth/gameplay-base";
// npc does not depend on schema; the test reads it from source like it reads headless.
import { parseMap, validateMap, type MapData } from "../../schema/src/index.ts";
import { loadDetection, loadProfile } from "../../headless/src/profile.ts";
import { startPlay } from "../../headless/src/play.ts";
import { PathFinder, type NpcRoute } from "../src/index.ts";
import { bind, character, makeSim } from "./kit.ts";

const raw = () => JSON.parse(readFileSync(new URL("../../../maps/shapes-demo.json", import.meta.url), "utf8"));
const map: MapData = parseMap(raw());
const U = 256;
const noDoors = { openDoors: false, keys: [] };

// A lone guard on the demo's occupancy grid walking a two-point route; returns the tiles it passed and whether it got
// within a quarter tile of the far waypoint.
function walk(from: { x: number; y: number }, to: { x: number; y: number }, ticks: number) {
  const sim = makeSim();
  const route: NpcRoute = { id: "r", mode: "pingpong", waypoints: [{ floor: 0, at: from }, { floor: 0, at: to }] };
  const g = character(sim.world, "guard", from.x + 0.5, from.y + 0.5, { route: "r" });
  bind(sim, map, [route]);
  const seen = new Set<string>();
  let reached = -1;
  for (let i = 0; i < ticks && reached < 0; i++) {
    sim.step();
    const t = sim.world.get(g, Transform)!;
    seen.add(`${Math.floor(t.x)},${Math.floor(t.y)}`);
    if ((t.x - to.x - 0.5) ** 2 + (t.y - to.y - 0.5) ** 2 < 1 / 16) reached = i;
  }
  return { seen, reached };
}

describe("maps/shapes-demo.json (angled walls)", () => {
  it("validates with no errors or warnings and spawns every entity", () => {
    const v = validateMap(raw());
    expect(v.ok ? v.warnings : v.errors).toEqual([]);
    const profile = loadProfile("play");
    if (!profile.ok) throw new Error(profile.errors.join("\n"));
    const r = startPlay(profile.plugins, raw(), { seed: 1 });
    expect(r.ok ? [] : r.errors).toEqual([]);
  });

  it("plans through the diagonal corridor and the rotunda's arc doorway, every step legal", () => {
    const sim = makeSim();
    bind(sim, map);
    const occ = occupancyOf(sim.world)!;
    const pf = new PathFinder(sim.world, occ);
    for (const [a, b] of [
      [{ x: 10, y: 8 }, { x: 22, y: 15 }],
      [{ x: 13, y: 9 }, { x: 13, y: 3 }],
    ] as const) {
      const p = pf.find(0, a, b, noDoors)!;
      expect(p, `${a.x},${a.y} -> ${b.x},${b.y}`).not.toBeNull();
      expect(p.at(-1)).toEqual(b);
      // Smoothed lines between kept tiles never touch an angled wall with the guard's disc.
      for (let i = 1; i < p.length; i++) {
        const [x0, y0, x1, y1] = [p[i - 1]!.x * U + 128, p[i - 1]!.y * U + 128, p[i]!.x * U + 128, p[i]!.y * U + 128];
        for (let k = 0; k <= 16; k++) expect(occ.discFits(0, x0 + ((x1 - x0) * k) / 16, y0 + ((y1 - y0) * k) / 16, 77)).toBe(true);
      }
    }
  });

  it("a guard walks the diagonal corridor and through the arc doorway to its goal without snagging", () => {
    const corridor = walk({ x: 10, y: 8 }, { x: 22, y: 15 }, 600);
    expect(corridor.reached).toBeGreaterThan(0);
    expect(corridor.seen.has("15,12") || corridor.seen.has("16,13")).toBe(true);
    const rotunda = walk({ x: 13, y: 9 }, { x: 13, y: 3 }, 400);
    expect(rotunda.reached).toBeGreaterThan(0);
    const back = walk({ x: 13, y: 3 }, { x: 4, y: 14 }, 900);
    expect(back.reached).toBeGreaterThan(0);
  });
});

// Same rule as bots/test/npc-stuck.test.ts: pushing for 3 s without getting a quarter tile from the last progress point.
const STUCK_TICKS = 60;
const PROGRESS = 64;

function stuckCount(world: World, ticks: number, step: () => void): number {
  const anchor = new Map<EntityId, { x: number; y: number; pushing: number }>();
  let stuck = 0;
  for (let i = 0; i < ticks; i++) {
    step();
    for (const e of world.query(Role, Mover, Transform)) {
      if (world.get(e, Role)!.kind === "player") continue;
      const t = world.get(e, Transform)!;
      const x = tileToUnits(t.x);
      const y = tileToUnits(t.y);
      const a = anchor.get(e);
      if (!a || (x - a.x) ** 2 + (y - a.y) ** 2 > PROGRESS * PROGRESS) {
        anchor.set(e, { x, y, pushing: 0 });
        continue;
      }
      if (world.get(e, Mover)!.moving && ++a.pushing === STUCK_TICKS) stuck++;
      if (a.pushing > STUCK_TICKS * 4) a.pushing = 0;
    }
  }
  return stuck;
}

describe("shapes-demo soak", () => {
  it("5 minutes headless, 2 seeds: no guard pushes without progress for 3 s, and both patrol", () => {
    const detection = loadDetection();
    const profile = loadProfile("play");
    if (!detection.ok || !profile.ok) throw new Error("profile");
    for (const seed of [1, 2]) {
      const r = startPlay(profile.plugins, raw(), { seed, detection: detection.config, difficulty: "normal" });
      if (!r.ok) throw new Error(r.errors.join("\n"));
      const s = r.session;
      const guards = ["guard-east", "guard-west"].map((n) => s.byName(n)!);
      const visited = guards.map(() => new Set<string>());
      const n = stuckCount(s.world, 6000, () => {
        s.sched.step();
        guards.forEach((g, i) => {
          const z = s.zoneOf(g);
          if (z) visited[i]!.add(z);
        });
      });
      expect(n, `seed ${seed}`).toBe(0);
      expect([...visited[0]!].sort()).toEqual(expect.arrayContaining(["archive", "briefing", "diagonal", "hall"]));
      expect([...visited[1]!].sort()).toEqual(expect.arrayContaining(["glass-office", "hall", "lobby", "rotunda"]));
    }
  }, 300_000);
});
