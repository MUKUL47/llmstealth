import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startPlay } from "@llmstealth/headless/dist/play.js";
import { loadDetection, loadProfile } from "@llmstealth/headless/dist/profile.js";
import { truncDiv } from "@llmstealth/core";
import { MAP_PRESETS } from "./maps.js";
import { runBot, type RunResult } from "./run.js";
import { DEFAULT_TARGETS, aggregate, formatReport } from "./soak.js";
import { STYLES, STYLE_IDS } from "./style.js";

const MAPS_DIR = new URL("../../../maps/", import.meta.url);

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
function intArg(name: string, fallback: number): number {
  const v = arg(name);
  if (v === undefined) return fallback;
  const n = Number(v);
  if (!Number.isInteger(n)) throw new Error(`--${name} needs an integer`);
  return n;
}

const mapArg = arg("map") ?? "all";
const maps = mapArg === "all" ? Object.keys(MAP_PRESETS) : mapArg.split(",");
const styles = (arg("styles") ?? STYLE_IDS.join(",")).split(",");
const runs = intArg("runs", 20);
const seedBase = intArg("seed", 1);
const difficulty = (arg("difficulty") ?? "normal") as "easy" | "normal" | "hard";
const outDir = arg("out") ?? join(tmpdir(), "llmstealth-bots");
const targets = arg("targets") ? JSON.parse(readFileSync(arg("targets")!, "utf8")) : DEFAULT_TARGETS;

const det = loadDetection();
if (!det.ok) throw new Error(det.errors.join("\n"));

const results: RunResult[] = [];
for (const m of maps) {
  const preset = MAP_PRESETS[m];
  if (!preset) throw new Error(`unknown map ${m}; known: ${Object.keys(MAP_PRESETS).join(", ")}`);
  const raw = JSON.parse(readFileSync(new URL(preset.file, MAPS_DIR), "utf8")) as { size: { w: number; h: number } };
  for (const st of styles) {
    const style = STYLES[st];
    if (!style) throw new Error(`unknown style ${st}; known: ${STYLE_IDS.join(", ")}`);
    for (let i = 0; i < runs; i++) {
      const seed = seedBase + i;
      // A fresh profile per run, as the web demo builds one per start: plugins keep state in their closures, and a
      // shared profile carried one run into the next (soaks came out harder than play).
      const profile = loadProfile("play");
      if (!profile.ok) throw new Error(profile.errors.join("\n"));
      const r = startPlay(profile.plugins, raw, { seed, detection: det.config, difficulty });
      if (!r.ok) throw new Error(r.errors.join("\n"));
      const res = runBot(r.session, { map: m, style, seed, size: raw.size, objective: arg("objective") ?? preset.objective, maxTicks: intArg("max-ticks", preset.maxTicks) });
      results.push(res);
      process.stderr.write(`${m} ${st} seed=${seed} ${res.outcome} ticks=${res.ticks} spots=${res.spots} max=${truncDiv(res.maxMeter, 10000)}%${res.caughtBy ? ` by ${res.caughtBy}` : ""} [${res.bot.status}]\n`);
    }
  }
}
const reports = aggregate(results, targets);
console.log(formatReport(reports));
mkdirSync(outDir, { recursive: true });
const file = join(outDir, `bots-soak-${maps.join("+")}-${runs}x.json`);
writeFileSync(file, JSON.stringify({ difficulty, runs, seedBase, targets, reports, results }, null, 1));
console.log(`report: ${file}`);
