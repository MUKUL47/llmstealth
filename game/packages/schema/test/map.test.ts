import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MapError, buildZoneLookup, parseMap, validateEntities, validateMap } from "../src/index.ts";

const good = () => ({
  version: 1,
  name: "t",
  tile: 10,
  size: { w: 10, h: 10 },
  seed: 1,
  floors: [
    {
      id: 0,
      rooms: [{ id: "a", label: "A", rect: { x: 1, y: 1, w: 3, h: 3 }, lit: true }],
      walls: [{ x: 0, y: 0, w: 10, h: 1 }],
    },
  ],
});

const errorsOf = (m: unknown) => {
  const r = validateMap(m);
  if (r.ok) throw new Error("expected invalid");
  return r.errors;
};

describe("validateMap", () => {
  it("accepts a minimal map", () => {
    expect(validateMap(good()).ok).toBe(true);
  });

  it("rejects non-objects", () => {
    expect(errorsOf(null)[0]).toMatch(/must be an object/);
  });

  it("names the path of each problem and reports all of them", () => {
    const m = good();
    (m as { version: number }).version = 2; // legacy key, so only valid as 1
    m.size.w = 0;
    m.floors[0]!.rooms[0]!.label = "";
    const e = errorsOf(m);
    expect(e.some((s) => s.startsWith("version:"))).toBe(true);
    expect(e.some((s) => s.startsWith("size:"))).toBe(true);
    expect(e.some((s) => s.startsWith("floors[0].rooms[0].label:"))).toBe(true);
  });

  it("rejects a wall outside the map", () => {
    const m = good();
    m.floors[0]!.walls.push({ x: 8, y: 0, w: 5, h: 1 });
    expect(errorsOf(m).join("\n")).toMatch(/floors\[0\]\.walls\[1\]: rect 8,0 5x1 leaves the 10x10 map/);
  });

  it("rejects fractional and empty rects", () => {
    const m = good();
    m.floors[0]!.walls.push({ x: 0.5, y: 0, w: 1, h: 1 }, { x: 0, y: 0, w: 0, h: 1 });
    const e = errorsOf(m);
    expect(e.some((s) => /walls\[1\].*integer/.test(s))).toBe(true);
    expect(e.some((s) => /walls\[2\].*at least 1/.test(s))).toBe(true);
  });

  it("rejects duplicate room ids, overlapping rooms and walls inside rooms", () => {
    const m = good();
    m.floors[0]!.rooms.push({ id: "a", label: "B", rect: { x: 2, y: 2, w: 3, h: 3 }, lit: false });
    m.floors[0]!.walls.push({ x: 1, y: 1, w: 1, h: 1 });
    const e = errorsOf(m).join("\n");
    expect(e).toMatch(/duplicate room id "a"/);
    expect(e).toMatch(/rooms "a" and "a" overlap/);
    expect(e).toMatch(/wall 1 overlaps room "a"/);
  });

  it("requires floor 0 first and unique floor ids", () => {
    const m = good();
    m.floors[0]!.id = 3;
    expect(errorsOf(m).join("\n")).toMatch(/first floor must have id 0/);
    const n = good();
    n.floors.push({ ...n.floors[0]!, rooms: [], walls: [] });
    expect(errorsOf(n).join("\n")).toMatch(/duplicate floor id 0/);
  });

  it("requires a boolean lit flag", () => {
    const m = good();
    (m.floors[0]!.rooms[0] as { lit: unknown }).lit = "yes";
    expect(errorsOf(m).join("\n")).toMatch(/lit: must be true or false/);
  });
});

describe("parseMap", () => {
  it("throws a MapError listing the problems", () => {
    expect(() => parseMap({})).toThrow(MapError);
    expect(() => parseMap({})).toThrow(/invalid map:\n {2}- schemaVersion:/);
  });
});

describe("maps/test-map.json", () => {
  const raw = JSON.parse(readFileSync(new URL("../../../maps/test-map.json", import.meta.url), "utf8"));

  it("loads and validates", () => {
    const map = parseMap(raw);
    expect(map.floors[0]!.rooms.map((r) => r.label)).toEqual([
      "Office",
      "Storage",
      "Corridor",
      "Lounge",
      "Workshop",
      "Vault",
    ]);
  });

  it("leaves the prototype's five-tile door gaps open", () => {
    const map = parseMap(raw);
    const solid = new Set<string>();
    for (const w of map.floors[0]!.walls)
      for (let x = w.x; x < w.x + w.w; x++) for (let y = w.y; y < w.y + w.h; y++) solid.add(`${x},${y}`);
    for (const x of [15, 16, 17, 18, 19, 53, 54, 55, 56, 57]) expect(solid.has(`${x},21`)).toBe(false);
    for (const x of [10, 11, 12, 13, 14, 43, 44, 45, 46, 47, 67, 68, 69, 70, 71]) expect(solid.has(`${x},29`)).toBe(false);
    for (const y of [8, 9, 10, 11, 12]) expect(solid.has(`39,${y}`)).toBe(false);
    for (const y of [38, 39, 40, 41, 42]) expect(solid.has(`55,${y}`)).toBe(false);
  });
});

describe("entities", () => {
  const withEntities = (entities: unknown) => {
    const m = good() as { floors: Array<Record<string, unknown>> };
    m.floors[0]!.entities = entities;
    return m;
  };
  const door = (extra: object = {}) => ({ asset: "door.basic", at: { x: 2, y: 2 }, rot: 0, ...extra });

  it("accepts two entities, one named with overrides", () => {
    const m = withEntities([door({ id: "d1", overrides: { "lockable.locked": true } }), door({ rot: 270 })]);
    expect(validateMap(m).ok).toBe(true);
  });

  it("allows maps without entities", () => {
    expect(validateMap(good()).ok).toBe(true);
  });

  it("rejects a non-array", () => {
    expect(errorsOf(withEntities({}))[0]).toMatch(/^floors\[0\]\.entities: must be an array/);
  });

  it("rejects a bad asset id", () => {
    expect(errorsOf(withEntities([door({ asset: "" })]))[0]).toMatch(/^floors\[0\]\.entities\[0\]\.asset:/);
    expect(errorsOf(withEntities([door({ asset: 3 })]))[0]).toMatch(/\.asset:/);
  });

  it("rejects bad or out-of-map positions with the path", () => {
    const e = errorsOf(withEntities([door(), door(), door(), door({ at: { x: 10, y: 0 } }), door({ at: { x: 1.5, y: 0 } }), door({ at: { x: -1, y: 0 } })]));
    expect(e).toHaveLength(3);
    expect(e[0]).toMatch(/^floors\[0\]\.entities\[3\]\.at: 10,0 is outside the 10x10 map/);
    expect(e[1]).toMatch(/entities\[4\]\.at: must be \{ x, y \} with integer/);
    expect(e[2]).toMatch(/entities\[5\]\.at/);
  });

  it("accepts the map corner and rejects the far edge", () => {
    expect(validateMap(withEntities([door({ at: { x: 9, y: 9 } })])).ok).toBe(true);
    expect(errorsOf(withEntities([door({ at: { x: 0, y: 10 } })]))[0]).toMatch(/\.at:/);
  });

  it("rejects rotations other than 0, 90, 180, 270", () => {
    expect(errorsOf(withEntities([door({ rot: 45 })]))[0]).toMatch(/entities\[0\]\.rot: must be one of/);
    const noRot = { asset: "a.b", at: { x: 1, y: 1 } };
    expect(errorsOf(withEntities([noRot]))[0]).toMatch(/entities\[0\]\.rot/);
  });

  it("rejects duplicate ids within a floor and across floors", () => {
    const e = errorsOf(withEntities([door({ id: "x" }), door({ id: "x" })]));
    expect(e[0]).toMatch(/^floors\[0\]\.entities\[1\]\.id: duplicate entity id "x" \(first used at floors\[0\]\.entities\[0\]\.id\)/);

    const m = good() as { floors: Array<Record<string, unknown>> };
    m.floors[0]!.entities = [door({ id: "x" })];
    m.floors.push({ id: 1, rooms: [], walls: [], entities: [door({ id: "x" })] });
    expect(errorsOf(m)[0]).toMatch(/^floors\[1\]\.entities\[0\]\.id: duplicate/);
  });

  it("rejects an empty or non-string id", () => {
    expect(errorsOf(withEntities([door({ id: "" })]))[0]).toMatch(/entities\[0\]\.id:/);
    expect(errorsOf(withEntities([door({ id: 4 })]))[0]).toMatch(/entities\[0\]\.id:/);
  });

  it("rejects overrides that are not flat dotted keys", () => {
    expect(errorsOf(withEntities([door({ overrides: [] })]))[0]).toMatch(/entities\[0\]\.overrides: must be an object/);
    expect(errorsOf(withEntities([door({ overrides: { locked: true } })]))[0]).toMatch(/overrides\["locked"\]: key must be dotted/);
    expect(errorsOf(withEntities([door({ overrides: { "a.b": { c: 1 } } })]))[0]).toMatch(/overrides\["a.b"\]: value must be/);
    expect(errorsOf(withEntities([door({ overrides: { "a.b": null } })]))[0]).toMatch(/value must be/);
  });

  describe("asset lookup hook", () => {
    const lookup = (id: string) => (id === "door.basic" ? { overrideKeys: new Set(["lockable.locked"]) } : undefined);

    it("is skipped when no lookup is given", () => {
      expect(validateMap(withEntities([door({ asset: "nope.x", overrides: { "any.thing": 1 } })])).ok).toBe(true);
    });

    it("checks asset ids and override keys when given", () => {
      expect(validateMap(withEntities([door({ overrides: { "lockable.locked": true } })]), lookup).ok).toBe(true);
      const e = (m: unknown) => {
        const r = validateMap(m, lookup);
        if (r.ok) throw new Error("expected invalid");
        return r.errors;
      };
      expect(e(withEntities([door({ asset: "nope.x" })]))[0]).toMatch(/entities\[0\]\.asset: unknown asset "nope.x"/);
      expect(e(withEntities([door({ overrides: { "lockable.keyId": "k" } })]))[0]).toMatch(/no overridable field "lockable.keyId"/);
    });

    it("validateEntities runs on an already parsed map", () => {
      const m = parseMap(withEntities([door({ asset: "nope.x" })]));
      expect(validateEntities(m)).toEqual([]);
      expect(validateEntities(m, lookup)[0]).toMatch(/^floors\[0\]\.entities\[0\]\.asset: unknown asset/);
    });
  });
});

describe("zones", () => {
  const zone = (o: Record<string, unknown> = {}) => ({
    id: "z",
    name: "Z",
    rects: [{ x: 1, y: 1, w: 3, h: 3 }],
    access: "public",
    light: 1,
    roles: [],
    ...o,
  });
  const withZones = (zones: unknown) => {
    const m = good() as { floors: Array<Record<string, unknown>> };
    m.floors[0]!.zones = zones;
    return m;
  };

  it("accepts a zone covering its room with no warnings", () => {
    const r = validateMap(withZones([zone()]));
    expect(r.ok).toBe(true);
    expect(r.warnings).toEqual([]);
  });

  it("warns, without failing, for room tiles outside any zone, and stays quiet when a floor has no zones key", () => {
    const partial = validateMap(withZones([zone({ rects: [{ x: 1, y: 1, w: 3, h: 2 }] })]));
    expect(partial.ok).toBe(true);
    expect(partial.warnings.join("\n")).toMatch(/room "a" has 3 of 9 tiles outside any zone/);
    expect(validateMap(good()).warnings).toEqual([]);
    expect(() => parseMap(withZones([zone({ rects: [{ x: 1, y: 1, w: 1, h: 1 }] })]))).not.toThrow();
  });

  it("rejects overlapping zones, including across rects", () => {
    const m = withZones([zone(), zone({ id: "y", rects: [{ x: 6, y: 6, w: 1, h: 1 }, { x: 3, y: 3, w: 2, h: 2 }] })]);
    expect(errorsOf(m).join("\n")).toMatch(/zones "z" and "y" overlap/);
  });

  it("allows touching zones", () => {
    expect(validateMap(withZones([zone(), zone({ id: "y", rects: [{ x: 4, y: 1, w: 2, h: 3 }] })])).ok).toBe(true);
  });

  it("rejects bad fields", () => {
    const e = errorsOf(
      withZones([
        zone({ id: "", name: "", access: "secret", light: 1.5, roles: ["", "a"], rects: [] }),
        zone({ id: "p", access: "public", roles: ["guard"] }),
        zone({ id: "p", rects: [{ x: 9, y: 9, w: 5, h: 5 }] }),
      ]),
    ).join("\n");
    expect(e).toMatch(/zones\[0\]\.id/);
    expect(e).toMatch(/zones\[0\]\.name/);
    expect(e).toMatch(/zones\[0\]\.access/);
    expect(e).toMatch(/zones\[0\]\.light.*0 to 1/);
    expect(e).toMatch(/zones\[0\]\.roles/);
    expect(e).toMatch(/zones\[0\]\.rects/);
    expect(e).toMatch(/zones\[1\]\.roles.*public/);
    expect(e).toMatch(/duplicate zone id "p"/);
    expect(e).toMatch(/zones\[2\]\.rects\[0\].*leaves the 10x10 map/);
  });

  it("looks up zones by tile, with edges, walls, unzoned tiles and off-map", () => {
    const map = parseMap(withZones([zone(), zone({ id: "y", rects: [{ x: 4, y: 1, w: 2, h: 3 }] })]));
    const { zoneAt } = buildZoneLookup(map);
    expect(zoneAt(0, 1, 1)).toBe("z");
    expect(zoneAt(0, 3, 3)).toBe("z");
    expect(zoneAt(0, 4, 3)).toBe("y");
    expect(zoneAt(0, 5, 1)).toBe("y");
    expect(zoneAt(0, 0, 0)).toBeUndefined();
    expect(zoneAt(0, 6, 1)).toBeUndefined();
    expect(zoneAt(0, 1, 4)).toBeUndefined();
    expect(zoneAt(0, -1, 1)).toBeUndefined();
    expect(zoneAt(0, 10, 1)).toBeUndefined();
    expect(zoneAt(0, 1, 10)).toBeUndefined();
    expect(zoneAt(1, 1, 1)).toBeUndefined();
    expect(zoneAt(0, 1.5, 1)).toBeUndefined();
  });

  describe("maps/test-map.json", () => {
    const raw = JSON.parse(readFileSync(new URL("../../../maps/test-map.json", import.meta.url), "utf8"));
    it("has rule zones and no warnings", () => {
      const r = validateMap(raw);
      expect(r.ok).toBe(true);
      expect(r.warnings).toEqual([]);
      const map = parseMap(raw);
      const vault = map.floors[0]!.zones!.find((z) => z.id === "vault")!;
      expect(vault).toMatchObject({ access: "restricted", roles: ["guard", "captain"] });
      expect(map.floors[0]!.zones!.find((z) => z.id === "storage")!.light).toBe(0);
    });
    it("resolves tiles to zones and leaves walls outside", () => {
      const { zoneAt } = buildZoneLookup(parseMap(raw));
      expect(zoneAt(0, 60, 40)).toBe("vault");
      expect(zoneAt(0, 50, 10)).toBe("storage");
      expect(zoneAt(0, 39, 3)).toBeUndefined();
      expect(zoneAt(0, 20, 21)).toBeUndefined();
    });
    it("keeps lit consistent with zone light for same-named rooms", () => {
      const f = parseMap(raw).floors[0]!;
      for (const r of f.rooms) expect(f.zones!.find((z) => z.id === r.id)!.light > 0).toBe(r.lit);
    });
  });
});

describe("routes", () => {
  const withRoutes = (routes: unknown, extra?: (m: ReturnType<typeof good>) => void) => {
    const m = good() as ReturnType<typeof good> & { routes?: unknown };
    extra?.(m);
    m.routes = routes;
    return m;
  };
  const wp = (x: number, y: number, more: object = {}) => ({ floor: 0, at: { x, y }, ...more });
  const route = (waypoints: unknown[], id = "r1", mode = "loop") => ({ id, mode, waypoints });

  it("accepts a route with pauses and facing", () => {
    const r = validateMap(withRoutes([route([wp(1, 5, { pause: 20, face: 90 }), wp(8, 5, { pause: 0 })], "r1", "pingpong")]));
    expect(r.ok).toBe(true);
  });

  it("treats routes as optional", () => {
    expect(validateMap(good()).ok).toBe(true);
  });

  it("needs a valid id, mode and at least two waypoints", () => {
    const e = errorsOf(withRoutes([route([wp(1, 5)], "r1", "once"), { id: "", mode: "loop", waypoints: [] }])).join("\n");
    expect(e).toMatch(/routes\[0\]\.mode: must be "loop" or "pingpong"/);
    expect(e).toMatch(/routes\[0\]\.waypoints: must be an array of at least 2/);
    expect(e).toMatch(/routes\[1\]\.id: must be a non-empty string/);
  });

  it("rejects duplicate route ids but lets a route share a name with an entity", () => {
    const e = errorsOf(withRoutes([route([wp(1, 5), wp(2, 5)]), route([wp(1, 5), wp(2, 5)])])).join("\n");
    expect(e).toMatch(/routes\[1\]\.id: duplicate route id "r1" \(first used at routes\[0\]\.id\)/);
    const m = withRoutes([route([wp(1, 5), wp(2, 5)], "g")], (mm) => {
      (mm.floors[0] as { entities?: unknown[] }).entities = [{ asset: "a.b", at: { x: 5, y: 5 }, rot: 0, id: "g" }];
    });
    expect(validateMap(m).ok).toBe(true);
  });

  it("rejects an unknown floor", () => {
    const e = errorsOf(withRoutes([route([wp(1, 5), { floor: 3, at: { x: 2, y: 5 } }])])).join("\n");
    expect(e).toMatch(/routes\[0\]\.waypoints\[1\]\.floor: floor 3 does not exist/);
  });

  it("rejects tiles outside the map and fractional tiles", () => {
    const e = errorsOf(withRoutes([route([wp(1, 5), wp(10, 5), wp(1.5, 2)])])).join("\n");
    expect(e).toMatch(/waypoints\[1\]\.at: 10,5 is outside the 10x10 map/);
    expect(e).toMatch(/waypoints\[2\]\.at: must be \{ x, y \} with integer/);
  });

  it("rejects a waypoint inside a wall", () => {
    const e = errorsOf(withRoutes([route([wp(1, 5), wp(1, 0)])])).join("\n");
    expect(e).toMatch(/routes\[0\]\.waypoints\[1\]\.at: 1,0 is inside wall 0 of floor 0/);
  });

  it("rejects bad pause and face", () => {
    const e = errorsOf(withRoutes([route([wp(1, 5, { pause: -1, face: 45 }), wp(2, 5, { pause: 1.5 })])])).join("\n");
    expect(e).toMatch(/waypoints\[0\]\.pause: must be a non-negative integer/);
    expect(e).toMatch(/waypoints\[0\]\.face: must be one of 0, 90, 180, 270/);
    expect(e).toMatch(/waypoints\[1\]\.pause/);
  });

  it("warns, not errors, for a waypoint outside every zone", () => {
    const zoned = (m: ReturnType<typeof good>) => {
      (m.floors[0] as { zones?: unknown[] }).zones = [
        { id: "z", name: "Z", rects: [{ x: 1, y: 1, w: 3, h: 3 }], access: "public", light: 1, roles: [] },
      ];
    };
    const r = validateMap(withRoutes([route([wp(1, 1), wp(8, 8)])], zoned));
    expect(r.ok).toBe(true);
    expect(r.warnings.join("\n")).toMatch(/routes\[0\]\.waypoints\[1\]\.at: 8,8 on floor 0 is outside every zone/);
    expect(r.warnings.join("\n")).not.toMatch(/waypoints\[0\]/);
  });

  describe("route references from overrides", () => {
    const guard = (route: unknown) => (m: ReturnType<typeof good>) => {
      (m.floors[0] as { entities?: unknown[] }).entities = [
        { asset: "guard.basic", at: { x: 5, y: 5 }, rot: 0, overrides: { "routine.route": route } },
      ];
    };
    const routes = [route([wp(1, 5), wp(8, 5)], "r-a")];

    it("accepts a reference to an existing route", () => {
      expect(validateMap(withRoutes(routes, guard("r-a"))).ok).toBe(true);
    });

    it("rejects a missing route and a non-string value", () => {
      expect(errorsOf(withRoutes(routes, guard("r-zzz"))).join("\n")).toMatch(
        /floors\[0\]\.entities\[0\]\.overrides\["routine\.route"\]: must name an existing route id, got "r-zzz"/,
      );
      expect(errorsOf(withRoutes(routes, guard(7))).join("\n")).toMatch(/must name an existing route id/);
    });

    it("rejects any .route key when the map has no routes", () => {
      const m = good();
      guard("r-a")(m);
      expect(errorsOf(m).join("\n")).toMatch(/must name an existing route id/);
    });

    it("applies to validateEntities too", () => {
      const m = parseMap(withRoutes(routes, guard("r-a")));
      expect(validateEntities(m)).toEqual([]);
      (m.floors[0]!.entities![0]!.overrides as Record<string, string>)["routine.route"] = "nope";
      expect(validateEntities(m)).toHaveLength(1);
    });
  });

  describe("maps/test-map.json", () => {
    const raw = JSON.parse(readFileSync(new URL("../../../maps/test-map.json", import.meta.url), "utf8"));
    it("has a corridor ping-pong with pauses, referenced by a guard, and no warnings", () => {
      const r = validateMap(raw);
      expect(r.ok).toBe(true);
      expect(r.warnings).toEqual([]);
      const map = parseMap(raw);
      expect(map.routes![0]).toMatchObject({ id: "r-corridor", mode: "pingpong" });
      expect(map.routes![0]!.waypoints[0]!.pause).toBe(40);
      expect(map.floors[0]!.entities!.find((e) => e.id === "guard-corridor")!.overrides).toEqual({ "routine.route": "r-corridor" });
    });
  });
});
