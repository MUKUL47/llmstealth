import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadDemoData } from "../src/profile.ts";
import { startDemo } from "../src/demo.ts";
import { loadLevel } from "../src/level-files.ts";
import { wireLevel } from "../src/level.ts";
import { runScript, type PlayStep } from "../src/play.ts";
import { Transform } from "@llmstealth/gameplay-base";
import { loadStatic, planSteps, runRoute, slackVariants, type Plan, type RouteStep } from "./c1-helpers.ts";

// Level guardrail (method step 5, critic round 2 L13): every level keeps at least 2 scripted winning routes with
// different entries, and each must survive a human timing error. A route is played on seeds 1-20 at base, with every
// wait shifted by -10 and +10 ticks (0.5 s), every watch (a wait on a guard seen through a vantage) taken about 0.5 s
// early and 10 ticks late, and with a 10-tick stand before the first move; each variant must win at least 17 of 20.
// The exhaustive route solver comes later (owner Q6).
//
// Routes live in the level's design sidecar (tools/maps/<id>.design.json, `routes`): `script` is raw play steps,
// `plan` is the c1-helpers planner shape (tile paths from the map). Routes with neither are paper routes, not tested.

const SEEDS = 20;
const NEED = 17;

interface Route { id: string; entry?: string; script?: RouteStep[]; plan?: Plan[] }
export interface LevelCase { id: string; mapId: string; story: string }

const json = (rel: string) => JSON.parse(readFileSync(new URL(rel, import.meta.url), "utf8"));
const data = loadDemoData();
if (!data.ok) throw new Error(data.errors.join("\n"));

function routesOf(c: LevelCase): Array<{ id: string; entry: string; steps: RouteStep[] }> {
  const design = json(`../../../tools/maps/${c.id}.design.json`) as { routes?: Route[] };
  const out: Array<{ id: string; entry: string; steps: RouteStep[] }> = [];
  let st: ReturnType<typeof loadStatic> | undefined;
  for (const r of design.routes ?? []) {
    if (r.script) out.push({ id: r.id, entry: r.entry ?? r.id, steps: r.script });
    else if (r.plan) {
      st ??= loadStatic(c.mapId);
      out.push({ id: r.id, entry: r.entry ?? r.id, steps: planSteps(st, st.entAt("player-start")!, r.plan) });
    }
  }
  return out;
}

function playOnce(c: LevelCase, steps: RouteStep[], seed: number): boolean {
  const lv = loadLevel(c.story, c.mapId);
  if (!lv.ok) throw new Error(lv.errors.join("\n"));
  const map = json(`../../../maps/${c.mapId}.json`);
  const r = startDemo({ ...(data.ok ? data.data : (undefined as never)), mission: lv.level.mission, parTimeSeconds: lv.level.parTimeSeconds }, map, seed);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  const errs = wireLevel(r.demo.session, { ...lv.level, map });
  if (errs.length) throw new Error(errs.join("\n"));
  const res = runRoute(r.demo.session, steps, (s, st) => runScript(s, st as PlayStep[]), { Transform } as never);
  return res.ok && r.demo.mission.result().phase === "won";
}

// One test file per level (route-slack-<id>.test.ts) so vitest plays the levels in parallel.
export function slackSuite(c: LevelCase): void {
  describe(`route slack ${c.id}: 2+ scripted routes, each wins 17/20 seeds under ±0.5 s`, () => {
    const routes = routesOf(c);
    it("has at least 2 scripted routes with different entries", () => {
      expect(routes.length).toBeGreaterThanOrEqual(2);
      expect(new Set(routes.map((r) => r.entry)).size).toBeGreaterThanOrEqual(2);
    });
    for (const r of routes)
      it(r.id, () => {
        const weak: string[] = [];
        for (const v of slackVariants(r.steps)) {
          let wins = 0;
          for (let seed = 1; seed <= SEEDS; seed++) if (playOnce(c, v.steps, seed)) wins++;
          if (wins < NEED) weak.push(`${v.name} ${wins}/${SEEDS}`);
        }
        expect(weak).toEqual([]);
        // Speed set B doubles a route's ticks; c1-l3 golden (14 variants x 20 seeds) took 464 s in a full parallel run.
      }, 900_000);
  });
}
