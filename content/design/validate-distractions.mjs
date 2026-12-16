// Usage: node validate-distractions.mjs [--print]   (plain Node, no deps). Run from any directory.
// Checks distractions.json: the StimulusDef table (AI proposal 6.1, core STIMULUS_DECL enums), throwables, devices,
// lights and abuse numbers, the design rules below, and that every stimulus row has a design entry.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(readFileSync(join(here, "distractions.json"), "utf8"));
const errors = [];
const err = (m) => errors.push(m);
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const ROLES = ["player", "guard", "captain", "civilian", "vip", "operator", "drone"];
const SIGHT_CUES = ["none", "object", "light", "motion"];
const CATEGORIES = ["ambient", "distraction", "tamper", "hostile"];
const RESETS = ["none", "pickup", "relight", "switch_off", "answer", "close", "fix"];
const RESPONSES = ["glance", "investigate", "search"];
const THROW_KINDS = ["coin", "bottle", "can"];
const DEVICE_KINDS = ["printer", "phone", "radio", "alarm_clock", "tv", "coffee_machine"];
const TILE = 256;
const TPS = 20;

if (cfg.version !== 2) err("version must be 2");
const e = cfg.engine;
const S = e.stimuli;

for (const [k, s] of Object.entries(S)) {
  const p = `stimuli.${k}`;
  if (s.id !== k) err(`${p}.id must equal its key`);
  if (!["sound", "sight", "both"].includes(s.sense)) err(`${p}.sense: sound, sight or both`);
  if (!int(s.soundRadius, 0, 32 * TILE) || !int(s.loudness, 0, 100)) err(`${p}: soundRadius 0..32 tiles, loudness 0..100`);
  if (!SIGHT_CUES.includes(s.sightCue)) err(`${p}.sightCue: one of ${SIGHT_CUES}`);
  if ((s.sightCue === "none") !== (s.sightRange === 0)) err(`${p}: sightRange is 0 exactly when sightCue is none`);
  if (s.sense !== "sight" && s.soundRadius === 0) err(`${p}: a sound needs a soundRadius`);
  if (s.sense === "sound" && s.sightCue !== "none") err(`${p}: sound-only has no sight cue`);
  if (s.sense === "sight" && s.sightCue === "none") err(`${p}: sight-only needs a sight cue`);
  if (!int(s.priority, 0, 20)) err(`${p}.priority: integer 0..20`);
  if (!CATEGORIES.includes(s.category)) err(`${p}.category: one of ${CATEGORIES}`);
  // Distractions never come from this plugin as hostile: that is gunfire, bodies and screams.
  if (s.category === "hostile") err(`${p}: a distraction is never hostile`);
  if (!int(s.responders?.investigators, 0, 3)) err(`${p}.responders.investigators: 0..3`);
  if (s.category === "distraction" && s.responders.investigators !== 1) err(`${p}: a distraction sends exactly 1 investigator (proposal 5.2)`);
  if (!["los", "touch"].includes(s.approach)) err(`${p}.approach: los or touch`);
  if (!RESETS.includes(s.reset?.action) || !int(s.reset?.ticks, 0, 1200)) err(`${p}.reset: action in ${RESETS}, ticks 0..1200`);
  if ((s.reset.action === "none") !== (s.reset.ticks === 0)) err(`${p}: reset ticks are 0 exactly when the action is none`);
  if (s.approach === "touch" && s.reset.action === "none") err(`${p}: walking onto it with nothing to do there`);
  if (s.category === "tamper" && s.recencyTicks === 0) err(`${p}: tamper needs recencyTicks`);
  if (s.category !== "tamper" && s.recencyTicks !== 0) err(`${p}: recencyTicks is for tamper only`);
  if (!int(s.strike, 0, 3)) err(`${p}.strike: 0..3`);
  if (!RESPONSES.includes(s.maxResponse)) err(`${p}.maxResponse: one of ${RESPONSES}`);
  for (const r of s.attracts ?? []) if (!ROLES.includes(r)) err(`${p}.attracts: unknown role "${r}"`);
  if (!s.bark?.first || !s.bark?.generic || !s.bark?.fallback) err(`${p}.bark: first, generic, fallback`);
}
// Owner/orchestrator rule: a coin never leads to a full search.
if (S.coin_land?.maxResponse === "search") err("coin_land.maxResponse must not be search: a coin never leads to a full search");

for (const [id, t] of Object.entries(e.throwables)) {
  const p = `throwables.${id}`;
  if (!THROW_KINDS.includes(t.kind)) err(`${p}.kind: one of ${THROW_KINDS}`);
  if (!S[t.stimulus]) err(`${p}.stimulus: unknown "${t.stimulus}"`);
  if (!int(t.range, TILE, 32 * TILE)) err(`${p}.range: 1..32 tiles in units`);
  if (!int(t.minFlightTicks, 1, 200) || !int(t.maxFlightTicks, t.minFlightTicks, 200)) err(`${p}: 1 <= minFlightTicks <= maxFlightTicks <= 200`);
  if (t.breaks && t.reusable) err(`${p}: breaks and reusable exclude each other`);
  const s = S[t.stimulus];
  if (s && t.reusable && s.reset.action !== "pickup") err(`${p}: a reusable item is put right by pickup`);
  if (s && s.soundRadius < 4 * TILE) err(`${p}: heard under 4 tiles is too quiet to lure`);
}
// A one-use item must pay for it: a breaking item is heard further and weighs more toward doubt than every reusable one.
for (const b of Object.values(e.throwables).filter((t) => t.breaks))
  for (const r of Object.values(e.throwables).filter((t) => t.reusable))
    if (S[b.stimulus].soundRadius <= S[r.stimulus].soundRadius || S[b.stimulus].strike <= S[r.stimulus].strike) err(`${b.kind} breaks, so it must be heard further and strike harder than ${r.kind}`);

for (const [id, d] of Object.entries(e.devices)) {
  const p = `devices.${id}`;
  if (!DEVICE_KINDS.includes(id)) err(`${p}: unknown device kind (add it to DEVICE_KINDS in engine and here)`);
  const s = S[d.stimulus];
  if (!s) err(`${p}.stimulus: unknown "${d.stimulus}"`);
  else if (d.resetVerb !== s.reset.action) err(`${p}.resetVerb must be the stimulus's reset.action (${s.reset.action})`);
  if (!d.triggerVerb || d.triggerVerb === d.resetVerb) err(`${p}: triggerVerb non-empty and not the reset verb`);
  if (!int(d.delayTicks, 0, 72000) || !int(d.durationTicks, 0, 72000) || !int(d.cooldownTicks, 0, 72000)) err(`${p}: delay, duration, cooldown integers 0..72000`);
  if (!int(d.pulseTicks, 1, 1200)) err(`${p}.pulseTicks: integer 1..1200`);
  if (d.durationTicks > 0 && d.durationTicks < d.pulseTicks) err(`${p}: duration shorter than one pulse`);
  if (d.durationTicks === 0 && d.delayTicks > 0) err(`${p}: a delayed device must have a duration`);
  if (s && s.ttlTicks !== 0) err(`${p}: a device's stimulus lasts while it is on (ttlTicks 0)`);
  if (typeof d.needsPower !== "boolean") err(`${p}.needsPower: boolean`);
}

for (const k of ["off", "powerCut"]) if (e.lights[k] !== "" && !S[e.lights[k]]) err(`lights.${k}: unknown stimulus "${e.lights[k]}"`);
if (S[e.lights.powerCut] && S[e.lights.off] && S[e.lights.powerCut].priority < S[e.lights.off].priority) err("a power cut must pull at least as hard as one switch");
for (const r of e.lights.byRoles) if (!ROLES.includes(r)) err(`lights.byRoles: unknown role "${r}"`);

const a = e.abuse;
if (!int(a.windowTicks, 0, 72000) || !int(a.dropPerRepeat, 0, 1000) || !int(a.floor, 0, 1000)) err("abuse: window 0..72000, dropPerRepeat and floor 0..1000");
// A trick repeated forever must still be worth something, or the player learns a distraction "stops working" silently.
if (a.floor === 0) err("abuse.floor 0 would make a repeated trick invisible to NPCs");

for (const k of Object.keys(S)) {
  const d = cfg.design?.[k];
  if (!d) err(`design.${k}: missing`);
  else for (const f of ["icon", "reaction", "resetBy", "place"]) if (typeof d[f] !== "string" || d[f] === "") err(`design.${k}.${f}: non-empty string`);
}

if (process.argv.includes("--print")) {
  const s = (t) => (t / TPS).toFixed(1) + " s";
  const tiles = (u) => (u / TILE).toFixed(0);
  for (const [k, r] of Object.entries(S)) console.log(`${k.padEnd(17)} ${r.sense.padEnd(5)} heard ${tiles(r.soundRadius).padStart(2)} t  cue ${r.sightCue.padEnd(6)} prio ${String(r.priority).padStart(2)}  ${r.category.padEnd(11)} ${r.approach.padEnd(5)} reset ${r.reset.action} ${s(r.reset.ticks)}  strike ${r.strike}  max ${r.maxResponse}`);
  for (const [id, t] of Object.entries(e.throwables)) console.log(`${id.padEnd(17)} range ${tiles(t.range)} t  ${t.breaks ? "breaks" : t.reusable ? "reusable" : "one use"}`);
  for (const [id, d] of Object.entries(e.devices)) console.log(`${id.padEnd(17)} ${d.triggerVerb}/${d.resetVerb}  delay ${s(d.delayTicks)}  on ${d.durationTicks ? s(d.durationTicks) : "until reset"}  pulse ${s(d.pulseTicks)}  cooldown ${s(d.cooldownTicks)}  ${d.needsPower ? "powered" : "battery"}`);
  const pr = [0, 1, 2, 3].map((n) => Math.trunc((20 * Math.max(a.floor, 1000 - a.dropPerRepeat * n)) / 1000));
  console.log(`abuse: within ${s(a.windowTicks)}, priority 20 becomes ${pr.join(", ")}`);
}

if (errors.length) {
  console.error(`distractions.json: ${errors.length} error(s)`);
  for (const m of errors) console.error("  - " + m);
  process.exit(1);
}
console.log("distractions.json ok");
