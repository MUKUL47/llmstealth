import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadDetection, loadProfile } from "../../headless/src/profile.ts";
import { playHash, startPlay } from "../../headless/src/play.ts";
import { STYLES, aggregate, runBot, type RunResult } from "../src/index.ts";

const detection = loadDetection();
if (!detection.ok) throw new Error(detection.errors.join("\n"));
const profile = loadProfile("play");
if (!profile.ok) throw new Error(profile.errors.join("\n"));
const plugins = profile.plugins;

type Raw = { size: { w: number; h: number } };

function play(raw: Raw, style: keyof typeof STYLES, seed: number, objective?: string, maxTicks = 3000) {
  const r = startPlay(plugins, raw, { seed, detection: detection.ok ? detection.config : undefined, difficulty: "normal" });
  if (!r.ok) throw new Error(r.errors.join("\n"));
  const result = runBot(r.session, { map: "test", style: STYLES[style]!, seed, size: raw.size, objective, maxTicks });
  return { result, hash: playHash(r.session) };
}

const border = (w: number, h: number) => [
  { x: 0, y: 0, w, h: 1 },
  { x: 0, y: h - 1, w, h: 1 },
  { x: 0, y: 1, w: 1, h: h - 2 },
  { x: w - 1, y: 1, w: 1, h: h - 2 },
];

function room(entities: unknown[], blocks: unknown[] = [], routes: unknown[] = [], size = { w: 12, h: 6 }, spawn = { x: 1, y: 2 }) {
  return {
    schemaVersion: 3,
    name: "bots-test",
    tile: 16,
    size,
    seed: 1,
    floors: [{ id: 0, rooms: [], blocks: [...border(size.w, size.h), ...blocks], entities: [{ asset: "player.spawn", at: spawn, rot: 0, id: "player-start" }, ...entities] }],
    routes,
  };
}

describe("bot player", () => {
  it("reaches the exit of an empty room in every style", () => {
    const raw = room([{ asset: "stairs.basic", at: { x: 9, y: 2 }, rot: 0, id: "exit-stair" }]);
    for (const style of ["ghost", "normal", "reckless"] as const) {
      const { result } = play(raw, style, 1);
      expect(result.outcome, style).toBe("win");
      expect(result.spots).toBe(0);
    }
  });

  it("fetches the keycard for a locked door before taking the objective behind it", () => {
    const raw = room(
      [
        { asset: "keycard.basic", at: { x: 2, y: 4 }, rot: 0, id: "card", overrides: { "pickup.item": "key.vault" } },
        { asset: "door.basic", at: { x: 7, y: 2 }, rot: 90, id: "vault-door", overrides: { "lockable.locked": true, "lockable.key": "key.vault" } },
        { asset: "document.basic", at: { x: 9, y: 2 }, rot: 0, id: "file", overrides: { "pickup.item": "file" } },
        { asset: "stairs.basic", at: { x: 2, y: 1 }, rot: 0, id: "exit-stair" },
      ],
      [{ x: 7, y: 1, w: 1, h: 1 }, { x: 7, y: 3, w: 1, h: 2 }],
    );
    const { result } = play(raw, "normal", 1, "file");
    expect(result.outcome).toBe("win");
    expect(result.bot.picked).toEqual(["card", "file"]);
    expect(result.bot.doorsOpened).toBe(1);
  });

  // The bot comes up a side corridor (x = 4) into a lit corridor (y = 4) that a guard watches from x = 8 before it
  // walks off east, and must cross three tiles of it to the exit corridor (x = 6). Round the corner it is out of the
  // guard's line, so the ghost holds there until the guard turns away; a normal bot walks straight in.
  it("ghost waits round a corner for a guard's cone to pass", () => {
    const blocks = [
      { x: 1, y: 1, w: 5, h: 3 },
      { x: 7, y: 1, w: 8, h: 3 },
      { x: 1, y: 4, w: 3, h: 1 },
      { x: 1, y: 5, w: 3, h: 3 },
      { x: 5, y: 5, w: 10, h: 3 },
    ];
    // Pause 120 (was 80): at walk 36 the ghost reached the corner after the shorter look was already over.
    const route = { id: "r", mode: "pingpong", waypoints: [{ floor: 0, at: { x: 8, y: 4 }, pause: 120, face: 180 }, { floor: 0, at: { x: 14, y: 4 }, pause: 30, face: 0 }] };
    const raw = room(
      [
        { asset: "stairs.basic", at: { x: 6, y: 1 }, rot: 0, id: "exit-stair" },
        { asset: "lamp.ceiling", at: { x: 8, y: 4 }, rot: 0, id: "lamp", overrides: { "light.radius": 1024 } },
        { asset: "guard.basic", at: { x: 8, y: 4 }, rot: 180, id: "guard", overrides: { "routine.route": "r" } },
      ],
      blocks,
      [route],
      { w: 16, h: 9 },
      { x: 4, y: 7 },
    );
    const ghost = play(raw, "ghost", 1).result;
    expect(ghost.outcome).toBe("win");
    expect(ghost.bot.waitTicks).toBeGreaterThan(0);
    // Never past curious: the wait kept it out of the cone.
    expect(ghost.maxMeter).toBeLessThan(333334);
    const normal = play(raw, "normal", 1).result;
    expect(normal.bot.waitTicks).toBe(0);
    expect(normal.maxMeter).toBeGreaterThan(ghost.maxMeter);
  });

  it("gives the same result and world hash for the same seed", () => {
    const raw = JSON.parse(readFileSync(new URL("../../../maps/harbour-4.json", import.meta.url), "utf8")) as Raw;
    const a = play(raw, "ghost", 3, "stub-book", 1500);
    const b = play(raw, "ghost", 3, "stub-book", 1500);
    expect(b.result).toEqual(a.result);
    expect(b.hash).toBe(a.hash);
  });
});

describe("soak aggregation", () => {
  const base = { map: "m", spots: 0, maxMeter: 0, spotTiles: [] as Array<[number, number]>, guards: [], bot: { waitTicks: 0, retreats: 0, hides: 0, replans: 0, stuck: 0, doorsOpened: 0, picked: [], throws: 0, status: "exit" } };
  const run = (style: string, seed: number, outcome: RunResult["outcome"], extra: Partial<RunResult> = {}): RunResult => ({ ...base, style, seed, outcome, ticks: 100 * seed, ...extra });

  it("counts wins, catches and heat per map and style, and judges against the targets", () => {
    const results: RunResult[] = [
      run("ghost", 1, "win"),
      run("ghost", 2, "win"),
      run("ghost", 3, "caught", { catchTile: [4, 5], catchLight: 800, spots: 2, maxMeter: 1000000, guards: [{ name: "g1", route: "r", maxMeter: 1000000, sightTicks: 9, spots: 2, catches: 1 }] }),
      run("ghost", 4, "timeout"),
      run("reckless", 1, "win", { guards: [{ name: "g2", route: "", maxMeter: 100000, sightTicks: 1, spots: 0, catches: 0 }] }),
      run("reckless", 2, "caught", { catchTile: [4, 5], catchLight: 400, spotTiles: [[4, 5]], spots: 1 }),
    ];
    const [m] = aggregate(results);
    const ghost = m!.rows.find((r) => r.style === "ghost")!;
    expect(ghost).toMatchObject({ runs: 4, wins: 2, winPermille: 500, caught: 1, timeouts: 1, meanWinTicks: 150, meanSpots: 500, peakMaxMeter: 1000, verdict: "too_hard" });
    const reckless = m!.rows.find((r) => r.style === "reckless")!;
    expect(reckless).toMatchObject({ runs: 2, wins: 1, winPermille: 500, verdict: "too_easy" });
    expect(m!.heat[0]).toEqual({ x: 4, y: 5, catches: 2, spots: 1, light: 600 });
    expect(m!.guards.map((g) => [g.name, g.catches, g.useless])).toEqual([
      ["g1", 1, false],
      ["g2", 0, true],
    ]);
    expect(m!.verdict).toMatch(/^too hard/);
  });
});
