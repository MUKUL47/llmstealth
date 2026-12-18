// Usage: node validate-detection.mjs [--print]   (plain Node, no deps). Run from any directory.
// Checks detection.json and recomputes every worked example with the reference integer formula; --print shows the numbers.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(readFileSync(join(here, "detection.json"), "utf8"));
const print = process.argv.includes("--print");
const errors = [];
const err = (m) => errors.push(m);
const isInt = (v) => Number.isInteger(v);
const trunc = (a, b) => (a - (a % b)) / b;
const mul = (rate, f) => trunc(rate * f, 1000);
// Mirrors DEFAULT_COMBAT_CONFIG.takedown.reach in game/packages/combat/src/config.ts (1.25 tiles).
const TAKEDOWN_REACH = 320;
const lerp = (a, b, t) => a + trunc((b - a) * t, 1000);

function isqrt(n) {
  if (n < 2) return n;
  let x = Math.floor(Math.sqrt(n));
  while (x * x > n) x--;
  while ((x + 1) * (x + 1) <= n) x++;
  return x;
}

function table(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i];
    if (x <= x1) return y0 + trunc((y1 - y0) * (x - x0), x1 - x0);
  }
  return points[points.length - 1][1];
}

function checkTable(points, where, { rising }) {
  if (!Array.isArray(points) || points.length < 2) return err(`${where}: needs at least 2 points`);
  points.forEach((p, i) => {
    if (!Array.isArray(p) || p.length !== 2 || !p.every(isInt)) err(`${where}[${i}]: must be [int, int]`);
    if (i && p[0] <= points[i - 1][0]) err(`${where}[${i}]: x must increase`);
    if (i && (rising ? p[1] < points[i - 1][1] : p[1] > points[i - 1][1])) err(`${where}[${i}]: y must ${rising ? "not fall" : "not rise"}`);
  });
}

// Observer at the origin facing +x (heading 0); the example gives the player's offset in units.
export function exposure(kind, ex) {
  const o = cfg.observers[kind], p = ex.player, M = cfg.units.meterMax;
  const d = isqrt(p.x * p.x + p.y * p.y);
  const reach = trunc(o.rangeUnits * (cfg.light.rangeFloor * 1000 + (1000 - cfg.light.rangeFloor) * p.light), 1000000);
  const cos = d === 0 ? 1000 : trunc(p.x * cfg.units.dirScale * 1000, cfg.units.dirScale * d);
  // Ground eyes lose every ray a low prop crosses when the target crouches; overhead eyes look down past low props.
  const rays = o.vantage === "ground" && p.crouched ? p.visibleRays - (p.lowRays ?? 0) : p.visibleRays;
  const inSight = d <= reach && cos >= o.cosHalf && rays > 0;
  if (!inSight) return { inSight, fill: 0, d, reach, cos, rays };

  const centre = Math.max(0, Math.min(1000, trunc((cos - o.cosHalf) * 1000, 1000 - o.cosHalf)));
  const f = {
    light: lerp(cfg.light.fillAtDark, 1000, p.light),
    // Close range by absolute distance, the rest by share of reach; the larger wins so the curve stays continuous.
    distance: Math.max(table(cfg.distance.closeByUnits, d), table(cfg.distance.byRangePermille, trunc(d * 1000, reach))),
    angle: lerp(o.angleEdge, 1000, centre),
    motion: table(o.motionOverride ?? cfg.motion.bySpeed, p.speed),
    cover: mul(cfg.cover.byVisibleRays[rays], p.lowCover && o.lowCover && p.speed <= cfg.cover.lowPropMaxSpeed ? cfg.cover.lowProp : 1000),
    disguise: p.disguise !== "valid" ? 1000 : d <= o.disguise.nearUnits ? o.disguise.near : 0,
    vigilance: cfg.vigilance.at0 + cfg.vigilance.per1 * ex.vigilance,
    awareness: cfg.awareness[ex.awareness],
    difficulty: cfg.difficulty[ex.difficulty]
  };
  // Fixed multiply order: every engine must truncate in this same order to stay bit-identical.
  let fill = o.baseFill;
  for (const k of ["light", "distance", "angle", "motion", "cover", "disguise", "vigilance", "awareness", "difficulty"]) fill = mul(fill, f[k]);
  fill = Math.min(fill, trunc(M, cfg.minTicksToSpot));
  return { inSight, fill, d, reach, cos, rays, centre, f };
}

export function stageOf(meter) {
  let s = cfg.stages[0].id;
  for (const st of cfg.stages) if (meter >= st.from) s = st.id;
  return s;
}

// Before full: hold holdTicks after sight is lost, then drain. Full latch and loseTrack are not in this simple sequence.
export function runSequence(kind, fill, inTicks, outTicks) {
  const o = cfg.observers[kind], M = cfg.units.meterMax;
  let m = 0, peak = 0, out = 0;
  for (let t = 0; t < inTicks; t++) { m = Math.min(M, m + fill); peak = m; }
  for (let t = 0; t < outTicks; t++) { out++; if (out > o.holdTicks) m = Math.max(0, m - o.drainPerTick); }
  return { peak, end: m };
}

if (cfg.schemaVersion !== 1) err("schemaVersion must be 1");
if (cfg.tickRate !== 20) err("tickRate must be 20 (sim rate)");
const M = cfg.units.meterMax;
if (!isInt(M) || M < 10000) err("meterMax must be an integer >= 10000");
cfg.stages.forEach((s, i) => {
  if (!isInt(s.from) || s.from < 0 || s.from > M) err(`stage ${s.id}: from out of range`);
  if (i && s.from <= cfg.stages[i - 1].from) err(`stage ${s.id}: thresholds must increase`);
  if (i && s.pips < cfg.stages[i - 1].pips) err(`stage ${s.id}: pips must not fall`);
});
if (cfg.stages[cfg.stages.length - 1].from !== M || cfg.stages[cfg.stages.length - 1].pips !== 3) err("last stage must start at meterMax with 3 pips (the spot)");
if (!(isInt(cfg.minTicksToSpot) && cfg.minTicksToSpot >= 4)) err("minTicksToSpot must be >= 4: detection is never instant");
checkTable(cfg.distance.byRangePermille, "distance.byRangePermille", { rising: false });
checkTable(cfg.distance.closeByUnits, "distance.closeByUnits", { rising: false });
if (!(cfg.distance.closeByUnits[0][0] === 0 && cfg.distance.closeByUnits[0][1] > 2000)) err("distance.closeByUnits must start at contact (0) above 2.0: close guards are very dangerous");
checkTable(cfg.motion.bySpeed, "motion.bySpeed", { rising: true });
if (cfg.cover.byVisibleRays.length !== cfg.cover.rays + 1 || cfg.cover.byVisibleRays[0] !== 0) err("cover.byVisibleRays: one entry per ray count, 0 rays = 0");
if (!(cfg.light.bands.dark < cfg.light.bands.dim)) err("light bands: dark < dim");
for (const m of ["easy", "normal", "hard"]) {
  if (!isInt(cfg.difficulty[m])) err(`difficulty.${m} missing`);
  if (!isInt(cfg.caught.graceTicks[m]) || cfg.caught.graceTicks[m] < 0) err(`caught.graceTicks.${m} missing`);
}
const OBS_INT = ["rangeUnits", "cosHalf", "baseFill", "angleEdge", "holdTicks", "drainPerTick", "loseTrackTicks", "afterLoseTrack"];
for (const k of ["guard", "captain", "camera", "drone", "civilian"]) {
  const o = cfg.observers[k];
  if (!o) { err(`observer ${k} missing`); continue; }
  for (const f of OBS_INT) if (!isInt(o[f]) || o[f] < 0) err(`observer ${k}.${f} must be a non-negative integer`);
  if (o.trackUnits !== undefined && (!isInt(o.trackUnits) || o.trackUnits < 0)) err(`observer ${k}.trackUnits must be a non-negative integer`);
  if (o.trackUnits && !o.canCatch) err(`observer ${k}.trackUnits: only an observer that can catch hunts a spotted target`);
  if (o.cosHalf >= 1000) err(`observer ${k}.cosHalf must be < 1000`);
  if (o.afterLoseTrack >= M) err(`observer ${k}.afterLoseTrack must be below meterMax`);
  if (o.motionOverride) checkTable(o.motionOverride, `observer ${k}.motionOverride`, { rising: true });
  if (!["ground", "overhead"].includes(o.vantage)) err(`observer ${k}.vantage must be ground or overhead`);
  if (o.vantage === "overhead" && o.lowCover) err(`observer ${k}: overhead observers look past low props, lowCover must be false`);
  if (!["spot", "witness"].includes(o.onFull)) err(`observer ${k}.onFull must be spot or witness`);
  if (o.canCatch !== cfg.caught.byGuardsOnly.includes(k)) err(`observer ${k}.canCatch disagrees with caught.byGuardsOnly`);
  // Worst case (lit, point blank, centre, running, everything maxed) must still respect minTicksToSpot through the cap.
  const top = o.baseFill * cfg.distance.closeByUnits[0][1] / 1000 * 1600 / 1000;
  if (top <= trunc(M, 600)) err(`observer ${k}: even the worst case takes over 30 s, baseFill too low`);
}

// Owner (2026-12-16): a slow gait may be only a little safer per tile than walking, never worse.
if (!(isInt(cfg.stance?.slowPerTileMax) && cfg.stance.slowPerTileMax > 0 && cfg.stance.slowPerTileMax <= 1000)) err("stance.slowPerTileMax must be 1..1000: a slow gait is never worse than walking per tile");
if (!(isInt(cfg.stance?.crouchSpeed) && cfg.stance.crouchSpeed > 0 && cfg.stance.crouchSpeed <= cfg.stance.sneakSpeed && cfg.stance.sneakSpeed < cfg.stance.walkSpeed)) err("stance: need 0 < crouchSpeed <= sneakSpeed < walkSpeed");
for (const ex of cfg.examples) {
  if (!cfg.observers[ex.observer]) { err(`example ${ex.id}: unknown observer`); continue; }
  const lr = ex.player.lowRays ?? 0;
  if (!isInt(lr) || lr < 0 || lr > ex.player.visibleRays) err(`example ${ex.id}: lowRays must be 0..visibleRays`);
  const r = exposure(ex.observer, ex);
  const ticks = r.fill > 0 ? Math.ceil(M / r.fill) : null;
  if (print) console.log(ex.id, JSON.stringify({ d: r.d, reach: r.reach, cos: r.cos, rays: r.rays, centre: r.centre, f: r.f, fill: r.fill, ticks, seconds: ticks && ticks / cfg.tickRate }));
  if (r.inSight !== ex.expect.inSight) err(`example ${ex.id}: inSight ${r.inSight} != ${ex.expect.inSight}`);
  if (r.fill !== ex.expect.fillPerTick) err(`example ${ex.id}: fillPerTick ${r.fill} != ${ex.expect.fillPerTick}`);
  if (ticks !== ex.expect.ticksToSpotted) err(`example ${ex.id}: ticksToSpotted ${ticks} != ${ex.expect.ticksToSpotted}`);
  if (!print) console.log(`${ex.id}: ${ticks === null ? "not in sight" : `${(ticks / cfg.tickRate).toFixed(2)} s to spotted`}`);
}
// Time in view grows as speed falls, so a slow gait is only safer if its motion factor falls faster than its speed.
const st = cfg.stance ?? {};
for (const [name, t] of [["motion.bySpeed", cfg.motion.bySpeed], ...Object.entries(cfg.observers).filter(([, o]) => o.motionOverride).map(([k, o]) => [`observer ${k}.motionOverride`, o.motionOverride])]) {
  const perUnit = (v) => table(t, v) * 1000 / v;
  for (const g of ["crouchSpeed", "sneakSpeed"]) {
    if (!isInt(st[g])) { err(`stance.${g} missing`); continue; }
    if (perUnit(st[g]) * 1000 > st.slowPerTileMax * perUnit(st.walkSpeed)) err(`${name}: fill per tile travelled at ${g} is over stance.slowPerTileMax of walk's`);
  }
}

// A straight crossing at one fixed exposure: meter after ceil(lengthUnits / speed) ticks in view.
for (const rt of cfg.routes ?? []) {
  const got = {};
  for (const [gait, speed] of Object.entries(rt.gaits)) {
    const r = exposure(rt.observer, { vigilance: 50, awareness: "calm", difficulty: "normal", player: { x: rt.x, y: rt.y, light: rt.light, speed, visibleRays: 3, lowCover: false, disguise: "none" } });
    const ticks = Math.ceil(rt.lengthUnits / speed);
    const meter = Math.min(M, r.fill * ticks);
    got[gait] = { fillPerTick: r.fill, ticks, meter, stage: stageOf(meter) };
  }
  if (print) console.log(rt.id, JSON.stringify(got));
  else console.log(`${rt.id}: ${Object.entries(got).map(([g, v]) => `${g} ${(v.meter / 10000).toFixed(1)}%`).join(", ")}`);
  if (JSON.stringify(got) !== JSON.stringify(rt.expect)) err(`route ${rt.id}: ${JSON.stringify(got)} != expect`);
  if (got.crouch && got.walk && !(got.crouch.meter < got.walk.meter)) err(`route ${rt.id}: crouching must end below walking`);
  if (got.sneak && got.walk && !(got.sneak.meter < got.walk.meter)) err(`route ${rt.id}: sneaking must end below walking`);
}

for (const s of cfg.sequences) {
  const r = runSequence(s.observer, s.fillPerTick, s.inTicks, s.outTicks);
  if (print) console.log(s.id, JSON.stringify({ ...r, peakStage: stageOf(r.peak), endStage: stageOf(r.end) }));
  if (r.peak !== s.expect.peak || r.end !== s.expect.end) err(`sequence ${s.id}: peak/end ${r.peak}/${r.end} != ${s.expect.peak}/${s.expect.end}`);
  if (stageOf(r.peak) !== s.expect.peakStage || stageOf(r.end) !== s.expect.endStage) err(`sequence ${s.id}: stages ${stageOf(r.peak)}/${stageOf(r.end)} != expected`);
}

// Hearing (C09): the straight line's crossings are counted by the engine; the examples give them directly.
export function hear(kind, sourceId, d, crossings) {
  const h = cfg.hearing, src = h.sources[sourceId], o = h.observers[kind];
  const no = { heard: false, level: 0, investigate: false, meter: 0 };
  if (!src || src.radius <= 0 || src.level <= 0) return no;
  const hr = trunc(src.radius * o.rangePermille, 1000);
  if (hr <= 0 || d > hr) return no;
  let cost = 0;
  for (const [k, n] of Object.entries(crossings)) cost += h.damping[k] * n;
  const reach = hr - cost;
  if (d > reach) return no;
  const level = Math.max(1, trunc(src.level * (reach - d), hr));
  const investigate = src.investigateAlways || (o.investigateLevel > 0 && level >= o.investigateLevel);
  const cap = cfg.stages.find((s) => s.id === h.maxStage).from;
  return { heard: true, level, investigate, meter: investigate ? cap : Math.min(cap, level * h.meterPerLevel) };
}

const h = cfg.hearing;
if (!h) err("hearing block missing");
else {
  if (!(isInt(h.strideUnits) && h.strideUnits > 0)) err("hearing.strideUnits must be a positive integer");
  for (const [g, v] of Object.entries(h.strideByGait ?? {})) if (!(isInt(v) && v > 0)) err(`hearing.strideByGait.${g} must be a positive integer`);
  // Noise per tile travelled must not rise from walk to a slower gait: sneak steps less often, so it must also be quieter per tile.
  const perTile = (g) => (h.sources[`footstep.${g}`]?.level ?? 0) * 1000 / (h.strideByGait?.[g] ?? h.strideUnits);
  if (perTile("sneak") >= perTile("walk")) err("footstep.sneak must make less noise per tile than footstep.walk");
  for (const [id, s] of Object.entries(h.sources)) {
    if (!isInt(s.radius) || s.radius < 0 || s.radius > 4096) err(`hearing.sources.${id}.radius must be 0..4096 units`);
    if (!isInt(s.level) || s.level < 0 || s.level > 100) err(`hearing.sources.${id}.level must be 0..100`);
    if (typeof s.fromNpc !== "boolean") err(`hearing.sources.${id}.fromNpc must be true or false`);
    if (typeof s.investigateAlways !== "boolean") err(`hearing.sources.${id}.investigateAlways must be true or false`);
    if (s.investigateFromSurface !== undefined && !(isInt(s.investigateFromSurface) && s.investigateFromSurface >= 0)) err(`hearing.sources.${id}.investigateFromSurface must be a non-negative integer`);
  }
  const fs = ["crouch", "sneak", "walk", "run"].map((g) => h.sources[`footstep.${g}`]);
  if (fs.some((s) => !s)) err("hearing.sources needs footstep.crouch, .sneak, .walk and .run");
  else {
    if (fs[0].radius !== 0 || fs[0].level !== 0) err("footstep.crouch must be silent (radius 0, level 0): crouch is the quietest gait");
    for (let i = 1; i < 4; i++) if (!(fs[i].radius > fs[i - 1].radius && fs[i].level >= fs[i - 1].level)) err(`footstep radii must rise crouch < sneak < walk < run`);
    // Owner (2026-12-16): guards do not hear walking from far; that is the design.
    if (fs[2].radius > 2 * cfg.units.unitsPerTile) err("footstep.walk must reach at most 2 tiles");
    if (fs[3].radius > 3 * h.damping.wall) err("footstep.run must not carry through 3 walls");
    // Loop 2 S2: the walk's floor keeps it heard at take-down reach on carpet, while a sneak on the loudest floor stays under it.
    const reachOn = (s, f) => Math.max(trunc(s.radius * f, 1000), s.minRadius ?? 0);
    const factors = Object.values(h.surfaces?.factor ?? { tile: 1000 });
    for (const [id, s] of Object.entries(h.sources)) if (s.minRadius !== undefined && !(isInt(s.minRadius) && s.minRadius >= 0 && s.minRadius <= s.radius)) err(`hearing.sources.${id}.minRadius must be an integer 0..radius`);
    if (Math.min(...factors.map((f) => reachOn(fs[2], f))) < TAKEDOWN_REACH) err(`footstep.walk must reach take-down reach (${TAKEDOWN_REACH} units) on every surface`);
    if (Math.max(...factors.map((f) => reachOn(fs[1], f))) >= TAKEDOWN_REACH) err(`footstep.sneak must stay under take-down reach (${TAKEDOWN_REACH} units) on every surface`);
  }
  const dk = ["wall", "block", "window", "curtain", "closedDoor", "openDoor"];
  for (const k of dk) if (!isInt(h.damping[k]) || h.damping[k] < 0) err(`hearing.damping.${k} must be a non-negative integer`);
  if (!(h.damping.wall >= h.damping.closedDoor && h.damping.closedDoor >= h.damping.openDoor && h.damping.wall >= h.damping.window)) err("hearing.damping: wall >= closedDoor >= openDoor and wall >= window");
  for (const k of ["guard", "captain", "camera", "drone", "civilian"]) {
    const o = h.observers[k];
    if (!o) { err(`hearing.observers.${k} missing`); continue; }
    if (!isInt(o.rangePermille) || o.rangePermille < 0 || o.rangePermille > 2000) err(`hearing.observers.${k}.rangePermille must be 0..2000`);
    if (!isInt(o.investigateLevel) || o.investigateLevel < 0 || o.investigateLevel > 100 || (o.rangePermille > 0 && o.investigateLevel === 0)) err(`hearing.observers.${k}.investigateLevel must be 1..100 for a kind that hears`);
  }
  if (h.observers.camera?.rangePermille !== 0) err("hearing.observers.camera: cameras do not hear");
  const ms = cfg.stages.find((s) => s.id === h.maxStage);
  if (!ms || ms.from >= M) err("hearing.maxStage must be a stage below spotted: hearing never spots");
  if (!(isInt(h.meterPerLevel) && h.meterPerLevel > 0)) err("hearing.meterPerLevel must be a positive integer");
  for (const ex of h.examples ?? []) {
    if (!h.observers[ex.observer] || !h.sources[ex.source]) { err(`hearing example ${ex.id}: unknown observer or source`); continue; }
    for (const k of Object.keys(ex.crossings)) if (!dk.includes(k)) err(`hearing example ${ex.id}: unknown crossing ${k}`);
    const r = hear(ex.observer, ex.source, ex.distanceUnits, ex.crossings);
    if (print) console.log(ex.id, JSON.stringify(r));
    else console.log(`hearing ${ex.id}: ${r.heard ? `level ${r.level}${r.investigate ? ", investigate" : ""}` : "not heard"}`);
    if (JSON.stringify(r) !== JSON.stringify(ex.expect)) err(`hearing example ${ex.id}: ${JSON.stringify(r)} != expect`);
  }
}

if (errors.length) {
  console.error(errors.map((e) => `  - ${e}`).join("\n"));
  process.exit(1);
}
console.log("detection.json ok");
