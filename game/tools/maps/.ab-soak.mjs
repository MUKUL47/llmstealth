import { readFileSync } from "node:fs";
import { startDemo } from "../../packages/headless/dist/demo.js";
import { startPlay } from "../../packages/headless/dist/play.js";
import { loadDemoData, loadDetection, loadProfile } from "../../packages/headless/dist/profile.js";
import { loadLevel } from "../../packages/headless/dist/level-files.js";
import { wireLevel } from "../../packages/headless/dist/level.js";
import { runBot } from "../../packages/bots/dist/run.js";
import { STYLES } from "../../packages/bots/dist/style.js";
// scratch A/B: node .ab-soak.mjs mapPath levelId objective style runs harness(demo|play)
const [mapPath, id, objective, style, runs, harness] = process.argv.slice(2);
const raw = JSON.parse(readFileSync(mapPath, "utf8"));
const lv = loadLevel(id); const data = loadDemoData();
const profile = loadProfile("play"); const det = loadDetection();
let wins = 0; const out = [];
for (let i = 0; i < Number(runs); i++) {
  let s;
  if (harness === "play") s = startPlay(profile.plugins, raw, { seed: 1 + i, detection: det.config, difficulty: "normal" }).session;
  else { const dd = process.env.NOSTIM ? { ...data.data, distractions: { engine: { stimuli: {} } } } : data.data; const r = startDemo({ ...dd, mission: process.env.H4MISSION ? data.data.mission : lv.level.mission, parTimeSeconds: lv.level.parTimeSeconds }, raw, 1 + i); s = r.demo.session; const e = process.env.NOWIRE ? [] : wireLevel(s, { ...lv.level, map: raw }); if (e.length) throw new Error(e.join()); }
  const res = runBot(s, { map: id, style: process.env.NOTHROW ? { ...STYLES[style], throws: false } : STYLES[style], seed: 1 + i, size: raw.size, objective, maxTicks: 8000 });
  if (res.outcome === "win") wins++;
  out.push(`${res.outcome[0]}${res.caughtBy ? ":" + res.caughtBy + res.catchTile : ""} t${res.bot.throws} p${res.bot.picked.join("+")}`);
}
console.log(`${style} ${harness} ${wins}/${runs}`, out.join(" "));
