import { readFileSync } from "node:fs";
import { startPlay } from "../../packages/headless/dist/play.js";
import { loadDetection, loadProfile } from "../../packages/headless/dist/profile.js";
import { runBot } from "../../packages/bots/dist/run.js";
import { DEFAULT_TARGETS, aggregate, formatReport } from "../../packages/bots/dist/soak.js";
import { STYLES } from "../../packages/bots/dist/style.js";

// Bot soak for campaign maps the bots CLI has no preset for yet. Uses the built dist (run `pnpm soak` once, or tsc -b).
// node tools/maps/c1-soak.mjs [map] [runs] [objective]
const map = process.argv[2] ?? "c1-l2";
const runs = Number(process.argv[3] ?? 20);
const objective = process.argv[4] ?? JSON.parse(readFileSync(new URL(`./${map}.design.json`, import.meta.url), "utf8")).objective.entity;
const raw = JSON.parse(readFileSync(new URL(`../../maps/${map}.json`, import.meta.url), "utf8"));
const profile = loadProfile("play");
if (!profile.ok) throw new Error(profile.errors.join("\n"));
const det = loadDetection();
if (!det.ok) throw new Error(det.errors.join("\n"));

const results = [];
for (const style of ["ghost", "normal", "reckless"]) {
  for (let i = 0; i < runs; i++) {
    const r = startPlay(profile.plugins, raw, { seed: 1 + i, detection: det.config, difficulty: "normal" });
    if (!r.ok) throw new Error(r.errors.join("\n"));
    const res = runBot(r.session, { map, style: STYLES[style], seed: 1 + i, size: raw.size, objective, maxTicks: 8000 });
    results.push(res);
    process.stderr.write(`${style} seed=${1 + i} ${res.outcome} ticks=${res.ticks} spots=${res.spots}${res.caughtBy ? ` by ${res.caughtBy} at ${res.catchTile}` : ""} [${res.bot.status}]\n`);
  }
}
console.log(formatReport(aggregate(results, DEFAULT_TARGETS)));
