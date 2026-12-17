import { readFileSync } from "node:fs";
import { startDemo } from "../../packages/headless/dist/demo.js";
import { loadDemoData } from "../../packages/headless/dist/profile.js";
import { loadLevel } from "../../packages/headless/dist/level-files.js";
import { wireLevel } from "../../packages/headless/dist/level.js";
import { Bot } from "../../packages/bots/dist/bot.js";
import { STYLES } from "../../packages/bots/dist/style.js";
const [mapPath, id, objective, style, seed] = process.argv.slice(2);
const raw = JSON.parse(readFileSync(mapPath, "utf8"));
const lv = loadLevel(id); const data = loadDemoData();
const r = startDemo({ ...data.data, mission: lv.level.mission }, raw, Number(seed));
const s = r.demo.session; wireLevel(s, { ...lv.level, map: raw });
const bot = new Bot(s, { style: STYLES[style], seed: Number(seed), size: raw.size, objective });
const T = s.world.componentType("transform");
const pos = (e) => { const t = s.world.get(e, T); return `${t.x.toFixed(0)},${t.y.toFixed(0)}`; };
const m = s.byName("guard-marrow"), p = s.byName("guard-pike");
let out = [];
for (let i = 0; i < 400 && !s.events.some(e => e.type === "exit_reached" || e.type === "caught"); i++) { bot.tick(); if (s.world.tick % 15 === 0) out.push(`${s.world.tick}:P${pos(s.player)} M${pos(m)} K${pos(p)}`); }
console.log(out.join("\n"));
