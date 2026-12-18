import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PluginManager, Scheduler, World, type ComponentType } from "@llmstealth/core";
import { Light, Role, Solid, Transform, actorsPlugin, basePlugin, bindOccupancy, moverPlugin, objectsPlugin, solidPlugin } from "@llmstealth/gameplay-base";
import { Observer, createSensesPlugin, detectionOf, type DetectionConfig } from "@llmstealth/senses";
import { conePolygon, lightAtField, type LightField, type ObserverView } from "@llmstealth/render-api";
import { DEFAULT_DARK, isLit, packField } from "../src/iso/look.js";
import { pointInPoly, safeAt, safeGrid } from "../src/iso/crouch-safe.js";
import { crouchSafeTest } from "../src/iso/sim-rules.js";
import { alertReach } from "../src/iso/cone-look.js";
import { roomMask, visibleRooms } from "../src/iso/blueprint.js";

const cfg = JSON.parse(readFileSync(new URL("../../../../content/design/detection.json", import.meta.url), "utf8")) as DetectionConfig;
const U = cfg.units.unitsPerTile;

// ---------- two-value night: the value comes from the sim's light field ----------

describe("lit or dark from the sim light map", () => {
  // A 4x2-tile field, 2 cells a tile: a lit band at x 0..2, dark from x 3.
  const field: LightField = { w: 4, h: 2, sub: 2, values: Array.from({ length: 8 * 4 }, (_, i) => [0.9, 0.9, 0.6, 0.4, 0.2, 0.1, 0, 0][i % 8]!) };
  const dark = cfg.light.bands.dark / 1000;

  it("uses the meter's own dark band", () => {
    expect(dark).toBe(DEFAULT_DARK);
  });

  it("packs one texel per field cell, row 0 at map y 0", () => {
    const f: LightField = { w: 2, h: 1, sub: 2, values: [0, 0.5, 1, 0.25, 0.1, 0.2, 0.3, 0.4] };
    const p = packField(f);
    expect([p.w, p.h]).toEqual([4, 2]);
    expect([0, 1, 2, 3, 4].map((i) => p.data[i * 4])).toEqual([0, 128, 255, 64, 26]);
  });

  it("a bilinear read of the packed texture (what the shader samples) classifies like lightAtField", () => {
    const p = packField(field);
    const texel = (x: number, y: number) => {
      // GL linear filtering at uv = p / size, clamp to edge: the same cell-centre bilinear as lightAtField.
      const fx = Math.min(p.w - 1, Math.max(0, x * 2 - 0.5));
      const fy = Math.min(p.h - 1, Math.max(0, y * 2 - 0.5));
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const x1 = Math.min(p.w - 1, x0 + 1);
      const y1 = Math.min(p.h - 1, y0 + 1);
      const at = (cx: number, cy: number) => p.data[(cy * p.w + cx) * 4]! / 255;
      const u = fx - x0;
      const v = fy - y0;
      return (at(x0, y0) * (1 - u) + at(x1, y0) * u) * (1 - v) + (at(x0, y1) * (1 - u) + at(x1, y1) * u) * v;
    };
    let checked = 0;
    for (let x = 0; x <= 4; x += 0.05) {
      for (let y = 0; y <= 2; y += 0.25) {
        const v = lightAtField(field, x, y);
        expect(Math.abs(texel(x, y) - v)).toBeLessThanOrEqual(0.5 / 255 + 1e-9);
        // 8-bit storage can only flip a point within half a step of the band edge.
        if (Math.abs(v - dark) > 1 / 255) {
          expect(texel(x, y) >= dark).toBe(isLit(field, x, y, dark));
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
    expect(isLit(field, 0.5, 1, dark)).toBe(true);
    expect(isLit(field, 3.8, 1, dark)).toBe(false);
  });
});

// ---------- crouch-safe zone: the sim's crouch rule, sampled over the cone ----------

const Stance: ComponentType<{ crouched: boolean }> = { id: "stance", defaults: () => ({ crouched: false }), schema: { crouched: { kind: "bool" } } };

// A guard at tile (2, 6) looking east, a lit room, and optionally a table (a low prop) on tile (4, 6).
function scene(table: boolean, player = { x: 5.5, y: 6.5 }, crouched = true) {
  const w = new World(7);
  const sched = new Scheduler(w);
  const pm = new PluginManager({ registerComponent: (t) => w.register(t), registerSystem: (s, order) => sched.addSystem(s, order) });
  expect(pm.install([basePlugin, solidPlugin, moverPlugin, actorsPlugin, objectsPlugin, createSensesPlugin(cfg)]).ok).toBe(true);
  w.register(Stance as ComponentType<unknown>);
  const g = w.create();
  w.add(g, Transform, { x: 2.5, y: 6.5, floor: 0, rot: 0 });
  const o = cfg.observers.guard;
  w.add(g, Observer, { kind: "guard", cosHalf: o.cosHalf, range: o.rangeUnits, active: true });
  const p = w.create();
  w.add(p, Transform, { x: player.x, y: player.y, floor: 0, rot: 0 });
  w.add(p, Role, { kind: "player" });
  w.add(p, Solid, { blocks: "move", shape: "circle", radius: 90 });
  w.add(p, Stance, { crouched });
  const lamp = w.create();
  w.add(lamp, Transform, { x: 5, y: 6, floor: 0, rot: 0 });
  w.add(lamp, Light, { radius: 4096, intensity: 100 });
  if (table) {
    const t = w.create();
    w.add(t, Transform, { x: 4, y: 6, floor: 0, rot: 0 });
    w.add(t, Solid, { blocks: "move", shape: "tiles", w: 1, h: 1 });
  }
  bindOccupancy(w, { size: { w: 24, h: 24 }, floors: [{ id: 0, blocks: [], edges: [] }] });
  const view: ObserverView = { id: g, x: 2.5, y: 6.5, floor: 0, rot: 0, kind: "guard", cosHalf: o.cosHalf / 1000, range: o.rangeUnits / U, rangeFloor: cfg.light.rangeFloor / 1000, active: true, overhead: false, meter: 0, stage: "unaware", inSight: false, hold: false };
  return { w, sched, g, p, view };
}

describe("crouch-safe zone", () => {
  it("is exactly where the sim's vision loses a crouched player", () => {
    const seen: boolean[] = [];
    for (const spot of [
      { x: 5.5, y: 6.5 },
      { x: 6.5, y: 6.6 },
      { x: 5.5, y: 7.6 },
      { x: 4.6, y: 7.4 },
      { x: 6.8, y: 7.3 },
    ]) {
      const s = scene(true, spot);
      const safe = crouchSafeTest(s.w, s.p)(s.view)!;
      s.sched.step();
      const d = detectionOf(cfg, s.w, s.g)!;
      expect(safe(spot.x, spot.y), JSON.stringify(spot)).toBe(!d.inSight && d.visibleRays === 0);
      seen.push(d.inSight);
    }
    // Both outcomes occur: hidden behind the table, and seen past its edge.
    expect(seen).toContain(true);
    expect(seen).toContain(false);
  });

  it("is empty with no low prop, and for an overhead eye", () => {
    const s = scene(false);
    const safe = crouchSafeTest(s.w, s.p)(s.view)!;
    const poly = conePolygon(s.view, []);
    expect(safeGrid(poly, safe)).toBeUndefined();
    expect(crouchSafeTest(s.w, s.p)({ ...s.view, overhead: true })).toBeUndefined();
  });

  it("covers the floor behind the table and not the floor in front of it", () => {
    const s = scene(true);
    const g = safeGrid(conePolygon(s.view, []), crouchSafeTest(s.w, s.p)(s.view)!)!;
    expect(g).toBeDefined();
    expect(safeAt(g, 5.6, 6.5)).toBe(true);
    expect(safeAt(g, 3.6, 6.5)).toBe(false);
    expect(safeAt(g, 5.6, 8.5)).toBe(false);
  });
});

describe("safeGrid geometry", () => {
  const cone = [0, 0, 6, -3, 6, 3];

  it("samples only inside the cone polygon", () => {
    expect(pointInPoly(cone, 3, 0)).toBe(true);
    expect(pointInPoly(cone, 3, 2.5)).toBe(false);
    const g = safeGrid(cone, () => true)!;
    expect(safeAt(g, 5, 0)).toBe(true);
    expect(safeAt(g, 2, 1.9)).toBe(false);
  });

  it("finds a shadow behind a prop and keeps its edge to a cell", () => {
    // A shadow wedge behind x = 3: safe when |y| < 0.5 x / 3 and x > 3.
    const rule = (x: number, y: number) => x > 3 && Math.abs(y) < (0.5 * x) / 3;
    const g = safeGrid(cone, rule)!;
    let wrong = 0;
    for (let x = 0.1; x < 6; x += 0.1) for (let y = -2.9; y < 2.9; y += 0.1) if (pointInPoly(cone, x, y) && safeAt(g, x, y) !== rule(Math.floor(x / g.cell) * g.cell + g.cell / 2, Math.floor(y / g.cell) * g.cell + g.cell / 2)) wrong++;
    expect(wrong).toBe(0);
    expect(safeGrid(cone, () => false)).toBeUndefined();
  });
});

describe("alert fill", () => {
  it("grows from the eye with the meter and reaches the player when full", () => {
    const eye = { x: 0, y: 0 };
    const player = { x: 4, y: 0 };
    expect(alertReach(0, eye, player, 6)).toBe(0);
    expect(alertReach(0.5, eye, player, 6)).toBeCloseTo(2);
    expect(alertReach(1, eye, player, 6)).toBeCloseTo(4);
    expect(alertReach(1, eye, { x: 9, y: 0 }, 6)).toBe(6);
  });
});

describe("unseen rooms as a blueprint", () => {
  const rooms = [
    { id: "a", rects: [{ x: 0, z: 0, w: 3, d: 2 }] },
    { id: "b", rects: [{ x: 4, z: 0, w: 2, d: 2 }] },
  ];

  it("a room is seen when he stands in it or sees any tile of it", () => {
    expect([...visibleRooms(rooms, { x: 1, y: 1 }, () => false)]).toEqual(["a"]);
    expect([...visibleRooms(rooms, { x: 1, y: 1 }, (x) => x > 4.9)]).toEqual(["a", "b"]);
  });

  it("the mask marks seen rooms and lets a wall tile follow a seen neighbour", () => {
    const m = roomMask(rooms, new Set(["a"]), 7, 2, 1);
    expect([...m.slice(0, 7)]).toEqual([255, 255, 255, 255, 0, 0, 0]);
  });
});
