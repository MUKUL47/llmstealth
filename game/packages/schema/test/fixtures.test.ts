import { basename, join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildZoneLookup,
  contentHash,
  validateCampaign,
  validateLevel,
  validateMap,
  validateRecording,
  validateSave,
  type MapData,
} from "../src/index.ts";
import { GAME_ROOT, allDataFiles, loadFixture, loadMapFixture, readJson } from "../../../test-utils/fixtures.ts";

const solidTiles = (map: MapData, floor: number) => {
  const s = new Set<string>();
  for (const w of map.floors.find((f) => f.id === floor)!.blocks)
    for (let y = w.y; y < w.y + w.h; y++) for (let x = w.x; x < w.x + w.w; x++) s.add(`${x},${y}`);
  return s;
};

const validateFile = (rel: string) => {
  const raw = readJson(join(GAME_ROOT, rel));
  const dir = rel.split("/")[0];
  if (dir === "levels") {
    const mapId = (raw as { map?: string }).map;
    const mapRaw = mapId ? readJson(join(GAME_ROOT, "maps", `${mapId}.json`)) : undefined;
    const m = mapRaw ? validateMap(mapRaw) : undefined;
    return validateLevel(raw, m?.ok ? { map: m.map } : {});
  }
  if (dir === "campaigns") return validateCampaign(raw);
  if (dir === "maps") return validateMap(raw);
  const name = basename(rel);
  if (name.startsWith("recording")) return validateRecording(raw);
  if (name.startsWith("save")) return validateSave(raw);
  throw new Error(`no validator for ${rel}`);
};

describe("every data file parses", () => {
  // A *.design.json in maps/ is a design-notes sidecar (a stale copy sits there), not a map.
  const files = allDataFiles().filter((f) => !(f.startsWith("maps/") && f.endsWith(".design.json")));

  it("finds the folders that matter", () => {
    for (const f of [
      "maps/test-map.json",
      "maps/fixtures/room.json",
      "maps/fixtures/collision.json",
      "maps/fixtures/edges.json",
      "maps/fixtures/two-floor.json",
      "maps/fixtures/v1/test-map.v1.json",
      "levels/test-level.json",
      "campaigns/test-campaign.json",
      "fixtures/recording.v1.json",
      "fixtures/save.v1.json",
    ])
      expect(files).toContain(f);
  });

  it.each(files)("%s has no errors", (rel) => {
    const r = validateFile(rel);
    if (!r.ok) throw new Error(`${rel}:\n${r.errors.join("\n")}`);
    // Warnings never fail; listed so a new one shows up in the test output.
    if (r.warnings.length > 0) console.warn(`${rel} warnings:\n  ${r.warnings.join("\n  ")}`);
  });

  it("small fixtures are warning-free", () => {
    for (const n of ["room", "collision", "edges", "two-floor"]) {
      const r = validateMap(loadFixture(n));
      expect(r.warnings, n).toEqual([]);
    }
  });
});

describe("recording pins match the files", () => {
  it("map and level contentHash are computed from maps/ and levels/", () => {
    const rec = readJson(join(GAME_ROOT, "fixtures/recording.v1.json")) as any;
    const map = readJson(join(GAME_ROOT, "maps", `${rec.map.id}.json`));
    const level = readJson(join(GAME_ROOT, "levels", `${rec.level.id}.json`));
    expect(rec.map.contentHash).toBe(contentHash("map", map));
    expect(rec.level.contentHash).toBe(contentHash("level", level));
  });
});

describe("room fixture", () => {
  const map = loadMapFixture("room");
  const solid = solidTiles(map, 0);

  it("has one room, one zone, the spawn and a single-tile door gap", () => {
    expect(map.floors).toHaveLength(1);
    expect(map.floors[0]!.rooms).toHaveLength(1);
    expect(map.floors[0]!.zones).toHaveLength(1);
    expect(map.floors[0]!.entities).toEqual([{ asset: "player.spawn", at: { x: 3, y: 3 }, rot: 0, id: "player-start" }]);
    expect(solid.has("7,3")).toBe(false);
    expect(solid.has("7,2") && solid.has("7,4")).toBe(true);
    expect(buildZoneLookup(map).zoneAt(0, 7, 3)).toBe("room");
  });

  it("is closed everywhere except the gap", () => {
    for (let i = 0; i < 8; i++) {
      expect(solid.has(`${i},0`) && solid.has(`${i},7`) && solid.has(`0,${i}`)).toBe(true);
      expect(solid.has(`7,${i}`)).toBe(i !== 3);
    }
  });
});

describe("collision fixture", () => {
  const map = loadMapFixture("collision");
  const solid = solidTiles(map, 0);
  const open = (x: number, y: number) => !solid.has(`${x},${y}`);

  it("keeps the doorway exactly one tile wide", () => {
    expect(open(11, 4)).toBe(true);
    for (const y of [1, 2, 3, 5, 6, 7, 8]) expect(open(11, y), `11,${y}`).toBe(false);
  });

  it("keeps the corridor one tile wide with an L corner at (19,4)", () => {
    for (let x = 12; x <= 19; x++) {
      expect(open(x, 4), `${x},4`).toBe(true);
      expect(open(x, 3), `${x},3`).toBe(false);
    }
    for (let x = 12; x <= 18; x++) expect(open(x, 5), `${x},5`).toBe(false);
    for (let y = 5; y <= 12; y++) {
      expect(open(19, y), `19,${y}`).toBe(true);
      expect(open(18, y) || open(20, y), `row ${y}`).toBe(false);
    }
    expect(open(20, 4) || open(20, 3) || open(18, 5)).toBe(false);
    expect(open(19, 13)).toBe(false);
  });

  it("puts the spawn and the desk in the hall, off the doorway row", () => {
    const ents = map.floors[0]!.entities!;
    expect(ents.find((e) => e.id === "player-start")!.at).toEqual({ x: 2, y: 4 });
    expect(ents.find((e) => e.id === "desk-a")!.at).toEqual({ x: 6, y: 3 });
    expect(open(6, 3)).toBe(true);
  });

  it("has open tiles only inside its zone", () => {
    const zones = buildZoneLookup(map);
    let openCount = 0;
    for (let y = 0; y < map.size.h; y++)
      for (let x = 0; x < map.size.w; x++) {
        if (open(x, y)) openCount++;
        expect(zones.zoneAt(0, x, y) === "block", `${x},${y}`).toBe(open(x, y));
      }
    expect(openCount).toBe(10 * 8 + 1 + 8 + 8);
  });
});

describe("two-floor fixture", () => {
  const map = loadMapFixture("two-floor");

  it("has stairs, a same-floor vent, one zone per floor and a route across floors", () => {
    const kinds = Object.fromEntries(map.connectors!.map((c) => [c.kind, c]));
    expect(kinds.stairs!.ends.map((e) => e.floor)).toEqual([0, 1]);
    expect(new Set(kinds.vent!.ends.map((e) => e.floor)).size).toBe(1);
    expect(map.floors.map((f) => f.zones?.length)).toEqual([1, 1]);
    expect(new Set(map.routes![0]!.waypoints.map((w) => w.floor))).toEqual(new Set([0, 1]));
  });

  it("the route crosses floors exactly at the stairs tile", () => {
    const wp = map.routes![0]!.waypoints;
    const stairs = map.connectors!.find((c) => c.kind === "stairs")!.ends;
    const crossing = wp.findIndex((w, i) => i > 0 && w.floor !== wp[i - 1]!.floor);
    expect(crossing).toBeGreaterThan(0);
    for (const w of [wp[crossing - 1]!, wp[crossing]!])
      expect(stairs.some((e) => e.floor === w.floor && e.at.x === w.at.x && e.at.y === w.at.y)).toBe(true);
  });
});
