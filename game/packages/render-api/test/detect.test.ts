import { describe, expect, it } from "vitest";
import { arcDraw, conePolygon, offscreenArrows, stageLook, stageOfMeter, type DetectStageView, type LightField, type ObserverView, type Segment } from "../src/index.ts";
import { loadArtPack } from "../../../test-utils/art-pack.ts";

const art = loadArtPack();
const stages: DetectStageView[] = [
  { id: "unaware", from: 0 },
  { id: "curious", from: 0.000001 },
  { id: "suspicious", from: 0.333334 },
  { id: "alerting", from: 0.666667 },
  { id: "spotted", from: 1 },
];
const obs = (o: Partial<ObserverView> = {}): ObserverView => ({
  id: 1, x: 10.5, y: 10.5, floor: 0, rot: 0, kind: "guard", cosHalf: 0.853, range: 6, rangeFloor: 0.3, active: true, overhead: false, meter: 0, stage: "unaware", inSight: false, hold: false, ...o,
});
const field = (v: number): LightField => ({ w: 30, h: 30, values: new Float32Array(900).fill(v) });
const rim = (poly: number[], o: ObserverView) => {
  const d: number[] = [];
  for (let i = 2; i < poly.length; i += 2) d.push(Math.hypot(poly[i]! - o.x, poly[i + 1]! - o.y));
  return d;
};

describe("C04.L4 cone polygon", () => {
  it("reaches the full range in full light and range x rangeFloor in full dark", () => {
    const o = obs();
    expect(Math.min(...rim(conePolygon(o, [], field(1)), o))).toBeCloseTo(6, 6);
    const dark = rim(conePolygon(o, [], field(0)), o);
    expect(Math.max(...dark)).toBeCloseTo(1.8, 6);
    expect(Math.min(...dark)).toBeCloseTo(1.8, 6);
  });

  it("half light gives range x (0.3 + 0.7 x 0.5)", () => {
    const o = obs();
    const d = rim(conePolygon(o, [], field(0.5), { step: 0.01 }), o);
    for (const x of d) expect(Math.abs(x - 6 * 0.65)).toBeLessThan(0.011);
  });

  it("reaches a lit room past a dark stretch along the same ray", () => {
    const o = obs();
    const values = new Float32Array(900);
    // Columns 14 and on (4+ tiles ahead) are fully lit, the rest dark.
    for (let y = 0; y < 30; y++) for (let x = 14; x < 30; x++) values[y * 30 + x] = 1;
    const ahead = conePolygon(o, [], { w: 30, h: 30, values }, { rays: 2 });
    // rays: 2 puts one ray straight ahead, in the middle of the rim.
    expect(ahead[4]! - o.x).toBeCloseTo(6, 6);
  });

  it("stops at a wall in front and stays inside the half-angle", () => {
    const o = obs();
    const wall: Segment = { x1: 13, y1: 0, x2: 13, y2: 20 };
    const poly = conePolygon(o, [wall], field(1));
    const half = Math.acos(0.853);
    for (let i = 2; i < poly.length; i += 2) {
      expect(poly[i]!).toBeLessThanOrEqual(13 + 1e-9);
      expect(Math.abs(Math.atan2(poly[i + 1]! - o.y, poly[i]! - o.x))).toBeLessThanOrEqual(half + 1e-9);
    }
  });

  it("faces transform.rot: 90 degrees points down the screen", () => {
    const o = obs({ rot: 90 });
    const poly = conePolygon(o, [], field(1), { rays: 2 });
    expect(poly[4]!).toBeCloseTo(10.5, 6);
    expect(poly[5]!).toBeCloseTo(16.5, 6);
  });
});

describe("C04.L4 detection arcs", () => {
  it("draws nothing at an empty meter", () => {
    expect(arcDraw(art, stages, obs())).toBeUndefined();
  });

  it("fill, glyph and stage colour follow the detection state", () => {
    const C = art.tokens.colors;
    const D = art.tokens.detect as { stages: Record<string, { color: string; glyph: string; solid: boolean }>; track: Record<string, string>; arc: { drainAlpha: number } };
    const curious = arcDraw(art, stages, obs({ meter: 0.2, stage: stageOfMeter(stages, 0.2), inSight: true }))!;
    expect(curious).toMatchObject({ fill: 0.2, dashed: false, alpha: 1, track: C[D.track.guard!], look: { glyph: D.stages.curious!.glyph, solid: D.stages.curious!.solid, color: C[D.stages.curious!.color] } });
    expect(curious.ticks).toEqual([0.333334, 0.666667]);
    const spotted = arcDraw(art, stages, obs({ meter: 1, stage: "spotted", inSight: true }))!;
    expect(spotted.look).toEqual({ color: C[D.stages.spotted!.color], glyph: D.stages.spotted!.glyph, solid: D.stages.spotted!.solid });
  });

  it("dashes the track during the hold and dims the fill while draining", () => {
    const held = arcDraw(art, stages, obs({ meter: 0.5, stage: "suspicious", hold: true }))!;
    expect([held.dashed, held.alpha]).toEqual([true, 1]);
    const drain = arcDraw(art, stages, obs({ meter: 0.5, stage: "suspicious" }))!;
    expect([drain.dashed, drain.alpha]).toEqual([false, (art.tokens.detect as { arc: { drainAlpha: number } }).arc.drainAlpha]);
  });

  it("alerting deepens from its colour toward colorTo across its band", () => {
    const S = (art.tokens.detect as { stages: Record<string, { color: string; colorTo?: string }> }).stages.alerting!;
    const C = art.tokens.colors;
    expect(stageLook(art, stages, "alerting", 0.666667)!.color.toLowerCase()).toBe(C[S.color]!.toLowerCase());
    if (S.colorTo) expect(stageLook(art, stages, "alerting", 0.99999999)!.color.toLowerCase()).toBe(C[S.colorTo]!.toLowerCase());
  });
});

describe("C04.L4 off-screen arrows", () => {
  const camera = { x: 10, y: 10, zoom: 64 };
  const vp = { w: 800, h: 600, dpr: 1 };
  it("picks the 4 fullest off-screen observers with a meter above 0, ignoring on-screen and empty ones", () => {
    const list = [
      obs({ id: 1, x: 40, y: 10, meter: 0.1 }),
      obs({ id: 2, x: -20, y: 10, meter: 0.9 }),
      obs({ id: 3, x: 10, y: 40, meter: 0.5 }),
      obs({ id: 4, x: 10, y: -20, meter: 0.7 }),
      obs({ id: 5, x: 40, y: 40, meter: 0.3 }),
      obs({ id: 6, x: 11, y: 11, meter: 1 }),
      obs({ id: 7, x: 60, y: 60, meter: 0 }),
    ];
    const a = offscreenArrows(list, camera, vp, 4, 44);
    expect(a.map((x) => x.observer.id)).toEqual([2, 4, 3, 5]);
    for (const x of a) {
      expect(x.x).toBeGreaterThanOrEqual(44 - 1e-9);
      expect(x.x).toBeLessThanOrEqual(756 + 1e-9);
      expect(x.y).toBeGreaterThanOrEqual(44 - 1e-9);
      expect(x.y).toBeLessThanOrEqual(556 + 1e-9);
    }
    expect(a[0]!.angle).toBeCloseTo(Math.PI, 6);
  });
});
