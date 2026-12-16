import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildMapIndex, checkParams, parseMap, validateMap } from "../src/index.ts";

const fixture = () => JSON.parse(readFileSync(new URL("../../../maps/fixtures/two-floor.json", import.meta.url), "utf8"));
const end = (floor: number, x: number, y: number) => ({ floor, at: { x, y } });
const stairs = (extra: object = {}) => ({ id: "s", kind: "stairs", ends: [end(0, 7, 2), end(1, 7, 2)], ...extra });

const withConnectors = (connectors: unknown) => ({ ...fixture(), connectors });
const errorsOf = (m: unknown) => {
  const r = validateMap(m);
  if (r.ok) throw new Error("expected invalid");
  return r.errors.join("\n");
};

describe("floors", () => {
  it("keeps the minimal floor shape valid and accepts label and elevation", () => {
    const m = { version: 1, name: "t", tile: 10, size: { w: 4, h: 4 }, seed: 1, floors: [{ id: 0, rooms: [], walls: [] }] };
    expect(validateMap(m).ok).toBe(true);
  });

  it("rejects a bad label or elevation", () => {
    const m = fixture();
    m.floors[1].label = "";
    m.floors[1].elevation = "high";
    const e = errorsOf(m);
    expect(e).toMatch(/floors\[1\]\.label/);
    expect(e).toMatch(/floors\[1\]\.elevation/);
  });
});

describe("connectors", () => {
  it("validates the two-floor fixture without warnings", () => {
    const r = validateMap(fixture());
    expect(r.ok).toBe(true);
    expect(r.warnings).toEqual([]);
    expect(parseMap(fixture()).connectors).toHaveLength(2);
  });

  it("allows a vent on one floor but not stairs", () => {
    const sameFloorVent = { id: "v", kind: "vent", ends: [end(0, 2, 2), end(0, 4, 4)] };
    expect(validateMap(withConnectors([stairs(), sameFloorVent])).ok).toBe(true);
    const e = errorsOf(withConnectors([stairs(), { id: "s2", kind: "stairs", ends: [end(0, 2, 2), end(0, 4, 4)] }]));
    expect(e).toMatch(/connectors\[1\]\.ends: stairs ends must be on different floors/);
  });

  it("allows an elevator with three ends, rejects three-end stairs", () => {
    const m = fixture();
    m.floors.push({ id: 2, rooms: [], blocks: [] });
    const lift = { id: "lift", kind: "elevator", ends: [end(0, 9, 2), end(1, 9, 2), end(2, 9, 2)] };
    expect(validateMap({ ...m, connectors: [lift] }).warnings).toEqual([]);
    expect(errorsOf({ ...m, connectors: [{ ...lift, kind: "stairs" }] })).toMatch(/stairs needs 2 ends, got 3/);
  });

  it("rejects dangling floors, unknown kinds and duplicate ids", () => {
    const e = errorsOf(
      withConnectors([
        stairs(),
        stairs({ ends: [end(0, 7, 2), end(9, 7, 2)] }),
        { id: "q", kind: "teleporter", ends: [end(0, 1, 1), end(1, 1, 1)] },
      ]),
    );
    expect(e).toMatch(/connectors\[1\]\.id: duplicate connector id "s" \(first used at connectors\[0\]\.id\)/);
    expect(e).toMatch(/connectors\[1\]\.ends\[1\]\.floor: floor 9 does not exist/);
    expect(e).toMatch(/connectors\[2\]\.kind: unknown connector kind "teleporter"/);
  });

  it("rejects ends outside the map, inside a wall, and a vent end reused", () => {
    const e = errorsOf(
      withConnectors([
        stairs({ ends: [end(0, 12, 2), end(1, 3, 0)] }),
        { id: "v", kind: "vent", ends: [end(0, 2, 2), end(0, 2, 2)] },
      ]),
    );
    expect(e).toMatch(/ends\[0\]\.at: 12,2 is outside the 12x10 map/);
    expect(e).toMatch(/ends\[1\]\.at: 3,0 is inside block 0 of floor 1/);
    expect(e).toMatch(/connectors\[1\]\.ends\[1\]\.at: .*used by another end/);
  });

  it("rejects bad oneWay and tags", () => {
    const e = errorsOf(withConnectors([stairs({ oneWay: "yes", tags: ["ok", ""] })]));
    expect(e).toMatch(/oneWay/);
    expect(e).toMatch(/tags/);
  });

  it("rejects a non-array", () => {
    expect(errorsOf(withConnectors({}))).toMatch(/^connectors: must be an array/);
  });

  it("warns, without failing, for a floor no connector reaches", () => {
    const m = fixture();
    m.floors.push({ id: 2, rooms: [], blocks: [] });
    const r = validateMap(m);
    expect(r.ok).toBe(true);
    expect(r.warnings.join("\n")).toMatch(/floor 2 is not reached by any connector/);
    expect(r.warnings.join("\n")).not.toMatch(/floor 0|floor 1/);
  });

  it("counts a same-floor vent as not reaching a floor", () => {
    const m = withConnectors([{ id: "v", kind: "vent", ends: [end(0, 2, 2), end(0, 4, 4)] }]);
    expect(validateMap(m).warnings.join("\n")).toMatch(/floor 0 is not reached[\s\S]*floor 1 is not reached/);
  });

  it("stays quiet for a single-floor map without connectors", () => {
    const m = fixture();
    m.floors.pop();
    delete m.connectors;
    expect(validateMap(m).warnings).toEqual([]);
  });

  it("warns for a floor that can be entered but not left", () => {
    const r = validateMap(withConnectors([stairs({ oneWay: true })]));
    expect(r.ok).toBe(true);
    expect(r.warnings.join("\n")).toMatch(/floor 1 can be entered but not left/);
    expect(r.warnings.join("\n")).not.toMatch(/floor 0/);
  });

  it("is quiet when a one-way drop has a way back", () => {
    const back = { id: "back", kind: "ladder", ends: [end(1, 9, 2), end(0, 9, 2)] };
    expect(validateMap(withConnectors([stairs({ oneWay: true }), back])).warnings).toEqual([]);
  });

  it("handles many floors and connectors", () => {
    const n = 300;
    const floors = Array.from({ length: n }, (_, i) => ({ id: i, rooms: [], blocks: [] }));
    const connectors = Array.from({ length: n - 1 }, (_, i) => ({ id: `c${i}`, kind: "stairs", ends: [end(i, 1, 1), end(i + 1, 1, 1)] }));
    const r = validateMap({ ...fixture(), floors, connectors });
    expect(r.ok).toBe(true);
    expect(r.warnings).toEqual([]);
  });
});

describe("connector params", () => {
  const table = { c: { kind: "connector" as const }, floor: { kind: "floor" as const, optional: true } };
  const run = (params: unknown) => {
    const errs: string[] = [];
    checkParams(params, "p", table, (p, m) => errs.push(`${p}: ${m}`), buildMapIndex(parseMap(fixture())));
    return errs;
  };

  it("indexes connectors by id with their floors", () => {
    expect([...buildMapIndex(parseMap(fixture())).connectorFloors.get("stairs-a")!].sort()).toEqual([0, 1]);
  });

  it("accepts known ids and flags unknown or off-floor ones", () => {
    expect(run({ c: "stairs-a" })).toEqual([]);
    expect(run({ c: "nope" })).toEqual(['p.c: connector "nope" does not exist in the map']);
    expect(run({ c: "stairs-a", floor: 5 })).toContain('p.c: connector "stairs-a" has no end on floor 5');
    expect(run({ c: 3 })).toEqual(["p.c: must be a connector id string"]);
  });
});
