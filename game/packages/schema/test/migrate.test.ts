import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  MIGRATIONS,
  MigrationError,
  canonicalize,
  contentHash,
  latestVersion,
  migrateToLatest,
  parseCampaign,
  parseLevel,
  parseMap,
  validateLevel,
  validateMap,
  type MigrationTable,
} from "../src/index.ts";

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8")) as any;
const v1 = () => read("../../../maps/fixtures/v1/test-map.v1.json");

// Pinned: if these move, stored map hashes move. Change them only with a deliberate schema or hash change.
// Both were 04ae51da6b46f5df until schema v3 (C01.L12), when test-map.json was redrawn with edge walls.
const GOLDEN_V1_MAP = "ccee5de8de0e7c2d";
const GOLDEN_TEST_MAP = "e593797e5f05d78f";
const v2 = () => {
  const m = v1();
  delete m.version;
  return { ...m, schemaVersion: 2 };
};

const shuffle = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(shuffle);
  if (typeof v !== "object" || v === null) return v;
  return Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, shuffle(x)]));
};

describe("migration registry", () => {
  it("v1 fixture is still the legacy shape", () => {
    expect(v1().version).toBe(1);
    expect(v1().schemaVersion).toBeUndefined();
  });

  it("migrates the frozen v1 map to latest, validates, and does not mutate the input", () => {
    const raw = v1();
    const before = JSON.stringify(raw);
    const m = migrateToLatest("map", raw);
    expect(m.schemaVersion).toBe(latestVersion("map"));
    expect("version" in m).toBe(false);
    expect(JSON.stringify(raw)).toBe(before);
    expect(parseMap(raw).schemaVersion).toBe(3);
  });

  it("v2 to v3 renames walls to blocks unchanged, adds no edges, and leaves the input alone", () => {
    const raw = v2();
    const before = JSON.stringify(raw);
    const m = migrateToLatest("map", raw) as any;
    expect(JSON.stringify(raw)).toBe(before);
    expect(m.schemaVersion).toBe(3);
    expect(m.floors[0].blocks).toEqual(raw.floors[0].walls);
    expect("walls" in m.floors[0]).toBe(false);
    expect(m.floors[0].edges).toBeUndefined();
    expect(canonicalize(migrateToLatest("map", v1()))).toBe(canonicalize(m));
  });

  it("v3 passes through untouched", () => {
    const three = read("../../../maps/test-map.json");
    expect(canonicalize(migrateToLatest("map", three))).toBe(canonicalize(three));
  });

  it("rejects unknown future versions clearly", () => {
    expect(() => migrateToLatest("map", { schemaVersion: 99 })).toThrow(/newer than this build.*latest 3/);
    expect(() => migrateToLatest("level", { schemaVersion: 2 })).toThrow(/newer than this build/);
    expect(() => parseCampaign({ schemaVersion: 7, id: "c", chapters: [] })).toThrow(/schemaVersion: .*newer/);
  });

  it("rejects missing, junk and legacy-key misuse", () => {
    expect(() => migrateToLatest("map", {})).toThrow(MigrationError);
    expect(() => migrateToLatest("map", { schemaVersion: "2" })).toThrow(/positive integer/);
    expect(() => migrateToLatest("map", { version: 2 })).toThrow(/legacy key/);
    expect(() => migrateToLatest("level", { version: 1 })).toThrow(/schemaVersion/);
    expect(() => migrateToLatest("map", [])).toThrow(/must be an object/);
  });

  it("runs steps in order from any starting version (table-driven)", () => {
    const table: MigrationTable = {
      ...MIGRATIONS,
      level: {
        steps: [
          { from: 1, to: 2, migrate: (o) => ({ ...o, schemaVersion: 2, a: 1 }) },
          { from: 2, to: 3, migrate: (o) => ({ ...o, schemaVersion: 3, b: (o.a as number) + 1 }) },
        ],
      },
    };
    expect(latestVersion("level", table)).toBe(3);
    expect(migrateToLatest("level", { schemaVersion: 1 }, table)).toEqual({ schemaVersion: 3, a: 1, b: 2 });
    expect(migrateToLatest("level", { schemaVersion: 2, a: 5 }, table)).toEqual({ schemaVersion: 3, a: 5, b: 6 });
    expect(() => migrateToLatest("level", { schemaVersion: 4 }, table)).toThrow(/latest 3/);
  });

  it("reports a gap in the step list", () => {
    const table: MigrationTable = { ...MIGRATIONS, campaign: { steps: [{ from: 2, to: 3, migrate: (o) => o }] } };
    expect(() => migrateToLatest("campaign", { schemaVersion: 1 }, table)).toThrow(/no campaign migration from version 1/);
  });

  it("every map, level and campaign file on disk still parses", () => {
    const root = "../../../";
    for (const f of ["maps/test-map.json", "maps/fixtures/room.json", "maps/fixtures/collision.json", "maps/fixtures/edges.json", "maps/fixtures/two-floor.json", "maps/fixtures/v1/test-map.v1.json"])
      parseMap(read(root + f));
    for (const f of readdirSync(new URL(root + "levels", import.meta.url))) parseLevel(read(`${root}levels/${f}`));
    for (const f of readdirSync(new URL(root + "campaigns", import.meta.url))) parseCampaign(read(`${root}campaigns/${f}`));
  });
});

describe("contentHash", () => {
  it("is a 64-bit hex string", () => {
    expect(contentHash("map", v1())).toMatch(/^[0-9a-f]{16}$/);
  });

  it("golden: frozen v1 fixture and the current test map hash to pinned values", () => {
    expect(contentHash("map", v1())).toBe(GOLDEN_V1_MAP);
    expect(contentHash("map", v2())).toBe(GOLDEN_V1_MAP);
    expect(contentHash("map", read("../../../maps/test-map.json"))).toBe(GOLDEN_TEST_MAP);
  });

  it("same content twice gives the same hash", () => {
    expect(contentHash("map", v1())).toBe(contentHash("map", v1()));
  });

  it("ignores key order but not array order", () => {
    const m = v1();
    expect(contentHash("map", shuffle(m))).toBe(contentHash("map", m));
    const swapped = v1();
    swapped.floors[0].rooms.reverse();
    expect(contentHash("map", swapped)).not.toBe(contentHash("map", m));
  });

  it("a real change gives a different hash", () => {
    const m = v1();
    m.floors[0].walls[0].w += 1;
    expect(contentHash("map", m)).not.toBe(contentHash("map", v1()));
    const s = v1();
    s.seed += 1;
    expect(contentHash("map", s)).not.toBe(contentHash("map", v1()));
    const cur = read("../../../maps/test-map.json");
    const moved = read("../../../maps/test-map.json");
    moved.floors[0].edges[0].len += 1;
    expect(contentHash("map", moved)).not.toBe(contentHash("map", cur));
    moved.floors[0].edges[0].len -= 1;
    moved.floors[0].edges[0].blocks = "sight";
    expect(contentHash("map", moved)).not.toBe(contentHash("map", cur));
  });

  it("a missing optional list hashes like an empty one", () => {
    const two = read("../../../maps/fixtures/two-floor.json");
    const withEmpty = JSON.parse(JSON.stringify(two));
    withEmpty.routes ??= [];
    withEmpty.connectors ??= [];
    for (const f of withEmpty.floors) {
      f.zones ??= [];
      f.entities ??= [];
    }
    for (const c of withEmpty.connectors) {
      c.tags ??= [];
      c.oneWay ??= false;
    }
    expect(contentHash("map", withEmpty)).toBe(contentHash("map", two));
    const map = read("../../../maps/test-map.json");
    const noKinds = JSON.parse(JSON.stringify(map));
    for (const e of noKinds.floors[0].edges) if (e.blocks === "both") delete e.blocks;
    const allKinds = JSON.parse(JSON.stringify(map));
    for (const e of allKinds.floors[0].edges) e.blocks ??= "both";
    expect(contentHash("map", noKinds)).toBe(contentHash("map", allKinds));
    const noEdges = v2();
    expect(contentHash("map", { ...noEdges, floors: noEdges.floors.map((f: object) => ({ ...f, edges: [] })) })).toBe(contentHash("map", noEdges));
    const bare = v1();
    delete bare.routes;
    delete bare.connectors;
    expect(contentHash("map", { ...bare, routes: [], connectors: [] })).toBe(contentHash("map", bare));
  });

  it("drops undefined and treats -0 as 0", () => {
    expect(canonicalize({ a: undefined, b: -0 })).toBe(canonicalize({ b: 0 }));
    expect(() => canonicalize({ a: NaN })).toThrow();
  });

  it("works for levels and campaigns, and kinds do not collide", () => {
    const l = read("../../../levels/test-level.json");
    const c = read("../../../campaigns/test-campaign.json");
    expect(contentHash("level", l)).toBe(contentHash("level", shuffle(l)));
    const { difficulty: _d, ...bare } = l;
    expect(contentHash("level", { ...bare, difficulty: {} })).toBe(contentHash("level", bare));
    expect(contentHash("level", { ...l, title: "x" })).not.toBe(contentHash("level", l));
    expect(contentHash("campaign", c)).toBe(contentHash("campaign", shuffle(c)));
    expect(contentHash("campaign", c)).not.toBe(contentHash("level", c));
  });
});

describe("failed migration messages", () => {
  it("name the key once in the validator error list", () => {
    const r = validateMap({ ...v1(), version: undefined, schemaVersion: 99 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/^schemaVersion: map schema version 99 is newer/);
    const l = validateLevel({ schemaVersion: "x" });
    if (!l.ok) expect(l.errors[0]).toMatch(/^schemaVersion: must be a positive integer/);
  });

  it("MigrationError keeps path in the message and detail without it", () => {
    try {
      migrateToLatest("map", { schemaVersion: 99 });
    } catch (e) {
      expect((e as MigrationError).message).toBe(`schemaVersion: ${(e as MigrationError).detail}`);
    }
  });
});
