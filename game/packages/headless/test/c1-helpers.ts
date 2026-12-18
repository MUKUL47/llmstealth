import { World, assetLookupFor } from "@llmstealth/core";
import { Lockable, Solid, Transform, solidCells, solidEdges, spawnMap } from "@llmstealth/gameplay-base";
import { parseMap, validateMap, withEditorInfo, type MapData } from "@llmstealth/schema";
import { readFileSync } from "node:fs";
import { DEFAULT_CONTENT_PLUGINS, loadContent } from "../src/content-host.ts";
import type { PlayStep } from "../src/play.ts";

// Shared by the chapter 1 level tests: the map, its design sidecar (tools/maps/<id>.design.json), the story level
// file, a static occupancy grid and a path planner that turns "go to X, use Y" into tile-centre play steps.

export interface At { x: number; y: number }
export interface RouteDef { id: string; kind: string; to: string; entry?: string; needs: string[]; waypoints: At[] }
export interface Design {
  level: string;
  objective: { entity: string; zone: string };
  exits: string[];
  mission: { objectives: Array<Record<string, unknown>> };
  routes: RouteDef[];
  purposeByAsset: Record<string, string[]>;
  purposeById: Record<string, string[]>;
  [k: string]: unknown;
}

const json = (u: URL) => JSON.parse(readFileSync(u, "utf8"));
export const rawMap = (id: string) => json(new URL(`../../../maps/${id}.json`, import.meta.url));
export const designOf = (id: string): Design => json(new URL(`../../../tools/maps/${id}.design.json`, import.meta.url));
export const storyOf = (id: string) => json(new URL(`../../../../content/story/levels/${id}.json`, import.meta.url));

// The story level file carries ids, stars and the contract; objective params (items, zones, exits) live in the design
// sidecar until the level loader merges them (engine need).
export function missionOf(id: string): Record<string, unknown> {
  const story = storyOf(id);
  const design = designOf(id);
  return {
    schemaVersion: 1,
    id,
    map: id,
    title: story.title,
    objectives: design.mission.objectives,
    stars: story.stars,
    contract: story.contract,
  };
}

const key = (x: number, y: number) => `${x},${y}`;

export function loadStatic(id: string) {
  const r = loadContent();
  if (!r.ok) throw new Error(r.errors.join("\n"));
  const raw = rawMap(id);
  const map: MapData = parseMap(raw);
  const floor = map.floors[0]!;
  const ents = floor.entities!;
  const w = new World(1);
  const host = { registerComponent: (t: never) => w.register(t), registerSystem() {} };
  for (const p of DEFAULT_CONTENT_PLUGINS) if (p.manifest.kind !== "content") p.install(host as never);
  const s = spawnMap(w, map, r.registry, (cid) => w.componentType(cid));
  if (!s.ok) throw new Error(s.errors.join("\n"));
  const lookup = (cid: string) => r.world.componentType(cid);
  const validate = () => validateMap(raw, withEditorInfo(assetLookupFor(r.registry.componentMap(), lookup as never, r.registry.abstractIds()), r.registry));

  const solid = new Set<string>();
  for (const b of floor.blocks) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) solid.add(key(x, y));
  const walls = new Set<string>();
  for (const e of floor.edges ?? []) if ((e.blocks ?? "both") !== "sight")
    for (let i = 0; i < e.len; i++) walls.add(e.axis === "h" ? `h${e.x + i},${e.y}` : `v${e.x},${e.y + i}`);
  const doorUnits = new Map<string, string>();
  s.entities.forEach((eid, i) => {
    const sol = w.get(eid, Solid);
    const ent = ents[i]!;
    if (ent.asset === "door.basic") {
      doorUnits.set(ent.rot % 180 === 0 ? `h${ent.at.x},${ent.at.y}` : `v${ent.at.x},${ent.at.y}`, ent.id!);
      return;
    }
    if (!sol || sol.blocks === "sight" || sol.shape === "circle") return;
    const t = w.get(eid, Transform)!;
    // Wider openable edges (vault door, shutter, gate) count as doors on every unit they cover.
    if (sol.shape === "edge" && w.has(eid, Lockable) && ent.id) {
      for (const [ax, x, y] of solidEdges(t, { ...sol, active: true })) doorUnits.set(`${ax}${x},${y}`, ent.id);
      return;
    }
    for (const [tx, ty] of solidCells(t, sol)) solid.add(key(tx, ty));
    for (const [ax, x, y] of solidEdges(t, sol)) walls.add(`${ax}${x},${y}`);
  });
  const lockedKey = new Map<string, string>();
  for (const [u, did] of doorUnits) {
    const lock = w.get(s.index.get(did)!, Lockable);
    if (lock?.locked) lockedKey.set(u, lock.key);
  }
  const W = map.size.w;
  const H = map.size.h;
  // Angled and curved walls (sixteenths of a tile, arcs already expanded by parseMap): a tile whose centre sits on or
  // just past one is not stood on, and a step whose centre-to-centre line crosses one is a wall.
  const segs = (floor.segments ?? []).filter((g) => g.blocks !== "sight").map((g) => ({ ax: g.a[0] / 16, ay: g.a[1] / 16, bx: g.b[0] / 16, by: g.b[1] / 16 }));
  const near = (px: number, py: number) => segs.some((g) => {
    const dx = g.bx - g.ax;
    const dy = g.by - g.ay;
    const t = Math.max(0, Math.min(1, ((px - g.ax) * dx + (py - g.ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(px - g.ax - t * dx, py - g.ay - t * dy) < 0.35;
  });
  const cross = (x0: number, y0: number, x1: number, y1: number) => segs.some((g) => {
    const side = (ax: number, ay: number, bx: number, by: number, px: number, py: number) => Math.sign((bx - ax) * (py - ay) - (by - ay) * (px - ax));
    return side(x0, y0, x1, y1, g.ax, g.ay) !== side(x0, y0, x1, y1, g.bx, g.by) && side(g.ax, g.ay, g.bx, g.by, x0, y0) !== side(g.ax, g.ay, g.bx, g.by, x1, y1);
  });
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (segs.length && near(x + 0.5, y + 0.5)) solid.add(key(x, y));
      if (cross(x + 0.5, y + 0.5, x + 1.5, y + 0.5)) walls.add(`v${x + 1},${y}`);
      if (cross(x + 0.5, y + 0.5, x + 0.5, y + 1.5)) walls.add(`h${x},${y + 1}`);
    }
  const free = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && !solid.has(key(x, y));
  const steps = (x: number, y: number): Array<[number, number, string]> =>
    [[x + 1, y, `v${x + 1},${y}`], [x - 1, y, `v${x},${y}`], [x, y + 1, `h${x},${y + 1}`], [x, y - 1, `h${x},${y}`]];
  const passable = (edge: string, keys: readonly string[]) => !walls.has(edge) && (!lockedKey.has(edge) || keys.includes(lockedKey.get(edge)!));

  // BFS distances (path tiles) with doors open; locked doors pass only with their key.
  const dist = (from: At, keys: readonly string[] = []) => {
    const d = new Map([[key(from.x, from.y), 0]]);
    const prev = new Map<string, string>();
    const q: At[] = [from];
    for (let i = 0; i < q.length; i++) {
      const { x, y } = q[i]!;
      for (const [nx, ny, edge] of steps(x, y)) {
        const k = key(nx, ny);
        if (!free(nx, ny) || d.has(k) || !passable(edge, keys)) continue;
        d.set(k, d.get(key(x, y))! + 1);
        prev.set(k, key(x, y));
        q.push({ x: nx, y: ny });
      }
    }
    return { d, prev };
  };
  const entAt = (eid: string) => ents.find((e) => e.id === eid)?.at;
  // Tiles to stand on to use an entity: its own tile when free, else free neighbours not behind a wall.
  const useTiles = (eid: string): At[] => {
    const e = ents.find((x) => x.id === eid)!;
    if (e.asset === "stairs.basic") {
      const out: At[] = [];
      // Interact reach is measured to the stairs' anchor tile, so only the two rows nearest it count.
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) if (free(e.at.x + dx, e.at.y + dy)) out.push({ x: e.at.x + dx, y: e.at.y + dy });
      return out;
    }
    const at = e.at;
    if (free(at.x, at.y)) return [at];
    return steps(at.x, at.y).filter(([x, y, edge]) => free(x, y) && !walls.has(edge)).map(([x, y]) => ({ x, y }));
  };
  const pathLen = (from: At, eid: string, keys: readonly string[] = []) => {
    const { d } = dist(from, keys);
    return Math.min(Infinity, ...useTiles(eid).map((t) => d.get(key(t.x, t.y)) ?? Infinity));
  };
  const tilePath = (from: At, goals: At[], keys: readonly string[]): At[] => {
    const { d, prev } = dist(from, keys);
    const best = goals.filter((g) => d.has(key(g.x, g.y))).sort((a, b) => d.get(key(a.x, a.y))! - d.get(key(b.x, b.y))!)[0];
    if (!best) throw new Error(`no path from ${from.x},${from.y} to ${goals.map((g) => key(g.x, g.y)).join(" ")}`);
    const out: At[] = [];
    for (let k: string | undefined = key(best.x, best.y); k; k = prev.get(k)) {
      const [x, y] = k.split(",").map(Number);
      out.unshift({ x: x!, y: y! });
    }
    return out;
  };

  return { raw, map, floor, ents, w, s, validate, solid, walls, doorUnits, lockedKey, free, dist, entAt, useTiles, pathLen, tilePath, W, H, key };
}

export type Static = ReturnType<typeof loadStatic>;

export type Plan =
  | { to: string; mode?: "walk" | "crouch" | "sneak" | "run"; verb?: string; use?: boolean; keys?: string[] }
  | { tile: [number, number]; mode?: "walk" | "crouch" | "sneak" | "run"; keys?: string[] }
  // A watch step (see runRoute) passes through as it is; only runRoute plays it.
  | { raw: PlayStep | WatchStep };

// Turns a plan into play steps: each leg walks the BFS tile path (corners only) to a tile next to the target, then
// leans in a little so the target is in reach and in the facing cone, and uses it.
export function planSteps(st: Static, start: At, plan: readonly Plan[]): PlayStep[] {
  const out: PlayStep[] = [];
  let at = start;
  let keys: string[] = [];
  const walk = (tiles: At[], mode: Plan extends { mode?: infer M } ? M : never) => {
    for (let i = 1; i < tiles.length; i++) {
      const [a, b, c] = [tiles[i - 1]!, tiles[i]!, tiles[i + 1]];
      const turn = !c || (c.x - b.x !== b.x - a.x) || (c.y - b.y !== b.y - a.y);
      if (turn) out.push({ go: [b.x + 0.5, b.y + 0.5], ...(mode ? { mode } : {}) } as PlayStep);
    }
  };
  for (const p of plan) {
    if ("raw" in p) { out.push(p.raw as PlayStep); continue; }
    if (p.keys) keys = [...keys, ...p.keys];
    if ("tile" in p) {
      const tiles = st.tilePath(at, [{ x: p.tile[0], y: p.tile[1] }], keys);
      walk(tiles, p.mode as never);
      at = tiles.at(-1)!;
      continue;
    }
    const e = st.ents.find((x) => x.id === p.to)!;
    const tiles = st.tilePath(at, st.useTiles(p.to), keys);
    // Standing on a walk-over target leaves its direction to arrival jitter and the interact cone can miss it, so the
    // use is made from the tile before, leaning in.
    if (p.use !== false && e.asset !== "stairs.basic" && tiles.length > 1 && tiles.at(-1)!.x === e.at.x && tiles.at(-1)!.y === e.at.y) tiles.pop();
    walk(tiles, p.mode as never);
    at = tiles.at(-1)!;
    if (p.use === false) continue;
    const own = e.at.x === at.x && e.at.y === at.y;
    if (!own && st.ents.find((x) => x.id === p.to)!.asset !== "stairs.basic") {
      const dx = Math.sign(e.at.x - at.x) * 0.1;
      const dy = Math.sign(e.at.y - at.y) * 0.1;
      out.push({ go: [at.x + 0.5 + dx, at.y + 0.5 + dy], ...(p.mode ? { mode: p.mode } : {}) } as PlayStep);
      out.push({ use: p.to, ...(p.verb ? { verb: p.verb } : {}) });
      out.push({ go: [at.x + 0.5, at.y + 0.5], ...(p.mode ? { mode: p.mode } : {}) } as PlayStep);
    } else out.push({ use: p.to, ...(p.verb ? { verb: p.verb } : {}) });
  }
  return out;
}

// Applies the sidecar's circuits and fuse boxes to a live session: the map cannot carry per-entity circuit membership
// or a fuse box yet (engine need), so the stand-in entities get the components here.
export function wireCircuits(
  session: { world: import("@llmstealth/core").World; byName(n: string): number | undefined },
  design: Design,
  types: { Fuse: never; Circuit: never; Interactable: never; Light: never },
): void {
  const w = session.world as unknown as {
    add(e: number, t: unknown, v?: unknown): unknown;
    get(e: number, t: unknown): Record<string, unknown> | undefined;
  };
  for (const c of (design.circuits ?? []) as Array<{ id: string; members: string[] }>)
    for (const m of c.members) {
      const e = session.byName(m);
      if (e === undefined) throw new Error(`circuit ${c.id}: no entity ${m}`);
      const light = w.get(e, types.Light);
      w.add(e, types.Circuit, { id: c.id, powered: true, lightOn: light ? light.on : true });
    }
  for (const f of (design.fuseBoxes ?? []) as Array<{ standIn: string; circuit: string; interactable: string[] }>) {
    const e = session.byName(f.standIn);
    if (e === undefined) throw new Error(`fuse box: no entity ${f.standIn}`);
    w.add(e, types.Fuse, { circuit: f.circuit, powered: true });
    w.get(e, types.Interactable)!.actions = [...f.interactable];
  }
}

// A wait a player makes while watching a guard through a vantage (glass, a door peek): stand still until the named
// NPC is inside the tile rect [x0, y0, x1, y1] (inclusive), then go on. `max` ticks without it fails the run. Used
// only where the level gives a view of that rect from where the player stands; the route-slack test shifts it by
// growing the rect one tile (going about 0.5 s early) and by a 10-tick late start.
// `face` also waits for the NPC to face that way (Transform.rot, 0 = east), for a guard who sits still and turns.
// `and` adds more conditions that must all hold on the same tick: another guard in his rect (two loops that must line
// up), or `gone`, an entity the clock has removed (the van that has driven off).
export interface WatchCond { npc: string; in: [number, number, number, number]; face?: number }
export interface GoneCond { gone: string }
export interface WatchStep { until: WatchCond & { and?: Array<WatchCond | GoneCond> }; max: number; mode?: "walk" | "crouch" | "sneak" | "run" }
export type RouteStep = PlayStep | WatchStep;
export const isWatch = (s: RouteStep): s is WatchStep => "until" in s;

export function runRoute(
  s: import("../src/play.ts").PlaySession,
  steps: readonly RouteStep[],
  run: (s: import("../src/play.ts").PlaySession, steps: readonly PlayStep[]) => { ok: boolean; error?: string; caught?: boolean },
  types: { Transform: never },
): { ok: boolean; error?: string } {
  let chunk: PlayStep[] = [];
  const flush = () => {
    const r = chunk.length ? run(s, chunk) : { ok: true };
    chunk = [];
    return r;
  };
  for (const st of steps) {
    if (!isWatch(st)) {
      chunk.push(st);
      continue;
    }
    const r = flush();
    if (!r.ok) return r;
    const conds = [st.until, ...(st.until.and ?? []).filter((c): c is WatchCond => "npc" in c)];
    const gone = (st.until.and ?? []).flatMap((c) => ("gone" in c ? [c.gone] : []));
    const npcs: number[] = [];
    for (const c of conds) {
      const npc = s.byName(c.npc);
      if (npc === undefined) return { ok: false, error: `no npc ${c.npc}` };
      npcs.push(npc);
    }
    const isGone = (id: string) => {
      const e = s.byName(id);
      return e === undefined || !s.world.isAlive(e);
    };
    const inside = (c: WatchCond, npc: number) => {
      const t = (s.world as unknown as { get(e: number, t: unknown): { x: number; y: number; rot: number } }).get(npc, types.Transform);
      const [x0, y0, x1, y1] = c.in;
      const tx = Math.floor(t.x);
      const ty = Math.floor(t.y);
      return tx >= x0 && tx <= x1 && ty >= y0 && ty <= y1 && (c.face === undefined || t.rot === c.face);
    };
    const from = s.events.length;
    let met = false;
    for (let i = 0; i < st.max && !met; i++) {
      if (conds.every((c, k) => inside(c, npcs[k]!)) && gone.every(isGone)) met = true;
      else {
        s.command("move", { ix: 0, iy: 0, mode: st.mode ?? "crouch" });
        s.sched.step();
      }
      if (s.events.slice(from).some((e) => e.type === "caught" && (e.payload as { target?: number }).target === s.player)) return { ok: false, error: "caught while watching" };
    }
    if (!met) return { ok: false, error: [...conds.map((c) => `${c.npc} in ${c.in.join(",")}`), ...gone.map((g) => `${g} gone`)].join(" and ") + " never held" };
  }
  return flush();
}

// The route-slack variants of a route: base, every wait and every watch shifted by about 0.5 s each way, and a
// 10-tick stand before the first move.
export function slackVariants(steps: readonly RouteStep[], shift = 10): Array<{ name: string; steps: RouteStep[] }> {
  const out: Array<{ name: string; steps: RouteStep[] }> = [{ name: "base", steps: [...steps] }];
  steps.forEach((s, i) => {
    if ("wait" in s) {
      for (const d of [-shift, shift]) out.push({ name: `wait#${i}${d > 0 ? "+" : ""}${d}`, steps: steps.map((x, j) => (j === i ? { ...s, wait: Math.max(0, s.wait + d) } : x)) });
    } else if (isWatch(s)) {
      const [x0, y0, x1, y1] = s.until.in;
      out.push({ name: `watch#${i}-early`, steps: steps.map((x, j) => (j === i ? { ...s, until: { ...s.until, in: [x0 - 1, y0 - 1, x1 + 1, y1 + 1] as [number, number, number, number] } } : x)) });
      out.push({ name: `watch#${i}+${shift}`, steps: steps.flatMap((x, j) => (j === i ? [x, { wait: shift, mode: s.mode ?? "crouch" } as PlayStep] : [x])) });
    }
  });
  out.push({ name: `late-start+${shift}`, steps: [{ wait: shift }, ...steps] });
  return out;
}
