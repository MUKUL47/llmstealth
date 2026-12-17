import { readFileSync } from "node:fs";
import { UNITS_PER_TILE, floorDiv } from "../../packages/core/dist/index.js";
import { startPlay } from "../../packages/headless/dist/play.js";
import { loadDetection, loadProfile } from "../../packages/headless/dist/profile.js";
import { Bot } from "../../packages/bots/dist/bot.js";
import { unitsOf } from "../../packages/bots/dist/grid.js";
import { STYLES } from "../../packages/bots/dist/style.js";

// One bot run printed as a tile track plus world events, to see which line a style takes through a map.
// node tools/maps/trace-bot.mjs <map> <style> <seed> <objective> [every ticks]
const [map = "harbour-4", style = "normal", seedArg = "1", objective = "stub-book", everyArg = "20"] = process.argv.slice(2);
const raw = JSON.parse(readFileSync(new URL(`../../maps/${map}.json`, import.meta.url), "utf8"));
const profile = loadProfile("play");
const det = loadDetection();
const seed = Number(seedArg);
const r = startPlay(profile.plugins, raw, { seed, detection: det.config, difficulty: "normal" });
if (!r.ok) throw new Error(r.errors.join("\n"));
const s = r.session;
const bot = new Bot(s, { style: STYLES[style], seed, size: raw.size, objective });
const quiet = new Set(["noise", "footstep", "light_changed", "~stage", "zone_entered", "meter", "sound"]);
let seen = s.events.length;
let last = "";
const name = (e) => (typeof e === "number" ? s.world.get?.(e, s.world.componentType("name"))?.value ?? e : e);
for (let t = 0; t < 8000; t++) {
  bot.tick();
  const u = unitsOf(s.world, s.player);
  const tile = `${floorDiv(u.x, UNITS_PER_TILE)},${floorDiv(u.y, UNITS_PER_TILE)}`;
  if (t % Number(everyArg) === 0 && tile !== last) { process.stdout.write(`t${t}:${tile}[${bot.status}] `); last = tile; }
  let end = false;
  for (; seen < s.events.length; seen++) {
    const e = s.events[seen];
    if (quiet.has(e.type)) continue;
    const p = e.payload ?? {};
    const who = p.observer ?? p.npc ?? p.door ?? p.actor;
    process.stdout.write(`\n  @${e.tick} ${e.type} ${who !== undefined ? s.nameOf?.(who) ?? who : ""} ${p.item ?? ""}\n`);
    if (e.type === "caught" || e.type === "exit_reached") end = true;
  }
  if (end || bot.gaveUp) break;
}
console.log();
