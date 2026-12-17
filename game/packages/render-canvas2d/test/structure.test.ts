import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
// The client is imported by path: this package does not depend on it, but the test checks the two agree.
import { Occupancy, bindOccupancy, bootContent, boxesFor, edgeBox, entityView, tileBox, tileToUnits, viewInfoOf, type Box } from "../../client/src/index.ts";
import { parseMap, type MapData } from "@llmstealth/schema";
import type { ArtPack, Camera, EntityView, Frame, IconDrawer, Viewport } from "@llmstealth/render-api";
import { GeometryCache, buildFloorGeometry, drawFrame, edgeSolidRect, type Rect } from "../src/index.ts";
import { DEFAULT_CONTENT_PLUGINS } from "../../headless/src/content-host.ts";
import { loadArtPack } from "../../../test-utils/art-pack.ts";
import { fakeCanvases, fakeCtx, type Call } from "../../../test-utils/fake-ctx.ts";
import { GAME_ROOT, readJson } from "../../../test-utils/fixtures.ts";

const art = loadArtPack();
const harbour = (): MapData => parseMap(readJson(join(GAME_ROOT, "maps", "harbour-4.json")));
const testMap = parseMap(readJson(join(GAME_ROOT, "maps", "test-map.json")));
const U = tileToUnits(1);

const toTiles = (b: Box): Rect => [b.x0 / U, b.y0 / U, (b.x1 - b.x0) / U, (b.y1 - b.y0) / U];
const key = (b: Box) => `${b.x0},${b.y0},${b.x1},${b.y1}`;
const union = (bs: Box[]): Box => ({ x0: Math.min(...bs.map((b) => b.x0)), y0: Math.min(...bs.map((b) => b.y0)), x1: Math.max(...bs.map((b) => b.x1)), y1: Math.max(...bs.map((b) => b.y1)) });
const unitEdges = (e: { axis: "h" | "v"; x: number; y: number; len: number }) =>
  Array.from({ length: e.len }, (_, i) => (e.axis === "h" ? edgeBox("h", e.x + i, e.y) : edgeBox("v", e.x, e.y + i)));
const allBoxes = (occ: Occupancy, map: MapData, self?: number) => boxesFor(occ, map.floors[0]!.id, self).boxes(0, 0, map.size.w * U, map.size.h * U);

function boot(map: MapData) {
  const b = bootContent(map as never, DEFAULT_CONTENT_PLUGINS);
  if (b.failed) throw new Error(b.failed.errors.join("\n"));
  const ents = map.floors[0]!.entities!;
  const infos = b.entities.map((_, i) => viewInfoOf(b.registry!.get(ents[i]!.asset), (id) => art.icons.has(id)));
  const views = () => b.entities.map((id, i) => entityView(b.world, id, infos[i])!);
  const solid = (name: string) => b.world.get(b.index.get(name)!, b.world.componentType("solid")!) as { active: boolean };
  const lock = (name: string) => b.world.get(b.index.get(name)!, b.world.componentType("lockable")!) as { locked: boolean };
  return { b, views, solid, lock, occ: bindOccupancy(b.world, map) };
}

describe("C04.L2 structure: drawn size equals the collision boxes", () => {
  it("every edge run is the union of its unit edge boxes, the same boxes the mover collides with", () => {
    const map = harbour();
    const geo = buildFloorGeometry(map, map.floors[0]!, art.tokens);
    // Out-of-map tiles are blocked too (whole tiles past the outer wall); only the thin edge boxes are compared here.
    const thin = (b: Box) => b.x1 - b.x0 < U || b.y1 - b.y0 < U;
    const hit = new Set(allBoxes(new Occupancy(map), map).filter(thin).map(key));
    let units = 0;
    for (const [i, e] of map.floors[0]!.edges!.entries()) {
      const boxes = unitEdges(e);
      units += boxes.length;
      expect(geo.edgeBands[i]!.rect).toEqual(toTiles(union(boxes)));
      for (const b of boxes) expect(hit.has(key(b)), `${e.axis} ${e.x},${e.y} len ${e.len}`).toBe(true);
    }
    // Nothing collides that is not drawn: the query holds exactly the unit edges of the runs.
    expect(hit.size).toBe(units);
  });

  it("blocks fill exactly the blocked tiles and nothing else (test map, the one with blocks)", () => {
    const f = testMap.floors[0]!;
    const geo = buildFloorGeometry(testMap, f, art.tokens);
    const occ = new Occupancy(testMap);
    const tileBoxes = new Set(allBoxes(occ, testMap).filter((b) => b.x1 - b.x0 === U && b.y1 - b.y0 === U).map(key));
    const covered = (x: number, y: number) => geo.blocks.some(([bx, by, bw, bh]) => x >= bx && x < bx + bw && y >= by && y < by + bh);
    for (let y = 0; y < testMap.size.h; y++) {
      for (let x = 0; x < testMap.size.w; x++) {
        expect(covered(x, y), `${x},${y}`).toBe(occ.isBlock(f.id, x, y));
        expect(tileBoxes.has(key(tileBox(x, y)))).toBe(occ.isBlock(f.id, x, y));
      }
    }
    for (const r of geo.blocks) for (const v of r) expect(Number.isInteger(v)).toBe(true);
  });

  it("doors and partitions are drawn at their edge solid's boxes, which block only while active", () => {
    const map = harbour();
    const { views, occ } = boot(map);
    const edged = views().filter((v) => v.edge);
    const count = (a: string) => map.floors[0]!.entities!.filter((e) => e.asset === a).length;
    expect(edged.filter((v) => v.sprite === "door.basic")).toHaveLength(count("door.basic"));
    expect(edged.filter((v) => v.sprite === "partition.panel")).toHaveLength(count("partition.panel"));
    expect(edged).toHaveLength(count("door.basic") + count("partition.panel"));
    const hit = new Set(allBoxes(occ, map).map(key));
    for (const v of edged) {
      const boxes = unitEdges(v.edge!);
      expect(edgeSolidRect(v.edge!, art.tokens)).toEqual(toTiles(union(boxes)));
      // The sprite sits at the middle of its run.
      const [x, y, w, h] = edgeSolidRect(v.edge!, art.tokens);
      expect([v.x, v.y]).toEqual([x + w / 2, y + h / 2]);
      for (const b of boxes) expect(hit.has(key(b)), `#${v.id}`).toBe(v.active !== false);
    }
  });
});

describe("C04.L2 doors follow live component state", () => {
  const vp: Viewport = { w: 1280, h: 720, dpr: 1 };
  const camera: Camera = { x: 12, y: 8, zoom: 40 };
  function drawn(map: MapData, views: EntityView[]) {
    const out: Array<{ id: string; state?: string; x: number; y: number }> = [];
    const drawer: IconDrawer = { drawIcon: (_c, icon, _p, o) => void out.push({ id: icon.id, x: o.x, y: o.y, ...(o.state ? { state: o.state } : {}) }) };
    const pack: ArtPack = { ...art, drawer };
    drawFrame(fakeCtx().ctx, pack, { view: { tick: 0, map, entities: views }, camera, alpha: 0, time: 0 }, vp, new GeometryCache());
    return out;
  }

  it("open = solid.active false draws the open leaf; locked draws the locked icon; both re-read every frame", () => {
    const map = harbour();
    const { b, views, solid, lock } = boot(map);
    // The level's own starting door states change with level work; pin the ones this test starts from.
    solid("door-manager-side").active = true;
    solid("door-server").active = false;
    lock("door-manager").locked = true;
    const at = (vs: EntityView[], name: string) => {
      const v = vs.find((x) => x.id === b.index.get(name))!;
      return drawn(map, vs).find((d) => d.x === v.x && d.y === v.y && d.id.startsWith("door."))!;
    };

    let vs = views();
    expect(at(vs, "door-manager")).toMatchObject({ id: "door.locked" });
    expect(at(vs, "door-manager").state).toBeUndefined();
    expect(at(vs, "door-server")).toMatchObject({ id: "door.basic", state: "open" });
    expect(at(vs, "door-manager-side")).toMatchObject({ id: "door.basic" });
    expect(at(vs, "door-manager-side").state).toBeUndefined();

    solid("door-manager-side").active = false;
    lock("door-manager").locked = false;
    solid("door-server").active = true;
    vs = views();
    expect(at(vs, "door-manager-side")).toMatchObject({ id: "door.basic", state: "open" });
    expect(at(vs, "door-manager")).toMatchObject({ id: "door.basic" });
    expect(at(vs, "door-server").state).toBeUndefined();

    // A locked door that is somehow open still shows open: the leaf is what blocks, not the lock.
    lock("door-server").locked = true;
    solid("door-server").active = false;
    expect(at(views(), "door-server")).toMatchObject({ id: "door.basic", state: "open" });
  });
});

describe("C04.L2 floor texture cache and determinism", () => {
  const vp: Viewport = { w: 1280, h: 720, dpr: 2 };
  const frame = (map: MapData): Frame => ({ view: { tick: 0, map, entities: [] }, camera: { x: 7, y: 5, zoom: 64 }, alpha: 0, time: 0 });

  it("bakes the texture once per map and floor, at floors.texPxPerTile, one pattern tile per preset", () => {
    const map = harbour();
    const fc = fakeCanvases();
    const cache = new GeometryCache(fc.make);
    for (let i = 0; i < 3; i++) drawFrame(fakeCtx().ctx, art, frame(map), vp, cache);
    expect(cache.textureBuilds).toBe(1);
    const TP = art.tokens.floors.texPxPerTile;
    expect(fc.made[0]).toEqual({ w: map.size.w * TP, h: map.size.h * TP });
    const presets = new Set(map.floors[0]!.zones!.map((z) => art.tokens.floors.byRoom[z.kind!]));
    // The lightmap's own canvases are at lightmapPxPerTile; only texture canvases are counted here.
    const LM = (art.tokens.light as unknown as { lightmapPxPerTile: number }).lightmapPxPerTile;
    expect(fc.made.filter((c) => c.w !== map.size.w * LM)).toHaveLength(1 + presets.size);
    // A reloaded map is a new object and gets its own texture.
    drawFrame(fakeCtx().ctx, art, frame(harbour()), vp, cache);
    expect(cache.textureBuilds).toBe(2);
  });

  it("draws the texture over the tint and under the props, in world tiles", () => {
    const map = harbour();
    const { ctx, calls } = fakeCtx();
    drawFrame(ctx, art, frame(map), vp, new GeometryCache(fakeCanvases().make));
    const img = calls.findIndex((c) => c.op === "drawImage");
    expect(calls[img]!.args.slice(1)).toEqual([0, 0, map.size.w, map.size.h]);
    const tint = buildFloorGeometry(map, map.floors[0]!, art.tokens).areas[0]!.rect.join();
    expect(calls.findIndex((c) => c.op === "fillRect" && c.args.join() === tint)).toBeLessThan(img);
  });

  it("caps a big map's texture canvas instead of making one past browser limits", () => {
    const fc = fakeCanvases();
    new GeometryCache(fc.make).texture(testMap, testMap.floors[0]!, art.tokens);
    expect(Math.max(fc.made[0]!.w, fc.made[0]!.h)).toBeLessThanOrEqual(4096);
  });

  it("same frame, same calls: texture noise is seeded, never Math.random", () => {
    const rnd = vi.spyOn(Math, "random");
    const run = (): Call[] => {
      const calls: Call[] = [];
      const map = harbour();
      const { views } = boot(map);
      drawFrame(fakeCtx(calls).ctx, art, { ...frame(map), view: { tick: 0, map, entities: views() } }, vp, new GeometryCache(fakeCanvases(calls).make));
      return calls;
    };
    const a = run();
    const b = run();
    expect(a.length).toBeGreaterThan(1000);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(rnd).not.toHaveBeenCalled();
    rnd.mockRestore();
  });
});
