import { readFileSync } from "node:fs";
import { it } from "vitest";
import { Routine, Transform } from "@llmstealth/gameplay-base";
import { Brain } from "@llmstealth/npc";
import { validateClock } from "@llmstealth/schema";
import { loadDemoData } from "../src/profile.ts";
import { startDemo } from "../src/demo.ts";
import { loadLevel } from "../src/level-files.ts";
import { wireLevel } from "../src/level.ts";
it.skip("dbg: clock route-swap probe (scratch, safe to delete)", () => {
  const data = loadDemoData(); if (!data.ok) throw 0;
  const raw = JSON.parse(readFileSync(new URL("../../../maps/c1-l2.json", import.meta.url), "utf8"));
  const lv = loadLevel("c1-l2"); if (!lv.ok) throw 0;
  const c = validateClock({ start: "03:50", ticksPerMinute: 400, routeSets: { late: { "guard-marrow": "r-pike" } }, steps: [{ id: "s", at: "03:51", do: "swap_routes", set: "late" }] }); if (!c.ok) throw new Error(c.errors.join());
  const r = startDemo({ ...data.data, mission: lv.level.mission }, raw, 1); if (!r.ok) throw 0;
  const s = r.demo.session; console.log(wireLevel(s, { ...lv.level, map: raw, clock: c.clock }));
  const m = s.byName("guard-marrow")!;
  for (let i = 0; i < 1400; i++) { s.sched.step(); if (i % 50 === 0 || (i>395&&i<405)) { const t = s.world.get(m, Transform)!; const b = s.world.get(m, Brain)!; console.log(i, s.world.get(m, Routine)!.route, t.x.toFixed(1), t.y.toFixed(1), b.state, b.wp, b.goal, b.order, b.hold, b.path.length); } }
});
