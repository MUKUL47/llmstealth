import { World, assetLookupFor } from "@llmstealth/core";
import { Light, Lockable, Pickup, Role, Routine, Solid, Switch, Transform, solidCells, solidEdges, spawnMap } from "@llmstealth/gameplay-base";
import { buildZoneLookup, parseMap, validateMap, withEditorInfo, type MapData } from "@llmstealth/schema";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { DEFAULT_CONTENT_PLUGINS, loadContent } from "../src/content-host.ts";

const raw = () => JSON.parse(readFileSync(new URL("../../../maps/harbour-full.json", import.meta.url), "utf8"));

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
    expect(ents.filter((e) => e.asset === "stairs.basic").map((e) => e.id)).toEqual(["exit-stair"]);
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
    for (const z of floor.zones!) expect(["office", "corridor", "server", "lounge", "storage", "stairwell"]).toContain(z.kind);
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
});
