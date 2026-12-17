import { readFileSync } from "node:fs";
import { startDemo } from "../../packages/headless/dist/demo.js";
import { loadDemoData } from "../../packages/headless/dist/profile.js";
import { loadLevel } from "../../packages/headless/dist/level-files.js";
import { runBot } from "../../packages/bots/dist/run.js";
import { STYLES } from "../../packages/bots/dist/style.js";
const [mapPath, id, objective, style, seed] = process.argv.slice(2);
const raw = JSON.parse(readFileSync(mapPath, "utf8"));
const lv = loadLevel(id); const data = loadDemoData();
const r = startDemo({ ...data.data, mission: lv.level.mission }, raw, Number(seed));
const s = r.demo.session;
const res = runBot(s, { map: id, style: STYLES[style], seed: Number(seed), size: raw.size, objective, maxTicks: 8000 });
console.log(res.outcome, res.caughtBy, res.catchTile, res.ticks);
for (const e of s.events) {
  const p = e.payload;
  if (/throw|land|projectile|stimul|noise/.test(e.type) && !(p?.source||"").startsWith?.("foot")) console.log(e.tick, e.type, JSON.stringify(p).slice(0, 160));
  if (e.type === "state") console.log(e.tick, "state", s.nameOf(p.npc), p.from, "->", p.to);
  if (e.type === "spot" || e.type==="caught") console.log(e.tick, e.type, s.nameOf(p.observer ?? p.npc));
}
