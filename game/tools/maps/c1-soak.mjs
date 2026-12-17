import { readFileSync, writeFileSync } from "node:fs";
import { startDemo } from "../../packages/headless/dist/demo.js";
import { loadDemoData } from "../../packages/headless/dist/profile.js";
import { loadLevel } from "../../packages/headless/dist/level-files.js";
import { wireLevel } from "../../packages/headless/dist/level.js";
import { runBot } from "../../packages/bots/dist/run.js";
import { DEFAULT_TARGETS, aggregate, formatReport } from "../../packages/bots/dist/soak.js";
import { LEVER_STYLE, STYLES } from "../../packages/bots/dist/style.js";
import { sidecarBotOptions } from "../../packages/bots/dist/sidecar.js";

// Bot soak for campaign maps the bots CLI has no preset for yet. Uses the built dist (run `pnpm soak` once, or tsc -b).
// Plays what the web demo plays: the demo session (pocket coin, distraction table, printer devices), the level's
// mission, and the sidecar wiring (circuits, fuse boxes, onObjective hooks, the clock).
// node tools/maps/c1-soak.mjs [map] [runs] [objective] [--write]
// A level with levers (sidecar `bot.levers`, or the `lures` of its clever routes) also runs the lever style: ghost
// play that pulls them first (critic round 4 L4-I18), so a shortcut shows up in the soak and in par.
// --write stores the result in the map's design sidecar: the `soak` block and `par.seconds`, which is the faster of
// the median ghost and median lever win times x 1.2, rounded up to 5 s (critic round 2 L21: par comes from data).
const args = process.argv.slice(2).filter((a) => a !== "--write");
const write = process.argv.includes("--write");
const map = args[0] ?? "c1-l2";
const runs = Number(args[1] ?? 20);
const sidecarUrl = new URL(`./${map}.design.json`, import.meta.url);
const sidecar = JSON.parse(readFileSync(sidecarUrl, "utf8"));
const objective = args[2] ?? sidecar.objective.entity;
const raw = JSON.parse(readFileSync(new URL(`../../maps/${map}.json`, import.meta.url), "utf8"));
// Maps that play the prologue mission under another map id.
const STORY = { "harbour-4b": "harbour-4" };
const lv = loadLevel(STORY[map] ?? map, map);
if (!lv.ok) throw new Error(lv.errors.join("\n"));
const data = loadDemoData();
if (!data.ok) throw new Error(data.errors.join("\n"));

const opts = sidecarBotOptions(sidecar);
const { levers } = opts;
const styles = [STYLES.ghost, STYLES.normal, STYLES.reckless, ...(levers.length > 0 ? [LEVER_STYLE] : [])];

const results = [];
for (const style of styles) {
  for (let i = 0; i < runs; i++) {
    const r = startDemo({ ...data.data, mission: lv.level.mission, parTimeSeconds: lv.level.parTimeSeconds }, raw, 1 + i);
    if (!r.ok) throw new Error(r.errors.join("\n"));
    const errs = wireLevel(r.demo.session, { ...lv.level, map: raw });
    if (errs.length) throw new Error(errs.join("\n"));
    const res = runBot(r.demo.session, { map, style, seed: 1 + i, size: raw.size, objective, maxTicks: 8000, ...opts, levers: style.id === "lever" ? levers : [] });
    const m = r.demo.mission.result();
    res.stars = m.starsEarned;
    res.pay = m.pay?.total ?? 0;
    res.alarms = m.stats.alarms;
    results.push(res);
    process.stderr.write(`${style.id} seed=${1 + i} ${res.outcome} ticks=${res.ticks} spots=${res.spots} alarms=${res.alarms} stars=${res.stars} pay=${res.pay}${res.caughtBy ? ` by ${res.caughtBy} at ${res.catchTile}` : ""} [${res.bot.status}] picked=${res.bot.picked.join("+")}\n`);
  }
}
console.log(formatReport(aggregate(results, DEFAULT_TARGETS)));

const median = (style) => {
  const wins = results.filter((r) => r.style === style && r.outcome === "win").map((r) => r.ticks).sort((a, b) => a - b);
  return wins.length ? wins[Math.floor(wins.length / 2)] / 20 : null;
};
for (const st of styles) {
  const wins = results.filter((r) => r.style === st.id && r.outcome === "win");
  const avgPay = wins.length ? Math.round(wins.reduce((a, r) => a + r.pay, 0) / wins.length) : 0;
  console.log(`${st.id}: median win ${median(st.id)} s, 3-star wins ${wins.filter((r) => r.stars === 3).length}/${wins.length}, mean pay ${avgPay}`);
}

if (write) {
  const pct = (style) => {
    const mine = results.filter((r) => r.style === style);
    return `${((100 * mine.filter((r) => r.outcome === "win").length) / mine.length).toFixed(1)}%`;
  };
  const ghost = median("ghost");
  const lever = levers.length > 0 ? median("lever") : null;
  const fastest = [ghost, lever].filter((x) => x !== null).sort((a, b) => a - b)[0] ?? null;
  const date = new Date().toISOString().slice(0, 10);
  sidecar.soak = { ...sidecar.soak, runs, difficulty: "normal", ghost: pct("ghost"), normal: pct("normal"), reckless: pct("reckless"), ...(levers.length > 0 ? { lever: pct("lever"), leverMedianWinSeconds: lever } : {}), ghostMedianWinSeconds: ghost, tool: `node tools/maps/c1-soak.mjs ${map} ${runs} --write`, date };
  if (fastest !== null) sidecar.par = { ...sidecar.par, seconds: Math.ceil((fastest * 1.2) / 5) * 5, note: `median ${fastest === lever && lever !== ghost ? "lever" : "ghost"} win ${fastest} s x 1.2 (soak ${date})` };
  writeFileSync(sidecarUrl, JSON.stringify(sidecar, null, 2) + "\n");
  console.log(`wrote soak and par (${sidecar.par?.seconds} s) to tools/maps/${map}.design.json`);
}
