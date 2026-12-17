import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validateMap } from "@llmstealth/schema";
import { CHECKPOINT_MIN_SECONDS, CheckpointTracker, safeRooms, usesCheckpoints } from "../src/checkpoint.ts";

const map = () => JSON.parse(readFileSync(new URL("../../../maps/harbour-4b.json", import.meta.url), "utf8"));
const withSafe = (ids: string[]) => {
  const m = map();
  for (const z of m.floors[0].zones) if (ids.includes(z.id)) z.safeRoom = true;
  return m;
};
const entered = (actor: number, zone: string, tick: number) => ({ type: "zone_entered", tick, payload: { actor, zone, tick } }) as never;

describe("checkpoints at safe rooms (engine hook, critic round 3 Q8)", () => {
  it("maps may tag a zone as a safe room; the schema checks the tag", () => {
    expect(validateMap(withSafe(["storage"])).ok).toBe(true);
    const bad = map();
    bad.floors[0].zones[0].safeRoom = "yes";
    expect(validateMap(bad).ok).toBe(false);
    expect([...safeRooms(withSafe(["storage", "hall"]))].sort()).toEqual(["hall", "storage"]);
  });

  it("only missions longer than 6 minutes use them", () => {
    expect(CHECKPOINT_MIN_SECONDS).toBe(360);
    expect(usesCheckpoints(130)).toBe(false);
    expect(usesCheckpoints(null)).toBe(false);
    expect(new CheckpointTracker(withSafe(["storage"]), 130).enabled).toBe(false);
    expect(new CheckpointTracker(withSafe(["storage"]), 480).enabled).toBe(true);
  });

  it("saves the first entry of each safe room by the player, and nothing else", () => {
    const t = new CheckpointTracker(withSafe(["storage", "hall"]), 480);
    expect(t.observe([entered(9, "storage", 100)], 1)).toBeUndefined();
    expect(t.observe([entered(1, "corridor", 120)], 1)).toBeUndefined();
    expect(t.observe([entered(1, "storage", 200)], 1)).toEqual({ zone: "storage", tick: 200 });
    expect(t.observe([entered(1, "corridor", 260), entered(1, "storage", 300)], 1)).toBeUndefined();
    expect(t.observe([entered(1, "hall", 400)], 1)).toEqual({ zone: "hall", tick: 400 });
    expect(t.last).toEqual({ zone: "hall", tick: 400 });
  });

  it("a sidecar can force them on; listed clock steps save once, only when the quiet check says so", () => {
    const step = (id: string, tick: number) => ({ type: "clock_step", tick, payload: { clock: "x", step: id, tick } }) as never;
    expect(new CheckpointTracker(map(), 130, { enabled: true, steps: ["lock"] }).enabled).toBe(true);
    expect(new CheckpointTracker(map(), 130, { enabled: false, steps: ["lock"] }).enabled).toBe(false);
    const t = new CheckpointTracker(map(), null, { enabled: true, steps: ["lock"] });
    expect(t.observe([step("lock", 4000)], 1)).toBeUndefined();
    expect(t.observe([step("lock", 4000)], 1, () => false)).toBeUndefined();
    expect(t.observe([step("shift", 2000)], 1, () => true)).toBeUndefined();
    expect(t.observe([step("lock", 4000)], 1, () => true)).toEqual({ zone: "lock", tick: 4000 });
    expect(t.observe([step("lock", 4000)], 1, () => true)).toBeUndefined();
  });

  it("the older levels have no safe rooms (c1-l3 is the first to use checkpoints)", () => {
    for (const id of ["harbour-4b", "c1-l1", "c1-l2"]) {
      const m = JSON.parse(readFileSync(new URL(`../../../maps/${id}.json`, import.meta.url), "utf8"));
      expect(safeRooms(m).size, id).toBe(0);
    }
  });
});
