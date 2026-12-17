import { World, assetLookupFor } from "@llmstealth/core";
import { Interactable, Light, Lockable, Pickup, Routine, Solid, Switch, Transform, solidCells, solidEdges, spawnMap } from "@llmstealth/gameplay-base";
import { buildZoneLookup, parseMap, validateMap, withEditorInfo, type MapData } from "@llmstealth/schema";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { DEFAULT_CONTENT_PLUGINS, loadContent } from "../src/content-host.ts";

const raw = () => JSON.parse(readFileSync(new URL("../../../maps/harbour-4.json", import.meta.url), "utf8"));

describe("maps/harbour-4.json (feel target C04.F1 as an engine map)", () => {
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

  it("spawns every entity with the expected counts per asset", () => {
    expect(s.entities).toHaveLength(ents.length);
    const count = (a: string) => ents.filter((e) => e.asset === a).length;
    expect({
      door: count("door.basic"),
      guard: count("guard.basic"),
      civilian: count("civilian.basic"),
      lamp: count("lamp.ceiling"),
      spawn: count("player.spawn"),
      keycard: count("keycard.basic"),
      switch: count("light.switch"),
      cabinet: count("cabinet.hide"),
      stairs: count("stairs.basic"),
      desk: count("desk.basic") + count("desk.monitor"),
      chair: count("chair.basic"),
      partition: count("partition.panel"),
      bin: count("bin.waste"),
      rack: count("server.rack"),
      document: count("document.basic"),
      note: count("note.readable"),
      terminal: count("terminal.log"),
    }).toEqual({ door: 10, guard: 2, civilian: 1, lamp: 13, spawn: 1, keycard: 1, switch: 1, cabinet: 3, stairs: 1, desk: 12, chair: 18, partition: 6, bin: 6, rack: 5, document: 1, note: 7, terminal: 1 });
    expect(w.get(byId("guard-patrol"), Routine)).toEqual({ route: "r-corridor" });
  });

  it("locks the manager door with the keycard's key and switches the manager lamps as one group, off at start", () => {
    const key = w.get(byId("keycard-manager"), Pickup)!;
    expect(w.get(byId("door-manager"), Lockable)).toMatchObject({ locked: true, key: key.item });
    expect(key.kind).toBe("key");
    const group = w.get(byId("switch-manager"), Switch)!.group;
    const lamps = s.entities.filter((e) => w.get(e, Light)?.group === group && ents[s.entities.indexOf(e)]!.asset === "lamp.ceiling");
    expect(lamps).toHaveLength(2);
    for (const e of lamps) expect(w.get(e, Light)!.on).toBe(false);
    // F28: the side door starts ajar, the signalled risky way past the desk guard; F1/peek: the first door is shut.
    expect(w.get(byId("door-manager-side"), Solid)).toMatchObject({ active: false });
    expect(w.get(byId("door-open-plan-w"), Solid)).toMatchObject({ active: true });
    expect(w.get(byId("door-manager-side"), Lockable)!.locked).toBe(false);
  });

  it("places the mission content of content/story/missions/harbour-4.json under the story's ids", () => {
    const story = JSON.parse(readFileSync(new URL("../../../../content/story/missions/harbour-4.json", import.meta.url), "utf8"));
    for (const p of story.props as Array<{ id: string }>) expect(w.get(byId(p.id), Interactable)?.actions, p.id).toEqual(["read"]);
    const book = w.get(byId("stub-book"), Pickup)!;
    expect(book).toEqual({ item: "stub-book", kind: "document" });
    const objective = (id: string) => (story.objectives as Array<{ id: string; params: Record<string, string> }>).find((o) => o.id === id)!.params;
    expect(objective("take-stub-book").item).toBe(book.item);
    const zoneAt = buildZoneLookup(map).zoneAt;
    expect(zoneAt(0, 20, 2)).toBe(objective("take-stub-book").zone);
    const terminal = objective("read-backup-log");
    expect(w.get(byId(terminal.target!), Interactable)!.actions[0]).toBe("read");
    expect(zoneAt(0, 20, 10)).toBe(terminal.zone);
    const exit = ents.find((e) => e.id === objective("escape").target)!;
    expect(r.registry.get(exit.asset)!.tags).toContain("exit");
    expect(zoneAt(0, exit.at.x, exit.at.y)).toBe(objective("escape").zone);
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

  it("has no overlapping tile solids and keeps both sides of every door gap free", () => {
    const seen = new Map<string, number>();
    s.entities.forEach((id, i) => {
      const sol = w.get(id, Solid);
      if (!sol || sol.shape !== "tiles") return;
      for (const [tx, ty] of solidCells(w.get(id, Transform)!, sol)) {
        const k = `${tx},${ty}`;
        expect(seen.get(k), `${ents[i]!.asset} at ${k} overlaps entity ${seen.get(k)}`).toBeUndefined();
        expect(tx >= 0 && ty >= 0 && tx < map.size.w && ty < map.size.h, `${ents[i]!.asset} leaves the map at ${k}`).toBe(true);
        seen.set(k, i);
      }
    });
    for (const e of ents.filter((x) => x.asset === "door.basic")) {
      const { x, y } = e.at;
      const sides = e.rot % 180 === 0 ? [[x, y - 1], [x, y]] : [[x - 1, y], [x, y]];
      for (const [tx, ty] of sides) expect(solidTiles.has(`${tx},${ty}`), `door ${e.id} side ${tx},${ty}`).toBe(false);
    }
  });

  it("can walk from the player start to every free tile, and starts and waypoints stand on free tiles", () => {
    const start = ents.find((e) => e.id === "player-start")!.at;
    const key = (x: number, y: number) => `${x},${y}`;
    const reached = new Set([key(start.x, start.y)]);
    const queue = [[start.x, start.y] as const];
    while (queue.length > 0) {
      const [x, y] = queue.pop()!;
      const steps: Array<[number, number, string]> = [[x + 1, y, `v${x + 1},${y}`], [x - 1, y, `v${x},${y}`], [x, y + 1, `h${x},${y + 1}`], [x, y - 1, `h${x},${y}`]];
      for (const [nx, ny, edge] of steps) {
        if (nx < 0 || ny < 0 || nx >= map.size.w || ny >= map.size.h || blockedEdges.has(edge) || solidTiles.has(key(nx, ny)) || reached.has(key(nx, ny))) continue;
        reached.add(key(nx, ny));
        queue.push([nx, ny]);
      }
    }
    const free: string[] = [];
    for (let y = 0; y < map.size.h; y++) for (let x = 0; x < map.size.w; x++) if (!solidTiles.has(key(x, y))) free.push(key(x, y));
    expect(free.filter((k) => !reached.has(k))).toEqual([]);
    for (const e of ents.filter((x) => x.asset.endsWith(".basic") && (x.asset.startsWith("guard") || x.asset.startsWith("civilian"))))
      expect(solidTiles.has(key(e.at.x, e.at.y)), e.id).toBe(false);
    for (const wp of map.routes!.flatMap((rt) => rt.waypoints)) expect(solidTiles.has(key(wp.at.x, wp.at.y))).toBe(false);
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
