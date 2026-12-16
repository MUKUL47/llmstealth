import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Inventory, Mover, Solid, Transform } from "@llmstealth/gameplay-base";
import { Hidden } from "@llmstealth/world-rules";
import { Brain } from "@llmstealth/npc";
import { loadDetection, loadProfile } from "../src/profile.ts";
import { playHash, runScript, startPlay, worldEvents, type PlayStep } from "../src/play.ts";
import { HARBOUR4_MAP_URL, HARBOUR4_WALKTHROUGH } from "../src/walkthrough.ts";

// Pinned on purpose: a change means the play profile's systems (now with vision and guards), harbour-4, the detection
// tuning or the walkthrough changed; update deliberately.
const GOLDEN_PLAY = "0878dea46691a325";

const rawMap = () => JSON.parse(readFileSync(HARBOUR4_MAP_URL, "utf8"));
const detection = loadDetection();
if (!detection.ok) throw new Error(detection.errors.join("\n"));

function start() {
  const p = loadProfile("play");
  if (!p.ok) throw new Error(p.errors.join("\n"));
  const r = startPlay(p.plugins, rawMap(), { detection: detection.ok ? detection.config : undefined });
  if (!r.ok) throw new Error(r.errors.join("\n"));
  return r.session;
}

function play(script: readonly PlayStep[] = HARBOUR4_WALKTHROUGH) {
  const s = start();
  const result = runScript(s, script);
  return { s, result };
}

// The same route at a run: louder and longer in the corridor guard's view.
const CARELESS = HARBOUR4_WALKTHROUGH.map((st) => ("go" in st ? { ...st, mode: "run" as const } : st));

describe("play profile on harbour-4, driven by commands", () => {
  it("walks the keycard, locked door, lights, hiding spot and exit, with world events in order", () => {
    const { s, result } = play();
    expect(result).toMatchObject({ ok: true });
    const id = (n: string) => s.byName(n);
    const door = id("door-manager")!;
    const sw = id("switch-manager")!;
    const cab = id("cabinet-manager")!;
    const exit = id("exit-stair")!;
    const actor = s.player;
    const tick = expect.any(Number);
    expect(worldEvents(s)).toEqual([
      ["item_picked", { actor, pickup: expect.any(Number), item: "key.manager", kind: "key", tick }],
      ["door_unlocked", { door, actor, tick }],
      ["door_opened", { door, actor, tick }],
      ["lights_switched", { group: "manager", on: true, switch: sw, actor, tick }],
      ["hid", { actor, container: cab, tick }],
      ["unhid", { actor, container: cab, tick }],
      ["exit_reached", { actor, exit, item: "", tick }],
    ]);
    expect(id("keycard-manager")).toBeUndefined();
    expect(s.world.get(actor, Inventory)!.keys).toEqual(["key.manager"]);
    expect(s.world.has(actor, Hidden)).toBe(false);
  });

  it("without the keycard the manager door stays locked", () => {
    const toDoor = HARBOUR4_WALKTHROUGH.filter((st) => !("use" in st && st.use === "keycard-manager"));
    const upToDoor = toDoor.slice(0, toDoor.findIndex((st) => "use" in st && st.use === "door-manager") + 1);
    const { s, result } = play(upToDoor);
    expect(result).toMatchObject({ ok: true });
    expect(worldEvents(s)).toEqual([["door_locked", { door: s.byName("door-manager"), actor: s.player, key: "key.manager", tick: expect.any(Number) }]]);
  });

  it("running the route instead of walking it gets the player spotted, then caught", () => {
    const { s, result } = play(CARELESS);
    expect(result).toMatchObject({ ok: false, caught: true });
    const guard = s.byName("guard-patrol")!;
    const spot = s.events.findIndex((e) => e.type === "spot" && (e.payload as { target: number }).target === s.player);
    const caught = s.events.findIndex((e) => e.type === "caught");
    expect(spot).toBeGreaterThanOrEqual(0);
    expect(caught).toBeGreaterThan(spot);
    expect(s.events[caught]!.payload).toMatchObject({ npc: guard, target: s.player });
    expect(s.events.some((e) => e.type === "exit_reached")).toBe(false);
  });

  it("with no player around, the corridor guard walks its ping-pong route and stays on patrol", () => {
    const s = start();
    s.world.destroy(s.player);
    const g = s.byName("guard-patrol")!;
    const tiles: string[] = [];
    for (let i = 0; i < 700; i++) {
      s.sched.step();
      const t = s.world.get(g, Transform)!;
      const k = `${Math.floor(t.x)},${Math.floor(t.y)}`;
      if (tiles.at(-1) !== k) tiles.push(k);
    }
    // Waypoints (2,10) -> (16,10) -> (16,7) and back.
    const turns = tiles.filter((k, i) => i > 0 && i < tiles.length - 1 && tiles[i - 1] === tiles[i + 1]);
    expect(turns.slice(0, 3)).toEqual(["2,10", "16,7", "2,10"]);
    expect(tiles).toContain("16,10");
    expect(s.world.get(g, Brain)!.state).toBe("patrol");
    expect(s.events.filter((e) => e.type === "state")).toEqual([]);
  });

  it("guards move with their own circle radius, not the mover default", () => {
    const s = start();
    const g = s.byName("guard-post")!;
    expect(s.world.get(g, Mover)!.radius).toBe(s.world.get(g, Solid)!.radius);
  });

  it("the same script twice gives the same state hash, pinned as the play golden", () => {
    const a = play();
    const b = play();
    expect(playHash(a.s)).toBe(playHash(b.s));
    expect(a.s.world.tick).toBe(b.s.world.tick);
    expect(playHash(a.s)).toBe(GOLDEN_PLAY);
  });
});
