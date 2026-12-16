import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bootContent, entityView, viewInfoOf } from "../../client/src/index.ts";
import { parseMap, type MapData } from "@llmstealth/schema";
import { conePolygon, sightSegments, type DetectView, type EntityView, type Frame, type ObserverView, type Segment, type Viewport } from "@llmstealth/render-api";
import { GeometryCache, drawFrame, variantPrims } from "../src/index.ts";
import { DEFAULT_CONTENT_PLUGINS } from "../../headless/src/content-host.ts";
import { loadArtPack } from "../../../test-utils/art-pack.ts";
import { fakeCanvases, fakeCtx, type Call } from "../../../test-utils/fake-ctx.ts";
import { GAME_ROOT, readJson } from "../../../test-utils/fixtures.ts";

const art = loadArtPack();
const map: MapData = parseMap(readJson(join(GAME_ROOT, "maps", "harbour-4.json")));
const floor = map.floors[0]!;
const b = bootContent(map as never, DEFAULT_CONTENT_PLUGINS);
if (b.failed) throw new Error(b.failed.errors.join("\n"));
const ents = floor.entities!;
const infos = b.entities.map((_, i) => viewInfoOf(b.registry!.get(ents[i]!.asset), (id) => art.icons.has(id)));
const views = (): EntityView[] => b.entities.map((id, i) => entityView(b.world, id, infos[i])!);
const solid = (n: string) => b.world.get(b.index.get(n)!, b.world.componentType("solid")!) as { active: boolean };

function crosses(ax: number, ay: number, bx: number, by: number, s: Segment): boolean {
  const d = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const e = 1e-7;
  const d1 = d(s.x1, s.y1, s.x2, s.y2, ax, ay);
  const d2 = d(s.x1, s.y1, s.x2, s.y2, bx, by);
  const d3 = d(ax, ay, bx, by, s.x1, s.y1);
  const d4 = d(ax, ay, bx, by, s.x2, s.y2);
  return ((d1 > e && d2 < -e) || (d1 < -e && d2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e));
}

const obs = (o: Partial<ObserverView>): ObserverView => ({
  id: 1, x: 13, y: 4, floor: floor.id, rot: 180, kind: "guard", cosHalf: 0.853, range: 6, rangeFloor: 0.3, active: true, overhead: false, meter: 0, stage: "unaware", inSight: false, hold: false, ...o,
});

describe("C04.L4 cones on harbour-4", () => {
  it("no cone polygon crosses a sight blocker, from many posts and facings, doors closed and open", () => {
    const check = () => {
      const segs = sightSegments(map, floor, views(), art);
      expect(segs.length).toBeGreaterThan(20);
      let n = 0;
      const bad: string[] = [];
      for (let y = 1.5; y < map.size.h; y += 2.5) {
        for (let x = 1.5; x < map.size.w; x += 2.5) {
          for (const rot of [0, 45, 90, 180, 250]) {
            const o = obs({ x, y, rot });
            const poly = conePolygon(o, segs);
            for (let i = 0; i < poly.length; i += 2) {
              const j = (i + 2) % poly.length;
              for (const s of segs) if (crosses(poly[i]!, poly[i + 1]!, poly[j]!, poly[j + 1]!, s)) bad.push(`cone at ${x},${y} rot ${rot} edge ${i} of ${poly.length} [${poly.slice(i, i + 2)}]-[${poly.slice(j, j + 2)}] crosses ${JSON.stringify(s)}`);
            }
            n++;
          }
        }
      }
      expect(n).toBeGreaterThan(100);
      expect(bad).toEqual([]);
    };
    check();
    for (const d of ["door-manager-side", "door-server", "door-open-plan-w"]) solid(d).active = !solid(d).active;
    check();
    for (const d of ["door-manager-side", "door-server", "door-open-plan-w"]) solid(d).active = !solid(d).active;
  });

  it("a tall prop blocks the cone; a closed door blocks it, an open one does not", () => {
    const v = views();
    const tall = v.find((e) => e.sightBox);
    expect(tall, "harbour-4 has a tall prop").toBeDefined();
    const segs = sightSegments(map, floor, v, art);
    const [x, y, w, h] = tall!.sightBox!;
    for (const s of [{ x1: x, y1: y, x2: x + w, y2: y }, { x1: x, y1: y, x2: x, y2: y + h }]) expect(segs).toContainEqual(s);
    const door = v.find((e) => e.id === b.index.get("door-manager-side"))!;
    const closed = sightSegments(map, floor, v.map((e) => (e.id === door.id ? { ...e, active: true } : e)), art).length;
    const open = sightSegments(map, floor, v.map((e) => (e.id === door.id ? { ...e, active: false } : e)), art).length;
    expect(closed).toBe(open + 1);
  });
});

describe("C04.L4 detection drawing", () => {
  const vp: Viewport = { w: 1280, h: 720, dpr: 1 };
  const detect: DetectView = {
    stages: [{ id: "unaware", from: 0 }, { id: "curious", from: 1e-6 }, { id: "suspicious", from: 0.333334 }, { id: "alerting", from: 0.666667 }, { id: "spotted", from: 1 }],
    observers: [obs({ id: 1, meter: 0.5, stage: "suspicious", inSight: true }), obs({ id: 2, x: 6, y: 10, rot: 0, meter: 0.2, stage: "curious", hold: true }), obs({ id: 3, x: 40, y: 4, meter: 0.8, stage: "alerting" })],
    hud: { light: 0.6, band: "lit", stage: "alerting", meter: 0.8, pips: 2, maxPips: 3 },
  };
  const frame = (d?: DetectView): Frame => ({ view: { tick: 1, map, entities: views(), ...(d ? { detect: d } : {}) }, camera: { x: 10, y: 6, zoom: 64 }, alpha: 0, time: 2 });
  const record = (d?: DetectView) => {
    const calls: Call[] = [];
    const { ctx } = fakeCtx(calls);
    drawFrame(ctx, art, frame(d), vp, new GeometryCache(fakeCanvases(calls).make));
    return calls;
  };

  it("draws the same calls for the same frame", () => {
    expect(JSON.stringify(record(detect))).toBe(JSON.stringify(record(detect)));
  });

  it("draws no cone, arc or HUD without detection state", () => {
    const calls = record();
    expect(calls.some((c) => c.op === "createConicGradient" || c.op === "strokeText")).toBe(false);
    expect(calls.filter((c) => c.op === "fillText").map((c) => c.args[0])).not.toContain("LIGHT  LIT");
  });

  it("draws a soft cone per active observer, arcs, the HUD words and an arrow for the off-screen one", () => {
    const calls = record(detect);
    expect(calls.filter((c) => c.op === "createConicGradient")).toHaveLength(3);
    const texts = calls.filter((c) => c.op === "fillText" || c.op === "strokeText").map((c) => c.args[0]);
    expect(texts).toContain("LIGHT  LIT");
    expect(texts).toContain("ALERTING");
    // Never a stroke around the cone: the same frame with every observer inactive strokes exactly as much.
    const strokes = (c: Call[]) => c.filter((x) => x.op === "stroke" || x.op === "strokeRect").length;
    expect(strokes(calls)).toBe(strokes(record({ ...detect, observers: detect.observers.map((o) => ({ ...o, active: false })) })));
    // Off-screen observer 3 gets an arrow: a filled triangle in CSS px after the HUD transform.
    const hud = calls.map((c) => c.op === "setTransform" && c.args.join() === "1,0,0,1,0,0").lastIndexOf(true);
    expect(calls.slice(hud).some((c) => c.op === "translate")).toBe(true);
    // The held observer's track is dashed.
    expect(calls.some((c) => c.op === "setLineDash" && JSON.stringify(c.args[0]) === JSON.stringify((art.tokens.detect as { arc: { trackDash: number[] } }).arc.trackDash))).toBe(true);
  });

  it("an inactive observer draws no cone; a ground one draws two passes (with and without low props), an overhead one one", () => {
    const one = (o: Partial<ObserverView>) => record({ ...detect, observers: [obs({ meter: 0.5, stage: "suspicious", ...o })] });
    const clips = (c: Call[]) => c.filter((x) => x.op === "clip").length;
    const base = clips(one({ active: false }));
    expect(one({ active: false }).filter((c) => c.op === "createConicGradient")).toHaveLength(0);
    expect(clips(one({ x: 9, y: 3.5, rot: 180 })) - base).toBe(2);
    expect(clips(one({ x: 9, y: 3.5, rot: 180, overhead: true, kind: "camera" })) - base).toBe(1);
  });

  it("weights the two ground passes lowShadow and 1 - lowShadow from tokens.cone", () => {
    const K = art.tokens.cone as { lowShadow: number };
    const calls = record({ ...detect, observers: [obs({ meter: 0.5, stage: "suspicious" })] });
    const alphas = calls.filter((c, i) => c.op === "=globalAlpha" && calls[i + 1]?.op === "=fillStyle" && calls[i + 2]?.op === "fillRect").map((c) => c.args[0]);
    expect(alphas).toContain(K.lowShadow);
    expect(alphas).toContain(1 - K.lowShadow);
  });
});

describe("icon variants", () => {
  it("draws the variant the pack picks per entity, the base prims when it picks 0, and passes id and variant to drawIcon", () => {
    const icon = [...art.icons.values()].find((i) => i.variants?.length)!;
    expect(icon, "the art pack has an icon with variants").toBeDefined();
    expect(variantPrims(icon, art, { id: 1, variant: 0 })).toBe(icon.prims);
    expect(variantPrims(icon, art, { id: 1, variant: 1 })).toBe(icon.variants![0]!.prims);
    const seen: unknown[] = [];
    const spy = { ...art, drawer: { ...art.drawer!, drawIcon: (_c: unknown, _i: unknown, _p: unknown, o: unknown) => void seen.push(o) } };
    const { ctx } = fakeCtx();
    drawFrame(ctx, spy, { view: { tick: 0, map, entities: [{ id: 42, x: 3, y: 3, floor: floor.id, rot: 0, sprite: icon.id, variant: 1 }] }, camera: { x: 3, y: 3, zoom: 64 }, alpha: 0, time: 0 }, { w: 640, h: 480, dpr: 1 }, new GeometryCache());
    expect(seen).toContainEqual(expect.objectContaining({ entityId: 42, variant: 1 }));
  });
});
