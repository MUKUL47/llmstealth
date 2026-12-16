import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  RecordingError,
  SaveError,
  canonicalize,
  contentHash,
  latestVersion,
  parseRecording,
  parseSave,
  validateRecording,
  validateSave,
} from "../src/index.ts";

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8")) as any;
const rec = () => read("../../../fixtures/recording.v1.json");
const sav = () => read("../../../fixtures/save.v1.json");

const shuffle = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(shuffle);
  if (typeof v !== "object" || v === null) return v;
  return Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, shuffle(x)]));
};
const roundTrip = (v: unknown) => JSON.parse(JSON.stringify(v));

const recErrors = (mut: (r: any) => void) => {
  const r = rec();
  mut(r);
  const res = validateRecording(r);
  return res.ok ? [] : res.errors;
};
const saveErrors = (mut: (s: any) => void) => {
  const s = sav();
  mut(s);
  const res = validateSave(s);
  return res.ok ? [] : res.errors;
};

describe("recording schema", () => {
  it("registers at version 1", () => {
    expect(latestVersion("recording")).toBe(1);
    expect(latestVersion("save")).toBe(1);
  });

  it("round-trips through JSON text", () => {
    const parsed = parseRecording(roundTrip(rec()));
    expect(canonicalize(roundTrip(parsed))).toBe(canonicalize(rec()));
  });

  it("accepts a header with no checkpoints, final or startedAt", () => {
    const { checkpoints: _c, final: _f, startedAt: _s, ...bare } = rec();
    expect(validateRecording(bare).ok).toBe(true);
  });

  it("rejects bad shapes with paths", () => {
    expect(recErrors((r) => (r.kind = "save"))).toContain('kind: must be "recording", got "save"');
    expect(recErrors((r) => delete r.schemaVersion)[0]).toMatch(/^schemaVersion:/);
    expect(recErrors((r) => (r.engineVersion = ""))).toEqual(["engineVersion: must be a non-empty string"]);
    expect(recErrors((r) => (r.map.contentHash = "XYZ"))).toEqual(["map.contentHash: must be 16 lowercase hex characters"]);
    expect(recErrors((r) => (r.level = 3))).toEqual(["level: must be { id, contentHash }"]);
    expect(recErrors((r) => (r.seed = 1.5))).toEqual(["seed: must be an integer"]);
    expect(recErrors((r) => (r.tickRate = 0))).toEqual(["tickRate: must be a positive integer"]);
    expect(recErrors((r) => (r.difficulty = "insane"))).toEqual(["difficulty: must be one of easy, normal, hard"]);
    expect(recErrors((r) => (r.startedAt = "yesterday"))).toEqual(["startedAt: must be an ISO date string when given"]);
  });

  it("rejects commands out of tick order, empty cmd and non-JSON args", () => {
    expect(recErrors((r) => (r.commands[2].tick = 10))).toEqual(["commands[2].tick: must not go backwards: 10 after 30"]);
    expect(recErrors((r) => (r.commands[1].cmd = ""))).toEqual(["commands[1].cmd: must be a non-empty string"]);
    expect(recErrors((r) => (r.commands[0].args = { dx: Infinity }))[0]).toMatch(/^commands\[0\]\.args\.dx:/);
    expect(recErrors((r) => (r.commands[3].args.target = [1, undefined]))[0]).toMatch(/^commands\[3\]\.args\.target\[1\]:/);
    expect(recErrors((r) => (r.commands[0].args = new Date()))[0]).toMatch(/^commands\[0\]\.args:/);
    expect(recErrors((r) => (r.commands = {}))).toEqual(["commands: must be an array"]);
  });

  it("checks checkpoints, final and the reserved answers list", () => {
    expect(recErrors((r) => (r.checkpoints[1].tick = 60))).toEqual(["checkpoints[1].tick: must increase: 60 after 60"]);
    expect(recErrors((r) => (r.checkpoints[0].stateHash = "abc"))).toEqual(["checkpoints[0].stateHash: must be 16 lowercase hex characters"]);
    expect(recErrors((r) => (r.final.outcome = ""))).toEqual(["final.outcome: must be a non-empty string"]);
    expect(recErrors((r) => (r.final.tick = 100))).toEqual(["checkpoints[1].tick: 120 is after final.tick 100"]);
    expect(recErrors((r) => (r.answers = [{ tick: 5, requestId: "r1", text: "hi" }]))).toEqual([]);
    expect(recErrors((r) => (r.answers = [{ tick: 5, requestId: "", text: 3 }]))).toEqual([
      "answers[0].requestId: must be a non-empty string without spaces",
      "answers[0].text: must be a string",
    ]);
  });

  it("rejects a newer schema version through migrateToLatest", () => {
    expect(recErrors((r) => (r.schemaVersion = 2))[0]).toMatch(/^schemaVersion: .*recording schema version 2 is newer/);
    expect(() => parseRecording({})).toThrow(RecordingError);
  });

  describe("hash", () => {
    it("is stable regardless of key order", () => {
      expect(contentHash("recording", shuffle(rec()))).toBe(contentHash("recording", rec()));
    });
    it("ignores startedAt", () => {
      const r = rec();
      const { startedAt: _s, ...without } = r;
      expect(contentHash("recording", { ...r, startedAt: "2030-01-01T00:00:00Z" })).toBe(contentHash("recording", r));
      expect(contentHash("recording", without)).toBe(contentHash("recording", r));
    });
    it("covers the header only, not commands, checkpoints, final or answers", () => {
      const r = rec();
      const h = contentHash("recording", r);
      expect(contentHash("recording", { ...r, commands: [], checkpoints: undefined, final: undefined, answers: [] })).toBe(h);
    });
    it("moves when a header field changes", () => {
      const r = rec();
      const h = contentHash("recording", r);
      expect(contentHash("recording", { ...r, seed: 2 })).not.toBe(h);
      expect(contentHash("recording", { ...r, tickRate: 30 })).not.toBe(h);
      expect(contentHash("recording", { ...r, difficulty: "hard" })).not.toBe(h);
      expect(contentHash("recording", { ...r, engineVersion: "0.0.1" })).not.toBe(h);
      expect(contentHash("recording", { ...r, map: { ...r.map, contentHash: "0000000000000000" } })).not.toBe(h);
    });
  });
});

describe("save schema", () => {
  it("round-trips through JSON text", () => {
    const parsed = parseSave(roundTrip(sav()));
    expect(canonicalize(roundTrip(parsed))).toBe(canonicalize(sav()));
  });

  it("accepts a fresh save with empty progress and no settings", () => {
    const fresh = {
      schemaVersion: 1,
      kind: "save",
      campaignProgress: { campaignId: "test-campaign", levels: {} },
      unlockedGadgets: [],
      loadout: [],
      settings: {},
    };
    expect(validateSave(fresh).ok).toBe(true);
  });

  it("rejects bad shapes with paths", () => {
    expect(saveErrors((s) => (s.kind = "recording"))).toContain('kind: must be "save", got "recording"');
    expect(saveErrors((s) => (s.campaignProgress.campaignId = "a b"))).toEqual([
      "campaignProgress.campaignId: must be a non-empty string without spaces",
    ]);
    expect(saveErrors((s) => (s.campaignProgress.levels["test-level"].bestScore = -1))).toEqual([
      "campaignProgress.levels.test-level.bestScore: must be a non-negative integer",
    ]);
    expect(saveErrors((s) => (s.campaignProgress.levels["test-level"].bestTimeTicks = 0))).toEqual([
      "campaignProgress.levels.test-level.bestTimeTicks: must be a positive integer",
    ]);
    expect(saveErrors((s) => (s.campaignProgress.levels["test-level"].bestStars = "ghost"))).toEqual([
      "campaignProgress.levels.test-level.bestStars: must be an array of star ids",
    ]);
    expect(saveErrors((s) => (s.unlockedGadgets = ["smoke", "smoke"]))).toEqual(["unlockedGadgets: must not repeat an id"]);
    expect(saveErrors((s) => (s.settings.glow = 1.5))).toEqual(["settings.glow: must be a number from 0 to 1, got 1.5"]);
    expect(saveErrors((s) => (s.settings.audio.music = -0.1))).toEqual(["settings.audio.music: must be a number from 0 to 1, got -0.1"]);
    expect(saveErrors((s) => (s.settings.inputMode = "telepathy"))).toEqual(["settings.inputMode: must be one of keyboard, gamepad, touch"]);
    expect(saveErrors((s) => (s.settings.difficulty = "x"))).toEqual(["settings.difficulty: must be one of easy, normal, hard"]);
    expect(saveErrors((s) => (s.settings.language = "English!"))).toEqual(["settings.language: must be a language tag such as en or pt-BR"]);
    expect(saveErrors((s) => (s.settings = []))).toEqual(["settings: must be an object"]);
    expect(saveErrors((s) => (s.schemaVersion = 9))[0]).toMatch(/^schemaVersion: .*save schema version 9 is newer/);
    expect(() => parseSave(null)).toThrow(SaveError);
  });

  it("keeps unknown settings keys and warns, and warns on a loadout gadget that is not unlocked", () => {
    const s = sav();
    s.settings.futureThing = { a: 1 };
    s.loadout = ["laser"];
    const r = validateSave(s);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.save.settings.futureThing).toEqual({ a: 1 });
      expect([...r.warnings].sort()).toEqual([
        'loadout[0]: "laser" is not in unlockedGadgets',
        "settings.futureThing: unknown setting, kept as is",
      ]);
    }
  });

  it("hash is key-order stable and a missing optional list hashes like an empty one", () => {
    expect(contentHash("save", shuffle(sav()))).toBe(contentHash("save", sav()));
    const s = sav();
    const { unlockedGadgets: _u, loadout: _l, ...rest } = s;
    expect(contentHash("save", { ...rest, unlockedGadgets: [], loadout: [] })).toBe(contentHash("save", rest));
    expect(contentHash("save", { ...s, settings: { ...s.settings, glow: 0.1 } })).not.toBe(contentHash("save", s));
  });
});
