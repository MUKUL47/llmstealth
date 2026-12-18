import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { bootContent, entityView, viewInfoOf } from "../../client/src/index.ts";
import { parseMap, type MapData } from "@llmstealth/schema";
import { LightPolyCache, dynamicLightSegments, type EntityView, type Frame, type Segment, type Viewport, type WorldView } from "@llmstealth/render-api";
import { GeometryCache, drawFrame } from "../src/index.ts";
import { DEFAULT_CONTENT_PLUGINS } from "../../headless/src/content-host.ts";
import { loadArtPack } from "../../../test-utils/art-pack.ts";
import { fakeCanvases, fakeCtx, type Call } from "../../../test-utils/fake-ctx.ts";
import { GAME_ROOT, readJson } from "../../../test-utils/fixtures.ts";

const art = loadArtPack();
const harbour = (): MapData => parseMap(readJson(join(GAME_ROOT, "maps", "harbour-4.json")));

function boot(map: MapData) {
  const b = bootContent(map as never, DEFAULT_CONTENT_PLUGINS);
  if (b.failed) throw new Error(b.failed.errors.join("\n"));
  const ents = map.floors[0]!.entities!;
  const infos = b.entities.map((_, i) => viewInfoOf(b.registry!.get(ents[i]!.asset), (id) => art.icons.has(id)));
  const views = () => b.entities.map((id, i) => entityView(b.world, id, infos[i])!);
  const comp = <T>(name: string, c: string) => b.world.get(b.index.get(name)!, b.world.componentType(c)!) as T;
  return { b, views, solid: (n: string) => comp<{ active: boolean }>(n, "solid"), light: (n: string) => comp<{ on: boolean }>(n, "light") };
}

const worldOf = (map: MapData, entities: EntityView[]): WorldView => ({ tick: 0, map, entities });

// Proper crossing only: touching a wall at a point (the polygon runs along it) is allowed.
function crosses(ax: number, ay: number, bx: number, by: number, s: Segment): boolean {
  const d = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const e = 1e-7;
  const d1 = d(s.x1, s.y1, s.x2, s.y2, ax, ay);
  const d2 = d(s.x1, s.y1, s.x2, s.y2, bx, by);
  const d3 = d(ax, ay, bx, by, s.x1, s.y1);
  const d4 = d(ax, ay, bx, by, s.x2, s.y2);
  return ((d1 > e && d2 < -e) || (d1 < -e && d2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e));
}

function inside(poly: readonly number[], x: number, y: number): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [poly[i]!, poly[i + 1]!, poly[j]!, poly[j + 1]!];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

describe("C04.L3 light polygons", () => {
  it("no light polygon on harbour-4 crosses a blocking segment, with doors closed and open", () => {
    const map = harbour();
    const { views, solid } = boot(map);
    const floor = map.floors[0]!;
    const check = () => {
      const cache = new LightPolyCache();
      const lit = cache.lights(worldOf(map, views()), floor, art);
      expect(lit.length).toBeGreaterThan(10);
      // Plain checks with one expect at the end: an expect per vertex and segment ran past the 5 s timeout under load.
      const bad: string[] = [];
      for (const { poly, light, entity } of lit) {
        for (let i = 0; i < poly.length; i += 2) {
          const j = (i + 2) % poly.length;
          if (Math.hypot(poly[i]! - entity.x, poly[i + 1]! - entity.y) > light.radius + 1e-9) bad.push(`light #${entity.id} vertex ${i / 2} past its radius`);
          for (const s of cache.segments) if (crosses(poly[i]!, poly[i + 1]!, poly[j]!, poly[j + 1]!, s)) bad.push(`light #${entity.id} edge ${i / 2} crosses (${s.x1},${s.y1})-(${s.x2},${s.y2})`);
        }
      }
      expect(bad).toEqual([]);
    };
    check();
    for (const d of ["door-manager-side", "door-server", "door-open-plan-w"]) solid(d).active = !solid(d).active;
    check();
  });

  it("a closed door blocks light, an open door lets it through", () => {
    const map = harbour();
    const { b, views, solid } = boot(map);
    const floor = map.floors[0]!;
    const name = "door-manager-side";
    const door = views().find((v) => v.id === b.index.get(name))!;
    const [nx, ny] = door.edge!.axis === "h" ? [0, 1] : [1, 0];
    // A lamp just on one side of the gap, a probe just on the other.
    const lamp: EntityView = { id: 9999, x: door.x - nx * 0.6, y: door.y - ny * 0.6, floor: floor.id, rot: 0, light: { radius: 3, color: "light.office", intensity: 1, flicker: "steady", on: true } };
    const probe = [door.x + nx * 0.6, door.y + ny * 0.6] as const;
    const polyOf = () => new LightPolyCache().lights(worldOf(map, [...views(), lamp]), floor, art).find((l) => l.entity.id === 9999)!.poly;

    solid(name).active = true;
    expect(inside(polyOf(), ...probe)).toBe(false);
    solid(name).active = false;
    expect(inside(polyOf(), ...probe)).toBe(true);
  });

  it("an open door's leaf stands from its hinge across the floor and blocks light like a short wall", () => {
    const map = harbour();
    const { b, views } = boot(map);
    const door = views().find((v) => v.id === b.index.get("door-server"))!;
    expect(door.active).toBe(false);
    const segs = dynamicLightSegments([door], door.floor, art);
    expect(segs).toHaveLength(1);
    const s = segs[0]!;
    expect(Math.hypot(s.x2 - s.x1, s.y2 - s.y1)).toBeCloseTo(art.tokens.structure.door.leafLength, 9);
    // The hinge is at one end of the gap.
    expect(Math.hypot(s.x1 - door.x, s.y1 - door.y)).toBeCloseTo(0.5, 9);
  });

  it("rebuilds polygons only when a door, a light switch or a light's position changes", () => {
    const map = harbour();
    const { views, solid, light } = boot(map);
    const floor = map.floors[0]!;
    const cache = new LightPolyCache();
    const run = (extra: EntityView[] = []) => cache.lights(worldOf(map, [...views(), ...extra]), floor, art).length;

    const on = run();
    const first = cache.builds;
    expect(first).toBe(on);
    run();
    run();
    expect(cache.builds).toBe(first);

    // Switching the manager group on builds just its two lamps; switching it off and on again reuses them.
    light("lamp-5").on = true;
    light("lamp-6").on = true;
    run();
    expect(cache.builds).toBe(first + 2);
    light("lamp-5").on = false;
    run();
    light("lamp-5").on = true;
    run();
    expect(cache.builds).toBe(first + 2);

    // A door change re-cuts every light that is on.
    const lit = run();
    solid("door-manager-side").active = !solid("door-manager-side").active;
    run();
    expect(cache.builds).toBe(first + 2 + lit);

    // A moving light (the player's glow) rebuilds only itself.
    const before = cache.builds;
    const glow = (x: number): EntityView => ({ id: -1, x, y: 10, floor: floor.id, rot: 0, light: { radius: 1.7, color: "role.player", intensity: 0.14, flicker: "steady", on: true } });
    run([glow(2)]);
    run([glow(2)]);
    run([glow(2.5)]);
    expect(cache.builds).toBe(before + 2);
  });
});

describe("C04.L3 lightmap drawing", () => {
  const vp: Viewport = { w: 1280, h: 720, dpr: 2 };
  const frameOf = (map: MapData, entities: EntityView[], time: number): Frame => ({ view: worldOf(map, entities), camera: { x: 12, y: 8, zoom: 64 }, alpha: 0, time });

  it("multiplies the mask and screens the wash between the props and the walls, emissives over them", () => {
    const map = harbour();
    const { views } = boot(map);
    const { ctx, calls } = fakeCtx();
    const cache = new GeometryCache(fakeCanvases().make);
    drawFrame(ctx, art, frameOf(map, views(), 1), vp, cache);
    const at = (pred: (c: Call) => boolean) => calls.findIndex(pred);
    const multiply = at((c) => c.op === "=globalCompositeOperation" && c.args[0] === "multiply");
    const screen = at((c) => c.op === "=globalCompositeOperation" && c.args[0] === "screen");
    expect(multiply).toBeGreaterThan(0);
    expect(calls[multiply + 1]).toMatchObject({ op: "drawImage", args: [expect.anything(), 0, 0, map.size.w, map.size.h] });
    expect(screen).toBeGreaterThan(multiply);
    const exit = at((c) => c.op === "fillText" && c.args[0] === (art.tokens.emissive as { exitSign: { text: string } }).exitSign.text);
    const anyRim = at((c) => c.op === "=fillStyle" && c.args[0] === art.tokens.colors[art.tokens.structure.edge.fill]);
    expect(exit).toBeGreaterThan(screen);
    expect(anyRim).toBeGreaterThan(exit);
  });

  it("same frame, same calls: flicker runs on the frame time, never Math.random or the clock", () => {
    const rnd = vi.spyOn(Math, "random");
    const now = vi.spyOn(performance, "now");
    const run = (time: number): string => {
      const calls: Call[] = [];
      const map = harbour();
      drawFrame(fakeCtx(calls).ctx, art, frameOf(map, boot(map).views(), time), vp, new GeometryCache(fakeCanvases(calls).make));
      return JSON.stringify(calls);
    };
    expect(run(2.37)).toBe(run(2.37));
    // The dying and screen presets change over time, so a later frame differs.
    expect(run(2.37)).not.toBe(run(3.91));
    expect(rnd).not.toHaveBeenCalled();
    expect(now).not.toHaveBeenCalled();
    rnd.mockRestore();
    now.mockRestore();
  });
});
