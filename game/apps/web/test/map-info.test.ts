import { describe, expect, it } from "vitest";
import type { ArtPack, EntityView, WorldView } from "@llmstealth/render-api";
import type { MapData } from "@llmstealth/schema";
import { itemBadges, labelAlpha, lockBadges } from "../src/iso/map-info.js";
import { arcRuns, dashes, labelSpot, ribbon, routeTints } from "../src/iso/stealth-view.js";

const entries = new Map<string, { category: string; tags: string[]; size: [number, number] }>([
  ["door.basic", { category: "structure", tags: ["door", "interactive"], size: [1, 0.2] }],
  ["note.readable", { category: "item", tags: ["interactive", "readable"], size: [0.4, 0.3] }],
  ["keycard.basic", { category: "item", tags: ["interactive", "key"], size: [0.3, 0.2] }],
  ["pickup.coin", { category: "item", tags: ["interactive", "throwable"], size: [0.2, 0.2] }],
  ["guard.basic", { category: "character", tags: [], size: [0.7, 0.7] }],
]);
const art = {
  entries,
  tokens: {
    colors: {},
    interactive: {
      tag: "interactive",
      skipTags: ["door"],
      classes: [
        { id: "objective", dynamic: "mission.current", color: "interactive.objective", badge: "objective", emphasis: "current" },
        { id: "key", tags: ["key"], color: "interactive.key", badge: "key", emphasis: "normal" },
        { id: "lure", tags: ["throwable"], color: "interactive.lure", badge: "lure", emphasis: "normal" },
        { id: "doc", tags: ["readable"], color: "interactive.doc", badge: "doc", emphasis: "quiet" },
      ],
      emphasis: { current: { badgeAlpha: 1 }, normal: { badgeAlpha: 0.9 }, quiet: { badgeAlpha: 0.55 } },
    },
  },
} as unknown as ArtPack;

const edge = { x: 4, y: 2, axis: "h" as const, len: 1 };
const ent = (id: number, sprite: string, o: Partial<EntityView> = {}): EntityView => ({ id, x: id, y: 1, floor: 0, rot: 0, sprite, ...o });
const view = (entities: EntityView[], current: number[] = []): WorldView =>
  ({ tick: 0, map: { floors: [{ id: 0 }] } as unknown as MapData, entities, mission: { current } }) as unknown as WorldView;

describe("door lock badge", () => {
  it("only on a shut locked door on this floor", () => {
    const v = view([
      ent(1, "door.basic", { edge, locked: true }),
      ent(2, "door.basic", { edge, locked: true, active: false }),
      ent(3, "door.basic", { edge, locked: false }),
      ent(4, "door.basic", { edge, locked: true, floor: 1 }),
      ent(5, "keycard.basic", { locked: true }),
    ]);
    expect(lockBadges(v, art, 0).map((b) => b.id)).toEqual([1]);
  });
});

describe("item badges", () => {
  it("follow the 2D class rules: doors and coins skipped, the current objective left to its pin", () => {
    const v = view([ent(1, "door.basic", { edge }), ent(2, "note.readable"), ent(3, "keycard.basic"), ent(4, "pickup.coin"), ent(5, "guard.basic"), ent(6, "note.readable")], [6]);
    const b = itemBadges(v, art, 0);
    expect(b.map((x) => [x.id, x.badge])).toEqual([
      [2, "doc"],
      [3, "key"],
    ]);
    // A quiet 2D badge is raised so it reads over the 3D scene.
    expect(b[0]!.alpha).toBeGreaterThanOrEqual(0.8);
  });
});

describe("room labels fade with zoom", () => {
  it("full at the overview, faint at the closest zoom", () => {
    expect(labelAlpha(1)).toBeCloseTo(0.9);
    expect(labelAlpha(2.6)).toBeLessThan(0.3);
    expect(labelAlpha(1.5)).toBeLessThan(labelAlpha(1.2));
  });
});

describe("cone ribbons and range arc", () => {
  it("a ribbon has two triangles per segment, width as asked", () => {
    const t = ribbon([0, 0, 2, 0], 0.1, 0.05, false);
    expect(t).toHaveLength(18);
    const zs = t.filter((_, i) => i % 3 === 2);
    expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(0.1);
    expect(ribbon([0, 0, 1, 0, 1, 1], 0.1, 0, true)).toHaveLength(54);
  });

  it("arc runs keep only the ray ends at full range", () => {
    // Eye at 0,0, range 5: rays 1-2 at full range, 3 cut by a wall, 4-5 full again.
    const poly = [0, 0, 5, 0, 4.9, 1, 2, 1.5, 4, 3, 3, 4];
    const runs = arcRuns(poly, Math.hypot(4.9, 1));
    expect(runs).toHaveLength(2);
    expect(runs[0]).toEqual([5, 0, 4.9, 1]);
  });

  it("dashes split a line by length", () => {
    const d = dashes([0, 0, 1, 0], 0.3, 0.2);
    expect(d).toHaveLength(2);
    expect(d[0]![2]).toBeCloseTo(0.3);
    expect(d[1]![0]).toBeCloseTo(0.5);
  });
});

describe("route ghost ties to its guard", () => {
  it("a distinct, stable tint per guard", () => {
    const a = routeTints([9, 3, 7]);
    expect(new Set(a.values()).size).toBe(3);
    expect(routeTints([7, 3, 9]).get(7)).toBe(a.get(7));
  });

  it("the label sits at a path end off the player", () => {
    const p = { x: 0, y: 0 };
    expect(labelSpot([{ x: 0.5, y: 0 }, { x: 2, y: 0 }, { x: 4, y: 0 }, { x: 6, y: 0 }], p)).toEqual({ x: 4, y: 0 });
    expect(labelSpot([{ x: 0.5, y: 0 }], p)).toBeUndefined();
  });
});
