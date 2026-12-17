import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bootContent, entityView, viewInfoOf } from "../../client/src/index.ts";
import { parseMap, type MapData } from "@llmstealth/schema";
import { CameraRig, coneShape, keepInSafe, sightSegments, withPalette, zoomForViewport, type EntityView, type ObserverView, type Segment, type WorldView } from "@llmstealth/render-api";
import { Lightmap } from "../src/index.ts";
import { DEFAULT_CONTENT_PLUGINS } from "../../headless/src/content-host.ts";
import { ART_DIR, loadArtPack } from "../../../test-utils/art-pack.ts";
import { fakeCanvases } from "../../../test-utils/fake-ctx.ts";
import { GAME_ROOT, readJson } from "../../../test-utils/fixtures.ts";

const art = loadArtPack();

function boot(name: string) {
  const map: MapData = parseMap(readJson(join(GAME_ROOT, "maps", `${name}.json`)));
  const floor = map.floors[0]!;
  const b = bootContent(map as never, DEFAULT_CONTENT_PLUGINS);
  if (b.failed) throw new Error(b.failed.errors.join("\n"));
  const infos = b.entities.map((_, i) => viewInfoOf(b.registry!.get(floor.entities![i]!.asset), (id) => art.icons.has(id)));
  const views = (): EntityView[] => b.entities.map((id, i) => entityView(b.world, id, infos[i])!);
  return { map, floor, views };
}

function crosses(ax: number, ay: number, bx: number, by: number, s: Segment): boolean {
  const d = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const e = 1e-7;
  const d1 = d(s.x1, s.y1, s.x2, s.y2, ax, ay);
  const d2 = d(s.x1, s.y1, s.x2, s.y2, bx, by);
  const d3 = d(ax, ay, bx, by, s.x1, s.y1);
  const d4 = d(ax, ay, bx, by, s.x2, s.y2);
  return ((d1 > e && d2 < -e) || (d1 < -e && d2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e));
}

describe("critic round 2 A14: cones stop at walls and lie under them", () => {
  it("the pack draws cones after the light and before blocks, walls, doors and items", () => {
    const o = art.order;
    for (const later of ["blocks", "edges", "doors", "props.over", "characters"] as const) expect(o.indexOf("cones")).toBeLessThan(o.indexOf(later));
    expect(o.indexOf("cones")).toBeGreaterThan(o.indexOf("light.screen"));
  });

  it("no drawn cone quad crosses a sight blocker on c1-l2, from many posts and facings", () => {
    const { map, floor, views } = boot("c1-l2");
    const segs = sightSegments(map, floor, views(), art);
    const bad: string[] = [];
    let n = 0;
    for (let y = 1.5; y < map.size.h; y += 3) {
      for (let x = 1.5; x < map.size.w; x += 3) {
        for (const rot of [0, 90, 200, 300]) {
          const o: ObserverView = { id: 1, x, y, floor: floor.id, rot, kind: "guard", cosHalf: 0.85, range: 7, rangeFloor: 0.3, active: true, overhead: false, meter: 0, stage: "unaware", inSight: false, hold: false };
          for (const q of coneShape(o, segs).quads) {
            for (let i = 0; i < q.length; i += 2) {
              const j = (i + 2) % q.length;
              for (const s of segs) if (crosses(q[i]!, q[i + 1]!, q[j]!, q[j + 1]!, s)) bad.push(`${x},${y} rot ${rot}`);
            }
          }
          n++;
        }
      }
    }
    expect(n).toBeGreaterThan(100);
    expect(bad).toEqual([]);
  });
});

describe("critic round 2 A18, A19: zoom by screen height, safe area", () => {
  const C = (art.tokens as unknown as { camera: { tilesTall: number; minTilePx: number } }).camera;

  it("every resolution shows the same number of tiles down the screen", () => {
    for (const h of [720, 900, 1080, 1440, 2160]) {
      const z = zoomForViewport({ h }, C.tilesTall, C.minTilePx);
      expect(Math.abs(h / z - C.tilesTall)).toBeLessThan(0.15);
    }
    expect(zoomForViewport({ h: 1080 }, 12)).toBe(90);
    expect(zoomForViewport({ h: 720 }, 12)).toBe(60);
    // A tiny window keeps a readable floor instead of a postage stamp.
    expect(zoomForViewport({ h: 200 }, C.tilesTall, C.minTilePx)).toBe(C.minTilePx);
  });

  it("pushes the camera only as far as needed to bring a point out from under a panel", () => {
    const vp = { w: 1280, h: 720, dpr: 1 };
    const cam = { x: 10, y: 10, zoom: 60 };
    const safe = { l: 24, t: 100, r: 1256, b: 600 };
    expect(keepInSafe(cam, vp, { x: 10, y: 10 }, safe)).toEqual(cam);
    expect(keepInSafe(cam, vp, { x: 10, y: 13 }, safe)).toEqual(cam);
    const moved = keepInSafe(cam, vp, { x: 10, y: 15 }, safe);
    expect(moved.x).toBe(10);
    expect(vp.h / 2 + (15 - moved.y) * moved.zoom).toBeCloseTo(safe.b, 6);
  });
});

describe("gameplay critic: Tab eases out to the whole level and back", () => {
  it("fits the map while held and returns to play zoom on the player after release", () => {
    const vp = { w: 1920, h: 1080, dpr: 1 };
    const map = { w: 30, h: 18 };
    const rig = new CameraRig({ zoom: 90 });
    const p = { x: 4, y: 4 };
    rig.update(p, 0, map, vp, {});
    let c = rig.update(p, 1 / 60, map, vp, { overview: true });
    expect(c.zoom).toBeGreaterThan(55);
    for (let i = 0; i < 120; i++) c = rig.update(p, 1 / 60, map, vp, { overview: true });
    expect(map.w * c.zoom).toBeLessThanOrEqual(vp.w);
    expect(map.h * c.zoom).toBeLessThanOrEqual(vp.h);
    expect(c.x).toBeCloseTo(15, 1);
    for (let i = 0; i < 180; i++) c = rig.update(p, 1 / 60, map, vp, {});
    // The player stood still all along, so it settles at the idle zoom-out, not the overview.
    expect(c.zoom).toBeCloseTo(90 * rig.tokens.idleZoom, 0);
  });

  it("snaps both ways under reduced motion", () => {
    const vp = { w: 1280, h: 720, dpr: 1 };
    const map = { w: 30, h: 18 };
    const rig = new CameraRig({ zoom: 60 });
    rig.update({ x: 4, y: 4 }, 0, map, vp, { reducedMotion: true });
    const out = rig.update({ x: 4, y: 4 }, 1 / 60, map, vp, { reducedMotion: true, overview: true });
    expect(map.w * out.zoom).toBeLessThanOrEqual(vp.w);
    const back = rig.update({ x: 4, y: 4 }, 1 / 60, map, vp, { reducedMotion: true });
    expect(back.zoom).toBe(60);
  });
});

describe("critic round 2 A15: the colour-blind set splits the roles under every dichromacy", () => {
  const CVD = createRequire(import.meta.url)(join(ART_DIR, "tools", "cvd.js")) as { minDE(a: string, b: string): number };
  it("player vs guard and player vs both cones differ by delta E 30 or more in cbSafe", () => {
    const c = withPalette(art, "cbSafe").tokens.colors;
    for (const [a, b] of [["role.player", "role.guard"], ["role.player", "cone.guard"], ["role.player", "cone.alert"]] as const) {
      expect(CVD.minDE(c[a]!, c[b]!), `${a} vs ${b}`).toBeGreaterThanOrEqual(30);
    }
  });
});

describe("critic round 2 A1, A28: light reads, and costs nothing per frame", () => {
  it("unlit floor is at most half as bright as the weakest lit floor, for every room tint", () => {
    const L = art.tokens.light as unknown as { ambient: number[]; maskTint: number[]; bands: { lit: number }; dark: { style: string; styles: Record<string, { color?: string; alpha?: number }> } };
    const D = L.dark.styles[L.dark.style]!;
    const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    const luma = (c: number[]) => 0.2126 * lin(c[0]!) + 0.7152 * lin(c[1]!) + 0.0722 * lin(c[2]!);
    const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const ink = rgb(art.tokens.colors[D.color!]!);
    for (const [k, hex] of Object.entries(art.tokens.colors)) {
      if (!k.startsWith("room.")) continue;
      const c = rgb(hex);
      const dark = c.map((v, i) => ((v * L.ambient[i]!) / 255) * (1 - D.alpha!) + ink[i]! * D.alpha!);
      const lit = c.map((v, i) => (v * Math.min(255, L.ambient[i]! + L.maskTint[i]! * L.bands.lit)) / 255);
      expect(luma(lit) / luma(dark), k).toBeGreaterThanOrEqual(2);
    }
  });

  it("flickering lights never re-blur the mask or a pool: only a light grid change does", () => {
    const { map, floor, views } = boot("c1-l2");
    const fc = fakeCanvases();
    const lm = new Lightmap((w, h) => {
      const c = fc.make(w, h);
      (c.ctx as unknown as Record<string, unknown>).createImageData = (iw: number, ih: number) => ({ width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) });
      return c;
    });
    const field = { w: map.size.w, h: map.size.h, values: new Float32Array(map.size.w * map.size.h).fill(0.5) };
    const view = (f = field): WorldView => ({ tick: 0, map, entities: views(), detect: { observers: [], stages: [], lightField: f } } as unknown as WorldView);
    lm.render(view(), floor, art, 10);
    const masks = lm.maskBuilds;
    const sprites = lm.spriteBuilds;
    expect(masks).toBe(1);
    for (let t = 10.05; t < 13; t += 0.05) lm.render(view(), floor, art, t);
    expect(lm.maskBuilds).toBe(masks);
    expect(lm.spriteBuilds).toBe(sprites);
    lm.render(view({ ...field, values: new Float32Array(field.values.length).fill(0.2) }), floor, art, 14);
    expect(lm.maskBuilds).toBe(masks + 1);
  });
});
