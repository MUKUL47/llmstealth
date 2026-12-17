import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MapError, buildZoneLookup, parseMap, validateEntities, validateMap } from "../src/index.ts";

const good = () => ({
  schemaVersion: 3,
  name: "t",
  tile: 10,
  size: { w: 10, h: 10 },
  seed: 1,
  floors: [
    {
      id: 0,
      rooms: [{ id: "a", label: "A", rect: { x: 1, y: 1, w: 3, h: 3 }, lit: true }],
      blocks: [{ x: 0, y: 0, w: 10, h: 1 }],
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
    (m as { schemaVersion: unknown }).schemaVersion = "3";
    m.size.w = 0;
    m.floors[0]!.rooms[0]!.label = "";
    const e = errorsOf(m);
    expect(e.some((s) => s.startsWith("schemaVersion:"))).toBe(true);
    expect(e.some((s) => s.startsWith("size:"))).toBe(true);
    expect(e.some((s) => s.startsWith("floors[0].rooms[0].label:"))).toBe(true);
  });

  it("rejects a block outside the map", () => {
    const m = good();
    m.floors[0]!.blocks.push({ x: 8, y: 0, w: 5, h: 1 });
    expect(errorsOf(m).join("\n")).toMatch(/floors\[0\]\.blocks\[1\]: rect 8,0 5x1 leaves the 10x10 map/);
  });

  it("rejects fractional and empty rects", () => {
    const m = good();
    m.floors[0]!.blocks.push({ x: 0.5, y: 0, w: 1, h: 1 }, { x: 0, y: 0, w: 0, h: 1 });
    const e = errorsOf(m);
    expect(e.some((s) => /blocks\[1\].*integer/.test(s))).toBe(true);
    expect(e.some((s) => /blocks\[2\].*at least 1/.test(s))).toBe(true);
  });

  it("rejects duplicate room ids, overlapping rooms and blocks inside rooms", () => {
    const m = good();
    m.floors[0]!.rooms.push({ id: "a", label: "B", rect: { x: 2, y: 2, w: 3, h: 3 }, lit: false });
    m.floors[0]!.blocks.push({ x: 1, y: 1, w: 1, h: 1 });
    const e = errorsOf(m).join("\n");
    expect(e).toMatch(/duplicate room id "a"/);
    expect(e).toMatch(/rooms "a" and "a" overlap/);
    expect(e).toMatch(/block 1 overlaps room "a"/);
  });

  it("requires floor 0 first and unique floor ids", () => {
    const m = good();
    m.floors[0]!.id = 3;
    expect(errorsOf(m).join("\n")).toMatch(/first floor must have id 0/);
    const n = good();
    n.floors.push({ ...n.floors[0]!, rooms: [], blocks: [] });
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

  // Unit edges ("x,y" per axis) of every run, so a gap reads as a missing key.
  const unitEdges = () => {
    const f = parseMap(raw).floors[0]!;
    const out = { h: new Map<string, string>(), v: new Map<string, string>() };
    for (const e of f.edges ?? [])
      for (let i = 0; i < e.len; i++) out[e.axis].set(e.axis === "h" ? `${e.x + i},${e.y}` : `${e.x},${e.y + i}`, e.blocks ?? "both");
    return out;
  };
  const gaps = (m: Map<string, string>, line: number, axis: "h" | "v", from: number, to: number) => {
    const out: number[] = [];
    for (let i = from; i < to; i++) if (!m.has(axis === "h" ? `${i},${line}` : `${line},${i}`)) out.push(i);
    return out;
  };

  it("has only the thick outer ring as blocks; room dividers are edge walls", () => {
    const f = parseMap(raw).floors[0]!;
    expect(f.blocks).toHaveLength(4);
    for (const b of f.blocks) expect(b.x === 0 || b.y === 0 || b.x === 79 || b.y === 49).toBe(true);
    expect(f.edges!.length).toBeGreaterThan(0);
  });

  it("puts the office door on a one-tile gap and leaves two-tile openings elsewhere", () => {
    const { h, v } = unitEdges();
    expect(gaps(h, 22, "h", 1, 79)).toEqual([17, 55, 56]);
    expect(gaps(h, 30, "h", 1, 79)).toEqual([12, 13, 45, 46, 69, 70]);
    expect(gaps(v, 40, "v", 1, 22)).toEqual([10, 11]);
    expect(gaps(v, 29, "v", 30, 49)).toEqual([]);
    expect(gaps(v, 56, "v", 30, 49)).toEqual([39, 40]);
    const door = parseMap(raw).floors[0]!.entities!.find((e) => e.id === "door-office")!;
    expect(door).toMatchObject({ asset: "door.basic", at: { x: 17, y: 22 }, rot: 0 });
  });

  it("has a window: an edge run that blocks movement but not sight", () => {
    const { h } = unitEdges();
    for (const x of [4, 5, 6, 7, 8]) expect(h.get(`${x},22`)).toBe("move");
    expect(h.get("3,22")).toBe("both");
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
    m.floors.push({ id: 1, rooms: [], blocks: [], entities: [door({ id: "x" })] });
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

  it("takes an optional safeRoom flag (checkpoints) and rejects a non-boolean one", () => {
    expect(validateMap(withZones([zone({ safeRoom: true })])).ok).toBe(true);
    expect(errorsOf(withZones([zone({ safeRoom: "yes" })])).join("\n")).toMatch(/safeRoom/);
  });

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

  it("accepts an optional room kind and rejects an empty or spaced one", () => {
    expect(validateMap(withZones([zone({ kind: "office" })])).ok).toBe(true);
    expect(errorsOf(withZones([zone({ kind: "" })])).join("\n")).toMatch(/zones\[0\]\.kind/);
    expect(errorsOf(withZones([zone({ kind: "open plan" })])).join("\n")).toMatch(/zones\[0\]\.kind/);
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

  it("looks up zones by tile, with zone borders, blocks, unzoned tiles and off-map", () => {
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
    it("resolves tiles to zones and leaves blocks outside", () => {
      const { zoneAt } = buildZoneLookup(parseMap(raw));
      expect(zoneAt(0, 60, 40)).toBe("vault");
      expect(zoneAt(0, 50, 10)).toBe("storage");
      expect(zoneAt(0, 39, 3)).toBe("office");
      expect(zoneAt(0, 0, 3)).toBeUndefined();
      expect(zoneAt(0, 20, 49)).toBeUndefined();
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

  it("takes a post guard's leash in whole tiles 0..16", () => {
    expect(validateMap(withRoutes([{ ...route([wp(1, 5), wp(2, 5)]), leash: 3 }])).ok).toBe(true);
    for (const leash of [-1, 2.5, 17, "3"]) expect(errorsOf(withRoutes([{ ...route([wp(1, 5), wp(2, 5)]), leash }])).join("\n")).toMatch(/leash/);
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
    expect(e).toMatch(/routes\[0\]\.waypoints\[1\]\.at: 1,0 is inside block 0 of floor 0/);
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

describe("edges (schema v3)", () => {
  // 10x10 with a solid top row, so line y=1 borders a block and line y=0 lies between block and map border.
  const withEdges = (edges: unknown, entities?: unknown) => {
    const m = good() as ReturnType<typeof good> & { floors: Array<Record<string, unknown>> };
    m.floors[0]!.edges = edges;
    if (entities) m.floors[0]!.entities = entities;
    return m;
  };
  const h = (x: number, y: number, len: number, extra: object = {}) => ({ x, y, len, axis: "h", ...extra });
  const v = (x: number, y: number, len: number, extra: object = {}) => ({ x, y, len, axis: "v", ...extra });

  it("accepts runs on grid lines, up to the far map border, with any kind", () => {
    const r = validateMap(withEdges([h(0, 10, 10), v(10, 1, 9), v(4, 1, 3, { blocks: "move" }), h(1, 4, 3, { blocks: "sight" })]));
    expect(r.ok && r.warnings).toEqual([]);
  });

  it("treats edges as optional", () => {
    expect(validateMap(withEdges(undefined)).ok).toBe(true);
    expect(validateMap(withEdges([])).ok).toBe(true);
  });

  it("rejects bad shapes, kinds and lengths", () => {
    const e = errorsOf(withEdges([{ x: 1, y: 1.5, len: 2, axis: "h" }, h(1, 2, 0), { x: 1, y: 2, len: 1, axis: "d" }, h(1, 2, 1, { blocks: "all" }), "x"])).join("\n");
    expect(e).toMatch(/edges\[0\]: must be \{ x, y, len, axis \} with integer grid values/);
    expect(e).toMatch(/edges\[1\]\.len: must be at least 1/);
    expect(e).toMatch(/edges\[2\]\.axis: must be "h" or "v"/);
    expect(e).toMatch(/edges\[3\]\.blocks: must be one of both, move, sight/);
    expect(e).toMatch(/edges\[4\]: must be an object/);
  });

  it("rejects runs that leave the map", () => {
    const e = errorsOf(withEdges([h(5, 3, 6), v(11, 2, 1), v(3, 8, 3), h(-1, 3, 2)])).join("\n");
    expect(e).toMatch(/edges\[0\]: h edge 5,3 len 6 leaves the 10x10 map/);
    expect(e).toMatch(/edges\[1\]: v edge 11,2/);
    expect(e).toMatch(/edges\[2\]: v edge 3,8/);
    expect(e).toMatch(/edges\[3\]: h edge -1,3/);
  });

  it("rejects overlapping runs on one line, but not crossing runs of the other axis", () => {
    const e = errorsOf(withEdges([h(1, 3, 4), h(4, 3, 2, { blocks: "move" }), v(3, 2, 3)])).join("\n");
    expect(e).toMatch(/edges\[1\]: overlaps edge 0 on the same h line/);
    expect(e).not.toMatch(/edges\[2\]/);
  });

  it("rejects an edge with solid tiles on both sides, allows one next to a block", () => {
    expect(errorsOf(withEdges([h(2, 0, 2)])).join("\n")).toMatch(/edges\[0\]: unit at 2,0 lies between two solid tiles/);
    expect(errorsOf(withEdges([v(0, 0, 1)])).join("\n")).toMatch(/edges\[0\]: unit at 0,0 lies between two solid tiles/);
    expect(validateMap(withEdges([h(2, 1, 2)])).ok).toBe(true);
  });

  it("warns when same-kind runs touch end to end, not when the kind changes", () => {
    const r = validateMap(withEdges([h(1, 3, 2), h(3, 3, 2), h(5, 3, 2, { blocks: "move" }), v(6, 4, 2), v(6, 6, 1, { blocks: "both" })]));
    expect(r.ok).toBe(true);
    expect(r.warnings).toEqual([
      "floors[0].edges[0]: meets edge 1 end to end with the same kind; merge them into one run",
      "floors[0].edges[3]: meets edge 4 end to end with the same kind; merge them into one run",
    ]);
  });

  describe("placement with editor info", () => {
    const info = (snap: "tile" | "edge", w = 1, hh = 1) => ({ overrideKeys: new Set<string>(), editor: { snap, footprint: { w, h: hh } } });
    const lookup = (id: string) => (id === "door" ? info("edge") : id === "gate" ? info("edge", 2) : id === "table" ? info("tile", 2, 1) : undefined);
    const ent = (asset: string, x: number, y: number, rot = 0) => ({ asset, at: { x, y }, rot });
    const placementErrors = (edges: unknown, entities: unknown) => {
      const r = validateMap(withEdges(edges, entities), lookup);
      return r.ok ? [] : r.errors;
    };
    // A wall on line y=5 with a one-tile gap at x=4, and one on line x=6 with a gap at y=3.
    const walls = [h(1, 5, 3), h(5, 5, 5), v(6, 1, 2), v(6, 4, 6)];

    it("accepts a door in a one-tile gap on either axis, rot 180/270 on the same line", () => {
      expect(placementErrors(walls, [ent("door", 4, 5), ent("door", 6, 3, 90), ent("door", 4, 5, 180), ent("door", 6, 3, 270)])).toEqual([]);
    });

    it("rejects a door on a wall run, half on one, or off the map", () => {
      const e = placementErrors(walls, [ent("door", 2, 5), ent("gate", 4, 5), ent("door", 6, 6, 90), ent("gate", 9, 7)]).join("\n");
      expect(e).toMatch(/entities\[0\]\.at: door sits on h edge 0 at 2,5; leave a gap/);
      expect(e).toMatch(/entities\[1\]\.at: gate sits on h edge 1 at 5,5/);
      expect(e).toMatch(/entities\[2\]\.at: door sits on v edge 3 at 6,6/);
      expect(e).toMatch(/entities\[3\]\.at: edge entity gate of width 2 at 9,7 runs off the map/);
    });

    it("rejects a door with solid tiles on both sides of its edge", () => {
      expect(placementErrors([], [ent("door", 3, 0, 90)]).join("\n")).toMatch(/door at 3,0 sits between two solid tiles/);
    });

    it("rejects a tile footprint that straddles an edge wall, after rotation", () => {
      expect(placementErrors(walls, [ent("table", 2, 2), ent("table", 7, 6)])).toEqual([]);
      expect(placementErrors(walls, [ent("table", 5, 2)]).join("\n")).toMatch(/table straddles v edge 2 at 6,2/);
      expect(placementErrors(walls, [ent("table", 2, 4, 90)]).join("\n")).toMatch(/table straddles h edge 0 at 2,5/);
    });

    it("is skipped without editor info", () => {
      expect(validateMap(withEdges(walls, [ent("door", 2, 5)])).ok).toBe(true);
    });
  });
});
