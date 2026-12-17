import { describe, expect, it } from "vitest";
import { CameraRig, coneShape, leanOffset, peekRegion, type LightField, type ObserverView, type Segment } from "../src/index.ts";

const obs = (o: Partial<ObserverView> = {}): ObserverView => ({
  id: 1, x: 10.5, y: 10.5, floor: 0, rot: 0, kind: "guard", cosHalf: 0.853, range: 6, rangeFloor: 0.3, active: true, overhead: false, meter: 0, stage: "unaware", inSight: false, hold: false, ...o,
});
const field = (v: (x: number, y: number) => number, sub = 2): LightField => {
  const values = new Float32Array(30 * sub * 30 * sub);
  for (let y = 0; y < 30 * sub; y++) for (let x = 0; x < 30 * sub; x++) values[y * 30 * sub + x] = v((x + 0.5) / sub, (y + 0.5) / sub);
  return { w: 30, h: 30, sub, values };
};
const dists = (q: number[][], o: ObserverView) => q.flatMap((p) => [0, 2, 4, 6].map((i) => Math.hypot(p[i]! - o.x, p[i + 1]! - o.y)));

describe("F22 cone reach follows the light", () => {
  it("is range x rangeFloor in full dark and the full range in full light", () => {
    const o = obs();
    expect(coneShape(o, [], field(() => 0)).reach).toBeCloseTo(1.8, 3);
    expect(coneShape(o, [], field(() => 1)).reach).toBeCloseTo(6, 6);
    expect(coneShape(o, [], field(() => 0.5)).reach).toBeCloseTo(6 * 0.65, 2);
  });

  it("leaves a dark stretch undrawn and draws the lit room past it", () => {
    const o = obs();
    // Dark from 2.5 to 4.5 tiles ahead, lit before and after.
    const s = coneShape(o, [], field((x) => (x > 13 && x < 15 ? 0 : 1)));
    const d = dists(s.quads, o);
    expect(d.some((x) => x > 5)).toBe(true);
    // Points along the axis inside the dark gap are covered by no quad.
    const inside = (px: number, py: number) =>
      s.quads.some((q) => {
        let sign = 0;
        for (let i = 0; i < 8; i += 2) {
          const j = (i + 2) % 8;
          const c = (q[j]! - q[i]!) * (py - q[i + 1]!) - (q[j + 1]! - q[i + 1]!) * (px - q[i]!);
          if (Math.abs(c) < 1e-12) continue;
          if (sign && Math.sign(c) !== sign) return false;
          sign = Math.sign(c);
        }
        return true;
      });
    expect(inside(o.x + 1, o.y)).toBe(true);
    expect(inside(o.x + 3.5, o.y)).toBe(false);
    expect(inside(o.x + 5.5, o.y)).toBe(true);
  });

  it("stops at a wall whatever the light", () => {
    const o = obs();
    const wall: Segment = { x1: 13, y1: 0, x2: 13, y2: 30 };
    expect(coneShape(o, [wall], field(() => 1)).reach).toBeLessThanOrEqual(2.5 / 0.853 + 1e-6);
  });
});

describe("door peek reveal", () => {
  it("is clipped to the far side of the door, inside its radius, and stops at walls", () => {
    // A door in a horizontal wall on y = 5, from x = 4 to 5; the room behind it ends at a wall on y = 8.
    const segs: Segment[] = [
      { x1: -30, y1: 5, x2: 4, y2: 5 },
      { x1: 5, y1: 5, x2: 30, y2: 5 },
      { x1: -30, y1: 8, x2: 30, y2: 8 },
    ];
    const door = { edge: { axis: "h" as const, x: 4, y: 5, len: 1 } };
    const r = peekRegion(door, 1, segs, 7);
    expect(r.length).toBeGreaterThan(20);
    for (let i = 0; i < r.length; i += 2) {
      expect(r[i + 1]!).toBeGreaterThanOrEqual(5);
      expect(r[i + 1]!).toBeLessThanOrEqual(8 + 1e-9);
      expect(Math.hypot(r[i]! - 4.5, r[i + 1]! - 5)).toBeLessThanOrEqual(7 + 0.03);
    }
    const back = peekRegion(door, -1, segs, 7);
    for (let i = 0; i < back.length; i += 2) expect(back[i + 1]!).toBeLessThanOrEqual(5);
  });
});

describe("camera lean", () => {
  it("is a share of the aim vector, capped at leanTiles", () => {
    expect(leanOffset({ x: 0, y: 0 }, { x: 2, y: 0 }, 0.35, 2)).toEqual({ x: 0.7, y: 0 });
    const far = leanOffset({ x: 0, y: 0 }, { x: 30, y: 40 }, 0.35, 2);
    expect(Math.hypot(far.x, far.y)).toBeCloseTo(2, 9);
  });

  it("never leans past the cap, eases in, zooms out after standing still, and drops lean under reduced motion", () => {
    const rig = new CameraRig({ zoom: 64 });
    const map = { w: 200, h: 200 };
    const vp = { w: 800, h: 600, dpr: 1 };
    const p = { x: 100, y: 100 };
    let cam = rig.update(p, 0.016, map, vp, { aim: { x: 190, y: 100 } });
    for (let i = 0; i < 300; i++) {
      cam = rig.update(p, 0.016, map, vp, { aim: { x: 190, y: 100 } });
      expect(Math.hypot(rig.lean.x, rig.lean.y)).toBeLessThanOrEqual(2 + 1e-9);
      expect(Math.hypot(cam.x - p.x, cam.y - p.y)).toBeLessThanOrEqual(2 + 1e-6);
    }
    expect(rig.lean.x).toBeCloseTo(2, 2);
    expect(cam.zoom).toBeLessThan(64);
    expect(cam.zoom).toBeCloseTo(64 * 0.9, 1);
    rig.update({ x: 101, y: 100 }, 0.016, map, vp, { aim: { x: 190, y: 100 }, reducedMotion: true });
    expect(rig.lean).toEqual({ x: 0, y: 0 });
    expect(rig.zoomK).toBe(1);
  });
});

import { interactClass, withPalette } from "../src/index.ts";
import { loadArtPack } from "../../../test-utils/art-pack.ts";

describe("interactable classes (art round 1)", () => {
  const art = loadArtPack();
  const entry = (id: string) => art.entries.get(id);
  it("only the current objective breathes and pings; a keycard is otherwise a key, a note is quiet", () => {
    expect(interactClass(art, entry("keycard.basic"), 7)).toMatchObject({ id: "key", emphasis: { ping: false } });
    expect(interactClass(art, entry("keycard.basic"), 7, { current: [7] })).toMatchObject({ id: "objective", emphasis: { ping: true, breath: true } });
    const note = [...art.entries.values()].find((e) => e.tags.includes("note") && e.tags.includes("interactive"));
    if (note) expect(interactClass(art, note, 8)).toMatchObject({ id: "doc", emphasis: { halo: 0 } });
    expect(interactClass(art, entry("crate.small"), 9)).toBeUndefined();
  });

  it("the cbSafe palette patches the cone and stage colours", () => {
    const cb = withPalette(art, "cbSafe");
    expect(cb.tokens.colors["cone.alert"]).toBe("#d55e00");
    expect(withPalette(art, "default")).toBe(art);
  });
});
