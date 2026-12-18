import { describe, expect, it } from "vitest";
import { PLAYER_SAFE, clampTarget, floorOffset, minZoom, type Bounds } from "../src/iso/camera-clamp.js";
import { projectFloor } from "../src/iso/pick.js";

// c1-l3 at 1600x900 and play zoom: the numbers the browser reported.
const VIEW = { halfW: 12.55, halfH: 7.06, elevDeg: 35 };
const MAP: Bounds = { x0: 0, y0: 0, x1: 36, y1: 26 };
const MARGIN = 0.75;

const edgeSpots = (t: { x: number; y: number }, v = VIEW) =>
  ([[-1, 0], [1, 0], [0, -1], [0, 1]] as const).map(([nx, ny]) => {
    const o = floorOffset(v, nx, ny);
    return { x: t.x + o.x, y: t.y + o.y };
  });
const inside = (p: { x: number; y: number }, b: Bounds, m: number) => p.x >= b.x0 - m - 1e-6 && p.x <= b.x1 + m + 1e-6 && p.y >= b.y0 - m - 1e-6 && p.y <= b.y1 + m + 1e-6;
const screenOf = (t: { x: number; y: number }, p: { x: number; y: number }, v = VIEW) => {
  const s = projectFloor({ ...t, ...v }, p, 2, 2);
  return { nx: s.x - 1, ny: 1 - s.y };
};

describe("iso camera clamp", () => {
  it("leaves a target in the middle of the level alone", () => {
    expect(clampTarget({ x: 18, y: 13 }, { x: 18, y: 13 }, VIEW, MAP)).toEqual({ x: 18, y: 13 });
  });

  it("keeps every screen edge over the level at the spawn by the van", () => {
    const spawn = { x: 7.5, y: 20.5 };
    const t = clampTarget(spawn, spawn, VIEW, MAP);
    expect(t).not.toEqual(spawn);
    for (const p of edgeSpots(t)) expect(inside(p, MAP, MARGIN)).toBe(true);
  });

  it("lets the player sit off-centre at an edge but keeps him in the safe part of the screen", () => {
    for (const p of [{ x: 0.5, y: 0.5 }, { x: 35.5, y: 25.5 }, { x: 0.5, y: 25.5 }, { x: 35.5, y: 0.5 }, { x: 7.5, y: 20.5 }]) {
      const t = clampTarget(p, p, VIEW, MAP);
      const s = screenOf(t, p);
      expect(Math.abs(s.nx)).toBeLessThanOrEqual(PLAYER_SAFE.x + 1e-6);
      expect(Math.abs(s.ny)).toBeLessThanOrEqual(PLAYER_SAFE.y + 1e-6);
    }
  });

  it("is continuous: a small step of the target never jumps the view", () => {
    let prev = clampTarget({ x: 2, y: 20 }, undefined, VIEW, MAP);
    for (let x = 2; x <= 34; x += 0.1) {
      const t = clampTarget({ x, y: 20 }, undefined, VIEW, MAP);
      expect(Math.hypot(t.x - prev.x, t.y - prev.y)).toBeLessThan(0.11);
      prev = t;
    }
  });

  it("centres a level smaller than the view and raises the zoom floor until the edges fit", () => {
    const tiny: Bounds = { x0: 0, y0: 0, x1: 8, y1: 6 };
    const z = minZoom(VIEW, tiny);
    expect(z).toBeGreaterThan(1);
    const v = { ...VIEW, halfW: VIEW.halfW / z, halfH: VIEW.halfH / z };
    const t = clampTarget({ x: 1, y: 1 }, undefined, v, tiny);
    for (const p of edgeSpots(t, v)) expect(inside(p, tiny, MARGIN)).toBe(true);
    expect(minZoom(VIEW, MAP)).toBeLessThan(1);
  });
});
