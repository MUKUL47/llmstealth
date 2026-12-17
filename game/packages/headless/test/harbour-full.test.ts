import { World, assetLookupFor } from "@llmstealth/core";
import { Light, Lockable, Pickup, Role, Routine, Solid, Switch, Transform, solidCells, solidEdges, spawnMap } from "@llmstealth/gameplay-base";
import { buildZoneLookup, parseMap, validateMap, withEditorInfo, type MapData } from "@llmstealth/schema";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { DEFAULT_CONTENT_PLUGINS, loadContent } from "../src/content-host.ts";

const raw = () => JSON.parse(readFileSync(new URL("../../../maps/harbour-full.json", import.meta.url), "utf8"));

// Level-design data the map schema cannot hold yet (devices, circuits, lures, routes); see the file's "about".
interface At { x: number; y: number }
interface Design {
  objective: { entity: string; zone: string };
  exits: string[];
  circuits: Array<{ id: string; members: string[] }>;
  fuseBoxes: Array<{ id: string; at: At; circuit: string; interactable: string[] }>;
  devices: Array<{ id: string; kind: string; at: At; standIn?: string; interactable: string[]; circuit?: string }>;
  pickups: Array<{ id: string; item: string; kind: string; at: At; interactable: string[] }>;
  lures: Array<{ source: string; for: string; opens: string; hide: string }>;
  keyHints: Array<{ key: string; notes: string[] }>;
  routes: Array<{ id: string; kind: string; to: string; entry?: string; needs: string[]; lures: string[]; waypoints: At[] }>;
  onObjective: { changes: Array<{ kind: string; guard?: string; at?: At; group?: string }> };
}
const design: Design = JSON.parse(readFileSync(new URL("../../../tools/maps/harbour-full.design.json", import.meta.url), "utf8"));
interface DeviceSpec { triggerVerb: string; resetVerb: string; needsPower: boolean }
const distractions: { engine: { devices: Record<string, DeviceSpec>; throwables: Record<string, unknown> } } = JSON.parse(
  readFileSync(new URL("../../../../content/design/distractions.json", import.meta.url), "utf8"),
);

describe("maps/harbour-full.json (the 48x32 full floor)", () => {
  const r = loadContent();
  if (!r.ok) throw new Error(r.errors.join("\n"));
  const lookup = (id: string) => r.world.componentType(id);
  const map: MapData = parseMap(raw());
  const floor = map.floors[0]!;
  const ents = floor.entities!;

  const w = new World(1);
  const host = { registerComponent: (t: never) => w.register(t), registerSystem() {} };
  for (const p of DEFAULT_CONTENT_PLUGINS) if (p.manifest.kind !== "content") p.install(host as never);
  const s = spawnMap(w, map, r.registry, (id) => w.componentType(id));
  if (!s.ok) throw new Error(s.errors.join("\n"));
  const byId = (id: string) => s.index.get(id)!;

  it("validates with editor placement rules and no warnings", () => {
    const find = withEditorInfo(assetLookupFor(r.registry.componentMap(), lookup as never, r.registry.abstractIds()), r.registry);
    const v = validateMap(raw(), find);
    expect(v.ok ? v.warnings : v.errors).toEqual([]);
  });

  it("spawns every entity, with 7 patrolling or posted guards, a captain and 5 civilians", () => {
    expect(map.size).toEqual({ w: 48, h: 32 });
    expect(s.entities).toHaveLength(ents.length);
    const roles = s.entities.map((e) => w.get(e, Role)?.kind).filter((k) => k !== undefined);
    expect(roles.filter((k) => k === "guard")).toHaveLength(7);
    expect(roles.filter((k) => k === "captain")).toHaveLength(1);
    expect(roles.filter((k) => k === "civilian")).toHaveLength(5);
    expect(ents.filter((e) => e.asset === "player.spawn")).toHaveLength(1);
    expect(ents.filter((e) => e.asset === "stairs.basic").map((e) => e.id).sort()).toEqual([...design.exits].sort());
    for (const route of map.routes!) expect(ents.some((e) => e.overrides?.["routine.route"] === route.id), route.id).toBe(true);
    expect(w.get(byId("guard-north"), Routine)).toEqual({ route: "r-north" });
  });

  it("locks two areas, each with its keycard placed elsewhere on the floor", () => {
    const zoneAt = buildZoneLookup(map).zoneAt;
    const locked = ents.filter((e) => e.asset === "door.basic" && w.get(byId(e.id!), Lockable)?.locked);
    expect(locked.map((e) => e.id)).toEqual(["door-exec", "door-server"]);
    for (const d of locked) {
      const lock = w.get(byId(d.id!), Lockable)!;
      const card = ents.find((e) => e.asset === "keycard.basic" && w.get(byId(e.id!), Pickup)?.item === lock.key);
      expect(card, d.id).toBeDefined();
      // The key must not sit behind the door it opens: the restricted side of the gap.
      const sides = d.rot % 180 === 0 ? [zoneAt(0, d.at.x, d.at.y - 1), zoneAt(0, d.at.x, d.at.y)] : [zoneAt(0, d.at.x - 1, d.at.y), zoneAt(0, d.at.x, d.at.y)];
      const behind = floor.zones!.filter((z) => sides.includes(z.id) && z.access === "restricted");
      expect(behind, d.id).toHaveLength(1);
      expect(zoneAt(0, card!.at.x, card!.at.y), d.id).not.toBe(behind[0]!.id);
    }
  });

  it("switches each light group from a switch that exists", () => {
    const groups = new Set(s.entities.map((e) => w.get(e, Switch)?.group).filter((g) => g));
    for (const e of s.entities) {
      const g = w.get(e, Light)?.group;
      if (g) expect(groups.has(g), g).toBe(true);
    }
    expect(groups.size).toBeGreaterThanOrEqual(2);
  });

  // Tile solids, edge walls and edge solids as the occupancy grid would see them for movement. Doors count as passable,
  // since the reachability question is "can the level be walked once doors are opened".
  const solidTiles = new Map<string, number>();
  for (const b of floor.blocks) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) solidTiles.set(`${x},${y}`, -1);
  const blockedEdges = new Set<string>();
  for (const e of floor.edges ?? []) if ((e.blocks ?? "both") !== "sight")
    for (let i = 0; i < e.len; i++) blockedEdges.add(e.axis === "h" ? `h${e.x + i},${e.y}` : `v${e.x},${e.y + i}`);
  s.entities.forEach((id, i) => {
    const sol = w.get(id, Solid);
    if (!sol || !sol.active || sol.blocks === "sight" || sol.shape === "circle") return;
    const t = w.get(id, Transform)!;
    for (const [tx, ty] of solidCells(t, sol)) solidTiles.set(`${tx},${ty}`, i);
    if (ents[i]!.asset !== "door.basic") for (const [ax, x, y] of solidEdges(t, sol)) blockedEdges.add(`${ax}${x},${y}`);
  });
  const key = (x: number, y: number) => `${x},${y}`;
  const flood = (x0: number, y0: number) => {
    const reached = new Set([key(x0, y0)]);
    const queue = [[x0, y0] as const];
    while (queue.length > 0) {
      const [x, y] = queue.pop()!;
      const steps: Array<[number, number, string]> = [[x + 1, y, `v${x + 1},${y}`], [x - 1, y, `v${x},${y}`], [x, y + 1, `h${x},${y + 1}`], [x, y - 1, `h${x},${y}`]];
      for (const [nx, ny, edge] of steps) {
        if (nx < 0 || ny < 0 || nx >= map.size.w || ny >= map.size.h || blockedEdges.has(edge) || solidTiles.has(key(nx, ny)) || reached.has(key(nx, ny))) continue;
        reached.add(key(nx, ny));
        queue.push([nx, ny]);
      }
    }
    return reached;
  };

  it("has no overlapping tile solids and keeps both sides of every door gap free", () => {
    const seen = new Map<string, number>();
    s.entities.forEach((id, i) => {
      const sol = w.get(id, Solid);
      if (!sol || sol.shape !== "tiles") return;
      for (const [tx, ty] of solidCells(w.get(id, Transform)!, sol)) {
        const k = key(tx, ty);
        expect(seen.get(k), `${ents[i]!.asset} at ${k} overlaps entity ${seen.get(k)}`).toBeUndefined();
        expect(tx >= 0 && ty >= 0 && tx < map.size.w && ty < map.size.h, `${ents[i]!.asset} leaves the map at ${k}`).toBe(true);
        seen.set(k, i);
      }
    });
    for (const e of ents.filter((x) => x.asset === "door.basic")) {
      const { x, y } = e.at;
      const sides = e.rot % 180 === 0 ? [[x, y - 1], [x, y]] : [[x - 1, y], [x, y]];
      for (const [tx, ty] of sides) expect(solidTiles.has(key(tx!, ty!)), `door ${e.id} side ${tx},${ty}`).toBe(false);
    }
  });

  it("can walk from the player start to every free tile, and NPCs and waypoints stand on free tiles", () => {
    const start = ents.find((e) => e.id === "player-start")!.at;
    const reached = flood(start.x, start.y);
    const free: string[] = [];
    for (let y = 0; y < map.size.h; y++) for (let x = 0; x < map.size.w; x++) if (!solidTiles.has(key(x, y))) free.push(key(x, y));
    expect(free.filter((k) => !reached.has(k))).toEqual([]);
    for (const e of ents.filter((x) => x.asset === "guard.basic" || x.asset === "civilian.basic")) expect(solidTiles.has(key(e.at.x, e.at.y)), e.id).toBe(false);
    for (const wp of map.routes!.flatMap((rt) => rt.waypoints)) expect(solidTiles.has(key(wp.at.x, wp.at.y)), `${wp.at.x},${wp.at.y}`).toBe(false);
  });

  it("connects every patrol route waypoint to the next one (and the loop back to the start)", () => {
    for (const rt of map.routes!) {
      const pts = rt.waypoints.map((p) => p.at);
      const legs = rt.mode === "loop" ? pts.map((p, i) => [p, pts[(i + 1) % pts.length]!]) : pts.slice(1).map((p, i) => [pts[i]!, p]);
      for (const [a, b] of legs) expect(flood(a!.x, a!.y).has(key(b!.x, b!.y)), `${rt.id} ${a!.x},${a!.y} -> ${b!.x},${b!.y}`).toBe(true);
    }
  });

  it("gives every room a zone with an art kind and every non-corridor room a tall sight blocker", () => {
    const zoneAt = buildZoneLookup(map).zoneAt;
    for (const z of floor.zones!) expect(["office", "corridor", "server", "lounge", "lobby", "restroom", "storage", "stairwell"]).toContain(z.kind);
    for (const room of floor.rooms) {
      const zone = floor.zones!.find((z) => z.id === zoneAt(0, room.rect.x, room.rect.y))!;
      if (zone.kind === "corridor") continue;
      const tall = s.entities.some((id, i) => {
        const sol = w.get(id, Solid);
        const at = ents[i]!.at;
        return sol?.blocks === "both" && ents[i]!.asset !== "door.basic" && zoneAt(0, at.x, at.y) === zone.id;
      });
      expect(tall, room.id).toBe(true);
    }
  });

  // ---- PATTERNS checks (team/design/mission-study/PATTERNS.md). Path tiles = BFS steps with doors open.
  const dist = (x0: number, y0: number, blocked: Set<string> = blockedEdges) => {
    const d = new Map([[key(x0, y0), 0]]);
    const queue: Array<readonly [number, number]> = [[x0, y0]];
    for (let i = 0; i < queue.length; i++) {
      const [x, y] = queue[i]!;
      const steps: Array<[number, number, string]> = [[x + 1, y, `v${x + 1},${y}`], [x - 1, y, `v${x},${y}`], [x, y + 1, `h${x},${y + 1}`], [x, y - 1, `h${x},${y}`]];
      for (const [nx, ny, edge] of steps) {
        if (nx < 0 || ny < 0 || nx >= map.size.w || ny >= map.size.h || blocked.has(edge) || solidTiles.has(key(nx, ny)) || d.has(key(nx, ny))) continue;
        d.set(key(nx, ny), d.get(key(x, y))! + 1);
        queue.push([nx, ny]);
      }
    }
    return d;
  };
  // Tiles an actor stands on to use something at `at`: the tile itself if free, else a free neighbour not behind a wall.
  const useTiles = (at: At): At[] => {
    if (!solidTiles.has(key(at.x, at.y))) return [at];
    const n: Array<[number, number, string]> = [[at.x + 1, at.y, `v${at.x + 1},${at.y}`], [at.x - 1, at.y, `v${at.x},${at.y}`], [at.x, at.y + 1, `h${at.x},${at.y + 1}`], [at.x, at.y - 1, `h${at.x},${at.y}`]];
    return n.filter(([x, y, e]) => !blockedEdges.has(e) && !solidTiles.has(key(x, y))).map(([x, y]) => ({ x, y }));
  };
  const pathTo = (from: At, to: At) => Math.min(Infinity, ...useTiles(to).map((t) => dist(from.x, from.y).get(key(t.x, t.y)) ?? Infinity));
  const entAt = (id: string) => ents.find((e) => e.id === id)?.at;
  const placeOf = (id: string): At | undefined =>
    entAt(id) ?? design.devices.find((d) => d.id === id)?.at ?? design.fuseBoxes.find((f) => f.id === id)?.at;
  const start = () => ents.find((e) => e.id === "player-start")!.at;

  it("has at least 2 exits, each reachable from the player start (R-EX1)", () => {
    expect(design.exits.length).toBeGreaterThanOrEqual(2);
    for (const id of design.exits) {
      const e = ents.find((x) => x.id === id);
      expect(e?.asset, id).toBe("stairs.basic");
      expect(pathTo(start(), e!.at), id).toBeLessThan(Infinity);
    }
  });

  it("gives every device its trigger and reset verbs, and a circuit with one fuse box when it needs power", () => {
    const members = new Map(design.circuits.flatMap((c) => c.members.map((m) => [m, c.id] as const)));
    for (const c of design.circuits) {
      expect(design.fuseBoxes.filter((f) => f.circuit === c.id), c.id).toHaveLength(1);
      for (const m of c.members) expect(placeOf(m), `${c.id} member ${m}`).toBeDefined();
    }
    for (const f of design.fuseBoxes) {
      expect(f.interactable, f.id).toEqual(["cut", "restore"]);
      expect(pathTo(start(), f.at), f.id).toBeLessThan(Infinity);
    }
    for (const d of design.devices) {
      const spec = distractions.engine.devices[d.kind];
      expect(spec, d.id).toBeDefined();
      expect(d.interactable, d.id).toEqual([spec!.triggerVerb, spec!.resetVerb]);
      if (spec!.needsPower) expect(d.circuit !== undefined && members.get(d.id) === d.circuit, `${d.id} circuit`).toBe(true);
      if (d.standIn) expect(entAt(d.standIn), d.id).toEqual(d.at);
      expect(pathTo(start(), d.at), `${d.id} can be reached`).toBeLessThan(Infinity);
    }
  });

  it("places coins and cans as takeable gadget pickups outside the objective room (D-2)", () => {
    const zoneAt = buildZoneLookup(map).zoneAt;
    for (const p of design.pickups) {
      expect(Object.keys(distractions.engine.throwables), p.id).toContain(p.item);
      expect([p.kind, p.interactable], p.id).toEqual(["gadget", ["take"]]);
      expect(zoneAt(0, p.at.x, p.at.y), p.id).not.toBe(design.objective.zone);
      expect(pathTo(start(), p.at), p.id).toBeLessThan(Infinity);
    }
  });

  it("gives every guard 1-3 lures 4-8 path tiles from its post or pauses, each with a hiding spot within 8 (D-1, D-3, C-3)", () => {
    const guards = s.entities.map((e, i) => [ents[i]!, w.get(e, Role)?.kind] as const).filter(([, k]) => k === "guard");
    for (const [g] of guards) {
      const route = map.routes!.find((rt) => rt.id === g.overrides?.["routine.route"]);
      const paused = route?.waypoints.filter((p) => (p.pause ?? 0) > 0).map((p) => p.at);
      const anchors = paused?.length ? paused : route ? route.waypoints.map((p) => p.at) : [g.at];
      const lures = design.lures.filter((l) => l.for === g.id);
      expect(lures.length, g.id!).toBeGreaterThanOrEqual(1);
      expect(lures.length, g.id!).toBeLessThanOrEqual(3);
      for (const l of lures) {
        const at = placeOf(l.source)!;
        expect(at, l.source).toBeDefined();
        const d = Math.min(...anchors.map((a) => pathTo(a, at)));
        expect(d >= 4 && d <= 8, `${l.source} is ${d} path tiles from ${g.id}`).toBe(true);
        expect(ents.find((e) => e.id === l.hide)?.asset, l.hide).toBe("cabinet.hide");
        const h = Math.min(...useTiles(at).map((t) => pathTo(t, entAt(l.hide)!)));
        expect(h, `${l.hide} is ${h} path tiles from ${l.source}`).toBeLessThanOrEqual(8);
        expect(ents.some((e) => e.id === l.opens), l.opens).toBe(true);
      }
    }
  });

  it("puts a light control in every lit work room: a switch for its lamps or a fuse circuit (L-2)", () => {
    const zoneAt = buildZoneLookup(map).zoneAt;
    const onCircuit = new Set(design.circuits.flatMap((c) => c.members));
    const switched = new Set(s.entities.map((e) => w.get(e, Switch)?.group).filter((g) => g));
    for (const z of floor.zones!.filter((x) => !["corridor", "stairwell", "lobby"].includes(x.kind!))) {
      const lamps = ents.filter((e) => e.asset === "lamp.ceiling" && zoneAt(0, e.at.x, e.at.y) === z.id);
      const controlled = lamps.every((l) => switched.has(String(l.overrides?.["light.group"] ?? "")) || onCircuit.has(l.id!));
      expect(controlled, z.id).toBe(true);
    }
    for (const g of switched) expect(ents.some((e) => e.asset === "lamp.ceiling" && e.overrides?.["light.group"] === g), `switch group ${g}`).toBe(true);
  });

  it("hints every keycard from a readable note (I-2)", () => {
    for (const lock of ents.filter((e) => e.asset === "door.basic" && e.overrides?.["lockable.key"])) {
      const hint = design.keyHints.find((h) => h.key === lock.overrides!["lockable.key"]);
      expect(hint?.notes.length, lock.id).toBeGreaterThanOrEqual(1);
      for (const n of hint!.notes) expect(ents.find((e) => e.id === n)?.asset, n).toBe("note.readable");
    }
  });

  // Locked doors stay shut unless the route carries their key.
  const doorUnit = (d: { at: At; rot: number }) => (d.rot % 180 === 0 ? `h${d.at.x},${d.at.y}` : `v${d.at.x},${d.at.y}`);
  const walk = (rt: Design["routes"][number]) => {
    const blocked = new Set(blockedEdges);
    for (const d of ents.filter((e) => e.asset === "door.basic" && e.overrides?.["lockable.locked"] && !rt.needs.includes(String(e.overrides["lockable.key"]))))
      blocked.add(doorUnit(d));
    let total = 0;
    for (let i = 1; i < rt.waypoints.length; i++) {
      const [a, b] = [rt.waypoints[i - 1]!, rt.waypoints[i]!];
      total += dist(a.x, a.y, blocked).get(key(b.x, b.y)) ?? Infinity;
    }
    return total;
  };
  const near = (p: At, id: string) => {
    const e = ents.find((x) => x.id === id)!;
    const sol = w.get(byId(id), Solid);
    const cells = e.asset === "stairs.basic" ? [0, 1, 2].flatMap((dy) => [[e.at.x, e.at.y + dy], [e.at.x + 1, e.at.y + dy]])
      : sol && sol.shape === "tiles" ? solidCells(w.get(byId(id), Transform)!, sol) : [[e.at.x, e.at.y]];
    return cells.some(([x, y]) => Math.abs(x! - p.x) + Math.abs(y! - p.y) <= 1);
  };

  it("walks the quiet, clever and loud routes to the objective through 2+ entries, and 2+ escapes to different exits (RT-1, RT-2)", () => {
    const toObj = design.routes.filter((r) => r.to === "objective");
    expect(new Set(toObj.map((r) => r.kind))).toEqual(new Set(["quiet", "clever", "loud"]));
    expect(new Set(toObj.map((r) => r.entry)).size).toBeGreaterThanOrEqual(2);
    for (const rt of toObj) {
      expect(rt.waypoints[0], rt.id).toEqual(start());
      expect(near(rt.waypoints.at(-1)!, design.objective.entity), rt.id).toBe(true);
      expect(walk(rt), rt.id).toBeLessThan(Infinity);
      const entry = doorUnit(ents.find((e) => e.id === rt.entry)!);
      const crosses = rt.waypoints.slice(1).some((p, i) => {
        const q = rt.waypoints[i]!;
        const unit = p.x === q.x ? `h${p.x},${Math.max(p.y, q.y)}` : `v${Math.max(p.x, q.x)},${p.y}`;
        return Math.abs(p.x - q.x) + Math.abs(p.y - q.y) === 1 && unit === entry;
      });
      expect(crosses, `${rt.id} steps through ${rt.entry}`).toBe(true);
      for (const l of rt.lures) expect(placeOf(l), l).toBeDefined();
    }
    const escapes = design.routes.filter((r) => r.kind === "escape");
    expect(new Set(escapes.map((r) => r.to)).size).toBeGreaterThanOrEqual(2);
    for (const rt of escapes) {
      expect(near(rt.waypoints[0]!, design.objective.entity), rt.id).toBe(true);
      expect(near(rt.waypoints.at(-1)!, rt.to), rt.id).toBe(true);
      expect(walk(rt), rt.id).toBeLessThan(Infinity);
    }
  });

  it("changes the way out once the objective is taken (RT-3)", () => {
    const changes = design.onObjective.changes;
    expect(changes.length).toBeGreaterThanOrEqual(1);
    for (const c of changes) {
      if (c.kind === "guard_post") {
        expect(ents.some((e) => e.id === c.guard), c.guard).toBe(true);
        expect(pathTo(start(), c.at!), "new post is on the floor").toBeLessThan(Infinity);
      }
      if (c.kind === "lights_on") expect(ents.some((e) => e.overrides?.["light.group"] === c.group), c.group).toBe(true);
    }
  });
});
