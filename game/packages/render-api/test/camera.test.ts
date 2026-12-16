import { describe, expect, it } from "vitest";
import { CameraRig, cameraTransform, clampCamera, fitZoom, followCamera, screenToWorld, worldToScreen, type Viewport } from "../src/index.ts";

const vp: Viewport = { w: 1280, h: 720, dpr: 1 };
const map = { w: 80, h: 50 };

describe("follow", () => {
  it("moves toward the target, never past it", () => {
    const c = followCamera({ x: 0, y: 0, zoom: 64 }, { x: 10, y: -4 }, 0.1, 8);
    expect(c.x).toBeGreaterThan(0);
    expect(c.x).toBeLessThan(10);
    expect(c.y / c.x).toBeCloseTo(-0.4, 10);
  });

  it("is frame-rate independent: two half steps equal one whole step", () => {
    const start = { x: 0, y: 0, zoom: 64 };
    const t = { x: 10, y: 6 };
    const one = followCamera(start, t, 1 / 30, 8);
    const two = followCamera(followCamera(start, t, 1 / 60, 8), t, 1 / 60, 8);
    expect(two.x).toBeCloseTo(one.x, 10);
    expect(two.y).toBeCloseTo(one.y, 10);
  });

  it("does not move on zero or negative dt", () => {
    expect(followCamera({ x: 3, y: 4, zoom: 64 }, { x: 9, y: 9 }, 0, 8)).toEqual({ x: 3, y: 4, zoom: 64 });
    expect(followCamera({ x: 3, y: 4, zoom: 64 }, { x: 9, y: 9 }, -1, 8)).toEqual({ x: 3, y: 4, zoom: 64 });
  });
});

describe("clamp", () => {
  // 1280x720 at 64 px/tile shows 20x11.25 tiles, so the centre stays 10 and 5.625 tiles from the map edge.
  it("keeps the view inside the map", () => {
    expect(clampCamera({ x: 2, y: 1, zoom: 64 }, map, vp)).toEqual({ x: 10, y: 5.625, zoom: 64 });
    expect(clampCamera({ x: 79, y: 49, zoom: 64 }, map, vp)).toEqual({ x: 70, y: 44.375, zoom: 64 });
    expect(clampCamera({ x: 30, y: 20, zoom: 64 }, map, vp)).toEqual({ x: 30, y: 20, zoom: 64 });
  });

  it("centres a map smaller than the screen, per axis", () => {
    const small = { w: 12, h: 30 };
    expect(clampCamera({ x: 1, y: 1, zoom: 64 }, small, vp)).toEqual({ x: 6, y: 5.625, zoom: 64 });
    expect(clampCamera({ x: 1, y: 1, zoom: 64 }, { w: 12, h: 9 }, vp)).toEqual({ x: 6, y: 4.5, zoom: 64 });
  });

  it("uses the zoom: zoomed out, the same map fits and is centred", () => {
    expect(clampCamera({ x: 0, y: 0, zoom: 8 }, map, vp)).toEqual({ x: 40, y: 25, zoom: 8 });
  });
});

describe("zoom", () => {
  it("fitZoom fits the whole map with a margin", () => {
    const z = fitZoom(map, vp, 16);
    expect(z).toBeCloseTo(Math.min((1280 - 32) / 80, (720 - 32) / 50), 10);
    expect(map.h * z).toBeLessThanOrEqual(720 - 32 + 1e-9);
  });

  it("world<->screen scale with zoom and dpr", () => {
    const cam = { x: 40, y: 25, zoom: 32 };
    const hi = { ...vp, dpr: 2 };
    expect(worldToScreen(cam, vp, { x: 41, y: 25 })).toEqual({ x: 640 + 32, y: 360 });
    expect(worldToScreen(cam, hi, { x: 41, y: 25 })).toEqual({ x: 640 + 32, y: 360 });
    expect(cameraTransform(cam, hi).scale).toBe(64);
  });
});

describe("snapping and conversion", () => {
  it("rounds the offset to whole device pixels", () => {
    for (const x of [10.001, 10.37, 10.5, 33.333]) {
      for (const dpr of [1, 1.25, 2]) {
        const t = cameraTransform({ x, y: x / 2, zoom: 64 }, { w: 1001, h: 701, dpr });
        expect(Number.isInteger(t.ox)).toBe(true);
        expect(Number.isInteger(t.oy)).toBe(true);
      }
    }
  });

  it("puts the camera point at the screen centre to within a device pixel", () => {
    const cam = { x: 12.37, y: 25.91, zoom: 64 };
    const s = worldToScreen(cam, vp, cam);
    expect(Math.abs(s.x - 640)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(s.y - 360)).toBeLessThanOrEqual(0.5);
  });

  it("screenToWorld inverts worldToScreen", () => {
    const cam = { x: 12.37, y: 25.91, zoom: 64 };
    const hi = { w: 1280, h: 720, dpr: 1.5 };
    for (const p of [{ x: 0, y: 0 }, { x: 13.5, y: 22.25 }, { x: 79.9, y: 49.1 }]) {
      const back = screenToWorld(cam, hi, worldToScreen(cam, hi, p));
      expect(back.x).toBeCloseTo(p.x, 9);
      expect(back.y).toBeCloseTo(p.y, 9);
    }
  });

  it("a click at a tile's drawn top-left corner maps to that tile corner", () => {
    const cam = { x: 12.37, y: 25.91, zoom: 64 };
    const t = cameraTransform(cam, vp);
    const w = screenToWorld(cam, vp, { x: 13 * 64 + t.ox, y: 20 * 64 + t.oy });
    expect(w).toEqual({ x: 13, y: 20 });
  });
});

describe("CameraRig", () => {
  it("snaps on the first update, then smooths, and stays clamped", () => {
    const rig = new CameraRig({ zoom: 64 });
    expect(rig.camera).toBeNull();
    expect(rig.update({ x: 30, y: 20 }, 0.016, map, vp)).toEqual({ x: 30, y: 20, zoom: 64 });
    const c = rig.update({ x: 40, y: 20 }, 0.016, map, vp);
    expect(c.x).toBeGreaterThan(30);
    expect(c.x).toBeLessThan(40);
    let last = c;
    for (let i = 0; i < 600; i++) last = rig.update({ x: 0, y: 0 }, 0.016, map, vp);
    expect(last).toEqual({ x: 10, y: 5.625, zoom: 64 });
  });

  it("picks up a zoom change on the next update", () => {
    const rig = new CameraRig({ zoom: 64 });
    rig.update({ x: 40, y: 25 }, 0.016, map, vp);
    rig.zoom = 8;
    expect(rig.update({ x: 40, y: 25 }, 0.016, map, vp).zoom).toBe(8);
  });
});
