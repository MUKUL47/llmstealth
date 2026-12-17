import { readFileSync, writeFileSync } from "node:fs";
import { startPlay } from "../../packages/headless/dist/play.js";
import { loadDetection, loadProfile } from "../../packages/headless/dist/profile.js";
import { runBot } from "../../packages/bots/dist/run.js";
import { DEFAULT_TARGETS, aggregate, formatReport } from "../../packages/bots/dist/soak.js";
import { STYLES } from "../../packages/bots/dist/style.js";

// Bot soak for campaign maps the bots CLI has no preset for yet. Uses the built dist (run `pnpm soak` once, or tsc -b).
// node tools/maps/c1-soak.mjs [map] [runs] [objective] [--write]
// --write stores the result in the map's design sidecar: the `soak` block and `par.seconds`, which is the median ghost
// win time x 1.2 rounded up to 5 s (critic round 2 L21: par comes from data, not a guess).
const args = process.argv.slice(2).filter((a) => a !== "--write");
const write = process.argv.includes("--write");
const map = args[0] ?? "c1-l2";
const runs = Number(args[1] ?? 20);
const sidecarUrl = new URL(`./${map}.design.json`, import.meta.url);
const sidecar = JSON.parse(readFileSync(sidecarUrl, "utf8"));
const objective = args[2] ?? sidecar.objective.entity;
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

if (write) {
  const pct = (style) => {
    const mine = results.filter((r) => r.style === style);
    return `${((100 * mine.filter((r) => r.outcome === "win").length) / mine.length).toFixed(1)}%`;
  };
  const wins = results.filter((r) => r.style === "ghost" && r.outcome === "win").map((r) => r.ticks).sort((a, b) => a - b);
  const median = wins.length ? wins[Math.floor(wins.length / 2)] / 20 : null;
  const date = new Date().toISOString().slice(0, 10);
  sidecar.soak = { ...sidecar.soak, runs, difficulty: "normal", ghost: pct("ghost"), normal: pct("normal"), reckless: pct("reckless"), ghostMedianWinSeconds: median, tool: `node tools/maps/c1-soak.mjs ${map} ${runs} --write`, date };
  if (median !== null) sidecar.par = { ...sidecar.par, seconds: Math.ceil((median * 1.2) / 5) * 5, note: `median ghost win ${median} s x 1.2 (soak ${date})` };
  writeFileSync(sidecarUrl, JSON.stringify(sidecar, null, 2) + "\n");
  console.log(`wrote soak and par (${sidecar.par?.seconds} s) to tools/maps/${map}.design.json`);
}
