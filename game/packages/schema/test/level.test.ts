import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CampaignError,
  LevelError,
  OBJECTIVE_TYPES,
  parseCampaign,
  parseLevel,
  parseMap,
  validateCampaign,
  validateLevel,
} from "../src/index.ts";

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8")) as unknown;
const map = () => parseMap(read("../../../maps/test-map.json"));
const levelFile = () => read("../../../levels/test-level.json") as any;

const errorsOf = (l: unknown, map?: ReturnType<typeof parseMap>, gadgetLookup?: (g: string) => boolean) => {
  const r = validateLevel(l, { map, gadgetLookup });
  if (r.ok) throw new Error("expected invalid");
  return r.errors;
};

describe("example files", () => {
  it("level validates against its map", () => {
    const r = validateLevel(levelFile(), { map: map() });
    expect(r.ok).toBe(true);
    expect(r.warnings).toEqual([]);
  });

  it("campaign validates and resolves its level", () => {
    const c = parseCampaign(read("../../../campaigns/test-campaign.json"), { levelExists: (id) => id === "test-level" });
    expect(c.chapters[0]!.levels).toEqual(["test-level"]);
  });
});

describe("objectives", () => {
  it("rejects an unknown type and lists the known ones", () => {
    const l = levelFile();
    l.objectives[0].type = "teleport";
    const e = errorsOf(l);
    expect(e).toContain(`objectives[0].type: unknown objective type "teleport" (known: ${Object.keys(OBJECTIVE_TYPES).join(", ")})`);
  });

  it("checks params per type: missing, unknown, wrong kind", () => {
    const l = levelFile();
    l.objectives[0].params = { extra: 1 };
    l.objectives[1].params = { zone: 3, floor: "0" };
    const e = errorsOf(l);
    expect(e).toContain("objectives[0].params.item: is required");
    expect(e.some((m) => m.startsWith("objectives[0].params.extra: unknown param"))).toBe(true);
    expect(e).toContain("objectives[1].params.zone: must be a zone id string");
    expect(e).toContain("objectives[1].params.floor: must be an integer floor id");
  });

  it("validates collect count and tag", () => {
    const l = levelFile();
    l.objectives.push({ id: "c", type: "collect", params: { tag: "data", count: 0 }, optional: true });
    expect(errorsOf(l)[0]).toBe("objectives[5].params.count: must be an integer of at least 1, got 0");
    l.objectives[5].params = { tag: "data", count: 3 };
    expect(validateLevel(l).ok).toBe(true);
  });

  it("rejects duplicate ids, unknown and self requires", () => {
    const l = levelFile();
    l.objectives[1].id = "steal-crate";
    l.objectives[2].requires = ["nope"];
    l.objectives[3].requires = ["sleep-guard"];
    const e = errorsOf(l);
    expect(e).toContain('objectives[1].id: duplicate objective id "steal-crate" (first used at objectives[0])');
    expect(e).toContain('objectives[2].requires[0]: unknown objective id "nope"');
    expect(e).toContain('objectives[3].requires[0]: objective "sleep-guard" cannot require itself');
  });

  it("reports a cycle once with its path", () => {
    const l = levelFile();
    l.objectives[0].requires = ["escape"];
    const cycles = errorsOf(l).filter((m) => m.includes("cycle"));
    expect(cycles).toHaveLength(1);
    expect(cycles[0]).toBe("objectives[0].requires: requires cycle: steal-crate -> escape -> reach-vault -> steal-crate");
  });

  it("needs a non-optional objective", () => {
    const l = levelFile();
    l.objectives.forEach((o: any) => (o.optional = true));
    expect(errorsOf(l)).toContain("objectives: needs at least one objective that is not optional");
  });

  it("warns when a required objective needs an optional one", () => {
    const l = levelFile();
    l.objectives[2].requires = ["sleep-guard"];
    const r = validateLevel(l);
    expect(r.ok).toBe(true);
    expect(r.warnings[0]).toMatch(/needs optional "sleep-guard"/);
  });

  it("rejects an empty or non-array list", () => {
    const l = levelFile();
    l.objectives = [];
    expect(errorsOf(l)).toContain("objectives: must be a non-empty array");
  });
});

describe("map references", () => {
  it("accepts shape-only checks without a map", () => {
    const l = levelFile();
    l.objectives[0].params.item = "ghost-crate";
    expect(validateLevel(l).ok).toBe(true);
  });

  it("flags missing entity, zone and floor", () => {
    const l = levelFile();
    l.objectives[0].params.item = "ghost-crate";
    l.objectives[1].params = { zone: "nowhere", floor: 4 };
    const e = errorsOf(l, map());
    expect(e).toContain('objectives[0].params.item: entity "ghost-crate" does not exist in the map');
    expect(e).toContain('objectives[1].params.zone: zone "nowhere" does not exist in the map');
    expect(e).toContain("objectives[1].params.floor: floor 4 does not exist in the map");
  });

  it("flags a zone that is not on the named floor", () => {
    const m = map();
    m.floors.push({ id: 1, rooms: [], blocks: [] });
    const l = levelFile();
    l.objectives[1].params = { zone: "vault", floor: 1 };
    expect(errorsOf(l, m)).toContain('objectives[1].params.zone: zone "vault" is not on floor 1');
  });
});

describe("level manifest", () => {
  it("rejects non-objects and bad scalars", () => {
    expect(errorsOf(null)[0]).toMatch(/must be an object/);
    const l = levelFile();
    l.schemaVersion = 2;
    l.id = "a b";
    l.title = "";
    l.map = 5;
    l.parTimeSeconds = 0;
    const e = errorsOf(l);
    expect(e.map((m) => m.split(":")[0])).toEqual(["schemaVersion", "id", "title", "map", "parTimeSeconds"]);
  });

  it("checks star kinds, params and duplicates", () => {
    const l = levelFile();
    l.stars[0].kind = "sneaky";
    l.stars[1].params = {};
    l.stars[2].id = "star-time";
    const e = errorsOf(l);
    expect(e.some((m) => m.startsWith('stars[0].kind: unknown star kind "sneaky"'))).toBe(true);
    expect(e).toContain("stars[1].params.seconds: is required");
    expect(e).toContain('stars[2].id: duplicate star id "star-time"');
  });

  it("accepts every v1 star kind", () => {
    const l = levelFile();
    l.stars = [
      { id: "a", kind: "ghost", params: {} },
      { id: "b", kind: "nonLethal", params: {} },
      { id: "c", kind: "noAlarm", params: {} },
    ];
    expect(validateLevel(l).ok).toBe(true);
  });

  it("checks gadgets and unlocks", () => {
    const l = levelFile();
    l.issuedGadgets = ["lockpick", "lockpick"];
    l.unlocks = "x";
    const e = errorsOf(l, undefined, (g) => g === "lockpick");
    expect(e).toContain("issuedGadgets: has duplicate ids");
    expect(e).toContain("unlocks: must be an array of ids without spaces");

    const l2 = levelFile();
    expect(errorsOf(l2, undefined, () => false)).toContain('issuedGadgets[0]: unknown gadget "lockpick"');
  });

  it("checks difficulty overrides", () => {
    const l = levelFile();
    l.difficulty = { insane: {}, hard: { speed: 1, "a.b": { x: 1 } } };
    const e = errorsOf(l);
    expect(e.some((m) => m.startsWith("difficulty.insane: unknown mode"))).toBe(true);
    expect(e).toContain('difficulty.hard["speed"]: key must be dotted like "component.field"');
    expect(e).toContain('difficulty.hard["a.b"]: value must be a string, finite number or boolean');
  });

  it("parseLevel throws LevelError listing problems", () => {
    expect(() => parseLevel({})).toThrow(LevelError);
  });
});

describe("campaign manifest", () => {
  const camp = () => ({
    schemaVersion: 1,
    id: "c",
    chapters: [
      { id: "one", title: "One", levels: ["a", "b"], unlock: {} },
      { id: "two", title: "Two", levels: ["c"], unlock: { requiresStars: 4, requiresLevels: ["b"] } },
    ],
  });
  const errs = (c: unknown, levelExists?: (id: string) => boolean) => {
    const r = validateCampaign(c, { levelExists });
    if (r.ok) throw new Error("expected invalid");
    return r.errors;
  };

  it("accepts a valid campaign", () => {
    expect(validateCampaign(camp(), { levelExists: () => true }).ok).toBe(true);
  });

  it("flags duplicate chapter and level ids", () => {
    const c = camp();
    c.chapters[1]!.id = "one";
    c.chapters[1]!.levels = ["a"];
    const e = errs(c);
    expect(e).toContain('chapters[1].id: duplicate chapter id "one" (first used at chapters[0].id)');
    expect(e).toContain('chapters[1].levels[0]: duplicate level id "a" (first used at chapters[0].levels[0])');
  });

  it("flags levels that do not resolve", () => {
    expect(errs(camp(), (id) => id !== "b")).toEqual(['chapters[0].levels[1]: level "b" does not resolve']);
  });

  it("checks unlock rules", () => {
    const c = camp();
    c.chapters[1]!.unlock = { requiresStars: -1, requiresLevels: ["c", "zzz"], bogus: 1 } as never;
    const e = errs(c);
    expect(e).toContain("chapters[1].unlock.requiresStars: must be a non-negative integer, got -1");
    expect(e).toContain('chapters[1].unlock.requiresLevels[0]: level "c" is not in an earlier chapter');
    expect(e).toContain('chapters[1].unlock.requiresLevels[1]: level "zzz" is not in an earlier chapter');
    expect(e.some((m) => m.startsWith("chapters[1].unlock.bogus"))).toBe(true);
  });

  it("warns when the first chapter is locked", () => {
    const c = camp();
    c.chapters[0]!.unlock = { requiresStars: 1 } as never;
    const r = validateCampaign(c);
    expect(r.ok).toBe(true);
    expect(r.warnings).toHaveLength(1);
  });

  it("rejects empty chapters and throws CampaignError", () => {
    expect(errs({ schemaVersion: 1, id: "c", chapters: [] })).toContain("chapters: must be a non-empty array");
    expect(() => parseCampaign(null)).toThrow(CampaignError);
  });
});
