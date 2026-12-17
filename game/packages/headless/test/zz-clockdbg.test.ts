import { it } from "vitest";
import { Transform } from "@llmstealth/gameplay-base";
import { Brain } from "@llmstealth/npc";
import { loadDemoData } from "../src/profile.ts";
import { startDemo } from "../src/demo.ts";
import { loadLevel } from "../src/level-files.ts";
import { wireLevel } from "../src/level.ts";
import { runScript } from "../src/play.ts";
import { loadStatic, planSteps, rawMap } from "./c1-helpers.ts";

it("dbg: c1-l3 probe (scratch, safe to delete)", () => {
  const data = loadDemoData(); if (!data.ok) throw 0;
  const lv = loadLevel("c1-l3"); if (!lv.ok) throw 0;
  const mk = () => { const r = startDemo({ ...data.data, mission: lv.level.mission, parTimeSeconds: lv.level.parTimeSeconds }, rawMap("c1-l3"), 1); if (!r.ok) throw 0; wireLevel(r.demo.session, { ...lv.level, map: rawMap("c1-l3") }); return r.demo; };
  const st = loadStatic("c1-l3");
  const start = st.entAt("player-start")!;
  {
    const d = mk(); const s = d.session;
    const res = runScript(s, planSteps(st, start, [{ tile: [6, 19], mode: "crouch" }, { tile: [1, 8], mode: "crouch" }, { tile: [12, 8], mode: "crouch" }, { tile: [12, 3], mode: "crouch" }, { to: "breaker-stacks", verb: "cut", mode: "crouch" }, { tile: [20, 0], mode: "crouch" }] as never));
    const t = s.world.get(s.player, Transform)!;
    console.log("A", JSON.stringify(res), s.world.tick, t.x.toFixed(1), t.y.toFixed(1), s.events.filter((e) => ["spot", "caught", "noticed", "interact", "power_cut"].includes(e.type)).map((e) => `${e.type}@${e.tick}`).join(" "));
  }
  {
    const d = mk(); const s = d.session; runScript(s, [{ use: "van" }]);
    const g = s.byName("guard-teague")!;
    for (let i = 0; s.world.tick < 4200; i++) { s.command("move", { ix: 0, iy: 0, mode: "crouch" }); s.sched.step(); if (s.world.tick > 4500 - 1000 && s.world.tick % 40 === 0) { const t = s.world.get(g, Transform)!; const b = s.world.get(g, Brain)!; console.log("B", s.world.tick, t.x.toFixed(1), t.y.toFixed(1), b.state, b.goal, b.order); } }
    console.log(s.events.filter((e) => e.type === "clock_step").map((e) => `${(e.payload as { step: string }).step}@${e.tick}`).join(" "));
  }
}, 120000);
