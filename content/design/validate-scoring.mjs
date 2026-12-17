// Usage: node validate-scoring.mjs   (plain Node, no deps). Run from any directory.
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(readFileSync(join(here, "scoring.json"), "utf8"));
const errors = [];
const err = (m) => errors.push(m);

const OPS = { "==": (a, b) => a === b, "!=": (a, b) => a !== b, "<=": (a, b) => a <= b, ">=": (a, b) => a >= b, "<": (a, b) => a < b, ">": (a, b) => a > b };
const KINDS = ["flat", "perUnit", "timeLinear"];

function schemaStarKinds() {
  const f = join(here, "../../game/packages/schema/src/level.ts");
  if (!existsSync(f)) return null;
  const m = /STAR_KINDS[^=]*=\s*\{([\s\S]*?)\n\};/.exec(readFileSync(f, "utf8"));
  if (!m) return null;
  return [...m[1].matchAll(/^\s{2}(\w+):/gm)].map((x) => x[1]);
}

function checkConds(conds, where) {
  if (!Array.isArray(conds) || conds.length === 0) return err(`${where}: "when" must be a non-empty array`);
  conds.forEach((c, i) => {
    const p = `${where}[${i}]`;
    if (!(c.stat in cfg.stats)) err(`${p}: unknown stat "${c.stat}"`);
    if (!(c.op in OPS)) err(`${p}: unknown op "${c.op}"`);
    if (c.otherStat !== undefined && !(c.otherStat in cfg.stats)) err(`${p}: unknown otherStat "${c.otherStat}"`);
    if (c.value === undefined && c.param === undefined && c.otherStat === undefined) err(`${p}: needs value, param or otherStat`);
  });
}

if (cfg.schemaVersion !== 1) err("schemaVersion must be 1");
if (!Number.isInteger(cfg.tickRate) || cfg.tickRate < 1) err("tickRate must be a positive integer");

const ruleIds = new Set();
for (const r of cfg.rules) {
  if (ruleIds.has(r.id)) err(`duplicate rule id "${r.id}"`);
  ruleIds.add(r.id);
  if (!KINDS.includes(r.kind)) err(`rule ${r.id}: unknown kind "${r.kind}"`);
  if (r.kind === "flat") {
    checkConds(r.when, `rule ${r.id}.when`);
    if (!Number.isInteger(r.points)) err(`rule ${r.id}: points must be an integer`);
  }
  if (r.kind === "perUnit") {
    if (!(r.stat in cfg.stats)) err(`rule ${r.id}: unknown stat "${r.stat}"`);
    if (!Number.isInteger(r.points)) err(`rule ${r.id}: points must be an integer`);
    if (r.capUnits !== undefined && !(Number.isInteger(r.capUnits) && r.capUnits > 0)) err(`rule ${r.id}: capUnits must be a positive integer`);
  }
  if (r.kind === "timeLinear" && !(Number.isInteger(r.max) && r.zeroAtParMultiple > 1)) err(`rule ${r.id}: needs integer max and zeroAtParMultiple > 1`);
}

const starKinds = Object.keys(cfg.stars.kinds);
for (const [k, v] of Object.entries(cfg.stars.kinds)) checkConds(v.when, `star ${k}.when`);
const schemaKinds = schemaStarKinds();
if (schemaKinds) {
  for (const k of schemaKinds) if (!starKinds.includes(k)) err(`STAR_KINDS has "${k}" but scoring.json does not`);
  for (const k of starKinds) if (!schemaKinds.includes(k)) err(`scoring.json has star kind "${k}" not in STAR_KINDS`);
} else console.warn("note: level.ts not found, star kind ids not cross-checked");
for (const m of ["easy", "normal", "hard"]) if (!Number.isInteger(cfg.totals.difficultyPermille[m])) err(`difficultyPermille.${m} missing`);

function test(conds, stats, params = {}) {
  return conds.every((c) => {
    const left = stats[c.stat];
    let right = c.otherStat ? stats[c.otherStat] : c.param ? params[c.param] : c.value;
    if (c.paramTimesTickRate) right *= cfg.tickRate;
    return OPS[c.op](left, right);
  });
}

export function score(level, difficulty, stats) {
  const rows = {};
  const par = level.parTimeSeconds * cfg.tickRate;
  for (const r of cfg.rules) {
    let pts = 0;
    if (r.kind === "flat") pts = test(r.when, stats) ? r.points : 0;
    else if (r.kind === "perUnit") pts = Math.min(stats[r.stat], r.capUnits ?? Infinity) * r.points;
    else if (r.kind === "timeLinear" && stats.completed && test(r.when ?? [], stats)) {
      const z = r.zeroAtParMultiple;
      pts = Math.max(0, Math.min(r.max, Math.floor((r.max * (z * par - stats.ticks)) / (par * (z - 1)))));
    }
    if (pts !== 0) rows[r.id] = pts;
  }
  const sum = Object.values(rows).reduce((a, b) => a + b, 0);
  const base = cfg.totals.floorAtZero ? Math.max(0, sum) : sum;
  const total = Math.floor((base * cfg.totals.difficultyPermille[difficulty]) / 1000);
  const starIds = [];
  if (test(cfg.stars.finish.when, stats)) starIds.push("finish");
  for (const s of level.stars) if (test(cfg.stars.kinds[s.kind].when, stats, s.params)) starIds.push(s.id);
  return { rows, total, starsEarned: Math.min(3, starIds.length), starIds };
}

for (const ex of cfg.examples) {
  for (const s of Object.keys(cfg.stats)) if (typeof ex.stats[s] !== "number") err(`example ${ex.id}: stat "${s}" missing`);
  if (ex.level.stars.length > 2) err(`example ${ex.id}: levels list 2 stars (finish is implicit)`);
  for (const s of ex.level.stars) if (!starKinds.includes(s.kind)) err(`example ${ex.id}: unknown star kind "${s.kind}"`);
  if (errors.length) continue;
  const got = score(ex.level, ex.difficulty, ex.stats);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const keys = (o) => Object.fromEntries(Object.entries(o).sort());
  if (!same(keys(got.rows), keys(ex.expect.rows))) err(`example ${ex.id}: rows ${JSON.stringify(keys(got.rows))} != expected ${JSON.stringify(keys(ex.expect.rows))}`);
  if (got.total !== ex.expect.total) err(`example ${ex.id}: total ${got.total} != expected ${ex.expect.total}`);
  if (got.starsEarned !== ex.expect.starsEarned) err(`example ${ex.id}: stars ${got.starsEarned} != expected ${ex.expect.starsEarned}`);
  if (!same(got.starIds, ex.expect.starIds)) err(`example ${ex.id}: star ids ${got.starIds} != expected ${ex.expect.starIds}`);
  console.log(`${ex.id}: ${got.total} points, ${got.starsEarned} stars`);
}

if (errors.length) {
  console.error(errors.map((e) => `  - ${e}`).join("\n"));
  process.exit(1);
}
console.log("scoring.json ok");
